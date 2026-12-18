// Run both production doors with packaged public reference rows only.
// The modal mount and optional JSON reads are local in-memory substitutes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { corridorDeclarations } from '../../../tools/corridor-declarations.mjs';
import { buildWallKanjiRecord } from '../modules/kanji-sheet.mjs';
import { createLearningLevel, gradesFor } from '../modules/learning-level.mjs';
import { projectWall } from '../sky/level-wall.mjs';
import { strokePaths, wordImpression } from '../living-world/lw-strokes.mjs';
import {
  acceptedReadings, cardIdentity, carrySkyWord, inspectLetter, plainReadingPrompt,
  resolveLivingEntry, resolveSheetWord,
} from '../living-world/lw-data.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const wall = JSON.parse(read('sky/star7/wall.json'));
const { kanji } = JSON.parse(read('data/share_alike/kanji.json'));
const { strokes } = JSON.parse(read('data/share_alike/strokes.json'));
const modal = read('living-world/lw-modal.mjs');
const source = corridorDeclarations('corridor.js', [
  'canonicalSheetDataPromise', 'canonicalPartsGraphPromise', 'hasNonEmptyRecord', 'CANONICAL_SHEET_SPECS',
  'allCanonicalSheetDatasetsLoaded', 'ensureCanonicalSheetData', 'fetchOptionalCanonicalJson', 'rebuildCanonicalIndexes',
  'validatedRadicalSource', 'currentRadicals', 'loadRadicalIndex', 'radicalLocation', 'enterLiving',
  'livingVisitHost', 'livingWorldHost', 'posterHost', 'stepInsideSky', 'lensDoor', 'livingWordDoors',
]).replace("import('./living-world/lw-modal.mjs')", 'modalModule');
function room(available) {
  const D = { kanji, strokes };
  const learningLevel = createLearningLevel();
  assert.ok(learningLevel.choose('N1'));
  const S = { stack: [], view: 'drift' };
  const el = () => ({ dataset: {}, classList: { add() {} }, append() {} });
  const app = runInNewContext(source + '\n({ posterHost, stepInsideSky, lensDoor, livingVisitHost })', {
    D, S, learningLevel, gradesFor, buildWallKanjiRecord, el, tx: (_, en) => en,
    recordEpoch: 0, radicalVisits: {}, loadKanjiStructure() {}, loadReferenceExtra: async () => null,
    skyHomeForVisit: () => null, FLAGSHIP_LIVING: new Set(), document: { querySelector: () => null }, window: {},
    fetch: async url => ({ ok: available && url === 'sky/star7/wall.json', json: async () => wall }),
    modalModule: { openLivingWorld({ text, host, valid }) {
      assert.ok(valid());
      return resolveLivingEntry(text, host);
    } },
  });
  return { D, ...app };
}

function ungraded(e, ch) {
  assert.equal(e.kind, 'kanji');
  assert.equal(e.term, ch);
  assert.equal(e.primaryKanji, ch);
  assert.equal(e.kanjiSpec.char, ch);
  assert.deepEqual(cardIdentity(e), { kind: 'kanji', id: ch });
  assert.deepEqual(acceptedReadings(e), []);
  assert.equal(e.reading, '');
  assert.deepEqual(e.wordSpec.distractors, []);
  assert.deepEqual(plainReadingPrompt(e, {}), { text: ch, proof: null });
}

