// Production descriptor for the compare section (HQD-INT-COMPOSE). PLACEMENT IS PROVISIONAL: `nav` and `order`
// are T14's suggested placement, put up for owner first-look review, not an owner-selected product decision.
// Cheap to evaluate: the view loads lazily, on first display.
// Fixed views are the section's layouts: the view reads `sub` from the route and the visible switcher writes it back,
// so a layout opened from the palette, a link or the switcher is the same place.
import type { ComponentType } from 'react';
import type { DesignSectionDescriptor, DesignSectionProps } from '../ui/contract.ts';

export const designModule: DesignSectionDescriptor<ComponentType<DesignSectionProps>> = {
  schema: 'hq.design.section/v1', id: 'compare', title: 'Compare', nav: 'review', order: 20,
  subRoutes: {
    fixed: [
      { id: 'strip', title: 'Strip' }, { id: 'before-after', title: 'Before / after' },
      { id: 'swipe', title: 'Swipe stage' }, { id: 'matrix', title: 'Matrix' },
    ],
    navChildren: true,
  },
  view: async () => (await import('../app/compose/views/CompareView.tsx')).CompareView,
};
