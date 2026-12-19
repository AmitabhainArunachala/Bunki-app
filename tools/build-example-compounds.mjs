import console from 'node:console';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { compoundExampleMatch } from '../prototypes/corridor/modules/example-compounds.mjs';

const dataBase = new URL('../prototypes/corridor/data/', import.meta.url);
const modulePath = fileURLToPath(
  new URL('../prototypes/corridor/modules/example-compounds.mjs', import.meta.url),
);
const load = (file) => JSON.parse(readFileSync(new URL(file + '.json', dataBase), 'utf8'));

const MARKER_START = '// --- generated compound examples (word -> sentence ids) ---';
const MARKER_END = '// --- end generated compound examples ---';

export function buildCompoundIndex({ dict, index, sentences, sources }) {
  const found = new Map();
  const seen = new Map();
  if (!dict || typeof dict !== 'object' || !Array.isArray(sentences)) return {};
  if (!index || typeof index !== 'object' || Array.isArray(index)) return {};

  for (let id = 0; id < sentences.length; id += 1) {
    const row = sentences[id];
    if (!Array.isArray(row) || row[3]) continue;
    const sourceName = Array.isArray(sources) ? sources[row[2]]?.name : undefined;
    if (sourceName !== 'snow-t15-t23' && sourceName !== 'tanaka-corpus') continue;
    const tokens = row[0];
    if (!Array.isArray(tokens) || tokens.length < 2) continue;

    for (let start = 0; start + 1 < tokens.length; start += 1) {
      const first = tokens[start];
      if (!Array.isArray(first) || typeof first[0] !== 'string') continue;
      let candidate = first[0];
      for (let count = 2; count <= 5 && start + count <= tokens.length; count += 1) {
        const token = tokens[start + count - 1];
        if (!Array.isArray(token) || typeof token[0] !== 'string') break;
        candidate += token[0];
        if (candidate.length > 8) break;
        if (!Object.prototype.hasOwnProperty.call(dict, candidate)) continue;
        if (index?.[candidate]?.length) continue;
        const match = compoundExampleMatch(candidate, dict[candidate], row, sourceName);
        if (!match) continue;
        let lengths = found.get(candidate);
        if (!lengths) {
          lengths = new Map();
          found.set(candidate, lengths);
        }
        let surfaces = seen.get(candidate);
        if (!surfaces) {
          surfaces = new Set();
          seen.set(candidate, surfaces);
        }
        if (surfaces.has(match.native)) continue;
        surfaces.add(match.native);
        lengths.set(id, match.length);
      }
    }
  }

  const entries = {};
  for (const word of [...found.keys()].sort()) {
    const ids = [...found.get(word).entries()]
      .sort((left, right) => {
        const leftBand = left[1] >= 9 && left[1] <= 26 ? 0 : 1;
        const rightBand = right[1] >= 9 && right[1] <= 26 ? 0 : 1;
        return leftBand - rightBand || left[1] - right[1] || left[0] - right[0];
      })
      .slice(0, 6)
      .map(([id]) => id);
    entries[word] = ids;
  }
  return entries;
}

function renderModule(text, entries) {
  const lines = text.split('\n');
  const start = lines.indexOf(MARKER_START);
  const end = lines.indexOf(MARKER_END);
  if (start < 0 || end !== start + 2) {
    throw new Error('example-compounds generator markers are missing or malformed');
  }
  lines[start + 1] = 'const COMPOUND_EXAMPLES = ' + JSON.stringify(entries) + ';';
  return lines.join('\n');
}

function readData() {
  const { words: dict } = load('share_alike/dict');
  const { sharding, sources } = load('proprietary_safe/examples/manifest');
  const shards = (key, count) =>
    Array.from({ length: count }, (_, i) =>
      load('proprietary_safe/examples/' + key + '-' + String(i).padStart(2, '0')),
    );
  const index = Object.assign({}, ...shards('ex', sharding.indexShards));
  const sentences = shards('s', sharding.sentenceShards).flat();
  return { dict, index, sentences, sources };
}

function main() {
  if (process.argv.length > 3 || (process.argv[2] && process.argv[2] !== '--check')) {
    console.error('usage: node tools/build-example-compounds.mjs [--check]');
    process.exitCode = 1;
    return;
  }
  const entries = buildCompoundIndex(readData());
  const current = readFileSync(modulePath, 'utf8');
  const next = renderModule(current, entries);
  if (process.argv[2] === '--check') {
    if (current !== next) {
      console.error('example-compounds map is out of date');
      process.exitCode = 1;
    }
    return;
  }
  writeFileSync(modulePath, next);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
