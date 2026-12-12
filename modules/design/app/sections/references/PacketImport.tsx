import { Button, Dialog, Portal, Tooltip } from '@hq/ui';
import { useCallback, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type Ref } from 'react';
import { summarizeRights } from '../../../references/src/packet.ts';
import type { ReferencesEnvironment } from './env.ts';
import { packetFiles, PacketProblem, type PacketFiles } from './packet-files.ts';
import type { PacketReview } from './packet-intake.ts';
import './packet-import.css';

type Selection =
  | { kind: 'choose'; error?: string }
  | { kind: 'versions'; files: PacketFiles }
  | { kind: 'reading' }
  | { kind: 'review'; review: PacketReview };

function count(n: number, noun: string) {
  return n + ' ' + noun + (n === 1 ? '' : 's');
}

function Preview({ review, heading }: { review: PacketReview; heading: Ref<HTMLParagraphElement> }) {
  const { packet, present, report } = review;
  const rights = summarizeRights(packet.captures);
  const sources = packet.subjects.flatMap(({ identity }) => {
    if (identity.kind === 'site') return [identity.origin];
    if (identity.kind === 'app') return [identity.appId + ' · ' + identity.platform];
    return [];
  });
  const producers = [...new Set(packet.captures.flatMap(({ producer }) => producer ? [producer.label || producer.id] : []))];
  const images = packet.blobs.filter(blob => blob.mediaType.startsWith('image/'));
  const retained = images.filter(blob => present.has(blob.digest)).length;
  const videos = packet.blobs.length - images.length;
  const retainedVideos = present.size - retained;
  const noImage = packet.captures.filter(capture => capture.asset === null).length;
  const existing = report.captures.filter(capture => capture.status !== 'created' && capture.status !== 'tombstoned').length;
  const removed = report.captures.filter(capture => capture.status === 'tombstoned').length;
  return <div className="hq-packet-preview">
    <div>
      <p ref={heading} tabIndex={-1}><strong>{packet.mode === 'internal' ? 'Internal packet' : 'Publishable packet'}</strong></p>
      {sources.length > 0 && <div><bdi>{sources[0]}</bdi></div>}
      {sources.length > 1 && <details><summary>{count(sources.length - 1, 'more source')}</summary>
        {sources.slice(1).map(source => <div key={source}><bdi>{source}</bdi></div>)}</details>}
      {producers.length > 0 && <p>Reported by <bdi>{producers[0]}</bdi>{producers.length > 1 && ' and ' + (producers.length - 1) + ' more'}</p>}
    </div>
    {review.thumbnails.size > 0 && <div className="hq-packet-images" data-hq-content="captured">
      {[...review.thumbnails].map(([digest, url]) => {
        const capture = packet.captures.find(item => item.asset?.digest === digest);
        const title = packet.subjects.find(subject => subject.id === capture?.subjectId)?.title;
        return <img key={digest} src={url} alt={title || 'Selected image'} />;
      })}
    </div>}
    <dl>
      <dt>Contents</dt><dd>{count(packet.subjects.length, 'subject')} · {count(packet.captures.length, 'capture')} · {count(packet.anchors.length, 'anchor')}</dd>
      <dt>Images</dt><dd>{retained} to retain · {images.length - retained} unavailable</dd>
      {videos > 0 && <><dt>Videos</dt><dd>{retainedVideos} to retain · {videos - retainedVideos} unavailable</dd></>}
      <dt>Rights</dt><dd>{rights.unknown} unknown · {rights.restricted} restricted ({rights.private} private) · {rights.permitted} marked permitted</dd>
    </dl>
    <p>{count(review.supplied, 'verified media file')} selected.
      {present.size > review.supplied && <> {present.size - review.supplied} more already in the workspace.</>}
      {noImage > 0 && <> {count(noImage, 'capture')} without media.</>}
      {packet.excluded.length > 0 && <> The producer excluded {count(packet.excluded.length, 'capture')}.</>}</p>
    {present.size < packet.blobs.length && <p>Missing files stay unavailable. You can add them later with the same packet.</p>}
    {existing > 0 && <p>{count(existing, 'capture')} already in the graph. Matching captures won’t be duplicated.</p>}
    {removed > 0 && <p>{count(removed, 'previously removed capture')} will stay removed.</p>}
    <details><summary>Packet identity</summary><code>{packet.packetDigest}</code></details>
  </div>;
}

