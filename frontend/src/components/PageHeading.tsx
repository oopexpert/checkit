import { useEffect, useRef, type ReactNode } from 'react';

interface PageHeadingProps {
  children: ReactNode;
  focusOnMount?: boolean;
}

/** Genau eine Hauptueberschrift je Seite. */
export function PageHeading({ children, focusOnMount = false }: PageHeadingProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusOnMount) headingRef.current?.focus();
  }, [focusOnMount]);
  return <h1 ref={headingRef} className="page-heading" tabIndex={focusOnMount ? -1 : undefined}>{children}</h1>;
}
