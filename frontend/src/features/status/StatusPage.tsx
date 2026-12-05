import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Announcer } from '../../components/Announcer';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { formatTime } from '../../lib/formatTime';
import { StatusRow } from './StatusRow';
import { useHealth, type HealthState } from './useHealth';

type RowState = 'ok' | 'unreachable' | 'unknown';

/** Zustand der beiden Zeilen; Backend gilt als nicht erreichbar, wenn der Abruf scheiterte. */
function rowStates(state: Exclude<HealthState, { phase: 'loading' }>): { backend: RowState; database: RowState } {
  if (state.phase === 'failed') return { backend: 'unreachable', database: 'unknown' };
  return { backend: state.health.backend, database: state.health.database };
}

export function StatusPage() {
  const { t } = useTranslation();
  const { state, refresh } = useHealth();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useDocumentTitle('status.documentTitle');

  const loading = state.phase === 'loading';

  // Manche Browser verlieren den Fokus, wenn der fokussierte Button deaktiviert wird;
  // nach dem Abruf geben wir ihn dem Button zurueck, sofern er nicht woanders hingewandert ist.
  useLayoutEffect(() => {
    if (loading || !restoreFocus.current) return;
    restoreFocus.current = false;
    const active = document.activeElement;
    if (active === document.body || active === null) buttonRef.current?.focus();
  }, [loading]);

  let results;
  let announcement = '';
  if (state.phase === 'loading') {
    results = <p className="status-loading">{t('status.loading')}</p>;
  } else {
    const rows = rowStates(state);
    const backendText = t('status.backend', { state: t(`status.state.${rows.backend}`) });
    const databaseText = t('status.database', { state: t(`status.state.${rows.database}`) });
    announcement = t('status.announcement', { backend: backendText, database: databaseText });
    results = (
      <>
        <ul className="status-list">
          <StatusRow symbol={rows.backend}>{backendText}</StatusRow>
          <StatusRow symbol={rows.database}>{databaseText}</StatusRow>
        </ul>
        <p className="status-meta">{t('status.checkedAt', { time: formatTime(state.checkedAt) })}</p>
      </>
    );
  }

  return (
    <main className="page">
      <PageHeading focusOnMount>{t('status.heading')}</PageHeading>

      <div className="status-actions">
        <button
          ref={buttonRef}
          type="button"
          className="button"
          disabled={loading}
          onClick={() => {
            restoreFocus.current = true;
            refresh();
          }}
        >
          {t('status.refresh')}
        </button>
      </div>

      <div className="status-results" aria-busy={loading}>
        {results}
      </div>

      <Announcer message={announcement} />
    </main>
  );
}
