import { useRef, useState } from 'react';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useTranslation } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import type { CheckStructureRating } from '../../api/checks';
import { runAxe } from '../../test/axe';
import { renderWithI18n } from '../../test/render';
import { CaptureRatingRow } from './CaptureRatingRow';

const rated: CheckStructureRating = { qualityElementType: 'Geruch', value: 2, state: 'RATED', reason: null, reasonLevel: null, comment: null };
const notRated: CheckStructureRating = { qualityElementType: 'Geruch', value: null, state: 'REASONED', reason: 'Nicht zugänglich', reasonLevel: 'RATING', comment: 'Nicht zugänglich' };

interface RowOptions {
  rating?: CheckStructureRating;
  text?: string;
  open?: boolean;
  evaluated?: boolean;
  readOnly?: boolean;
  itemNotRated?: boolean;
  error?: string;
  onReasonBlur?: () => void;
  onReasonChange?: (value: string) => void;
}

function Row({ rating = rated, text = '', open = false, evaluated = true, readOnly = false, itemNotRated = false, error = '', onReasonBlur = () => undefined,
  onReasonChange = () => undefined }: RowOptions) {
  const { t } = useTranslation();
  const [value, setValue] = useState(text);
  const [commentOpen, setCommentOpen] = useState(open);
  const reasonField = useRef<HTMLTextAreaElement | null>(null);
  return <CaptureRatingRow rating={rating} index={0} quantityText="3" valueText="2" reasonText={value} reasonError={error} valueError="" local={false}
    readOnly={readOnly} busy={false} evaluated={evaluated} commentOpen={commentOpen} itemNotRated={itemNotRated}
    valueRef={() => undefined} reasonRef={(element) => { reasonField.current = element; }}
    onValueChange={() => undefined} onValueBlur={() => undefined} onValueEnter={() => undefined} onValueEscape={() => undefined}
    onReasonChange={(next) => { setValue(next); onReasonChange(next); }} onReasonBlur={onReasonBlur}
    onCommentToggle={() => setCommentOpen((previous) => !previous)} onModeChange={() => undefined} onEverythingOk={() => undefined}
    text={(key, params) => String(t(key, params as never))} />;
}

describe('CaptureRatingRow Kommentar', () => {
  it('zeigt im Ruhezustand nur die eingeklappte Schaltfläche ohne neues Label und ohne Textfeld', async () => {
    const view = renderWithI18n(<Row />);
    const toggle = screen.getByRole('button', { name: 'Kommentar zu Geruch' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'capture-rating-0-reason-panel');
    expect(toggle).toHaveTextContent('Kommentar');
    expect(screen.queryByRole('textbox', { name: /Kommentar/u })).not.toBeInTheDocument();
    expect(view.container.querySelectorAll('.check-capture__rating label')).toHaveLength(1);
    expect(view.container.querySelector('#capture-rating-0-reason-panel')).toBeNull();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('klappt per Tastatur (Enter, Leertaste) auf und zu, Hinweis und Fehler stehen vor dem Feld', async () => {
    const view = renderWithI18n(<Row error="Höchstens 500 Zeichen." />);
    const toggle = screen.getByRole('button', { name: 'Kommentar zu Geruch' });
    toggle.focus();
    await userEvent.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const panel = view.container.querySelector('#capture-rating-0-reason-panel') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.querySelector('label')).toHaveTextContent('Kommentar (optional)');
    const field = screen.getByRole('textbox', { name: 'Kommentar (optional) zu Geruch' });
    expect(field).toHaveAttribute('maxlength', '500');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    const hint = panel.querySelector('#capture-rating-0-reason-hint') as HTMLElement;
    const errorLine = panel.querySelector('#capture-rating-0-reason-error') as HTMLElement;
    expect(hint).toHaveTextContent('Höchstens 500 Zeichen.');
    expect(errorLine).toHaveTextContent('Höchstens 500 Zeichen.');
    expect(hint.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(errorLine.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(field.getAttribute('aria-describedby')).toBe('capture-rating-0-reason-hint capture-rating-0-reason-error');
    expect(await runAxe(view.container)).toEqual([]);
    expect(toggle).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });

  it('behält den Text beim Einklappen und nennt den Status in Worten an der Schaltfläche', async () => {
    renderWithI18n(<Row text="Spiegel gesprungen" open />);
    const toggle = screen.getByRole('button', { name: 'Kommentar zu Geruch, Kommentar eingetragen' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('Kommentar eingetragen');
    expect(screen.getByRole('textbox', { name: 'Kommentar (optional) zu Geruch' })).toHaveValue('Spiegel gesprungen');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('textbox', { name: /Kommentar/u })).not.toBeInTheDocument();
    expect(toggle).toHaveTextContent('Kommentar eingetragen');
    await userEvent.click(toggle);
    expect(screen.getByRole('textbox', { name: 'Kommentar (optional) zu Geruch' })).toHaveValue('Spiegel gesprungen');
  });

  it('meldet Eingabe und Verlassen des Feldes und erlaubt leeren Text ohne Pflichthinweis', async () => {
    const onReasonChange = vi.fn();
    const onReasonBlur = vi.fn();
    renderWithI18n(<Row text="Alt" open onReasonChange={onReasonChange} onReasonBlur={onReasonBlur} />);
    const field = screen.getByRole('textbox', { name: 'Kommentar (optional) zu Geruch' });
    expect(field).not.toBeRequired();
    await userEvent.clear(field);
    expect(onReasonChange).toHaveBeenLastCalledWith('');
    fireEvent.blur(field);
    expect(onReasonBlur).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Begründung eintragen.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kommentar zu Geruch' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('zeigt im Zustand nicht bewertet das Feld als Pflicht-Begründung ohne Schaltfläche', async () => {
    const view = renderWithI18n(<Row rating={notRated} text="Nicht zugänglich" evaluated={false} />);
    expect(screen.queryByRole('button', { name: /Kommentar/u })).not.toBeInTheDocument();
    const field = screen.getByRole('textbox', { name: 'Begründung für Geruch' });
    expect(field).toBeRequired();
    expect(field).toHaveValue('Nicht zugänglich');
    expect(view.container.querySelector('label[for="capture-rating-0-reason"]')).toHaveTextContent('Begründung');
    expect(screen.queryByText('Kommentar (optional)')).not.toBeInTheDocument();
  });

  it('bietet bei gesperrter Zeile (Prüfmerkmal nicht bewertet) keinen Kommentar an', () => {
    renderWithI18n(<Row itemNotRated />);
    expect(screen.queryByRole('button', { name: /Kommentar/u })).not.toBeInTheDocument();
  });

  it('zeigt in der Lesesicht den Kommentar schreibgeschützt als Absatz, ohne Schaltfläche und ohne Feld', async () => {
    const view = renderWithI18n(<Row text="Spiegel gesprungen" readOnly />);
    expect(screen.getByText('Kommentar: Spiegel gesprungen')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Kommentar/u })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Kommentar/u })).not.toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('zeigt in der Lesesicht ohne Kommentar keinen Kommentarbereich und bei nicht bewertet nur die Begründung', () => {
    const view = renderWithI18n(<Row readOnly />);
    expect(view.container.textContent).not.toContain('Kommentar');
    view.unmount();
    renderWithI18n(<Row rating={notRated} text="Nicht zugänglich" evaluated={false} readOnly />);
    expect(screen.queryByText(/^Kommentar:/u)).not.toBeInTheDocument();
    expect(screen.getByText('Geruch (nicht bewertet)')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Begründung für Geruch' })).toHaveAttribute('readonly');
  });
});
