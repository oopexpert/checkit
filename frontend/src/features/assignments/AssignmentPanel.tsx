import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { RefObject } from 'react';
import type { AssignmentResult } from './useAssignmentData';
import { UserCombobox, type UserComboboxState } from '../../components/UserCombobox';
import { ErrorNotice } from '../../components/ErrorNotice';
import { mapApiFieldErrors } from '../../components/formMessages';
import { useSubmit } from '../../hooks/useSubmit';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { compareText } from '../../i18n/textCompare';

export interface AssignmentPanelProps {
  assignLabelKey: string;
  assignPendingKey: string;
  singularCountKey: string;
  pluralCountKey: string;
  roleNameKey: string;
  userLabelKey?: string;
  emptyKey?: string;
  emptyHintKey?: string;
  countNounKey?: string;
  unavailableMessageKey?: string;
  rolesByUsername?: Readonly<Record<string, 'inspectors.role' | 'inspectors.managerRole' | 'inspectors.inspectorManagerRole'>>;
  managerRoleHintKey?: string;
  managerRevokeDescriptionKey?: string;
  associateEmptyHintKey?: string;
  allAssignedHintKey?: string;
  noCandidatesHintKey?: string;
  candidateEmptyState?: 'no-associates' | 'all-assigned';
  fieldErrorOverrides?: Record<string, string>;
  revokeDescriptionKey?: string;
  usernames: readonly string[];
  candidates: readonly string[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onAssign: (username: string) => Promise<AssignmentResult>;
  canRevoke?: boolean;
  onRevoke?: (username: string) => Promise<AssignmentResult>;
  clientName?: string;
  revokeRole?: 'manager' | 'inspector' | 'associate';
  inputRef?: RefObject<HTMLInputElement | null>;
}

type RevokeTranslationKey =
  | 'inspectors.revoke'
  | 'inspectors.revokeAccessible'
  | 'inspectors.revokePending'
  | 'inspectors.revokeConfirmTitle'
  | 'inspectors.revokeConfirmDescription'
  | 'managers.revoke'
  | 'managers.revokeAccessible'
  | 'managers.revokePending'
  | 'managers.revokeConfirmTitle'
  | 'managers.revokeConfirmDescription'
  | 'associates.revoke'
  | 'associates.revokeAccessible'
  | 'associates.revokePending'
  | 'associates.revokeConfirmTitle'
  | 'associates.revokeConfirmDescription';

interface RevokeTranslationKeys {
  label: RevokeTranslationKey;
  accessible: RevokeTranslationKey;
  pending: RevokeTranslationKey;
  title: RevokeTranslationKey;
  description: RevokeTranslationKey;
}

export function AssignmentPanel({ assignLabelKey, assignPendingKey, singularCountKey, pluralCountKey, roleNameKey, userLabelKey = 'managers.user', emptyKey = 'managers.empty', emptyHintKey = 'managers.emptyHint', countNounKey, unavailableMessageKey, rolesByUsername, managerRoleHintKey, managerRevokeDescriptionKey, associateEmptyHintKey, allAssignedHintKey, noCandidatesHintKey, candidateEmptyState, fieldErrorOverrides, revokeDescriptionKey, usernames, candidates, loading, failed, onRetry, onAssign, canRevoke = false, onRevoke, clientName = '', revokeRole = 'manager', inputRef: externalInputRef }: AssignmentPanelProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const ownInputRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? ownInputRef;
  const submitRef = useRef<HTMLButtonElement>(null);
  const { pending, submit } = useSubmit(inputRef);
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [actionError, setActionError] = useState('');
  const [freshUsername, setFreshUsername] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [revokeUsername, setRevokeUsername] = useState('');
  const [revokeError, setRevokeError] = useState('');
  const [revokeReturnToInput, setRevokeReturnToInput] = useState(false);
  const revokeTriggerRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const revokeSubmit = useSubmit(confirmRef);
  const comboboxState: UserComboboxState = loading ? 'loading' : failed ? 'error' : 'ready';
  const candidateEmptyHintKey = candidateEmptyState === 'no-associates'
    ? associateEmptyHintKey : candidateEmptyState === 'all-assigned' ? allAssignedHintKey : undefined;
  const sortedUsernames = useMemo(() => [...usernames].sort((left, right) => {
    if (left === freshUsername) return -1;
    if (right === freshUsername) return 1;
    return compareText(left, right, language, { sensitivity: 'base' });
  }), [freshUsername, language, usernames]);
  const count = translate(usernames.length === 1 ? singularCountKey : pluralCountKey, { count: usernames.length });
  const revokeKeys: RevokeTranslationKeys = revokeRole === 'associate' ? {
    label: 'associates.revoke', accessible: 'associates.revokeAccessible', pending: 'associates.revokePending',
    title: 'associates.revokeConfirmTitle', description: 'associates.revokeConfirmDescription',
  } : revokeRole === 'inspector' ? {
    label: 'inspectors.revoke', accessible: 'inspectors.revokeAccessible', pending: 'inspectors.revokePending',
    title: 'inspectors.revokeConfirmTitle', description: 'inspectors.revokeConfirmDescription',
  } : {
    label: 'managers.revoke', accessible: 'managers.revokeAccessible', pending: 'managers.revokePending',
    title: 'managers.revokeConfirmTitle', description: 'managers.revokeConfirmDescription',
  };

  useEffect(() => {
    if (actionError && !pending) submitRef.current?.focus();
  }, [actionError, pending]);

  useLayoutEffect(() => {
    if (fieldError && !pending) inputRef.current?.focus();
  }, [fieldError, inputRef, pending]);

  const submitAssignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setFreshUsername('');
    setFieldError('');
    setActionError('');
    if (!value) {
      inputRef.current?.focus();
      if (failed && unavailableMessageKey) return;
      setFieldError(t('assignment.errors.usernameRequired'));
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
            overrides: { USERNAME_REQUIRED: 'assignment.errors.usernameRequired', ...fieldErrorOverrides },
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

  const revoke = async () => {
    if (!revokeUsername || !onRevoke) return;
    await revokeSubmit.submit(async () => {
      setRevokeError('');
      const result = await onRevoke(revokeUsername);
      if (result.kind === 'success') {
        setRevokeReturnToInput(true);
        setRevokeUsername('');
        setRevokeError('');
        setFreshUsername('');
        setValue('');
        setResetKey((key) => key + 1);
        inputRef.current?.focus();
        return;
      }
      if (result.kind === 'action-error') {
        if (result.code === 'ASSIGNMENT_NOT_FOUND' || result.code === 'ASSOCIATE_NOT_FOUND') setRevokeReturnToInput(true);
        setRevokeError(result.code);
        confirmRef.current?.focus();
      }
    });
  };

  return <section className="assignment-panel">
    {!loading && !failed && candidates.length === 0 && candidateEmptyHintKey &&
      <p className="form-hint">{translate(candidateEmptyHintKey)}</p>}
    <form className="user-form" onSubmit={submitAssignment} noValidate>
      <UserCombobox inputRef={inputRef} label={translate(userLabelKey)} hint={t('assignment.selectionHint')} options={candidates} state={comboboxState} value={value}
        emptyText={!loading && !failed && candidates.length === 0 && candidateEmptyHintKey ? null
          : noCandidatesHintKey ? translate(noCandidatesHintKey) : undefined}
        unavailableMessage={unavailableMessageKey ? translate(unavailableMessageKey) : undefined}
        onChange={updateValue} retry={onRetry} error={fieldError} resetKey={resetKey} />
      {actionError && <ErrorNotice code={actionError} />}
      <div className="user-form__actions">
        <button ref={submitRef} className="button" type="submit" disabled={pending}>
          {pending ? translate(assignPendingKey) : translate(assignLabelKey)}
        </button>
      </div>
    </form>
    <p className="clients-count" aria-live="polite">{count}{countNounKey ? ` ${translate(countNounKey)}` : ''}</p>
    {sortedUsernames.length === 0
      ? <div role="status"><p>{translate(emptyKey)}</p><p className="form-hint">{translate(emptyHintKey)}</p></div>
      : <ul className="assignment-list entity-list">{sortedUsernames.map((username) => <li className="assignment-list__row" key={username}>
        <div className="assignment-list__content entity-row__main">
          <div className="assignment-list__identity">
            <span className="entity-row__name">{username}</span>
            {freshUsername === username && <span className="users-new">{t('assignment.newlyAssigned')}</span>}
          </div>
          {rolesByUsername?.[username] && <div className="assignment-list__details">
            <span className="assignment-list__role">{translate(rolesByUsername[username])}</span>
            {rolesByUsername?.[username] === 'inspectors.managerRole' && managerRoleHintKey && <span className="form-hint">{translate(managerRoleHintKey)}</span>}
          </div>}
        </div>
        {canRevoke && (!rolesByUsername || rolesByUsername[username] !== 'inspectors.managerRole') && <button className="button button--danger" type="button"
          aria-label={translate(revokeKeys.accessible, { username })} onClick={(event) => {
            revokeTriggerRef.current = event.currentTarget;
            setRevokeReturnToInput(false);
            setRevokeError(''); setRevokeUsername(username);
          }}>{t(revokeKeys.label)}</button>}
      </li>)}</ul>}
    <span className="visually-hidden" role="status" aria-live="polite">{freshUsername ? t('assignment.newlyAssignedAnnouncement', { username: freshUsername }) : ''}</span>
      <ConfirmDialog open={Boolean(revokeUsername)} title={translate(revokeKeys.title, { username: revokeUsername })}
       description={translate(revokeDescriptionKey ?? (rolesByUsername?.[revokeUsername] === 'inspectors.inspectorManagerRole' && managerRevokeDescriptionKey
           ? managerRevokeDescriptionKey : revokeKeys.description), { username: revokeUsername, client: clientName })}
       cancelDisabled={revokeSubmit.pending}
       cancelLabel={t(revokeRole === 'associate'
         ? revokeError === 'ASSOCIATE_NOT_FOUND' ? 'managers.close' : 'managers.cancel'
         : revokeError === 'ASSIGNMENT_NOT_FOUND' ? 'managers.close' : 'managers.cancel')}
        confirmLabel={t(revokeKeys.label)} confirmAvailable={revokeError !== 'ASSIGNMENT_NOT_FOUND' && revokeError !== 'ASSOCIATE_NOT_FOUND'} pending={revokeSubmit.pending}
       pendingLabel={t(revokeKeys.pending)} onCancel={() => { setRevokeUsername(''); setRevokeError(''); }}
       onConfirm={() => void revoke()} returnFocusRef={revokeReturnToInput || revokeError === 'ASSIGNMENT_NOT_FOUND' || revokeError === 'ASSOCIATE_NOT_FOUND' ? inputRef : revokeTriggerRef} confirmButtonRef={confirmRef}
       error={revokeError && <div role="alert" className="confirm-dialog__error">
          {revokeError === 'ASSIGNMENT_NOT_FOUND' ? t('assignment.errors.notFound')
            : revokeError === 'ASSOCIATE_NOT_FOUND' ? translate('associates.revokeNotFound', { username: revokeUsername })
            : revokeError === 'INSPECTOR_VIA_MANAGER' ? translate('inspectors.errors.inspectorViaManager', { username: revokeUsername })
              : revokeError === 'ASSOCIATE_VIA_MANAGER' ? translate('associates.errors.associateViaManager', { username: revokeUsername })
                : revokeError === 'RIGHTS_SETUP_UNAVAILABLE' || revokeError === 'USER_SELECTION_UNAVAILABLE' ? t('errors.action.GENERIC')
                  : t('assignment.errors.revokeIncomplete')}
      </div>} />
  </section>;
}
