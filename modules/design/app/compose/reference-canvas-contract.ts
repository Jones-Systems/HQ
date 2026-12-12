import {
  providerId, type CanvasItemDescriptor, type CanvasItemProvider, type CanvasItemRef, type ProjectId,
} from '../../canvas/src/contract.ts';
import type { AssetRef } from '../../references/src/contract.ts';
import type { EvidenceTag } from './labels.ts';

export const REFERENCES_PROVIDER_ID = providerId('hq.design.references');

export type ReferenceFace =
  | { readonly kind: 'bookmark'; readonly host: string; readonly address: string }
  | { readonly kind: 'image'; readonly asset: AssetRef }
  | { readonly kind: 'unavailable'; readonly reason: string };

export interface ReferenceCard extends CanvasItemDescriptor {
  readonly face: ReferenceFace;
  readonly meta: string;
}

export interface ReferenceCanvasProvider extends CanvasItemProvider {
  readonly tag: EvidenceTag;
  list(project: ProjectId): readonly ReferenceCard[];
  describe(ref: CanvasItemRef): ReferenceCard | null;
  subscribe(listener: () => void): () => void;
  revision(): number;
  refresh(project: ProjectId): Promise<{ readonly errors: readonly string[] }>;
  preview(ref: CanvasItemRef, signal: AbortSignal): Promise<string | null>;
}
