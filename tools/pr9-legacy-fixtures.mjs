import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
const sourceCache = new Map();

export const PR9_LEGACY_COMMITS = Object.freeze({
  release: '62abd35423f52590e18b29d3783dc6de7544b8c3',
  poster: '576cefe30b93160dd96c9ca7df5ffb834b40e997',
  kyoto: 'fd6f82212cf74cc8b3f34a290c1dcda2409781aa',
});

export const PR9_POSTER_PATH = 'prototypes/corridor/poster/poster-data.mjs';
export const PR9_POSTER_STORAGE_KEY = 'bunki.poster.practice.v1';
export const PR9_KNOWN_KANJI_STORAGE_KEY = 'bunki_v10_known_kanji';

/** Read a source blob without materializing or checking out the legacy commit. */
export function readGitSource(commit, path) {
  const key = `${commit}:${path}`;
  if (!sourceCache.has(key)) {
    sourceCache.set(
      key,
      execFileSync('git', ['show', key], {
        cwd: repositoryRoot,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
      }),
    );
  }
  return sourceCache.get(key);
}

/** Inclusive, one-based line range; original line endings remain in the result. */
export function readGitSourceLines(commit, path, first, last) {
  const source = readGitSource(commit, path);
  const lines = source.match(/[^\n]*\n|[^\n]+$/gu) ?? [];
  return lines.slice(first - 1, last).join('');
}

export function posterWriterBlock() {
  return readGitSourceLines(PR9_LEGACY_COMMITS.poster, PR9_POSTER_PATH, 946, 1011);
}

export function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function kyotoKnownKanjiBlock() {
  const fixture = readFileSync(
    new URL('fixtures/pr9-kyoto-known-kanji-fd6f82212.txt', import.meta.url),
    'utf8',
  );
  const beginMarker = '// --- BEGIN VERBATIM SOURCE ---\n';
  const endMarker = '// --- END VERBATIM SOURCE ---';
  const begin = fixture.indexOf(beginMarker);
  const end = fixture.indexOf(endMarker, begin + beginMarker.length);
  if (begin < 0 || end < 0) throw new Error('PR-9 Kyoto fixture markers are missing');
  return fixture.slice(begin + beginMarker.length, end);
}

const POSTER_ENTRY_FIELDS = Object.freeze([
  'v',
  'target',
  'scope',
  'itemVersion',
  'family',
  'mode',
  'firstAttempt',
  'finalAttempt',
  'retries',
  'helpUsed',
  'outcome',
  'timestamp',
]);

/**
 * A deterministic localStorage value for the legacy poster reader. `counts`
 * maps each target to its number of entries. `untargeted` adds entries with no
 * target; `unreadableText` returns malformed JSON instead of a stored shape.
 */
export function posterPracticeSource({
  shape = 'wrapped',
  counts = { 日: 2, 月: 3 },
  untargeted = 0,
  unreadableText = false,
} = {}) {
  if (!['wrapped', 'array'].includes(shape)) throw new Error('Unknown poster storage shape');
  if (unreadableText) return '{"v":1,"entries":[this is not JSON}';
  if (!Number.isSafeInteger(untargeted) || untargeted < 0) {
    throw new Error('Invalid untargeted entry count');
  }
  const entries = [];
  let index = 0;
  for (const [target, count] of Object.entries(counts)) {
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid target entry count');
    for (let entryIndex = 0; entryIndex < count; entryIndex += 1) {
      const entry = {
        v: 1,
        target,
        scope: 'wall',
        itemVersion: 'poster-v7.0',
        family: ['reading', 'writing', 'strokes'][index % 3],
        mode: 'typed-unaided',
        firstAttempt: index % 2 === 0 ? 'match' : 'retry',
        finalAttempt: 'match',
        retries: 0,
        helpUsed: false,
        outcome: 'correct',
        timestamp: 1_767_225_600_000 + index,
      };
      entries.push(entry);
      index += 1;
    }
  }
  for (let entryIndex = 0; entryIndex < untargeted; entryIndex += 1) {
    const entry = {
      v: 1,
      target: 'ignored',
      scope: 'wall',
      itemVersion: 'poster-v7.0',
      family: 'reading',
      mode: 'typed-unaided',
      firstAttempt: 'match',
      finalAttempt: 'match',
      retries: 0,
      helpUsed: false,
      outcome: 'correct',
      timestamp: 1_767_225_600_000 + index,
    };
    delete entry.target;
    entries.push(entry);
    index += 1;
  }
  return JSON.stringify(shape === 'array' ? entries : { v: 1, entries });
}

export function posterEntryFields() {
  return [...POSTER_ENTRY_FIELDS];
}

/** Execute the legacy load and summary functions lifted verbatim from Git. */
export function legacyPosterReader(raw) {
  const block = posterWriterBlock();
  const take = (start, end) => {
    const from = block.indexOf(start);
    const to = block.indexOf(end, from + start.length);
    if (from < 0 || to < 0) throw new Error(`Cannot lift legacy poster source: ${start}`);
    return block.slice(from, to);
  };
  const declarations = take('  const PRACTICE_STORAGE_KEY', '  function loadLocalPractice()');
  const load = take('  function loadLocalPractice()', '  function summarizeLocalPractice()');
  const summarize = take('  function summarizeLocalPractice()', '  function recordLocalPractice(');
  const storage = {
    getItem(key) {
      return key === PR9_POSTER_STORAGE_KEY ? raw : null;
    },
  };
  return new Function(
    'localStorage',
    `${declarations}\n${load}\n${summarize}\nreturn { loadLocalPractice, summarizeLocalPractice };`,
  )(storage);
}

/** Raw known-kanji storage values, including deliberately malformed list members. */
export function knownKanjiSources() {
  const json = (value) => JSON.stringify(value);
  return {
    valid: json(['日', '月', '𠮟', '語\uFE0F']),
    notArray: json({ 0: '日', length: 1 }),
    mixedNumbers: json(['日', 7, '月', null, 42]),
    duplicates: json(['日', '日', '月', '日']),
    wordsAndNonKanji: json(['日本', 'word', 'あ', 'A', '𠮟', '語\uFE0F', '']),
  };
}
