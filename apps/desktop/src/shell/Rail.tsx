import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { DOMAIN_IDS, type DomainId } from '@hq/contracts';
import { DisclosureNav, Sheet, type DomainNavSnapshot, type NavExpansionState, type NavNode } from '@hq/ui';
import type { DesignNavigationSnapshot } from '../../../../modules/design/ui/src/host-navigation';
import { DOMAIN_LABELS } from '../domain-metadata';
import { INSPIRATION, workspaceNode, workspaceTrees } from '../navigation/primary';
import { numberKeyTarget } from '../../../../modules/work/nav/keys';
import { isEditableTarget, modalDialogOpen } from '../navigation/shortcuts';
import type { Attention } from '../services/attention';
import type { ShellState } from '../state';
import { ShellIcon } from './icons';
import { sectionPresentation, useSectionNavigation, type createSectionHost, type SectionNavigation } from './section-navigation';

export interface NavigationTree {
  readonly projectId: string;
  readonly destinations: ShellState['destinations'];
  readonly design: DesignNavigationSnapshot | null;
  readonly designSource: DomainNavSnapshot;
  readonly designNodes: readonly NavNode[];
  readonly wiki: boolean;
  readonly sections: ReturnType<typeof createSectionHost>;
  readonly chooseWikiPage: () => void;
  readonly lastWorkPage: string;
  readonly choose: (domain: DomainId, destination: string) => void;
}

export interface RailProps {
  readonly current: DomainId;
  readonly settingsOpen: boolean;
  readonly compact: boolean;
  readonly onNavigate: (domain: DomainId) => void;
  readonly onOpenSettings: (opener: HTMLElement) => void;
  readonly onToggle?: () => void;
  readonly attention?: Readonly<Partial<Record<DomainId, Attention>>>;
  readonly onSetupDock?: (element: HTMLDivElement | null) => void;
  readonly tree?: NavigationTree;
  /** Narrow windows always fold. This is a temporary sheet, independent of the saved desktop width. */
  readonly drawerOpen?: boolean;
  readonly onDrawerChange?: (open: boolean) => void;
}

const MOVES: Readonly<Record<string, (index: number, count: number) => number>> = {
  ArrowDown: (index, count) => (index + 1) % count,
  ArrowUp: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_index, count) => count - 1,
};

interface DomainListProps extends RailProps {
  readonly live: SectionNavigation | null;
  readonly open: (domain: DomainId) => boolean;
  readonly disclose: (domain: DomainId, open: boolean) => void;
  readonly reveal: (domain: DomainId) => void;
  readonly initialDomain?: DomainId;
  readonly initialFocus?: RefObject<HTMLButtonElement | null>;
  readonly designExpansion?: NavExpansionState;
  readonly onDesignExpansion: (state: NavExpansionState) => void;
}

