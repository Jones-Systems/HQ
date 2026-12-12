/**
 * The toolbar's focus-only note is in flow. Let the next control take focus
 * normally, but keep its hit target still until the pointer is released.
 * Standalone boards have the capture shortcut without a toolbar.
 */
export function bindCaptureHelp(root: HTMLElement) {
  const form = root.querySelector<HTMLElement>('.wd-capture');
  if (!form) return;

  const hasFocusHelp = () => form.contains(document.activeElement)
    && !form.hasAttribute('data-alert') && !form.hasAttribute('data-help-dismissed');
  let release: (() => void) | undefined;
  const onPress = (event: PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary) return;
    release?.();
    if (!hasFocusHelp() || !(event.target instanceof Node) || form.contains(event.target)) return;

    form.setAttribute('data-hold-help', '');
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    let frame: number | undefined;
    const finish = () => {
      controller.abort();
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      form.removeAttribute('data-hold-help');
      release = undefined;
    };
    release = finish;
    window.addEventListener('pointercancel', (cancel) => {
      if (cancel.pointerId === event.pointerId) finish();
    }, options);
    window.addEventListener('blur', finish, { signal: controller.signal });
    window.addEventListener('pointerup', (up) => {
      if (up.pointerId !== event.pointerId || frame !== undefined) return;
      // A click already has a target. A drag or release elsewhere may send
      // no click at all, so release the space before the next paint too.
      window.addEventListener('click', finish, options);
      frame = window.requestAnimationFrame(() => {
        frame = undefined;
        finish();
      });
    }, options);
  };

  const showHelp = () => form.removeAttribute('data-help-dismissed');
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || !hasFocusHelp()) return;
    event.stopPropagation();
    form.setAttribute('data-help-dismissed', '');
  };
  root.addEventListener('pointerdown', onPress, true);
  form.addEventListener('keydown', onKeyDown);
  form.addEventListener('focusin', showHelp);
  form.addEventListener('input', showHelp);
  return () => {
    release?.();
    showHelp();
    root.removeEventListener('pointerdown', onPress, true);
    form.removeEventListener('keydown', onKeyDown);
    form.removeEventListener('focusin', showHelp);
    form.removeEventListener('input', showHelp);
  };
}
