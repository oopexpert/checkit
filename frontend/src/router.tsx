import { createBrowserRouter, createMemoryRouter, Outlet, type RouteObject } from 'react-router';
import { Fragment, type ReactNode } from 'react';
import { RequireAuth, RequirePasswordChange, RequirePasswordChanged, RequirePermission } from './auth/guards';
import { useOptionalAuth } from './auth/AuthProvider';
import { AppFrame } from './components/AppFrame';
import { LoginPage } from './features/auth/LoginPage';
import { PublicNotFoundPage } from './features/auth/PublicNotFoundPage';
import { StartPage } from './features/auth/StartPage';
import { ForbiddenPage } from './features/auth/ForbiddenPage';
import { StatusPage } from './features/status/StatusPage';
import { PasswordPage, AccountPage } from './features/auth/PasswordPages';
import { UsersPage } from './features/users/UsersPage';
import { UserCreatePage } from './features/users/UserCreatePage';
import { UserDetailPage } from './features/users/UserDetailPage';
import { ClientsPage } from './features/clients/ClientsPage';
import { ClientCreatePage } from './features/clients/ClientCreatePage';
import { ClientRenamePage } from './features/clients/ClientRenamePage';
import { ManagersPage } from './features/assignments/ManagersPage';
import { AssociatesPage } from './features/assignments/AssociatesPage';
import { MyClientsPage } from './features/clients/MyClientsPage';
import { ClientOverviewPage } from './features/clients/ClientOverviewPage';
import { InspectorsPage } from './features/assignments/InspectorsPage';
import { CategoriesPage } from './features/categories/CategoriesPage';
import { CategoryCreatePage } from './features/categories/CategoryCreatePage';
import { CategoryRenamePage } from './features/categories/CategoryRenamePage';
import { CategoryDetailPage } from './features/categories/CategoryDetailPage';
import { CheckElementTypesPage } from './features/check-element-types/CheckElementTypesPage';
import { CheckElementTypeCreatePage } from './features/check-element-types/CheckElementTypeCreatePage';
import { CheckElementTypeEditPage } from './features/check-element-types/CheckElementTypeEditPage';
import { UnitsUnderTestPage } from './features/units-under-test/UnitsUnderTestPage';
import { UnitUnderTestCreatePage } from './features/units-under-test/UnitUnderTestCreatePage';
import { UnitUnderTestRenamePage } from './features/units-under-test/UnitUnderTestRenamePage';
import { UnitUnderTestDetailPage } from './features/units-under-test/UnitUnderTestDetailPage';
import { ProfilesPage } from './features/profiles/ProfilesPage';
import { ProfileCreatePage } from './features/profiles/ProfileCreatePage';
import { ProfileRenamePage } from './features/profiles/ProfileRenamePage';
import { ProfileDetailPage } from './features/profiles/ProfileDetailPage';
import { QualityElementTypeRenamePage } from './features/profiles/QualityElementTypeRenamePage';
import { ChecksPage } from './features/checks/ChecksPage';
import { NewCheckPage } from './features/checks/NewCheckPage';
import { CheckOverviewPlaceholder } from './features/checks/CheckOverviewPlaceholder';
import { CheckCapturePage } from './features/checks/CheckCapturePage';
import { CheckSummaryPage } from './features/checks/CheckSummaryPage';
import { LegalFooter } from './components/LegalFooter';
import { ImprintPage } from './features/legal/ImprintPage';

function SiteLayout() {
  return <div className="site-shell"><div className="site-content"><Outlet /></div><LegalFooter /></div>;
}

function AuthenticatedLayout() {
  return <RequireAuth><RequirePasswordChanged><AppFrame><Outlet /></AppFrame></RequirePasswordChanged></RequireAuth>;
}

function UserManagementLayout() {
  return <RequirePermission permission="manageUsers"><Outlet /></RequirePermission>;
}

function ClientManagementLayout() {
  return <RequirePermission permission="manageClients"><Outlet /></RequirePermission>;
}

function ClientMemberLayout() {
  return <RequirePermission permission="myClients"><Outlet /></RequirePermission>;
}

function OptionalAppFrame({ children }: { children: ReactNode }) {
  const auth = useOptionalAuth();
  const authenticated = auth?.state.status === 'authenticated';
  const keyedChildren = <Fragment key={authenticated ? 'authenticated' : 'public'}>{children}</Fragment>;
  return authenticated ? <AppFrame>{keyedChildren}</AppFrame> : <main>{keyedChildren}</main>;
}

function SiteNotFoundPage() {
  return <OptionalAppFrame><PublicNotFoundPage /></OptionalAppFrame>;
}

