import { useState } from 'react';
import { ReferenceGraphPanel } from '../../../references/ui/ReferenceGraphPanel.tsx';
import { ReferenceLibraryPanel } from '../../../references/ui/ReferenceLibraryPanel.tsx';
import type { ProjectRef, ReferenceTasteSubject } from '../../../references/ui/view-model.ts';
import '../../../references/ui/references.css';
import type { ReferencesEnvironment } from './env.ts';
import { PacketImport } from './PacketImport.tsx';
import { ScreenshotImport } from './ScreenshotImport.tsx';
import { useScreenshotImporter } from './use-screenshot-importer.ts';

export interface ReferencesSectionProps {
  readonly env: ReferencesEnvironment;
  readonly currentProject: ProjectRef | null;
  readonly onShowProjects?: () => void;
  /** "Rate taste" on a card, in the lightbox and on a save. The composed view decides where it goes. */
  readonly onSendToTaste?: (subject: ReferenceTasteSubject) => void;
  /** Ids of references already waiting for a Taste rating; their cards say so. */
  readonly queuedForTaste?: readonly string[];
  readonly onCopyAddress?: ((url: string) => Promise<void>) | undefined;
  /** Where bulk import (bundles, recordings, HTML) lives. */
  readonly onOpenImports?: () => void;
}

/** Reset queued files, in-flight previews and drafts at a workspace boundary, even for matching reference IDs. */
export function ReferencesSection(props: ReferencesSectionProps) {
  const { library, graph } = props.env;
  const [binding, setBinding] = useState({ library, graph, key: 0 });
  if (binding.library !== library || binding.graph !== graph) setBinding({ library, graph, key: binding.key + 1 });
  return <WorkspaceReferences key={binding.key} {...props} />;
}

function WorkspaceReferences({ env, currentProject, onShowProjects, onSendToTaste, queuedForTaste, onOpenImports, onCopyAddress }: ReferencesSectionProps) {
  const importer = useScreenshotImporter(env, { onSendToTaste });
  return <section aria-label="References">
    <ReferenceGraphPanel graph={env.graph} currentProject={currentProject} hideWhenEmpty
      previewUrl={env.previewUrl} previewImage={env.previewImage}>
      {(flowControls) => <ReferenceLibraryPanel library={env.library} currentProject={currentProject}
        previewUrl={env.previewUrl} previewImage={env.previewImage}
        flowControls={<>{flowControls}<PacketImport env={env} /></>}
        importControls={(disabled) => <ScreenshotImport importer={importer} disabled={disabled} onOpenImports={onOpenImports} />}
        onShowProjects={onShowProjects} onSendToTaste={onSendToTaste} queuedForTaste={queuedForTaste} onOpenImports={onOpenImports}
        onCopyAddress={onCopyAddress} onDropFiles={importer.addFiles} onImportFromLink={importer.addFiles} revealed={importer.revealed} />}
    </ReferenceGraphPanel>
  </section>;
}
