import type { ReactNode, MouseEventHandler } from 'react';
import { Link } from 'react-router';

export interface BackLinkProps {
  to: string;
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  className?: string;
}

export function BackLink({ to, children, onClick, className }: BackLinkProps) {
  const classes = ['manager-back-link', 'manager-back-link--top', className].filter(Boolean).join(' ');
  return <Link className={classes} to={to} onClick={onClick}>{children}</Link>;
}
