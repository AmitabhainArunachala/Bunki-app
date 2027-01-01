/** The owner's sixteen musts, locked (2026-12-22: "it has all the must-haves, so that all needs to be woven in and locked
 * in, and then we can iterate and refine from there").
 *
 * Each must below is quoted from the owner's own list and is held twice: by direct checks here, which need no browser and
 * run in `next / core` with every pull request, and by the fuller test files named beside it, which must stay in the
 * folder that gate runs. A change that undoes a must fails under that must's own name. What is not met yet is written as
 * a `todo` under its must, so the list always says plainly what is still open. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { setTimeout as pause } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { wordNotesText } from '../scripts/build-word-notes.mjs';
import { spokenText } from '../prototypes/corridor/modules/voice-seam.mjs';
import { JLPT_LEVELS } from '../prototypes/corridor/poster/poster-data.mjs';
import { readAuthoredCorridor } from '../prototypes/corridor/tools/authored-corridor-source.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { fakeDocument } from './support/fake-dom.mjs';
import { reviewCard } from './support/review-card.mjs';
import { voicePage } from './support/voice-layer-page.mjs';

const CORRIDOR = new URL('../prototypes/corridor/', import.meta.url);
const source = (path) => readFileSync(new URL(path, CORRIDOR), 'utf8');
const json = (path) => JSON.parse(source(path));
const app = source('corridor.js');
const voiceLayer = source('modules/voice-layer.mjs');
const player = source('decks/player/mount.js');
const frame = source('decks/player/shared-frame.mjs');

/** the body of one top-level function, cut at the brace that closes it at the start of a line */
function body(text, name) {
  const at = text.search(new RegExp(`^(?: {2})?(?:async )?function ${name}\\(`, 'mu'));
  if (at < 0) throw new Error(`${name} is gone`);
  const indent = text[at] === ' ' ? '  ' : '';
  return text.slice(at, text.indexOf(`\n${indent}}\n`, at) + indent.length + 2);
}
/** the fuller tests of a must, which the merge gate must keep running */
const guardedBy = (...files) =>
  it('its fuller tests are in the folder the merge gate runs', () => {
    for (const file of files) expect(existsSync(new URL(file, import.meta.url)), file).toBe(true);
  });
