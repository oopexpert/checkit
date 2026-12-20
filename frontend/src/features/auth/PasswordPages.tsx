import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { AppFrame } from '../../components/AppFrame';
import { HistoryBackLink } from '../../components/HistoryBackLink';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ChangePasswordForm } from './ChangePasswordForm';
import { LanguageSection } from './LanguageSection';

export function PasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { refresh } = useAuth();
  useDocumentTitle('auth.password.documentTitle');
  const changed = async () => {
    await refresh();
    void navigate('/', { replace: true });
  };

  return <AppFrame><section className="page">
    <PageHeading focusOnMount>{t('auth.password.heading')}</PageHeading>
    <p className="form-hint password-explanation">{t('auth.password.requiredExplanation')}</p>
    <ChangePasswordForm onSuccess={changed} />
  </section></AppFrame>;
}

export function AccountPage() {
  const { t } = useTranslation();
  const { state } = useAuth();
  useDocumentTitle('auth.account.documentTitle');
  if (state.status !== 'authenticated') return null;

  return <section className="page">
    <HistoryBackLink backKey="auth.account.back" toStartKey="auth.account.toStart" />
    <PageHeading focusOnMount>{t('auth.account.heading')}</PageHeading>
    <p className="account-username"><strong>{t('auth.account.usernameLabel')}</strong> {state.user.username}</p>
    <LanguageSection />
    <section className="account-password">
      <h2>{t('auth.password.groupHeading')}</h2>
      <ChangePasswordForm onSuccess={() => undefined} showSuccess />
    </section>
  </section>;
}
