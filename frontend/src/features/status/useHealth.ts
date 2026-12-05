import { useCallback, useEffect, useRef, useState } from 'react';
import { getHealth, type HealthView } from '../../api/health';

export type HealthState =
  | { phase: 'loading' }
  | { phase: 'loaded'; health: Extract<HealthView, { kind: 'reachable' }>; checkedAt: Date }
  | { phase: 'failed'; checkedAt: Date };

export interface UseHealth {
  state: HealthState;
  refresh: () => void;
}

/** Ruft den Status beim Einblenden und bei jeder Aktualisierung neu ab; nichts wird zwischengespeichert. */
export function useHealth(): UseHealth {
  const [state, setState] = useState<HealthState>({ phase: 'loading' });
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ phase: 'loading' });
    void getHealth(controller.signal).then((health) => {
      if (controller.signal.aborted) return;
      const checkedAt = new Date();
      setState(
        health.kind === 'reachable'
          ? { phase: 'loaded', health, checkedAt }
          : { phase: 'failed', checkedAt },
      );
    });
  }, []);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  return { state, refresh: load };
}
