import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { BackLink } from './BackLink';

/** Sprachschluessel der Seiten, die den Baustein nutzen (die Schluesseltypen von i18next verlangen bekannte Schluessel). */
export type HistoryBackLinkKey = 'legal.imprint.back' | 'legal.imprint.toStart' | 'auth.account.back' | 'auth.account.toStart';

export interface HistoryBackLinkProps {
  /** i18n-Schluessel des Linktextes "Zurueck" (es gibt eine vorige Seite der Anwendung). */
  backKey: HistoryBackLinkKey;
  /** i18n-Schluessel des Linktextes "Zur Startseite" (Direktaufruf, keine vorige Seite). */
  toStartKey: HistoryBackLinkKey;
}

/**
 * Link oberhalb der Seitenueberschrift: fuehrt auf die vorige Seite der Anwendung ("Zurueck"), sonst zur Startseite.
 * Sonderklicks (Strg, Umschalt, Alt, Mittelklick) werden nicht abgefangen, der Link verhaelt sich dann wie ein normaler Link auf `/`.
 */
export function HistoryBackLink({ backKey, toStartKey }: HistoryBackLinkProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  // Der erste Eintrag einer Browsersitzung hat den Schluessel "default": Dann gibt es keine vorige Seite der Anwendung
  // (Direktaufruf, neuer Tab), und der Link fuehrt stattdessen zur Startseite.
  const cameFromApp = location.key !== 'default';

  return (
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
      {t(cameFromApp ? backKey : toStartKey)}
    </BackLink>
  );
}
