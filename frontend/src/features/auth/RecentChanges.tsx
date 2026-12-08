import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { getRecentChanges, type RecentChange, type RecentChangeKind } from '../../api/myClients';
import { fetchMyClients, type MyClient } from '../../api/myClients';
import { ErrorNotice } from '../../components/ErrorNotice';

export interface RecentChangesDeps {
  getRecentChanges: typeof getRecentChanges;
  fetchMyClients: typeof fetchMyClients;
}

const defaultDeps: RecentChangesDeps = { getRecentChanges, fetchMyClients };
const kindTranslationKeys = {
  CATEGORY: 'auth.start.recent.kind.CATEGORY',
  CHECK_ELEMENT_TYPE: 'auth.start.recent.kind.CHECK_ELEMENT_TYPE',
  UNIT_UNDER_TEST: 'auth.start.recent.kind.UNIT_UNDER_TEST',
} as const satisfies Record<RecentChangeKind, string>;

function itemPath(item: RecentChange): string {
  const client = encodeURIComponent(item.clientName);
  const name = encodeURIComponent(item.name);
  if (item.kind === 'CATEGORY') return `/my-clients/${client}/categories/${name}`;
  if (item.kind === 'CHECK_ELEMENT_TYPE') return `/my-clients/${client}/check-element-types/${name}/edit`;
  return `/my-clients/${client}/units-under-test/${name}`;
}

export function RecentChanges({ deps = defaultDeps }: { deps?: RecentChangesDeps }) {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<RecentChange[]>();
  const [failed, setFailed] = useState(false);
  const [managerClients, setManagerClients] = useState<MyClient[] | undefined>();
  const [managerClientsFailed, setManagerClientsFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    setItems(undefined);
    setManagerClients(undefined);
    setManagerClientsFailed(false);
    void deps.fetchMyClients()
      .then((result) => setManagerClients(result.clients.filter((client) => client.role === 'MANAGER')))
      .catch(() => { setManagerClients(undefined); setManagerClientsFailed(true); });
    void deps.getRecentChanges().then((result) => setItems(result.items)).catch(() => setFailed(true));
  }, [deps]);

  useEffect(() => { load(); }, [load]);

  if (items === undefined && !failed) {
    return <section className="recent-changes" aria-labelledby="recent-changes-heading">
      <h2 className="recent-changes__heading" id="recent-changes-heading">{t('auth.start.recent.heading')}</h2>
      <p className="recent-changes__loading" role="status" aria-live="polite">{t('auth.start.recent.loading')}</p>
    </section>;
  }
  if (items?.length === 0) return null;

  const multipleClients = managerClients
    ? managerClients.length > 1
    : managerClientsFailed && new Set(items?.map((item) => item.clientName)).size > 1;

  return <section className="recent-changes" aria-labelledby="recent-changes-heading">
    <h2 className="recent-changes__heading" id="recent-changes-heading">{t('auth.start.recent.heading')}</h2>
    {failed ? <div className="recent-changes__error">
      <ErrorNotice code="GENERIC" message={t('auth.start.recent.error')} />
      <button className="button button--secondary" type="button" onClick={load}>{t('auth.start.recent.retry')}</button>
    </div> : <ul className="recent-changes__list">
      {items?.map((item, index) => <li className="recent-changes__item" key={`${item.kind}-${item.clientName}-${item.name}-${index}`}>
        <Link className="recent-changes__name" to={itemPath(item)}>{item.name}</Link>
        <span>{t(kindTranslationKeys[item.kind])}</span>
        {multipleClients && <span>{item.clientName}</span>}
      <time dateTime={item.updatedAt}>{t('auth.start.recent.time', { value: new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(item.updatedAt)) })}</time>
        <span>{t('auth.start.recent.updatedBy', { username: item.updatedBy })}</span>
      </li>)}
    </ul>}
  </section>;
}
