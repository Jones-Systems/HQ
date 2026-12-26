import { useId, useState, type FormEvent } from 'react';
import { Button, StatusChip } from '@hq/ui';
import {
  DEFAULT_BRAND_ID, FEATURE_HQ_REQUEST_ID, LIMITS, PortFailure, checkBrandName, codePoints, hasFeature, newRequestId, portErrorOf,
  type SocialSession, type SocialWorkspacePort, type WorkspaceSnapshot,
} from '../core';
import { errorText } from './actions';

/** A brand asked for and not confirmed yet: its request ID, and the brands there were before it. */
interface BrandRequest { readonly id: string; readonly known: readonly string[] }
/** Kept in the session by brand name, so leaving the page does not forget a request that may still arrive. */
const REQUESTS = 'brand-requests';

export interface BrandManagerProps {
  readonly session: SocialSession;
  readonly port: SocialWorkspacePort;
  readonly snapshot: WorkspaceSnapshot;
  readonly paused?: string;
}

/**
 * Lists brands and adds one (RC-3). The built-in brand is shown as present, never created.
 * Adding is one `addBrand` call followed by one workspace read to show the stored list. After a lost reply that read
 * also tells whether the brand was added. A second try carries the request ID of the first, so the service makes one
 * brand; a service that does not recognise request IDs is read again before the second try instead.
 */
export function BrandManager({ session, port, snapshot, paused }: BrandManagerProps) {
  const id = useId();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const requests = () => (session.getState().view[REQUESTS] ?? new Map()) as ReadonlyMap<string, BrandRequest>;

  function remember(brand: string, request: BrandRequest | null) {
    const next = new Map(requests());
    if (request) next.set(brand, request);
    else next.delete(brand);
    session.setView(REQUESTS, next);
  }

  function added(brand: string) {
    remember(brand, null);
    setError(null);
    setName('');
    setStatus(`Added ${brand}.`);
  }

  /** Reads the workspace and looks for the brand that was asked for; null when it could not be read. */
  async function arrived(brand: string, request: BrandRequest): Promise<boolean | null> {
    await session.load(port);
    const load = session.getState().workspace;
    if (load.status !== 'ready') return null;
    return load.snapshot.brands.some((stored) => stored.name === brand && !request.known.includes(stored.id));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || paused) return;
    setStatus(null);
    const checked = checkBrandName(name);
    if (!checked.ok) {
      setError(checked.error.message);
      return;
    }
    const brand = checked.value;
    const earlier = requests().get(brand);
    const request = earlier ?? { id: newRequestId(), known: snapshot.brands.map((stored) => stored.id) };
    const recognised = hasFeature(snapshot, FEATURE_HQ_REQUEST_ID);
    setBusy(true);
    try {
      if (earlier && !recognised) {
        const found = await arrived(brand, earlier);
        if (found === null) throw new PortFailure({ kind: 'unavailable' });
        if (found) return added(brand);
      }
      remember(brand, request);
      await port.addBrand(brand, recognised ? request.id : undefined);
      added(brand);
      await session.load(port);
    } catch (reason) {
      const portError = portErrorOf(reason);
      if (portError?.kind === 'unknown') {
        if (await arrived(brand, request)) return added(brand);
      } else if (!earlier) remember(brand, null);
      setError(portError ? errorText(portError, 'brand') : 'The brand could not be added.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="soc-brands" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>Brands</h2>
      <ul className="soc-rows" aria-label="Brands">
        {snapshot.brands.map((brand) => (
          <li key={brand.id} className="soc-row">
            <span className="soc-row-main"><strong>{brand.name}</strong></span>
            {brand.id === DEFAULT_BRAND_ID && <StatusChip tone="neutral" label="Built in" />}
          </li>
        ))}
      </ul>
      <form className="soc-inline" onSubmit={(event) => void submit(event)} noValidate>
        <div className="soc-field">
          <label htmlFor={`${id}-name`}>New brand name</label>
          <input
            id={`${id}-name`} value={name} onChange={(event) => setName(event.target.value)} disabled={busy}
            aria-invalid={error ? true : undefined} aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
          />
          <small id={`${id}-hint`} className="hq-meta">{codePoints(name)} / {LIMITS.brandName} characters</small>
        </div>
        <Button type="submit" variant="secondary" size="sm" busy={busy} busyLabel="Adding…" disabled={Boolean(paused)}>Add brand</Button>
      </form>
      {error && <p id={`${id}-error`} className="soc-note soc-note--danger" role="alert">{error}</p>}
      {status && <p className="soc-note" role="status">{status}</p>}
    </section>
  );
}
