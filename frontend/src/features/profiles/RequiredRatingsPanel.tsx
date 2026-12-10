import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import type { RequiredRatings } from '../../api/requiredRatings';
import { ErrorNotice } from '../../components/ErrorNotice';
import { formatQuantity } from '../../lib/quantity';

export interface RequiredRatingsPanelDeps {
  data?: RequiredRatings;
  loading: boolean;
  failed: boolean;
  hasQualityElements: boolean;
  retry(): void;
  onChooseElements(): void;
}

export function RequiredRatingsPanel({ deps }: { deps: RequiredRatingsPanelDeps }) {
  const { t } = useTranslation();
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  if (deps.loading) return <p className="status-loading required-ratings__loading" role="status">{t('requiredRatings.loading')}</p>;
  if (deps.failed || !deps.data) return <div className="required-ratings__error"><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={deps.retry}>{t('requiredRatings.retry')}</button></div>;

  const data = deps.data;
  const objectCount = data.groups.length + data.uncoveredUnitsUnderTest.length;
  if (data.total === 0 && !deps.hasQualityElements) return <section className="required-ratings">
    <p>{t('requiredRatings.empty')}</p>
    <button className="button button--secondary" type="button" onClick={deps.onChooseElements}>{t('requiredRatings.chooseElements')}</button>
    {data.uncoveredUnitsUnderTest.length === 0 && <p role="status">{t('requiredRatings.noUnits')}</p>}
    {uncoveredContent(data, translate)}
  </section>;

  return <section className="required-ratings">
    {deps.hasQualityElements && <p className="required-ratings__summary" role="status">{t('requiredRatings.summary', { count: data.total,
      unitCount: translate('requiredRatings.object', { count: objectCount }) })}</p>}
    {data.groups.map((group) => <section className="required-ratings__group" key={group.unitUnderTest}>
      <h2>{group.unitUnderTest}</h2>
      <p className="required-ratings__category">{translate('requiredRatings.category', { category: group.category })}</p>
      <ul>{group.ratings.map((rating, index) => <li key={`${rating.checkElementType}\u0000${rating.qualityElementType}\u0000${index}`}>
        <span>{rating.unit ? translate('requiredRatings.checkElementTypeWithUnit', { name: rating.checkElementType, unit: rating.unit }) : rating.checkElementType}</span>
        <span>{rating.qualityElementType}</span>
        <span className="required-ratings__default-quantity">{rating.defaultQuantity === null
          ? <><span aria-hidden="true">–</span><span className="visually-hidden">{t('requiredRatings.withoutDefaultQuantity')}</span></>
          : translate('requiredRatings.defaultQuantity', { value: formatQuantity(rating.defaultQuantity) })}</span>
      </li>)}</ul>
    </section>)}
    {data.groups.length === 0 && data.uncoveredUnitsUnderTest.length === 0 && <p role="status">{t('requiredRatings.noUnits')}</p>}
    {uncoveredContent(data, translate)}
  </section>;
}

function uncoveredContent(data: RequiredRatings, t: (key: string, options?: Record<string, string | number>) => string) {
  if (data.uncoveredUnitsUnderTest.length > 0) return <section className="required-ratings__uncovered">
    <h2>{t('requiredRatings.uncovered.heading', { count: data.uncoveredUnitsUnderTest.length })}</h2>
    <p>{t('requiredRatings.uncovered.explanation')}</p>
    <ul>{data.uncoveredUnitsUnderTest.map((unit) => <li key={unit.name}>
      <span>{unit.name}</span><span>{t('requiredRatings.category', { category: unit.category })}</span>
    </li>)}</ul>
  </section>;
  if (data.total === 0 && data.groups.length === 0) return null;
  return <p className="required-ratings__covered" role="status">{t('requiredRatings.uncovered.allCovered')}</p>;
}

export function isRequiredRatingsGone(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404 && ['PROFILE_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code);
}

export function isRequiredRatingsForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && ['FORBIDDEN', 'PASSWORD_CHANGE_REQUIRED'].includes(error.code);
}