function createRoutes(extraUserManagementRoute?: RouteObject): RouteObject[] {
  const userManagementChildren: RouteObject[] = [
    { path: 'users', element: <UsersPage /> },
    { path: 'users/new', element: <UserCreatePage /> },
    { path: 'users/:username', element: <UserDetailPage /> },
  ];
  if (extraUserManagementRoute) userManagementChildren.push(extraUserManagementRoute);

  const authenticatedChildren: RouteObject[] = [
    { index: true, element: <StartPage /> },
    { path: 'account', element: <AccountPage /> },
    {
      element: <UserManagementLayout />,
      children: userManagementChildren,
    },
    {
      element: <ClientManagementLayout />,
      children: [
        { path: 'clients', element: <ClientsPage /> },
        { path: 'clients/new', element: <ClientCreatePage /> },
        { path: 'clients/:client/rename', element: <ClientRenamePage /> },
        { path: 'clients/:client/managers', element: <ManagersPage /> },
        { path: 'clients/:client/associates', element: <AssociatesPage /> },
      ],
    },
    {
      element: <ClientMemberLayout />,
      children: [
        { path: 'my-clients', element: <MyClientsPage /> },
        { path: 'my-clients/:client', element: <ClientOverviewPage /> },
        { path: 'my-clients/:client/inspectors', element: <InspectorsPage /> },
        { path: 'my-clients/:client/categories', element: <CategoriesPage /> },
        { path: 'my-clients/:client/categories/new', element: <CategoryCreatePage /> },
        { path: 'my-clients/:client/categories/:category', element: <CategoryDetailPage /> },
        { path: 'my-clients/:client/check-element-types', element: <CheckElementTypesPage /> },
        { path: 'my-clients/:client/check-element-types/new', element: <CheckElementTypeCreatePage /> },
        { path: 'my-clients/:client/check-element-types/:type/edit', element: <CheckElementTypeEditPage /> },
        { path: 'my-clients/:client/units-under-test', element: <UnitsUnderTestPage /> },
        { path: 'my-clients/:client/units-under-test/new', element: <UnitUnderTestCreatePage /> },
        { path: 'my-clients/:client/units-under-test/:unit', element: <UnitUnderTestDetailPage /> },
        { path: 'my-clients/:client/units-under-test/:unit/rename', element: <UnitUnderTestRenamePage /> },
        { path: 'my-clients/:client/categories/:category/rename', element: <CategoryRenamePage /> },
        { path: 'my-clients/:client/profiles', element: <ProfilesPage /> },
        { path: 'my-clients/:client/profiles/new', element: <ProfileCreatePage /> },
        { path: 'my-clients/:client/profiles/:profile/rename', element: <ProfileRenamePage /> },
        { path: 'my-clients/:client/profiles/:profile/quality-element-types/:qualityElementType/rename', element: <QualityElementTypeRenamePage /> },
        { path: 'my-clients/:client/profiles/:profile', element: <ProfileDetailPage /> },
        { path: 'my-clients/:client/checks', element: <ChecksPage /> },
        { path: 'my-clients/:client/checks/new', element: <NewCheckPage /> },
        { path: 'my-clients/:client/checks/:check/summary', element: <CheckSummaryPage /> },
        { path: 'my-clients/:client/checks/:check', element: <CheckOverviewPlaceholder /> },
        { path: 'my-clients/:client/checks/:check/units/:unit/items/:item', element: <CheckCapturePage /> },
      ],
    },
  ];
  const pageRoutes: RouteObject[] = [
    { element: <AuthenticatedLayout />, children: authenticatedChildren },
    { path: '/password', element: <RequireAuth><RequirePasswordChange><PasswordPage /></RequirePasswordChange></RequireAuth> },
    { path: '/login', element: <LoginPage /> },
    { path: '/status', element: <StatusPage /> },
    { path: '/impressum', element: <OptionalAppFrame><ImprintPage /></OptionalAppFrame> },
    { path: '/forbidden', element: <OptionalAppFrame><ForbiddenPage /></OptionalAppFrame> },
    { path: '*', element: <SiteNotFoundPage /> },
  ];
  return [{ element: <SiteLayout />, children: pageRoutes }];
}

/** Öffentliche Statusseite und geschützte Layout-Routen. */
export const routes: RouteObject[] = createRoutes();

export const createAppRouter = () => createBrowserRouter(routes);
export const createTestRouter = (initialEntries: string[], extraUserManagementRoute?: RouteObject) =>
  createMemoryRouter(extraUserManagementRoute ? createRoutes(extraUserManagementRoute) : routes, { initialEntries });
