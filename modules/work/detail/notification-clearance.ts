/** Measure the fixed host, not the scroller whose height we change. */
export function keepCardClear(panel: HTMLElement) {
  const host = panel.closest<HTMLElement>('.wd-sheet, .wd-detail-host');
  const stack = panel.ownerDocument.querySelector<HTMLElement>('.hq-toast-viewport');
  if (!host || !stack || typeof ResizeObserver === 'undefined') return;
  const gap = '--wd-card-clearance';

  const fit = () => {
    const bounds = host.getBoundingClientRect();
    const notices = stack.getBoundingClientRect();
    // On Weekly plan a notice can be docked beside the details instead.
    const overlap = notices.height > 0 && notices.right > bounds.left && notices.left < bounds.right
      && notices.top < bounds.bottom && notices.bottom > bounds.top;
    const clearance = overlap ? Math.ceil(bounds.bottom - notices.top) : 0;
    const before = host.style.getPropertyValue(gap);
    const after = clearance > 0 ? `${clearance}px` : '';
    if (after === before) return;
    if (after) host.style.setProperty(gap, after);
    else host.style.removeProperty(gap);
    const focused = panel.ownerDocument.activeElement;
    if (clearance && focused instanceof HTMLElement && panel.contains(focused)) {
      focused.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  };

  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(stack);
  observer.observe(host);
  window.addEventListener('resize', fit);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', fit);
    host.style.removeProperty(gap);
  };
}
