import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { RecentChange } from '../../api/myClients';
import { createI18n } from '../../i18n';
import { runAxe } from '../../test/axe';
import { RecentChanges, type RecentChangesDeps } from './RecentChanges';

const changes: RecentChange[] = [
  { kind: 'CATEGORY', name: 'Ähre & Öl', clientName: 'Klinik & Nord', updatedAt: '2026-12-08T13:40:12.345Z', updatedBy: 'anna' },
  { kind: 'CHECK_ELEMENT_TYPE', name: 'Fenster / Glas', clientName: 'Klinik & Nord', updatedAt: '2026-12-08T12:40:12.345Z', updatedBy: 'ben' },
  { kind: 'UNIT_UNDER_TEST', name: 'Raum 2', clientName: 'Klinik & Nord', updatedAt: '2026-12-08T11:40:12.345Z', updatedBy: 'anna' },
];

function renderRecentChanges(deps: RecentChangesDeps) {
  const router = createMemoryRouter([{ path: '*', element: <RecentChanges deps={deps} /> }], { initialEntries: ['/'] });
  const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
  return { ...view, router };
}

function depsFor(items: RecentChange[] = changes): RecentChangesDeps {
  return {
    getRecentChanges: vi.fn().mockResolvedValue({ items }),
    fetchMyClients: vi.fn().mockResolvedValue({ clients: [{ name: 'Klinik & Nord', role: 'MANAGER' }] }),
  };
}

describe('RecentChanges', () => {
  it('zeigt die API-Reihenfolge, lesbare Arten, formatierte Zeiten und kodierte Links ohne IDs', async () => {
    renderRecentChanges(depsFor());
    const links = await screen.findAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(changes.map((item) => item.name));
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/my-clients/Klinik%20%26%20Nord/categories/%C3%84hre%20%26%20%C3%96l',
      '/my-clients/Klinik%20%26%20Nord/check-element-types/Fenster%20%2F%20Glas/edit',
      '/my-clients/Klinik%20%26%20Nord/units-under-test/Raum%202',
    ]);
    expect(links.every((link) => !link.getAttribute('href')?.split('/').some((segment) => /^\d+$/.test(segment)))).toBe(true);
    expect(screen.getByText('Kategorie')).toBeInTheDocument();
    expect(screen.getByText('Prüfmerkmaltyp')).toBeInTheDocument();
    expect(screen.getByText('Prüfobjekt')).toBeInTheDocument();
    const time = document.querySelectorAll('time')[0];
    expect(time).toHaveAttribute('dateTime', changes[0].updatedAt);
    expect(time.textContent).toMatch(/^\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} Uhr$/);
    expect(screen.getAllByText('von anna')).toHaveLength(2);
    expect(screen.getByText('Zuletzt bearbeitet').tagName).toBe('H2');
    expect(await runAxe(document.body)).toEqual([]);
  });

  it('zeigt den Mandanten nur bei mehreren Manager-Mandanten; bei Fehlern faellt es auf die gelieferte Liste zurueck', async () => {
    const multiClientItems = [...changes, { ...changes[0], name: 'Flur', clientName: 'Büro' }];
    const deps = depsFor(multiClientItems);
    vi.mocked(deps.fetchMyClients).mockResolvedValue({ clients: [
      { name: 'Klinik & Nord', role: 'MANAGER' }, { name: 'Büro', role: 'MANAGER' }, { name: 'Prüfbereich', role: 'INSPECTOR' },
    ] });
    const firstView = renderRecentChanges(deps);
    expect(await screen.findAllByText('Klinik & Nord')).toHaveLength(3);
    expect(screen.getByText('Büro')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(4);
    firstView.unmount();
  });

  it('bei Fehler der Zusatzabfrage werden mehrere Mandanten aus den Einträgen erkannt', async () => {
    const multiClientItems = [...changes, { ...changes[0], name: 'Flur', clientName: 'Büro' }];
    renderRecentChanges({ ...depsFor(multiClientItems), fetchMyClients: vi.fn().mockRejectedValue(new Error('offline')) });
    expect(await screen.findAllByRole('link')).toHaveLength(4);
    expect(screen.getAllByText('Klinik & Nord')).toHaveLength(3);
    expect(screen.getByText('Büro')).toBeInTheDocument();
  });

  it('laedt Mandantenangabe aus der eigentlichen Managerliste; genau ein Manager-Mandant wird nicht dupliziert', async () => {
    const single = depsFor();
    renderRecentChanges(single);
    await screen.findAllByRole('link');
    expect(screen.queryByText('Klinik & Nord')).not.toBeInTheDocument();
  });

  it('zeigt einen Ladezustand und bei Fehler eine erneute Aktion, die den Abruf wiederholt', async () => {
    let resolveChanges!: (value: { items: RecentChange[] }) => void;
    const delayed = new Promise<{ items: RecentChange[] }>((resolve) => { resolveChanges = resolve; });
    const getRecentChanges = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ items: changes });
    const deps: RecentChangesDeps = { getRecentChanges: vi.fn().mockReturnValueOnce(delayed).mockImplementation(getRecentChanges), fetchMyClients: vi.fn().mockResolvedValue({ clients: [] }) };
    renderRecentChanges(deps);
    expect(await screen.findByRole('status')).toHaveTextContent('Zuletzt bearbeitet wird geladen.');
    resolveChanges({ items: changes });
    expect(await screen.findAllByRole('link')).toHaveLength(3);

    const failing = depsFor();
    vi.mocked(failing.getRecentChanges).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ items: changes });
    const view = renderRecentChanges(failing);
    const retry = await view.findByRole('button', { name: 'Erneut versuchen' });
    expect(screen.getByRole('alert')).toHaveTextContent('Die zuletzt bearbeiteten Objekte konnten nicht geladen werden.');
    fireEvent.click(retry);
    expect(await view.findAllByRole('link')).toHaveLength(3);
    expect(failing.getRecentChanges).toHaveBeenCalledTimes(2);
  });

  it('zeigt bei leerer Antwort keinen Abschnitt', async () => {
    renderRecentChanges(depsFor([]));
    await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument());
    expect(screen.queryByRole('heading', { name: 'Zuletzt bearbeitet' })).not.toBeInTheDocument();
  });
});
