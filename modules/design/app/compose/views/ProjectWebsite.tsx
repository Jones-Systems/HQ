import { useEffect, useId, useRef, useState } from 'react';
import type { ProjectContext } from '@hq/contracts';
import { Button } from '@hq/ui';
import { isProjectWebsite, previewAddress, validRevision, type PreviewLinks, type ProjectPreviews } from '../project-previews.ts';
import type { InteractiveWorkspace } from '../interactive-workspace.ts';
import { openPreviewSource, previewIdentity } from '../preview-navigation.ts';
import { interactiveTarget } from '../runtime-ports.ts';
import './project-website.css';

interface WebsiteProps {
  readonly project: ProjectContext;
  readonly sites: ProjectPreviews;
  readonly interactive: InteractiveWorkspace;
  readonly blocked: boolean;
}

export function ProjectWebsite({ project, sites, interactive, blocked }: WebsiteProps) {
  const [saved, setSaved] = useState<PreviewLinks>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [address, setAddress] = useState('');
  const [revision, setRevision] = useState('');
  const hint = useId();
  const mounted = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const link = saved?.links.find(entry => entry.projectId === project.id);

  useEffect(() => {
    let current = true;
    mounted.current = true;
    void sites.read().then(value => {
      if (current) setSaved(value);
    }).catch(() => { if (current) setError('Couldn’t read the website link.'); });
    return () => { current = false; mounted.current = false; };
  }, [sites, attempt]);

  function edit() {
    setAddress(link?.url ?? '');
    setRevision(link?.revision ?? '');
    setEditing(true);
    setError('');
  }

  function done() {
    setEditing(false);
    setError('');
    requestAnimationFrame(() => trigger.current?.focus());
  }

  async function save(remove = false) {
    if (!saved || pending || blocked) return;
    if (!remove && !previewAddress(address)) { setError('Use HTTPS or a local development address. Remove login details and query parameters.'); return; }
    if (!remove && !validRevision(revision.trim())) { setError('Use a short revision with letters, numbers, dots, dashes or underscores.'); return; }
    setPending(true);
    try {
      const updated = await sites.save(project, remove ? null : address, remove ? '' : revision.trim(), saved.revision);
      if (!mounted.current) return;
      setSaved(updated);
      done();
      await interactive.refresh();
    } catch {
      setError('Couldn’t save the link. Check the current address before trying again.');
      setAttempt(previous => previous + 1);
    } finally { setPending(false); }
  }

  async function open() {
    if (!link || pending || blocked) return;
    setError('');
    setPending(true);
    try {
      await interactive.refresh();
      if (!mounted.current) return;
      const snapshot = interactive.snapshot();
      const item = snapshot.items.find(candidate => isProjectWebsite(candidate) && candidate.project?.id === project.id
        && candidate.entry.relativePath === link.id && (candidate.entry.revision ?? null) === link.revision
        && interactiveTarget(candidate)?.url === link.url);
      if (!item || snapshot.error) {
        setAttempt(previous => previous + 1);
        setError('The link changed or is unavailable. Check the address and try again.');
        return;
      }
      if (!await openPreviewSource(interactive, previewIdentity(item))) setError('Couldn’t open the preview. Check that the site is running.');
    } catch { setError('Couldn’t open the website. Your link is still saved.'); }
    finally { setPending(false); }
  }

  if (!saved && !error) return null;
  return <section className="hqs-website" aria-label="Project website">
    {saved && !editing && <>
      {link && <><span title={link.url} dir="ltr">{link.url}</span>
        <Button variant="secondary" disabled={pending || blocked} onClick={() => void open()}>Open preview</Button></>}
      <Button ref={trigger} variant="ghost" disabled={pending || blocked} onClick={edit}>{link ? 'Edit link' : 'Link a website'}</Button>
    </>}
    {editing && <form onSubmit={event => { event.preventDefault(); void save(); }}
      onKeyDown={event => { if (event.key === 'Escape' && !pending) { event.stopPropagation(); done(); } }}>
      <label>Website address<input autoFocus required inputMode="url" autoComplete="off" placeholder="https://example.com"
        maxLength={2048} value={address} aria-describedby={hint} onChange={event => setAddress(event.target.value)} /></label>
      <label>Revision (optional)<input maxLength={128} value={revision} placeholder="Build or commit" onChange={event => setRevision(event.target.value)} /></label>
      <Button type="submit" disabled={pending || blocked}>Save link</Button>
      <Button type="button" variant="ghost" onClick={done} disabled={pending}>Cancel</Button>
      {link && <Button type="button" variant="ghost" disabled={pending || blocked} onClick={() => void save(true)}>Unlink</Button>}
      <p id={hint}>Opens only when you choose Preview. Use a public URL or localhost without passwords or query parameters.</p>
    </form>}
    {error && <p role="alert">{error}</p>}
    {!saved && <Button variant="ghost" onClick={() => { setError(''); setAttempt(previous => previous + 1); }}>Retry</Button>}
  </section>;
}
