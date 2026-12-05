import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { fetchUsers, type UserSummary } from '../../api/users';
import { AppFrame } from '../../components/AppFrame';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export function UsersPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const [users, setUsers] = useState<UserSummary[]>();
  const [failed, setFailed] = useState(false);
  const newUsername = typeof location.state === 'object' && location.state !== null && 'newlyCreated' in location.state
    ? String(location.state.newlyCreated) : undefined;
  const newUserRef = useRef<HTMLTableRowElement>(null);
  useDocumentTitle('users.documentTitle');

  const load = () => {
    setFailed(false);
    setUsers(undefined);
    void fetchUsers().then((result) => {
      setUsers(result.users);
    }).catch(() => setFailed(true));
  };

  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (users && newUsername) newUserRef.current?.focus();
  }, [users, newUsername]);

  return <AppFrame><section className="page">
    <PageHeading>{t('users.heading')}</PageHeading>
    <div className="users-actions"><Link className="button users-create-link" to="/users/new">{t('users.create')}</Link></div>
    <section className="users-results">
      {users === undefined && !failed && <p className="status-loading" role="status" aria-live="polite">{t('users.loading')}</p>}
      {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={load}>{t('users.retry')}</button></div>}
      {users && users.length === 0 && <p>{t('users.empty')}</p>}
      {users && users.length > 0 && <>
        <p className="users-count" aria-live="polite">{users.length === 1 ? t('users.count_one', { count: users.length }) : t('users.count_other', { count: users.length })}</p>
        <div className="users-table-scroll" role="region" aria-label={t('users.tableRegion')} tabIndex={0}>
          <table className="users-table">
            <thead><tr><th scope="col">{t('users.username')}</th></tr></thead>
            <tbody>{users.map((user) => <tr key={user.username} ref={user.username === newUsername ? newUserRef : undefined} tabIndex={user.username === newUsername ? -1 : undefined}>
              <td className="users-name" aria-label={`${user.username}${user.self ? ` ${t('users.self')}` : ''}${user.username === newUsername ? ` ${t('users.newlyCreated')}` : ''}`}>{user.username}{user.self && <span className="users-self"> {t('users.self')}</span>}{user.username === newUsername && <span className="users-new"> {t('users.newlyCreated')}</span>}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
    </section>
  </section></AppFrame>;
}
