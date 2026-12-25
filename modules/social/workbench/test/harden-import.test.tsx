import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ImportSlot } from '../fields';

afterEach(cleanup);

it('says so when a chosen file cannot be read', async () => {
  const rejections: unknown[] = [];
  const onRejection = (reason: unknown) => { rejections.push(reason); };
  process.on('unhandledRejection', onRejection);
  try {
    render(<ImportSlot id="slot" label="Site configuration" values={[]} onAdd={vi.fn()} onRemove={vi.fn()} />);
    const file = new File(['{}'], 'config.json');
    Object.defineProperty(file, 'text', { value: () => Promise.reject(new DOMException('The requested file could not be read', 'NotReadableError')) });
    fireEvent.change(screen.getByLabelText('Site configuration'), { target: { files: [file] } });
    await waitFor(() => expect(document.querySelector('[aria-busy]')).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(rejections).toEqual([]);
    expect(screen.getByLabelText('Site configuration').getAttribute('aria-invalid')).toBe('true');
  } finally { process.off('unhandledRejection', onRejection); }
});
