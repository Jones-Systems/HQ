// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createToastStore, ToastStoreProvider } from '@hq/ui';
import { afterEach, describe, expect, it } from 'vitest';
import { SYNTHETIC_MOTION } from '../src/fixtures.ts';
import { parseMotionStudy } from '../src/model/motion.ts';
import { createFakeClock } from '../src/workspace/fakes.ts';
import { MotionPlayer } from './MotionPlayer.tsx';

afterEach(cleanup);
const mount = () => render(<ToastStoreProvider store={createToastStore()}>
  <MotionPlayer study={parseMotionStudy(SYNTHETIC_MOTION)} target={null} clock={createFakeClock()} />
</ToastStoreProvider>);

async function openSpring(view: ReturnType<typeof render>, user: ReturnType<typeof userEvent.setup>) {
  await user.click(view.getAllByRole('button', { name: /^card-rise keyframe at 0%/u })[0]!);
}

describe('editing easing numbers by typing', () => {
  it('replaces the damping with a decimal below one', async () => {
    const user = userEvent.setup();
    const view = mount();
    await openSpring(view, user);
    const damping = view.getByRole('spinbutton', { name: 'damping' }) as HTMLInputElement;
    await user.tripleClick(damping);
    await user.keyboard('0.5');
    expect(damping.value).toBe('0.5');
  });

  it('replaces the stiffness after the field is cleared', async () => {
    const user = userEvent.setup();
    const view = mount();
    await openSpring(view, user);
    const stiffness = view.getByRole('spinbutton', { name: 'stiffness' }) as HTMLInputElement;
    await user.clear(stiffness);
    await user.type(stiffness, '80');
    expect(stiffness.value).toBe('80');
  });
});