const voiceRules = new Set(
  [...voiceLayer.matchAll(/\{ id: '([a-z-]+)', find: /gu)].map((m) => m[1]),
);
const DECKS = ['n1', 'n2', 'senmon', 'kotoba-master', 'kotoba-mcd', 'kotoba-mine'];
const deckCards = DECKS.flatMap((id) =>
  json(`decks/${id}/deck.json`).words.flatMap((word) =>
    word.cards.map((card) => ({ id, word, card })),
  ),
);

describe('M1 · every article can be heard: a recording, or speech made on demand when tapped', () => {
  guardedBy(
    'voice-every-surface.test.mjs',
    'reader-pocket.test.mjs',
    'reader-approved-narration.test.mjs',
  );
  it('the reader and every other kind of article have a listen control', () => {
    expect(app).toMatch(/buildListenRow\(/u);
    for (const id of ['publisher-body', 'source-body', 'airead-body'])
      expect(voiceRules, id).toContain(id);
  });
});

describe('M2 · every other surface speaks too: every card side, word page, example sentence, grammar point and tutor reply', () => {
  guardedBy('voice-every-surface.test.mjs', 'read-selection.test.mjs');
  it('each kind of surface keeps its speaker', () => {
    for (const id of [
      'entry-headword',
      'kanji-reading',
      'example',
      'phrase',
      'review-front-passage',
      'review-question',
      'lesson-word',
      'lesson-sentence',
      'context-front',
      'context-back',
      'card-example',
      'box-sentence',
      'quoted-sentence',
      'tutor-turn',
      'coach',
      'speak-line',
    ])
      expect(voiceRules, id).toContain(id);
  });
});

describe('M3 · the speaker reads the whole passage or the whole card side (front included), and the button is always there', () => {
  guardedBy('voice-front-no-leak.test.mjs', 'deck-front-whole.test.mjs');
  it('the rules that read a front read all of it', () => {
    for (const id of ['review-front-passage', 'review-question', 'context-front', 'context-back']) {
      const at = voiceLayer.indexOf(`{ id: '${id}', find: `);
      expect(voiceLayer.slice(at, at + 260), id).toMatch(
        /appOnly: true, whole: true, onCard: true/u,
      );
    }
  });
});

describe('M4 · the Study Room is Nihongo Study’s exact engine and content, on the latest build; one study record across both apps', () => {
  guardedBy('shared-study-release.test.mjs', 'shared-study.test.mjs');
  it('the engine in the tree is the release it names', () => {
    const pin = JSON.parse(
      readFileSync(new URL('../scripts/shared-study-pin.json', import.meta.url), 'utf8'),
    );
    const release = JSON.parse(
      readFileSync(new URL('../scripts/shared-study-release.json', import.meta.url), 'utf8'),
    );
    expect(pin.sourceCommit).toBe(release.commit);
    expect(pin.closureSha256).toBe(release.closureSha256);
  });
  it.todo(
    'one study record: after a rehearsal on a test learner, with a backup and an undo (the owner, 2026-12-22)',
  );
});

describe('M5 · no update ever loses or resets study progress', () => {
  guardedBy('ledger-upgrade.test.mjs', 'context-deck-ledger.test.mjs', 'aged-grade.test.mjs');
  it('no deck writes a ledger it could not read over the old one', () => {
    expect(player).toMatch(/quarantine/u);
    expect(source('decks/context-dense/mount.js')).toMatch(/quarantineKey/u);
  });
});

describe('M6 · speed: a grade moves straight to the next card with no second click; a tapped word becomes a card in 5 seconds', () => {
  guardedBy('deck-choice-advance.test.mjs', 'aged-grade.test.mjs', 'card-and-level.test.mjs');
  it('a grade waits on no timer before the next card', () => {
    expect(body(app, 'advanceReviewSession')).not.toMatch(/setTimeout/u);
  });
  it('a word an article writes in katakana can be saved, though the article gives its reading in hiragana', () => {
    const rows = new Map(
      json('data/share_alike/dict-v2/index.json').entries.map((row) => [String(row[0]), row]),
    );
    const { snapshot, cue } = vm.runInNewContext(
      [
        corridorDeclarations('corridor.js', [
          'KATA_TO_HIRA_OFFSET',
          'kataToHira',
          'KANA_VOWEL_ROWS',
          'kanaReadingKey',
          'entryKanaIndex',
          'nonEmptyString',
          'nonBlankMeanings',
          'plainRecord',
          'WRITTEN_GLOSS_INDEX',
          'writtenGlosses',
          'readerReadingFits',
          'readerSummaryFor',
          'dictionaryReadingSummaries',
          'wordSelection',
          'explicitWordSnapshot',
        ]),
        corridorDeclarations('modules/host.mjs', ['owns']),
        corridorDeclarations('modules/word-entry.mjs', ['entryCueReading']),
        ';({ snapshot: explicitWordSnapshot, cue: entryCueReading })',
      ].join('\n'),
      {
        D: {},
        wordStudied: () => false,
        dictionaryRowBySeq: (seq) => rows.get(String(seq)),
      },
    );
    const door = (id, seq, reading) => ({ t: 'word', id, seq, reading });
    for (const [word, seq, read] of [
      ['サル', '1177390', 'さる'],
      ['アリ', '1225940', 'あり'],
      ['ヒグマ', '2059770', 'ひぐま'],
      ['トドマツ', '2197060', 'とどまつ'],
    ]) {
      expect(snapshot(door(word, seq, read), {}), word).toMatchObject({ seq, r: word });
      // the full entry reads the word as it is written: both doors stand for one card
      expect(cue(door(word, seq, read)), word).toBe(cue(door(word, seq, word)));
    }
    // a reading the entry does not give, or gives only to another spelling, still saves nothing
    expect(snapshot(door('サル', '1177390', 'あり'), {})).toBeNull();
    expect(snapshot(door('産', '2036160', 'ウブ'), {})).toBeNull();
    expect(snapshot(door('産', '2036160', 'うぶ'), {})).toMatchObject({ r: 'うぶ' });
  });
  it.todo(
    'the next card’s sound is ready before it is asked for: it can make a paid recording nobody plays, so the owner decides',
  );
});

describe('M7 · once play is pressed, only Pause stops it', () => {
  guardedBy('voice-every-surface.test.mjs', 'reader-pocket-seam.test.mjs');
  it('moving between a word, its kanji and its sentence does not stop the article', () => {
    expect(body(source('modules/return.mjs'), 'retireScaleTransients')).not.toMatch(
      /\bstopReadAloud\(\)/u,
    );
  });
});

describe('M8 · sync is one button; by itself only every 15 minutes, on the button, and on close', () => {
  guardedBy('shared-study-sync-lifecycle.test.mjs', 'shared-study-paired-host.test.mjs');
  it('the timer is fifteen minutes and a saved answer starts no sync', () => {
    const sync = source('shared-study-sync.mjs');
    expect(sync).toMatch(/MAINTENANCE_INTERVAL_MS = 15 \* 60 \* 1000;/u);
    expect(sync).toMatch(/syncOnWrite = false,/u);
    expect(source('shared-study-paired-host.mjs')).not.toMatch(/syncOnWrite/u);
  });
  it.todo(
    'one button in the Mac app too: Settings there can show a second one for notes and bookmarks',
  );
});

describe('M9 · everything works on both the Mac and the iPhone', () => {
  guardedBy('touch-targets.test.mjs', 'shared-study-viewport.test.mjs');
  it('the page fills an iPhone and keeps clear of its edges', () => {
    expect(source('index.html')).toMatch(/viewport-fit=cover/u);
    expect(source('corridor.css')).toMatch(/env\(safe-area-inset-bottom/u);
  });
  it.todo('the learner walk in the iPhone’s own browser engine, in the merge gate');
});

describe('M10 · the level slider changes the whole app: the universe, the Wall, the articles, the tests', () => {
  guardedBy('card-and-level.test.mjs', 'today-word-pick.test.mjs');
  const wall = source('poster/poster-app.mjs');
  const open = (level, state) => {
    vm.runInNewContext(`${body(wall, 'followLevel')};followLevel()`, {
      JLPT_LEVELS,
      state,
      host: { learnerLevel: () => level },
      syncCompatFilter() {},
    });
    return state;
  };
  it('the Wall opens lit at the chosen level, with every kanji in its place', () => {
    for (const { id } of JLPT_LEVELS) {
      const state = open(id, { filters: [], filterMode: 'isolate' });
      expect(state.filters.map(({ type, value }) => [type, value])).toEqual([['jlpt', id]]);
      expect(state.filterMode).toBe('highlight');
    }
  });
  it('a filter the learner cleared on the Wall stays cleared until the level moves again', () => {
    const state = open('N3', { filters: [], filterMode: 'isolate' });
    state.filters = [];
    expect(open('N3', state).filters).toEqual([]);
    expect(open('N2', state).filters.map((one) => one.value)).toEqual(['N2']);
    expect(open(null, { filters: [], filterMode: 'isolate' }).filters).toEqual([]);
  });
  it('the app hands the Wall its level, and the Wall asks for it each time it opens', () => {
    expect(body(app, 'posterHost')).toMatch(/^\s+learnerLevel,/mu);
    expect(body(wall, 'open')).toMatch(/else followLevel\(\);/u);
  });
  it.todo(
    'the star sky’s own two walls light up at the level too (the sky is being reworked in #193)',
  );
});

describe('M11 · every card back carries the whole front in English, furigana, an explanation, and English and Japanese definitions', () => {
  guardedBy('kotoba-player-front.test.mjs');
  const notes = new Map(
    json('decks/word-notes.json').rows.map((row) => [`${row[0]}|${row[1]}`, row]),
  );
  it('the words’ explanations are the Study Room’s own, up to date', () => {
    expect(source('decks/word-notes.json')).toBe(wordNotesText());
  });
  it('every deck card has the English of its whole front and both definitions', () => {
    const missing = deckCards
      .filter(({ word, card }) => !card.en || !word.meaning || !word.defJa)
      .map(({ card }) => card.id);
    expect(missing).toEqual([]);
  });
  it('the back shows all of that English, not only the asked sentence', () => {
    expect(body(player, 'passageEnglish')).toMatch(/const whole = card\.en \|\| card\.enTarget;/u);
    expect(body(player, 'answerBlock')).toMatch(/passageEnglish\(card\)/u);
  });
  it('every deck card has an explanation', () => {
    const bare = deckCards
      .filter(
        ({ word, card }) =>
          !word.tip && !card.tipJa && !notes.get(`${word.term}|${word.reading}`)?.[3],
      )
      .map(({ word }) => word.term);
    expect([...new Set(bare)]).toEqual([]);
  });
  it('every context card has its whole paragraph in English', () => {
    const { cards } = json('decks/context-dense/deck.json');
    const english = json('decks/context-dense/english.json').cards;
    expect(Object.keys(english)).toEqual(cards.map((card) => card.id));
    for (const card of cards)
      expect(english[card.id].length, card.id).toBeGreaterThan(card.sentences.join('').length / 2);
  });
  it('every context card has an explanation: its own, or the one all decks share', () => {
    const bare = json('decks/context-dense/deck.json').cards.filter(
      (card) => !card.note && !notes.get(`${card.target}|${card.reading}`)?.[3],
    );
    expect(bare.map((card) => card.target)).toEqual([]);
  });
  it('every context card has a reading over every kanji of its paragraph, with the mended readings in it', () => {
    const { cards } = json('decks/context-dense/deck.json');
    const { cards: ruby } = json('decks/context-dense/ruby.json');
    const { rules } = json('decks/context-dense/readings.json');
    expect(Object.keys(ruby)).toEqual(cards.map((card) => card.id));
    for (const card of cards) {
      const text = card.sentences.join('');
      expect(ruby[card.id].map(([part]) => part).join(''), card.id).toBe(text);
      const bare = ruby[card.id].filter(
        ([part, reading]) => /\p{Script=Han}/u.test(part) && !reading,
      );
      expect(bare, card.id).toEqual([]);
      for (const { at, reading } of rules) {
        const [before, part, after] = at.split(/[【】]/u);
        const start = text.indexOf(before + part + after);
        if (start < 0) continue;
        let offset = 0;
        const piece = ruby[card.id].find(([one]) => (offset += one.length) > start + before.length);
        expect(piece[1].replaceAll('|', ''), `${card.id}: ${at}`).toContain(
          reading.replaceAll('|', ''),
        );
      }
    }
  });
  it('a saved word’s back asks for its sentence’s English, its Japanese definition and its explanation', () => {
    const review = body(app, 'renderReview');
    expect(review).toMatch(/if \(rv\.revealed\) appendReviewEnglish\(face, cloze\);/u);
    expect(review).toMatch(
      /if \(item\.t === 'word'\) appendReviewNotes\(face, item, backc\.reading\);/u,
    );
  });
  const text = ({ tokens }) => tokens.map((token) => token.s).join('');
  it('a word asked inside a bank sentence turns over with that sentence’s English', async () => {
    const card = await reviewCard({ word: '助け', reading: 'たすけ' });
    const asked = text(card.S.review.clozeSnapshot);
    const { en } = card.examples().find((example) => text(example) === asked);
    expect(card.find('.review-cloze').textContent).toBe(asked.replace('助け', '＿＿＿'));
    expect(card.find('.review-english')).toBeNull();
    card.turn();
    expect(card.find('.review-cloze').textContent).toBe(asked);
    expect(en).toMatch(/[a-z]{3}/u);
    expect(card.find('.review-english').textContent).toBe(en);
    expect(card.find('.review-english').hidden).toBe(false);
  });
  it('a word asked inside its article turns over with the article’s English for that sentence', async () => {
    const tokens = [
      { s: '雨', b: '雨', r: 'あめ', c: true },
      { s: 'だ', b: 'だ', r: 'だ' },
      { s: '。', b: '。', r: '' },
      { s: '助け', b: '助け', r: 'たすけ', c: true },
      { s: '。', b: '。', r: '' },
    ];
    const english = [
      [0, 3, 'It is raining.'],
      [3, 5, 'Help.'],
    ];
    const card = await reviewCard({
      word: '助け',
      reading: 'たすけ',
      passages: [{ id: 'rain', file: 'rain.json', tokens, english }],
      saved: { passage: 'rain', start: 3, tokens: tokens.slice(3) },
    });
    card.turn();
    expect(card.find('.review-english').textContent).toBe('Help.');
    expect(card.find('.review-english').hidden).toBe(false);
  });
  it('English that could not be fetched is asked for again on the card, and pressing that is no answer', async () => {
    const tokens = [
      { s: '助け', b: '助け', r: 'たすけ', c: true },
      { s: '。', b: '。', r: '' },
    ];
    let line = 'down';
    const card = await reviewCard({
      word: '助け',
      reading: 'たすけ',
      passages: [{ id: 'rain', file: 'rain.json', tokens }],
      saved: { passage: 'rain', start: 0, tokens },
      articleFile: async () => {
        if (line === 'down') throw new Error('offline');
        return { ok: true, json: async () => ({ rows: [[0, 2, 'Help.']] }) };
      },
    });
    const settled = () => pause(5);
    const again = () => card.find('.review-english').querySelector('button');
    card.turn();
    await settled();
    expect(card.find('.review-english').hidden).toBe(false);
    expect(again().textContent).toBe('Retry English');
    card.touch(again(), 380, 60);
    expect(again().textContent).toBe('Loading English…');
    await settled();
    expect(again().textContent).toBe('English didn’t load. Try again');
    line = 'up';
    card.touch(again(), 380, 60);
    await settled();
    expect(card.find('.review-english').textContent).toBe('Help.');
    expect(card.answers).toEqual([]);
  });
  it('an explanation is marked with its own language, also when Japanese stands near its start', async () => {
    for (const [word, reading, lang] of [
      ['一向', 'いっこう', 'en'],
      ['交渉', 'こうしょう', 'ja'],
      ['座標', 'ざひょう', 'ja'],
    ]) {
      const card = await reviewCard({ word, reading });
      card.turn();
      await card.notes();
      expect(card.find('.review-note').lang, word).toBe(lang);
    }
  });
  const point = { id: 'niyoruto', p: '〜によると', lv: 'N3', form: '名詞 + によると' };
  const both = {
    ...point,
    mEn: 'according to',
    mJa: '情報の出どころを示す',
    note: 'Marks the source of reported information.',
    ex: [{ ja: '天気予報によると、雨だ。', en: 'According to the forecast, it will rain.' }],
  };
  it('a saved grammar point turns over with both definitions, its example in English and its explanation', async () => {
    for (const english of [true, false]) {
      const card = await reviewCard({ kind: 'grammar', word: point.id, grammars: [both], english });
      expect(card.find('.review-notes')).toBeNull();
      card.turn();
      const back = card.find('.review-face').textContent;
      for (const line of [both.mEn, both.mJa, both.ex[0].en, both.note])
        expect(back.split(line).length, line).toBe(2);
      expect(card.find('.review-note').lang).toBe('en');
      expect(card.find(english ? '.review-def-ja' : '.review-english').lang).toBe(
        english ? 'ja' : 'en',
      );
    }
  });
  it.each([true, false])(
    'finds every saved grammar card by either meaning, never by its example (English shown %s)',
    async (english) => {
      const { fakeDocument: makeDocument } = await import('./support/fake-dom.mjs');
      const notes = 'modules/grammar-notes.mjs';
      const browse = [
        corridorDeclarations('modules/save-places.mjs', ['savedCards']),
        corridorDeclarations('corridor.js', [
          'GRAMMAR',
          'finiteNumber',
          'BROWSE_FILTERS',
          'BROWSE_SORTS',
          'renderBrowse',
        ]),
        existsSync(new URL(notes, CORRIDOR)) ? corridorDeclarations(notes, ['GRAMMAR_NOTES']) : '',
        corridorDeclarations('modules/learner.mjs', ['mergeGrammar']),
        corridorDeclarations('modules/worlds.mjs', ['GRAMMARS']),
        corridorDeclarations('modules/study-host.mjs', ['reviewBack']),
        'D.grammar = mergeGrammar(entries); renderBrowse',
      ].join('\n');
      const { doc, el } = makeDocument();
      const D = {};
      const S = { srs: {}, suspended: {} };
      const render = vm.runInNewContext(browse, {
        D,
        S,
        entries: json('data/original/grammar-v11.json').entries,
        document: doc,
        el: (tag, name, text) => el(tag, name || '', text ?? ''),
        biLabel: (tag, name, ja) => el(tag, name, ja),
        withEn: (node) => node,
        bi: () => english,
        tx: (ja, en) => (english ? en : ja),
        srsKey: (kind, id) => `${kind}:${id}`,
        scheduler: {},
        todayQueue: () => ({ order: [] }),
        srsRoomBack: () => {},
        trayLine: ({ id }) => el('div', 'card', id),
      });
      S.taken = D.grammar.map(({ id, p }) => ({ t: 'grammar', id, label: p }));
      const page = el('main');
      render(page);
      const box = page.querySelector('#browse-q');
      const found = (words) => {
        box.value = words;
        box.dispatch('input');
        return page.querySelectorAll('.card').map((card) => card.textContent);
      };
      for (const { id, mEn, mJa, ex } of D.grammar) {
        expect(found(mEn), id).toContain(id);
        if (mJa) expect(found(mJa), id).toContain(id);
        expect(found(ex[0].en), id).not.toContain(id);
        expect(found(ex[0].ja), id).not.toContain(id);
      }
    },
  );
  it('a grammar point without a Japanese definition or an explanation shows no empty line for them', async () => {
    const bare = { ...both, mJa: '', note: undefined };
    const card = await reviewCard({ kind: 'grammar', word: point.id, grammars: [bare] });
    card.turn();
    expect(card.find('.review-notes')).toBeNull();
    expect(card.find('.review-face').textContent).toContain('according to');
  });
  it('the grammar points of the app’s own list all have both definitions and an explanation', () => {
    const at = app.indexOf('const GRAMMAR = [');
    const list = vm.runInNewContext(`${app.slice(at, app.indexOf('\n];', at) + 3)};GRAMMAR`);
    expect(list.length).toBeGreaterThanOrEqual(220);
    for (const { id, mEn, mJa, note } of list)
      expect([mEn, mJa, note].every(Boolean), id).toBe(true);
  });
  describe('the twenty grammar points that join the list from data/original', () => {
    const { entries } = json('data/original/grammar-v11.json');
    const authored = readAuthoredCorridor(fileURLToPath(CORRIDOR)).source;
    const lifted = (name, end) => {
      const at = authored.indexOf(`const ${name} = `);
      return at < 0 ? '' : authored.slice(at, authored.indexOf(`\n${end}`, at) + end.length + 1);
    };
    const { own, all } = vm.runInNewContext(
      `${lifted('GRAMMAR', '];')}\n${lifted('GRAMMAR_NOTES', '};')}\n${body(authored, 'mergeGrammar')}
      ({ own: GRAMMAR, all: mergeGrammar(entries) })`,
      { entries },
    );
    const joined = all.filter((point) => !own.includes(point));

    it('each has an English meaning, a Japanese sentence and an explanation, and keeps the rest as it was', () => {
      expect(joined).toHaveLength(20);
      for (const { mJa, note, ...rest } of joined) {
        const was = entries.find(({ id }) => id === rest.id);
        expect(mJa, rest.p).toMatch(
          /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々、。「」①②]{15,60}。$/u,
        );
        expect(note, rest.p).toMatch(/^[A-Z].{80,210}[.)]$/u);
        expect({ ...rest, mJa: '' }).toEqual(was);
        expect(rest.mEn, rest.p).toBeTruthy();
      }
      expect(new Set(joined.map(({ mJa }) => mJa)).size).toBe(20);
      expect(new Set(joined.map(({ note }) => note)).size).toBe(20);
    });
    it('the app’s own points and the order of the list stay as they were', () => {
      const order = ['N5', 'N4', 'N3', 'N2', 'N1'];
      const levels = all.map(({ lv }) => order.indexOf(lv));
      expect(levels).toEqual([...levels].sort());
      expect(all.filter((point) => own.includes(point))).toEqual(
        [...own].sort((a, b) => order.indexOf(a.lv) - order.indexOf(b.lv)),
      );
    });
    it('a point the Study Room has too is defined there in the same Japanese words', () => {
      const study = new Map(
        Object.values(json('data/grammar-definitions-ja.json').rows).map(({ pattern, text }) => [
          pattern,
          text.map(([surface]) => surface).join(''),
        ]),
      );
      const shared = joined.filter(({ p }) => study.has(p));
      expect(shared).toHaveLength(14);
      for (const { p, mJa } of shared) expect(mJa, p).toBe(study.get(p));
    });
    it('a change of state, a plain fact and a noun of doubt are named where the pattern covers them', () => {
      const point = (id) => joined.find((row) => row.id === id);
      expect(point('n4-you-ni-naru').mJa).toContain('前とは違う状態');
      expect(point('n1-tari-tomo').note).toMatch(/fact: 一日たりとも忘れたことはない.*何人/u);
      expect(point('n1-o-kinji-enai').note).toContain('doubt such as 疑問');
    });
    it('each stands whole in the list and on its page, in both languages', () => {
      for (const english of [true, false]) {
        const { el } = fakeDocument();
        const S = { grammarLevel: 'all', grammarShown: 999 };
        const room = vm.runInNewContext(
          `const secEyebrow = (node) => node;\n${body(app, 'renderGrammar')}\n${body(source('modules/worlds.mjs'), 'renderGrammarNode')}
          ({ renderGrammar, renderGrammarNode })`,
          {
            S,
            el,
            GRAMMAR_PAGE: 20,
            GRAMMARS: () => all,
            ROOM_NAMES: { rooms: { grammar: ['文法', 'Grammar'] } },
            bi: () => english,
            tx: (ja, en) => (english ? en : ja),
            withEn: (node) => node,
            learnerLevel: () => null,
            comparisonDoors: () => {},
          },
        );
        const list = el('main');
        room.renderGrammar(list);
        for (const { id, mEn, mJa, note } of joined) {
          const row = list.querySelector(`[data-grammar="${id}"] .row-gloss`);
          expect(row.textContent, id).toBe(english ? mEn : mJa);
          const page = el('section');
          room.renderGrammarNode(page, { id });
          expect(page.querySelector('.grammar-meaning').textContent, id).toBe(
            english ? `${mEn} — ${mJa}` : mJa,
          );
          expect(page.querySelector('.grammar-note')?.textContent, id).toBe(note);
        }
      }
    });
    it('each turns over as a saved card with all three, and a wrong answer stays wrong', async () => {
      for (const { id, p, mEn, mJa, note, ex } of joined) {
        for (const english of [true, false]) {
          const card = await reviewCard({ kind: 'grammar', word: id, grammars: all, english });
          const lines = [mEn, mJa, note, ex[0].en];
          expect(lines.every(Boolean), p).toBe(true);
          for (const line of lines)
            expect(card.find('.review-face').textContent, p).not.toContain(line);
          card.turn();
          const back = card.find('.review-face').textContent;
          for (const line of lines) expect(back.split(line).length, `${p}: ${line}`).toBe(2);
          expect(card.find('.review-note').lang, p).toBe('en');
          card.touch(card.find('.review-notes'), 20);
          expect(card.answers, p).toEqual(['again']);
        }
      }
    });
  });
  const rain = [
    { s: '雨', b: '雨', r: 'あめ', c: true },
    { s: 'だ', b: 'だ', r: 'だ' },
    { s: '。', b: '。', r: '' },
    { s: '助け', b: '助け', r: 'たすけ', c: true },
    { s: '。', b: '。', r: '' },
  ];
  const sentence = (passages, archive) =>
    reviewCard({
      archive,
      kind: 'sentence',
      word: 'saved-1',
      passages,
      context: {
        sourceKind: 'bundled-passage',
        sourceId: 'rain',
        start: 3,
        end: 5,
        quote: '助け。',
      },
    });
  const english = [
    [0, 3, 'It is raining.'],
    [3, 5, 'Help.'],
  ];
  it('a saved sentence turns over with its article’s English for exactly that sentence', async () => {
    const card = await sentence([{ id: 'rain', file: 'rain.json', tokens: rain, english }]);
    await pause(5);
    expect(card.find('.review-english')).toBeNull();
    card.turn();
    await pause(5);
    expect(card.find('.review-english').textContent).toBe('Help.');
    expect(card.find('.review-english').hidden).toBe(false);
  });
  it('a sentence saved from the archive has its English too, before the archive was opened again', async () => {
    let read = 0;
    const card = await sentence([], async (D) => {
      read += 1;
      await pause(1);
      D.archive = [{ id: 'rain', file: 'archive/rain.json', tokens: rain, english }];
      D.passages.push(...D.archive);
    });
    expect(read).toBe(0);
    card.turn();
    await pause(10);
    expect(card.find('.review-english').textContent).toBe('Help.');
    expect(read).toBe(1);
  });
  it('a saved sentence shows no English when its article is gone or says something else there now', async () => {
    const moved = [rain[3], rain[4], ...rain.slice(0, 3)];
    for (const passages of [[], [{ id: 'rain', file: 'rain.json', tokens: moved, english }]]) {
      const card = await sentence(passages);
      card.turn();
      await pause(5);
      expect(card.find('.review-english')).toBeNull();
      // no English, no box: an empty one would leave a gap on the back (the reading's row holds the speaker, a double here)
      const empty = card
        .find('.review-face')
        .querySelectorAll('div')
        .filter((box) => !box.hidden && !box.childNodes.length)
        .filter((box) => !box.classList.contains('review-reading-row'));
      expect(empty.map((box) => box.className)).toEqual([]);
    }
  });
  it.todo(
    'an explanation on saved sentences and saved kanji; for these kanji a Japanese definition too',
  );
});

describe('M12 · any tapped word, conjugated forms included, opens a full dictionary entry in the same format everywhere', () => {
  guardedBy(
    'sentence-words.test.mjs',
    'word-and-kanji-page.test.mjs',
    'dictionary-near-miss.test.mjs',
  );
  it('a turned review card and a turned context card open their words; a question never does', () => {
    expect(body(app, 'enhanceJapaneseProse')).toMatch(
      /S\.view === 'review' && !S\.review\?\.revealed/u,
    );
    expect(source('decks/context-dense/mount.js')).toMatch(
      /ui\.phase === 'answer'\)\) opts\.onAnswer\?\.\(room\);/u,
    );
  });
  it('the definition and the explanation arrive after the card is turned: their words open, and a tap on one is no answer', async () => {
    const card = await reviewCard({ word: '交渉', reading: 'こうしょう' });
    card.turn();
    expect(card.find('.review-notes').hidden).toBe(true);
    await card.notes();
    for (const [line, starts] of [
      ['.review-def-ja', '話し合いによって条件をまとめる'],
      ['.review-note', '「交渉が決裂する」'],
    ]) {
      const node = card.find(line);
      const words = node.querySelectorAll('.japanese-lookup-word');
      const said = node.textContent.replace(/[^\p{L}\p{N}ー]/gu, '');
      expect(node.textContent.startsWith(starts), line).toBe(true);
      expect(words.map((word) => word.textContent).join(''), line).toBe(said);
      card.opened.length = 0;
      // the card's left quarter is Again, its right quarter Good (quick-answer.js); the middle opens too
      for (const word of words) for (const x of [20, 200, 380]) card.touch(word, x);
      expect(card.answers, line).toEqual([]);
      expect(card.opened, line).toEqual(words.flatMap((word) => Array(3).fill(word.textContent)));
    }
  });
  it('beside those words the card answers as before: a side tap, and a swipe begun on the explanation', async () => {
    const card = await reviewCard({ word: '交渉', reading: 'こうしょう' });
    card.turn();
    await card.notes();
    card.touch(card.find('.review-notes'), 20);
    card.touch(card.find('.review-notes'), 200);
    card.touch(card.find('.review-note'), 200, 340);
    card.touch(card.find('.review-english'), 300, 160);
    expect(card.answers).toEqual(['again', 'good', 'again']);
    expect(card.opened).toEqual([]);
  });
  it.todo(
    'the Study Room opens Bunki’s entry: its engine has its own word box, so this starts in Nihongo Study',
  );
});

