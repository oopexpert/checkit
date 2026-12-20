import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { createI18n } from '../i18n';
import { HistoryBackLink } from './HistoryBackLink';
import { PageHeading } from './PageHeading';

function renderPage(initialEntries: string[], language: 'de' | 'en' = 'de') {
  const router = createMemoryRouter([
    { path: '/', element: <h1>Startseite</h1> },
    { path: '/prev', element: <h1>Vorige Seite</h1> },
    { path: '/page', element: <section><HistoryBackLink backKey="auth.account.back" toStartKey="auth.account.toStart" /><PageHeading>Diese Seite</PageHeading></section> },
  ], { initialEntries, initialIndex: initialEntries.length - 1 });
  const result = render(<I18nextProvider i18n={createI18n({}, { language })}><RouterProvider router={router} /></I18nextProvider>);
  return { router, ...result };
}

/** Meldet, ob die Anwendung die Standardaktion des Klicks verhindert hat, und bricht sie danach selbst ab (jsdom kann nicht navigieren). */
function observeDefaultPrevented() {
  const seen: boolean[] = [];
  const listener = (event: Event) => { seen.push(event.defaultPrevented); event.preventDefault(); };
  document.addEventListener('click', listener);
  return { seen, stop: () => document.removeEventListener('click', listener) };
}

describe('HistoryBackLink', () => {
  it('zeigt mit vorigem Eintrag "Zurück", fuehrt auf genau diesen Eintrag und nicht auf die Startseite', async () => {
    const { router } = renderPage(['/prev', '/page']);
    const link = screen.getByRole('link', { name: 'Zurück' });
    expect(screen.queryByRole('link', { name: 'Zur Startseite' })).toBeNull();
    expect(link).toHaveAttribute('href', '/');
    expect(link.compareDocumentPosition(screen.getByRole('heading', { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await userEvent.click(link);

    expect(await screen.findByRole('heading', { name: 'Vorige Seite' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/prev');
  });

  it('bietet beim Direktaufruf "Zur Startseite" an und fuehrt zu /', async () => {
    const { router } = renderPage(['/page']);
    expect(screen.queryByRole('link', { name: 'Zurück' })).toBeNull();

    await userEvent.click(screen.getByRole('link', { name: 'Zur Startseite' }));

    expect(await screen.findByRole('heading', { name: 'Startseite' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('folgt der Sprache der Oberflaeche', () => {
    renderPage(['/prev', '/page'], 'en');
    expect(screen.getByRole('link', { name: 'Back' })).toBeInTheDocument();
  });

  it('faengt einen einfachen Klick ab, damit die Navigation nicht doppelt laeuft', () => {
    renderPage(['/prev', '/page']);
    const observer = observeDefaultPrevented();
    fireEvent.click(screen.getByRole('link', { name: 'Zurück' }));
    observer.stop();
    expect(observer.seen).toEqual([true]);
  });

  it.each([
    ['Strg', { ctrlKey: true }],
    ['Umschalt', { shiftKey: true }],
    ['Alt', { altKey: true }],
    ['Meta', { metaKey: true }],
    ['Mittelklick', { button: 1 }],
  ])('faengt %s-Klick nicht ab: kein preventDefault, der Ort bleibt', async (_name, init) => {
    const { router } = renderPage(['/prev', '/page']);
    const observer = observeDefaultPrevented();
    fireEvent.click(screen.getByRole('link', { name: 'Zurück' }), init);
    observer.stop();
    await waitFor(() => expect(observer.seen).toHaveLength(1));
    expect(observer.seen).toEqual([false]);
    expect(router.state.location.pathname).toBe('/page');
    expect(screen.getByRole('link', { name: 'Zurück' })).toBeInTheDocument();
  });
});
