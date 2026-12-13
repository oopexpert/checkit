import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';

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
      </div>
    </footer>
  );
}