describe('M13 · all navigation, guidance and explanation is available in English as well as Japanese', () => {
  guardedBy('word-and-kanji-page.test.mjs', 'poster-detail-language.test.mjs');
  it('every seal is named in both languages', () => {
    const at = app.indexOf('const SEAL_WORDS');
    const words = vm.runInNewContext(`${app.slice(at, app.indexOf('});', at) + 3)};SEAL_WORDS`);
    expect(Object.keys(words).length).toBeGreaterThanOrEqual(5);
    for (const [key, [ja, en]] of Object.entries(words)) {
      expect(ja, key).toMatch(/[ぁ-んァ-ン一-龠]/u);
      expect(en, key).toMatch(/^[A-Za-z ]+$/u);
    }
  });
  it('the listen chip on a selection is named in both', () => {
    expect(source('modules/read-selection.mjs')).toMatch(/tx\('読む', 'Listen'\)/u);
  });
});

describe('M14 · spoken audio is Japanese only; no English is ever voiced', () => {
  guardedBy('voice-japanese-only.test.mjs', 'voice-server.test.mjs');
  it('English beside Japanese is not read', () => {
    expect(spokenText('So you can say 昨日は映画を見に行きました')).not.toMatch(/[A-Za-z]/u);
    expect(spokenText('NHKのニュース')).toMatch(/NHK/u);
  });
});

