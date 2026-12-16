import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RatingProgress, countReasonedRatings } from './RatingProgress';

const bar = () => screen.getByRole('progressbar', { name: 'Fortschritt' });
const segment = (kind: 'rated' | 'reasoned') => bar().querySelector<HTMLElement>(`.rating-progress__segment--${kind}`);

describe('RatingProgress', () => {
  it('zeigt bewertete und begründet nicht bewertete Anteile getrennt, der Wert zählt beide', () => {
    render(<RatingProgress rated={7} total={10} reasoned={2} label="Fortschritt" />);
    expect(bar()).toHaveAttribute('aria-valuenow', '7');
    expect(bar()).toHaveAttribute('aria-valuemax', '10');
    expect(segment('rated')?.style.width).toBe('50%');
    expect(segment('reasoned')?.style.width).toBe('20%');
  });

  it('lässt den gelben Anteil ohne begründete Bewertungen weg und kommt mit total 0 aus', () => {
    const { rerender } = render(<RatingProgress rated={3} total={4} reasoned={0} label="Fortschritt" />);
    expect(segment('rated')?.style.width).toBe('75%');
    expect(segment('reasoned')).toBeNull();
    rerender(<RatingProgress rated={0} total={0} reasoned={0} label="Fortschritt" />);
    expect(bar()).toHaveAttribute('aria-valuemax', '1');
    expect(segment('rated')).toBeNull();
  });

  it('zählt nur Bewertungen im Zustand REASONED, auch bei ganz ausgeschlossenem Prüfobjekt', () => {
    const rating = (state: 'RATED' | 'REASONED' | 'MISSING') => ({ qualityElementType: 'q', value: null, state });
    const units = [
      { name: 'WC 2', category: '', items: [{ checkElementType: 'Tür', unit: '', defaultQuantity: null, quantity: null, reason: null, ratings: [rating('RATED'), rating('REASONED')] }] },
      { name: 'WC 10', category: '', reason: 'Baustelle', items: [{ checkElementType: 'Tür', unit: '', defaultQuantity: null, quantity: null, reason: null, ratings: [rating('REASONED'), rating('MISSING')] }] },
    ] as Parameters<typeof countReasonedRatings>[0];
    expect(countReasonedRatings(units)).toBe(2);
  });
});
