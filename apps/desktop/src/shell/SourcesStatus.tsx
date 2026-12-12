import { useEffect, useId, useRef, useState } from 'react';
import { usePresence } from '@hq/ui';
import { Connections } from '../Connections';
import { useDataSources } from '../settings/DataSources';
import { SOURCE_NAMES, type DataSource } from '../services/data-source-status';
import { summarizeSources } from '../services/attention';
import { ShellIcon } from './icons';

export interface SourcesStatusProps {
  /** Opens Settings at `source` (or at the top). `opener` is where focus returns when Settings closes. */
  readonly onManage: (source: DataSource | null, opener: HTMLElement) => void;
}

/**
 * One top-bar entry for data-source status: the worst status's shape and wording, every source's words in
 * its name, and a popover with each source's row (open its settings, or recheck it). Opening the popover runs no
 * check; only an explicit recheck does.
 */
export function SourcesStatus({ onManage }: SourcesStatusProps) {
  const { statuses } = useDataSources();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const presence = usePresence<HTMLDivElement>(open, { motion: 'drop' });
  const summary = summarizeSources(statuses);
  const label = summary.level === 'stale' && summary.count > 1
    ? `${summary.count} sources need a check`
    : summary.sentence.replace(/^(\d+) /u, '$1 sources ');
  const full = (Object.keys(statuses) as DataSource[]).map((source) => `${SOURCE_NAMES[source]}: ${statuses[source].text}`).join('; ');

  const close = (refocus: boolean) => { setOpen(false); if (refocus) trigger.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('.shell-popover button')?.focus();
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const manage = (source: DataSource | null) => {
    setOpen(false);
    if (trigger.current) onManage(source, trigger.current);
  };

  return (
    <div ref={root} className="shell-sources"
      onBlur={(event) => { if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={(event) => { if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); } }}>
      <button ref={trigger} type="button" className="shell-chip" aria-label={`Data sources: ${full}`} title={full}
        aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => (open ? close(false) : setOpen(true))}>
        <span className={`hq-status hq-status--${summary.tone}`} aria-hidden="true"><span className="hq-status-shape" /></span>
        <span className="shell-chip-label">{label}</span>
        <span className="shell-chip-short" aria-hidden="true">Sources</span>
        <ShellIcon name="chevron" className="shell-chevron" />
      </button>
      {presence.mounted && (
        <div id={panelId} ref={presence.ref} {...presence.props} className="shell-popover shell-popover--end" data-hq-overlay="open"
          inert={!open || undefined}>
          <Connections onManage={(source) => manage(source ?? null)} />
          <div className="shell-popover-foot">
            <button type="button" className="shell-link-button" onClick={() => manage(null)}>
              Manage in Settings <ShellIcon name="separator" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
