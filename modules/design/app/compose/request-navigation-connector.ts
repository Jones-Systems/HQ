import { useLayoutEffect, useRef, useState } from 'react';
import type { ConnectorController } from '../../connector/src/controller.ts';
import type { DecisionPacket } from '../../requests/src/contract.ts';
import type { RequestSession } from '../../requests/src/session.ts';
import type { RunsEnvironment } from '../sections/runs/env.ts';
import { resolvePacket } from './request-navigation.ts';

// The workspace shares one controller across mounts. Verification inside selectPacket is asynchronous
// and cannot be cancelled. Always finish an older selection and its cleanup before applying the next.
const selections = new WeakMap<ConnectorController, Promise<void>>();

function enqueue(controller: ConnectorController, action: () => Promise<void>) {
  const previous = selections.get(controller) ?? Promise.resolve();
  const next = previous.then(action);
  selections.set(controller, next.catch(() => undefined));
  return next;
}

async function clearPacket(controller: ConnectorController) {
  if (controller.view().busy) {
    await new Promise<void>(resolve => {
      const stop = controller.subscribe(() => {
        if (!controller.view().busy) { stop(); resolve(); }
      });
    });
  }
  await controller.setPacket(null);
}

export function usePacketSelection({ controller, pipeline }: RunsEnvironment, session: RequestSession, initial: DecisionPacket | null) {
  const [choice, choose] = useState({ packet: initial });
  const current = useRef<typeof choice | null>(null);
  const [result, setResult] = useState<{ choice: typeof choice; status: 'ready' | 'failed' } | null>(null);
  const { packet } = choice;
  const valid = !packet || !!resolvePacket(session.state, packet);
  const status = !valid ? 'failed' : result?.choice === choice ? result.status : 'opening';
  useLayoutEffect(() => {
    let active = true;
    current.current = choice;
    controller.cancel();
    void enqueue(controller, async () => {
      if (!active) return;
      await clearPacket(controller);
      if (!active || !valid) return;
      if (packet) {
        if (!resolvePacket(session.state, packet)) { setResult({ choice, status: 'failed' }); return; }
        await pipeline.selectPacket(session, packet.packetId);
        if (!active) return;
        if (!resolvePacket(session.state, packet)) {
          await clearPacket(controller);
          if (active) setResult({ choice, status: 'failed' });
          return;
        }
      }
      setResult({ choice, status: 'ready' });
    }).catch(() => {
      if (!active) return;
      setResult({ choice, status: 'failed' });
      void enqueue(controller, () => clearPacket(controller));
    });
    return () => {
      active = false;
      current.current = null;
      controller.cancel();
      void enqueue(controller, () => clearPacket(controller));
    };
  }, [controller, pipeline, session, choice, valid]);

  return {
    opened: status === 'ready' ? packet : null,
    status,
    back(openRequests: (packet?: DecisionPacket) => void) {
      if (current.current !== choice) return;
      controller.cancel();
      openRequests(packet ?? undefined);
    },
    open(next: DecisionPacket) {
      if (current.current === choice && resolvePacket(session.state, next)) choose({ packet: next });
    },
  };
}
