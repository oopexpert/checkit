import { useEffect, useRef, type ReactNode } from 'react';

interface PageHeadingProps {
  children: ReactNode;
  focusOnMount?: boolean;
  focusKey?: string;
}

/** Genau eine Hauptueberschrift je Seite. */
export function PageHeading({ children, focusOnMount = false, focusKey }: PageHeadingProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusOnMount) headingRef.current?.focus();
  }, [focusOnMount, focusKey]);
  return <h1 ref={headingRef} className="page-heading" tabIndex={focusOnMount ? -1 : undefined}>{children}</h1>;
}
