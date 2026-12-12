import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Checkbox, Chip, Kbd, RadioGroup, SegmentedControl, Select, Switch, TextArea, TextField } from '../src';

afterEach(cleanup);

describe('TextField', () => {
  it('names the input by its label and ties help and error text to it', () => {
    render(<TextField label="Title" description="Shown on the card." error="Title is required." />);
    const input = screen.getByRole('textbox', { name: 'Title' });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const described = input.getAttribute('aria-describedby')!.split(' ');
    expect(described).toHaveLength(2);
    expect(document.getElementById(described[0]!)?.textContent).toBe('Shown on the card.');
    expect(document.getElementById(described[1]!)?.textContent).toContain('Title is required.');
  });

  it('keeps the label for assistive technology when it is visually hidden', () => {
    render(<TextField label="Search" hideLabel />);
    const label = screen.getByText('Search');
    expect(label.className).toContain('hq-sr-only');
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeTruthy();
  });

  it('does not mark a field invalid or describe it without an error or description', () => {
    render(<TextField label="Plain" />);
    const input = screen.getByRole('textbox', { name: 'Plain' });
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(input.hasAttribute('aria-busy')).toBe(false);
  });

  it('supports invalid without a message, and merges a caller aria-describedby', () => {
    render(<><p id="outside">Message elsewhere</p><TextField label="Name" invalid aria-describedby="outside" description="Help" /></>);
    const input = screen.getByRole('textbox', { name: 'Name' });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')!.split(' ')[0]).toBe('outside');
    expect(input.getAttribute('aria-describedby')!.split(' ')).toHaveLength(2);
  });

  it('shows busy as aria-busy plus a decorative spinner and stays editable', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<TextField label="Slug" busy onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: 'Slug' });
    expect(input.getAttribute('aria-busy')).toBe('true');
    expect(container.querySelector('.hq-field-spinner')?.getAttribute('aria-hidden')).toBe('true');
    await user.type(input, 'ab');
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('exposes disabled and read-only through the native attributes and the wrapper', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(<TextField label="Owner" disabled defaultValue="Ada" />);
    const input = screen.getByRole('textbox', { name: 'Owner' }) as HTMLInputElement;
    expect(input.disabled).toBe(true);
    expect(container.querySelector('.hq-field')?.getAttribute('data-disabled')).toBe('true');
    rerender(<TextField label="Owner" readOnly defaultValue="Ada" />);
    const readOnly = screen.getByRole('textbox', { name: 'Owner' }) as HTMLInputElement;
    expect(readOnly.readOnly).toBe(true);
    expect(container.querySelector('.hq-field')?.getAttribute('data-readonly')).toBe('true');
    await user.type(readOnly, 'x');
    expect(readOnly.value).toBe('Ada');
    readOnly.focus();
    expect(document.activeElement).toBe(readOnly);
  });

  it('applies the size class and renders decorative start and operative end adornments', () => {
    const { container } = render(<TextField label="Amount" size="lg" startAdornment="$" endAdornment={<button type="button">Clear</button>} />);
    expect(container.querySelector('.hq-field')?.className).toContain('hq-field--lg');
    expect(container.querySelector('.hq-field-adornment[aria-hidden="true"]')?.textContent).toBe('$');
    expect(screen.getByRole('button', { name: 'Clear' })).toBeTruthy();
  });

  it('forwards the ref and native input attributes', () => {
    const ref = createRef<HTMLInputElement | HTMLTextAreaElement>();
    render(<TextField ref={ref} label="Email" type="email" required placeholder="you@example.com" name="email" />);
    const input = screen.getByRole('textbox', { name: /Email/ }) as HTMLInputElement;
    expect(ref.current).toBe(input);
    expect(input.type).toBe('email');
    expect(input.required).toBe(true);
    expect(input.name).toBe('email');
  });

  it('renders a textarea with multiline and through TextArea, sharing the same states', async () => {
    const user = userEvent.setup();
    const { container } = render(<><TextField label="Notes" multiline rows={3} error="Too long" /><TextArea label="Summary" busy /></>);
    const notes = screen.getByRole('textbox', { name: 'Notes' });
    expect(notes.tagName).toBe('TEXTAREA');
    expect(notes.getAttribute('aria-invalid')).toBe('true');
    expect(container.querySelector('.hq-field--multiline')).toBeTruthy();
    const summary = screen.getByRole('textbox', { name: 'Summary' });
    expect(summary.tagName).toBe('TEXTAREA');
    expect(summary.getAttribute('aria-busy')).toBe('true');
    await user.type(summary, 'a{Enter}b');
    expect((summary as HTMLTextAreaElement).value).toBe('a\nb');
  });
});

