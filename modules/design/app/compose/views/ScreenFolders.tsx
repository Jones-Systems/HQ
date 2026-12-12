import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { BuildScreen, ScreenCollection } from '@hq/contracts/catalog';
import type { ProjectsController } from '../../../projects/src/controller.ts';
import type { PreviewRef, ProjectRecord } from '../../../projects/src/contract.ts';
import { ActionButton } from '../../../projects/src/views/controls.ts';
import { imageDataUrl } from '../../sections/references/images.ts';
import type { ScreenLibraryController } from '../screen-library.ts';
import { folderCover } from '../screen-versions.ts';
import './screen-folders.css';

type SourceProps = { readonly controller: ProjectsController; readonly library: ScreenLibraryController };

function Cover({ library, screen }: Pick<SourceProps, 'library'> & { screen?: BuildScreen | PreviewRef }) {
  const [src, setSrc] = useState<string>();
  const readId = screen && 'id' in screen ? screen.id : undefined;
  useEffect(() => {
    if (!screen) return;
    let current = true;
    void library.preview(screen).then(async bytes => {
      if (!current) return;
      const width = 'id' in screen ? screen.width : screen.w;
      const height = 'id' in screen ? screen.height : screen.h;
      if (screen.bytes < 256 * 1024 || !width || !height || !globalThis.createImageBitmap || !globalThis.OffscreenCanvas) {
        setSrc(imageDataUrl(bytes, 'image/png'));
        return;
      }
      const scale = Math.min(1, 280 / Math.max(width, height));
      const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
      const context = canvas.getContext('2d');
      if (!context) return;
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
      try { context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); } finally { bitmap.close(); }
      const thumbnail = await (await canvas.convertToBlob()).arrayBuffer();
      if (current) setSrc(imageDataUrl(new Uint8Array(thumbnail), 'image/png'));
    }).catch(() => { if (current) setSrc(undefined); });
    return () => { current = false; };
  }, [readId, screen?.digest, library]);
  return <div className="hqs-cover" aria-hidden="true">
    {src ? <img src={src} alt="" /> : <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="4" y="3" width="16" height="18" rx="3" /><path d="M4 15l5-4 4 3 3-2 4 4" /><circle cx="14" cy="8" r="1" />
    </svg>}
  </div>;
}

function Collection({ collection, controller, library, projects, connected, savedCover, busy }: SourceProps & {
  collection: ScreenCollection; projects: readonly ProjectRecord[]; connected: string | undefined; busy: boolean;
  savedCover?: PreviewRef;
}) {
  const [target, setTarget] = useState('');
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState(collection.title);
  const destination = projects.find(record => record.id === connected);
  const views = new Set(collection.screens.map(screen => screen.key));
  const latest = connected ? savedCover : folderCover(collection);
  const count = views.size;
  const busyReason = busy ? 'A folder update is in progress.' : undefined;
  const connect = async () => {
    const project = await library.connect(collection, target || undefined, name);
    await controller.refreshRegistry();
    if (project) controller.openProject(project.id);
  };
  return <li className="hqs-row">
    <Cover key={latest?.digest} screen={latest} library={library} />
    <div className="hqs-description">
      {naming && !connected
        ? <input aria-label="Project name" maxLength={160} value={name} onChange={event => setName(event.target.value)} />
        : <strong>{collection.title}</strong>}
      <span>{count} {count === 1 ? 'screen' : 'screens'}{collection.screens.length > count ? ` · ${collection.screens.length} versions` : ''}
        {destination ? ` · Syncing to ${destination.name}` : ''}</span>
    </div>
    <div className="hqs-row-actions">
      {connected ? <>
        {destination && <ActionButton label="Open project" onClick={() => controller.openProject(destination.id)} />}
        <ActionButton variant="ghost" label="Stop syncing" reason={busyReason} onClick={() => void library.disconnect(collection)} />
      </> : <>
        {projects.length > 0 && <select aria-label={`Destination for ${collection.title}`} value={target}
          onChange={event => { setTarget(event.target.value); setNaming(false); }}>
          <option value="">New project</option>
          {projects.map(record => <option key={record.id} value={record.id}>{record.name}{
            projects.some(other => other.id !== record.id && other.name === record.name) ? ` · ${record.id.slice(-6)}` : ''}</option>)}
        </select>}
        {!target && !naming && <ActionButton variant="ghost" label="Rename" onClick={() => setNaming(true)} />}
        <ActionButton variant="primary" label="Add & sync" onClick={() => void connect()}
          reason={busyReason ?? (!target && !name.trim() ? 'Give the new project a name.' : undefined)} />
      </>}
    </div>
  </li>;
}

const PAGE = 6;

