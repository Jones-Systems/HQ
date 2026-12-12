import { STEPS, type StepProgress } from './model.ts';

/** Freeze can be the current step while the owner is still editing a draft. */
export function RequestStepper({ progress }: { readonly progress: StepProgress }) {
  return <ol className="hqr-steps" aria-label="Request progress" data-position={progress.index}>
    {STEPS.map((step, index) => {
      const done = progress.completed.includes(step);
      const current = step === progress.current;
      return <li key={step} className="hqr-step" data-done={done} data-current={current}
        aria-current={current ? 'step' : undefined}>
        {index > 0 && <span className="hqr-step-divider" aria-hidden="true">›</span>}
        <span className="hqr-step-label">{step}</span>
        {done && <span className="hq-sr-only">, done</span>}
        {current && progress.detail && <span className="hqr-step-detail">{progress.detail}</span>}
      </li>;
    })}
  </ol>;
}
