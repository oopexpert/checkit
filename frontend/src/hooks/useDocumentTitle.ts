import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/** Setzt den Dokumenttitel ueber einen i18n-Schluessel; folgt Sprachwechseln. */
export function useDocumentTitle(titleKey: 'status.documentTitle' | 'auth.login.documentTitle' | 'auth.start.documentTitle' | 'auth.account.documentTitle' | 'auth.password.documentTitle' | 'errors.NOT_FOUND_DOCUMENT_TITLE' | 'legal.imprint.documentTitle' | 'users.documentTitle' | 'users.createDocumentTitle' | 'users.detailDocumentTitle' | 'clients.documentTitle' | 'clients.createDocumentTitle' | 'clients.renameDocumentTitle' | 'managers.documentTitle' | 'associates.documentTitle' | 'myClients.documentTitle' | 'clientOverview.documentTitle' | 'checks.documentTitle' | 'checks.new.documentTitle' | 'checks.overview.documentTitle' | 'checks.summary.documentTitle' | 'checks.capture.documentTitle' | 'inspectors.documentTitle' | 'categories.documentTitle' | 'categories.createDocumentTitle' | 'categories.renameDocumentTitle' | 'categories.detailDocumentTitle' | 'profiles.documentTitle' | 'profiles.createDocumentTitle' | 'profiles.detail.documentTitle' | 'profiles.rename.documentTitle' | 'qualityElementTypes.rename.documentTitle' | 'checkElementTypes.documentTitle' | 'checkElementTypes.createDocumentTitle' | 'checkElementTypes.editDocumentTitle' | 'unitsUnderTest.documentTitle' | 'unitsUnderTest.createDocumentTitle' | 'unitsUnderTest.renameDocumentTitle' | 'unitsUnderTest.detailDocumentTitle', params?: Record<string, string | number>): void {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const paramsKey = JSON.stringify(params ?? {});
  useEffect(() => {
    const translatedTitle = t(titleKey);
    const stableParams = JSON.parse(paramsKey) as Record<string, string | number>;
    document.title = Object.entries(stableParams).reduce(
      (title, [name, value]) => title.replaceAll(`{{${name}}}`, String(value)),
      translatedTitle,
    );
  }, [t, titleKey, language, paramsKey]);
}