describe('Select', () => {
  const options = [{ value: 'low', label: 'Low' }, { value: 'high', label: 'High' }, { value: 'off', label: 'Off', disabled: true }];

  it('is a native combobox named by its label with options and a disabled option', () => {
    render(<Select label="Priority" options={options} defaultValue="low" />);
    const select = screen.getByRole('combobox', { name: 'Priority' }) as HTMLSelectElement;
    expect(select.tagName).toBe('SELECT');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Low', 'High', 'Off']);
    expect((screen.getByRole('option', { name: 'Off' }) as HTMLOptionElement).disabled).toBe(true);
  });

  it('changes value from the keyboard path and reports it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Select label="Priority" options={options} defaultValue="low" onChange={(event) => onChange(event.target.value)} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Priority' }), 'high');
    expect(onChange).toHaveBeenCalledWith('high');
  });

  it('shows a placeholder only while the value is empty and cannot pick it again', () => {
    render(<Select label="Status" options={options} placeholder="Choose…" defaultValue="" />);
    const select = screen.getByRole('combobox', { name: 'Status' }) as HTMLSelectElement;
    expect(select.value).toBe('');
    const placeholder = select.querySelector('option[value=""]') as HTMLOptionElement;
    expect(placeholder.textContent).toBe('Choose…');
    expect(placeholder.disabled).toBe(true);
    expect(placeholder.hidden).toBe(true);
  });

  it('carries error, description, busy and disabled like TextField, and accepts native children', () => {
    const { container } = render(
      <Select label="Group" description="Pick one" error="Required" busy disabled>
        <optgroup label="A"><option value="1">One</option></optgroup>
      </Select>,
    );
    const select = screen.getByRole('combobox', { name: 'Group' });
    expect(select.getAttribute('aria-invalid')).toBe('true');
    expect(select.getAttribute('aria-busy')).toBe('true');
    expect(select.getAttribute('aria-describedby')!.split(' ')).toHaveLength(2);
    expect((select as HTMLSelectElement).disabled).toBe(true);
    expect(container.querySelector('.hq-field')?.getAttribute('data-disabled')).toBe('true');
    expect(container.querySelector('.hq-field-chevron')?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('option', { name: 'One' })).toBeTruthy();
  });
});

describe('Checkbox', () => {
  it('toggles with Space, reports it, and keeps a label-based name', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Checkbox label="Notify me" onChange={(event) => onChange(event.target.checked)} />);
    const box = screen.getByRole('checkbox', { name: 'Notify me' }) as HTMLInputElement;
    await user.tab();
    expect(document.activeElement).toBe(box);
    await user.keyboard(' ');
    expect(box.checked).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(true);
    await user.click(screen.getByText('Notify me'));
    expect(box.checked).toBe(false);
  });

  it('supports controlled use', async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [checked, setChecked] = useState(false);
      return <Checkbox label="Archive" checked={checked} onChange={(event) => setChecked(event.target.checked)} />;
    }
    render(<Controlled />);
    await user.click(screen.getByRole('checkbox', { name: 'Archive' }));
    expect((screen.getByRole('checkbox', { name: 'Archive' }) as HTMLInputElement).checked).toBe(true);
  });

  it('shows indeterminate through the native property and clears it when the prop clears', () => {
    const { rerender } = render(<Checkbox label="All" indeterminate checked={false} onChange={() => {}} />);
    expect((screen.getByRole('checkbox', { name: 'All' }) as HTMLInputElement).indeterminate).toBe(true);
    rerender(<Checkbox label="All" checked onChange={() => {}} />);
    expect((screen.getByRole('checkbox', { name: 'All' }) as HTMLInputElement).indeterminate).toBe(false);
  });

  it('read-only stays focusable and exposes aria-readonly but cannot change', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<Checkbox label="Locked" readOnly defaultChecked onChange={onChange} />);
    const box = screen.getByRole('checkbox', { name: 'Locked' }) as HTMLInputElement;
    expect(box.getAttribute('aria-readonly')).toBe('true');
    expect(container.querySelector('.hq-choice')?.getAttribute('data-readonly')).toBe('true');
    await user.tab();
    expect(document.activeElement).toBe(box);
    await user.click(box);
    await user.keyboard(' ');
    expect(box.checked).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('disabled is skipped by Tab and unchanged by clicks', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<><Checkbox label="Off" disabled onChange={onChange} /><button type="button">Next</button></>);
    expect(container.querySelector('.hq-choice')?.getAttribute('data-disabled')).toBe('true');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByText('Off'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ties description and error to the input and marks it invalid and required', () => {
    render(<Checkbox label="Agree" description="Terms apply" error="You must agree" required />);
    const box = screen.getByRole('checkbox', { name: /Agree/ });
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect((box as HTMLInputElement).required).toBe(true);
    const ids = box.getAttribute('aria-describedby')!.split(' ');
    expect(ids).toHaveLength(2);
    expect(document.getElementById(ids[1]!)?.textContent).toContain('You must agree');
  });

  it('hides the label visually without removing it from the name', () => {
    render(<Checkbox label="Select row" hideLabel />);
    expect(screen.getByText('Select row').className).toContain('hq-sr-only');
    expect(screen.getByRole('checkbox', { name: 'Select row' })).toBeTruthy();
  });
});

