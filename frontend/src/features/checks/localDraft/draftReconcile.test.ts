import { describe, expect, it } from 'vitest';
import type { LocalDraft } from './LocalDraftStore';
import { reconcileDrafts } from './draftReconcile';

const base = { client: 'M', check: 'c', username: 'anna', unit: 'WC 1', item: 'Tür' };
const draft = (kind: LocalDraft['kind'], value: LocalDraft['value'], extra: Partial<LocalDraft> = {}): LocalDraft => {
  const quality = extra.quality ?? (kind === 'rating' ? 'sauber' : undefined);
  return { ...base, kind, value, quality, enteredAt: 1, id: `${base.unit}|${base.item}|${kind}|${quality ?? ''}`, ...extra };
};

describe('reconcileDrafts', () => {
  it('lässt eine Eingabe, die schon genau so wartet, weg (kein zweiter Eintrag)', () => {
    const stored = [draft('rating', 3, { fill: true })];
    const result = reconcileDrafts([draft('rating', 3, { fill: true, enteredAt: 5 })], stored, new Set());
    expect(result.drafts).toEqual([]);
    expect(result.skipped).toHaveLength(1);
  });

  it('übernimmt eine Eingabe mit anderem Wert oder wenn der wartende Eintrag abgelehnt wurde', () => {
    const stored = [draft('rating', 3)];
    expect(reconcileDrafts([draft('rating', 2, { enteredAt: 5 })], stored, new Set()).drafts).toHaveLength(1);
    expect(reconcileDrafts([draft('rating', 3, { enteredAt: 5 })], stored, new Set([stored[0].id])).drafts).toHaveLength(1);
  });

  it('übernimmt dieselbe Zahl, wenn sie neu als "Alles ok" gilt (damit sie künftig der Menge folgt)', () => {
    const stored = [draft('rating', 3)];
    expect(reconcileDrafts([draft('rating', 3, { fill: true, enteredAt: 5 })], stored, new Set()).drafts).toHaveLength(1);
  });

  it('passt wartende "Alles ok"-Werte desselben Prüfmerkmals an eine geänderte Menge an', () => {
    const stored = [
      draft('rating', 3, { quality: 'a', fill: true, enteredAt: 10 }),
      draft('rating', 3, { quality: 'b', fill: true, enteredAt: 11 }),
    ];
    const result = reconcileDrafts([draft('quantity', 2, { enteredAt: 20 })], stored, new Set(), 100);
    expect(result.corrected.map((entry) => [entry.quality, entry.value])).toEqual([['a', 2], ['b', 2]]);
    expect(result.corrected.every((entry) => entry.fill === true && entry.enteredAt >= 100)).toBe(true);
    expect(result.drafts).toHaveLength(3);
  });

  it('lässt ausdrücklich eingegebene Werte, andere Prüfmerkmale und Werte mit schon passender Zahl unberührt', () => {
    const stored = [
      draft('rating', 3, { quality: 'typed' }),
      draft('rating', 3, { quality: 'other-item', fill: true, item: 'Waschbecken', id: 'WC 1|Waschbecken|rating|other-item' }),
      draft('rating', 2, { quality: 'already', fill: true }),
    ];
    const result = reconcileDrafts([draft('quantity', 2)], stored, new Set());
    expect(result.corrected).toEqual([]);
  });

  it('überschreibt keinen Wert, der in derselben Eingabe ohnehin neu gesetzt wird', () => {
    const stored = [draft('rating', 3, { quality: 'a', fill: true })];
    const result = reconcileDrafts([draft('quantity', 2), draft('rating', 1, { quality: 'a' })], stored, new Set());
    expect(result.corrected).toEqual([]);
    expect(result.drafts.map((entry) => entry.kind)).toEqual(['quantity', 'rating']);
  });

  it('korrigiert nichts, wenn die Menge gelöscht oder unverändert ist', () => {
    const stored = [draft('rating', 3, { fill: true }), draft('quantity', 3)];
    expect(reconcileDrafts([draft('quantity', null)], stored, new Set()).corrected).toEqual([]);
    expect(reconcileDrafts([draft('quantity', 3, { enteredAt: 9 })], stored, new Set()).corrected).toEqual([]);
  });

  it('macht einen abgelehnten "Alles ok"-Wert durch die Korrektur wieder sendefähig', () => {
    const stored = [draft('rating', 5, { fill: true })];
    const rejected = new Set([stored[0].id]);
    const result = reconcileDrafts([draft('quantity', 3)], stored, rejected);
    expect(result.corrected[0].value).toBe(3);
  });

  it('versucht einen abgelehnten Wert erneut, wenn die Menge geändert wird (und umgekehrt)', () => {
    const typed = draft('rating', 2, { quality: 'typed' });
    const quantity = draft('quantity', 1);
    expect(reconcileDrafts([draft('quantity', 2, { enteredAt: 9 })], [typed], new Set([typed.id])).retry).toEqual([typed]);
    expect(reconcileDrafts([draft('rating', 1, { quality: 'typed', enteredAt: 9 })], [quantity], new Set([quantity.id])).retry).toEqual([quantity]);
  });

  it('versucht nicht erneut, was nicht abgelehnt ist, ein anderes Prüfmerkmal betrifft oder gleich ersetzt wird', () => {
    const typed = draft('rating', 2, { quality: 'typed' });
    const other = draft('rating', 2, { quality: 'typed', item: 'Waschbecken', id: 'WC 1|Waschbecken|rating|typed' });
    expect(reconcileDrafts([draft('quantity', 2)], [typed], new Set()).retry).toEqual([]);
    expect(reconcileDrafts([draft('quantity', 2)], [other], new Set([other.id])).retry).toEqual([]);
    expect(reconcileDrafts([draft('rating', 3, { quality: 'typed' }), draft('quantity', 3)], [typed], new Set([typed.id])).retry).toEqual([]);
  });
});
