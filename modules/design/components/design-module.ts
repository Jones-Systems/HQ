// Production descriptor for the components section (HQD-INT-COMPOSE). PLACEMENT IS PROVISIONAL: `nav` and `order`
// are T14's suggested placement, put up for owner first-look review, not an owner-selected product decision.
// Cheap to evaluate: the view loads lazily, on first display.
// The route decides the view: `tokens`, `motion`, or `item/<id>` for one library entry; no sub is the library. The
// composed view maps it with app/compose/components-route.ts, and an entry this library does not have is said so.
import type { ComponentType } from 'react';
import type { DesignSectionDescriptor, DesignSectionProps } from '../ui/contract.ts';

export const designModule: DesignSectionDescriptor<ComponentType<DesignSectionProps>> = {
  schema: 'hq.design.section/v1', id: 'components', title: 'Components', nav: 'resources', order: 20,
  subRoutes: { fixed: [{ id: 'tokens', title: 'Tokens' }, { id: 'motion', title: 'Motion' }], navChildren: true, itemPrefix: 'item' },
  view: async () => (await import('../app/compose/views/ComponentsView.tsx')).ComponentsView,
};
