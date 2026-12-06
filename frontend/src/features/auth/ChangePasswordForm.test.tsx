import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChangePasswordForm } from './ChangePasswordForm';
import { resetApiClientForTests } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';

const policyResponse = () => new Response(JSON.stringify({ password: { minLength: 8, maxLength: 128 } }), { status: 200 });
const sessionResponse = () => new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf' }), { status: 200 });
const fieldFailure = (field: string, code: string, params = {}) => new Response(JSON.stringify({ type: 'about:blank', status: 422, code: 'VALIDATION_FAILED', requestId: 'request-validation', fieldErrors: [{ field, code, params }] }), { status: 422 });

describe('ChangePasswordForm', () => {
  afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

  it('stellt Hilfetext vorab bereit, nutzt passende Autocomplete-Werte und besteht axe', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(policyResponse()));
    const { container } = renderWithI18n(<ChangePasswordForm onSuccess={() => undefined} />);
    expect(await screen.findByText('Das neue Passwort muss mindestens 8 und höchstens 128 Zeichen enthalten.')).toBeInTheDocument();
    expect(screen.getByLabelText('Aktuelles Passwort')).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByLabelText('Neues Passwort')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText('Neues Passwort wiederholen')).toHaveAttribute('autocomplete', 'new-password');
    expect(await runAxe(container)).toEqual([]);
  });

  it('validiert Pflichtfelder und Wiederholung ohne Anfrage und fokussiert das erste Fehlerfeld', async () => {
    const fetchMock = vi.fn().mockResolvedValue(policyResponse());
    vi.stubGlobal('fetch', fetchMock);
    renderWithI18n(<ChangePasswordForm onSuccess={() => undefined} />);
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }));
    expect(await screen.findByText('Aktuelles Passwort eingeben')).toBeInTheDocument();
    expect(screen.getByLabelText('Aktuelles Passwort')).toHaveFocus();
    await userEvent.type(screen.getByLabelText('Aktuelles Passwort'), 'old-pass');
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'new-pass-123');
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'different');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }));
    expect(await screen.findByText('Die Passwörter stimmen nicht überein.')).toBeInTheDocument();
    expect(screen.getByLabelText('Neues Passwort wiederholen')).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('zeigt Serverfehler am Feld, leert Passwörter und sendet nur zwei Werte', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(policyResponse())
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(fieldFailure('currentPassword', 'CURRENT_PASSWORD_WRONG'));
    vi.stubGlobal('fetch', fetchMock);
    renderWithI18n(<ChangePasswordForm onSuccess={() => undefined} />);
    await userEvent.type(await screen.findByLabelText('Aktuelles Passwort'), 'wrong-secret');
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'new-password');
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'new-password');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }));
    expect(await screen.findByText('Das aktuelle Passwort ist nicht korrekt.')).toBeInTheDocument();
    expect(screen.getByLabelText('Aktuelles Passwort')).toHaveValue('');
    expect(screen.getByLabelText('Neues Passwort')).toHaveValue('');
    expect(screen.getByLabelText('Neues Passwort wiederholen')).toHaveValue('');
    expect(screen.getByLabelText('Aktuelles Passwort')).toHaveFocus();
    expect(JSON.parse(fetchMock.mock.calls[2][1].body as string)).toEqual({ currentPassword: 'wrong-secret', newPassword: 'new-password' });
  });

  it('ordnet Richtlinienfehler dem neuen Passwort zu und nennt den Mindestwert', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(policyResponse())
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(fieldFailure('newPassword', 'PASSWORD_TOO_SHORT', { min: 8 }));
    vi.stubGlobal('fetch', fetchMock);
    renderWithI18n(<ChangePasswordForm onSuccess={() => undefined} />);
    await userEvent.type(await screen.findByLabelText('Aktuelles Passwort'), 'old-password');
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'short');
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }));
    expect(await screen.findByText('Mindestens 8 Zeichen')).toBeInTheDocument();
    expect(screen.getByLabelText('Neues Passwort')).toHaveAttribute('aria-describedby', 'password-policy-hint new-password-error');
    expect(screen.getByLabelText('Neues Passwort')).toHaveFocus();
    expect(screen.getByText('Das neue Passwort muss mindestens 8 und höchstens 128 Zeichen enthalten.').compareDocumentPosition(
      screen.getByText('Mindestens 8 Zeichen'),
    ) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each([
    ['503', new Response(JSON.stringify({ type: 'about:blank', status: 503, code: 'SERVICE_UNAVAILABLE', requestId: 'request-2' }), { status: 503 })],
    ['CSRF', new Response(JSON.stringify({ type: 'about:blank', status: 403, code: 'CSRF_INVALID', requestId: 'request-3' }), { status: 403 })],
  ])('behält Passwörter bei %s und fokussiert den Auslöser', async (_label, failure) => {
    const fetchMock = vi.fn().mockResolvedValueOnce(policyResponse()).mockResolvedValueOnce(sessionResponse()).mockResolvedValueOnce(failure);
    vi.stubGlobal('fetch', fetchMock);
    renderWithI18n(<ChangePasswordForm onSuccess={() => undefined} />);
    await userEvent.type(await screen.findByLabelText('Aktuelles Passwort'), 'old-secret');
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'new-secret');
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'new-secret');
    const submit = screen.getByRole('button', { name: 'Passwort ändern' });
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(submit).toHaveFocus());
    expect(screen.getByLabelText('Aktuelles Passwort')).toHaveValue('old-secret');
    expect(screen.getByLabelText('Neues Passwort')).toHaveValue('new-secret');
    expect(screen.getByLabelText('Neues Passwort wiederholen')).toHaveValue('new-secret');
  });

  it('zeigt bei VALIDATION_FAILED mit unbekanntem Feld ein Banner und fokussiert den Auslöser', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(policyResponse()).mockResolvedValueOnce(sessionResponse()).mockResolvedValueOnce(new Response(JSON.stringify({
      type: 'about:blank', status: 422, code: 'VALIDATION_FAILED', requestId: 'request-4',
      fieldErrors: [{ field: 'mystery', code: 'UNKNOWN_RULE', params: {} }],
    }), { status: 422 }));
    vi.stubGlobal('fetch', fetchMock);
    renderWithI18n(<ChangePasswordForm onSuccess={() => undefined} />);
    await userEvent.type(await screen.findByLabelText('Aktuelles Passwort'), 'old-secret');
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'new-secret');
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'new-secret');
    const submit = screen.getByRole('button', { name: 'Passwort ändern' });
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(submit).toHaveFocus());
    expect(screen.getByLabelText('Neues Passwort')).toHaveValue('new-secret');
  });

  it('zeigt bekannte Feldfehler auch bei abweichendem Top-Level-Code und HTTP-Status', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(policyResponse()).mockResolvedValueOnce(sessionResponse()).mockResolvedValueOnce(new Response(JSON.stringify({
      type: 'about:blank', status: 409, code: 'PASSWORD_CONFLICT', requestId: 'request-password-conflict',
      fieldErrors: [{ field: 'currentPassword', code: 'CURRENT_PASSWORD_WRONG', params: {} }],
    }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    renderWithI18n(<ChangePasswordForm onSuccess={() => undefined} />);
    const currentPassword = await screen.findByLabelText('Aktuelles Passwort');
    await userEvent.type(currentPassword, 'wrong-secret');
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'new-secret');
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'new-secret');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }));
    expect(await screen.findByText('Das aktuelle Passwort ist nicht korrekt.')).toBeInTheDocument();
    expect(currentPassword).toHaveFocus();
  });

  it('zeigt Passwortfeldfehler bei 409 USER_ALREADY_EXISTS und fokussiert das erste betroffene Feld', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(policyResponse()).mockResolvedValueOnce(sessionResponse()).mockResolvedValueOnce(new Response(JSON.stringify({
      type: 'about:blank', status: 409, code: 'USER_ALREADY_EXISTS', requestId: 'request-password-conflict',
      fieldErrors: [{ field: 'newPassword', code: 'PASSWORD_TOO_SHORT', params: { min: 8 } }],
    }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    renderWithI18n(<ChangePasswordForm onSuccess={() => undefined} />);
    const newPassword = await screen.findByLabelText('Neues Passwort');
    await userEvent.type(screen.getByLabelText('Aktuelles Passwort'), 'old-secret');
    await userEvent.type(newPassword, 'short');
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }));
    expect(await screen.findByText('Mindestens 8 Zeichen')).toBeInTheDocument();
    expect(newPassword).toHaveFocus();
  });

  it('verhindert Doppelsendungen und zeigt den Erfolg dauerhaft bis zur Eingabeaktion', async () => {
    let resolveChange: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn().mockResolvedValueOnce(policyResponse()).mockResolvedValueOnce(sessionResponse()).mockImplementationOnce(
      () => new Promise<Response>((resolve) => { resolveChange = resolve; }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const onSuccess = vi.fn();
    renderWithI18n(<ChangePasswordForm onSuccess={onSuccess} showSuccess />);
    await userEvent.type(await screen.findByLabelText('Aktuelles Passwort'), 'old-password');
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'new-password');
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'new-password');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }));
    await userEvent.click(screen.getByRole('button', { name: 'Passwort wird geändert…' }));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(screen.getByLabelText('Aktuelles Passwort')).toBeEnabled();
    expect(screen.getByLabelText('Neues Passwort')).toBeEnabled();
    expect(screen.getByLabelText('Neues Passwort wiederholen')).toBeEnabled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Passwort wird geändert…' })).toBeDisabled());
    resolveChange?.(new Response(null, { status: 204 }));
    expect(await screen.findByText('Passwort geändert')).toHaveAttribute('role', 'status');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });
});