test('cold N1 Wall and sky visits keep each stroke-only glyph and use its exact dictionary row', async () => {
  const projected = projectWall(wall.wall, 'N1');
  const rows = [['剝', 10, 'はく・ほく', 'へぐ・へずる・むく'], ['𠮟', 5, 'しつ・しち・か', 'しかる']];
  for (const [ch, count, on, kun] of rows) {
    assert.equal(projected.list[projected.at.get(ch)], ch);
    assert.equal(kanji[ch], undefined);
    assert.equal(strokes[ch].length, count);
    for (const route of ['wall', 'sky']) {
      const f = room(true);
      assert.ok(!f.D.wall);
      assert.equal(f.lensDoor(ch, { t: 'kanji', id: ch }).dataset.livingWorld, ch);
      const e = route === 'wall' ? await f.posterHost().openLivingWorld(ch)
        : await f.stepInsideSky({ detail: { kind: 'kanji', stage: 'deeper', char: ch }, composedPath: () => [] });
      assert.ok(f.D.wall === wall);
      assert.equal(f.livingVisitHost().getKanji(ch), null);
      ungraded(e, ch);
      assert.equal(e.kanjiSpec.strokes, strokes[ch]);
      assert.equal(e.kanjiSpec.onyomi, on);
      assert.equal(e.kanjiSpec.kunyomi, kun);
      assert.equal(e.meaning, wall.info[ch][2]);
      assert.equal(kanji[ch], undefined);
    }
  }
});

test('missing Wall still preserves real strokes and cannot borrow a different form or a word reading', async () => {
  for (const [ch, other] of [['剝', '剥'], ['𠮟', '叱']]) {
    const f = room(false);
    f.D.dict = { [ch]: { r: 'かり', m: 'unselected lexeme' } };
    const e = await f.posterHost().openLivingWorld(ch);
    assert.ok(!f.D.wall);
    ungraded(e, ch);
    assert.equal(e.kanjiSpec.strokes, strokes[ch]);
    assert.equal(e.meaning, '');
    assert.equal(e.kanjiSpec.onyomi, '—');
    const wrong = { ...f.livingVisitHost(), getKanjiDisplay: () => kanji[other] };
    assert.deepEqual(resolveLivingEntry(ch, wrong), e);
  }
});

const host = {
  getKanji: ch => kanji[ch],
  getStrokes: ch => strokes[ch],
  getKanjiDisplay: ch => buildWallKanjiRecord(ch, { wallData: wall }),
};

test('every installed character keeps its identity across both gaps in the indexes', () => {
  const all = new Set([...Object.keys(kanji), ...Object.keys(strokes), ...wall.wall.chars]);
  let diagramsOnly = 0, recordsOnly = 0, printedOnly = 0;
  for (const ch of all) {
    const e = resolveLivingEntry(ch, host);
    assert.equal(e.kind, 'kanji', ch);
    assert.equal(e.kanjiSpec.char, ch);
    if (e.tier !== 1) continue; // Authored scenes have their own whole-word prompts.
    assert.deepEqual(cardIdentity(e), { kind: 'kanji', id: ch });
    assert.deepEqual(e.kanjiSpec.strokes, strokePaths(strokes[ch]));
    if (!kanji[ch]) {
      ungraded(e, ch);
      if (strokes[ch]) diagramsOnly++;
      else printedOnly++;
    } else if (!strokes[ch]) {
      recordsOnly++;
      const plain = resolveLivingEntry(ch, { getKanji: host.getKanji });
      assert.deepEqual(acceptedReadings(e), acceptedReadings(plain), ch);
      assert.equal(e.meaning, plain.meaning, ch);
    }
  }
  assert.ok(diagramsOnly > 0 && printedOnly > 0 && recordsOnly > 0);
});

test('a missing or invalid path leaves ordinary print and no unsupported stroke instruction', () => {
  for (const bad of [undefined, [], {}, ['broken'], ['M0 0h1', '<path>']]) {
    const stripped = { ...host, getStrokes: () => bad };
    for (const ch of ['剝', '𠮟', '剥', '叱', '丐']) {
      const e = resolveLivingEntry(ch, stripped);
      assert.deepEqual(e.kanjiSpec.strokes, []);
      assert.equal(wordImpression(e.kanjiSpec.strokes), null);
      assert.doesNotMatch(e.kanjiSpec.story, /trace/i);
      assert.deepEqual(acceptedReadings(e), acceptedReadings(resolveLivingEntry(ch, host)));
      if (!kanji[ch]) ungraded(e, ch);
    }
  }
  for (const ch of ['𠮟', '神', '𠀀']) {
    const bare = resolveLivingEntry(ch, {});
    ungraded(bare, ch);
    assert.deepEqual(bare.kanjiSpec.strokes, []);
    assert.equal(bare.meaning, '');
  }
  for (const text of ['あ', '々']) {
    assert.equal(resolveLivingEntry(text, { getStrokes: () => strokes['𠮟'] }).kind, 'word');
  }
});

