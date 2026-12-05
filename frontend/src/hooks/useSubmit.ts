import { useCallback, useRef, useState } from 'react';

/** Prevents concurrent submissions, including rapid repeated activation. */
export function useSubmit() {
  const active = useRef(false);
  const [pending, setPending] = useState(false);

  const submit = useCallback(async (action: () => Promise<void>): Promise<boolean> => {
    if (active.current) return false;
    active.current = true;
    setPending(true);
    try {
      await action();
      return true;
    } finally {
      active.current = false;
      setPending(false);
    }
  }, []);

  return { pending, submit };
}
