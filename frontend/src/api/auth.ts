import { getSession, postJson } from './client';

export interface AuthUser {
  username: string;
  passwordChangeRequired: boolean;
  permissions: { manageUsers: boolean; manageClients: boolean; myClients: boolean };
}

export interface AuthSession {
  authenticated: boolean;
  sessionExpired: boolean;
  user?: AuthUser;
}

export interface AuthSessionResponse extends AuthSession {
  csrfToken: string;
}

export interface LoginResponse {
  user: AuthUser;
  csrfToken: string;
}

export interface LogoutResponse {
  csrfToken: string;
}

export function fetchAuthSession(): Promise<AuthSessionResponse> {
  return getSession<AuthSessionResponse>();
}

export function login(username: string, password: string): Promise<LoginResponse> {
  return postJson<LoginResponse>('/api/auth/login', { username, password });
}

export function logout(): Promise<LogoutResponse> {
  return postJson<LogoutResponse>('/api/auth/logout', {});
}

export function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  return postJson<void>('/api/auth/password', { currentPassword, newPassword });
}
