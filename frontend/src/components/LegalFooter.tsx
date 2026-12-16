import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';

/** Adresse der statischen Online-Doku (frontend/public/hilfe). Bewusst ein normaler Link, keine Router-Route. */
export const DOCUMENTATION_URL = '/hilfe/index.html';

/** Fussbereich jeder Seite. Bewusst kein `<nav>`: Die Navigation der Anwendung steht in der Kopfzeile (und fehlt beim Pflichtwechsel des Passworts). */
export function LegalFooter() {
  const { t } = useTranslation();
  const location = useLocation();

  return (
    <footer className="legal-footer">
      <div className="legal-footer__links">
        <Link to="/impressum" aria-current={location.pathname === '/impressum' ? 'page' : undefined}>
          {t('legal.imprint.heading')}
        </Link>
        <a href={DOCUMENTATION_URL} target="_blank" rel="noopener">
          {t('legal.documentation.link')}{' '}
          <span className="visually-hidden">{t('legal.documentation.newTab')}</span>
        </a>
      </div>
    </footer>
  );
}
