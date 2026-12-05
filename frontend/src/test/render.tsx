import { render, type RenderResult } from '@testing-library/react';
import type { i18n as I18n } from 'i18next';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '../i18n';

export interface RenderOptions {
  i18n?: I18n;
}

/** Rendert mit einer frischen deutschen i18n-Instanz, sofern keine andere uebergeben wird. */
export function renderWithI18n(ui: ReactElement, options: RenderOptions = {}): RenderResult {
  const i18n = options.i18n ?? createI18n({}, { language: 'de' });
  return render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>);
}
