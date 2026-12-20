import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { toLowerCaseFor } from '../i18n/textCompare';

export interface FilterSelectOption {
  value: string;
  label: string;
  /** Dekoratives Symbol vor dem Text (der Text bleibt die zugaengliche Bezeichnung). */
  icon?: ReactNode;
}

/**
 * Auswahlfeld fuer wenige, feste Optionen mit optionalem Symbol je Eintrag (ein natives `select` kann keine Symbole zeigen).
 * Nach dem ARIA-Muster "Select-Only Combobox": Fokus bleibt immer auf dem Knopf, die Liste wird per `aria-activedescendant` gesteuert.
 * Tastatur: Pfeile, Pos1/Ende, Eingabe/Leertaste waehlen, Escape schliesst, Anfangsbuchstabe springt.
 */
export function FilterSelect({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: readonly FilterSelectOption[];
  onChange: (value: string) => void;
}) {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const id = useId();
  const labelId = `${id}-label`;
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-option-${index}`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const selected = options[selectedIndex];

  const openList = () => { setActiveIndex(selectedIndex); setOpen(true); };
  const choose = (index: number) => {
    const option = options[index];
    setOpen(false);
    if (option && option.value !== value) onChange(option.value);
  };
  const move = (index: number) => setActiveIndex(Math.min(Math.max(index, 0), options.length - 1));

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const { key } = event;
    if (key === 'Tab') { setOpen(false); return; }
    if (key === 'Escape') { if (open) { event.preventDefault(); setOpen(false); } return; }
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      if (open) choose(activeIndex); else openList();
      return;
    }
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { openList(); return; }
      move(activeIndex + (key === 'ArrowDown' ? 1 : -1));
      return;
    }
    if (key === 'Home' || key === 'End') {
      event.preventDefault();
      if (!open) openList();
      move(key === 'Home' ? 0 : options.length - 1);
      return;
    }
    if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const letter = toLowerCaseFor(key, language);
      const ordered = [...options.keys()].map((_, offset) => (activeIndex + 1 + offset) % options.length);
      const match = ordered.find((index) => toLowerCaseFor(options[index]!.label, language).startsWith(letter));
      if (match !== undefined) { if (!open) setOpen(true); setActiveIndex(match); }
    }
  };

  return <div className="filter-select">
    <span className="filter-select__label" id={labelId}>{label}</span>
    <button ref={buttonRef} type="button" className="filter-select__button" role="combobox" aria-haspopup="listbox" aria-expanded={open}
      aria-controls={listId} aria-labelledby={labelId} aria-activedescendant={open ? optionId(activeIndex) : undefined}
      onClick={() => { if (open) setOpen(false); else openList(); }}
      onKeyDown={handleKeyDown}
      onKeyUp={(event) => { if (event.key === ' ') event.preventDefault(); }}
      onBlur={() => setOpen(false)}>
      <span className="filter-select__value">{selected?.icon}<span>{selected?.label}</span></span>
      <ChevronDown className="filter-select__chevron" aria-hidden="true" focusable={false} />
    </button>
    <ul className="filter-select__list" id={listId} role="listbox" aria-labelledby={labelId} hidden={!open}>
      {options.map((option, index) => <li key={option.value} id={optionId(index)} role="option" aria-selected={index === selectedIndex}
        className={index === activeIndex ? 'filter-select__option is-active' : 'filter-select__option'}
        onMouseDown={(event) => event.preventDefault()}
        onMouseMove={() => setActiveIndex(index)}
        onClick={() => { choose(index); buttonRef.current?.focus(); }}>
        {option.icon}<span>{option.label}</span>
      </li>)}
    </ul>
  </div>;
}
