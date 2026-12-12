import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../i18n';
import { SaveToast } from './SaveToast';
import { useSaveToast } from './useSaveToast';
import { I18nextProvider } from 'react-i18next';

function ToastHarness() {
  const toast = useSaveToast();
  return <>
    <button type="button" onClick={toast.announceSaved}>Speichern</button>
    <SaveToast visible={toast.visible} announced={toast.announced} label="Gespeichert" />
  </>;
}

describe('useSaveToast', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('blendet Toast und Ansage nach 1,5 Sekunden aus', () => {
    vi.useFakeTimers();
    render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><ToastHarness /></I18nextProvider>);
    act(() => screen.getByRole('button', { name: 'Speichern' }).click());
    expect(document.querySelector('.check-capture__toast')).toBeInTheDocument();
    expect(document.querySelector('.visually-hidden[role="status"]')).toHaveTextContent('Gespeichert');
    act(() => vi.advanceTimersByTime(1499));
    expect(document.querySelector('.check-capture__toast')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(document.querySelector('.check-capture__toast')).not.toBeInTheDocument();
    expect(document.querySelector('.visually-hidden[role="status"]')).toBeEmptyDOMElement();
  });

  it('blendet den Toast auch bei reduzierter Bewegung nach 1,5 Sekunden aus', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><ToastHarness /></I18nextProvider>);
    act(() => screen.getByRole('button', { name: 'Speichern' }).click());
    act(() => vi.advanceTimersByTime(1500));
    expect(document.querySelector('.check-capture__toast')).not.toBeInTheDocument();
    expect(document.querySelector('.visually-hidden[role="status"]')).toBeEmptyDOMElement();
  });

  it('setzt die Ansage nach einem Speichern zurück und startet den Ausblendtimer erneut', () => {
    vi.useFakeTimers();
    render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><ToastHarness /></I18nextProvider>);
    const save = screen.getByRole('button', { name: 'Speichern' });

    act(() => save.click());
    act(() => vi.advanceTimersByTime(1500));
    const announcement = document.querySelector('.visually-hidden[role="status"]')!;
    expect(announcement).toBeEmptyDOMElement();

    act(() => save.click());
    expect(announcement).toHaveTextContent('Gespeichert');
    act(() => vi.advanceTimersByTime(1000));
    act(() => save.click());
    expect(announcement).toHaveTextContent('Gespeichert');
    act(() => vi.advanceTimersByTime(1499));
    expect(document.querySelector('.check-capture__toast')).toBeInTheDocument();
    expect(announcement).toHaveTextContent('Gespeichert');
    act(() => vi.advanceTimersByTime(1));
    expect(document.querySelector('.check-capture__toast')).not.toBeInTheDocument();
    expect(announcement).toBeEmptyDOMElement();
  });
});
