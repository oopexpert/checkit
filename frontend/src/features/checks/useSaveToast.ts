import { useCallback, useEffect, useRef, useState } from 'react';

const TOAST_DURATION_MS = 1500;

export function useSaveToast() {
  const [visible, setVisible] = useState(false);
  const [announced, setAnnounced] = useState(false);
  const timeout = useRef<number | undefined>(undefined);

  const announceSaved = useCallback(() => {
    setAnnounced(true);
    setVisible(true);
    window.clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => {
      setVisible(false);
      setAnnounced(false);
    }, TOAST_DURATION_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(timeout.current), []);

  return { visible, announced, announceSaved };
}
