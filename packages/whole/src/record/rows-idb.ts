/** The list in the browser's database: one row for each note, read by kind and in pages. Not yet run in a browser. */
import type { NoteId } from '../core/types';
import type { Page, PageAsk, Row, RowStore } from './types';

const NOTES = 'notes';
type Stored = Row & { pos: number };

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('note-store-failed'));
  });
}

const bare = ({ key, kind, at, bytes, carrier }: Stored): Row => ({
  key,
  kind,
  at,
  bytes,
  carrier,
});

export function idbRows(factory: IDBFactory, name = 'bunki-notes'): RowStore {
  let opening: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => {
    opening ??= new Promise((resolve, reject) => {
      const request = factory.open(name, 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(NOTES, {
          keyPath: 'pos',
          autoIncrement: true,
        });
        store.createIndex('key', 'key', { unique: true });
        store.createIndex('kind', ['kind', 'pos']);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        // the next note asks again
        opening = null;
        reject(request.error ?? new Error('note-store-failed'));
      };
    });
    return opening;
  };
  const notes = async (mode: IDBTransactionMode): Promise<IDBObjectStore> =>
    (await open()).transaction(NOTES, mode).objectStore(NOTES);

  return {
    async get(key: NoteId) {
      const found = (await done((await notes('readonly')).index('key').get(key))) as
        Stored | undefined;
      return found ? bare(found) : null;
    },
    async add(row) {
      // one transaction: the look and the write can't be parted by another tab
      const store = await notes('readwrite');
      const there = (await done(store.index('key').get(row.key))) as Stored | undefined;
      if (there) return bare(there);
      await done(store.add({ ...row }));
      return row;
    },
    async page(ask: PageAsk): Promise<Page> {
      const store = await notes('readonly');
      const after = ask.after ?? 0;
      const request =
        ask.kind === undefined
          ? store.openCursor(IDBKeyRange.lowerBound(after, true))
          : store
              .index('kind')
              .openCursor(IDBKeyRange.bound([ask.kind, after], [ask.kind, Infinity], true));
      const found: Stored[] = [];
      await new Promise<void>((resolve, reject) => {
        request.onerror = () => reject(request.error ?? new Error('note-store-failed'));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor || found.length >= ask.limit) return resolve();
          found.push(cursor.value as Stored);
          cursor.continue();
        };
      });
      const last = found[found.length - 1];
      return { rows: found.map(bare), next: found.length === ask.limit && last ? last.pos : null };
    },
    async count(kind) {
      const store = await notes('readonly');
      return kind === undefined
        ? done(store.count())
        : done(store.index('kind').count(IDBKeyRange.bound([kind, 0], [kind, Infinity])));
    },
  };
}