describe('Switch', () => {
  it('is a switch that Space toggles and that reports the new value', async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(<Switch label="Sync" onCheckedChange={onCheckedChange} />);
    const toggle = screen.getByRole('switch', { name: 'Sync' }) as HTMLInputElement;
    await user.tab();
    expect(document.activeElement).toBe(toggle);
    await user.keyboard(' ');
    expect(toggle.checked).toBe(true);
    expect(onCheckedChange).toHaveBeenLastCalledWith(true);
    await user.click(toggle);
    expect(onCheckedChange).toHaveBeenLastCalledWith(false);
  });

  it('busy ignores toggling, stays focusable and shows a spinner in the thumb', async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    const { container } = render(<Switch label="Sync" busy onCheckedChange={onCheckedChange} />);
    const toggle = screen.getByRole('switch', { name: 'Sync' }) as HTMLInputElement;
    expect(toggle.getAttribute('aria-busy')).toBe('true');
    expect(container.querySelector('.hq-switch-thumb .hq-spinner')).toBeTruthy();
    await user.tab();
    expect(document.activeElement).toBe(toggle);
    await user.keyboard(' ');
    await user.click(toggle);
    expect(toggle.checked).toBe(false);
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it('read-only stays focusable and cannot change; disabled is skipped', async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(<><Switch label="Pinned" readOnly defaultChecked onCheckedChange={onCheckedChange} /><Switch label="Gone" disabled /></>);
    const pinned = screen.getByRole('switch', { name: 'Pinned' }) as HTMLInputElement;
    expect(pinned.getAttribute('aria-readonly')).toBe('true');
    await user.tab();
    expect(document.activeElement).toBe(pinned);
    await user.keyboard(' ');
    await user.click(pinned);
    expect(pinned.checked).toBe(true);
    expect(onCheckedChange).not.toHaveBeenCalled();
    await user.tab();
    expect(document.activeElement).not.toBe(screen.getByRole('switch', { name: 'Gone' }));
  });

  it('describes itself and supports controlled use', async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [on, setOn] = useState(true);
      return <Switch label="Dark mode" description="Follows the system by default." checked={on} onChange={(event) => setOn(event.target.checked)} />;
    }
    render(<Controlled />);
    const toggle = screen.getByRole('switch', { name: 'Dark mode' }) as HTMLInputElement;
    expect(document.getElementById(toggle.getAttribute('aria-describedby')!)?.textContent).toBe('Follows the system by default.');
    expect(toggle.checked).toBe(true);
    await user.click(toggle);
    expect(toggle.checked).toBe(false);
  });
});

