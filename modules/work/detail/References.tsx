import { useId, useState } from 'react';
import { Button, FieldError, fieldErrorProps, StatusChip } from '@hq/ui';
import { isSafeUrl, LIMITS, REFERENCE_KINDS, REFERENCE_LABEL, type ItemReference, type ReferenceInput, type UrlReference } from '../core';

// Ordinary Planner links remain independent of the optional HQ reference mount.
// Without project context HQ envelopes remain readable, with no mutation controls.

type UrlKind = UrlReference['kind'];

function webHost(url: string): string {
  if (typeof url !== 'string' || !isSafeUrl(url)) return '';
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

function WebReference({ reference }: { reference: UrlReference }) {
  const { kind, label, url } = reference;
  const host = webHost(url);
  return (
    <>
      <span className="work-link-kind">{REFERENCE_LABEL[kind]}</span>
      {host
        ? <a className="work-link-body" href={url} target="_blank" rel="noopener noreferrer">{label || url}<span className="hq-sr-only"> (opens outside HQ)</span></a>
        : <span className="work-link-body">{label || url}</span>}
      {host && <span className="hq-meta">{host}</span>}
    </>
  );
}

/** The write form of the current links, unchanged. */
function inputsOf(references: readonly ItemReference[]): ReferenceInput[] {
  return references.map((ref) => (ref.kind === 'hq'
    ? { id: ref.id, kind: 'hq', label: ref.label, target: ref.target }
    : { id: ref.id, kind: ref.kind, label: ref.label, url: ref.url }));
}

/** `social` → `Social`: the domain and kind as words, not identifiers. */
const words = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export interface ReferencesProps {
  references: readonly ItemReference[];
  onSave(next: ReferenceInput[]): Promise<string | null>;
  disabled?: boolean;
  hideHq?: boolean;
}

export function References({ references, onSave, disabled, hideHq }: ReferencesProps) {
  const id = useId();
  const [adding, setAdding] = useState<{ kind: UrlKind; label: string; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async (next: ReferenceInput[]) => {
    const problem = await onSave(next);
    setError(problem);
    return problem;
  };

  const add = async () => {
    if (!adding) return;
    const problem = await save([...inputsOf(references), { kind: adding.kind, label: adding.label.trim(), url: adding.url.trim() }]);
    // Anything typed since stays in the form.
    if (!problem) setAdding((current) => (current === adding ? null : current));
  };

  return (
    <div className="work-links">
      {references.length === 0 && !adding && <p className="work-empty-line">No links.</p>}
      <ul className="work-link-list">
        {references.filter((ref) => !hideHq || ref.kind !== 'hq').map((ref) => (
          <li key={ref.id} className={`work-link${ref.kind === 'hq' ? ' work-link--hq' : ''}`}>
            {ref.kind === 'hq' ? (
              <>
                <span className="work-link-kind">{words(ref.target.domain)} · {words(ref.target.kind)}</span>
                <span className="work-link-body">
                  <span className="work-link-title">{ref.target.title}</span>
                  <span className="hq-meta" {...(ref.target.sourceRevision ? { title: `Source revision ${ref.target.sourceRevision}` } : {})}>
                    Title as saved. Read-only here; following it never starts anything.
                  </span>
                </span>
                <StatusChip tone="unknown" label="Not resolved" />
              </>
            ) : <WebReference reference={ref} />}
            <Button size="sm" variant="ghost" disabled={disabled || ref.kind === 'hq'} onClick={() => void save(inputsOf(references).filter((r) => r.id !== ref.id))}>Remove</Button>
          </li>
        ))}
      </ul>
      {adding ? (
        <fieldset className="work-link-form">
          <legend>Add a link</legend>
          <label className="work-field">
            <span className="work-field-label">Kind</span>
            <select className="work-input" value={adding.kind} onChange={(event) => setAdding({ ...adding, kind: event.target.value as UrlKind })}>
              {REFERENCE_KINDS.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
            </select>
          </label>
          <label className="work-field">
            <span className="work-field-label">Label</span>
            <input className="work-input" value={adding.label} maxLength={LIMITS.referenceLabel} onChange={(event) => setAdding({ ...adding, label: event.target.value })} />
          </label>
          <label className="work-field work-field--wide">
            <span className="work-field-label">Web address (http or https)</span>
            <input className="work-input" type="url" value={adding.url} maxLength={LIMITS.referenceUrl} spellCheck={false} {...fieldErrorProps(`${id}-error`, error)} onChange={(event) => setAdding({ ...adding, url: event.target.value })} />
          </label>
          <span className="work-date-form-actions">
            <Button size="sm" variant="ghost" onClick={() => { setAdding(null); setError(null); }}>Cancel</Button>
            <Button size="sm" variant="primary" onClick={() => void add()}>Save link</Button>
          </span>
        </fieldset>
      ) : (
        <Button size="sm" variant="ghost" disabled={disabled || references.length >= LIMITS.references} onClick={() => setAdding({ kind: 'url', label: '', url: '' })}>+ Add link</Button>
      )}
      <FieldError id={`${id}-error`} announce>{error}</FieldError>
    </div>
  );
}
