import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** Prevents concurrent submissions, including rapid repeated activation. */
export function useSubmit(focusTarget?: RefObject<HTMLElement | null>) {
  const active = useRef(false);
  const restoreFocus = useRef(false);
  const wasPending = useRef(false);
  const [pending, setPending] = useState(false);

  useLayoutEffect(() => {
    if (pending) {
      wasPending.current = true;
      return;
    }
    if (!wasPending.current) return;
    wasPending.current = false;
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    if (document.activeElement === document.body || document.activeElement == null) {
      focusTarget?.current?.focus();
    }
  }, [focusTarget, pending]);

  const submit = useCallback(async (action: () => Promise<void>): Promise<boolean> => {
    if (active.current) return false;
    restoreFocus.current = Boolean(focusTarget?.current && document.activeElement === focusTarget.current);
    active.current = true;
    setPending(true);
    try {
      await action();
      return true;
    } finally {
      active.current = false;
      setPending(false);
    }
  }, [focusTarget]);

  return { pending, submit };
}
