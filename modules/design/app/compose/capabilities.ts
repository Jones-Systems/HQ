import type { DesignCapabilities } from '@hq/contracts/design-records';
import type { DesignServiceTransport } from '@hq/contracts/services';
import type { ImportSource, Rights } from '../../imports/src/contract.ts';
import { RIGHTS_BASES } from '../../imports/src/contract.ts';
import { checkPng, isBoundedText } from '../../imports/src/media.ts';
import { MAX_IMAGE_BYTES, readSelectedImage, readThumbnail, type ImageType } from '../sections/references/images.ts';
import { bridgeResultValue, DesignBridgeError } from './bridge-documents.ts';
import { sha256Hex } from './canonical.ts';
import { designFailure, DesignOperationError, toDesignOperationError } from './errors.ts';
import { importSourceFromFiles, pickRejection, type PickedPng } from './imports-pick.ts';
import { FAKE_TAG, WORKSPACE_TAG, type EvidenceTag } from './labels.ts';

export const DESIGN_HELD_FEATURES = Object.freeze([
  Object.freeze({ feature: 'generation-sources', status: 'held', reason: 'external-access-held' }),
  Object.freeze({ feature: 'component-runner', status: 'held', reason: 'native-qualification-pending' }),
  Object.freeze({ feature: 'jones-code-live-send', status: 'held', reason: 'live-effects-held' }),
] as const);
export const CAPABILITIES_CONTEXT = { section: 'storage', operation: 'design.capabilities', action: 'check which Design features are on', write: false } as const;
export interface LabelledDesignCapabilities { readonly tag: EvidenceTag; readonly capabilities: DesignCapabilities }

function exact(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
    && Reflect.ownKeys(value).length === keys.length && keys.every(key => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      return descriptor !== undefined && Object.hasOwn(descriptor, 'value');
    });
}
export async function readDesignCapabilities(transport: DesignServiceTransport): Promise<DesignCapabilities> {
  try {
    let result: unknown;
    try { result = await transport.call('design.capabilities', {}); } catch { throw new DesignBridgeError('unavailable'); }
    const value = bridgeResultValue(result, 'unavailable');
    if (!exact(value, ['imports', 'pick', 'export', 'held'])
      || ![value.imports, value.pick, value.export].every(state => state === 'enabled' || state === 'disabled')
      || !Array.isArray(value.held) || value.held.length !== DESIGN_HELD_FEATURES.length
      || !DESIGN_HELD_FEATURES.every((held, index) => {
        const item: unknown = (value.held as unknown[])[index];
        return exact(item, ['feature', 'status', 'reason']) && item.feature === held.feature && item.status === held.status && item.reason === held.reason;
      })) throw new DesignBridgeError('unavailable');
    return Object.freeze({ imports: value.imports, pick: value.pick, export: value.export, held: DESIGN_HELD_FEATURES }) as DesignCapabilities;
  } catch (error) { throw toDesignOperationError(error, CAPABILITIES_CONTEXT); }
}
export async function fakeDesignCapabilities(): Promise<LabelledDesignCapabilities> {
  return Object.freeze({ tag: FAKE_TAG, capabilities: Object.freeze({ imports: 'enabled', pick: 'enabled', export: 'disabled', held: DESIGN_HELD_FEATURES }) });
}
export function capabilitiesReader(transport: DesignServiceTransport | null): () => Promise<LabelledDesignCapabilities> {
  return async () => {
    if (transport === null) throw toDesignOperationError(new DesignBridgeError('unavailable', 'disabled'), CAPABILITIES_CONTEXT);
    return Object.freeze({ tag: WORKSPACE_TAG, capabilities: await readDesignCapabilities(transport) });
  };
}

const pickContext = { section: 'imports', operation: 'imports.pick', action: 'choose files to import', write: false } as const;

/** Capture an explicit rights statement before invoking the existing picker port. No filesystem access. */
export function withImportRights(pick: () => Promise<ImportSource | null>, rights: Rights): () => Promise<ImportSource | null> {
  const text = isBoundedText;
  if (!rights || !RIGHTS_BASES.includes(rights.basis) || !text(rights.holder)
    || (rights.basis === 'licensed' && rights.license === undefined)
    || (rights.license !== undefined && !text(rights.license)) || (rights.attribution !== undefined && !text(rights.attribution))) {
    throw toDesignOperationError(new DesignBridgeError('invalid'), pickContext);
  }
  const selected: Rights = Object.freeze({ basis: rights.basis, holder: rights.holder,
    ...(rights.license === undefined ? {} : { license: rights.license }), ...(rights.attribution === undefined ? {} : { attribution: rights.attribution }) });
  return async () => {
    try {
      const source = await pick();
      return source === null ? null : { ...source, items: source.items.map(item => ({ ...item, rights: selected })) };
    } catch (error) { throw toDesignOperationError(error, pickContext); }
  };
}

/** Renderer selections and drops share one budget. The native picker stays PNG-only. */
const MAX_PICK_BYTES = 64 * 1024 * 1024;
export const MAX_IMPORT_IMAGES = 256;
const MAX_BATCH_PIXELS = 150_000_000;

export function canConvertImportImages(): boolean {
  return typeof globalThis.createImageBitmap === 'function' && typeof globalThis.OffscreenCanvas === 'function'
    && typeof OffscreenCanvas.prototype.convertToBlob === 'function';
}

const conversionFailure = (description: string) =>
  new DesignOperationError(designFailure('invalid', pickContext, { reason: 'image-conversion', description }));

