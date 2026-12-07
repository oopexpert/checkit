import { screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { renderWithI18n } from '../test/render';
import { ClientNotFound } from './ClientNotFound';

describe('ClientNotFound', () => {
  it('meldet den nicht mehr vorhandenen Mandanten und bietet einen Rückweg', () => {
    const router = createMemoryRouter([
      { path: '/clients/acme/managers', element: <ClientNotFound backTo="/clients" /> },
      { path: '/clients', element: <h1>Mandanten</h1> },
    ], { initialEntries: ['/clients/acme/managers'] });
    renderWithI18n(<RouterProvider router={router} />);

    expect(screen.getByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Mandantenliste' })).toHaveAttribute('href', '/clients');
  });
});
