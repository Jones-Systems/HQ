import { useEffect } from 'react';
import { useToast, type ToastApi } from '@hq/ui';
import { isDirty, socialSession, type SocialSession, type SocialSessionState } from '../core';
import { SocialDomain, type SocialDomainProps } from './SocialDomain';

const NOTICE_MS = 20_000;

/** Drafts whose text exists only in this window. A new draft counts once something is typed in it. */
function unsavedDrafts({ editors }: SocialSessionState): number {
  return Object.entries(editors).filter(([key, editor]) => !key.startsWith('change:') && isDirty(editor)
    && (editor.base !== null || `${editor.fields.title}${editor.fields.body}`.trim() !== '')).length;
}

const guarded = new WeakSet<SocialSession>();

/**
 * Social keeps unsaved text in memory only, so quitting, closing or reloading HQ would drop it. The first attempt is
 * held and explained. Another attempt while that notice is up leaves, so an unreachable service cannot keep HQ open.
 * The guard outlives the page: drafts stay in the session while the person works in another domain.
 */
export function holdUnsavedDrafts(session: SocialSession, toast: ToastApi, host: Window = window): void {
  if (guarded.has(session)) return;
  guarded.add(session);
  let notice: string | undefined;
  let told: SocialSessionState['editors'] | undefined;
  host.addEventListener('beforeunload', (event) => {
    const state = session.getState();
    const count = unsavedDrafts(state);
    if (!count || told === state.editors) return;
    event.preventDefault();
    told = state.editors;
    notice = toast.show({
      ...(notice ? { id: notice } : {}), tone: 'warning', duration: NOTICE_MS,
      title: count === 1 ? 'A Social draft is not saved' : `${count} Social drafts are not saved`,
      description: 'Save in Social → Library, or close HQ again to leave without saving.',
      onDismiss: () => { told = undefined; notice = undefined; },
    });
  });
  session.subscribe(() => { if (notice && !unsavedDrafts(session.getState())) toast.dismiss(notice); });
}

/** The mounted domain with its guard. It wraps `SocialDomain.tsx` because that file is registered as profile storage. */
export function GuardedSocialDomain(props: SocialDomainProps) {
  const session = socialSession(props.context.id);
  const toast = useToast();
  const { example } = props;
  useEffect(() => { if (!example) holdUnsavedDrafts(session, toast); }, [session, toast, example]);
  return <SocialDomain {...props} />;
}
