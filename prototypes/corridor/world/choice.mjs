import { defaultSkyChoice } from './tier.mjs';

const STORAGE_KEY = 'bunki-live:sky';
const SKY_VALUES = new Set(['0', '1', 'classic', 'still', 'kyoto']);
const KYOTO_VALUES = new Set(['full', 'light', 'still']);
const DIRECTIONS = new Map([
  ['sky', 'v3'],
  ['v3', 'v3'],
  ['sky-star6', 'star6'],
  ['star6', 'star6'],
  ['sky-star7', 'star7'],
  ['star7', 'star7'],
  ['one', 'one'],
]);
const REMOVED_QUERY_KEYS = new Set(['sky', 'kyoto', 'skydir', 'kyoto-probe']);

const result = (owner, choice, want, legacy, source) => ({ owner, choice, want, legacy, source });
const legacyResult = (direction, source) => result('legacy', 'classic', null, direction, source);
const kyotoResult = (choice, want, source) => result('kyoto', choice, want, null, source);
const driftResult = (choice, source) => result('drift', choice, null, null, source);

export function resolveSkyChoice({ search, stored, driven, device, standalone, claimed }) {
  const params = new URLSearchParams(typeof search === 'string' ? search : '');
  const skyValue = params.get('sky');
  const sky = skyValue !== null && SKY_VALUES.has(skyValue) ? skyValue : null;
  const kyotoValue = params.get('kyoto');
  const kyoto = kyotoValue !== null && KYOTO_VALUES.has(kyotoValue) ? kyotoValue : null;
  const rawDirection = params.get('skydir');
  const direction = rawDirection === null ? null : (DIRECTIONS.get(rawDirection.trim()) ?? null);

  if (standalone || claimed) return result('external', null, null, null, 'host');
  if (sky === '0') return driftResult('0', 'address');
  if (sky === '1') return legacyResult(direction ?? (driven ? 'v3' : 'star7'), 'address');
  if (sky === 'still') return kyotoResult('still', 'still', 'address');
  if (sky === 'kyoto') return kyotoResult('kyoto', kyoto ?? 'full', 'address');
  if (sky === null && kyoto !== null) return kyotoResult('kyoto', kyoto, 'address');
  if (driven) return driftResult(null, 'driven');
  if (sky === 'classic') return legacyResult(direction ?? 'star7', 'address');
  if (stored === '0') return driftResult('0', 'storage');
  if (direction !== null) return legacyResult(direction, 'address');
  if (stored === 'classic') return legacyResult('star7', 'storage');
  if (stored === 'still') return kyotoResult('still', 'still', 'storage');
  if (stored === 'kyoto') return kyotoResult('kyoto', 'full', 'storage');

  const fallback = defaultSkyChoice(device);
  return fallback === 'still'
    ? kyotoResult('still', 'auto', 'default')
    : legacyResult('star7', 'default');
}

export function readSkyChoice(storage) {
  try {
    const value = storage.getItem(STORAGE_KEY);
    return value === '0' || value === 'classic' || value === 'still' || value === 'kyoto'
      ? value
      : null;
  } catch {
    return null;
  }
}

export function saveSkyChoice(storage, choice) {
  if (choice !== 'classic' && choice !== 'still' && choice !== 'kyoto') return false;
  try {
    storage.setItem(STORAGE_KEY, choice);
    return storage.getItem(STORAGE_KEY) === choice;
  } catch {
    return false;
  }
}

function decodedKey(segment) {
  const equals = segment.indexOf('=');
  const rawKey = equals === -1 ? segment : segment.slice(0, equals);
  try {
    return decodeURIComponent(rawKey.replace(/\+/g, ' '));
  } catch {
    return rawKey;
  }
}

export function cleanSkyQuery(absoluteURL, visitChoice) {
  const hashIndex = absoluteURL.indexOf('#');
  const hash = hashIndex === -1 ? '' : absoluteURL.slice(hashIndex);
  const withoutHash = hashIndex === -1 ? absoluteURL : absoluteURL.slice(0, hashIndex);
  const queryIndex = withoutHash.indexOf('?');
  const base = queryIndex === -1 ? withoutHash : withoutHash.slice(0, queryIndex);
  const query = queryIndex === -1 ? '' : withoutHash.slice(queryIndex + 1);
  const kept = (query === '' ? [] : query.split('&'))
    .filter(segment => !REMOVED_QUERY_KEYS.has(decodedKey(segment)));

  if (visitChoice === 'classic' || visitChoice === 'still' || visitChoice === 'kyoto') {
    kept.push(`sky=${visitChoice}`);
  }

  const cleanedQuery = kept.join('&');
  return `${base}${cleanedQuery ? `?${cleanedQuery}` : ''}${hash}`;
}
