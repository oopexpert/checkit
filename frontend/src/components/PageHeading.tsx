import type { ReactNode } from 'react';

interface PageHeadingProps {
  children: ReactNode;
}

/** Genau eine Hauptueberschrift je Seite. */
export function PageHeading({ children }: PageHeadingProps) {
  return <h1 className="page-heading">{children}</h1>;
}
