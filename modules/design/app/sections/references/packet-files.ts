import type { AssetRef, BlobDigest } from '../../../references/src/contract.ts';
import { MAX_ANCHORS_PER_CAPTURE } from '../../../references/src/graph-import.ts';
import { sha256Hex } from '../../../references/src/jcs.ts';
import { parsePacket, type ReferencePacket } from '../../../references/src/packet.ts';
import { isBlobDigest, mediaTypeFitsKind, normalizeLinkUrl } from '../../../references/src/provenance.ts';
import { inspectImage, MAX_IMAGE_BYTES, type ImageDecoder } from './images.ts';

const MAX_FILES = 256;
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_JSON_BYTES = 2_000_000;
const HEX = /^[0-9a-f]{64}$/u;
const INTERNAL = 'internal.packet.json';
const PUBLISHABLE = 'publishable.packet.json';
const layoutError = 'Choose one packet JSON and optional digest files, or one producer folder with a blobs subfolder.';

export class PacketProblem extends Error {}

export interface PacketFiles {
  readonly manifests: readonly File[];
  readonly media: ReadonlyMap<string, File>;
  readonly folder: string | undefined;
}

export interface ReviewedPacket {
  readonly packet: ReferencePacket;
  readonly blobs: ReadonlyMap<BlobDigest, Uint8Array>;
}

/** Index only the browser selection. Relative names describe its layout and are never resolved. */
export function packetFiles(files: ArrayLike<File>, directory: boolean): PacketFiles {
  if (!files.length || files.length > MAX_FILES) throw new PacketProblem('Choose between 1 and 256 files.');
  const manifests: File[] = [];
  const media = new Map<string, File>();
  const names = new Set<string>();
  let folder: string | undefined;
  let total = 0;
  for (const file of Array.from(files)) {
    const name = file.name;
    const relative = file.webkitRelativePath || '';
    if (!name || name.length > 255 || /[\\/:\u0000-\u001f\u007f]/u.test(name) || names.has(name)) throw new PacketProblem(layoutError);
    names.add(name);
    const blob = HEX.test(name);
    if (directory) {
      const root = relative.split('/')[0];
      if (!root || root.length > 255 || root === '.' || root === '..' || /[\\:\u0000-\u001f\u007f]/u.test(root)
        || (folder !== undefined && root !== folder) || relative !== root + (blob ? '/blobs/' : '/') + name) {
        throw new PacketProblem(layoutError);
      }
      folder = root;
    } else if (relative) throw new PacketProblem(layoutError);

    if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > (blob ? MAX_IMAGE_BYTES : MAX_JSON_BYTES)) {
      throw new PacketProblem('Check for empty files. Packet JSON can be up to 2 MB and each media file up to 16 MiB.');
    }
    total += file.size;
    if (total > MAX_BYTES) throw new PacketProblem('Choose up to 64 MiB at a time. You can also select the packet JSON alone.');
    if (blob) media.set(name, file);
    else if (name === 'receipt.json') continue; // The producer receipt is never a packet or a source of file names.
    else if (name.endsWith('.json') && !name.startsWith('.')) manifests.push(file);
    else throw new PacketProblem(layoutError);
  }
  if (manifests.length !== 1 && !(manifests.length === 2 && names.has(INTERNAL) && names.has(PUBLISHABLE))) {
    throw new PacketProblem(layoutError);
  }
  return { manifests, media, folder };
}

async function bytesOf(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength !== file.size) throw new PacketProblem('A file changed while it was being read. Choose the packet again.');
  return bytes;
}

// JSON.parse silently keeps the last duplicate property. Count decoded keys in each object
// before accepting its digest, including escaped spellings of the same key.
function readJson(bytes: Uint8Array): unknown {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const value: unknown = JSON.parse(text);
    const stack: Set<string>[] = [];
    for (const [token, key] of text.matchAll(/("(?:[^"\\]|\\.)*")\s*(:)?|[[\]{}]/gu)) {
      if (token === '{' || token === '[') {
        if (stack.length >= 16) throw new PacketProblem('This packet is nested too deeply.');
        stack.push(new Set());
      } else if (token === '}' || token === ']') stack.pop();
      else if (key && token.endsWith(':')) {
        const keys = stack[stack.length - 1]!;
        const name = JSON.parse(key) as string;
        if (keys.has(name)) throw new PacketProblem('This packet contains duplicate fields.');
        keys.add(name);
      }
    }
    return value;
  } catch (error) {
    if (error instanceof PacketProblem) throw error;
    throw new PacketProblem('Choose a valid UTF-8 JSON packet.');
  }
}

