import type { LocalDraft } from './LocalDraftStore';

const sameValue = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export interface ReconcileResult {
  /** Einzutragende Entwuerfe: neue Eingaben ohne Dubletten plus korrigierte wartende "Alles ok"-Eintraege. */
  drafts: LocalDraft[];
  /** Eingaben, die schon genau so in der Warteschlange stehen und deshalb keinen neuen Eintrag bekommen. */
  skipped: LocalDraft[];
  /** Wartende "Alles ok"-Eintraege, deren Wert wegen einer geaenderten Menge angepasst wurde. */
  corrected: LocalDraft[];
  /** Zuvor abgelehnte Eintraege, die durch die neue Eingabe wieder zutreffen koennen und deshalb erneut gesendet werden. */
  retry: LocalDraft[];
}

/**
 * Stimmt neue Eingaben mit der Warteschlange der noch nicht gesendeten Entwuerfe ab:
 * - Dubletten: Steht derselbe Wert fuer dasselbe Feld schon wartend (und ist nicht abgelehnt), entsteht kein weiterer Eintrag.
 * - Mengenaenderung: Wartende "Alles ok"-Werte (fill) desselben Pruefmerkmals folgen der neuen Menge. Abgelehnte werden dadurch wieder
 *   sendefaehig. Ausdruecklich eingegebene Werte bleiben unveraendert.
 * - Neuer Versuch: Eine geaenderte Menge macht abgelehnte Bewertungen desselben Pruefmerkmals wieder sendefaehig (Wert ueber der alten Menge),
 *   ein geaenderter Wert eine abgelehnte Menge (Menge unter den erfassten Werten). Trifft die Ablehnung weiter zu, entsteht sie neu mit
 *   passender Meldung; trifft sie nicht mehr zu, entfaellt die Meldung.
 * Gleiche Kennung (Feld) wird beim Speichern ohnehin ersetzt, der juengste Stand gewinnt.
 */
export function reconcileDrafts(incoming: LocalDraft[], stored: LocalDraft[], rejectedIds: ReadonlySet<string>, now = Date.now()): ReconcileResult {
  const storedById = new Map(stored.map((entry) => [entry.id, entry]));
  const skipped: LocalDraft[] = [];
  const kept: LocalDraft[] = [];
  for (const draft of incoming) {
    const prior = storedById.get(draft.id);
    const identical = prior !== undefined && !rejectedIds.has(prior.id) && sameValue(prior.value, draft.value) && Boolean(prior.fill) === Boolean(draft.fill);
    (identical ? skipped : kept).push(draft);
  }
  const incomingIds = new Set(incoming.map((draft) => draft.id));
  const corrected: LocalDraft[] = [];
  for (const quantity of kept) {
    if (quantity.kind !== 'quantity' || typeof quantity.value !== 'number') continue;
    for (const entry of stored) {
      if (entry.kind === 'rating' && entry.fill && entry.unit === quantity.unit && entry.item === quantity.item
        && !incomingIds.has(entry.id) && entry.value !== quantity.value) {
        corrected.push({ ...entry, value: quantity.value, enteredAt: Math.max(now, entry.enteredAt + 1) });
      }
    }
  }
  const retry: LocalDraft[] = [];
  const replacedIds = new Set([...incomingIds, ...corrected.map((entry) => entry.id)]);
  for (const entry of stored) {
    if (!rejectedIds.has(entry.id) || replacedIds.has(entry.id)) continue;
    const related = kept.some((draft) => draft.unit === entry.unit && draft.item === entry.item
      && ((draft.kind === 'quantity' && entry.kind === 'rating') || (draft.kind === 'rating' && entry.kind === 'quantity')));
    if (related) retry.push(entry);
  }
  return { drafts: [...kept, ...corrected], skipped, corrected, retry };
}
