import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { RefObject } from 'react';
import type { AssignmentResult } from './useAssignmentData';
import { UserCombobox, type UserComboboxState } from '../../components/UserCombobox';
import { ErrorNotice } from '../../components/ErrorNotice';
import { mapApiFieldErrors } from '../../components/formMessages';
import { useSubmit } from '../../hooks/useSubmit';

export interface AssignmentPanelProps {
  assignLabelKey: string;
  assignPendingKey: string;
  singularCountKey: string;
  pluralCountKey: string;
  roleNameKey: string;
  usernames: readonly string[];
  candidates: readonly string[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onAssign: (username: string) => Promise<AssignmentResult>;
  inputRef?: RefObject<HTMLInputElement | null>;
}

export function AssignmentPanel({ assignLabelKey, assignPendingKey, singularCountKey, pluralCountKey, roleNameKey, usernames, candidates, loading, failed, onRetry, onAssign, inputRef: externalInputRef }: AssignmentPanelProps) {
  const { t } = useTranslation();
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const ownInputRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? ownInputRef;
  const submitRef = useRef<HTMLButtonElement>(null);
  const { pending, submit } = useSubmit(submitRef);
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [actionError, setActionError] = useState('');
  const [freshUsername, setFreshUsername] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const comboboxState: UserComboboxState = loading ? 'loading' : failed ? 'error' : 'ready';
  const sortedUsernames = useMemo(() => [...usernames].sort((left, right) => {
    if (left === freshUsername) return -1;
    if (right === freshUsername) return 1;
    return new Intl.Collator('de', { sensitivity: 'base' }).compare(left, right);
  }), [freshUsername, usernames]);
  const count = translate(usernames.length === 1 ? singularCountKey : pluralCountKey, { count: usernames.length });

  useEffect(() => {
    if (actionError && !pending) submitRef.current?.focus();
  }, [actionError, pending]);

  const submitAssignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setFreshUsername('');
    setFieldError('');
    setActionError('');
    if (!value) {
      setFieldError(t('assignment.errors.usernameRequired'));
      inputRef.current?.focus();
      return;
    }
    await submit(async () => {
      const result = await onAssign(value);
      if (result.kind === 'success') {
        setValue('');
        setResetKey((key) => key + 1);
        setFreshUsername(result.username);
        inputRef.current?.focus();
        return;
      }
      if (result.kind === 'field-error') {
        const mapped = mapApiFieldErrors(result.error, {
          username: {
            fallbackKey: 'errors.action.GENERIC',
            params: { username: value, role: translate(roleNameKey) },
            overrides: { USERNAME_REQUIRED: 'assignment.errors.usernameRequired' },
          },
        }, t);
        setFieldError(mapped.errors.username ?? translate('errors.action.GENERIC'));
        inputRef.current?.focus();
        return;
      }
      setActionError(result.code);
      submitRef.current?.focus();
    });
  };

  const updateValue = (next: string) => {
    setValue(next);
    setFieldError('');
    setActionError('');
    // Die Kennzeichnung bleibt bis zur naechsten Aktion sichtbar.
    setFreshUsername('');
  };

  return <section className="assignment-panel">
    <form className="user-form" onSubmit={submitAssignment} noValidate>
      <UserCombobox inputRef={inputRef} label={t('managers.user')} hint={t('assignment.selectionHint')} options={candidates} state={comboboxState} value={value}
        onChange={updateValue} retry={onRetry} error={fieldError} resetKey={resetKey} />
      {actionError && <ErrorNotice code={actionError} />}
      <div className="user-form__actions">
        <button ref={submitRef} className="button" type="submit" disabled={pending}>
          {pending ? translate(assignPendingKey) : translate(assignLabelKey)}
        </button>
      </div>
    </form>
    <p className="clients-count" aria-live="polite">{count}</p>
    {sortedUsernames.length === 0
      ? <div role="status"><p>{t('managers.empty')}</p><p className="form-hint">{t('managers.emptyHint')}</p></div>
      : <ul className="assignment-list">{sortedUsernames.map((username) => <li key={username}>
        <span>{username}</span>
        {freshUsername === username && <span className="users-new"> {t('assignment.newlyAssigned')}</span>}
      </li>)}</ul>}
    <span className="visually-hidden" role="status" aria-live="polite">{freshUsername ? t('assignment.newlyAssignedAnnouncement', { username: freshUsername }) : ''}</span>
  </section>;
}
