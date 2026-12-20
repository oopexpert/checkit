import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import { AuthProvider } from '../../auth/AuthProvider';
import { AppFrame } from '../../components/AppFrame';
import { createI18n } from '../../i18n';
import { languageStorageKey } from '../../i18n/languageChoice';
import { formatDate } from '../../lib/formatDate';
import { runAxe } from '../../test/axe';
import { PasswordPage, AccountPage } from './PasswordPages';

const session = (required: boolean) => new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf',
  user: { username: 'admin', passwordChangeRequired: required, permissions: { manageUsers: false, manageClients: false, myClients: false } } }), { status: 200 });
const policies = () => new Response(JSON.stringify({ password: { minLength: 8, maxLength: 128 } }), { status: 200 });

/** Rendert die Kontoseite im Rahmen der Anwendung mit der Standard-Spracherkennung (`createI18n()` ohne feste Sprache). */
function renderAccount(options: { passwordChangeRequired?: boolean; path?: string } = {}) {
  let calls = 0;
  const fetchMock = vi.fn(() => Promise.resolve(++calls === 1 ? session(options.passwordChangeRequired ?? false) : policies()));
  vi.stubGlobal('fetch', fetchMock);
  const i18n = createI18n();
  const router = createMemoryRouter([
    { path: '/account', element: <AppFrame><AccountPage /></AppFrame> },
    { path: '/password', element: <AppFrame><PasswordPage /></AppFrame> },
  ], { initialEntries: [options.path ?? '/account'] });
  const result = render(<I18nextProvider i18n={i18n}><AuthProvider><RouterProvider router={router} /></AuthProvider></I18nextProvider>);
  return { ...result, fetchMock, i18n };
}

function languageSection(): HTMLElement {
  const section = screen.getByRole('radiogroup').closest('section');
  if (!section) throw new Error('Abschnitt Sprache fehlt');
  return section;
}

function throwingStorage(method: 'getItem' | 'setItem') {
  return vi.spyOn(Storage.prototype, method).mockImplementation(() => {
    throw new DOMException('Speicher verweigert', 'SecurityError');
  });
}

