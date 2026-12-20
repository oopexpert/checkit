import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import type { QualityElementMatrix as MatrixData } from '../../api/qualityElements';
import { compareText } from '../../i18n/textCompare';

export interface QualityElementMatrixDeps {
  client: string;
  profile: string;
  data?: MatrixData;
  loading: boolean;
  failed: boolean;
  retry(): void;
  set(client: string, profile: string, category: string, checkElementType: string, qualityElementType: string): Promise<unknown>;
  remove(client: string, profile: string, category: string, checkElementType: string, qualityElementType: string): Promise<void>;
  reload(): Promise<MatrixData>;
  onReloaded(data: MatrixData): void;
  onChanged(category: string, row: string, column: string, selected: boolean): void;
  onGone(): void;
  onForbidden(): void;
  onChooseTypes(): void;
}

interface CellState { selected: boolean; busy: boolean; message: string; visual: boolean }
const cellId = (category: string, row: string, column: string) => JSON.stringify([category, row, column]);

export function QualityElementMatrix({ deps }: { deps: QualityElementMatrixDeps }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const [cells, setCells] = useState<Record<string, CellState>>({});
  const [alert, setAlert] = useState('');
  const [reloading, setReloading] = useState(false);
  const controls = useRef(new Map<string, HTMLInputElement>());
  const pendingCells = useRef(new Set<string>());
  const rowsSorted = useMemo(() => deps.data?.categories.map((category) => ({
    ...category,
    rows: [...category.rows].sort((a, b) => compareText(a.checkElementType, b.checkElementType, language, { sensitivity: 'base' })),
  })).sort((a, b) => compareText(a.name, b.name, language, { sensitivity: 'base' })), [deps.data, language]);

  const stateFor = (category: string, row: string, column: string, selected: boolean): CellState => cells[cellId(category, row, column)] ?? { selected, busy: false, message: '', visual: false };
  const restoreFocus = (key: string) => requestAnimationFrame(() => controls.current.get(key)?.focus());

  const reload = async (focusKey?: string, notice?: string) => {
    setReloading(true);
    try {
      const data = await deps.reload();
      deps.onReloaded(data);
      setAlert(notice ?? '');
    } catch (error) {
      if (error instanceof ApiError && error.status === 404 && ['PROFILE_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) deps.onGone();
      else if (error instanceof ApiError && error.status === 403 && ['FORBIDDEN', 'PASSWORD_CHANGE_REQUIRED'].includes(error.code)) deps.onForbidden();
      else setAlert(t('qualityElements.errors.generic'));
    } finally {
      setReloading(false);
      if (focusKey) requestAnimationFrame(() => controls.current.get(focusKey)?.focus());
    }
  };

  const changeCell = async (category: string, row: string, column: string, selected: boolean) => {
    const key = cellId(category, row, column);
    const current = cells[key] ?? { selected: !selected, busy: false, message: '', visual: false };
    if (pendingCells.current.has(key)) return;
    pendingCells.current.add(key);
    setAlert('');
    setCells((previous) => ({ ...previous, [key]: { ...current, busy: true, message: t('qualityElements.saving'), visual: false } }));
    try {
      if (selected) await deps.set(deps.client, deps.profile, category, row, column);
      else await deps.remove(deps.client, deps.profile, category, row, column);
      setCells((previous) => ({ ...previous, [key]: { selected, busy: false, message: t(selected ? 'qualityElements.set' : 'qualityElements.removed'), visual: true } }));
      deps.onChanged(category, row, column, selected);
      restoreFocus(key);
      if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        window.setTimeout(() => setCells((previous) => ({ ...previous, [key]: { ...previous[key], visual: false } })), 2000);
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404 && ['PROFILE_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) {
        deps.onGone();
        return;
      }
      if (error instanceof ApiError && error.status === 403 && ['FORBIDDEN', 'PASSWORD_CHANGE_REQUIRED'].includes(error.code)) {
        deps.onForbidden();
        return;
      }
      const notice = error instanceof ApiError && error.status === 409 && error.code === 'QUALITY_ELEMENT_ALREADY_EXISTS'
        ? t('qualityElements.conflicts.alreadyExists')
        : error instanceof ApiError && error.status === 404 && error.code === 'QUALITY_ELEMENT_NOT_FOUND'
          ? t('qualityElements.conflicts.notFound')
          : error instanceof ApiError && error.status === 422 && error.fieldErrors.some(({ code }) => ['CATEGORY_TYPE_UNKNOWN', 'QUALITY_ELEMENT_TYPE_UNKNOWN'].includes(code))
            ? t('qualityElements.conflicts.changed')
            : undefined;
      if (notice) {
        setCells((previous) => { const next = { ...previous }; delete next[key]; return next; });
        await reload(key, notice);
      } else {
        setCells((previous) => ({ ...previous, [key]: { ...current, busy: false, message: t('qualityElements.notChanged'), visual: false } }));
        setAlert(t('qualityElements.errors.generic'));
        restoreFocus(key);
      }
    } finally {
      pendingCells.current.delete(key);
    }
  };

  if (deps.loading || reloading && !deps.data) return <p className="status-loading" role="status">{t('qualityElements.loading')}</p>;
  if (deps.failed || !deps.data) return <div className="quality-matrix__error"><div role="alert">{t('qualityElements.errors.generic')}</div><button className="button button--secondary" type="button" onClick={deps.retry}>{t('qualityElements.retry')}</button></div>;
  if (deps.data.categories.length === 0) return <p role="status">{t('qualityElements.empty.noCategories')}</p>;
  if (deps.data.qualityElementTypes.length === 0) return <p role="status">{t('qualityElements.empty.noTypes')} <button className="button button--secondary" type="button" onClick={deps.onChooseTypes}>{t('profiles.detail.typesTabLabel')}</button></p>;

  const qualityTypes = [...deps.data.qualityElementTypes].sort((a, b) => compareText(a, b, language, { sensitivity: 'base' }));
  return <section className="quality-matrix" aria-label={t('qualityElements.region')}>
    {alert && <p className="quality-matrix__alert" role="alert">{alert}</p>}
    {rowsSorted?.map((category) => <section className="quality-matrix__category" key={category.name}>
      <h2>{category.name}</h2>
      {category.rows.length === 0
        ? <p>{t('qualityElements.empty.noRows')} <Link to={`/my-clients/${encodeURIComponent(deps.client)}/categories/${encodeURIComponent(category.name)}`}>{t('qualityElements.categoryLink', { category: category.name })}</Link></p>
        : <div className="quality-matrix__scroll" tabIndex={0 // NOSONAR typescript:S6845 Tabellen-Scrollbereich muss fuer Tastaturbedienung fokussierbar sein
        } aria-label={t('qualityElements.tableScroll', { category: category.name })}>
          <table className="quality-matrix__table">
            <caption>{t('qualityElements.caption', { category: category.name })}</caption>
            <thead><tr><th scope="col">{t('qualityElements.checkElementType')}</th>{qualityTypes.map((type) => <th scope="col" key={type}>{type}</th>)}</tr></thead>
            <tbody>{category.rows.map((row) => <tr key={row.checkElementType}>
              <th scope="row">{row.checkElementType}{row.unit ? ` (${row.unit})` : ''}</th>
              {qualityTypes.map((type) => {
                const selected = row.selected.includes(type);
                const key = cellId(category.name, row.checkElementType, type);
                const state = stateFor(category.name, row.checkElementType, type, selected);
                return <td key={type} className={state.visual ? 'quality-matrix__cell quality-matrix__cell--set' : 'quality-matrix__cell'} aria-busy={state.busy}>
                  <label className="quality-matrix__label">
                    <span className="quality-matrix__mobile-name">{type}</span>
                    <input ref={(element) => { if (element) controls.current.set(key, element); else controls.current.delete(key); }} type="checkbox" checked={state.selected}
                      aria-label={t('qualityElements.cellName', { category: category.name, row: row.checkElementType, column: type })}
                      onChange={(event) => void changeCell(category.name, row.checkElementType, type, event.target.checked)} />
                    <span className="quality-matrix__result">{state.visual ? state.message : ''}</span>
                    <span className="visually-hidden" aria-live="polite">{state.message}</span>
                  </label>
                </td>;
              })}
            </tr>)}</tbody>
          </table>
        </div>}
    </section>)}
  </section>;
}
