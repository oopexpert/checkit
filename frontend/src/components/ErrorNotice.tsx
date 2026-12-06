import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { apiErrorMessage } from './formMessages';

export function ErrorNotice({ code, id, message }: { code: string; id?: string; message?: ReactNode }) {
  const { t } = useTranslation();
  return <p className="form-error" id={id} role="alert">{message ?? apiErrorMessage(code, t)}</p>;
}
