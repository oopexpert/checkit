import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/** Setzt den Dokumenttitel ueber einen i18n-Schluessel; folgt Sprachwechseln. */
export function useDocumentTitle(titleKey: 'status.documentTitle' | 'auth.login.documentTitle' | 'auth.start.documentTitle' | 'auth.account.documentTitle' | 'auth.password.documentTitle' | 'errors.NOT_FOUND_DOCUMENT_TITLE' | 'users.documentTitle' | 'users.createDocumentTitle' | 'users.detailDocumentTitle' | 'clients.documentTitle' | 'clients.createDocumentTitle' | 'clients.renameDocumentTitle'): void {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  useEffect(() => {
    document.title = t(titleKey);
  }, [t, titleKey, language]);
}