describe('RadioGroup', () => {
  const options = [
    { value: 'a', label: 'Alpha', description: 'First' },
    { value: 'b', label: 'Beta', disabled: true },
    { value: 'c', label: 'Gamma' },
  ];

  it('is a labelled radiogroup with one tab stop on the first enabled radio when none is chosen', () => {
    render(<RadioGroup label="Greek" options={options} />);
    const group = screen.getByRole('radiogroup', { name: 'Greek' });
    expect(group.getAttribute('aria-orientation')).toBe('vertical');
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(radios.map((radio) => radio.tabIndex)).toEqual([0, -1, -1]);
    expect(new Set(radios.map((radio) => radio.name)).size).toBe(1);
    expect(radios[1]!.disabled).toBe(true);
    expect(document.getElementById(radios[0]!.getAttribute('aria-describedby')!)?.textContent).toBe('First');
  });

  it('moves choice and focus with arrows, wrapping and skipping disabled, and Home/End', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<RadioGroup label="Greek" options={options} defaultValue="a" onValueChange={onValueChange} />);
    const [alpha, , gamma] = screen.getAllByRole('radio') as HTMLInputElement[];
    await user.tab();
    expect(document.activeElement).toBe(alpha);
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(gamma);
    expect(gamma!.checked).toBe(true);
    expect(onValueChange).toHaveBeenLastCalledWith('c');
    expect(gamma!.tabIndex).toBe(0);
    expect(alpha!.tabIndex).toBe(-1);
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(alpha);
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(gamma);
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(alpha);
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(gamma);
  });

  it('horizontal orientation exposes it and keeps arrow navigation', async () => {
    const user = userEvent.setup();
    render(<RadioGroup label="Layout" orientation="horizontal" options={[{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }]} defaultValue="x" />);
    expect(screen.getByRole('radiogroup', { name: 'Layout' }).getAttribute('aria-orientation')).toBe('horizontal');
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect((screen.getByRole('radio', { name: 'Y' }) as HTMLInputElement).checked).toBe(true);
  });

  it('supports controlled values and pointer selection', async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = useState('a');
      return <RadioGroup label="Greek" options={options} value={value} onValueChange={setValue} />;
    }
    render(<Controlled />);
    await user.click(screen.getByRole('radio', { name: 'Gamma' }));
    expect((screen.getByRole('radio', { name: 'Gamma' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('radio', { name: 'Alpha' }) as HTMLInputElement).checked).toBe(false);
  });

  it('read-only keeps focus movement but never changes the choice', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<RadioGroup label="Greek" options={options} defaultValue="a" readOnly onValueChange={onValueChange} />);
    expect(screen.getByRole('radiogroup').getAttribute('aria-readonly')).toBe('true');
    await user.tab();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Gamma' }));
    await user.click(screen.getByRole('radio', { name: 'Gamma' }));
    expect((screen.getByRole('radio', { name: 'Alpha' }) as HTMLInputElement).checked).toBe(true);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('disabled removes every radio from the tab order', async () => {
    const user = userEvent.setup();
    render(<><RadioGroup label="Greek" options={options} disabled /><button type="button">After</button></>);
    expect(screen.getByRole('radiogroup').getAttribute('aria-disabled')).toBe('true');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'After' }));
  });

  it('ties error, description, required and invalid to the group', () => {
    render(<RadioGroup label="Plan" options={options} required description="Pick a plan" error="Choose one" />);
    const group = screen.getByRole('radiogroup', { name: 'Plan' });
    expect(group.getAttribute('aria-invalid')).toBe('true');
    expect(group.getAttribute('aria-required')).toBe('true');
    expect(group.getAttribute('aria-describedby')!.split(' ')).toHaveLength(2);
  });
});

