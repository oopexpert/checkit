import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { BackLink } from '../../components/BackLink';
import { PageHeading } from '../../components/PageHeading';
import { provider } from '../../legal/provider';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export function ImprintPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  useDocumentTitle('legal.imprint.documentTitle');
  // Der erste Eintrag einer Browsersitzung hat den Schluessel "default": Dann gibt es keine vorige Seite der Anwendung
  // (Direktaufruf, neuer Tab), und der Link fuehrt stattdessen zur Startseite.
  const cameFromApp = location.key !== 'default';

  return (
    <section className="page legal-page">
      <BackLink
        to="/"
        onClick={(event) => {
          const plainClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
          if (cameFromApp && plainClick) {
            event.preventDefault();
            void navigate(-1);
          }
        }}
      >
        {t(cameFromApp ? 'legal.imprint.back' : 'legal.imprint.toStart')}
      </BackLink>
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
