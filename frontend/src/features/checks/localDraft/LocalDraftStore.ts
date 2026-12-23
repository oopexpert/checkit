/** 'ratingReason' ist die Art vor US-F1.1 (Wert = Begruendung oder null) und bleibt lesbar/sendbar; neue Eintraege sind 'ratingNote'. */
export type DraftKind = 'quantity' | 'rating' | 'ratings' | 'reason' | 'ratingReason' | 'ratingNote' | 'unitReason';

export interface RatingNoteValue {
  notRated: boolean;
  comment: string | null;
}

/** Beide Arten der Zeilennotiz (neu 'ratingNote', Altbestand 'ratingReason'). */
export function isRatingNoteKind(kind: DraftKind): boolean {
  return kind === 'ratingNote' || kind === 'ratingReason';
}

export interface LocalDraft {
  id: string;
  client: string;
  check: string;
  username: string;
  unit: string;
  item: string;
  quality?: string;
  kind: DraftKind;
  value: number | null | string | RatingNoteValue | Record<string, number | null>;
  /** "Alles ok": Der Wert folgt der Menge. Eine wartende Eintragung wird bei Mengenaenderung angepasst. */
  fill?: boolean;
  enteredAt: number;
}

export interface LocalDraftStore {
  put(draft: LocalDraft): Promise<void>;
  remove(draft: LocalDraft): Promise<void>;
  removeIfUnchanged(draft: LocalDraft): Promise<boolean>;
  listByCheck(client: string, check: string, username: string): Promise<LocalDraft[]>;
  clearByCheck(client: string, check: string, username: string): Promise<void>;
}

export function draftId(draft: Pick<LocalDraft, 'client' | 'check' | 'username' | 'unit' | 'item' | 'kind' | 'quality'>): string {
  return [draft.client, draft.check, draft.username, draft.unit, draft.item, draft.kind, draft.quality ?? ''].join('|');
}

export class MemoryDraftStore implements LocalDraftStore {
  private readonly drafts = new Map<string, LocalDraft>();

  async put(draft: LocalDraft): Promise<void> { this.drafts.set(draft.id, { ...draft }); }
  async remove(draft: LocalDraft): Promise<void> { this.drafts.delete(draft.id); }
  async removeIfUnchanged(draft: LocalDraft): Promise<boolean> {
    const current = this.drafts.get(draft.id);
    if (!current || current.enteredAt !== draft.enteredAt) return false;
    this.drafts.delete(draft.id);
    return true;
  }
  async listByCheck(client: string, check: string, username: string): Promise<LocalDraft[]> {
    return [...this.drafts.values()].filter((entry) => entry.client === client && entry.check === check && entry.username === username).map((entry) => ({ ...entry }));
  }
  async clearByCheck(client: string, check: string, username: string): Promise<void> {
    for (const [id, entry] of this.drafts) if (entry.client === client && entry.check === check && entry.username === username) this.drafts.delete(id);
  }
}

const DATABASE = 'checkit-local-drafts';
const STORE = 'drafts';

export class IndexedDbDraftStore implements LocalDraftStore {
  private readonly database: Promise<IDBDatabase>;

  constructor(factory: IDBFactory = indexedDB) {
    this.database = new Promise((resolve, reject) => {
      const request = factory.open(DATABASE, 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('ownerCheck', ['client', 'check', 'username'], { unique: false });
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
      request.onblocked = () => reject(new Error('IndexedDB open blocked'));
    });
  }

  async put(draft: LocalDraft): Promise<void> { await this.run('readwrite', (store) => store.put(draft)); }
  async remove(draft: LocalDraft): Promise<void> { await this.run('readwrite', (store) => store.delete(draft.id)); }
  async removeIfUnchanged(draft: LocalDraft): Promise<boolean> {
    const database = await this.database;
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite');
      const objectStore = transaction.objectStore(STORE);
      const request = objectStore.get(draft.id);
      let removed = false;
      request.onsuccess = () => {
        const current = request.result as LocalDraft | undefined;
        if (current?.enteredAt === draft.enteredAt) {
          objectStore.delete(draft.id);
          removed = true;
        }
      };
      transaction.oncomplete = () => resolve(removed);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
    });
  }

  async listByCheck(client: string, check: string, username: string): Promise<LocalDraft[]> {
    const database = await this.database;
    return new Promise((resolve, reject) => {
      const request = database.transaction(STORE).objectStore(STORE).index('ownerCheck').getAll([client, check, username]);
      request.onsuccess = () => resolve(request.result as LocalDraft[]);
      request.onerror = () => reject(request.error);
    });
  }

  async clearByCheck(client: string, check: string, username: string): Promise<void> {
    const entries = await this.listByCheck(client, check, username);
    await Promise.all(entries.map((entry) => this.remove(entry)));
  }

  private async run(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest): Promise<void> {
    const database = await this.database;
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      operation(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
    });
  }
}

export async function createDraftStore(): Promise<LocalDraftStore | undefined> {
  if (typeof indexedDB === 'undefined') return undefined;
  try {
    const store = new IndexedDbDraftStore(indexedDB);
    await store.listByCheck('', '', '');
    return store;
  } catch {
    return undefined;
  }
}
