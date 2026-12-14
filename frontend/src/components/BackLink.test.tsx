import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { renderWithI18n } from '../test/render';
import { BackLink } from './BackLink';
import { PageHeading } from './PageHeading';

describe('BackLink', () => {
  it('renders before the page heading and preserves the shared top-link classes', () => {
    const { container } = renderWithI18n(<MemoryRouter><main>
      <BackLink to="/clients">Zurück</BackLink>
      <PageHeading>Prüfprofile</PageHeading>
    </main></MemoryRouter>);

    const link = screen.getByRole('link', { name: 'Zurück' });
    const heading = screen.getByRole('heading', { name: 'Prüfprofile' });
    expect(link.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(link).toHaveClass('manager-back-link', 'manager-back-link--top');
    expect(container.querySelector('h1')).toBe(heading);
  });
});
