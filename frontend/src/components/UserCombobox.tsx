import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type RefObject, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toLowerCaseFor } from '../i18n/textCompare';

export type UserComboboxState = 'loading' | 'ready' | 'error';

export interface UserComboboxProps {
  label: string;
  hint?: string;
  error?: string;
  unavailableMessage?: string;
  emptyText?: string | null;
  options: readonly string[];
  state: UserComboboxState;
  value: string;
  onChange: (value: string) => void;
  retry: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  resetKey?: number;
}

export interface FilterComboboxProps extends UserComboboxProps {
  loadingText?: string;
  emptyText?: string | null;
  listLabel?: string;
  retryLabel?: string;
  disabled?: boolean;
  emptyContent?: ReactNode;
}

export function UserCombobox(props: UserComboboxProps) { return <FilterCombobox {...props} />; }

export function FilterCombobox({ label, hint, error, unavailableMessage, options, state, value, onChange, retry, inputRef: externalInputRef, resetKey = 0,
  loadingText, emptyText, listLabel, retryLabel, disabled = false, emptyContent }: FilterComboboxProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const accessibleLabel = label || t('managers.user');
  const id = useId();
  const inputId = `${id}-input`;
  const listId = `${id}-listbox`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const unavailableId = `${id}-unavailable`;
  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? internalInputRef;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const filteredOptions = useMemo(() => {
    const filter = toLowerCaseFor(query.trim(), language);
    return options.filter((option) => toLowerCaseFor(option, language).includes(filter));
  }, [language, options, query]);

  useEffect(() => {
    setQuery('');
    setActiveIndex(-1);
    setOpen(document.activeElement === inputRef.current);
  }, [resetKey]);

  const choose = (option: string) => {
    onChange(option);
    setQuery(option);
    setActiveIndex(-1);
    setOpen(false);
    inputRef.current?.focus();
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
    setActiveIndex(-1);
    setOpen(true);
    if (value) onChange('');
  };

  const handleFocus = () => {
    setQuery(value);
    setOpen(true);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      if (filteredOptions.length) {
        setActiveIndex((index) => event.key === 'ArrowDown'
          ? (index + 1) % filteredOptions.length
          : (index <= 0 ? filteredOptions.length - 1 : index - 1));
      }
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      if (open && filteredOptions.length) {
        event.preventDefault();
        setActiveIndex(event.key === 'Home' ? 0 : filteredOptions.length - 1);
      }
      return;
    }
    if (event.key === 'Enter' && open && activeIndex >= 0 && filteredOptions[activeIndex]) {
      event.preventDefault();
      choose(filteredOptions[activeIndex]);
    }
  };

  const displayedValue = open ? query : value;
  const activeOptionId = activeIndex >= 0 && open ? `${id}-option-${activeIndex}` : undefined;
  const noMatchesText = query.trim()
    ? emptyText ?? t('assignment.noMatchingUsers')
    : emptyText;

  return <div className="form-field user-combobox">
    <label htmlFor={inputId}>{accessibleLabel}</label>
    {hint && <p className="form-hint" id={hintId}>{hint}</p>}
    <input
      ref={inputRef}
      id={inputId}
      role="combobox"
      aria-autocomplete="list"
      aria-expanded={open}
      aria-controls={listId}
      aria-activedescendant={activeOptionId}
      aria-invalid={Boolean(error) || state === 'error'}
      aria-describedby={[hint && hintId, error && errorId, state === 'error' && unavailableMessage && unavailableId].filter(Boolean).join(' ') || undefined}
      value={displayedValue}
      onChange={handleChange}
      onFocus={handleFocus}
      onKeyDown={handleKeyDown}
      onBlur={() => { setOpen(false); setActiveIndex(-1); }}
      autoComplete="off"
      disabled={disabled}
    />
    {error && <p className="field-error" id={errorId}>{error}</p>}
    <div className="user-combobox__popup" hidden={!open}>
      {state === 'loading' && <p role="status">{loadingText ?? t('assignment.loading')}</p>}
      <ul className="user-combobox__options" id={listId} role="listbox" aria-label={listLabel ?? t('assignment.listLabel')}>
        {state === 'ready' && filteredOptions.map((option, index) => <li
          key={option}
          id={`${id}-option-${index}`}
          role="option"
          aria-selected={value === option}
          className={index === activeIndex ? 'user-combobox__option is-active' : 'user-combobox__option'}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => choose(option)}
        >{option}</li>)}
      </ul>
      {state === 'ready' && filteredOptions.length === 0 && noMatchesText !== null &&
        <p role="status">{noMatchesText ?? t('assignment.noMatchingUsers')}</p>}
    </div>
    {emptyContent}
    {state === 'error' && <>
      <p id={unavailableId} role="alert">{unavailableMessage ?? t('errors.action.GENERIC')}</p>
      <button className="button button--secondary" type="button" onClick={retry}>
        {retryLabel ?? t('assignment.retry')}
      </button>
    </>}
  </div>;
}