function checkReferences(packet: ReferencePacket) {
  const subjects = new Map(packet.subjects.map(subject => [subject.id, subject]));
  const assets = new Map<BlobDigest, AssetRef>();
  const counts = new Map<string, number>();
  for (const subject of packet.subjects) {
    const identity = subject.identity;
    if ((identity.kind !== 'flow' && subject.steps.length)
      || (identity.kind === 'page' && !normalizeLinkUrl(identity.url))
      || (identity.kind === 'app' && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/u.test(identity.appId))) {
      throw new PacketProblem('Check the packet’s app IDs, addresses and screen order.');
    }
  }
  for (const capture of packet.captures) {
    const { asset, nativeEvidence } = capture;
    const parent = subjects.get(capture.subjectId)?.parentId;
    const app = parent ? subjects.get(parent)?.identity : undefined;
    if (nativeEvidence && (app?.kind !== 'app' || app.platform !== nativeEvidence.platform)) {
      throw new PacketProblem('A native capture does not match its app.');
    }
    if (!asset) continue;
    const previous = assets.get(asset.digest);
    if (!mediaTypeFitsKind(capture.kind, asset.mediaType)
      || [asset.w, asset.h].some(n => n !== null && !Number.isSafeInteger(n))
      || (previous && (previous.bytes !== asset.bytes || previous.mediaType !== asset.mediaType
        || (previous.w !== null && asset.w !== null && previous.w !== asset.w)
        || (previous.h !== null && asset.h !== null && previous.h !== asset.h)))) {
      throw new PacketProblem('A capture disagrees with its media description.');
    }
    assets.set(asset.digest, previous ? { ...asset, w: asset.w ?? previous.w, h: asset.h ?? previous.h } : asset);
  }
  for (const anchor of packet.anchors) {
    const count = (counts.get(anchor.captureId) ?? 0) + 1;
    if (count > MAX_ANCHORS_PER_CAPTURE) throw new PacketProblem('A capture has too many anchors.');
    counts.set(anchor.captureId, count);
  }
  return assets;
}

// Only the existing bounded still-image reader decodes media. Other producer formats
// are retained as opaque bytes after the same signature checks as the producer.
async function checkMedia(asset: AssetRef, bytes: Uint8Array, decode?: ImageDecoder) {
  const marker = (at: number, value: string) => bytes.length >= at + value.length
    && String.fromCharCode(...bytes.subarray(at, at + value.length)) === value;
  switch (asset.mediaType) {
    case 'image/png': case 'image/jpeg': case 'image/webp': case 'image/apng': {
      const type = asset.mediaType === 'image/apng' ? 'image/png' : asset.mediaType;
      const { dimensions } = await inspectImage(bytes, type, decode);
      return (asset.w === null || dimensions.w === asset.w) && (asset.h === null || dimensions.h === asset.h);
    }
    case 'image/gif': return marker(0, 'GIF87a') || marker(0, 'GIF89a');
    case 'image/avif': return marker(4, 'ftyp') && (marker(8, 'avif') || marker(8, 'avis'));
    case 'video/mp4': case 'video/quicktime': return marker(4, 'ftyp');
    case 'video/webm': return marker(0, '\x1a\x45\xdf\xa3');
    default: return false;
  }
}

export async function reviewPacket(
  files: PacketFiles, manifest: File, signal: AbortSignal, decode?: ImageDecoder,
): Promise<ReviewedPacket> {
  if (!files.manifests.includes(manifest)) throw new PacketProblem(layoutError);
  signal.throwIfAborted();
  const raw = readJson(await bytesOf(manifest));
  signal.throwIfAborted();
  const parsed = await parsePacket(raw);
  if (parsed.status === 'future-schema') throw new PacketProblem('This packet needs a newer version of HQ.');
  if (parsed.status !== 'ok') throw new PacketProblem('The packet format, identities or digest failed validation. Choose an unmodified HQ reference packet.');
  const { packet } = parsed;
  if (([INTERNAL, PUBLISHABLE].includes(manifest.name) && manifest.name !== packet.mode + '.packet.json')
    || (packet.mode === 'internal' && files.folder && HEX.test(files.folder) && files.folder !== packet.packetDigest.slice(7))) {
    throw new PacketProblem('The packet identity does not match the selected export.');
  }
  const assets = checkReferences(packet);
  const blobs = new Map<BlobDigest, Uint8Array>();
  for (const [name, file] of files.media) {
    signal.throwIfAborted();
    const digest = 'sha256:' + name;
    if (!isBlobDigest(digest)) throw new PacketProblem(layoutError);
    const asset = assets.get(digest);
    if (!asset) {
      // One producer folder holds the union. The publishable subset intentionally omits private files.
      if (packet.mode === 'publishable' && files.manifests.length === 2) continue;
      throw new PacketProblem('A selected media file does not belong to this packet.');
    }
    if (file.size !== asset.bytes) throw new PacketProblem('A media file has the wrong size. Choose the original files.');
    if (file.type && file.type !== 'application/octet-stream' && file.type !== asset.mediaType) {
      throw new PacketProblem('A selected file type disagrees with the packet.');
    }
    const bytes = await bytesOf(file);
    signal.throwIfAborted();
    if ('sha256:' + await sha256Hex(bytes) !== digest) throw new PacketProblem('A media digest does not match. Choose the original files.');
    signal.throwIfAborted();
    if (!await checkMedia(asset, bytes, decode).catch(() => false)) {
      throw new PacketProblem('A file does not match its declared media type or dimensions, or cannot be decoded safely.');
    }
    blobs.set(digest, bytes);
  }
  signal.throwIfAborted();
  return { packet, blobs };
}
