import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageHeading } from './PageHeading';

export interface ClientNotFoundProps {
  backTo: string;
  backLabel?: string;
}

export function ClientNotFound({ backTo, backLabel }: ClientNotFoundProps): ReactNode {
  const { t } = useTranslation();
  return <section className="page">
    <PageHeading focusOnMount>{t('clients.notFound')}</PageHeading>
    <Link to={backTo}>{backLabel ?? t('clients.backToList')}</Link>
  </section>;
}