test('only a complete matching index can name a displayed character’s dictionary radical', () => {
  const form = { char: '剝', number: 18, glyph: '刀' };
  const indexed = { complete: true, coverage: { matchedFacts: true }, forKanji: () => form };
  const visit = table => resolveLivingEntry('剝', { ...host, radicalIndex: () => table });
  const seen = visit(indexed);
  ungraded(seen, '剝');
  assert.equal(seen.radical.char, '刀');
  for (const change of [{ complete: false }, { coverage: { matchedFacts: false } },
    { forKanji: () => ({ ...form, char: '剥' }) }]) {
    assert.equal(visit({ ...indexed, ...change }).radical.char, '');
  }
});

test('an explicitly chosen word keeps its reading, exact slots and card while changing the inspected glyph', () => {
  for (const term of ['学', '𠮟責']) {
    const word = { id: term, term, reading: term === '学' ? 'がく' : 'しっせき',
      meaning: 'fixture choice', identity: { kind: 'seq' } };
    const lexical = resolveSheetWord(term, word, host);
    const entry = carrySkyWord(lexical, { term, reading: word.reading, letters: [...term], origin: [...term][0] }, host, word);
    assert.equal(entry.primaryKanji, [...term][0]);
    if (term === '𠮟責') {
      const next = inspectLetter(entry, '責', host);
      assert.equal(next.primaryKanji, '責');
      assert.equal(next.wordSpec.slotBefore, '𠮟');
      assert.deepEqual(inspectLetter(next, '𠮟', host), entry);
    }
    assert.deepEqual(cardIdentity(entry), { kind: 'word', id: term });
    assert.deepEqual(acceptedReadings(entry), [word.reading]);
    assert.equal(entry.meaning, word.meaning);
    assert.equal(entry.sheetWord, word);
  }
});

test('printed readings stay out of voice guesses, grading and the real report gate', async () => {
  const judge = modal.match(/^  const isJudged = .*;$/m)[0];
  const report = modal.match(/^  async function reportToRealBunkiFsrs\(\) \{[^]*?^  \}/m)[0];
  const audio = modal.match(/^    const lookOnly = [^]*?^    \}/m)[0];
  const printed = modal.match(/^      const printed = !judged[^]*?no confirmed reading[^]*?;/m)[0];
  for (const ch of ['剝', '𠮟']) {
    const cur = resolveLivingEntry(ch, host);
    const buttons = {}, fb = {};
    const $ = selector => buttons[selector] ||= { classList: { toggle() {} } };
    const script = [judge, audio, 'const judged = isJudged();', printed, report, 'reportToRealBunkiFsrs()'].join('\n');
    const outcome = await runInNewContext(script, {
      cur, k: cur.kanjiSpec, acceptedReadings, $, tx: (_, en) => en, el: () => fb,
      s3Solved: true, window: { __KAIRO_HOOKS__: { report() { assert.fail('no credit for a printed reading'); } } },
    });
    assert.ok(fb.textContent.includes(cur.kanjiSpec.kunyomi));
    assert.equal(outcome.write, false);
    assert.equal(outcome.reason, 'not-judged');
    for (const name of ['voice', 'voice-kanji', 's3-ear', 's2-hear']) {
      assert.equal(buttons['[data-act="' + name + '"]'].disabled, true);
    }
    runInNewContext(judge + '\n' + audio, { cur: resolveLivingEntry('学', host), acceptedReadings, $ });
    assert.ok(Object.values(buttons).every(button => !button.disabled));
  }
});
