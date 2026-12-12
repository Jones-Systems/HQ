import type { SourceCatalogItem, SourceParams, SourceResult, SourceStatus, SourceTransport, SourceValues } from '@hq/contracts/catalog';
import type { CaptureRecord, PreviewParams, PreviewResult, PreviewSession, PreviewTransport, PreviewValues } from '@hq/contracts/preview';
import { createBridgeWorkspaceDocuments } from '../../../modules/design/app/compose/bridge-documents.ts';
import { createMemoryTransport } from '../../../modules/design/app/compose/sample/memory-transport.ts';
import { dataUrl, digestOf, withDesktopCatalog } from '../../../modules/design/app/compose/test/content-fixtures.ts';
import { buildPng } from '../../../modules/design/app/compose/test/imports-bridge-double.ts';
import { hostId } from '../../../modules/design/discovery/src/contract.ts';
import { fixtureEntry } from '../../../modules/design/discovery/src/fakes.ts';

async function gallery(id: string, label: string) {
  const baseUrl = `https://${id}.example.invalid/`;
  const launchUrl = `${baseUrl}harbor#today`;
  const entry = await fixtureEntry(hostId(`gallery:${id}`), {
    root: `root-${id}`, path: 'coast/harbor', name: 'Harbor', revision: `${id}-v1`,
  });
  const status: SourceStatus = {
    kind: 'gallery', sourceId: id, label, hostId: entry.hostId, rootId: entry.rootId!,
    generation: 1, lastSuccessAt: new Date().toISOString(), state: 'ready',
  };
  const item: SourceCatalogItem = {
    hostLabel: label, freshness: status.state, generation: status.generation, lastSuccessAt: status.lastSuccessAt,
    entry: { ...entry, metadata: { sourceKind: 'gallery-index', collectionId: 'coast', collectionName: label,
      experienceKind: 'website', launchStatus: 'available', launchUrl } },
  };
  return { baseUrl, launchUrl, status, item };
}

export async function enrollmentFixture() {
  const memory = createMemoryTransport();
  const design = withDesktopCatalog(memory.transport);
  const records = createBridgeWorkspaceDocuments(memory.transport);
  const north = await gallery('north', 'North coast');
  const south = await gallery('south', 'South coast');
  const enrolled = [north];
  const sources: SourceTransport = {
    async call<R extends keyof SourceParams>(route: R, params: SourceParams[R]): Promise<SourceResult<SourceValues[R]>> {
      if (route === 'enrollGallery') {
        const request = params as SourceParams['enrollGallery'];
        if (request.baseUrl !== south.baseUrl || request.label !== south.status.label || enrolled.includes(south)) {
          return { ok: false, kind: 'invalid' };
        }
        enrolled.push(south);
      } else if (route === 'remove') {
        const index = enrolled.findIndex(row => row.status.sourceId === (params as SourceParams['remove']).sourceId);
        if (index < 0) return { ok: false, kind: 'stale' };
        enrolled.splice(index, 1);
      } else if (route !== 'list' && route !== 'status') return { ok: false, kind: 'unavailable' };
      const value: SourceValues[keyof SourceValues] = route === 'list' ? enrolled.map(row => row.item) : enrolled.map(row => row.status);
      return { ok: true, value: structuredClone(value) as SourceValues[R] };
    },
  };

  const launches: string[] = [];
  const captures: PreviewParams['capture'][] = [];
  const bytes = buildPng({ width: 1024, height: 720, colorType: 0, samples: new Uint8Array(1024 * 720).fill(91) });
  const image = dataUrl(bytes);
  const digest = digestOf(bytes);
  let session: PreviewSession | null = null;
  const preview: PreviewTransport = {
    async call<R extends keyof PreviewParams>(route: R, params: PreviewParams[R]): Promise<PreviewResult<PreviewValues[R]>> {
      let value: PreviewValues[keyof PreviewValues] = null;
      if (route === 'open') {
        const { url, versionId, viewport } = params as PreviewParams['open'];
        launches.push(url);
        const address = new URL(url);
        session = { sessionId: 'coast-preview', versionId, viewport, generation: 1, status: 'open', pickQualified: false,
          route: address.pathname, state: address.hash, contentSize: { w: viewport.w, h: viewport.h } };
        value = session;
      } else if (route === 'capture' && session) {
        captures.push(params as PreviewParams['capture']);
        // The host stores the original before returning its digest to the renderer.
        await records.putBlob(bytes);
        value = { ...session, captureId: 'coast-frame', scroll: { x: 0, y: 0 },
          capturedAt: '2026-01-01T00:00:00Z', captureDigest: digest as CaptureRecord['captureDigest'] };
      } else if (route === 'image' && session) value = image;
      else if (route === 'status' || route === 'place') value = session;
      else if (route === 'close') session = null;
      else if (route !== 'overlay' && route !== 'deactivate' && route !== 'mode') return { ok: false, kind: 'unavailable' };
      return { ok: true, value: value as PreviewValues[R] };
    },
  };
  return { design, records, sources, preview, south, launches, captures, image, digest };
}
