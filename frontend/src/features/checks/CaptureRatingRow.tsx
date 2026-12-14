import type { CheckStructureRating } from '../../api/checks';
import { formatQuantity } from '../../lib/quantity';

export interface CaptureRatingRowProps {
  rating: CheckStructureRating;
  index: number;
  quantityText: string;
  valueText: string;
  reasonText: string;
  reasonError: string;
  valueError: string;
  local: boolean;
  readOnly: boolean;
  busy: boolean;
  evaluated: boolean;
  itemNotRated?: boolean;
  unitExcluded?: boolean;
  unitReason?: string;
  showReadOnlyControls?: boolean;
  valueRef(element: HTMLInputElement | null): void;
  reasonRef(element: HTMLTextAreaElement | null): void;
  onValueChange(value: string): void;
  onValueBlur(): void;
  onValueEnter(): void;
  onValueEscape(): void;
  onReasonChange(value: string): void;
  onReasonBlur(): void;
  onModeChange(evaluated: boolean): void;
  onEverythingOk(): void;
  text(key: string, params?: Record<string, string | number>): string;
  error?: string;
}

export function CaptureRatingRow(props: CaptureRatingRowProps) {
  const { rating, index, quantityText, valueText, reasonText, reasonError, valueError, local, readOnly, busy, evaluated,
    valueRef, reasonRef, onValueChange, onValueBlur, onValueEnter, onValueEscape, onReasonChange, onReasonBlur, onModeChange,
    onEverythingOk, text } = props;
  const quality = rating.qualityElementType;
  const id = `capture-rating-${index}`;
  const errorId = `capture-rating-error-${index}`;
  const hintId = `capture-rating-hint-${index}`;
  const reasonId = `${id}-reason`;
  const reasonErrorId = `${id}-reason-error`;
  const reasoned = !evaluated;
  const itemNotRated = props.itemNotRated ?? false;
  const unitExcluded = props.unitExcluded ?? false;
  const locked = reasoned || itemNotRated || unitExcluded;
  const hintText = unitExcluded && !(readOnly && !props.showReadOnlyControls) ? text('checks.capture.unitReasonSaved', { reason: props.unitReason ?? '' }) : '';
  const readonlyStatus = readOnly
    ? rating.state === 'RATED'
      ? text('checks.capture.readOnlyRated', { value: formatQuantity(rating.value ?? 0), quantity: quantityText || '0' })
      : rating.state === 'REASONED'
        ? rating.reasonLevel === 'ITEM' || rating.reasonLevel === 'UNIT'
          ? text('checks.capture.readOnlyNotRated')
          : text('checks.capture.readOnlyReasoned', { reason: rating.reason ?? '' })
        : rating.state === 'QUANTITY_ZERO'
          ? text('checks.capture.readOnlyQuantityZero')
          : text('checks.capture.readOnlyMissing')
    : '';
  const doneClass = rating.state === 'RATED' ? ' check-capture__rating--rated' : rating.state === 'REASONED' ? ' check-capture__rating--reasoned' : '';
  return <div className={`check-capture__rating${doneClass}`} data-quality={quality}>
    <label htmlFor={id}>{quality}</label>
    {readonlyStatus && <p className="check-capture__hint" role="status">{readonlyStatus}</p>}
    {doneClass && <span className="visually-hidden">{text('checks.overview.itemDone')}</span>}
    {local && <p className="check-capture__local-hint">{text('checks.capture.localValue')}</p>}
    <div className="check-capture__rating-controls">
      {(!readOnly || props.showReadOnlyControls) && <div role="group" aria-label={text('checks.capture.ratingGroup', { quality })} className="check-capture__rating-mode">
        <button type="button" className="button button--secondary" aria-pressed={!reasoned} disabled={!readOnly && (unitExcluded || itemNotRated)} aria-disabled={readOnly || busy}
          aria-label={text('checks.capture.evaluatedFor', { quality })}
           onClick={() => { if (!readOnly && !busy && !itemNotRated && !unitExcluded) onModeChange(true); }}>{text('checks.capture.evaluated')}</button>
        <button type="button" className="button button--secondary" aria-pressed={reasoned} disabled={!readOnly && (unitExcluded || itemNotRated)} aria-disabled={readOnly || busy}
          aria-label={text('checks.capture.notEvaluatedFor', { quality })}
           onClick={() => { if (!readOnly && !busy && !itemNotRated && !unitExcluded) onModeChange(false); }}>{text('checks.capture.notEvaluated')}</button>
      </div>}
      <div className="check-capture__rating-input">
        <input ref={valueRef} id={id} type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off"
            value={readOnly && !props.showReadOnlyControls ? rating.value === null ? valueText : formatQuantity(rating.value) : locked && !readOnly ? '' : valueText} readOnly={readOnly} disabled={!readOnly && locked}
          aria-label={text('checks.capture.ratingLabel', { quality, quantity: quantityText || '0' })}
          aria-invalid={Boolean(reasoned ? reasonError : valueError)} aria-describedby={`${hintText ? `${hintId} ` : ''}${!reasoned && valueError ? errorId : ''}`.trim() || undefined}
          onChange={(event) => onValueChange(event.target.value)} onBlur={onValueBlur}
          onKeyDown={(event) => {
            if (event.key === 'Enter') { event.preventDefault(); onValueEnter(); }
            if (event.key === 'Escape') onValueEscape();
          }} />
        <span>{text('checks.capture.ofQuantity', { quantity: quantityText || '0' })}</span>
      </div>
      <p id={errorId} className="check-capture__error check-capture__rating-error" aria-live="polite">{reasoned ? '' : valueError}</p>
      {(!readOnly || props.showReadOnlyControls) && <button type="button" className="button button--secondary check-capture__everything-ok" disabled={locked}
        onClick={onEverythingOk}>{text('checks.capture.everythingOk')}</button>
      }
    </div>
      {hintText && <p id={hintId} className="check-capture__hint">{hintText}</p>}
    {reasoned && !itemNotRated && !unitExcluded && <div className="check-capture__rating-reason">
      <label htmlFor={reasonId}>{text('checks.capture.ratingReasonHeading')}</label>
      <textarea ref={reasonRef} id={reasonId} aria-label={text('checks.capture.ratingReasonLabel', { quality })} maxLength={500} value={reasonText} required readOnly={readOnly}
        aria-invalid={Boolean(reasonError)} aria-describedby={`${id}-reason-hint${reasonError ? ` ${reasonErrorId}` : ''}`}
        onChange={(event) => onReasonChange(event.target.value)} onBlur={onReasonBlur} />
      <p id={`${id}-reason-hint`} className="check-capture__hint">{text('checks.capture.reasonCount', { count: reasonText.length })}</p>
      <p id={reasonErrorId} className="check-capture__error" aria-live="polite">{reasonError || props.error}</p>
    </div>}
  </div>;
}
