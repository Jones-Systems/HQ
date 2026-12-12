/** Where the route points inside Components: its views are "tokens", "motion" and "item/<id>" for one library entry. */
import { itemIdOf } from '../../ui/src/navigation.ts';

export type ComponentsRouteView = 'components' | 'tokens' | 'motion';

/** "tokens" and "motion" are views, "item/<id>" is a library entry, and nothing (or anything else) is the library. */
export function componentsRoute(sub: string | null | undefined): { readonly view: ComponentsRouteView; readonly itemId: string | null } {
  if (sub === 'tokens' || sub === 'motion') return { view: sub, itemId: null };
  return { view: 'components', itemId: typeof sub === 'string' ? itemIdOf(sub) : null };
}
