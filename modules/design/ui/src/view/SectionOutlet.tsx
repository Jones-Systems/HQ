import { lazy, useLayoutEffect, useMemo, useState, type ComponentType, type LazyExoticComponent } from 'react';
import type { ProjectContext, ResolvedAppearance } from '@hq/contracts';
import { ErrorBoundary, InlineNotice, Skeleton } from '@hq/ui';
import type { DesignLocation, DesignSectionProps, SectionStateHandle } from '../../contract.ts';
import type { RegisteredSection } from '../registry.ts';
import { surfaceProps } from '../theme.ts';
import { Opening } from './Opening.tsx';

export type SectionView = ComponentType<DesignSectionProps>;

// One lazy wrapper per registered section, so section code loads once, on first view.
const lazyViews = new WeakMap<RegisteredSection<SectionView>, LazyExoticComponent<SectionView>>();
function lazyView(section: RegisteredSection<SectionView>): LazyExoticComponent<SectionView> {
  let view = lazyViews.get(section);
  if (!view) {
    view = lazy(async () => ({ default: await section.view() }));
    lazyViews.set(section, view);
  }
  return view;
}

// The session owns one stable handle per project and section. A committed
// visit skips the extra loading frame on return. Never cache the UI or data.
const visits = new WeakMap<SectionStateHandle, { project: string; view: LazyExoticComponent<SectionView> }>();
function SectionContent({ view: View, props }: { view: LazyExoticComponent<SectionView>; props: DesignSectionProps }) {
  useLayoutEffect(() => {
    visits.set(props.state, { project: props.context.id, view: View });
  }, [props.state, props.context.id, View]);
  return <View {...props} />;
}

/** Shaped like a section (heading row, then content blocks) and shown only when loading takes a moment. */
function SectionLoading({ title }: { readonly title: string }) {
  return <div className="hqd-section-loading hq-enter-fade" aria-busy="true">
    <p className="hq-sr-only" role="status">Loading {title}…</p>
    <div className="hqd-section-loading-head"><Skeleton width="180px" /><Skeleton width="72px" /></div>
    <div className="hqd-section-loading-body"><Skeleton shape="block" height="160px" /><Skeleton shape="block" height="160px" /><Skeleton shape="block" height="160px" /></div>
  </div>;
}

/** A failure stays inside the section, says what was kept and offers another try; navigation keeps working. */
function SectionFailed({ title, retry }: { readonly title: string; readonly retry: () => void }) {
  return <div className="hqd-section-failed">
    <InlineNotice tone="danger" live="assertive" title={`${title} could not be shown`} actions={[{ label: 'Try again', onAction: retry }]}>
      The rest of Design keeps working, and nothing you saved was changed.
    </InlineNotice>
  </div>;
}

export interface SectionOutletProps {
  readonly section: RegisteredSection<SectionView>;
  readonly context: ProjectContext;
  readonly appearance: ResolvedAppearance;
  /** Already the section's own handle: data only for a section with sub-routes (the chrome derives it). */
  readonly state: SectionStateHandle;
  /** The effective view and whether the route named it; passed straight to the section. Changing them never remounts it. */
  readonly sub: string | null;
  readonly subExplicit: boolean;
  readonly navigateSub: (sub: string | null) => void;
  readonly navigate: (location: DesignLocation) => void;
  readonly propose: (projectId: string, label: string, origin: 'section') => void;
  readonly onCommand: (sectionId: string, listener: (commandId: string) => void) => () => void;
}

export function SectionOutlet({ section, context, appearance, state, sub, subExplicit, navigateSub, navigate, propose, onCommand }: SectionOutletProps) {
  const [attempt, setAttempt] = useState(0);
  const View = useMemo(() => lazyView(section), [section, attempt]);
  // A lazy section that failed to load stays failed, so another attempt also loads its code again.
  const retry = () => { lazyViews.delete(section); setAttempt((current) => current + 1); };
  const props: DesignSectionProps = useMemo(() => ({
    context, appearance, sectionId: section.id, state, sub, subExplicit, navigateSub, navigate,
    proposeProjectSwitch: (projectId: string, label: string) => propose(projectId, label, 'section'),
    surface: surfaceProps,
    onCommand: (listener: (commandId: string) => void) => onCommand(section.id, listener),
  }), [context, appearance, section.id, state, sub, subExplicit, navigateSub, navigate, propose, onCommand]);
  const last = visits.get(state);
  return <ErrorBoundary resetKeys={[section.id, context.id, attempt]} fallback={() => <SectionFailed title={section.title} retry={retry} />}>
    <Opening key={JSON.stringify([context.id, section.id, attempt])} fallback={<SectionLoading title={section.title} />}
      visited={last?.view === View && last.project === context.id}>
      <SectionContent view={View} props={props} />
    </Opening>
  </ErrorBoundary>;
}
