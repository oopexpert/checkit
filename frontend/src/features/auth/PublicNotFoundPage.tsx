import { useTranslation } from 'react-i18next';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { Link } from 'react-router';
import { useOptionalAuth } from '../../auth/AuthProvider';
import { AppFrame } from '../../components/AppFrame';

export function PublicNotFoundPage() {
  const { t } = useTranslation();
  const auth = useOptionalAuth();
  useDocumentTitle('errors.NOT_FOUND_DOCUMENT_TITLE');
  const content = <section className="page"><PageHeading focusOnMount>{t('errors.NOT_FOUND')}</PageHeading>
    <Link to="/">{t('errors.goToStart')}</Link></section>;
  return auth?.state.status === 'authenticated' ? <AppFrame>{content}</AppFrame> : <main>{content}</main>;
}