describe('M15 · a card graded Good never comes back within seconds or minutes', () => {
  guardedBy('good-rests.test.mjs', 'srs-core.test.mjs');
  it('every place that offers the learning steps early names the cards the offer covers', () => {
    for (const file of [
      'decks/player/mount.js',
      'decks/context-dense/mount.js',
      'decks/personal/mount.mjs',
    ])
      expect(source(file), file).toMatch(/pass/u);
    expect(app).toMatch(/aheadPass/u);
  });
  it.todo(
    'Good on a brand-new card: 10 minutes today, by the pinned schedule; a day or more is the owner’s call',
  );
});

// Changed on 2026-12-22: the first ruling (2026-12-19) had words and answers speak on reveal. The owner has since asked for the
// opposite, so nothing plays until a speaker is pressed, and this must reads that way in every list of the musts.
describe('M16 · nothing speaks by itself: a sound comes when a speaker is pressed', () => {
  guardedBy('shared-study-embed-voice.test.mjs', 'legacy-audio-disabled.test.mjs');
  it('Bunki’s one switch for a voice on reveal is off until he turns it on', () => {
    const at = app.indexOf('const WORD_VOICE = Object.freeze(');
    expect(app.slice(at, app.indexOf(';', at))).toBe(
      "const WORD_VOICE = Object.freeze(['off', 'on'])",
    );
    // a read that starts by itself asks that switch first, wherever it starts
    expect(app).toMatch(/bySelf: \(\) => wordVoice\(\) === 'on'/u);
    expect(app).not.toMatch(/wordVoice\(\) !== 'off'/u);
  });
  it('the Study Room reads Bunki’s switch and shows no second one', () => {
    expect(frame).toMatch(
      /label:has\(> input\[data-speak-on-reveal\]\)\{display:none!important\}/u,
    );
  });
  it('the 耳 is on no screen: no mark, no gesture that turns a tap into speech', () => {
    const shell = readFileSync(new URL('../prototypes/corridor/sw.js', import.meta.url), 'utf8');
    expect(shell).not.toMatch(/modules\/ear\.mjs/u);
    expect(app).not.toMatch(/\bear: \[/u);
    expect(source('modules/voice-layer.mjs')).not.toMatch(/installEar|ear-mark|data-ear/u);
  });
  it('a card turned in one of the six deck players follows the same switch: its word once, or nothing', async () => {
    for (const on of [false, true]) {
      const page = await voicePage({ bySelf: () => on });
      const { html } = page;
      const card = html(
        'article',
        { class: 'kp-card', 'data-card': 'k1', 'data-kind': 'word' },
        html('p', { class: 'kp-sentence' }, '助けを呼ぶ。'),
      );
      page.show(html('div', { class: 'kp' }, card));
      expect(page.reads, `question, ${on}`).toEqual([]);
      const word = html(
        'div',
        { class: 'kp-word' },
        html('span', { class: 'kp-term' }, '助け'),
        html('span', { class: 'kp-reading' }, 'たすけ'),
      );
      card.append(html('div', { class: 'kp-answer' }, word));
      page.api.mount(page.doc);
      page.api.mount(page.doc);
      expect(
        page.reads.map(({ texts, press }) => [texts.length, press]),
        `answer, ${on}`,
      ).toEqual(on ? [[1, false]] : []);
    }
  });
});

it('the list is whole: sixteen musts, each with its own block', () => {
  const own = readFileSync(new URL(import.meta.url), 'utf8');
  expect([...own.matchAll(/^describe\('M(\d+) · /gmu)].map((m) => Number(m[1]))).toEqual(
    Array.from({ length: 16 }, (_, i) => i + 1),
  );
  expect(readdirSync(new URL('.', import.meta.url))).toContain('musts.test.mjs');
});
