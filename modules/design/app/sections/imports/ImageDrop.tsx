import { useState, type DragEvent, type ReactNode } from 'react';
import { MAX_IMPORT_IMAGES } from '../../compose/capabilities.ts';
import './image-drop.css';

const filesOnly = 'Drop individual PNG, JPEG or still WebP files. Folders and links aren’t supported.';
const isFileTransfer = ({ types }: DataTransfer) => types?.length === 1 && types[0] === 'Files';

// Read only the transfer metadata while the drop event is live. The controller checks access before reading bytes.
function droppedFiles(transfer: DataTransfer): readonly File[] | string {
  if (!isFileTransfer(transfer)) return filesOnly;
  const { files, items } = transfer;
  if (!files?.length) return filesOnly;
  if (files.length > MAX_IMPORT_IMAGES) return `Choose up to ${MAX_IMPORT_IMAGES} images at a time.`;
  if (items) {
    if (items.length !== files.length) return filesOnly;
    for (const item of items) {
      if (item.kind !== 'file') return filesOnly;
      const entry = item.webkitGetAsEntry?.();
      if (entry && (entry.isDirectory || !entry.isFile)) return filesOnly;
    }
  }
  const selection = Array.from(files);
  return selection.every((file) => file instanceof File && !file.webkitRelativePath) ? selection : filesOnly;
}

/** Cancel drops elsewhere on the Imports page, including during review and in sample workspaces. */
export function preventImportDrop(event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();
  if (event.type === 'dragover' && event.dataTransfer) event.dataTransfer.dropEffect = 'none';
}

export function ImageDrop({ disabled, select, children }: {
  readonly disabled: boolean;
  readonly select: (files: readonly File[]) => void;
  readonly children?: ReactNode;
}) {
  const [over, setOver] = useState<'files' | 'unsupported' | null>(null);
  const [warning, setWarning] = useState('');
  const active = over === 'files' && !disabled;
  const drag = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const transfer = event.dataTransfer;
    if (!transfer) return;
    const allowed = isFileTransfer(transfer);
    transfer.dropEffect = !disabled && allowed ? 'copy' : 'none';
    setOver(allowed ? 'files' : 'unsupported');
  };
  return <div className="hqd-imports__image-drop" data-active={active} data-disabled={disabled}
    onDragEnter={drag} onDragOver={drag}
    onDragLeave={(event) => {
      if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
      setOver(null);
    }}
    onDrop={(event) => {
      preventImportDrop(event);
      setOver(null);
      if (disabled) return;
      let files: readonly File[] | string;
      try { files = droppedFiles(event.dataTransfer); }
      catch { setWarning(filesOnly); return; }
      if (typeof files === 'string') { setWarning(files); return; }
      setWarning('');
      select(files);
    }}>
    <p className="hqd-imports__hint" role="status">
      {disabled ? 'PNG, JPEG or still WebP' : active ? 'Release to review images'
        : over === 'unsupported' ? filesOnly : warning || 'Drop PNG, JPEG or still WebP files here for review.'}
    </p>
    {children}
  </div>;
}
