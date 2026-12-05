import { useTranslation } from 'react-i18next';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export function PublicNotFoundPage() {
  const { t } = useTranslation();
  useDocumentTitle('errors.NOT_FOUND_DOCUMENT_TITLE');
  return <main className="page"><PageHeading>{t('errors.NOT_FOUND')}</PageHeading></main>;
}
