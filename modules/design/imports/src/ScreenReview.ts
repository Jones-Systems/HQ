import { createElement as h, useId, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import type { ImportedScreen, ImportsController, PlanRow, ScreenChoice } from './controller.ts';

/** Project-specific UI. The composition owns the capability check, rights statement and destination. */
export interface ImageWorkflow {
  readonly name: string;
  readonly example: boolean;
  readonly pickerReason: string | null;
  readonly writeReason: string | null;
  readonly retry?: () => void;
  readonly conversion: boolean;
  readonly DropTarget?: ComponentType<{ disabled: boolean; select: (files: readonly File[]) => void; children?: ReactNode }>;
  readonly verifyPicker: () => Promise<boolean>;
  readonly capture: { readonly 'data-hqd-surface': string; readonly style: CSSProperties };
  readonly viewInProjects?: (screen: ImportedScreen) => Promise<void>;
}

export function ImagePicker({ workflow, choose, busy, blocked, rights }: {
  readonly workflow: ImageWorkflow;
  readonly choose: (files?: readonly File[]) => void;
  readonly busy: boolean;
  readonly blocked: boolean;
  readonly rights: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [converting, setConverting] = useState(false);
  const [checking, setChecking] = useState(false);
  const reason = workflow.pickerReason;
  const unavailable = reason !== null || blocked;
  const help = reason ? 'hqd-imports-pick-unavailable' : 'hqd-imports-formats';
  const select = (files: readonly File[]) => {
    if (!files.length || unavailable) return;
    setConverting(true);
    choose(files);
  };
  const button = (convert: boolean) => {
    const working = (busy && converting === convert) || (convert && checking);
    return h('button', {
      type: 'button', className: convert ? 'hq-btn hq-btn--secondary' : 'hq-btn hq-btn--primary',
      disabled: (unavailable || checking) && !working, 'aria-busy': working || undefined, 'aria-describedby': help,
      onClick: unavailable || checking ? undefined : async () => {
        if (!convert) { setConverting(false); choose(); return; }
        const picker = input.current;
        setChecking(true);
        try {
          if (await workflow.verifyPicker() && picker?.isConnected && input.current === picker) picker.click();
        } finally { setChecking(false); }
      },
    }, working ? h('span', { className: 'hq-spinner', 'aria-hidden': true }) : null,
    working ? (checking ? 'Checking access' : convert ? 'Preparing images' : 'Reading files') : (convert ? 'Choose JPEG or WebP…' : 'Choose files…'));
  };
  const controls = h('div', { className: 'hqd-imports__pick-actions', role: 'group', 'aria-label': 'Choose images',
    tabIndex: reason ? 0 : undefined, 'aria-describedby': help },
    button(false), workflow.conversion ? button(true) : null,
    workflow.conversion && !unavailable ? h('input', {
      ref: input, hidden: true, type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple: true,
      'aria-label': 'JPEG or WebP images',
      onChange: (event: { currentTarget: HTMLInputElement }) => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = '';
        select(files);
      },
    }) : null);
  return h('div', { className: 'hqd-imports__picker' },
    rights,
    h('p', { id: 'hqd-imports-formats', className: 'hqd-imports__hint' }, workflow.example
      ? 'Try two example screens. Nothing is saved to your projects.'
      : '16 MiB per image · 64 MiB total. ' + (workflow.conversion
        ? 'JPEG and still WebP convert to PNG on this device. Use the JPEG or WebP picker for mixed batches.'
        : 'Only PNG is available here.')),
    workflow.conversion && workflow.DropTarget ? h(workflow.DropTarget, { disabled: unavailable || checking, select }, controls) : controls,
    reason ? h('p', { className: 'hqd-imports__unavailable', id: 'hqd-imports-pick-unavailable', role: 'status' }, reason) : null);
}

function size(bytes: number) {
  return bytes < 1024 ? bytes + ' B' : bytes < 1024 * 1024
    ? (bytes / 1024).toFixed(1) + ' KiB' : (bytes / (1024 * 1024)).toFixed(1) + ' MiB';
}

export function ScreenReview({ workflow, screens, rows, blocked, setIncluded }: {
  readonly workflow: ImageWorkflow;
  readonly screens: readonly ScreenChoice[];
  readonly rows: readonly PlanRow[];
  readonly blocked: boolean;
  readonly setIncluded: ImportsController['setIncluded'];
}) {
  const id = useId();
  const count = screens.filter((screen) => screen.included).length;
  const planned = new Map(rows.map((row) => [row.key, row]));
  const all = screens.length === count;
  return h('div', { className: 'hqd-imports__review' },
    h('div', { className: 'hqd-imports__panel-head' },
      h('strong', { role: 'status' }, count + ' of ' + screens.length + ' selected'),
      h('button', { type: 'button', className: 'hqd-imports__link', 'aria-disabled': blocked,
        onClick: blocked ? undefined : () => void setIncluded(null, !all) }, all ? 'Clear selection' : 'Select all')),
    h('ul', { className: 'hqd-imports__screens', 'aria-label': 'Import preview' }, screens.map((screen, index) => {
      const row = planned.get(screen.key);
      const status = !screen.included ? 'Excluded' : row?.kind === 'conflict' ? 'Keep edits for review'
        : row?.kind === 'skip' ? 'No change' : row?.kind === 'update' ? 'Update' : row?.action;
      const description = id + '-image-' + index;
      return h('li', { key: screen.key, 'data-kind': row?.kind, 'data-included': screen.included },
        h('label', { className: 'hqd-imports__screen' },
          h('span', { className: 'hqd-imports__art' }, screen.preview
            ? h('img', { ...workflow.capture, src: screen.preview, alt: 'Preview of ' + screen.key, loading: 'lazy' })
            : h('span', null, 'Preview unavailable')),
          h('span', { className: 'hqd-imports__screen-name' },
            h('input', { type: 'checkbox', checked: screen.included, 'aria-label': 'Include ' + screen.key,
              'aria-describedby': description, 'aria-disabled': blocked,
              onChange: (event: { currentTarget: HTMLInputElement }) => {
                if (!blocked) void setIncluded(screen.key, event.currentTarget.checked);
              } }),
            h('bdi', { title: screen.key }, screen.key)),
          h('span', { className: 'hqd-imports__screen-info', id: description },
            h('span', null, screen.width + ' × ' + screen.height + ' · ' + size(screen.bytes)),
            screen.conversion ? h('span', null, screen.conversion + ' → PNG') : null,
            status ? h('span', { className: 'hqd-imports__screen-plan' }, status) : null)));
    })));
}
