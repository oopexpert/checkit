import { useTranslation } from 'react-i18next';
import { HistoryBackLink } from '../../components/HistoryBackLink';
import { PageHeading } from '../../components/PageHeading';
import { provider } from '../../legal/provider';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export function ImprintPage() {
  const { t } = useTranslation();
  useDocumentTitle('legal.imprint.documentTitle');

  return (
    <section className="page legal-page">
      <HistoryBackLink backKey="legal.imprint.back" toStartKey="legal.imprint.toStart" />
      <PageHeading focusOnMount>{t('legal.imprint.heading')}</PageHeading>
      <h2>{t('legal.imprint.sectionHeading')}</h2>
      <dl className="legal-details">
        <dt>{t('legal.imprint.name')}</dt>
        <dd>{provider.name}</dd>
        <dt>{t('legal.imprint.address')}</dt>
        <dd>{provider.street}<br />{provider.postalCode} {provider.city}</dd>
      </dl>
      <h3>{t('legal.imprint.contact')}</h3>
      <dl className="legal-details">
        <dt>{t('legal.imprint.email')}</dt>
        <dd><a href={`mailto:${provider.email}`}>{provider.email}</a></dd>
      </dl>
    </section>
  );
}
