/**
 * Happy-dom has no animation engine. These helpers stand in for it so presence tests can prove "the element stays until
 * its exit animation ends": while an element has `data-hq-presence="exit"`, `getAnimations()` reports one running
 * animation, and `finish()` ends every animation reported so far (what the browser does when the CSS animation ends).
 */
export interface FakeAnimationEngine {
  /** Ends every exit animation reported so far. */
  finish(): void;
  /** Number of exit animations reported and not yet finished. */
  pending(): number;
  restore(): void;
}

export function installExitAnimations(): FakeAnimationEngine {
  const proto = HTMLElement.prototype as unknown as { getAnimations?: unknown };
  const hadOwn = Object.prototype.hasOwnProperty.call(proto, 'getAnimations');
  const original = proto.getAnimations;
  const waiting: (() => void)[] = [];
  Object.defineProperty(proto, 'getAnimations', {
    configurable: true,
    writable: true,
    value(this: HTMLElement) {
      if (this.getAttribute('data-hq-presence') !== 'exit') return [];
      let end!: () => void;
      const finished = new Promise<Animation>((resolve) => { end = () => resolve(undefined as unknown as Animation); });
      waiting.push(end);
      return [{ effect: { getComputedTiming: () => ({ endTime: 200 }) }, finished }];
    },
  });
  return {
    finish() { for (const end of waiting.splice(0)) end(); },
    pending: () => waiting.length,
    restore() {
      if (hadOwn) proto.getAnimations = original; else delete proto.getAnimations;
    },
  };
}

/** Records Web Animations started through `element.animate` (what `animateElement` uses). */
export interface RecordedAnimation { readonly element: Element; readonly keyframes: Keyframe[]; readonly options: KeyframeAnimationOptions; readonly cancelled: boolean }

export function recordAnimate(): { readonly calls: RecordedAnimation[]; restore(): void } {
  const proto = HTMLElement.prototype as unknown as { animate?: unknown };
  const hadOwn = Object.prototype.hasOwnProperty.call(proto, 'animate');
  const original = proto.animate;
  const calls: RecordedAnimation[] = [];
  Object.defineProperty(proto, 'animate', {
    configurable: true,
    writable: true,
    value(this: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      const call = { element: this, keyframes, options, cancelled: false };
      calls.push(call);
      return { cancel() { call.cancelled = true; }, finished: new Promise(() => {}) };
    },
  });
  return { calls, restore() { if (hadOwn) proto.animate = original; else delete proto.animate; } };
}
