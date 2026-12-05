import { createBrowserRouter, createMemoryRouter, Navigate, type RouteObject } from 'react-router';
import { StatusPage } from './features/status/StatusPage';

const toStatus = <Navigate to="/status" replace />;

/** Routen der Anwendung. In E0 leiten `/` und unbekannte Adressen auf die Statusseite. */
export const routes: RouteObject[] = [
  { path: '/', element: toStatus },
  { path: '/status', element: <StatusPage /> },
  { path: '*', element: toStatus },
];

export const createAppRouter = () => createBrowserRouter(routes);
export const createTestRouter = (initialEntries: string[]) => createMemoryRouter(routes, { initialEntries });
