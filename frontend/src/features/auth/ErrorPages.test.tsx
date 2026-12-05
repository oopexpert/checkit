import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '../../auth/AuthProvider';
import { createI18n } from '../../i18n';
import { runAxe } from '../../test/axe';
import { ForbiddenPage } from './ForbiddenPage';
import { PublicNotFoundPage } from './PublicNotFoundPage';
import { ErrorNotice } from '../../components/ErrorNotice';

describe('Fehlerseiten', () => {
  it.each([
    ['nicht gefunden', <PublicNotFoundPage />],
    ['keine Berechtigung', <ForbiddenPage />],
  ])('zeigt die Seite %s barrierearm', async (_name, page) => {
    const { container } = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}>
      <MemoryRouter><AuthProvider>{page}</AuthProvider></MemoryRouter>
    </I18nextProvider>);
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Startseite' })).toHaveAttribute('href', '/');
    expect(await runAxe(container)).toEqual([]);
  });

  it.each([
    ['CSRF_INVALID', 'Die Aktion konnte nicht ausgeführt werden. Laden Sie die Seite neu und versuchen Sie es erneut.'],
    ['INTERNAL_ERROR', 'Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.'],
  ])('zeigt eine sichere Aktionsmeldung fuer %s', (_code, message) => {
    render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><ErrorNotice code={_code} /></I18nextProvider>);
    expect(screen.getByRole('alert')).toHaveTextContent(message);
  });
});
