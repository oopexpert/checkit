import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

/** Minimaler Navigationsanker bis die vollständige Übersicht in US-4.11 folgt. */
export function CheckOverviewPlaceholder() {
  const { t } = useTranslation();
  const { client = '' } = useParams();
  useDocumentTitle('checks.overview.documentTitle');
  return <section className="page">
    <PageHeading focusOnMount>{t('checks.overview.heading')}</PageHeading>
    <Link className="manager-back-link" to={`/my-clients/${encodeURIComponent(client)}/checks`}>{t('checks.back')}</Link>
  </section>;
}