export function ScreenFolders({ library, controller }: SourceProps) {
  const view = useSyncExternalStore(library.subscribe, library.snapshot, library.snapshot);
  const { registry } = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [expanded, setExpanded] = useState<boolean>();
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const id = useId();
  const add = useRef<HTMLButtonElement>(null);
  const { folders, collections, ready, busy, problem } = view;
  const hasFolders = folders.length > 0;
  const open = expanded ?? (hasFolders && !registry.projects.length);
  const reason = busy ? 'A folder update is in progress.' : undefined;
  const connected = new Set(collections.map(item => JSON.stringify([item.folderId, item.id])));
  const missing = view.subscriptions.filter(item => folders.some(folder => folder.id === item.folderId)
    && !connected.has(JSON.stringify([item.folderId, item.collectionId])));
  const matches = collections.filter(collection => {
    const text = query.toLocaleLowerCase().trim();
    return !text || collection.title.toLocaleLowerCase().includes(text)
      || collection.screens.some(screen => screen.title.toLocaleLowerCase().includes(text));
  });
  const choose = async () => {
    await library.choose();
    if (library.snapshot().folders.length) setExpanded(true);
  };
  return <section className="hqs-library" aria-label="Screen folders">
    <div className="hqs-head">
      {hasFolders && <button type="button" className="hqs-disclose" aria-expanded={open} aria-controls={id} onClick={() => setExpanded(!open)}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m5.5 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
        Screen folders <span>{folders.length}</span>
      </button>}
      {!hasFolders && <div className="hqs-description"><strong>Bring in your screens</strong>
        <span>Choose a folder of PNGs or a project with <code>.hq/screens</code> or <code>.hq/builds</code>.</span>
      </div>}
      <div className="hqs-row-actions">
        {hasFolders && <ActionButton variant="ghost" label="Refresh screens" reason={reason} onClick={() => void library.refresh()} />}
        <ActionButton buttonRef={add} label="Add screen folder" variant="secondary" reason={reason ??
          (folders.length >= 8 ? 'Forget a folder before adding another.' : undefined)} onClick={() => void choose()} />
      </div>
    </div>
    {problem && <p role="alert">{problem}</p>}
    {busy && ready && <p role="status">Checking screen folders…</p>}
    {!busy && view.added > 0 && <p role="status">Saved {view.added} new {view.added === 1 ? 'version' : 'versions'}.</p>}
    {!open && missing.length > 0 && <p role="status">A sync source is missing or has changed. Open screen folders to review it.</p>}
    {!open && !missing.length && folders.some(folder => folder.state !== 'ready') && <p role="status">Some screens couldn’t be read. Open screen folders for details.</p>}
    <div id={id} hidden={!open}>
      {open && hasFolders && <>
        <p className="hqs-help">Add a collection once to keep it in sync. New versions are saved automatically. Forgetting a folder keeps your saved work.</p>
        {(collections.length > PAGE || query) && <input type="search" placeholder="Find a project or screen" aria-label="Find a project or screen"
          value={query} onChange={event => { setLimit(PAGE); setQuery(event.target.value); }} />}
        {folders.map(folder => {
          const items = matches.slice(0, limit).filter(entry => entry.folderId === folder.id);
          return <section key={folder.id} className="hqs-folder" aria-label={folder.label}>
            <div className="hqs-head">
              <strong>{folder.label}</strong>
              <ActionButton variant="ghost" label="Forget folder" reason={reason} onClick={() => {
                void library.forget(folder.id).then(() => add.current?.focus());
              }} />
            </div>
            {folder.state === 'unavailable' && <p role="status">This folder has moved or is offline. Reconnect it and refresh.</p>}
            {folder.state === 'partial' && <p role="status">Only some screens could be read. Check the files and refresh.</p>}
            {folder.state === 'ready' && !collections.some(item => item.folderId === folder.id)
              && <p>No PNGs found. Save screen builds in <code>.hq/builds/&lt;version&gt;/</code> and refresh.</p>}
            {missing.filter(item => item.folderId === folder.id).map(item => {
              const destination = registry.projects.find(project => project.id === item.projectId);
              return <div key={item.collectionId} className="hqs-head">
                <p>Sync paused for <strong>{destination?.name ?? item.creating?.name ?? 'a saved project'}</strong>. The original collection is missing or changed.
                  Restore it and refresh, or connect the replacement separately.</p>
                <ActionButton variant="ghost" label="Stop syncing" reason={reason} onClick={() => void library.disconnect(item)} />
              </div>;
            })}
            {items.length > 0 && <ul>{items.map(collection => <Collection key={collection.id}
              library={library} controller={controller} collection={collection} projects={registry.projects} busy={busy} savedCover={view.covers.get(collection.id)}
              connected={view.subscriptions.find(item => item.folderId === collection.folderId && item.collectionId === collection.id)?.projectId} />)}</ul>}
          </section>;
        })}
        {!!query && !matches.length && <p role="status">No matching screens.</p>}
        {matches.length > limit && <ActionButton label="Show more" onClick={() => setLimit(limit + PAGE)} />}
      </>}
    </div>
  </section>;
}
