import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useOptionalAuth } from '../../auth/AuthProvider';
import { AppFrame } from '../../components/AppFrame';
import { PageHeading } from '../../components/PageHeading';

export function ForbiddenPage() {
  const { t } = useTranslation();
  const auth = useOptionalAuth();
  const content = <section className="page">
    <PageHeading focusOnMount>{t('errors.forbidden.heading')}</PageHeading>
    <p>{t('errors.forbidden.explanation')}</p>
    <Link to="/">{t('errors.goToStart')}</Link>
  </section>;
  return auth?.state.status === 'authenticated' ? <AppFrame>{content}</AppFrame> : <main>{content}</main>;
}
