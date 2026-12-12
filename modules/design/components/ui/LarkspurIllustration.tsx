import type { RenderInput } from '../src/contract.ts';
import { COLOR_PATTERN } from '../src/model/props.ts';

/** Only HQ's two fictional studies have drawings. Keep even the shop action inert. */
export function larkspurIllustration({ componentId, sourceRevision, props }: Pick<RenderInput, 'componentId' | 'sourceRevision' | 'props'>) {
  if (sourceRevision !== 1) return null;
  if (componentId === 'synthetic-button') {
    const { label, tone, size, disabled, radius } = props;
    if (typeof label !== 'string' || typeof disabled !== 'boolean'
      || (tone !== 'primary' && tone !== 'neutral' && tone !== 'danger')
      || (size !== 'sm' && size !== 'md' && size !== 'lg')
      || typeof radius !== 'number' || !Number.isFinite(radius) || radius < 0 || radius > 24) return null;

    return <span className="hqc-shop-action" data-sample-illustration="button"
      data-tone={tone} data-size={size} data-disabled={disabled} style={{ borderRadius: radius }}>
      {label}
    </span>;
  }
  if (componentId === 'synthetic-card') {
    const { title, body, surface, showBadge } = props;
    if (typeof title !== 'string' || typeof body !== 'string' || typeof showBadge !== 'boolean'
      || typeof surface !== 'string' || !COLOR_PATTERN.test(surface)) return null;

    return <div className="hqc-tea-card" data-sample-illustration="card" style={{ backgroundColor: surface }}>
      <div className="hqc-tea-band">
        <svg aria-hidden="true" viewBox="0 0 44 32" width="44" height="32" fill="currentColor">
          <path d="M20 27C6 27 2 16 2 10c12 0 19 6 18 17Zm2-5C13 14 18 5 23 1c6 8 5 15-1 21Zm2 5c0-11 8-17 18-17-1 11-8 17-18 17Z" />
          <path d="M22 31V19" stroke="currentColor" strokeWidth="2" />
        </svg>
        {showBadge && <span className="hqc-tea-badge">Best seller</span>}
      </div>
      <div className="hqc-tea-copy">
        <strong>{title}</strong>
        <span>{body}</span>
      </div>
    </div>;
  }
  return null;
}
