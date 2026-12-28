import { ReplicationStoreError } from './errors.ts';
import { assertLocalKey, copyLocalJson } from './json.ts';
import type { LocalDocumentKey } from './port.ts';

/** Bind an explicit selection before starting any asynchronous storage work. */
export function documentKeys(raw: readonly LocalDocumentKey[]): readonly LocalDocumentKey[] {
  const keys = copyLocalJson(raw);
  if (!Array.isArray(keys)) throw new ReplicationStoreError('invalid-request');
  const seen = new Set<string>();
  for (const key of keys as readonly LocalDocumentKey[]) {
    if (!key || typeof key !== 'object' || Array.isArray(key) || Object.keys(key).length !== 2)
      throw new ReplicationStoreError('invalid-request');
    assertLocalKey(key.collection);
    assertLocalKey(key.id);
    const pair = JSON.stringify([key.collection, key.id]);
    if (seen.has(pair)) throw new ReplicationStoreError('invalid-request');
    seen.add(pair);
  }
  return keys as readonly LocalDocumentKey[];
}
