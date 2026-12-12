import type { BlobDigest } from '../../../references/src/contract.ts';
import { applyPrepared } from '../../../references/src/graph-import.ts';
import type { GraphPorts, PacketAdoptionOutcome, ReferenceGraph } from '../../../references/src/graph-service.ts';
import { preparePacketAdoption } from '../../../references/src/packet.ts';
import type { ReferenceLibrary } from '../../../references/src/service.ts';
import { thumbnailFromBytes, type ImageDecoder } from './images.ts';
import { PacketProblem, reviewPacket, type PacketFiles } from './packet-files.ts';

type Result =
  | { kind: 'saving' | 'refreshing' }
  | { kind: 'saved' | 'error' | 'check' | 'refreshed'; message: string };

const unknown = 'The save is unconfirmed. Refresh and check the reference graph before choosing another packet.';
const conflict = 'The reference graph changed. Refresh it and review the packet again.';

function describe(outcome: PacketAdoptionOutcome): Result {
  if (!outcome.ok) {
    if (outcome.status === 'rejected') {
      if (outcome.code === 'unknown-write-effect' || outcome.code === 'fenced') return { kind: 'check', message: unknown };
      if (outcome.code === 'conflict') return { kind: 'check', message: conflict };
      if (outcome.code === 'read-only') return { kind: 'check', message: 'The graph is read-only. Refresh it when editing is available.' };
    }
    return { kind: 'error', message: 'HQ could not add these references. Check the packet and its media files.' };
  }
  const created = outcome.captures.filter(capture => capture.status === 'created').length;
  const removed = outcome.captures.filter(capture => capture.status === 'tombstoned').length;
  const summary = outcome.status === 'unchanged' && !outcome.blobs.stored
    ? removed ? 'No new captures.' : 'Already in the reference graph.'
    : created ? 'Added ' + created + (created === 1 ? ' capture.' : ' captures.') : 'Updated the reference graph.';
  return { kind: 'saved', message: summary
    + (removed ? ' Previously removed captures stayed removed (' + removed + ').' : '')
    + ' ' + outcome.blobs.stored + ' new media ' + (outcome.blobs.stored === 1 ? 'file' : 'files') + ' saved. '
    + outcome.blobs.missing.length + ' unavailable.' };
}

/** Keep write and recovery status with this workspace across section changes. Only the open review holds files. */
export function createPacketIntake(graph: ReferenceGraph, library: ReferenceLibrary, options: GraphPorts & { imageDecoder?: ImageDecoder }) {
  let result: Result | null = null;
  const listeners = new Set<() => void>();
  function publish(next: Result | null) {
    result = next;
    for (const listener of listeners) listener();
  }
  const writable = () => graph.access.mode === 'writable' && library.access.mode === 'writable';
  return {
    snapshot: () => result,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dismiss() {
      if (result?.kind === 'saved' || result?.kind === 'error' || result?.kind === 'refreshed') publish(null);
    },
    async refresh() {
      if (result?.kind !== 'check') return;
      publish({ kind: 'refreshing' });
      try {
        const access = await graph.reload();
        if (access.mode === 'writable') {
          publish({ kind: 'refreshed', message: 'Graph refreshed. Check the saved captures below. Nothing was resubmitted.' });
          return;
        }
      } catch { /* An inconclusive read must keep the import on hold. */ }
      publish({ kind: 'check', message: 'Could not confirm a writable graph. Check the workspace and refresh again.' });
    },
    async review(files: PacketFiles, manifest: File, signal: AbortSignal) {
      if (result || !writable()) throw new PacketProblem('The workspace is not ready for a packet.');
      const { packet, blobs } = await reviewPacket(files, manifest, signal, options.imageDecoder);
      const present = new Set<BlobDigest>(blobs.keys());
      const thumbnails = new Map<BlobDigest, string>();
      let previews = 0;
      for (const { digest, mediaType } of packet.blobs) {
        signal.throwIfAborted();
        const bytes = blobs.get(digest);
        if (!bytes) {
          if (await options.storage.hasBlob(digest)) present.add(digest);
        } else if (previews < 3 && ['image/png', 'image/jpeg', 'image/webp'].includes(mediaType)) {
          previews++;
          const url = await thumbnailFromBytes(bytes, 240);
          if (url) thumbnails.set(digest, url);
        }
      }
      signal.throwIfAborted();
      const base = graph.state;
      const now = options.clock.now();
      const projected = applyPrepared(base, preparePacketAdoption(packet, now), present, now);
      if (!projected.ok) {
        if (projected.code === 'anchor-parent-missing') {
          throw new PacketProblem('HQ cannot import these nested anchors in packet order. No files were saved.');
        }
        throw new PacketProblem('This packet cannot be added to the graph. Check the capture and anchor relationships.');
      }
      // The desktop document limit covers the complete graph, including existing records and new provenance.
      if (new TextEncoder().encode(JSON.stringify(projected.state)).length > 2_000_000) {
        throw new PacketProblem('This would exceed the workspace graph limit. Choose a smaller packet.');
      }
      let submitted = false;
      return {
        packet, present, thumbnails, supplied: blobs.size, report: projected.report, base,
        async adopt(permitted: boolean) {
          if (!permitted || !packet.captures.length || signal.aborted || submitted || result || !writable()) return;
          submitted = true;
          if (graph.state !== base) { publish({ kind: 'check', message: conflict }); return; }
          publish({ kind: 'saving' });
          try {
            const outcome = await graph.adoptPacket(packet, { blobs });
            publish(outcome.ok && outcome.packetDigest !== packet.packetDigest ? { kind: 'check', message: unknown } : describe(outcome));
          } catch { publish({ kind: 'check', message: unknown }); }
        },
      };
    },
  };
}

export type PacketReview = Awaited<ReturnType<ReturnType<typeof createPacketIntake>['review']>>;
