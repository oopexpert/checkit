import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { ProfileRelease } from '../../api/profileReleases';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { ProfileReleaseSection } from './ProfileReleaseSection';

const release: ProfileRelease = { releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' };

afterEach(() => vi.restoreAllMocks());

function dialogMocks() {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
}

function renderSection(options: {
  current?: ProfileRelease | null;
  releaseCall?: () => Promise<ProfileRelease>;
  loadCall?: () => Promise<{ currentRelease: ProfileRelease | null }>;
  onGone?: () => void;
} = {}) {
  const load = vi.fn(options.loadCall ?? (() => Promise.resolve({ currentRelease: options.current ?? null })));
  const releaseProfile = vi.fn(options.releaseCall ?? (() => Promise.resolve(release)));
  const onGone = options.onGone ?? vi.fn();
  const view = renderWithI18n(<ProfileReleaseSection deps={{ client: 'Demo', profile: 'Standard', load, release: releaseProfile, onGone }} />);
  return { ...view, load, releaseProfile, onGone };
}

describe('ProfileReleaseSection', () => {
  it('shows words and the action without repeating the section heading', async () => {
    const { container } = renderSection();
    const heading = await screen.findByRole('heading', { level: 2, name: 'Freigabe' });
    expect(screen.getByRole('status')).toHaveTextContent('Noch nicht freigegeben');
    expect(screen.getByRole('button', { name: 'Prüfprofil freigeben' })).toBeEnabled();
    expect(container.querySelector('.profile-release > h2')).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
    expect(heading).toBeInTheDocument();
  });

  it('confirms with the safe initial focus, cancels on Escape and returns focus without a request', async () => {
    dialogMocks();
    const user = userEvent.setup();
    const { releaseProfile } = renderSection();
    const trigger = await screen.findByRole('button', { name: 'Prüfprofil freigeben' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Prüfprofil „Standard“ freigeben?' });
    expect(dialog).toHaveTextContent('Der aktuelle Stand des Prüfschemas und dieses Prüfprofils wird als Version 1 festgehalten.');
    expect(dialog.querySelector('input')).toBeNull();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toHaveFocus());
    fireEvent(dialog, new Event('cancel', { bubbles: false, cancelable: true }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(dialog).not.toHaveAttribute('open');
    expect(releaseProfile).not.toHaveBeenCalled();
  });

  it('sends one request on repeated activation and announces the result without a success banner', async () => {
    dialogMocks();
    let finish!: (value: ProfileRelease) => void;
    const releaseCall = vi.fn(() => new Promise<ProfileRelease>((resolve) => { finish = resolve; }));
    const user = userEvent.setup();
    const { container } = renderSection({ releaseCall });
    await user.click(await screen.findByRole('button', { name: 'Prüfprofil freigeben' }));
    const dialog = screen.getByRole('dialog');
    const action = within(dialog).getByRole('button', { name: 'Prüfprofil freigeben' });
    await user.dblClick(action);
    expect(releaseCall).toHaveBeenCalledOnce();
    await waitFor(() => expect(action).toBeDisabled());
    finish(release);
    expect(await screen.findByText('Aktuell freigegeben: Version 1 (am 10.12.2026, von anna)')).toHaveAttribute('role', 'status');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Freigabe' })).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'Prüfprofil freigeben' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('keeps 503 errors in the dialog and restores focus to its main action', async () => {
    dialogMocks();
    const user = userEvent.setup();
    renderSection({ releaseCall: () => Promise.reject(new ApiError(503, 'SERVICE_UNAVAILABLE')) });
    await user.click(await screen.findByRole('button', { name: 'Prüfprofil freigeben' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfprofil freigeben' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Prüfprofil freigeben' })).toHaveFocus());
    expect(dialog).toHaveAttribute('open');
  });

  it.each(['RELEASE_CONFLICT', 'NOTHING_TO_RELEASE'])('%s leaves the dialog open and reloads after close', async (code) => {
    dialogMocks();
    const user = userEvent.setup();
    const load = vi.fn().mockResolvedValue({ currentRelease: null }).mockResolvedValueOnce({ currentRelease: null });
    const releaseProfile = vi.fn().mockRejectedValue(new ApiError(409, code));
    renderWithI18n(<ProfileReleaseSection deps={{ client: 'Demo', profile: 'Standard', load, release: releaseProfile, onGone: vi.fn() }} />);
    await user.click(await screen.findByRole('button', { name: 'Prüfprofil freigeben' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfprofil freigeben' }));
    expect(await within(dialog).findByText('Das Prüfprofil wurde zwischenzeitlich geändert. Schließen Sie den Dialog, um den aktuellen Stand zu sehen.')).toBeInTheDocument();
    expect(dialog).toHaveAttribute('open');
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  });

  it('shows a missing profile in the dialog and reloads when it closes', async () => {
    dialogMocks();
    const user = userEvent.setup();
    const load = vi.fn().mockResolvedValue({ currentRelease: null });
    renderSection({ loadCall: load, releaseCall: () => Promise.reject(new ApiError(404, 'PROFILE_NOT_FOUND')) });
    await user.click(await screen.findByRole('button', { name: 'Prüfprofil freigeben' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfprofil freigeben' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Dieses Prüfprofil existiert nicht mehr.');
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  });

  it('shows a current release and omits the action', async () => {
    renderSection({ current: release });
    expect(await screen.findByText('Aktuell freigegeben: Version 1 (am 10.12.2026, von anna)')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('button', { name: 'Prüfprofil freigeben' })).not.toBeInTheDocument();
  });
});
