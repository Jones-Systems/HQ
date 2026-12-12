const paths = {
  comment: 'M6 15H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4 3zM6 7h8M6 11h5',
  move: 'M4 2.5 17 9l-6 2-2 6z',
  label: 'M4 7V4h12v3M10 4v12M7 16h6',
  box: 'M5 4h10q2 0 2 2v8q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Z',
  arrow: 'M4 16 16 4M7 4h9v9',
  ink: 'M3 17l1-4L14 3l3 3L7 16zM11.5 5.5l3 3M11 17h6',
  eraser: 'm3 12 9-9 5 5-9 9H7zM7 8l5 5M8 17h9',
  pick: 'M3 7V3h4M13 3h4v4M3 13v4h4M9 9l8 3-3.5 1.5L12 17z',
  cite: 'M8 5C5 6 3 8 3 12v3h5v-5H4M17 5c-3 1-5 3-5 7v3h5v-5h-4',
  undo: 'M7 4 3 8l4 4M3 8h9a5 5 0 0 1 5 5v3',
  redo: 'm13 4 4 4-4 4M17 8H8a5 5 0 0 0-5 5v3',
  copy: 'M7 7h10v10H7zM3 13V3h10',
  down: 'm5 8 5 5 5-5',
  done: 'm4 10 4 4 8-9',
  flag: 'M4 17V4c4-4 8 4 12 0v8c-4 4-8-4-12 0',
  delete: 'M3 5h14M8 5V3h4v2M5 5l1 12h8l1-12M8.5 8v6m3-6v6',
  keyboard: 'M2 4h16v12H2zM5 8h.2M8.3 8h.2m3.1 0h.2m3.1 0h.2M6 12h8',
};

export function ReviewIcon({ name }: { name: keyof typeof paths }) {
  return <svg className="hqa-icon" aria-hidden="true" focusable="false" viewBox="0 0 20 20"
    fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
