import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fadeDuration, MOTION_DURATIONS, MOTION_FADE_FLOOR_REDUCED_MS, motionDuration, Presence } from '../src';
import { installExitAnimations, type FakeAnimationEngine } from './support/animations';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-hq-motion');
  vi.useRealTimers();
});

describe('fade floor in script', () => {
  it('mirrors the token: 0ms normally and 90ms under reduced motion, only for fades', () => {
    expect(MOTION_DURATIONS['fade-floor']).toBe(0);
    expect(MOTION_FADE_FLOOR_REDUCED_MS).toBe(90);
    expect(fadeDuration('base')).toBe(MOTION_DURATIONS.base);
    expect(fadeDuration('instant')).toBe(MOTION_DURATIONS.instant);
    document.documentElement.setAttribute('data-hq-motion', 'reduce');
    expect(fadeDuration('base')).toBe(90);
    expect(fadeDuration('fast')).toBe(90);
    expect(fadeDuration('instant')).toBe(90);
    expect(motionDuration('base')).toBe(0);
    expect(fadeDuration('slow')).toBe(90);
  });
});

describe('Presence reducedFade', () => {
  let engine: FakeAnimationEngine;
  beforeEach(() => { engine = installExitAnimations(); });
  afterEach(() => engine.restore());

  function Toggle({ reducedFade }: { reducedFade?: boolean }) {
    const [show, setShow] = useState(true);
    return <><button onClick={() => setShow(false)}>Hide</button><Presence show={show} reducedFade={reducedFade} exitWhenIdle>Panel</Presence></>;
  }

  it('keeps the exit phase under reduced motion until the fade ends, when the prop is set', async () => {
    document.documentElement.setAttribute('data-hq-motion', 'reduce');
    render(<Toggle reducedFade />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    expect(screen.getByText('Panel').getAttribute('data-hq-presence')).toBe('exit');
    await act(async () => { engine.finish(); await Promise.resolve(); });
    expect(screen.queryByText('Panel')).toBeNull();
  });

  it('still unmounts at once under reduced motion by default', () => {
    document.documentElement.setAttribute('data-hq-motion', 'reduce');
    render(<Toggle />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    expect(screen.queryByText('Panel')).toBeNull();
    expect(engine.pending()).toBe(0);
  });
});
