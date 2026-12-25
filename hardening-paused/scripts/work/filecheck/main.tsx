import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ImportSlot } from '@social/workbench/fields';
(window as any).lost = [];
addEventListener('unhandledrejection', (e) => (window as any).lost.push(`${e.reason?.name}: ${e.reason?.message}`));
function App() {
  const [values, setValues] = useState<any[]>([]);
  return <div id="ready"><ImportSlot id="slot" label="Site configuration" multiple values={values} onAdd={(v: any) => setValues((all) => [...all, v])} onRemove={() => {}} /></div>;
}
createRoot(document.getElementById('root')!).render(<App />);
