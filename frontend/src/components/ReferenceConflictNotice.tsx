import type { ApiReference } from '../api/client';
import { useTranslation } from 'react-i18next';

interface ReferenceConflictNoticeProps {
  intro: string;
  references: ApiReference[];
  total: number;
  hint: string;
}

export function ReferenceConflictNotice({ intro, references, total, hint }: ReferenceConflictNoticeProps) {
  const { t } = useTranslation();
  const remaining = Math.max(0, total - references.length);
  return <div className="confirm-dialog__error reference-conflict" role="alert">
    <p>{intro}</p>
    {references.length > 0 && <ul>{references.map((reference, index) => <li key={`${reference.name}-${index}`} style={{ overflowWrap: 'anywhere' }}>{reference.name}</li>)}</ul>}
    {remaining > 0 && <p>{t('references.more', { count: remaining })}</p>}
    <p>{hint}</p>
  </div>;
}