async function convertImages(files: readonly File[], current: () => boolean): Promise<ImportSource | null> {
  if (!files.length) return null;
  if (!canConvertImportImages()) throw pickRejection('unavailable');
  if (files.length > MAX_IMPORT_IMAGES) throw pickRejection('too-many-files');
  const names = new Set<string>();
  const selection: { file: File; type: ImageType }[] = [];
  let inputBytes = 0;
  let outputBytes = 0;
  for (const file of files) {
    const name = file.name.normalize('NFC').trim();
    const type = /\.png$/iu.test(name) ? 'image/png' : /\.jpe?g$/iu.test(name) ? 'image/jpeg'
      : /\.webp$/iu.test(name) ? 'image/webp' : null;
    if (file.webkitRelativePath || !isBoundedText(name, 160) || /[\\/:]/u.test(name) || !type || (file.type && file.type !== type)) {
      throw conversionFailure('Choose individual PNG, JPEG or still WebP images with matching file types and short, plain names.');
    }
    if (names.has(name)) throw conversionFailure('Two files have the same name. Rename one, then choose again.');
    names.add(name);
    if (!Number.isSafeInteger(file.size) || file.size < 1) throw pickRejection('invalid-selection');
    if (file.size > MAX_IMAGE_BYTES) throw pickRejection('file-too-large');
    inputBytes += file.size;
    if (inputBytes > MAX_PICK_BYTES) throw pickRejection('total-too-large');
    // Original PNGs keep their exact bytes. Reserve their share before converting the rest of the batch.
    if (type === 'image/png') outputBytes += file.size;
    selection.push({ file, type });
  }

  let pixels = 0;
  const pngs: (PickedPng & { note?: string })[] = [];
  // One bounded decode at a time. Build no source until every file has passed and every bitmap is released.
  for (const { file, type } of selection) {
    if (!current()) return null;
    const webp = type === 'image/webp';
    const decoded: { bitmap?: ImageBitmap } = {};
    let canvas: OffscreenCanvas | undefined;
    try {
      // The shared reader checks the byte count, signature, MIME, edge and pixel bounds before decoding,
      // then verifies the bitmap dimensions against the header. Never silently flatten animated WebP.
      const image = await readSelectedImage(file, async (bytes, mediaType) => {
        const animated = webp && String.fromCharCode(...bytes.subarray(12, 16)) === 'VP8X' && (bytes[20]! & 0x02) !== 0;
        if (!current() || mediaType !== type || animated) throw new Error('Unsupported image');
        decoded.bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: mediaType }), { imageOrientation: 'none' });
        return { w: decoded.bitmap.width, h: decoded.bitmap.height };
      });
      if (!current()) return null;
      pixels += image.w * image.h;
      if (pixels > MAX_BATCH_PIXELS) throw conversionFailure('Too many large images to convert together. Choose a smaller batch.');
      if (type === 'image/png') {
        pngs.push({ name: file.name, mediaType: type, bytes: image.bytes });
        continue;
      }
      canvas = new OffscreenCanvas(image.w, image.h);
      const context = canvas.getContext('2d');
      if (!context || !decoded.bitmap) throw new Error('Missing decoder');
      context.drawImage(decoded.bitmap, 0, 0);
      const png = await canvas.convertToBlob({ type: 'image/png' });
      if (!current()) return null;
      if (png.size > MAX_IMAGE_BYTES) throw conversionFailure('A converted PNG is over 16 MiB. Choose a smaller image.');
      outputBytes += png.size;
      if (outputBytes > MAX_PICK_BYTES) throw conversionFailure('The PNGs exceed 64 MiB together. Choose fewer images.');
      const bytes = new Uint8Array(await png.arrayBuffer());
      const result = checkPng(bytes);
      if (png.type !== 'image/png' || bytes.length !== png.size || !result.ok || result.value.w !== image.w || result.value.h !== image.h) {
        throw new Error('Invalid conversion');
      }
      pngs.push({ name: file.name, mediaType: 'image/png', bytes,
        note: `Converted from ${webp ? 'WebP' : 'JPEG'} to PNG. Original SHA-256 ${await sha256Hex(image.bytes)}` });
    } catch (error) {
      if (!current()) return null;
      if (error instanceof DesignOperationError) throw error;
      if (type === 'image/png') throw conversionFailure('Choose a valid PNG up to 32 megapixels and 16,384 pixels per side.');
      throw conversionFailure('Choose still JPEG or WebP images up to 32 megapixels and 16,384 pixels per side. Check the file type and try again.');
    } finally {
      decoded.bitmap?.close();
      if (canvas) canvas.width = 0;
    }
  }
  if (!current()) return null;
  const source = importSourceFromFiles(pngs);
  return { ...source, items: source.items.map((item, index) => {
    const note = pngs[index]?.note;
    return note ? { ...item, title: item.key.replace(/\.(?:jpe?g|webp)$/iu, '').trim() || item.key,
      provenance: { ...item.provenance, note } } : item;
  }) };
}

export function withConvertedImportRights(rights: Rights, current: () => boolean = () => true) {
  return (files: readonly File[]) => withImportRights(() => convertImages(files, current), rights)();
}

/** The shell permits local data images. Keep only a reduced PNG in the UI, never a path or a blob URL. */
export function importPreview(bytes: Uint8Array): Promise<string | null> {
  return readThumbnail({
    name: 'preview.png', type: 'image/png', size: bytes.length, lastModified: 0,
    arrayBuffer: async () => new Uint8Array(bytes).buffer,
  }, 256);
}