describe('Mein Konto: Sprache waehlen', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetApiClientForTests();
  });

  it('AC1: zeigt zwischen Anmeldename und Passwort einen Abschnitt mit Radiogruppe, aktive Sprache gewaehlt, ohne axe-Verstoss', async () => {
    const { container } = renderAccount();
    const group = await screen.findByRole('radiogroup', { name: 'Sprache' });
    const section = languageSection();
    expect(within(section).getByRole('heading', { level: 2, name: 'Sprache' })).toBeInTheDocument();
    expect(group).toHaveAccessibleDescription('Wählen Sie die Sprache der Oberfläche. Die Auswahl gilt nur für diesen Browser.');
    expect(within(group).getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual(['Deutsch', 'English']);
    expect(screen.getByRole('radio', { name: 'Deutsch' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'English' })).not.toBeChecked();
    const username = screen.getByText('Anmeldename:').parentElement as HTMLElement;
    const password = screen.getByRole('heading', { level: 2, name: 'Passwort ändern' });
    expect(username.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(section.compareDocumentPosition(password) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('button', { name: /speichern|save/iu })).not.toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('AC1: bei englischer Browsersprache ist English vorgewaehlt', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US', 'en']);
    renderAccount();
    expect(await screen.findByRole('radio', { name: 'English' })).toBeChecked();
    expect(screen.getByRole('radiogroup', { name: 'Language' })).toBeInTheDocument();
  });

  it('AC2: Mausklick auf English wechselt ohne Neuladen Ueberschrift, Menue, Dokumenttitel und lang; Fokus bleibt auf dem Radioknopf', async () => {
    const user = userEvent.setup();
    const { fetchMock, container } = renderAccount();
    await screen.findByRole('heading', { level: 1, name: 'Mein Konto' });
    expect(document.title).toBe('Mein Konto – CheckIt');
    expect(document.documentElement.lang).toBe('de');
    expect(screen.getByRole('link', { name: 'Zum Hauptinhalt springen' })).toBeInTheDocument();
    const callsBefore = fetchMock.mock.calls.length;

    await user.click(screen.getByRole('radio', { name: 'English' }));

    expect(screen.getByRole('heading', { level: 1, name: 'My account' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Language' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Change password' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeInTheDocument();
    expect(screen.queryByText('Mein Konto')).not.toBeInTheDocument();
    expect(document.title).toBe('My account – CheckIt');
    expect(document.documentElement.lang).toBe('en');
    const english = screen.getByRole('radio', { name: 'English' });
    expect(english).toBeChecked();
    expect(english).toHaveFocus();
    expect(screen.getByRole('radio', { name: 'Deutsch' })).not.toBeChecked();
    expect(fetchMock.mock.calls.length).toBe(callsBefore);
    expect(screen.queryByRole('button', { name: /speichern|save/iu })).not.toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);

    await user.click(screen.getByRole('radio', { name: 'Deutsch' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Mein Konto' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('de');
    expect(screen.getByRole('radio', { name: 'Deutsch' })).toHaveFocus();
  });

  it('AC2/AC7: Die Gruppe ist eine Tabstopp-Stelle; Pfeiltasten wechseln Auswahl und Sprache, der Fokus bleibt auf dem Radioknopf', async () => {
    const user = userEvent.setup();
    renderAccount();
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Mein Konto' })).toHaveFocus());

    await user.tab();
    expect(screen.getByRole('radio', { name: 'Deutsch' })).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText('Aktuelles Passwort')).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('radio', { name: 'Deutsch' })).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('heading', { level: 1, name: 'My account' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toBe('My account – CheckIt');
    expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'English' })).toHaveFocus();

    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('heading', { level: 1, name: 'Mein Konto' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Deutsch' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Deutsch' })).toHaveFocus();
  });

  it('AC3: ein dauerhafter Statusbereich ist anfangs leer und nennt den Wechsel in der neuen Sprache; er bleibt stehen', async () => {
    const user = userEvent.setup();
    renderAccount();
    await screen.findByRole('radiogroup');
    const status = within(languageSection()).getByRole('status');
    expect(status).toBeEmptyDOMElement();

    await user.click(screen.getByRole('radio', { name: 'English' }));
    expect(within(languageSection()).getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('Language changed to English');
    await user.tab();
    expect(status).toHaveTextContent('Language changed to English');
    expect(status.isConnected).toBe(true);

    await user.click(screen.getByRole('radio', { name: 'Deutsch' }));
    expect(within(languageSection()).getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('Sprache gewechselt zu Deutsch');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('AC7: die Sprachnamen stehen in ihrer eigenen Sprache und wechseln nicht mit der aktiven Sprache', async () => {
    const user = userEvent.setup();
    renderAccount();
    await screen.findByRole('radiogroup');
    await user.click(screen.getByRole('radio', { name: 'English' }));
    expect(screen.getByRole('radiogroup', { name: 'Language' })).toBeInTheDocument();
    expect(within(screen.getByRole('radiogroup')).getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual(['Deutsch', 'English']);
    expect(screen.queryByRole('radio', { name: 'German' })).not.toBeInTheDocument();
  });

  it('AC4: die Wahl wird im Browser gespeichert; eine neue Instanz startet in dieser Sprache, auch ohne Anmeldung', async () => {
    const user = userEvent.setup();
    expect(localStorage.getItem(languageStorageKey)).toBeNull();
    renderAccount();
    await screen.findByRole('radiogroup');
    expect(localStorage.getItem(languageStorageKey)).toBeNull();

    await user.click(screen.getByRole('radio', { name: 'English' }));
    expect(localStorage.getItem(languageStorageKey)).toBe('en');
    expect(createI18n().resolvedLanguage).toBe('en');
    expect(document.documentElement.lang).toBe('en');

    await user.click(screen.getByRole('radio', { name: 'Deutsch' }));
    expect(localStorage.getItem(languageStorageKey)).toBe('de');
    expect(createI18n().resolvedLanguage).toBe('de');
  });

  it('AC6: verweigert der Speicher Lesen und Schreiben, wechselt die Sprache trotzdem ohne Fehlermeldung', async () => {
    const user = userEvent.setup();
    throwingStorage('getItem');
    throwingStorage('setItem');
    renderAccount();
    await screen.findByRole('radiogroup');
    expect(screen.getByRole('radio', { name: 'Deutsch' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: 'English' }));

    expect(screen.getByRole('heading', { level: 1, name: 'My account' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'English' })).toHaveFocus();
    expect(within(languageSection()).getByRole('status')).toHaveTextContent('Language changed to English');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('AC6: verweigert nur der Schreibzugriff, wechselt die Sprache ohne Fehlermeldung', async () => {
    const user = userEvent.setup();
    const setItem = throwingStorage('setItem');
    renderAccount();
    await screen.findByRole('radiogroup');
    await user.click(screen.getByRole('radio', { name: 'English' }));
    expect(setItem).toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1, name: 'My account' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('AC8: nach dem Wechsel folgen Datum und Plural der aktiven Sprache', async () => {
    const user = userEvent.setup();
    const { i18n } = renderAccount();
    await screen.findByRole('radiogroup');
    expect(formatDate('2026-12-20T12:00:00Z', i18n.resolvedLanguage)).toBe('20.12.2026');
    expect(i18n.t('users.count', { count: 2 })).toBe('2 Benutzer');

    await user.click(screen.getByRole('radio', { name: 'English' }));

    expect(i18n.resolvedLanguage).toBe('en');
    expect(formatDate('2026-12-20T12:00:00Z', i18n.resolvedLanguage)).toBe('12/20/2026');
    expect(i18n.t('users.count', { count: 1 })).toBe('1 user');
    expect(i18n.t('users.count', { count: 2 })).toBe('2 users');
  });

  it('der Abschnitt steht nur auf Mein Konto, nicht beim erzwungenen Passwortwechsel', async () => {
    renderAccount({ passwordChangeRequired: true, path: '/password' });
    await screen.findByRole('heading', { level: 1, name: 'Neues Passwort festlegen' });
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sprache' })).not.toBeInTheDocument();
  });
});
