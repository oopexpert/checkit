import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BackLink } from './BackLink';
import { PageHeading } from './PageHeading';

export interface ClientNotFoundProps {
  backTo: string;
  backLabel?: string;
}

export function ClientNotFound({ backTo, backLabel }: ClientNotFoundProps): ReactNode {
  const { t } = useTranslation();
  return <section className="page">
    <BackLink to={backTo}>{backLabel ?? t('clients.backToList')}</BackLink>
    <PageHeading focusOnMount>{t('clients.notFound')}</PageHeading>
  </section>;
}
