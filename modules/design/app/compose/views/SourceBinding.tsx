import { useId } from 'react';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';
import type { CaptureDestination } from '../source-binding.ts';
import { InteractiveAction } from './InteractiveAction.tsx';
import './project-website.css';

interface Props {
  readonly item: InteractiveCatalogItem;
  readonly destination: CaptureDestination;
  readonly pending: string | null;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly onSave: (id: string | null) => void;
}

export function SourceBinding({ item, destination, pending, value, onChange, onSave }: Props) {
  const hint = useId();
  const current = destination.projectId ?? '';
  const projects = destination.projects.filter(project => project.id !== item.entry.sourceProjectId);
  const names = new Set(['Keep separate', 'Missing project']);
  const duplicates = new Set<string>();
  for (const { name } of projects) {
    if (names.has(name)) duplicates.add(name);
    names.add(name);
  }
  const options = projects.map(({ id, name }) => ({ id, label: duplicates.has(name) ? `${name} · ${id}` : name }));
  const saved = options.find(project => project.id === current)?.label;
  const missing = !!current && !saved;
  const changed = value !== current;
  const target = changed && value ? value : null;
  const label = !current ? 'Link project' : target ? 'Replace link' : 'Unlink project';
  const reason = pending ?? (!current && !target ? projects.length ? 'Choose a saved project first.' : 'Create a project first.' : null);

  return <>
    <div className="hqs-binding">
      <label><span>Save captures to</span>
        <select value={value} aria-describedby={hint} disabled={!!pending} onChange={event => onChange(event.currentTarget.value)}
          onKeyDown={event => {
            if (event.key === 'Escape' && changed) { event.stopPropagation(); onChange(current); }
          }}>
          <option value="">Keep separate</option>
          {missing && <option disabled value={current}>Missing project</option>}
          {options.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <InteractiveAction size="md" variant={changed ? 'secondary' : 'ghost'} reason={reason}
        onClick={() => { if (!reason) onSave(target); }}>{label}</InteractiveAction>
    </div>
    <p id={hint} className="hqw-muted hqs-binding-note" role="status">
      {missing ? 'The linked project is missing. Replace the link or unlink it.'
        : saved ? <>Currently linked to <strong>{saved}</strong>. Earlier captures stay in place.</>
        : projects.length ? 'New captures stay with this source unless you link a project.'
        : 'Captures stay separate. Create a project, then refresh sources to link it.'}
    </p>
  </>;
}
