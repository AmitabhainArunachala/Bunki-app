// The two assets are static, unpersonalised parts of the bundled sky.
// A path from a different Japanese edition may number its strokes differently.
const INDEX = 'e3c72316f2ea6a610c75067d3cf65969b0d4f0148e5cebd0881d106eaea66439';
const SOURCE = '435c37c0063fba4180d3cb444ef54cfa2430e71a650a4032cc481ada29627f2b';

import { loadStrokeAtlas } from '../../modules/stroke-player.mjs';

// Digest of the indexed paths, in index order, independent of other keys
// in the shared atlas. The Reader can prime that atlas before the sky.
const PATHS = '62c5930ded0bb88c33066252cd78214099ac957f10251f5ab93d4b23225aed2f';

async function verify(bytes, expected) {
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  if (Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,'0')).join('') !== expected)
    throw Error('Different stroke edition');
}

// Keep the small grouping index separate from the stroke player's original
// paths. Never colour by visual resemblance, a neighbouring star or an alias.
export async function readBrush(load = fetch, atlas = loadStrokeAtlas) {
  const [response, source] = await Promise.all([
    load(new URL('./brush-cuts.json',import.meta.url), {credentials:'omit', mode:'same-origin'}),
    atlas(),
  ]);
  if (!response.ok || !source) throw Error('Unavailable stroke source');
  const bytes = await response.arrayBuffer();
  await verify(bytes, INDEX);
  const index = JSON.parse(new TextDecoder().decode(bytes));
  if (index.v !== 1 || index.strokesSha256 !== SOURCE) throw Error('Incompatible stroke groups');
  // Keep references to the immutable path strings. Do not freeze or
  // reorder the shared stroke player's own arrays.
  const cuts = new Map();
  for (const [letter, [family,count,mask]] of Object.entries(index.cuts)) {
    const strokes = source[letter];
    if (!Array.isArray(strokes) || strokes.length !== count || count > 30 ||
        !Number.isSafeInteger(mask) || mask < 1 || mask >= 2 ** count - 1 ||
        !strokes.every(p => typeof p === 'string')) throw Error('Missing stroke');
    const paths = Object.freeze(strokes.slice());
    cuts.set(letter,Object.freeze({family, paths, mask}));
  }
  const paths = JSON.stringify(Array.from(cuts.values(), c => c.paths));
  await verify(new TextEncoder().encode(paths), PATHS);
  return (letter, family) => {
    const cut = cuts.get(letter);
    return cut && cut.family === family ? cut : null;
  };
}

let cache;
export function skyBrush() {
  if (!cache) cache = readBrush().catch(() => {
    // The next visit may be online. The current visit keeps its normal ink.
    cache = null;
    return null;
  });
  return cache;
}
