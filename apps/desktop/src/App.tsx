import type { ComponentType } from 'react';
import type { DomainId, ModulePort } from '@hq/contracts';
import { MODULES, MODULE_PRESENTATION } from './modules';
import { REFERENCE_PROVIDERS } from './reference-providers';
import { PresentationShell } from './PresentationShell';
import { ReviewCloseBoundary } from '../../../modules/design/app/compose/ReviewCloseBoundary';

export function App({ modules = MODULES }: { modules?: Readonly<Record<DomainId, ComponentType<ModulePort>>> } = {}) {
  return <ReviewCloseBoundary>
    <PresentationShell modules={modules} presentation={MODULE_PRESENTATION} referenceProviders={REFERENCE_PROVIDERS} />
  </ReviewCloseBoundary>;
}
