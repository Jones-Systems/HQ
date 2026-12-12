import { SegmentedControl as KitSegments } from '@hq/ui';

export interface SegmentOption<V extends string | number> {
  readonly value: V;
  readonly label: string;
}

export interface SegmentedControlProps<V extends string | number> {
  /** Accessible name of the group, for example "Backdrop". */
  readonly label: string;
  readonly options: readonly SegmentOption<V>[];
  readonly value: V;
  readonly onChange: (value: V) => void;
}

/** Adapt numeric frame widths to the shared control's string keys. */
export function SegmentedControl<V extends string | number>({ label, options, value, onChange }: SegmentedControlProps<V>) {
  return <KitSegments label={label} size="sm" value={String(value)}
    options={options.map((option) => ({ label: option.label, value: String(option.value) }))}
    onValueChange={(next) => {
      const choice = options.find((option) => String(option.value) === next);
      if (choice) onChange(choice.value);
    }} />;
}
