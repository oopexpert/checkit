import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { selectableLanguages, storeLanguage, type SelectableLanguage } from '../../i18n/languageChoice';

/** Sprachwahl auf "Mein Konto": wirkt sofort, wird im Browser gespeichert, Ansage in der neuen Sprache. */
export function LanguageSection() {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const explanationId = useId();
  const [changedTo, setChangedTo] = useState<SelectableLanguage>();
  const nameOf = (code: SelectableLanguage) => i18n.getFixedT(code)('auth.account.language.name');

  const choose = (code: SelectableLanguage) => {
    void i18n.changeLanguage(code);
    storeLanguage(code);
    setChangedTo(code);
  };

  return <section className="account-language">
    <h2 id={headingId}>{t('auth.account.language.heading')}</h2>
    <p id={explanationId} className="form-hint">{t('auth.account.language.explanation')}</p>
    <p role="status" className="account-language__status">{changedTo ? t('auth.account.language.changed', { language: nameOf(changedTo) }) : ''}</p>
    <div role="radiogroup" aria-labelledby={headingId} aria-describedby={explanationId} className="language-choice">
      {selectableLanguages.map((code) => <label key={code}>
        <input type="radio" name="language" value={code} checked={i18n.resolvedLanguage === code} onChange={() => choose(code)} />
        <span lang={code}>{nameOf(code)}</span>
      </label>)}
    </div>
  </section>;
}