/** A roving set of four domain buttons. Each adjacent disclosure is independent of navigation. */
function DomainList({ current, settingsOpen, compact, attention, tree, live, onNavigate, open, disclose, reveal, drawerOpen, initialDomain, initialFocus,
  designExpansion, onDesignExpansion, onDrawerChange, onToggle }: DomainListProps) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const focusedPage = useRef<HTMLElement | null>(null);
  const source = tree?.design?.source ?? null;
  const projectId = tree?.projectId ?? '';
  const design = tree?.designSource;
  const available = (domain: DomainId) => Boolean(!compact && tree && (domain === 'design' ? source : domain !== 'wiki' || tree.wiki));
  const branch = (domain: DomainId) => `${id}-${domain}-pages`;
  const destination = tree?.destinations[current];
  const designDestination = tree?.design?.sampleDestination ?? tree?.destinations.design;
  let active: string | null = null;
  if (!settingsOpen && tree && destination) {
    if (current === 'design') {
      if (design?.status === 'ready' && designDestination) active = source?.currentId(projectId, designDestination) ?? null;
    } else if (live?.domain === 'work') {
      if (live.page && live.page !== 'plan') active = `work:${live.page}`;
    } else if (live?.domain === 'wiki') active = live.current;
    else active = workspaceNode(current, destination, tree.lastWorkPage);
  }

  useLayoutEffect(() => {
    const root = list.current;
    if (!root || settingsOpen) return;
    const selected = root.querySelector<HTMLElement>('.shell-pages [aria-current="page"]') ??
      root.querySelector<HTMLElement>('.wiki-side-repo[data-within]');
    // The Wiki replaces the static destinations after its setup check. Keep the focused row.
    const previous = focusedPage.current;
    if (previous && !previous.isConnected && document.activeElement === document.body && !compact) {
      const match = Array.from(root.querySelectorAll<HTMLElement>('[data-hq-nav-id]')).find(item =>
        item.dataset.hqNavId === previous.dataset.hqNavId);
      (match ?? selected ?? root.querySelector<HTMLElement>('[data-rail-item][aria-current]'))?.focus();
    }
    const target = selected && !selected.closest('[hidden]') ? selected : root.querySelector<HTMLElement>('[data-rail-item][aria-current]');
    target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [active, current, settingsOpen, compact, live?.domain]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-rail-item]')];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const domain = DOMAIN_IDS[index];
    if (!domain) return;
    const move = MOVES[event.key];
    if (move) {
      event.preventDefault();
      items[move(index, items.length)]?.focus();
    } else if (event.key === 'ArrowRight' && (available(domain) || (compact && (onDrawerChange || onToggle)))) {
      event.preventDefault();
      if (compact) reveal(domain);
      else if (!open(domain)) disclose(domain, true);
      else document.getElementById(branch(domain))?.querySelector<HTMLButtonElement>('button')?.focus();
    } else if (event.key === 'ArrowLeft' && available(domain) && open(domain)) {
      event.preventDefault();
      disclose(domain, false);
    }
  };

  const onPageKey = (event: KeyboardEvent<HTMLElement>, domain: DomainId) => {
    if (settingsOpen || !tree || current !== domain || event.defaultPrevented || event.nativeEvent.isComposing || modalDialogOpen()) return;
    if (domain === 'work') {
      const next = numberKeyTarget(event.nativeEvent);
      if (next) { event.preventDefault(); tree.choose(domain, next); return; }
    }
    if (!live) return;
    if (live.domain === 'wiki') return live.onHistoryKey(event);
    if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat && event.key.toLowerCase() === 'n' && !isEditableTarget(event.target)) {
      event.preventDefault();
      if (live.domain === 'work') live.capture(); else live.newDraft();
      return;
    }
    if (live.domain === 'work') live.undo(event);
  };

  return <div className="shell-domain-list" ref={list}>
    <nav className="shell-domain-switches" aria-label="Domains" onKeyDown={onKeyDown}>
      {DOMAIN_IDS.map(domain => {
        const note = attention?.[domain];
        const selected = !settingsOpen && current === domain;
        return <button key={domain} type="button" className={note ? `shell-rail-item is-${note.tone}` : 'shell-rail-item'}
          ref={domain === (initialDomain ?? current) ? initialFocus : undefined} data-rail-item={domain} title={DOMAIN_LABELS[domain]}
          aria-label={DOMAIN_LABELS[domain]}
          data-wk-capture-target={selected && live?.domain === 'work' && (compact ? !drawerOpen : !open(domain)) ? 'nav' : undefined}
          onKeyDown={event => onPageKey(event, domain)}
          aria-current={selected ? 'page' : undefined} tabIndex={domain === current ? 0 : -1}
          aria-describedby={note ? `${id}-${domain}` : undefined} data-rail-status={note?.word}
          onClick={event => {
            if (compact && selected && (onDrawerChange || onToggle)) {
              event.currentTarget.focus();
              reveal(domain);
              return;
            }
            if (available(domain) && current === domain && !open(domain)) disclose(domain, true);
            onNavigate(domain);
          }}>
          {selected && (!available(domain) || !open(domain) || !active) && <span className="shell-rail-pill" aria-hidden="true" />}
          <span className="shell-rail-glyph">
            <ShellIcon name={domain} />
            {note && <span className={`hq-status hq-status--${note.tone} shell-rail-pip`} data-rail-pip={note.tone} aria-hidden="true"><span className="hq-status-shape" /></span>}
          </span>
          <span className="shell-rail-label">{DOMAIN_LABELS[domain]}</span>
        </button>;
      })}
    </nav>
    {DOMAIN_IDS.map(domain => {
      const note = attention?.[domain];
      return note && <span key={domain} id={`${id}-${domain}`} hidden>{DOMAIN_LABELS[domain]}: {note.word}</span>;
    })}
    {tree && DOMAIN_IDS.filter(available).map(domain => {
      const expanded = open(domain);
      const label = `${expanded ? 'Collapse' : 'Expand'} ${DOMAIN_LABELS[domain]}`;
      const nodes = domain === 'design' ? tree.designNodes : workspaceTrees[domain];
      const location = domain === 'design' ? designDestination ?? null : tree.destinations[domain];
      return <div key={domain} className="shell-branch" data-domain={domain}>
        <button className="shell-disclosure" type="button" title={label} aria-label={label}
          aria-expanded={expanded} aria-controls={branch(domain)} onClick={() => disclose(domain, !expanded)}>
          <ShellIcon name={expanded ? 'chevron' : 'separator'} />
        </button>
        <div id={branch(domain)} hidden={!expanded} className="shell-pages"
          onFocusCapture={event => { focusedPage.current = event.target; }}
          onBlurCapture={event => { if (event.relatedTarget) focusedPage.current = null; }}
          onKeyDown={event => onPageKey(event, domain)} onKeyDownCapture={event => {
            if (event.key !== 'ArrowLeft' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
            const button = event.target;
            if (!(button instanceof HTMLButtonElement) || button.closest('.hq-nav-list .hq-nav-list') ||
                button.closest('.hq-nav-row')?.querySelector('[aria-expanded="true"]')) return;
            event.preventDefault();
            list.current?.querySelector<HTMLElement>(`[data-rail-item="${domain}"]`)?.focus();
          }}>
          {expanded && (domain === 'wiki' && live?.domain === 'wiki' ? live.render(tree.chooseWikiPage) :
            <DisclosureNav label={domain === 'design' ? 'Design' : `${DOMAIN_LABELS[domain]} sections`}
              projectId={projectId} nodes={nodes} destination={location} currentId={domain === current ? active : null}
              presentation={domain === current ? sectionPresentation(live, !!drawerOpen) : undefined}
              {...(domain === 'design' && design ? {
                status: design.status === 'idle' ? 'loading' as const : design.status, limited: design.model.limited,
                ...(design.status === 'ready' ? { expansion: designExpansion, onExpansionChange: onDesignExpansion } : {}),
              } : {})}
              onNavigate={next => tree.choose(domain, next)} />)}
        </div>
      </div>;
    })}
  </div>;
}

