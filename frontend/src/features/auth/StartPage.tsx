import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthProvider';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { StartIllustration } from './StartIllustration';
import { RecentChanges } from './RecentChanges';

export function StartPage() {
  const { t } = useTranslation();
  const { state } = useAuth();
  useDocumentTitle('auth.start.documentTitle');
  if (state.status !== 'authenticated') return null;

  return (
    <section className="page page--start">
      <div className="start-hero">
        <StartIllustration />
        <div className="start-hero__copy">
          <PageHeading focusOnMount className="start-hero__heading">{t('auth.start.heading')}</PageHeading>
          <p className="start-hero__intro">{t('auth.start.intro')}</p>
        </div>
      </div>
      {state.user.permissions.myClients && <RecentChanges />}
    </section>
  );
}
