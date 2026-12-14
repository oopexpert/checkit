import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, CircleUser, LogOut } from 'lucide-react';
import { useSubmit } from '../hooks/useSubmit';

export interface AccountLinkProps {
  className: string;
  ariaCurrent?: 'page';
}

export interface AccountMenuProps {
  username: string;
  canOpenAccount: boolean;
  accountActive: boolean;
  defaultOpen?: boolean;
  onLogout(): void | Promise<void>;
  renderAccountLink: (props: AccountLinkProps) => ReactNode;
}

export function AccountMenu({ username, canOpenAccount, accountActive, defaultOpen = false, onLogout, renderAccountLink }: AccountMenuProps) {
  const { t } = useTranslation();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const logoutButtonRef = useRef<HTMLButtonElement>(null);
  const { pending, submit } = useSubmit(triggerRef);
  const [open, setOpen] = useState(defaultOpen);
  const restoreFocus = useRef(false);

  const close = (shouldRestoreFocus = false) => {
    restoreFocus.current = shouldRestoreFocus;
    setOpen(false);
  };

  useLayoutEffect(() => {
    if (open || !restoreFocus.current) return;
    restoreFocus.current = false;
    triggerRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || !open) return;
    event.preventDefault();
    close(true);
    triggerRef.current?.focus();
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) close(pending);
  };

  const handleLogout = () => {
    triggerRef.current?.focus();
    close(true);
    void submit(async () => { await onLogout(); });
  };

  return (
    <div
      className="app-account account-menu"
      ref={rootRef}
      onBlur={ // NOSONAR typescript:S6848 Fokusverlust schliesst nur den Disclosure-Bereich, keine eigene Interaktion
        handleBlur
      }
      onKeyDown={handleKeyDown}
    >
      <button
        ref={triggerRef}
        className="account-menu__trigger"
        type="button"
        aria-label={t('auth.start.signedInAs', { username })}
        aria-expanded={open}
        aria-controls={panelId}
        aria-current={accountActive ? 'page' : undefined}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
      >
        <CircleUser className="account-menu__icon" aria-hidden="true" focusable={false} />
        <strong className="account-menu__username">{username}</strong>
        <ChevronDown className={`account-menu__chevron${open ? ' is-open' : ''}`} aria-hidden="true" focusable={false} />
      </button>
      <div id={panelId} className="account-menu__panel" hidden={!open}>
        <p className="account-menu__identity">
          {t('auth.start.signedInAsLabel')} <strong>{username}</strong>
        </p>
        {canOpenAccount && (
          <div className="account-menu__link" onClick={ // NOSONAR typescript:S6848 Reicht nur Click-Bubbling des enthaltenen Links weiter und schliesst das Menue
            () => close()
          }>
            {renderAccountLink({ className: 'account-menu__link-control', ariaCurrent: accountActive ? 'page' : undefined })}
          </div>
        )}
        <button
          ref={logoutButtonRef}
          type="button"
          className="button button--secondary account-menu__logout"
          disabled={pending}
          onClick={handleLogout}
        >
          <LogOut className="account-menu__icon" aria-hidden="true" focusable={false} />
          {t('app.logout')}
        </button>
      </div>
    </div>
  );
}
