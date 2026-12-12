import { useState, type ReactNode } from 'react';
import {
  Button, Checkbox, Chip, Dialog, IconButton, Kbd, Menu, Popover, RadioGroup, SegmentedControl, Select, Sheet, Switch, Tabs, TextArea, TextField, Tooltip,
} from '../../src';

/** Every control here is fictional. Nothing writes a `style` attribute (CSP `style-src 'self'`). */

function Sub({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="kit-sub" aria-labelledby={`kit-forms-${id}`} data-kit-sub={id}>
      <h3 id={`kit-forms-${id}`} className="kit-subheading">{title}</h3>
      {note && <p className="kit-note">{note}</p>}
      {children}
    </section>
  );
}

const SEARCH = <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="6" /><path d="m16 16 4 4" /></svg>;
const PLUS = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 5v14M5 12h14" /></svg>;
const PRIORITIES = [{ value: 'low', label: 'Low' }, { value: 'normal', label: 'Normal' }, { value: 'high', label: 'High' }, { value: 'urgent', label: 'Urgent', disabled: true }];

function FieldsDemo() {
  return (
    <Sub id="fields" title="Fields" note="Default, filled, description, error, busy, disabled and read-only; three sizes; a textarea; a select.">
      <div className="kit-grid">
        <TextField label="Card title" placeholder="Write menu card copy" description="Shown on the board." />
        <TextField label="Card title (filled)" defaultValue="Order table linens" />
        <TextField label="Owner" defaultValue="Ada" error="Choose someone on the team." />
        <TextField label="Slug" defaultValue="tasting-night" busy />
        <TextField label="Locked" defaultValue="Read-only value" readOnly />
        <TextField label="Disabled" defaultValue="Cannot edit" disabled />
        <TextField label="Search" hideLabel placeholder="Search cards" size="sm" startAdornment={SEARCH} />
        <TextField label="Budget" size="lg" defaultValue="1,200" endAdornment="USD" />
        <TextArea label="Notes" rows={3} placeholder="Anything the florist should know" />
        <Select label="Priority" options={PRIORITIES} defaultValue="normal" />
        <Select label="Status" options={PRIORITIES} placeholder="Choose status…" defaultValue="" description="Placeholder until chosen." />
        <Select label="Group" error="Required" options={PRIORITIES} defaultValue="" placeholder="Choose…" />
      </div>
    </Sub>
  );
}

function ChoicesDemo() {
  const [on, setOn] = useState(true);
  return (
    <Sub id="choices" title="Checkbox, radio and switch" note="Unchecked, checked, indeterminate, disabled, read-only, invalid, busy.">
      <div className="kit-grid">
        <Checkbox label="Notify the team" />
        <Checkbox label="Archive when done" defaultChecked />
        <Checkbox label="Select all" indeterminate checked={false} onChange={() => {}} />
        <Checkbox label="Disabled" disabled />
        <Checkbox label="Disabled, checked" disabled defaultChecked />
        <Checkbox label="Read-only" readOnly defaultChecked />
        <Checkbox label="Agree to terms" error="You must agree to continue." />
        <Switch label="Sync this board" checked={on} onCheckedChange={setOn} description="Keeps the card order on this device." />
        <Switch label="Saving…" busy defaultChecked />
        <Switch label="Disabled" disabled />
        <Switch label="Pinned" readOnly defaultChecked />
        <RadioGroup label="Plan" options={[{ value: 'free', label: 'Free', description: 'One board' }, { value: 'team', label: 'Team' }, { value: 'off', label: 'Legacy', disabled: true }]} defaultValue="team" />
        <RadioGroup label="Layout" orientation="horizontal" options={[{ value: 'list', label: 'List' }, { value: 'grid', label: 'Grid' }]} defaultValue="list" />
      </div>
    </Sub>
  );
}

function SegmentedDemo() {
  return (
    <Sub id="segmented" title="Segmented control, chips and key caps" note="The selected fill slides between segments. Use the arrow keys, Home and End.">
      <div className="kit-row">
        <SegmentedControl label="Calendar view" options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'agenda', label: 'Agenda' }]} defaultValue="week" />
        <SegmentedControl label="Density" size="sm" options={[{ value: 'c', label: 'Compact' }, { value: 'm', label: 'Comfortable', disabled: true }, { value: 'r', label: 'Roomy' }]} defaultValue="c" />
        <SegmentedControl label="Disabled group" disabled options={[{ value: 'a', label: 'One' }, { value: 'b', label: 'Two' }]} defaultValue="a" />
      </div>
      <div className="kit-row">
        <Chip>Draft</Chip>
        <Chip icon={PLUS}>With icon</Chip>
        <FilterChips />
        <RemovableChips />
        <Chip variant="filter" selected={false} onSelectedChange={() => {}} disabled>Disabled</Chip>
      </div>
      <div className="kit-row">
        <Kbd>Esc</Kbd><Kbd keys={['Ctrl', 'K']} /><Kbd keys={['⌘', 'Shift', 'P']} />
      </div>
    </Sub>
  );
}

