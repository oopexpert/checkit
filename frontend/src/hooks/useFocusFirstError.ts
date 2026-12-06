import { useCallback, type RefObject } from 'react';

export function useFocusFirstError(fields: readonly RefObject<HTMLElement | null>[], fallback: RefObject<HTMLElement | null>) {
  return useCallback((hasErrors: readonly boolean[]) => {
    const firstInvalidIndex = hasErrors.findIndex(Boolean);
    const target = firstInvalidIndex < 0 ? fallback.current : fields[firstInvalidIndex]?.current;
    if (!target) return;
    if (target instanceof HTMLButtonElement && target.disabled) {
      window.setTimeout(() => target.focus(), 0);
      return;
    }
    target.focus();
  }, [fields, fallback]);
}