describe('SegmentedControl', () => {
  const options = [
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month', disabled: true },
    { value: 'year', label: 'Year' },
  ];

  it('is a radiogroup of radios with one tab stop, and the thumb position carried as custom properties', () => {
    const { container } = render(<SegmentedControl label="Calendar view" options={options} defaultValue="week" />);
    const group = screen.getByRole('radiogroup', { name: 'Calendar view' });
    const radios = screen.getAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false']);
    expect(radios.map((radio) => (radio as HTMLButtonElement).tabIndex)).toEqual([-1, 0, -1, -1]);
    expect(group.style.getPropertyValue('--hq-seg-count')).toBe('4');
    expect(group.style.getPropertyValue('--hq-seg-index')).toBe('1');
    expect(container.querySelector('.hq-segmented-thumb')?.getAttribute('aria-hidden')).toBe('true');
    expect(group.hasAttribute('data-empty')).toBe(false);
  });

  it('puts the single tab stop on the first enabled segment and marks the thumb empty when nothing is chosen', () => {
    render(<SegmentedControl label="View" options={options} />);
    const group = screen.getByRole('radiogroup', { name: 'View' });
    expect(group.getAttribute('data-empty')).toBe('true');
    expect((screen.getByRole('radio', { name: 'Day' }) as HTMLButtonElement).tabIndex).toBe(0);
  });

  it('arrows move choice and focus together, wrapping and skipping disabled; Home and End jump', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<SegmentedControl label="Calendar view" options={options} defaultValue="week" onValueChange={onValueChange} />);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Week' }));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Year' }));
    expect(onValueChange).toHaveBeenLastCalledWith('year');
    expect(screen.getByRole('radio', { name: 'Year' }).getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Day' }));
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Year' }));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Day' }));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Year' }));
  });

  it('selects on click, moves the thumb index, and supports controlled use', async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = useState('day');
      return <SegmentedControl label="Range" options={options} value={value} onValueChange={setValue} />;
    }
    render(<Controlled />);
    await user.click(screen.getByRole('radio', { name: 'Year' }));
    const group = screen.getByRole('radiogroup', { name: 'Range' });
    expect(screen.getByRole('radio', { name: 'Year' }).getAttribute('aria-checked')).toBe('true');
    expect(group.style.getPropertyValue('--hq-seg-index')).toBe('3');
  });

  it('a disabled option cannot be chosen and a disabled group is out of the tab order', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(<SegmentedControl label="Range" options={options} defaultValue="day" onValueChange={onValueChange} />);
    await user.click(screen.getByRole('radio', { name: 'Month' }));
    expect(onValueChange).not.toHaveBeenCalled();
    rerender(<><SegmentedControl label="Range" options={options} defaultValue="day" disabled /><button type="button">After</button></>);
    expect(screen.getByRole('radiogroup', { name: 'Range' }).getAttribute('aria-disabled')).toBe('true');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'After' }));
  });

  it('names an icon-only segment with ariaLabel and hides its glyph', () => {
    render(<SegmentedControl label="Layout" options={[{ value: 'list', label: '', ariaLabel: 'List', icon: <svg data-testid="glyph" /> }, { value: 'grid', label: 'Grid' }]} defaultValue="list" />);
    expect(screen.getByRole('radio', { name: 'List' })).toBeTruthy();
    expect(screen.getByTestId('glyph').parentElement?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Chip', () => {
  it('static chips are plain text with no role or tab stop', () => {
    const { container } = render(<Chip icon={<svg />}>Draft</Chip>);
    const chip = container.querySelector('.hq-chip') as HTMLElement;
    expect(chip.tagName).toBe('SPAN');
    expect(chip.className).toContain('hq-chip--static');
    expect(chip.querySelector('.hq-chip-icon')?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a hue chip adds a decorative dot and leaves the label as the only name', () => {
    const { container } = render(<><Chip hue="violet">Design</Chip><Chip hue="teal" tinted variant="removable" onRemove={() => {}}>Ops</Chip></>);
    const chips = [...container.querySelectorAll('.hq-chip')] as HTMLElement[];
    expect(chips.map((chip) => chip.getAttribute('data-hue'))).toEqual(['violet', 'teal']);
    expect(chips[0]!.hasAttribute('data-hue-tint')).toBe(false);
    expect(chips[1]!.hasAttribute('data-hue-tint')).toBe(true);
    for (const chip of chips) expect(chip.querySelector('.hq-chip-dot')?.getAttribute('aria-hidden')).toBe('true');
    expect(chips[0]!.textContent).toBe('Design');
    expect(screen.getByRole('button', { name: 'Remove Ops' })).toBeTruthy();
  });

  it('a chip without a hue has no dot and no hue attribute', () => {
    const { container } = render(<Chip>Plain</Chip>);
    expect(container.querySelector('.hq-chip-dot')).toBeNull();
    expect(container.querySelector('.hq-chip')?.hasAttribute('data-hue')).toBe(false);
  });

  it('filter chips are toggle buttons reporting aria-pressed', async () => {
    const user = userEvent.setup();
    const onSelectedChange = vi.fn();
    const { rerender } = render(<Chip variant="filter" selected={false} onSelectedChange={onSelectedChange}>Mine</Chip>);
    const chip = screen.getByRole('button', { name: 'Mine' });
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    await user.click(chip);
    expect(onSelectedChange).toHaveBeenLastCalledWith(true);
    rerender(<Chip variant="filter" selected onSelectedChange={onSelectedChange}>Mine</Chip>);
    expect(screen.getByRole('button', { name: 'Mine' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Mine' }));
    expect(onSelectedChange).toHaveBeenLastCalledWith(false);
    screen.getByRole('button', { name: 'Mine' }).focus();
    await user.keyboard('{Enter}');
    expect(onSelectedChange).toHaveBeenCalledTimes(3);
  });

  it('disabled filter chips do not toggle', async () => {
    const user = userEvent.setup();
    const onSelectedChange = vi.fn();
    render(<Chip variant="filter" selected={false} disabled onSelectedChange={onSelectedChange}>Mine</Chip>);
    await user.click(screen.getByRole('button', { name: 'Mine' }));
    expect(onSelectedChange).not.toHaveBeenCalled();
  });

  it('removable chips have a named remove button that answers click, Delete and Backspace', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    render(<Chip variant="removable" onRemove={onRemove}>Design</Chip>);
    const remove = screen.getByRole('button', { name: 'Remove Design' });
    await user.click(remove);
    expect(onRemove).toHaveBeenCalledTimes(1);
    remove.focus();
    await user.keyboard('{Delete}');
    expect(onRemove).toHaveBeenCalledTimes(2);
    await user.keyboard('{Backspace}');
    expect(onRemove).toHaveBeenCalledTimes(3);
  });

  it('removable chips honour removeLabel, a non-text label fallback and disabled', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    render(<><Chip variant="removable" onRemove={onRemove} removeLabel="Drop tag">Tag</Chip><Chip variant="removable" onRemove={onRemove} disabled><b>Bold</b></Chip></>);
    expect(screen.getByRole('button', { name: 'Drop tag' })).toBeTruthy();
    const fallback = screen.getByRole('button', { name: 'Remove' }) as HTMLButtonElement;
    expect(fallback.disabled).toBe(true);
    await user.click(fallback);
    expect(onRemove).not.toHaveBeenCalled();
  });
});

describe('Kbd', () => {
  it('renders one key cap as a native kbd', () => {
    render(<Kbd>Esc</Kbd>);
    const key = screen.getByText('Esc');
    expect(key.tagName).toBe('KBD');
    expect(key.className).toContain('hq-kbd');
  });

  it('renders several caps joined for assistive technology by the word plus', () => {
    const { container } = render(<Kbd keys={['Ctrl', 'K']} />);
    expect(container.querySelectorAll('kbd')).toHaveLength(2);
    expect(container.textContent).toBe('Ctrl plus K');
    expect(container.querySelector('.hq-sr-only')?.textContent).toBe(' plus ');
  });

  it('does not pick the multi-key form for an empty keys list', () => {
    const { container } = render(<Kbd keys={[]}>⌘</Kbd>);
    expect(container.querySelectorAll('kbd')).toHaveLength(1);
    expect(container.textContent).toBe('⌘');
  });
});

describe('form participation', () => {
  it('native controls submit their values with a form', () => {
    const received: Record<string, FormDataEntryValue | null> = {};
    render(
      <form onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        received.title = data.get('title');
        received.priority = data.get('priority');
        received.agree = data.get('agree');
        received.plan = data.get('plan');
      }}>
        <TextField label="Title" name="title" defaultValue="Hello" />
        <Select label="Priority" name="priority" options={[{ value: 'low', label: 'Low' }, { value: 'high', label: 'High' }]} defaultValue="high" />
        <Checkbox label="Agree" name="agree" defaultChecked />
        <RadioGroup label="Plan" name="plan" options={[{ value: 'free', label: 'Free' }, { value: 'pro', label: 'Pro' }]} defaultValue="pro" />
        <button type="submit">Save</button>
      </form>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(received).toEqual({ title: 'Hello', priority: 'high', agree: 'on', plan: 'pro' });
  });
});
