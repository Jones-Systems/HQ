// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReasonCheckbox } from './parts';

afterEach(cleanup);

describe('ReasonCheckbox', () => {
  it('toggles like a checkbox while it is available', () => {
    const onCheckedChange = vi.fn();
    render(<ReasonCheckbox aria-label="Notify me" checked={false} onCheckedChange={onCheckedChange} />);
    const box = screen.getByRole('checkbox', { name: 'Notify me' });
    expect(box.getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(box);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('is never natively disabled: it stays focusable, ignores the click and names its reason', () => {
    const onCheckedChange = vi.fn();
    render(<ReasonCheckbox aria-label="Notify me" aria-describedby="help" checked={false} reason="Updates aren’t available here." onCheckedChange={onCheckedChange} />);
    const box = screen.getByRole('checkbox', { name: 'Notify me' }) as HTMLInputElement;
    expect(box.disabled).toBe(false);
    expect(box.getAttribute('aria-disabled')).toBe('true');
    box.focus();
    expect(document.activeElement).toBe(box);
    fireEvent.click(box);
    expect(onCheckedChange).not.toHaveBeenCalled();
    expect(box.checked).toBe(false);
    const described = box.getAttribute('aria-describedby')!.split(' ');
    expect(described[0]).toBe('help');
    expect(document.getElementById(described[1]!)?.textContent).toBe('Updates aren’t available here.');
  });
});
