import { useTranslation } from 'react-i18next';

export function ErrorNotice({ code, id }: { code: string; id?: string }) {
  const { t } = useTranslation();
  const key = code === 'CSRF_INVALID' ? 'errors.action.CSRF_INVALID' : 'errors.action.GENERIC';
  return <p className="form-error" id={id} role="alert">{t(key)}</p>;
}