export function Rail(props: RailProps) {
  const { current, settingsOpen, compact, onOpenSettings, onToggle, drawerOpen, onDrawerChange, tree } = props;
  const navigation = useSectionNavigation(tree?.sections);
  const live = !settingsOpen && navigation?.domain === current ? navigation : null;
  const [overrides, setOverrides] = useState<Partial<Record<DomainId, boolean>>>({});
  const [drawerDomain, setDrawerDomain] = useState<DomainId>();
  useLayoutEffect(() => { if (!drawerOpen) setDrawerDomain(undefined); }, [drawerOpen]);
  const [designExpansion, setDesignExpansion] = useState<NavExpansionState>(() => ({
    projectId: tree?.projectId ?? '', locationKey: '', expandedIds: [INSPIRATION],
  }));
  const currentButton = useRef<HTMLButtonElement>(null);
  const permanentSettings = useRef<HTMLButtonElement>(null);
  const toggleButton = useRef<HTMLButtonElement>(null);
  const focusedInside = useRef<HTMLElement | null>(null);
  // Automatic folds and keyboard toggles can remove the focused page without a blur event.
  useLayoutEffect(() => {
    const previous = focusedInside.current;
    if (compact && !drawerOpen && previous && !previous.isConnected && document.activeElement === document.body) {
      toggleButton.current?.focus();
    }
  }, [compact, drawerOpen]);
  const location = tree?.design?.sampleDestination ?? tree?.destinations.design;
  const destination = current === 'design' ? location : tree?.destinations[current];
  // Follow links and palette picks, but respect manual collapse until the location changes.
  useLayoutEffect(() => {
    setOverrides(previous => previous[current] === false ? { ...previous, [current]: undefined } : previous);
  }, [current, destination, tree?.projectId]);
  const open = (domain: DomainId) => overrides[domain] ?? domain === current;
  const disclose = (domain: DomainId, expanded: boolean) => setOverrides(previous => ({
    ...previous, [domain]: expanded === (domain === current) ? undefined : expanded,
  }));
  const reveal = (domain: DomainId) => {
    disclose(domain, true);
    if (onDrawerChange) {
      setDrawerDomain(domain);
      onDrawerChange(true);
    } else onToggle?.();
  };
  const list = { ...props, live, open, disclose, reveal, designExpansion, onDesignExpansion: setDesignExpansion };

  const settings = (inSheet: boolean) => <button type="button" className="shell-rail-item shell-rail-settings"
    ref={inSheet ? undefined : permanentSettings} data-rail-item="settings" title="Settings" aria-label="Settings"
    aria-current={settingsOpen ? 'page' : undefined} onClick={event => {
      if (inSheet) onDrawerChange?.(false);
      onOpenSettings(permanentSettings.current ?? event.currentTarget);
    }}>
    {settingsOpen && <span className="shell-rail-pill" aria-hidden="true" />}
    <ShellIcon name="settings" /><span className="shell-rail-label">Settings</span>
  </button>;
  const toggleLabel = onToggle ? compact ? 'Expand navigation' : 'Collapse navigation' : 'Open navigation';
  return <>
    <aside className={compact ? 'shell-rail is-compact' : 'shell-rail'} aria-label="HQ navigation"
      onFocusCapture={event => { focusedInside.current = event.target; }}
      onBlurCapture={event => { if (event.relatedTarget) focusedInside.current = null; }}
      inert={drawerOpen || undefined} aria-hidden={drawerOpen || undefined}>
      <div className="shell-nav-head">
        {!compact && <span className="shell-mark">
          <svg aria-hidden="true" width="19" height="19" viewBox="0 0 20 20" fill="none">
            <path d="m2 6 8-4 8 4-8 4z" fill="currentColor" />
            <path d="m2 10 8 4 8-4M2 14l8 4 8-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>HQ
        </span>}
        {(onToggle || onDrawerChange) && <button type="button" className="shell-rail-item shell-rail-toggle" ref={toggleButton}
          title={toggleLabel} aria-label={toggleLabel} aria-haspopup={onToggle ? undefined : 'dialog'}
          aria-keyshortcuts={'Meta+\\ Control+\\'} onClick={event => {
            event.currentTarget.focus();
            if (onToggle) onToggle(); else onDrawerChange?.(true);
          }}>
          <ShellIcon name="navigation" />
        </button>}
      </div>
      <DomainList {...list} />
      <div ref={props.onSetupDock} className="shell-setup-slot" hidden={settingsOpen} />
      {settings(false)}
    </aside>
    {onDrawerChange && <Sheet title="Navigation" className="shell-tree-sheet" open={!!drawerOpen}
      side="start" initialFocusRef={currentButton} onClose={() => onDrawerChange(false)}>
      <div className="shell-rail">
        <DomainList {...list} live={drawerOpen ? live : null} compact={false} initialDomain={drawerDomain} initialFocus={currentButton} />
        {settings(true)}
      </div>
    </Sheet>}
  </>;
}