export function PacketImport({ env }: { env: ReferencesEnvironment }) {
  const { graph, library, packetIntake } = env;
  const subscribe = useCallback((listener: () => void) => graph.subscribe(listener), [graph]);
  const subscribeLibrary = useCallback((listener: () => void) => library.subscribe(listener), [library]);
  const libraryAccess = useSyncExternalStore(subscribeLibrary, () => library.access, () => library.access);
  const access = useSyncExternalStore(subscribe, () => graph.access, () => graph.access);
  const state = useSyncExternalStore(subscribe, () => graph.state, () => graph.state);
  const result = useSyncExternalStore(packetIntake.subscribe, packetIntake.snapshot, packetIntake.snapshot);
  const [open, setOpen] = useState(false);
  const [sample, setSample] = useState(false);
  const [selection, setSelection] = useState<Selection>({ kind: 'choose' });
  const [allowed, setAllowed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const directory = useRef<HTMLInputElement>(null);
  const read = useRef<AbortController | null>(null);
  const step = useRef<HTMLParagraphElement>(null);
  const reasonId = useId();
  const review = selection.kind === 'review' ? selection.review : null;
  const busy = result?.kind === 'saving' || result?.kind === 'refreshing';

  // SectionFrame marks the fictional session. Its environment and all review state are replaced on exit.
  useLayoutEffect(() => {
    setSample(!!trigger.current?.closest('[data-hqd-sample]'));
    return () => read.current?.abort();
  }, []);
  const active = () => trigger.current?.isConnected && !trigger.current.closest('[data-hqd-sample], [hidden], [inert], [aria-hidden="true"]');
  const blocked = sample ? 'Leave the sample workspace to import a packet.'
    : libraryAccess.mode !== 'writable' ? 'Reload the reference library before importing.'
    : access.mode !== 'writable' ? 'Reload the reference graph before importing.' : null;
  const canRead = () => active() && !packetIntake.snapshot() && library.access.mode === 'writable' && graph.access.mode === 'writable';
  const hold = blocked ?? (review && state !== review.base ? 'The graph changed. Choose the packet again.'
    : !review?.packet.captures.length ? 'There are no captures to import.'
    : !allowed ? 'Confirm that you have permission to store this material.' : null);

  const reset = useCallback(() => {
    read.current?.abort();
    read.current = null;
    setSelection({ kind: 'choose' });
    setAllowed(false);
  }, []);
  useLayoutEffect(() => {
    if (blocked || result) reset();
  }, [blocked, result, reset]);
  // The preceding picker or submit button can disappear at each step.
  useLayoutEffect(() => {
    if (open) step.current?.focus();
  }, [open, selection, result, blocked]);

  function close() {
    if (busy) return;
    reset();
    packetIntake.dismiss();
    setOpen(false);
  }
  async function inspect(selected: PacketFiles, manifest: File) {
    if (!canRead()) return;
    reset();
    const controller = new AbortController();
    read.current = controller;
    setSelection({ kind: 'reading' });
    try {
      const preview = await packetIntake.review(selected, manifest, controller.signal);
      if (!controller.signal.aborted) setSelection({ kind: 'review', review: preview });
    } catch (error) {
      if (!controller.signal.aborted) setSelection({ kind: 'choose', error: error instanceof PacketProblem
        ? error.message : 'Could not verify this packet. Check that its files and workspace are available.' });
    }
  }
  function choose(event: ChangeEvent<HTMLInputElement>, folder: boolean) {
    const input = event.currentTarget;
    try {
      if (!canRead() || !open || !input.files?.length) return;
      const selected = packetFiles(input.files, folder);
      if (selected.manifests.length === 1) void inspect(selected, selected.manifests[0]!);
      else setSelection({ kind: 'versions', files: selected });
    } catch (error) {
      setSelection({ kind: 'choose', error: error instanceof PacketProblem ? error.message : 'Choose one packet folder or its files.' });
    } finally { input.value = ''; }
  }
  function adopt() {
    if (!review || hold || !canRead()) return;
    void review.adopt(allowed);
  }
  const reason = !result || sample ? blocked : null;
  return <>
    <Tooltip disabled={!reason} content={reason}>
      <Button ref={trigger} size="sm" aria-haspopup="dialog" aria-disabled={!!reason}
        aria-describedby={reason ? reasonId : undefined} onClick={() => {
          if (!reason && active() && (packetIntake.snapshot() || canRead())) setOpen(true);
        }}>Import packet</Button>
    </Tooltip>
    {reason && <span id={reasonId} className="hq-refs-muted">{reason}</span>}
    <Portal>
      <Dialog open={open} title="Import reference packet" className="hq-packet-dialog" onClose={close}
        description="Add to this workspace’s reference graph. Source links stay offline."
        actions={<>
          <Button variant="ghost" onClick={close} busy={busy} busyLabel={result?.kind === 'saving' ? 'Saving…' : 'Refreshing…'}>
            {result ? 'Close' : 'Cancel'}
          </Button>
          {result?.kind === 'check' && <Button onClick={() => { if (active()) void packetIntake.refresh(); }}>Refresh graph</Button>}
          {!result && (review || selection.kind === 'versions') && <Button onClick={reset}>Choose again</Button>}
          {!result && review && <Button variant="primary" aria-disabled={!!hold} aria-describedby={hold ? reasonId + '-hold' : undefined}
            onClick={adopt}>Add to graph</Button>}
        </>}>
        {result ? <p ref={step} tabIndex={-1} role={result.kind === 'check' || result.kind === 'error' ? 'alert' : 'status'}>
          {'message' in result ? result.message : result.kind === 'saving' ? 'Saving the reviewed packet…' : 'Reading the saved graph…'}
        </p> : blocked ? <p ref={step} tabIndex={-1} role="alert" id={reasonId + '-hold'}>{blocked}</p> : <>
          {selection.kind === 'choose' && <>
            <p ref={step} tabIndex={-1}>Choose one export folder, or select a packet JSON with optional media files named by their SHA-256 digest.</p>
            <div className="hq-packet-pickers">
              <Button onClick={() => { if (canRead()) directory.current?.click(); }}>Choose folder</Button>
              <Button onClick={() => { if (canRead()) files.current?.click(); }}>Choose files</Button>
              <input type="file" ref={directory} hidden multiple {...{ webkitdirectory: '' }} aria-label="Reference packet folder"
                onChange={event => choose(event, true)} />
              <input type="file" ref={files} hidden multiple aria-label="Reference packet files" onChange={event => choose(event, false)} />
            </div>
            <p className="hq-refs-muted">Up to 256 files and 64 MiB total. Review before saving.</p>
            {selection.error && <p className="hq-refs-error" role="alert">{selection.error}</p>}
          </>}
          {selection.kind === 'versions' && <>
            <p ref={step} tabIndex={-1}>Choose which packet to review. The internal version may include private or restricted material.</p>
            <div className="hq-packet-pickers">{selection.files.manifests.map(manifest =>
              <Button key={manifest.name} onClick={() => void inspect(selection.files, manifest)}>
                {manifest.name === 'internal.packet.json' ? 'Review internal' : 'Review publishable'}
              </Button>)}</div>
          </>}
          {selection.kind === 'reading' && <p ref={step} tabIndex={-1} role="status">Checking the packet and selected media…</p>}
          {review && <>
            <Preview review={review} heading={step} />
            <label className="hq-packet-permission"><input type="checkbox" checked={allowed} onChange={event => setAllowed(event.currentTarget.checked)} />
              I have permission to store these references and media in this workspace.</label>
            <p className="hq-refs-muted" id={reasonId + '-hold'}>{hold ?? 'Saving keeps the reported rights. It grants no permission to publish.'}</p>
          </>}
        </>}
      </Dialog>
    </Portal>
  </>;
}
