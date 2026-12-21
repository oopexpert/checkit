import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';

/** Adresse der statischen Online-Doku (frontend/public/hilfe) je Sprache; unbekannte Sprachen nutzen Deutsch. */
const documentationPaths: Record<string, string> = {
  de: '/hilfe/index.html',
  en: '/hilfe/en/index.html',
};

/** Bewusst ein normaler Link, keine Router-Route: sonst wuerde der Router `/hilfe/...` als App-Route behandeln. */
export function documentationUrl(language: string | undefined): string {
  return documentationPaths[language ?? ''] ?? documentationPaths.de;
}

/** Fussbereich jeder Seite. Bewusst kein `<nav>`: Die Navigation der Anwendung steht in der Kopfzeile (und fehlt beim Pflichtwechsel des Passworts). */
export function LegalFooter() {
  const { t, i18n } = useTranslation();
  const location = useLocation();

  return (
    <footer className="legal-footer">
      <div className="legal-footer__links">
        <Link to="/impressum" aria-current={location.pathname === '/impressum' ? 'page' : undefined}>
          {t('legal.imprint.heading')}
        </Link>
        <a href={documentationUrl(i18n.resolvedLanguage)} target="_blank" rel="noopener">
          {t('legal.documentation.link')}{' '}
          <span className="visually-hidden">{t('legal.documentation.newTab')}</span>
        </a>
      </div>
    </footer>
  );
}
