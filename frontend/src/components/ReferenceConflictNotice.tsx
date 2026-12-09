import type { ApiReference } from '../api/client';
import { useTranslation } from 'react-i18next';

interface ReferenceConflictNoticeProps {
  intro: string;
  references: ApiReference[];
  total: number;
  totals?: Record<string, number>;
  introsByKind?: Record<string, string>;
  hint: string;
}

export function ReferenceConflictNotice({ intro, references, total, totals, introsByKind, hint }: ReferenceConflictNoticeProps) {
  const { t } = useTranslation();
  if (introsByKind && references.length > 0) {
    const kinds = [...new Set(references.map(({ kind }) => kind))];
    return <div className="confirm-dialog__error reference-conflict" role="alert">
      {kinds.map((kind) => {
        const group = references.filter((reference) => reference.kind === kind);
        const kindTotal = totals?.[kind] ?? total;
        const remaining = Math.max(0, kindTotal - group.length);
        return <div key={kind}>
          <p>{introsByKind[kind] ?? intro}</p>
          {group.length > 0 && <ul>{group.map((reference, index) => <li key={`${reference.name}-${index}`} style={{ overflowWrap: 'anywhere' }}>{reference.name}</li>)}</ul>}
          {remaining > 0 && <p>{t('references.more', { count: remaining })}</p>}
        </div>;
      })}
      <p>{hint}</p>
    </div>;
  }
  const remaining = Math.max(0, total - references.length);
  return <div className="confirm-dialog__error reference-conflict" role="alert">
    <p>{intro}</p>
    {references.length > 0 && <ul>{references.map((reference, index) => <li key={`${reference.name}-${index}`} style={{ overflowWrap: 'anywhere' }}>{reference.name}</li>)}</ul>}
    {remaining > 0 && <p>{t('references.more', { count: remaining })}</p>}
    <p>{hint}</p>
  </div>;
}
