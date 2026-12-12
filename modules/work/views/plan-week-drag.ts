import { useEffect, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { settleInto } from './calendar-motion';
import type { PlanCard } from './plan-week-model';

type Point = { x: number; y: number };
export function usePlanDrag(week: string, onDrop: (card: PlanCard, zone: string, point: Point) => void, preview: (card: PlanCard, zone: string) => string) {
  const active = useRef<(() => void) | null>(null);
  const dragged = useRef<HTMLElement | null>(null);
  useEffect(() => () => { active.current?.(); dragged.current = null; }, [week]);
  const suppressDragClick = (event: ReactMouseEvent<HTMLElement>) => {
    if (event.detail !== 0 && dragged.current === event.currentTarget) {
      event.preventDefault();
      event.stopPropagation();
    }
    dragged.current = null;
  };
  const beginPointer = (event: ReactPointerEvent<HTMLElement>, card: PlanCard) => {
    if (active.current) return;
    dragged.current = null;
    const target = event.target as Element;
    if (event.button !== 0 || !event.currentTarget.contains(target)
      || (target.closest('button, input, a, [role=menu]') && !target.closest('.wv-row .wv-link'))) return;
    const source = event.currentTarget;
    const board = source.closest('.wv-week-board');
    const hitTest = ({ x, y }: Point) => {
      const target = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-plan-zone]');
      return target && board?.contains(target) && source.isConnected ? target : null;
    };
    const origin = { x: event.clientX, y: event.clientY };
    let point = origin;
    let ghost: HTMLElement | null = null;
    let zone: HTMLElement | null = null;
    let frame = 0;
    let badge: HTMLElement | null = null;
    let width = 0;
    let height = 0;
    const paint = () => {
      if (!ghost) return;
      const hit = hitTest(point);
      if (hit !== zone || !width) {
        zone?.removeAttribute('data-over');
        zone = hit;
        zone?.setAttribute('data-over', 'true');
        if (badge) badge.textContent = hit?.dataset.planZone ? preview(card, hit.dataset.planZone) : 'Release to cancel';
        width = ghost.offsetWidth;
        height = ghost.offsetHeight;
      }
      // Flip the preview at the window edges so the effect of a drop stays visible.
      const x = point.x + width + 24 > window.innerWidth ? point.x - width - 12 : point.x + 12;
      const y = point.y + height + 24 > window.innerHeight ? point.y - height - 12 : point.y + 12;
      ghost.style.setProperty('--plan-x', `${Math.max(12, x)}px`);
      ghost.style.setProperty('--plan-y', `${Math.max(12, y)}px`);
      // On stacked boards the outer page must still scroll after the backlog reaches either end.
      for (let scroll = hit ?? board?.parentElement; scroll; scroll = scroll.parentElement) {
        if (scroll.scrollHeight <= scroll.clientHeight || !/(auto|scroll)/.test(getComputedStyle(scroll).overflowY)) continue;
        const rect = scroll.getBoundingClientRect();
        const before = scroll.scrollTop;
        scroll.scrollTop += point.y > rect.bottom - 40 ? 12 : point.y < rect.top + 40 ? -12 : 0;
        if (scroll.scrollTop !== before) break;
      }
      frame = requestAnimationFrame(paint);
    };
    const start = () => {
      if (ghost) return;
      dragged.current = source;
      ghost = document.createElement('div');
      ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
      ghost.classList.add('wk-overlay', 'wv-plan-ghost');
      const title = document.createElement('span');
      title.textContent = card.item.title;
      badge = document.createElement('p'); badge.className = 'wv-plan-drop-badge';
      ghost.append(title, badge);
      board?.setAttribute('data-wk-dragging', 'true');
      document.body.appendChild(ghost); source.setAttribute('data-drag-source', 'true'); paint();
    };
    const timer = window.setTimeout(() => { if (event.pointerType === 'touch') start(); }, 320);
    const cleanup = () => {
      clearTimeout(timer); cancelAnimationFrame(frame); ghost?.remove(); zone?.removeAttribute('data-over'); source.removeAttribute('data-drag-source');
      board?.removeAttribute('data-wk-dragging');
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); window.removeEventListener('keydown', key);
      window.removeEventListener('blur', cancel);
      active.current = null;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      point = { x: e.clientX, y: e.clientY };
      if (!ghost && Math.hypot(point.x - origin.x, point.y - origin.y) >= 5) {
        if (event.pointerType === 'touch') { cleanup(); return; }
        start();
      }
      if (ghost) e.preventDefault();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      point = { x: e.clientX, y: e.clientY };
      const dragged = !!ghost;
      const target = dragged ? hitTest(point)?.dataset.planZone : undefined;
      cleanup();
      if (dragged && target) onDrop(card, target, point);
      else if (dragged) settleInto(source, point);
    };
    const cancel = (e?: Event) => {
      if (e && 'pointerId' in e && e.pointerId !== event.pointerId) return;
      const dragged = !!ghost; cleanup(); if (dragged) settleInto(source, point);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); } };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel); window.addEventListener('keydown', key);
    window.addEventListener('blur', cancel);
    active.current = cleanup;
  };
  return { beginPointer, suppressDragClick };
}
