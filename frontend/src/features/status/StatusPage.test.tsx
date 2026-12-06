import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HEALTH_TIMEOUT_MS } from '../../api/health';
import { createI18n } from '../../i18n';
import { createTestRouter } from '../../router';
import { AuthProvider } from '../../auth/AuthProvider';
import { runAxe } from '../../test/axe';
import { dbDownBody, deferredFetch, htmlResponse, jsonResponse, okBody } from '../../test/fakes';
import { renderWithI18n } from '../../test/render';
import { StatusPage } from './StatusPage';

function stubFetch(...responses: Array<() => Promise<Response>>) {
  const queue = [...responses];
  const fetchMock = vi.fn(() => {
    const next = queue.length > 1 ? queue.shift() : queue[0];
    return next!();
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const respond = (body: unknown, status = 200) => () => Promise.resolve(jsonResponse(body, status));

describe('StatusPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('AC1: Status ok', () => {
    it('zeigt Hauptueberschrift sowie Backend und Datenbank mit ok', async () => {
      stubFetch(respond(okBody));
      renderWithI18n(<StatusPage />);

      expect(screen.getByRole('heading', { level: 1, name: 'Systemstatus' })).toBeInTheDocument();
      expect(await screen.findByText('Backend: ok')).toBeInTheDocument();
      expect(screen.getByText('Datenbank: ok')).toBeInTheDocument();
    });

    it('zeigt die Zeitangabe nach der Browser-Locale (AC11)', async () => {
      vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-05T15:04:05'));
      stubFetch(respond(okBody));
      renderWithI18n(<StatusPage />);

      const expected = new Intl.DateTimeFormat('en-US', { timeStyle: 'medium' }).format(new Date('2026-12-05T15:04:05'));
      expect(expected).toMatch(/PM/);
      expect(await screen.findByText(`Zuletzt geprüft: ${expected}`)).toBeInTheDocument();
    });

    it('formatiert die Zeitangabe bei anderer Locale anders (AC11)', async () => {
      vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE');
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-05T15:04:05'));
      stubFetch(respond(okBody));
      renderWithI18n(<StatusPage />);

      expect(await screen.findByText('Zuletzt geprüft: 15:04:05')).toBeInTheDocument();
    });
  });

  describe('AC2: Datenbank ausgefallen', () => {
    it('zeigt "Datenbank: nicht erreichbar" mit Symbol und ohne Fehlerdetails', async () => {
      stubFetch(respond(dbDownBody, 503));
      const { container } = renderWithI18n(<StatusPage />);

      expect(await screen.findByText('Backend: ok')).toBeInTheDocument();
      const databaseRow = screen.getByText('Datenbank: nicht erreichbar').closest('li')!;
      expect(databaseRow).toHaveAttribute('data-state', 'unreachable');
      const symbol = databaseRow.querySelector('svg')!;
      expect(symbol).toHaveAttribute('data-symbol', 'unreachable');
      expect(symbol).toHaveAttribute('aria-hidden', 'true');
      // Zustand ist nicht nur ueber Farbe erkennbar: ok-Zeile traegt ein anderes Symbol
      const backendRow = screen.getByText('Backend: ok').closest('li')!;
      expect(backendRow.querySelector('svg')).toHaveAttribute('data-symbol', 'ok');
      expect(container.textContent).not.toMatch(/503|exception|stack|error/i);
    });
  });

  describe('AC3: Backend nicht erreichbar', () => {
    const expectUnreachable = async (container: HTMLElement) => {
      expect(await screen.findByText('Backend: nicht erreichbar')).toBeInTheDocument();
      expect(screen.getByText('Datenbank: unbekannt')).toBeInTheDocument();
      expect(screen.getByText('Datenbank: unbekannt').closest('li')!.querySelector('svg')).toHaveAttribute(
        'data-symbol',
        'unknown',
      );
      expect(container.textContent).not.toMatch(/502|504|Bad Gateway|Failed to fetch|TypeError|html/i);
    };

    it('bei abgelehntem Abruf (Netzwerkfehler)', async () => {
      stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
      const { container } = renderWithI18n(<StatusPage />);
      await expectUnreachable(container);
    });

    it('bei 502 mit HTML-Koerper', async () => {
      stubFetch(() => Promise.resolve(htmlResponse(502)));
      const { container } = renderWithI18n(<StatusPage />);
      await expectUnreachable(container);
    });

    it('bei Zeitueberschreitung', async () => {
      vi.useFakeTimers();
      vi.stubGlobal(
        'fetch',
        vi.fn(
          (_url: string, init?: RequestInit) =>
            new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
            }),
        ),
      );
      const { container } = renderWithI18n(<StatusPage />);
      expect(screen.getByText('Status wird geladen…')).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(HEALTH_TIMEOUT_MS));
      vi.useRealTimers();
      await expectUnreachable(container);
    });
  });

  describe('AC4: Ladezustand', () => {
    it('zeigt den Ladetext, reserviert Platz und sagt das Ergebnis an', async () => {
      const pending = deferredFetch();
      vi.stubGlobal('fetch', vi.fn(() => pending.promise));
      const { container } = renderWithI18n(<StatusPage />);

      expect(screen.getByText('Status wird geladen…')).toBeInTheDocument();
      const results = container.querySelector('.status-results')!;
      expect(results).toHaveClass('status-results');
      expect(results).toHaveAttribute('aria-busy', 'true');
      const liveRegion = screen.getByRole('status');
      expect(liveRegion).toHaveAttribute('aria-live', 'polite');
      expect(liveRegion).toHaveTextContent('');

      pending.resolve(jsonResponse(okBody));

      await waitFor(() => expect(liveRegion).toHaveTextContent('Status aktualisiert. Backend: ok. Datenbank: ok.'));
      expect(screen.queryByText('Status wird geladen…')).not.toBeInTheDocument();
      expect(results).toHaveAttribute('aria-busy', 'false');
    });

    it('behaelt den Ergebnisbereich im selben Element (kein Austausch des Containers)', async () => {
      const pending = deferredFetch();
      vi.stubGlobal('fetch', vi.fn(() => pending.promise));
      const { container } = renderWithI18n(<StatusPage />);
      const before = container.querySelector('.status-results');
      pending.resolve(jsonResponse(okBody));
      await screen.findByText('Backend: ok');
      expect(container.querySelector('.status-results')).toBe(before);
    });
  });

  describe('AC5: Aktualisieren', () => {
    it('ruft genau einmal neu ab, sperrt den Button waehrenddessen und behaelt den Fokus', async () => {
      const user = userEvent.setup();
      const second = deferredFetch();
      const fetchMock = vi
        .fn<() => Promise<Response>>()
        .mockResolvedValueOnce(jsonResponse(okBody))
        .mockReturnValueOnce(second.promise);
      vi.stubGlobal('fetch', fetchMock);
      renderWithI18n(<StatusPage />);
      await screen.findByText('Backend: ok');

      const button = screen.getByRole('button', { name: 'Status aktualisieren' });
      await user.click(button);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(button).toBeDisabled();
      await user.click(button);
      expect(fetchMock).toHaveBeenCalledTimes(2);

      second.resolve(jsonResponse(okBody));
      await screen.findByText('Backend: ok');
      expect(button).toBeEnabled();
      expect(button).toHaveFocus();
    });

    it('gibt den Fokus an den Button zurueck, wenn der Browser ihn beim Sperren verliert', async () => {
      const user = userEvent.setup();
      const second = deferredFetch();
      vi.stubGlobal(
        'fetch',
        vi
          .fn<() => Promise<Response>>()
          .mockResolvedValueOnce(jsonResponse(okBody))
          .mockReturnValueOnce(second.promise),
      );
      renderWithI18n(<StatusPage />);
      await screen.findByText('Backend: ok');
      const button = screen.getByRole('button', { name: 'Status aktualisieren' });
      await user.click(button);
      button.blur(); // simuliert Browser, die den Fokus beim Deaktivieren verlieren
      second.resolve(jsonResponse(okBody));
      await waitFor(() => expect(button).toHaveFocus());
      expect(button).toBeEnabled();
    });

    it('zeigt den Wechsel von Fehler auf ok ohne Neuladen und sagt ihn an', async () => {
      const user = userEvent.setup();
      stubFetch(respond(dbDownBody, 503), respond(okBody));
      renderWithI18n(<StatusPage />);
      expect(await screen.findByText('Datenbank: nicht erreichbar')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Status aktualisieren' }));

      expect(await screen.findByText('Datenbank: ok')).toBeInTheDocument();
      expect(screen.queryByText('Datenbank: nicht erreichbar')).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Status aktualisiert. Backend: ok. Datenbank: ok.');
    });

    it('der Button steht in jedem Zustand vor den Ergebnissen an gleicher Stelle', async () => {
      const pending = deferredFetch();
      vi.stubGlobal('fetch', vi.fn(() => pending.promise));
      const { container } = renderWithI18n(<StatusPage />);
      const button = screen.getByRole('button', { name: 'Status aktualisieren' });
      const results = container.querySelector('.status-results')!;
      const precedes = () => button.compareDocumentPosition(results) & Node.DOCUMENT_POSITION_FOLLOWING;
      expect(precedes()).toBeTruthy();
      pending.resolve(jsonResponse(dbDownBody, 503));
      await screen.findByText('Datenbank: nicht erreichbar');
      expect(screen.getByRole('button', { name: 'Status aktualisieren' })).toBe(button);
      expect(precedes()).toBeTruthy();
    });
  });

  describe('AC6: i18n', () => {
    const testLanguage = {
      xx: {
        translation: {
          status: {
            documentTitle: 'XX Titel',
            heading: 'XX Ueberschrift',
            loading: 'XX laedt…',
            backend: 'XX-B {{state}}',
            database: 'XX-D {{state}}',
            state: { ok: 'xx-ok', unreachable: 'xx-weg', unknown: 'xx-unbekannt' },
            announcement: 'XX angesagt {{backend}} {{database}}',
            // refresh und checkedAt fehlen absichtlich: Rueckfall auf Deutsch
          },
        },
      },
    };

    it('eine zusaetzliche Testsprache wirkt ohne Aenderung der Komponenten', async () => {
      stubFetch(respond(dbDownBody, 503));
      const i18n = createI18n(testLanguage, { language: 'xx' });
      renderWithI18n(<StatusPage />, { i18n });

      expect(screen.getByRole('heading', { level: 1, name: 'XX Ueberschrift' })).toBeInTheDocument();
      expect(screen.getByText('XX laedt…')).toBeInTheDocument();
      expect(await screen.findByText('XX-B xx-ok')).toBeInTheDocument();
      expect(screen.getByText('XX-D xx-weg')).toBeInTheDocument();
      expect(document.title).toBe('XX Titel');
      expect(document.documentElement.lang).toBe('xx');
      // fehlender Schluessel: Rueckfall Deutsch
      expect(screen.getByRole('button', { name: 'Status aktualisieren' })).toBeInTheDocument();
      expect(screen.queryByText('Systemstatus')).not.toBeInTheDocument();
    });

    it('Deutsch ist Standard: Dokumenttitel und lang sind gesetzt', async () => {
      stubFetch(respond(okBody));
      renderWithI18n(<StatusPage />);
      await screen.findByText('Backend: ok');
      expect(document.title).toBe('Systemstatus – CheckIt');
      expect(document.documentElement.lang).toBe('de');
    });

    it('unbekannte Browser-Sprache faellt auf Deutsch zurueck', async () => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR']);
      vi.spyOn(navigator, 'language', 'get').mockReturnValue('fr-FR');
      stubFetch(respond(okBody));
      renderWithI18n(<StatusPage />, { i18n: createI18n() });
      expect(screen.getByRole('heading', { level: 1, name: 'Systemstatus' })).toBeInTheDocument();
      expect(document.documentElement.lang).toBe('de');
      await screen.findByText('Backend: ok');
    });

    it('erkennt die Browser-Sprache, wenn eine passende Sprachdatei vorhanden ist', async () => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['xx-YY', 'de']);
      vi.spyOn(navigator, 'language', 'get').mockReturnValue('xx-YY');
      stubFetch(respond(okBody));
      renderWithI18n(<StatusPage />, { i18n: createI18n(testLanguage) });
      expect(screen.getByRole('heading', { level: 1, name: 'XX Ueberschrift' })).toBeInTheDocument();
      expect(document.documentElement.lang).toBe('xx');
      await screen.findByText('XX-B xx-ok');
    });
  });

  describe('AC7/AC8: Struktur, Tastatur und Barrierefreiheit', () => {
    it('hat genau eine h1 und Landmarken, und axe findet keine Verstoesse in allen Zustaenden', async () => {
      const user = userEvent.setup();
      stubFetch(() => new Promise<Response>(() => {}));
      const loading = renderWithI18n(<StatusPage />);
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(screen.getByRole('main')).toBeInTheDocument();
      expect(await runAxe(loading.container)).toEqual([]);
      loading.unmount();

      stubFetch(respond(okBody), respond(dbDownBody, 503), () => Promise.reject(new TypeError('x')));
      const { container } = renderWithI18n(<StatusPage />);
      await screen.findByText('Backend: ok');
      expect(await runAxe(container)).toEqual([]);

      await user.click(screen.getByRole('button', { name: 'Status aktualisieren' }));
      await screen.findByText('Datenbank: nicht erreichbar');
      expect(await runAxe(container)).toEqual([]);

      await user.click(screen.getByRole('button', { name: 'Status aktualisieren' }));
      await screen.findByText('Backend: nicht erreichbar');
      expect(await runAxe(container)).toEqual([]);
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    });

    it('der Button ist per Tab als erstes Element erreichbar und per Tastatur bedienbar', async () => {
      const user = userEvent.setup();
      const fetchMock = stubFetch(respond(okBody));
      renderWithI18n(<StatusPage />);
      await screen.findByText('Backend: ok');

      await user.tab();
      const button = screen.getByRole('button', { name: 'Status aktualisieren' });
      expect(button).toHaveFocus();

      await user.keyboard('{Enter}');
      expect(fetchMock).toHaveBeenCalledTimes(2);
      await screen.findByText('Backend: ok');
      expect(button).toHaveFocus();
    });

    it('Symbole sind fuer Hilfstechnologien verborgen, der Text traegt die Bedeutung', async () => {
      stubFetch(respond(dbDownBody, 503));
      const { container } = renderWithI18n(<StatusPage />);
      await screen.findByText('Backend: ok');
      const list = screen.getByRole('list');
      expect(within(list).getAllByRole('listitem')).toHaveLength(2);
      for (const svg of Array.from(container.querySelectorAll('svg'))) {
        expect(svg).toHaveAttribute('aria-hidden', 'true');
      }
    });
  });

  describe('AC9: Struktur ohne Wiederholung', () => {
    it('"Systemstatus" steht genau einmal sichtbar, jeder Status traegt sein Bezugswort', async () => {
      stubFetch(respond(dbDownBody, 503));
      const { container } = renderWithI18n(<StatusPage />);
      await screen.findByText('Backend: ok');

      const visibleText = Array.from(container.querySelectorAll('main > :not([role="status"])'))
        .map((el) => el.textContent)
        .join(' ');
      expect(visibleText.match(/Systemstatus/g)).toHaveLength(1);
      for (const item of screen.getAllByRole('listitem')) {
        expect(item.textContent).toMatch(/^(Backend|Datenbank): \S/);
      }
      expect(screen.queryByText(/^(ok|nicht erreichbar|unbekannt)$/)).not.toBeInTheDocument();
    });
  });

  describe('Router', () => {
    const renderAt = (path: string) => {
      stubFetch(respond(okBody));
      const router = createTestRouter([path]);
      render(
        <I18nextProvider i18n={createI18n({}, { language: 'de' })}>
          <AuthProvider><RouterProvider router={router} /></AuthProvider>
        </I18nextProvider>,
      );
      return router;
    };

    it('/status bleibt eine oeffentliche Statusseite', async () => {
      const router = renderAt('/status');
      expect(await screen.findByRole('heading', { level: 1, name: 'Systemstatus' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/status');
    });

    it.each(['/gibt-es-nicht', '/a/b/c'])('%s zeigt eine nicht gefundene Seite', async (path) => {
      const router = renderAt(path);
      expect(await screen.findByRole('heading', { level: 1, name: 'Seite nicht gefunden' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(path);
    });
  });
});
