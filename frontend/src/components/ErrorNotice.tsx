import { useTranslation } from 'react-i18next';

export function ErrorNotice({ code }: { code: string }) {
  const { t } = useTranslation();
  const key = code === 'CSRF_INVALID' ? 'errors.action.CSRF_INVALID' : 'errors.action.GENERIC';
  return <p className="form-error" role="alert">{t(key)}</p>;
}