function FilterChips() {
  const [selected, setSelected] = useState<Record<string, boolean>>({ mine: true, overdue: false });
  return <>{Object.keys(selected).map((key) => (
    <Chip key={key} variant="filter" selected={selected[key]!} onSelectedChange={(value) => setSelected((current) => ({ ...current, [key]: value }))}>{key === 'mine' ? 'Assigned to me' : 'Overdue'}</Chip>
  ))}</>;
}

function RemovableChips() {
  const [tags, setTags] = useState(['Design', 'Catering', 'Venue']);
  return <>{tags.map((tag) => <Chip key={tag} variant="removable" onRemove={() => setTags((current) => current.filter((item) => item !== tag))}>{tag}</Chip>)}</>;
}

function OverlaysDemo() {
  const [sheet, setSheet] = useState<'start' | 'end' | null>(null);
  const [dialog, setDialog] = useState(false);
  return (
    <Sub id="overlays" title="Tooltip, popover, sheet, dialog and menu" note="Escape closes each; focus returns to its trigger. Hover or focus a button for its tooltip (400 ms hover intent).">
      <div className="kit-row">
        <Tooltip content="Add a card to this column"><IconButton label="Add card" icon={PLUS} /></Tooltip>
        <Tooltip content="Archive card" placement="bottom"><Button>Archive</Button></Tooltip>
        <Tooltip content="Opens on the right" placement="right"><Button variant="secondary">Right</Button></Tooltip>
        <Popover label="Filters" trigger={<Button variant="secondary">Filters</Button>}>
          {({ close }) => (
            <div className="kit-popover-body">
              <Select label="Priority" options={PRIORITIES} defaultValue="normal" />
              <Switch label="Only mine" defaultChecked />
              <div className="kit-row"><Button size="sm" variant="primary" onClick={close}>Apply</Button><Button size="sm" variant="ghost" onClick={close}>Cancel</Button></div>
            </div>
          )}
        </Popover>
        <Popover label="Details" placement="top-end" trigger={<Button variant="ghost">Top end</Button>}><p className="kit-note">A non-modal popover that flips when there is no room.</p></Popover>
        <Menu trigger="Actions" items={[{ id: 'rename', label: 'Rename', onSelect: () => {} }, { id: 'dup', label: 'Duplicate', onSelect: () => {} }, { id: 'del', label: 'Delete', disabled: true, onSelect: () => {} }]} />
        <Button onClick={() => setDialog(true)}>Dialog</Button>
        <Button onClick={() => setSheet('end')}>Sheet (end)</Button>
        <Button onClick={() => setSheet('start')}>Sheet (start)</Button>
      </div>
      <Dialog open={dialog} onClose={() => setDialog(false)} title="Rename card" description="Pick a clearer title."
        actions={<><Button variant="ghost" onClick={() => setDialog(false)}>Cancel</Button><Button variant="primary" onClick={() => setDialog(false)}>Save</Button></>}>
        <TextField label="Title" defaultValue="Order table linens" />
      </Dialog>
      <Sheet open={sheet !== null} side={sheet ?? 'end'} onClose={() => setSheet(null)} title="Card details" description="Fictional card, nothing is saved."
        actions={<><Button variant="ghost" onClick={() => setSheet(null)}>Cancel</Button><Button variant="primary" onClick={() => setSheet(null)}>Save</Button></>}>
        <div className="kit-popover-body">
          <TextField label="Title" defaultValue="Order table linens" />
          <TextArea label="Notes" rows={4} />
          <Checkbox label="Notify the team" />
        </div>
      </Sheet>
    </Sub>
  );
}

function TabsDemo() {
  return (
    <Sub id="tabs" title="Tabs indicator" note="The selected fill glides between tabs; with reduced motion it jumps.">
      <Tabs label="Board sections" tabs={[
        { id: 'cards', label: 'Cards', panel: <p className="kit-note">Cards panel</p> },
        { id: 'calendar', label: 'Calendar view', panel: <p className="kit-note">Calendar panel</p> },
        { id: 'notes', label: 'Notes', panel: <p className="kit-note">Notes panel</p> },
      ]} />
    </Sub>
  );
}

export function FormsOverlaysSection() {
  return (
    <section className="kit-section" aria-labelledby="kit-forms-heading" data-kit-section="forms">
      <h2 id="kit-forms-heading" className="kit-heading">Forms and overlays</h2>
      <p className="kit-note">Form controls, segmented control, chips, tooltips, popovers, sheet, dialog, menu and the tabs indicator with fictional content.</p>
      <FieldsDemo />
      <ChoicesDemo />
      <SegmentedDemo />
      <OverlaysDemo />
      <TabsDemo />
    </section>
  );
}
