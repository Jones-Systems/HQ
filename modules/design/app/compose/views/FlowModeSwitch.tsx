import { SegmentedControl } from '@hq/ui';
import { FLOW_MODES, parseFlowMode, type FlowMode } from '../../../flows/src/views.ts';

/** The Flows view switch in the kit's segmented control: radio semantics, one tab stop, arrows move the choice. */
export function FlowModeSwitch({ mode, onChange }: { readonly mode: FlowMode; readonly onChange: (mode: FlowMode) => void }) {
  return <div className="hqd-flows__modes" data-flow-modes="true">
    <SegmentedControl label="Flow view" size="sm" value={mode} onValueChange={(value) => onChange(parseFlowMode(value))}
      options={FLOW_MODES.map((item) => ({ value: item.id, label: item.title }))} />
  </div>;
}
