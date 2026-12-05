import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthProvider';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { AppFrame } from '../../components/AppFrame';

export function StartPage() {
  const { t } = useTranslation();
  const { state } = useAuth();
  useDocumentTitle('auth.start.documentTitle');
  if (state.status !== 'authenticated') return null;

  return (
    <AppFrame><section className="page">
      <PageHeading focusOnMount>{t('auth.start.heading')}</PageHeading>
    </section></AppFrame>
  );
}
