/* global structuredClone */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'css-select';
import { parse as parseSelector } from 'css-what';
import { Element } from 'domhandler';
import postcss from 'postcss';
import ts from 'typescript';
import { beforeAll, describe, expect, it } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { articleWordAt } from '../prototypes/corridor/modules/article-words.mjs';
import * as wordGuideModule from '../prototypes/corridor/modules/word-guide.mjs';
import { renderWordsInboxTabs } from '../prototypes/corridor/modules/word-sheet.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CORRIDOR = resolve(REPO, 'prototypes/corridor');
const WORD_GUIDE_PATH = resolve(CORRIDOR, 'modules/word-guide.mjs');

const realExampleFnv = new Function(
  `${corridorDeclarations('modules/dictionary.mjs', ['exampleFnv'])}; return exampleFnv;`,
)();

describe('short phrases retain one reading for each printed part', () => {
  const rows = Array.from({ length: 16 }, (_, i) => {
    const file = resolve(
      CORRIDOR,
      'data/proprietary_safe/word-guide/w-' + String(i).padStart(2, '0') + '.json',
    );
    return Object.entries(JSON.parse(readFileSync(file, 'utf8')).words).flatMap(([word, entries]) =>
      entries.flatMap(([sound, , phrases]) => phrases.map((phrase) => ({ word, sound, phrase }))),
    );
  }).flat();
  const normalize = (r) =>
    r
      .replace(/[ァ-ヶ]/gu, (ch) => String.fromCodePoint(ch.codePointAt(0) - 96))
      .replace(/[、。？！「」『』・…!?.,\s]/gu, '');
  const tokensFor = (key, ja) => {
    const row = rows.find(({ word, phrase }) => word === key && phrase[0] === ja);
    assert.ok(row, ja);
    const tokens = wordGuideModule.guidePhraseTokens(row.phrase);
    assert.ok(tokens, ja);
    return tokens;
  };

  const senseTools = (extraForms = []) => {
    const forms = [
      ...extraForms,
      'うち',
      'いくら',
      'いかが',
      'いけません',
      'くる',
      'おく',
      'しまう',
      'みる',
      'いく',
      'もらう',
      'あげる',
      'いただく',
      'くれる',
      'ほしい',
      'ある',
    ];
    const data = (name) =>
      JSON.parse(readFileSync(resolve(CORRIDOR, 'data/share_alike', name + '.json'), 'utf8'));
    const index = data('dict-v2/index');
    const D = {
      dict: data('dict').words,
      dictionaryIndex: { shardCount: index.shardCount },
      dictionaryDetails: new Map(),
      dictionaryByForm: new Map(
        forms.map((f) => [f, index.entries.filter((r) => r[5].includes(f) || r[4].includes(f))]),
      ),
      dictionaryCompleteForms: new Set(),
      senseSidecar: {},
    };
    const env = {
      D,
      TOKEN_CONTEXT: new WeakMap(),
      readerStudyNote: () => null,
      articleWordAt,
      ...wordGuideModule,
    };
    const defs =
      corridorDeclarations('corridor.js', [
        'markSenseContext',
        'TE_FORM_AUXILIARY',
        'TE_FORM_NOTE',
        'markTeFormAuxiliaries',
        'senseLed',
        'senseGlosses',
        'senseWeekdayBracket',
        'senseNumberBefore',
        'SENSE_CLASS',
        'READER_KANA',
        'LOOKUP_HELPER_POS',
        'SENSE_LATE',
        'SENSE_WEEKDAY',
        'SENSE_NUMBER',
        'SENSE_NUMBER_WORD',
        'SENSE_MUST_NOT',
        'SENSE_MUST_END',
        'readerReadingFits',
        'KATA_TO_HIRA_OFFSET',
        'kataToHira',
      ]) +
      corridorDeclarations('modules/dictionary.mjs', [
        'senseNeighbours',
        'readingForm',
        'readingTokenEntry',
        'readerDoorLead',
        'readingAsksIndex',
        'lemmaReading',
        'kanaIru',
        'teFormAnswer',
        'teFormSenseGlosses',
        'narrowLemmaEntries',
        'teFormRecord',
        'senseRecord',
        'sidecarSense',
        'senseNegation',
        'senseChoice',
        'senseDoor',
        'senseIsQuick',
        'tokenReading',
        'CUT_WORDS',
        'senseExpression',
        'senseMustRun',
        'senseSpelledReading',
        'dictionaryRowsForForm',
        'dictionaryRowsReadAs',
        'dictionaryAnsweredForm',
        'dictionaryShardId',
        'dictionaryShardNumber',
      ]);
    const api = new Function(
      ...Object.keys(env),
      defs +
        ';return {senseChoice,senseDoor,markSenseContext,markTeFormAuxiliaries,teFormAnswer,teFormRecord,senseRecord,readingTokenEntry,readerDoorLead}',
    )(...Object.values(env));
    const loaded = new Set();
    const identify = (tokens, form, passage = null) => {
      const t = tokens.find((x) => x.b === form);
      assert.ok(t, form);
      api.markSenseContext(tokens, passage);
      return t;
    };
    const read = (tokens, form, passage = null) => {
      const t = identify(tokens, form, passage);
      const ask = () => api.senseChoice(t, t)?.need;
      const need = ask();
      if (need?.forms.length) {
        assert.deepEqual(need.forms, [form]);
        D.dictionaryCompleteForms.add(form);
      }
      for (const shard of ask()?.shards || []) {
        assert(!loaded.has(shard));
        loaded.add(shard);
        for (const entry of data('dict-v2/' + shard).entries)
          D.dictionaryDetails.set(String(entry[0]), entry);
      }
      assert.equal(ask(), undefined);
      return api.senseDoor(t, t);
    };
    const readTe = (tokens, form, passage = null) => {
      if (form === 'ほしい') {
        read(tokens, form, passage);
        const t = identify(tokens, form, passage);
        const resolved = api.readingTokenEntry(t);
        assert.equal(resolved.seq, '1547330');
        const door = api.senseDoor(t, resolved);
        return { door, rec: api.senseRecord({ m: [] }, door.sense) };
      }
      const t = identify(tokens, form, passage);
      api.markTeFormAuxiliaries(tokens);
      const ask = () => api.teFormAnswer(t);
      if (ask()?.need?.forms.length) D.dictionaryCompleteForms.add(form);
      for (const shard of ask()?.need?.shards || []) {
        for (const entry of data('dict-v2/' + shard).entries)
          D.dictionaryDetails.set(String(entry[0]), entry);
      }
      const raw = ask()?.door;
      assert.ok(raw?.te, form);
      const door = api.senseDoor(t, raw);
      return { door, rec: api.senseRecord(api.teFormRecord({ m: [] }, door.te), door.sense) };
    };
    return { read, readTe, D, breakdownLead: api.readerDoorLead };
  };

  it('a reading drops no kana its phrase prints, and three once-short readings stay whole', () => {
    const printedKana = (ja) => [...normalize(ja)].filter((ch) => /[ぁ-ゖー]/u.test(ch));
    const dropped = rows
      .filter(({ phrase }) => {
        const reading = normalize(phrase[1] || '');
        let at = 0;
        return (
          reading &&
          !printedKana(phrase[0]).every((ch) => {
            at = reading.indexOf(ch, at) + 1;
            return at > 0;
          })
        );
      })
      .map(({ phrase }) => phrase[0] + ' → ' + phrase[1]);
    assert.deepEqual(dropped, []);
    const readingOf = (key, ja) =>
      rows.find(({ word, phrase }) => word === key && phrase[0] === ja)?.phrase[1];
    assert.equal(readingOf('もしもし', 'もしもし、今いい？'), 'もしもしいまいい');
    assert.equal(readingOf('筆', '筆に墨を含ませる'), 'ふでにすみをふくませる');
    assert.equal(readingOf('受け取り', '店頭受け取り'), 'てんとううけとり');
  });

  it('keeps the contextual auxiliary meaning on the slip, in the breakdown and on the word page', () => {
    const { readTe, D, breakdownLead } = senseTools();
    const cases = [
      ['(かさを～) さす', '雨が降ってきたので傘をさす。', 'くる', '1547720', 2, 0, 'to come to be'],
      ['慣れる', '仕事に慣れてきた', 'くる', '1547720', 2, 2, 'to get'],
      ['年月', '積み重ねてきた年月', 'くる', '1547720', 2, 4, 'to continue'],
      ['行ってきます', '行ってきます', 'くる', '1547720', 1, 1, 'to do ... and come back'],
      ['だんだん', 'だんだんと減っていく', 'いく', '1578850', 9, 3, 'to gradually ...'],
      ['試し', '試しに使ってみる', 'みる', '1259290', 4, 0, 'to try ...'],
      ['前もって', '前もって調べておく', 'おく', '1421850', 8, 0, 'to do something in advance'],
      [
        'そっと',
        'そっとしておく',
        'おく',
        '1421850',
        9,
        0,
        'to leave something in a certain state',
      ],
      [
        '置く',
        'ここに置いておく',
        'おく',
        '1421850',
        9,
        0,
        'to leave something in a certain state',
      ],
      ['～(て) しまう', 'うっかり忘れてしまう', 'しまう', '1305380', 4, 0, 'to do accidentally'],
      ['破く', '服を破いてしまう', 'しまう', '1305380', 4, 0, 'to do accidentally'],
      ['～(て) しまう', '全部食べてしまう', 'しまう', '1305380', 3, 0, 'to do completely'],
      ['紹介', '仕事を紹介してもらう', 'もらう', '1535910', 1, 0, 'to get someone to do something'],
      ['親切', '親切に教えてくれる', 'くれる', '1269130', 2, 0, 'to do for one'],
      [
        'いただく',
        '説明していただく',
        'いただく',
        '1587290',
        4,
        0,
        'to get someone to do something',
      ],
      [
        '歌う',
        '子どもに歌ってあげる',
        'あげる',
        '1352320',
        22,
        0,
        'to do for (the sake of someone else)',
      ],
      [
        'せめて',
        'せめて連絡してほしい',
        'ほしい',
        '1547330',
        1,
        0,
        'I want (you, them, etc.) to (do)',
      ],
    ];
    for (const [key, phrase, form, seq, k, lead, gloss] of cases) {
      const tokens = tokensFor(key, phrase);
      const before = JSON.stringify(tokens);
      const { door, rec } = readTe(tokens, form);
      const sense = { seq, k, ...(lead ? { lead } : {}) };
      assert.deepEqual(wordGuideModule.wordSenseRef(door.sense), sense, phrase);
      assert.deepEqual(rec.sense, sense, phrase);
      assert.equal(rec.m[0], gloss, phrase);
      assert.equal(breakdownLead(door), gloss, phrase);
      assert.equal(door.b, form);
      assert.equal(
        wordGuideModule.wordSenseLead({ id: form, seq: door.seq, sense }, form, door.r, [
          D.dictionaryDetails.get(seq),
        ]),
        gloss,
        phrase,
      );
      assert.equal(JSON.stringify(tokens), before);
    }
    const example = () => tokensFor('置く', 'ここに置いておく');
    for (const patch of [{ c: false }, { seq: '1421850' }, { senseName: true }, { r: 'おか' }]) {
      const tokens = example();
      Object.assign(tokens.at(-1), patch);
      assert.equal(
        wordGuideModule.sentenceTeSense(tokens.at(-1), {
          prev: tokens.at(-2),
          prev2: tokens.at(-3),
          at: (n) => tokens.at(n - 1),
        }),
        null,
      );
    }
    assert.equal(readTe(example(), 'おく', 'article').door.sense, undefined);
    assert.equal(
      readTe(tokensFor('せっかく', 'せっかくだから食べていく'), 'いく').door.sense,
      undefined,
    );
    const bank = (id) => {
      const shard = String(Math.floor(id / 2000)).padStart(2, '0');
      const file = resolve(CORRIDOR, 'data/proprietary_safe/examples/s-' + shard + '.json');
      const [tokens] = JSON.parse(readFileSync(file, 'utf8'))[id % 2000];
      return tokens.map(([s, b, r, c, p]) => ({ s, b, r, c, p }));
    };
    for (const id of [3435, 10455, 11910, 14875, 23647]) {
      const tokens = bank(id);
      const before = JSON.stringify(tokens);
      const { door, rec } = readTe(tokens, 'くれる');
      assert.deepEqual(wordGuideModule.wordSenseRef(door.sense), { seq: '1269130', k: 2 });
      assert.equal(rec.m[0], 'to do for one');
      assert.equal(breakdownLead(door), 'to do for one');
      assert.equal(JSON.stringify(tokens), before);
      assert.equal(
        readTe(bank(id), 'くれる', 'article').door.sense?.why?.includes('phrase') === true,
        false,
      );
    }
    for (const [id, form] of [
      [20038, 'ある'],
      [21764, 'みる'],
      [32065, 'みる'],
      [33992, 'いく'],
      [22898, 'おく'],
      [38565, 'しまう'],
    ]) {
      const tokens = bank(id);
      const index = tokens.findIndex((x) => x.b === form);
      assert(index >= 2);
      assert.equal(
        wordGuideModule.sentenceTeSense(tokens[index], {
          prev: tokens[index - 1],
          prev2: tokens[index - 2],
          next: tokens[index + 1],
          at: (n) => tokens[index + n],
        }),
        null,
      );
    }
    assert.equal(readTe(bank(34302), 'おく').door.sense?.k, 8);
    assert.equal(readTe(bank(12240), 'しまう').door.sense?.k, 3);
    const want = tokensFor('せめて', 'せめて連絡してほしい');
    const wanted = want.at(-1);
    wanted.seq = '1547330';
    assert.equal(readTe(want, 'ほしい').door.sense?.k, 0);
    assert.equal(
      readTe(tokensFor('せめて', 'せめて連絡してほしい'), 'ほしい', 'article').door.sense?.k,
      0,
    );
    const row = D.dictionaryDetails.get('1421850');
    const changed = structuredClone(row);
    changed[3][9][10][0][0] = 'different sense';
    D.dictionaryDetails.set('1421850', changed);
    assert.equal(readTe(example(), 'おく').door.sense, undefined);
  });

  it('distinguishes home, time, groups, offers, and sympathetic replies using real examples and dictionary entries', () => {
    const { read, D } = senseTools();
    const cases = [
      [
        '召し上がる',
        '温かいうちに召し上がる',
        'うち',
        '1457730',
        1,
        0,
        'while (e.g. one is young)',
      ],
      ['そうして', 'そうしているうちに', 'うち', '1457730', 1, 0, 'while (e.g. one is young)'],
      ['冷める', '冷めないうちに', 'うち', '1457730', 1, 0, 'while (e.g. one is young)'],
      ['内', '今日のうちに', 'うち', '1457730', 1, 2, 'within (e.g. a day)'],
      ['内', '五人のうち三人', 'うち', '1457730', 2, 0, 'among'],
      ['そのうち', 'そのうちの一人', 'うち', '1457730', 2, 0, 'among'],
      ['うち', 'うちに帰る', 'うち', '1191740', 0, 0, "one's house"],
      ['うち', 'うちの子', 'うち', '1191740', 0, 2, "one's family"],
      ['社長', 'うちの社長', 'うち', '1457730', 5, 1, 'our company'],
      ['いくら', 'いくら待っても', 'いくら', '1219980', 2, 1, 'no matter how'],
      ['いくら', '全部でいくら', 'いくら', '1219980', 0, 0, 'how much'],
      ['いかが', 'お茶はいかがですか', 'いかが', '2845606', 0, 2, 'how about'],
      ['いかが', 'お味はいかがですか', 'いかが', '2845606', 0, 0, 'how'],
      ['いかが', 'ご都合はいかがですか', 'いかが', '2845606', 0, 0, 'how'],
      ...rows
        .filter((r) => r.word === 'それはいけませんね (かん)')
        .map((r) => [r.word, r.phrase[0], 'いけません', '1612750', 0, 1, 'not good']),
    ];
    assert.equal(cases.length, 17);
    for (const [head, text, form, seq, k, lead, en] of cases) {
      const ts = tokensFor(head, text);
      const before = structuredClone(ts);
      const door = read(ts, form);
      const sense = wordGuideModule.wordSenseRef(door.sense);
      assert.deepEqual(sense, { seq, k, ...(lead ? { lead } : {}) }, text);
      assert.equal(door.sense.glosses[0], en, text);
      assert.equal(door.b, form);
      const node = { id: form, seq: door.seq, sense };
      assert.equal(
        wordGuideModule.wordSenseLead(node, form, door.r, [D.dictionaryDetails.get(seq)]),
        en,
        text,
      );
      if (seq === '1457730') assert.equal(door.seq, seq);
      assert.deepEqual(ts, before);
    }
    for (const [id, gloss] of [
      [9665, 'how'],
      [30309, 'how about'],
      [30389, 'how about'],
    ]) {
      const file = 's-' + String(Math.floor(id / 2000)).padStart(2, '0') + '.json';
      const raw = JSON.parse(
        readFileSync(resolve(CORRIDOR, 'data/proprietary_safe/examples', file), 'utf8'),
      )[id % 2000][0];
      const ts = raw.map(([s, b, r, c, p, , seq]) => ({ s, b, r, c, p, seq }));
      assert.equal(read(ts, 'いかが').sense.glosses[0], gloss);
    }
    const employer = () => tokensFor('社長', 'うちの社長');
    const real = D.dictionaryDetails.get('1457730');
    for (const mutate of [
      (detail) => {
        detail[3][5][7] = [];
      },
      (detail) => {
        detail[3][5][1] = ['他'];
      },
      (detail) => {
        detail[2][0][3] = ['家'];
      },
      (detail) => {
        detail[2][0][3] = [];
      },
      (detail) => {
        detail[3][5][2] = ['ない'];
      },
    ]) {
      const changed = structuredClone(real);
      mutate(changed);
      D.dictionaryDetails.set('1457730', changed);
      const decision = read(employer(), 'うち');
      assert.notEqual(decision.sense.seq, '1457730');
    }
    D.dictionaryDetails.set('1457730', real);
    const sense = { seq: '1457730', k: 5, lead: 1 };
    const show = (label, seq) =>
      wordGuideModule.wordSenseLead({ id: label, seq, sense }, label, 'うち', [real]);
    assert.equal(show('うち', sense.seq), 'our company');
    assert.equal(show('内', sense.seq), 'our company');
    assert.equal(show('うち', null), '');
    assert.equal(show('家', sense.seq), '');
    const warm = () => tokensFor('召し上がる', '温かいうちに召し上がる');
    for (const marked of [
      { seq: '1191740' },
      { sense: { seq: '1191740', k: 0 } },
      { senseName: true },
      { c: false },
      { r: 'いえ' },
    ]) {
      const ts = warm();
      Object.assign(ts[1], marked);
      assert.notEqual(read(ts, 'うち').sense?.seq, '1457730');
    }
    assert.equal(read(warm(), 'うち', 'article').sense.seq, '1191740');
    D.senseSidecar.article = { 1: ['1191740', 1, 'checked'] };
    assert.equal(read(warm(), 'うち', 'article').sense.glosses[0], 'house');
    // A future dictionary revision must not authorize an unrelated gloss at an old offset.
    const row = structuredClone(D.dictionaryDetails.get('1457730'));
    row[3][1][10][0][0] = 'something else';
    D.dictionaryDetails.set('1457730', row);
    assert.notEqual(read(warm(), 'うち').sense.seq, '1457730');
  });

  it('opens only aligned lines, using the phrase’s own tokens, language, and return button', () => {
    for (const lang of ['ja', 'en']) {
      const go = [];
      wordGuideModule.configureWordGuideHost(makeFakeHost({ lang, go: (...a) => go.push(a) }));
      const sheet = new FakeElement('section', 'sheet');
      const phrases = rows.filter((x) => x.word === '免許証').map((x) => x.phrase);
      assert.equal(phrases.length, 3);
      const [ja, kana, en] = phrases[0];
      const shown = [...phrases, [ja, kana, en], [ja, kana, en, []]];
      const old = JSON.stringify(shown);
      const draw = [];
      wordGuideModule.renderWordUse(sheet, ['めんきょしょう', '', shown], (line, tokens, opts) =>
        draw.push({ line, tokens, opts }),
      );
      const all = (cls) => sheet.findAll((e) => e.className === cls);
      assert.equal(all('use-en').length, 5);
      assert.equal(all('use-kana').length, 5);
      assert.equal(all('use-ja')[3].textContent, ja);
      assert.equal(all('use-ja')[4].textContent, ja);
      const doors = all('guide-phrase-open');
      assert.equal(doors.length, 3);
      assert.equal(draw.length, 3);
      for (const [index, door] of doors.entries()) {
        const [text, sound, translation] = phrases[index];
        const { line, tokens, opts } = draw[index];
        assert.equal(line.dataset.kana, sound);
        assert.equal(line.dataset.japaneseLookup, 'off');
        assert.equal(opts.guideIndex, index);
        assert.equal(opts.contextId, 'guide');
        assert.ok(tokens.some((t) => t.s === '免許証' && t.r === 'めんきょしょう'));
        assert.equal(door.id, 'guide-phrase-' + index);
        assert.equal(door.dataset.uiContentValue, text);
        assert.equal(
          door['aria-label'],
          (lang === 'ja' ? '語ごとに見る' : 'Word by word') + ' — ' + text,
        );
        door.isConnected = true;
        door.closest = (selector) => (selector === '#sheet' ? sheet : null);
        door.click();
        const [page, visit] = go[index];
        assert.deepEqual(page, { t: 'sent', id: text, en: translation, tokens, guidePhrase: true });
        assert.notEqual(page.tokens[0], tokens[0]);
        assert.equal(visit.invoker, door);
        assert.equal(visit.inheritSourceContext, false);
        // a refreshed word page moves the row into the sheet that stands; one that left the page opens nothing
        for (const [connected, standing] of [
          [false, sheet],
          [true, null],
        ]) {
          door.isConnected = connected;
          door.closest = () => standing;
          door.click();
          assert.equal(go.length, index + 1);
        }
        door.closest = () => ({});
        door.click();
        assert.equal(go.pop()[0].id, text);
      }
      assert.equal(JSON.stringify(shown), old);
    }
  });

  it('accounts for the full text, kana and ruby of each annotated guide phrase', () => {
    let aligned = 0;
    for (const { phrase } of rows) {
      const [ja, kana, en, cuts] = phrase;
      const tokens = wordGuideModule.guidePhraseTokens(phrase);
      if (!cuts) {
        assert.equal(tokens, null);
        continue;
      }
      aligned++;
      assert.ok(en.trim());
      assert.ok(tokens?.length > 1 && tokens.some((t) => t.c && t.b), ja);
      assert.equal(tokens.map((t) => t.s).join(''), ja);
      assert.equal(tokens.map((t) => t.r).join(''), normalize(kana), ja);
      for (const t of tokens) {
        assert.equal(t.f.map((pair) => pair.t).join(''), t.s);
        if (t.r && !/[Ａ-Ｚ０-９×]/u.test(t.s)) {
          assert.equal(normalize(t.f.map((pair) => pair.r || pair.t).join('')), t.r, ja);
        }
      }
    }
    assert.ok(rows.length >= 16098);
    assert.ok(aligned >= 16000);
  });

  it('opens at least one example of every word that has examples', () => {
    const closed = new Set(rows.map(({ word, sound }) => word + '／' + sound));
    for (const { word, sound, phrase } of rows)
      if (wordGuideModule.guidePhraseTokens(phrase)) closed.delete(word + '／' + sound);
    assert.deepEqual([...closed], []);
    const parts = (key, ja) => tokensFor(key, ja).map((t) => t.s);
    assert.deepEqual(parts('地下', '地下１階の売り場'), ['地下１階', 'の', '売り場']);
    assert.deepEqual(parts('花', '花を生ける'), ['花', 'を', '生ける']);
    assert.equal(tokensFor('添う', 'ご希望に添えず').find((t) => t.s === '添え').b, '添う');
    assert.equal(tokensFor('明くる', '明くる朝早く')[0].b, '明くる');
  });

  it('gives each explanation to the one part its list names, and never to a word of its own', () => {
    const listed = new Map();
    for (const list of ['notes', 'uses']) {
      const file = resolve(CORRIDOR, 'tools/guide_phrase_' + list + '.tsv');
      for (const line of readFileSync(file, 'utf8').split('\n')) {
        if (!line || line.startsWith('#')) continue;
        const [marked, r, ja, en] = line.split('\t');
        assert.ok(!listed.has(marked), marked);
        listed.set(marked, [list, r, ja, en]);
      }
    }
    const met = new Set();
    for (const { phrase } of rows) {
      let at = 0;
      for (const t of wordGuideModule.guidePhraseTokens(phrase) || []) {
        const end = at + t.s.length;
        const marked = phrase[0].slice(0, at) + '【' + t.s + '】' + phrase[0].slice(end);
        at = end;
        // under its own headword the same words can stand as the entry itself (ございます)
        if (!t.guideNote) {
          assert.notEqual(listed.get(marked)?.[0], 'uses', marked);
          continue;
        }
        const [list, ...said] = listed.get(marked);
        assert.deepEqual([t.r, ...t.guideNote], said, marked);
        assert.equal(t.c, false, marked);
        // a whole expression names no dictionary word; a helper keeps the form its verb row reads
        if (list === 'notes') assert.deepEqual([t.b, t.p], ['', '表現'], marked);
        else assert.ok(t.b && t.p !== '表現', marked);
        met.add(marked);
      }
    }
    assert.deepEqual(
      [...listed.keys()].filter((marked) => !met.has(marked)),
      [],
    );
    assert.equal(tokensFor('材木', '材木を切り出す').at(-1).guideNote[1], 'cut and haul out');
    assert.equal(tokensFor('別れ', '別れを切り出す').at(-1).guideNote[1], 'bring up');
  });

  it('refuses a damaged explanation instead of showing part of it', () => {
    const line = ['窓側の席', 'まどがわのせき', 'a window seat'];
    const read = (first, second = [1, 1, -10]) =>
      wordGuideModule.guidePhraseTokens([...line, [first, second, [1, 2, 1]]]);
    const note = ['窓のそば', 'by the window'];
    const whole = [2, 4, -16, note];
    const shown = read(whole, [1, 1, -10, 'の', ['名詞をつなぐ', 'links two nouns']]);
    assert.deepEqual(
      shown.map((t) => t.guideNote?.[1]),
      ['by the window', 'links two nouns', undefined],
    );
    shown[0].guideNote[0] = '別の意味';
    assert.equal(note[0], '窓のそば');
    const texts = [null, [], ['窓'], ['窓', '  '], ['窓', 3], ['窓', 'a', 'b'], ['窓', '<b>']];
    texts.push(['窓', 'x\ny'], ['窓', 'x\u202ey'], ['窓', 'x'.repeat(65)], '窓側');
    for (const bad of texts) {
      assert.equal(read([2, 4, -16, bad]), null);
      assert.equal(read(whole, [1, 1, -10, 'の', bad]), null);
    }
    assert.equal(read([2, 4, -16]), null);
    assert.equal(read([2, 4, 1, '窓側', note]), null);
    assert.equal(read([2, 4, 16, note]), null);
  });

  it('names a sense only where the shipped dictionary says exactly that, on the line it was checked with', () => {
    const picks = [];
    for (const { phrase } of rows)
      for (const t of wordGuideModule.guidePhraseTokens(phrase) || [])
        if (t.guideSense) picks.push([phrase[0], t, t.guideSense]);
    const wanted = new Set(picks.map(([, , pick]) => pick.seq));
    const details = new Map();
    for (let i = 0; i < 16; i++) {
      const name = i.toString(16).padStart(2, '0') + '.json';
      const file = resolve(CORRIDOR, 'data/share_alike/dict-v2', name);
      for (const row of JSON.parse(readFileSync(file, 'utf8')).entries)
        if (wanted.has(String(row[0]))) details.set(String(row[0]), row);
    }
    for (const [line, t, pick] of picks) {
      assert.ok(t.c && !t.guideNote, line);
      const node = { id: t.b, seq: pick.seq, sense: pick };
      const said = wordGuideModule.wordSenseLead(node, t.b, pick.reading, [details.get(pick.seq)]);
      assert.equal(said, pick.gloss, line + ' ' + t.s);
    }
    assert.ok(new Set(picks.map(([line, t]) => line + '／' + t.s)).size >= 379);

    const { read } = senseTools(['編む', '噛む', '松']);
    assert.match(read(tokensFor('史', '社史を編む'), '編む').sense.glosses[0], /^to compile/u);
    assert.equal(
      read(tokensFor('編む', '髪を三つ編みに編む'), '編む').sense.glosses[0],
      'to braid',
    );
    assert.match(read(tokensFor('松', 'うな重の松'), '松').sense.glosses[0], /^highest/u);
    const trial = tokensFor('噛む', 'せりふを噛む');
    assert.match(read(trial, '噛む').sense.glosses[0], /^to fumble/u);
    assert.equal(read(trial, '噛む', 'an-article').sense.glosses[0], 'to bite');
    const stale = structuredClone(trial);
    stale.at(-1).guideSense.gloss = 'a gloss the dictionary no longer has';
    assert.equal(read(stale, '噛む').sense.glosses[0], 'to bite');
  });

  it('keeps 免許証 whole, including when 運転免許 could have taken the same pieces', () => {
    const license = rows.filter(({ word }) => word === '免許証');
    assert.equal(license.length, 3);
    for (const { word, phrase } of license) {
      const tokens = tokensFor(word, phrase[0]);
      assert.ok(
        tokens.some((t) => t.c && t.s === '免許証' && t.b === t.s && t.r === 'めんきょしょう'),
      );
      assert.ok(!tokens.some((t) => t.s === '証' || t.s === '運転免許'));
    }
    const photo = tokensFor('拝見', 'お写真を拝見しました');
    assert.deepEqual(
      photo.slice(-3).map((t) => [t.s, t.b, t.p]),
      [
        ['し', 'する', '動詞'],
        ['まし', 'ます', '助動詞'],
        ['た', 'た', '助動詞'],
      ],
    );
    assert.deepEqual(tokensFor('開く', '目が開かない').find((t) => t.b === '開く')?.f, [
      { t: '開', r: 'あ' },
      { t: 'か' },
    ]);
  });

  it('follows the selected reading, including dates, markets and kana suffixes', () => {
    const days = rows.filter(({ word }) => word === '一日');
    assert.equal(days.length, 6);
    for (const { word, sound, phrase } of days) {
      assert.equal(tokensFor(word, phrase[0]).find((t) => t.s === word)?.r, sound);
    }
    for (const [key, ja, written, kana] of [
      ['市場', '市場で魚を買う', '市場', 'いちば'],
      ['市場', '株式市場の動向', '市場', 'しじょう'],
      ['土', '土に種をまく', '種', 'たね'],
      ['辛い', '辛いカレー', '辛い', 'からい'],
      ['運河', '運河沿いの倉庫', '沿い', 'ぞい'],
      ['参拝', '初詣の参拝客', '客', 'きゃく'],
    ]) {
      assert.equal(tokensFor(key, ja).find((t) => t.s === written)?.r, kana, ja);
    }
  });

  it('keeps forms on their own side of a particle and preserves fixed expressions', () => {
    assert.deepEqual(
      tokensFor('いつの間にか', 'いつの間にかいなくなる').map((t) => t.b),
      ['いつの間にか', 'いる', 'ない', 'なる'],
    );
    assert.deepEqual(
      tokensFor('今晩', '今晩は空いてる')
        .slice(0, 2)
        .map((t) => [t.s, t.p]),
      [
        ['今晩', '名詞'],
        ['は', '助詞'],
      ],
    );
    assert.equal(tokensFor('あの', 'あの人')[0].p, '連体詞');
    for (const [key, ja, lemma] of [
      ['もたれる', '胃がもたれる', 'もたれる'],
      ['胃', '胃がもたれる', 'もたれる'],
      ['すまない', '待たせてすまない', 'すまない'],
      ['つまらない', 'つまらない話', 'つまらない'],
      ['くだらない', 'くだらない冗談', 'くだらない'],
      ['はじめまして', '皆さん、はじめまして', 'はじめまして'],
      ['ことによると', 'ことによると雨かもしれない', 'かもしれない'],
    ]) {
      assert.ok(
        tokensFor(key, ja).some((t) => t.c && t.s === lemma && t.b === lemma),
        ja,
      );
    }
    for (const ja of ['茶碗にご飯をよそう', '汁をお椀によそう']) {
      const row = rows.find(({ phrase }) => phrase[0] === ja);
      assert.ok(row, ja);
      assert.equal(wordGuideModule.guidePhraseTokens(row.phrase), null);
    }
  });

  it('keeps directional verbs whole without swallowing a change over time', () => {
    for (const [key, line, word, reading] of [
      ['洗面', '洗面用具を持っていく', '持っていく', 'もっていく'],
      ['持つ', '傘を持っていく', '持っていく', 'もっていく'],
      ['はんこ', 'はんこを持ってくる', '持ってくる', 'もってくる'],
      ['ペット', 'ペットを連れていく', '連れていく', 'つれていく'],
      ['～頭', '馬を二頭連れてくる', '連れてくる', 'つれてくる'],
    ]) {
      const last = tokensFor(key, line).at(-1);
      assert.deepEqual(
        [last.s, last.b, last.r, last.p, last.c],
        [word, word, reading, '動詞', true],
      );
    }
    assert.deepEqual(
      tokensFor('だんだん', 'だんだんと減っていく')
        .slice(-3)
        .map((t) => t.b),
      ['減る', 'て', 'いく'],
    );
  });

  it('keeps beginner readings together where the expression has its own entry', () => {
    for (const [key, line, reading, part] of [
      ['二十歳', '二十歳になる', 'はたち', '名詞'],
      ['八つ', '八つに切る', 'やっつ', '名詞'],
      ['４日', '４日に戻る', 'よっか', '名詞'],
      ['お姉さん', 'お姉さんにそっくり', 'おねえさん', '名詞'],
      ['三日月', '細い三日月', 'みかづき', '名詞'],
      ['五十音', '五十音表を見る', 'ごじゅうおん', '名詞'],
      ['いってらっしゃい', 'はい、いってらっしゃい', 'いってらっしゃい', '感動詞'],
      ['なんでも', 'なんでもいいよ', 'なんでも', '表現'],
      ['そのうち', 'そのうち慣れる', 'そのうち', '表現'],
      ['その上', 'その上、値段も安い', 'そのうえ', '接続詞'],
    ]) {
      assert.ok(
        tokensFor(key, line).some(
          (t) => t.c && t.p === part && t.b === key && t.s === key && t.r === reading,
        ),
        line,
      );
    }

    const glance = tokensFor('一通り', '資料に一通り目を通す');
    assert.deepEqual(
      glance.map((t) => t.b),
      ['資料', 'に', '一通り', '目を通す'],
    );
    assert.equal(glance.at(-1).r, 'めをとおす');
    const reply = tokensFor('それはいけませんね (かん)', '毎日寝不足ですか。それはいけませんね。');
    assert.ok(reply.some((t) => t.c && t.b === 'いけません' && t.p === '表現'));
    assert.ok(!reply.some((t) => t.b === 'いける'));
    // ３時 also indexes 三次. The date and time path does not guess a homograph.
    const clock = rows.filter(({ phrase }) => /^午後３時/u.test(phrase[0]));
    assert.ok(clock.length >= 3);
    for (const { phrase } of clock) {
      assert.ok(!wordGuideModule.guidePhraseTokens(phrase)?.some((t) => t.b === '３時'), phrase[0]);
    }

    for (const line of [
      '３日で終わる',
      '８日後に帰国する',
      '７日以内に発送する',
      '入院４日目',
      '旅行の２日目',
      '６日ぶりに会う',
      '１０日後に届く',
    ]) {
      const { phrase } = rows.find((row) => row.phrase[0] === line);
      assert.ok(
        !wordGuideModule.guidePhraseTokens(phrase)?.some((t) => /^[０-９]+日$/u.test(t.b)),
        line,
      );
    }
    for (const [key, line, avoid] of [
      ['そのうち', 'そのうちの一人', 'そのうち'],
      ['その上', 'その上に置く', 'その上'],
      ['ところで', '今さら謝ったところで', 'ところで'],
      ['いくら', 'いくらなんでも', 'なんで'],
      ['いくら', 'いくらなんでも', 'なんでも'],
      ['なんでも', 'なんでも食べる', 'なんで'],
      ['来月', '来月の十五日', '五日'],
      ['お休み', 'お休みなさい', 'お休み'],
      ['お帰り', 'お帰りなさい', 'お帰り'],
    ]) {
      assert.ok(!tokensFor(key, line).some((t) => t.b === avoid), line);
    }
  });

  it('distinguishes a sphere and a vote from the everyday words read たま and いな', () => {
    for (const [key, ja, reading, part] of [
      ['否', '「否」の票を数える', 'ひ', '名詞'],
      ['球', '球の半径', 'きゅう', '名詞'],
      ['世論', '世論を操作する', 'よろん', '名詞'],
      ['家', '家に上がる', 'いえ', '名詞'],
      ['付く', '靴に土が付く', 'つく', '動詞'],
      ['付く', '靴に泥が付く', 'つく', '動詞'],
    ]) {
      const { phrase } = rows.find((row) => row.phrase[0] === ja);
      const tokens = wordGuideModule.guidePhraseTokens(phrase);
      assert.ok(
        tokens.some((t) => t.b === key && t.p === part && t.r === reading && t.c),
        ja,
      );
    }
    assert.equal(
      rows.filter(
        (row) =>
          row.word === '背' &&
          row.sound === 'せい' &&
          wordGuideModule
            .guidePhraseTokens(row.phrase)
            ?.some((t) => t.s === '背' && t.r === 'せい'),
      ).length,
      3,
    );
  });

  it('leaves old lines and malformed or incomplete cuts unlinked and never mutates a stored phrase', () => {
    const read = wordGuideModule.guidePhraseTokens;
    const line = ['花が咲く', 'はながさく', 'flowers bloom'];
    const cuts = [
      [1, 2, 1],
      [1, 1, -10],
      [2, 2, 3],
    ];
    const stored = Object.freeze([...line, Object.freeze(cuts.map((c) => Object.freeze(c)))]);
    const first = read(stored);
    first[0].f[0].r = 'ほか';
    assert.equal(read(stored)[0].f[0].r, 'はな');
    for (const bad of [
      null,
      'text',
      [],
      line,
      [...line, []],
      [...line, cuts.slice(1)],
      [line[0], 'はながさ', line[2], cuts],
      [line[0], 'はながさくよ', line[2], cuts],
      [line[0], 'はなをさく', line[2], cuts],
      [line[0], line[1], '', cuts],
      ...[
        null,
        [1],
        [1, 2, 0],
        [1, 2, 100],
        [1, 2, 10],
        [1, 0, 1],
        [1, -1, 1],
        [1.5, 2, 1],
        [NaN, 2, 1],
        [1, 2, 1, {}],
        [1, 2, 1, '別の語'],
        [1, 2, -14],
      ].map((cut) => [...line, [cut, ...cuts.slice(1)]]),
    ]) {
      assert.equal(read(bad), null);
    }
  });
});

describe('passage notes for words missing from the bundled dictionaries', () => {
  const data = (name) =>
    JSON.parse(readFileSync(resolve(CORRIDOR, 'data/' + name + '.json'), 'utf8'));
  const article = (file) => ({ ...data('articles/' + file), file: file + '.json' });
  const notes = wordGuideModule.articleWordNote;
  const notesByKey = new Function(
    corridorDeclarations('modules/word-guide.mjs', ['ARTICLE_READING_NOTES']) +
      '; return ARTICLE_READING_NOTES;',
  )();
  it('every note has a real reader position, an independent word link and a spelling outside both dictionaries', () => {
    const dict = data('share_alike/dict').words,
      old = data('share_alike/words').words;
    // the notes were written where no list had a meaning; a line checked since then may stand beside one
    const checked = new Set(
      JSON.parse(readFileSync(resolve(CORRIDOR, 'tools/word-corrections.json'), 'utf8')).words.map(
        ([word]) => word,
      ),
    );
    const full = data('share_alike/dict-v2/index').entries;
    const extra = new Set(full.flatMap((row) => [row[1], ...row[4], ...row[5]]));
    // M12 (2026-12-25): the article-entries path has since given some of these words a full entry. A note stays outside
    // the base dictionary; where such an entry now holds its spelling, the reader opens the entry and shows no note
    // (readerStudyNote returns nothing once the full dictionary has rows for the form)
    const listed = new Set(
      JSON.parse(
        readFileSync(resolve(CORRIDOR, 'tools/dictionary-v2-article-entries.json'), 'utf8'),
      ).entries.map((entry) => entry.seq),
    );
    const added = new Set(
      full.filter((row) => listed.has(row[0])).flatMap((row) => [row[1], ...row[4], ...row[5]]),
    );
    const outside = (form) => !extra.has(form) || added.has(form);
    const formsByKey = new Function(
      corridorDeclarations('modules/word-guide.mjs', ['ARTICLE_FORM_NOTES']) +
        '; return ARTICLE_FORM_NOTES;',
    )();
    const printed = new Set(),
      formsIn = new Set(),
      rules = new Set();
    let explained = 0;
    const witnessed = new Set(),
      books = new Set();
    let total = 0;
    for (const [index, group, dir] of [
      ['index', 'articles', ''],
      ['library-candidates/index', 'candidateRows', 'library-candidates/'],
      ['archive-index', 'articles', ''],
    ]) {
      for (const r of data('articles/' + index)[group]) {
        const file = dir + r.file,
          p = { ...r, ...data('articles/' + file.slice(0, -5)), file };
        p.tokens.forEach((t, i) => {
          if (!t.c) return;
          const note = notes(p, i);
          if (!note) return;
          if (note.baseReading) {
            const key = [t.b, t.s, t.r].join(' ');
            const [pos, base, uses] = formsByKey.get(key);
            assert.equal(t.p, pos);
            assert.equal(note.baseReading, base);
            assert.equal(dict[t.b], undefined, key);
            assert.ok((!old[t.b]?.g || checked.has(t.b)) && outside(t.b), key);
            assert.ok(dict[note.related]?.r && dict[note.related].m?.[0], note.related);
            assert.ok(note.lead && [...note.lead].length <= 24, key);
            assert.match(note.ja, /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u);
            assert.match(note.en, /[a-z]/iu);
            const before = p.tokens
              .slice(Math.max(0, i - 8), i)
              .map((q) => q.s)
              .join('');
            const after = p.tokens
              .slice(i + 1, i + 9)
              .map((q) => q.s)
              .join('');
            const rule = uses.find(
              ([left, right]) => before.endsWith(left) && after.startsWith(right),
            );
            assert.ok(rule);
            assert.deepEqual(rule.slice(2), [note.lead, note.ja, note.en, note.related]);
            rules.add(rule);
            printed.add(key);
            formsIn.add(p.id);
            explained++;
            return;
          }
          total++;
          books.add(p.id);
          const key = t.s + ' ' + t.r;
          assert.equal(t.s, t.b);
          assert.equal(notesByKey.get(key)?.[0], t.p);
          if (witnessed.has(key)) return;
          witnessed.add(key);
          assert.equal(dict[t.b], undefined, key);
          assert.ok((!old[t.b]?.g || checked.has(t.b)) && outside(t.b), key);
          assert.ok(dict[note.related]?.r && dict[note.related].m?.[0], note.related);
          assert.ok(note.lead && [...note.lead].length <= 24, key);
          assert.match(note.ja, /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u);
          assert.match(note.en, /[a-z]/iu);
        });
      }
    }
    assert.deepEqual(witnessed, new Set(notesByKey.keys()));
    assert.ok(witnessed.size >= 155);
    assert.ok(total >= 774 && books.size >= 176);
    assert.deepEqual(printed, new Set(formsByKey.keys()));
    assert.equal(
      rules.size,
      [...formsByKey.values()].reduce((n, v) => n + v[2].length, 0),
    );
    assert.ok(printed.size >= 93 && rules.size >= 139 && explained >= 339 && formsIn.size >= 198);
  });
  it('uses the printed ending even when the dictionary door shows the same base in all three passages', () => {
    const expected = [
      ['bunki-graded-n4-market', 62, '読める', 'can’t read', '読む'],
      ['bunki-graded-n3-town', 85, '読める', 'couldn’t read', '読む'],
      ['bunki-essay-n2-mountain', 193, '読める', 'could read', '読む'],
      ['bunki-graded-n5-morning', 62, 'ござる', 'good morning', 'おはよう'],
      ['bunki-graded-n3-gratitude-week', 96, 'ござる', 'thank you', 'ありがとう'],
      ['bunki-read-n1-soai-nobel', 142, '重ね合わせる', 'can’t be superimposed', '重ねる'],
      ['bunki-read-n2-sleep-memory', 374, '知らす', 'wasn’t told', '知らせる'],
      ['bunki-read-n2-sleep-memory', 382, '知らす', 'to be told', '知らせる'],
      ['real-tsurezure', 137, '書き留める', 'to jot down', '書く'],
    ];
    const code =
      corridorDeclarations('modules/dictionary.mjs', [
        'readerStudyNote',
        'readerWordNote',
        'readerDoorGloss',
        'readerDoorLead',
        'readerTokenState',
      ]) + corridorDeclarations('corridor.js', ['readerTokenLead', 'readerTokenGloss']);
    for (const [name, i, base, lead, related] of expected) {
      const p = article(name),
        t = p.tokens[i];
      const note = notes(p, i);
      assert.equal(t.b, base);
      assert.equal(note?.lead, lead);
      assert.equal(note.related, related);
      const door = t.b === t.s ? t : { ...t, s: base, r: note.baseReading, inflected: t.s };
      const TOKEN_CONTEXT = new WeakMap([[t, { passage: p.id, tokens: p.tokens, index: i }]]);
      const D = {
        passages: [p],
        dict: {},
        words: {},
        dictionaryIndex: {},
        dictionaryMode: 'worker',
        dictionaryCompleteForms: new Set(),
      };
      const S = {
        view: 'reader',
        passageId: p.id,
        dials: { furigana: 0 },
        glossed: new Set([i]),
        deepWords: {},
      };
      const env = {
        S,
        D,
        TOKEN_CONTEXT,
        articleWordNote: notes,
        dictionaryRowsForForm: () => [['1234']],
        readingToken: () => door,
        tokenReading: (x) => x.r,
        readerQuickRecord: () => null,
        readerQuickRecordAsRead: () => null,
        boxLeadGloss: () => '',
      };
      const api = new Function(
        ...Object.keys(env),
        code +
          ';return {readerStudyNote,readerWordNote,readerTokenLead,readerTokenGloss,readerTokenState};',
      )(...Object.values(env));
      const original = JSON.stringify([t, door, S, D]);
      assert.equal(api.readerTokenLead(t), lead);
      assert.equal(api.readerTokenGloss(t), lead);
      assert.ok(api.readerTokenState(t, i, 'word').includes(lead));
      assert.equal(api.readerWordNote(p, t, door)?.lead, lead);
      assert.equal(api.readerWordNote(p, t)?.lead, lead);
      assert.equal(api.readerStudyNote({ ...t }, door), null);
      for (const changes of [
        { inflected: 'other' },
        { b: '他' },
        { r: 'ほか' },
        { s: 'その他' },
        { seq: '1' },
        { te: [] },
        { sense: {} },
        { noFit: true },
        { readerChoice: {} },
        { unfit: true },
      ]) {
        assert.equal(
          api.readerStudyNote(t, { ...door, ...changes }),
          null,
          JSON.stringify(changes),
        );
      }
      if (t.b !== t.s) assert.equal(api.readerStudyNote(t, { ...door, inflected: '' }), null);
      assert.equal(JSON.stringify([t, door, S, D]), original);
      S.deepWords[t.b] = { m: ['saved'] };
      assert.equal(api.readerTokenLead(t), '');
      delete S.deepWords[t.b];
      D.dictionaryCompleteForms.add(t.b);
      assert.equal(api.readerTokenGloss(t), '');
    }
  });
  it('keeps rhetorical, passive and restricted forms local to the exact neighboring text', () => {
    const form = (s, r, b, left, right, overrides = {}) => {
      const p = {
        id: 'story',
        source: 'aozorabunko-clean',
        file: 'story.json',
        tokens: [{ s: left }, { s, r, b, p: '動詞', c: true }, { s: right }],
        ...overrides,
      };
      return notes(p, 1)?.lead || '';
    };
    for (const left of ['では', 'じゃあ']) {
      assert.equal(form('ござい', 'ござい', 'ござる', left, 'ませんか'), 'isn’t that so?');
      assert.equal(form('ござい', 'ござい', 'ござる', left, 'ません。'), 'polite negative');
    }
    assert.equal(form('ござい', 'ござい', 'ござる', 'と云ったら', 'ません。'), 'beyond words');
    assert.equal(form('打ち砕か', 'うちくだか', '打ち砕く', '希望が', 'れた'), 'to be shattered');
    assert.equal(form('打ち砕か', 'うちくだか', '打ち砕く', '希望を', 'ない'), '');
    assert.equal(form('称え', 'たたえ', '称える', '功績が', 'られた'), 'to be praised');
    assert.equal(form('称え', 'たたえ', '称える', 'ぬとも', 'られている'), '');
    assert.equal(form('作れ', 'つくれ', '作れる', '今年', 'り'), '');
    assert.equal(form('採れ', 'とれ', '採れる', 'ここでしか', 'ない'), 'available only here');
    assert.equal(form('採れ', 'とれ', '採れる', '海でしか', 'ない'), '');
    assert.equal(form('採れ', 'とれ', '採れる', 'ここでしか', 'ない', { paras: [1] }), '');
    for (const bad of [{ paras: [2] }, { file: '' }, { source: 'private' }]) {
      assert.equal(form('読め', 'よめ', '読める', '字が', 'ない', bad), '');
    }
    assert.equal(form('読め', 'よめ', '読む', '字が', 'ない'), '');
    assert.equal(form('読め', 'よみ', '読める', '字が', 'ない'), '');
  });
  it('the spelling, reading, adjacent words and source must agree', () => {
    const body = article('bunki-essay-n2-feel-jingu-musubi'),
      at = body.tokens.findIndex((t) => t.s === '産霊');
    assert.equal(notes(body, at).lead, 'life-giving power');
    const one = (change = {}) => ({ ...body, tokens: [{ ...body.tokens[at], ...change }] });
    for (const delta of [
      { p: '動詞' },
      { r: 'むすび' },
      { r: '' },
      { c: false },
      { b: '結び' },
      { s: 'むすひ' },
    ])
      assert.equal(notes(one(delta), 0), null);
    for (const delta of [
      { file: '' },
      { source: 'private' },
      { source: 'ja.wikinews' },
      { id: 'private' },
    ])
      assert.equal(notes({ ...one(), ...delta }, 0), null);
    for (const bad of [-1, 1, 0.5, null, '0']) assert.equal(notes(one(), bad), null);
    const context = article('bunki-read-n3-gojuon-sanskrit');
    const i = context.tokens.findIndex((t) => t.s === '音図');
    assert.equal(notes(context, i).related, '図表');
    assert.equal(notes({ ...context, paras: [i] }, i), null);
    assert.equal(notes({ ...context, tokens: [context.tokens[i]] }, 0), null);
    const en = (file, w) => {
      const p = article(file);
      return notes(
        p,
        p.tokens.findIndex((t) => t.s === w),
      )?.en;
    };
    assert.match(en('bunki-essay-n1-kojiki-power', '神代'), /じんだい/u);
    assert.match(en('bunki-essay-n2-kojiki-myth-history', '神代'), /かみよ/u);
    assert.match(en('bunki-read-n1-strange-loop', '捧げもの'), /Bach/u);
    assert.match(en('bunki-read-n1-neocognitron', '読み取る'), /image/u);
    assert.equal(notes(article('archive/wikinews-4493'), 216), null);
    assert.equal(notes(article('archive/wikinews-17581'), 182), null);
  });
  it('the reader, a word slip, and the spoken state concur without lending the note to a saved or numbered answer', () => {
    const p = article('bunki-graded-n3-zoka-sanjin-morning'),
      at = p.tokens.findIndex((t) => t.s === '独神');
    const token = p.tokens[at],
      TOKEN_CONTEXT = new WeakMap([[token, { tokens: p.tokens, index: at, passage: p.id }]]);
    let loaded = [];
    const D = {
      passages: [p],
      words: { 独神: { r: token.r, g: '' } },
      dict: {},
      dictionaryIndex: { shardCount: 16 },
      dictionaryMode: 'worker',
      dictionaryCompleteForms: new Set(),
    };
    const S = {
      view: 'reader',
      passageId: p.id,
      dials: { furigana: 0 },
      glossed: new Set([at]),
      deepWords: {},
    };
    const code = corridorDeclarations('modules/dictionary.mjs', [
      'readerStudyNote',
      'readerDoorGloss',
      'readerDoorLead',
      'readerWordNote',
      'readerTokenState',
    ]);
    const env = {
      D,
      S,
      TOKEN_CONTEXT,
      articleWordNote: notes,
      dictionaryRowsForForm: () => loaded,
      readingToken: (t) => t,
      tokenReading: (t) => t.r,
      kataToHira: (s) => s,
      readerQuickRecord: () => ({ r: token.r, m: [] }),
      readerQuickRecordAsRead: () => null,
      readerGlossMissText: () => 'unlisted',
      readerReadingMissText: () => 'different reading',
      boxLeadGloss: () => '',
    };
    const api = new Function(
      ...Object.keys(env),
      code +
        ';return {readerStudyNote,readerDoorGloss,readerDoorLead,readerWordNote,readerTokenState};',
    )(...Object.values(env));
    const use = (door = token) => api.readerStudyNote(token, door);
    const before = JSON.stringify([p, D, S]);
    const lead = 'a solitary deity';
    assert.equal(api.readerDoorLead(token), lead);
    assert.equal(api.readerDoorGloss(token), lead);
    assert.equal(api.readerWordNote(p, token).lead, lead);
    assert.equal(api.readerTokenState(token, at, 'word'), lead);
    assert.equal(JSON.stringify([p, D, S]), before);
    for (const marker of [
      { seq: '1' },
      { sense: { seq: '1' } },
      { senseName: true },
      { r: 'ほか' },
      { b: '別' },
      { s: 'ほか' },
      { noFit: true },
      { unfit: true },
      { kanjiOnly: true },
      { te: [] },
      { several: ['a', 'b'] },
    ])
      assert.equal(use({ ...token, ...marker }), null);
    assert.equal(api.readerStudyNote({ ...token }), null);
    p.wordNotes = [{ surface: token.s, note: { en: 'Editor’s note' } }];
    assert.equal(api.readerWordNote(p, token).en, 'Editor’s note');
    delete p.wordNotes;
    for (const [map, answer] of [
      [S.deepWords, { m: ['kept'] }],
      [D.dict, { r: token.r, m: ['quick'] }],
      [D.words, { r: token.r, g: 'text' }],
    ]) {
      const old = map[token.b];
      map[token.b] = answer;
      assert.equal(use(), null);
      assert.equal(map[token.b], answer);
      map[token.b] = old;
    }
    S.passageId = 'elsewhere';
    assert.equal(use(), null);
    S.passageId = p.id;
    S.view = 'search';
    assert.equal(use(), null);
    S.view = 'reader';
    D.dictionaryCompleteForms.add(token.b);
    loaded = [['1234']];
    assert.equal(use(), null);
    loaded = [];
    assert.equal(use().lead, lead);
    D.passages = [{ ...p, tokens: p.tokens.slice() }];
    assert.equal(use(), null);
  });
  it('a note can open its own related entry offline and keep the original retry without carrying article context', () => {
    const p = article('bunki-essay-n2-feel-jingu-musubi');
    const index = p.tokens.findIndex((t) => t.s === '産霊');
    const source = corridorDeclarations('corridor.js', [
      'readerKanjiDoors',
      'readerChoiceContext',
      'renderWordNode',
    ]);
    for (const state of ['none', 'unavailable', 'choose', 'moved', 'pending']) {
      const choice = { index, passage: p.id, state };
      const node = { id: '産霊', from: { passage: p.id, index }, readerChoice: choice };
      const opened = [],
        D = { kanji: { 産: {}, 霊: {} }, dict: { 生命: { r: 'せいめい', m: ['life'] } } },
        S = { stack: [node] };
      const el = (tag, cls, text) => {
        const n = new FakeElement(tag, cls, text);
        n.prepend = (...children) => n.children.unshift(...children);
        n.setAttribute = (name, value) => {
          n[name] = value;
        };
        n.isConnected = true;
        return n;
      };
      const box = el('div', 'reader-choice');
      const retry = el('button', 'dictionary-retry');
      if (state === 'unavailable') box.append(retry);
      box.querySelector = () => null;
      const sheet = { querySelector: (s) => (s === '#reader-choice' ? box : null) };
      const credits = [];
      const host = {
        renderReaderChoice: () => {},
        toSources: (target, credit) => {
          assert.equal(target, sheet);
          credits.push(credit);
        },
        document: { createTextNode: (s) => s },
        D,
        S,
        el,
        tx: (ja, en) => en,
        teacherSentence: () => ({ p, start: 0, index, end: index + 1 }),
        readerChoiceTokenHolds: () => true,
        readerWordNote: () => notes(p, index),
        readerContextEnglish: () => {},
        go: (...args) => opened.push(args),
      };
      new Function(...Object.keys(host), source + ';return renderWordNode;')(
        ...Object.values(host),
      )(sheet, node);
      const links = box.findAll((n) => n.id === 'reader-related-word');
      const characters = box.findAll((n) => n.dataset.readerKanji);
      if (!['none', 'unavailable'].includes(state)) {
        assert.equal(characters.length, 0);
        assert.equal(links.length, 0);
        assert.equal(credits.length, 0);
        continue;
      }
      assert.equal(links.length, 1);
      assert.deepEqual(
        characters.map((n) => n.children[0].textContent),
        ['産', '霊'],
      );
      assert.equal(credits.length, 1);
      assert.match(credits[0].textContent, /^Note: Bunki$/u);
      assert.equal(box.findAll((n) => n.className === 'dictionary-credit').length, 0);
      if (state === 'unavailable') assert.ok(box.children.includes(retry));
      assert.equal(
        box.findAll((n) => n.className === 'reader-note-meaning')[0].textContent,
        'life-giving power',
      );
      const [link] = links;
      assert.equal(link.dataset.uiContentValue, '生命|せいめい');
      assert.equal(
        link.children.map((n) => (typeof n === 'string' ? n : n.textContent)).join(''),
        'Related word 生命 せいめい',
      );
      link.click();
      assert.deepEqual(opened[0][0], { t: 'word', id: '生命' });
      assert.equal(opened[0][1].inheritSourceContext, false);
      assert.equal(opened[0][1].invoker, link);
      assert.equal(choice.state, state);
      choice.state = 'pending';
      link.click();
      choice.state = state;
      S.stack.push({});
      link.click();
      S.stack.pop();
      link.isConnected = false;
      link.click();
      assert.equal(opened.length, 1);
    }
  });
  it('keeps the printed kanji in order, even when a reference arrives after the quick entries', async () => {
    const src = corridorDeclarations('corridor.js', ['readerKanjiDoors']);
    const { kanji } = data('share_alike/kanji');
    const classical = new Map(
      data('share_alike/reference-extra').kanjiFacts.map(([c, , number]) => [c, number]),
    );
    const firstRare = [...classical.keys()].find((c) => c.codePointAt(0) > 0xffff && !kanji[c]);
    assert(firstRare);
    assert(kanji['国'] && kanji['学'] && !kanji['國'] && classical.has('國'));
    const mount = (state = 'none', s = '国國学國び', failed = false) => {
      const D = { kanji },
        choice = { state },
        node = { readerChoice: choice },
        S = { stack: [node] };
      const visited = [];
      let finish,
        valid = true;
      const el = (...args) => {
        const b = new FakeElement(...args);
        b.isConnected = true;
        b.setAttribute = (name, v) => {
          b[name] = v;
        };
        b.insertBefore = (child, before) => b.children.splice(b.children.indexOf(before), 0, child);
        const append = b.append.bind(b);
        b.append = (...nodes) => {
          append(...nodes);
          for (const n of nodes) if (n instanceof FakeElement) n.parentNode = b;
        };
        return b;
      };
      const box = el('div', 'reader-choice-context');
      const host = {
        D,
        S,
        el,
        tx: (ja, en) => en,
        go: (...args) => visited.push(args),
        readerChoiceTokenHolds: () => valid,
        referenceExtraTask: new Promise((resolve) => {
          finish = () => {
            D.referenceExtra = {};
            resolve(true);
          };
        }),
        kanjiReferenceRows: () => ({ classical }),
      };
      let newLoads = 0;
      const previous = host.referenceExtraTask;
      if (failed) host.referenceExtraTask = null;
      host.loadReferenceExtra = () => {
        newLoads++;
        return previous;
      };
      const call = new Function(...Object.keys(host), src + ';return readerKanjiDoors;')(
        ...Object.values(host),
      );
      const refresh = call(box, node, { s, b: '別', c: true });
      const buttons = () => box.findAll((b) => b.dataset.readerKanji);
      const printed = () =>
        buttons()
          .map((b) => {
            assert.equal(b.children.length, 1);
            assert.equal(b.children[0].lang, 'ja');
            return b.children[0].textContent;
          })
          .join('');
      return {
        finish,
        refresh,
        newLoads: () => newLoads,
        buttons,
        printed,
        box,
        visited,
        node,
        S,
        move: () => {
          valid = false;
        },
      };
    };
    for (const state of ['none', 'unavailable']) {
      const a = mount(state);
      assert.equal(a.printed(), '国学');
      const last = a.buttons().at(-1);
      a.finish();
      await Promise.resolve();
      assert.equal(a.printed(), '国國学');
      assert.equal(a.buttons().at(-1), last);
      assert.equal(a.box.childElementCount, 1);
      const b = a.buttons()[1];
      assert.equal(b.id, 'reader-kanji-22283');
      assert.equal(b.type, 'button');
      assert.equal(b.dataset.uiContentValue, '國');
      assert.match(b['aria-label'], /國/u);
      b.click();
      assert.deepEqual(a.visited[0][0], { t: 'kanji', id: '國' });
      assert.equal(a.visited[0][1].invoker, b);
      assert.equal(a.visited[0][1].inheritSourceContext, false);
      a.S.stack.push({});
      b.click();
      a.S.stack.pop();
      a.node.readerChoice.state = 'pending';
      b.click();
      a.node.readerChoice.state = state;
      b.isConnected = false;
      b.click();
      b.isConnected = true;
      a.move();
      b.click();
      assert.equal(a.visited.length, 1);
    }
    for (const failed of [false, true]) {
      const page = mount('none', '國学', failed);
      assert.equal(page.newLoads(), failed ? 1 : 0);
      const original = page.buttons()[0];
      page.box.isConnected = false;
      page.S.stack.push({});
      page.finish();
      await Promise.resolve();
      assert.equal(page.printed(), '学');
      page.box.isConnected = true;
      page.refresh();
      assert.equal(page.printed(), '学');
      page.S.stack.pop();
      page.refresh();
      page.refresh();
      assert.equal(page.printed(), '國学');
      assert.equal(page.buttons()[1], original);
      assert.equal(page.newLoads(), failed ? 1 : 0);
    }
    const rare = mount('none', firstRare);
    assert.equal(rare.printed(), '');
    rare.finish();
    await Promise.resolve();
    assert.equal(rare.printed(), firstRare);
    assert.equal(rare.buttons()[0].id, 'reader-kanji-' + firstRare.codePointAt(0));
    for (const state of ['pending', 'moved', 'choose']) {
      const a = mount(state);
      a.finish();
      await Promise.resolve();
      assert.equal(a.printed(), '');
    }
    for (const reason of ['detach', 'move', 'other entry', 'retry']) {
      const f = mount('none', '國');
      if (reason === 'detach') f.box.isConnected = false;
      if (reason === 'move') f.move();
      if (reason === 'other entry') f.S.stack.push({});
      if (reason === 'retry') f.node.readerChoice.state = 'pending';
      f.finish();
      await Promise.resolve();
      assert.equal(f.printed(), '');
      assert.equal(f.box.childElementCount, 0);
    }
    const kana = mount('none', 'かなAI々');
    kana.finish();
    await Promise.resolve();
    assert.equal(kana.box.childElementCount, 0);
    const rules = readFileSync(resolve(CORRIDOR, 'rooms/read.css'), 'utf8');
    const declaration = rules.split('button.reader-kanji-link {')[1].split('}')[0];
    for (const required of [
      'min-height: 48px',
      'min-width: 48px',
      'max(28px',
      'background: transparent',
      'color: var(--color-ink)',
    ])
      assert.ok(declaration.includes(required), required);
    assert.match(
      rules,
      /button\.reader-kanji-link:focus-visible\s*\{[^}]*outline: 2px solid currentColor/u,
    );
  });
});

class FakeElement {
  constructor(tag, cls = '', text = '') {
    this.tagName = String(tag).toUpperCase();
    this.className = cls || '';
    this.textContent = text == null ? '' : String(text);
    this.dataset = {};
    this.children = [];
    this.listeners = new Map();
    this.type = '';
    this.lang = '';
  }

  setAttribute(name, value) {
    this[name] = String(value);
  }

  get childElementCount() {
    return this.children.length;
  }

  append(...nodes) {
    for (const node of nodes) {
      if (node == null) continue;
      this.children.push(node);
    }
  }

  addEventListener(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(fn);
  }

  click() {
    for (const fn of this.listeners.get('click') || []) fn({ target: this, currentTarget: this });
  }

  findAll(predicate, out = []) {
    if (predicate(this)) out.push(this);
    for (const child of this.children) {
      if (child instanceof FakeElement) child.findAll(predicate, out);
    }
    return out;
  }
}

function makeFakeHost({ lang = 'en', D = {}, fetchData, go, exampleFnv } = {}) {
  const el = (tag, cls, text) => new FakeElement(tag, cls, text);
  const tx = (ja, en) => (lang === 'ja' ? ja : en);
  const withEn = (node, en) => {
    if (lang !== 'ja') node.textContent = tx(node.textContent, en);
    return node;
  };
  return {
    getD: () => D,
    el,
    fetchData: fetchData || (() => Promise.reject(new Error('unexpected fetchData'))),
    go: go || (() => {}),
    tx,
    withEn,
    exampleFnv: exampleFnv || realExampleFnv,
  };
}

describe('work before a word opens', () => {
  it('reads only the requested rows, plain spelling first, including alternatives and endings', () => {
    const reads = [];
    const list = new Proxy(
      {
        '年; 年、年': { r: 'ねん; とし' },
        '～年': { r: '～ねん' },
        年: { r: 'とし' },
        '年～': { r: 'ねん～' },
        別: { r: 'べつ' },
        '朝; 明日': { r: 'あさ' },
      },
      {
        get(target, key) {
          reads.push(key);
          return target[key];
        },
      },
    );
    const rows = wordGuideModule.listRows(list, '年');
    expect(rows.map(({ plain, readings }) => [plain, readings])).toEqual([
      [true, ['とし']],
      [false, ['ねん', 'とし']],
      [false, ['ねん']],
      [false, ['ねん']],
    ]);
    expect(wordGuideModule.listRows(list, '年')[0]).toBe(rows[0]);
    expect(wordGuideModule.listRows(list, '～年')).toEqual([]);
    expect(wordGuideModule.listRows(list, 'constructor')).toEqual([]);
    expect(reads.sort()).toEqual(['年', '年; 年、年', '～年', '年～'].sort());
    expect(wordGuideModule.listRows({ 年: { r: 'ねん' } }, '年')[0].readings).toEqual(['ねん']);
  });

  it('checks spellings before opening the records of longer words', () => {
    const reads = [];
    const dict = new Proxy(
      {
        付ける: { r: 'つける', m: ['attach'] },
        学校: { r: 'がっこう', m: ['school'] },
        '～付ける': { r: 'つける', m: ['attach'] },
        気を付ける: { r: 'きをつける', m: ['take care'] },
      },
      {
        get(target, key) {
          reads.push(key);
          return target[key];
        },
      },
    );
    wordGuideModule.configureWordGuideHost(makeFakeHost({ D: { dict } }));
    expect(wordGuideModule.wordsBuiltOn('付ける', 'つける').map((row) => row.word)).toEqual([
      '気を付ける',
    ]);
    expect([...new Set(reads)]).toEqual(['気を付ける']);
  });
});

describe('modules/word-guide.mjs — zero-import leaf with injected exampleFnv and working guide links', () => {
  it('has zero static imports, zero re-exports, and zero dynamic import() calls', () => {
    const source = readFileSync(WORD_GUIDE_PATH, 'utf8');
    const sf = ts.createSourceFile(
      WORD_GUIDE_PATH,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
    const forbidden = [];
    const walk = (node) => {
      if (ts.isImportDeclaration(node)) {
        forbidden.push(`static import: ${node.getText(sf)}`);
      } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
        forbidden.push(`re-export: ${node.getText(sf)}`);
      } else if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword
      ) {
        forbidden.push(`dynamic import: ${node.getText(sf)}`);
      }
      ts.forEachChild(node, walk);
    };
    walk(sf);
    expect(forbidden).toEqual([]);
  });

  it('wires configureWordGuideHost from corridor.js boot() with existing exampleFnv', () => {
    const bootSrc = corridorDeclarations('corridor.js', ['boot']);
    assert.match(bootSrc, /configureWordGuideHost\(/u);
    assert.match(bootSrc, /\bexampleFnv\b/u);
    assert.equal(typeof wordGuideModule.configureWordGuideHost, 'function');
  });

  it('validates host contract fail-closed when required helpers are missing', () => {
    assert.equal(typeof wordGuideModule.configureWordGuideHost, 'function');
    expect(() => wordGuideModule.configureWordGuideHost(null)).toThrow(TypeError);
    expect(() => wordGuideModule.configureWordGuideHost({})).toThrow(TypeError);
    expect(() =>
      wordGuideModule.configureWordGuideHost({
        ...makeFakeHost(),
        exampleFnv: null,
      }),
    ).toThrow(TypeError);
  });

  it('uses injected exampleFnv against real committed shards, isolates homograph readings, and guards Object.prototype keys', async () => {
    const fnvCalls = [];
    const fetchedPaths = [];
    const host = makeFakeHost({
      exampleFnv: (word) => {
        fnvCalls.push(word);
        return realExampleFnv(word);
      },
      fetchData: async (relPath) => {
        fetchedPaths.push(relPath);
        const abs = resolve(CORRIDOR, relPath);
        const raw = readFileSync(abs, 'utf8');
        return { ok: true, status: 200, json: async () => JSON.parse(raw) };
      },
    });
    wordGuideModule.configureWordGuideHost(host);

    expect(wordGuideModule.wordGuideRows('市場')).toBeUndefined();
    await wordGuideModule.loadWordGuide('市場');

    const expectedShard = `data/proprietary_safe/word-guide/w-${String(realExampleFnv('市場')).padStart(2, '0')}.json`;
    expect(fetchedPaths).toEqual([expectedShard]);
    expect(fnvCalls.filter((w) => w === '市場').length).toBeGreaterThanOrEqual(2);

    const ichiba = wordGuideModule.wordGuide('市場', 'いちば');
    const shijou = wordGuideModule.wordGuide('市場', 'しじょう');
    expect(ichiba).toBeTruthy();
    expect(shijou).toBeTruthy();
    expect(ichiba[0]).toBe('いちば');
    expect(shijou[0]).toBe('しじょう');
    expect(ichiba[1]).not.toBe(shijou[1]);

    // No reading -> nothing guessed
    expect(wordGuideModule.wordGuide('市場', '')).toBeNull();
    // Prototype keys must not leak Function values from Object.prototype
    await wordGuideModule.loadWordGuide('toString');
    await wordGuideModule.loadWordGuide('constructor');
    expect(wordGuideModule.wordGuideRows('toString')).toEqual([]);
    expect(wordGuideModule.wordGuideRows('constructor')).toEqual([]);
  });

  it('gives every N5–N2 headword usage for its own reading, including the combined and annotated entries', async () => {
    const load = (rel) => JSON.parse(readFileSync(resolve(CORRIDOR, rel), 'utf8'));
    const dict = load('data/share_alike/dict.json').words;
    const paths = new Set();
    const host = makeFakeHost({
      D: { dict },
      fetchData: async (rel) => {
        assert.ok(!paths.has(rel), rel);
        paths.add(rel);
        return { ok: true, json: async () => load(rel) };
      },
    });
    wordGuideModule.configureWordGuideHost(host);
    const covered = { N5: 0, N4: 0, N3: 0, N2: 0 };
    for (const [word, entry] of Object.entries(dict)) {
      if (!Object.hasOwn(covered, entry.jlpt)) continue;
      await wordGuideModule.loadWordGuide(word);
      const guide = wordGuideModule.wordGuide(word, entry.r);
      assert.ok(guide, word);
      assert.ok(guide[1].trim(), word);
      const sheet = new FakeElement('article');
      assert.equal(wordGuideModule.renderWordUse(sheet, guide), true, word);
      const phrases = sheet.findAll((el) => el.className === 'use-ja');
      const english = sheet.findAll((el) => el.className === 'use-en');
      assert.equal(phrases.length, 3, word);
      assert.equal(phrases.length, english.length, word);
      assert.equal(phrases.length, guide[2].length, word);
      for (const [j, [ja, kana, en]] of guide[2].entries()) {
        assert.equal(phrases[j].textContent, ja, word);
        assert.equal(phrases[j].dataset.kana, kana, word);
        assert.equal(english[j].textContent, en, word);
        // The phrase voice receives these pauses. Keep them aligned with the
        // written Japanese and check every spoken span, including short replies.
        const breaks = kana.match(/[、。？！・]/gu) || [];
        if (breaks.length) assert.deepEqual(breaks, ja.match(/[、。？！・]/gu), word);
        const sounds = kana.replace(/[。？！]$/u, '').split(/[、。？！・]/u);
        for (const sound of sounds) assert.match(sound, /^[ぁ-ゖァ-ヶー]+$/u, word);
        assert.match(en, /[A-Za-z]/u, word);
      }
      assert.equal(wordGuideModule.wordGuide(word, entry.r + 'よみ'), null, word);
      covered[entry.jlpt]++;
    }
    assert.deepEqual(covered, { N5: 706, N4: 659, N3: 2046, N2: 1745 });
    assert.equal(paths.size, 16);
    for (const [word, ja, sound] of [
      ['〜 (まる) ごと', 'りんごをまるごと食べた。', 'りんごをまるごとたべた'],
      ['〜(日本) 式', '日本式のお風呂に入った。', 'にほんしきのおふろにはいった'],
      ['～人', '父は日本人です。', 'ちちはにほんじんです'],
      ['～中', '昨日は一日中雨だった。', 'きのうはいちにちじゅうあめだった'],
      ['～沿い', '川沿いの小道を歩いた。', 'かわぞいのこみちをあるいた'],
      ['～沿い', '川に沿い、小道が続く。', 'かわにそいこみちがつづく'],
      ['～口', '木の切り口に年輪が見える。', 'きのきりくちにねんりんがみえる'],
    ]) {
      const [, , samples] = wordGuideModule.wordGuide(word, dict[word].r);
      assert(
        samples.some(([s, k]) => s === ja && k === sound),
        word,
      );
    }
    const uses = (word) => wordGuideModule.wordGuide(word, dict[word].r)[1];
    assert.match(uses('キロ; キロメートル'), /distance/iu);
    assert.match(uses('キロ; キログラム'), /weigh/iu);
    assert.notEqual(uses('～人'), uses('人'));
    assert.notEqual(uses('～中'), uses('中'));
  });

  it('loads each marked entry by its own reading and offers three bilingual uses without substituting a standalone word', async () => {
    const data = (rel) => JSON.parse(readFileSync(resolve(CORRIDOR, rel), 'utf8'));
    const dict = data('data/share_alike/dict.json').words;
    const host = makeFakeHost({
      D: { dict },
      exampleFnv: realExampleFnv,
      fetchData: async (rel) => ({ ok: true, json: async () => data(rel) }),
    });
    wordGuideModule.configureWordGuideHost(host);
    const marked = new Set();
    for (let shard = 0; shard < 16; shard++) {
      const part = data(
        'data/proprietary_safe/word-guide/w-' + String(shard).padStart(2, '0') + '.json',
      );
      for (const [key, rows] of Object.entries(part.words)) {
        assert.equal(realExampleFnv(key), shard, key);
        if (!/[～〜]/u.test(key)) continue;
        assert.ok(Object.hasOwn(dict, key), key);
        assert.ok(!marked.has(key), key);
        marked.add(key);
        const sound = dict[key].r;
        await wordGuideModule.loadWordGuide(key);
        const guide = wordGuideModule.wordGuide(key, sound);
        assert.ok(guide, key);
        assert.equal(guide[0], sound, key);
        assert.ok(guide[1].trim(), key);
        assert.equal(guide[2].length, 3, key);
        assert.equal(new Set(guide[2].map((row) => row[0])).size, 3, key);
        assert.equal(wordGuideModule.wordGuide(key, sound + 'よみ'), null, key);
        assert.ok(
          rows.some((r) => r[0] === sound),
          key,
        );
        for (const [ja, kana, en] of guide[2]) {
          assert.match(ja, /[一-鿿ぁ-んァ-ヶ]/u, key);
          assert.match(kana, /^[ぁ-ゖァ-ヶー]+$/u, key);
          assert.match(en, /[A-Za-z]/u, key);
          assert.doesNotMatch(en, /[一-鿿ぁ-んァ-ヶ]/u, key);
        }
        if (/^(?:～[ぁ-ん]+|[ぁ-ん]+～)$/u.test(sound)) {
          assert.ok(
            guide[2].some(([, kana]) => kana.includes(sound.replace('～', ''))),
            key,
          );
        }
      }
    }
    assert.ok(marked.size >= 226);
    for (const [key, phrase, reading] of [
      ['～枚', 'チケットを２枚買う', 'チケットをにまいかう'],
      ['～ずつ', '二人ずつ入る', 'ふたりずつはいる'],
      ['～港', '神戸港に入る', 'こうべこうにはいる'],
      ['～月', 'ふた月休む', 'ふたつきやすむ'],
      ['～前', '食前に飲む', 'しょくぜんにのむ'],
      ['最～', '最新の情報', 'さいしんのじょうほう'],
      ['～続く', '雨が降り続く', 'あめがふりつづく'],
      ['～番目', '何番目に並んだ？', 'なんばんめにならんだ'],
      ['～泊', 'ホテルに二泊する', 'ホテルににはくする'],
      ['～所', '発電所を見学する', 'はつでんしょをけんがくする'],
      ['～敗', '３勝２敗', 'さんしょうにはい'],
      ['～観', '人生観が変わる', 'じんせいかんがかわる'],
      ['建て', '二階建ての家', 'にかいだてのいえ'],
      ['お～', 'お水を一杯', 'おみずをいっぱい'],
    ]) {
      await wordGuideModule.loadWordGuide(key);
      const guide = wordGuideModule.wordGuide(key, dict[key].r);
      const sheet = new FakeElement('div');
      assert.equal(wordGuideModule.renderWordUse(sheet, guide), true, key);
      const rows = sheet.findAll((el) => el.className === 'use-ja');
      assert.equal(rows.length, 3, key);
      assert.ok(
        rows.some((el) => el.textContent === phrase && el.dataset.kana === reading),
        key,
      );
      assert.equal(
        sheet.findAll((el) => el.className === 'use-en' && el.textContent.trim()).length,
        3,
      );
    }
    for (const [bare, markedKey, sound, first] of [
      ['代', '～代', 'だい', '食事代を払う'],
      ['もち', '～もち', 'もち', 'もち行くよ'],
    ]) {
      await wordGuideModule.loadWordGuide(bare);
      const ordinary = wordGuideModule.wordGuide(bare, sound);
      assert.equal(ordinary[2][0][0], first);
      assert.notEqual(ordinary[1], wordGuideModule.wordGuide(markedKey, sound)[1]);
    }
    for (const [bare, markedKey] of [
      ['円', '～円'],
      ['月', '～月'],
      ['前', '～前'],
      ['一', '一～'],
      ['学部', '～学部'],
    ]) {
      await wordGuideModule.loadWordGuide(bare);
      const value = wordGuideModule.wordGuide(bare, dict[bare].r);
      assert.ok(value, bare);
      assert.notDeepEqual(value, wordGuideModule.wordGuide(markedKey, dict[markedKey].r), bare);
    }
    const front = wordGuideModule.wordGuide('前～', 'ぜん～');
    const end = wordGuideModule.wordGuide('～前', '～ぜん');
    assert.ok(front[2].some(([ja]) => ja.startsWith('前社長')));
    assert.ok(end[2].some(([ja]) => ja.startsWith('食前')));
    assert.ok(!wordGuideModule.wordGuide('～月', '～つき')[2].some(([ja]) => ja.includes('来月')));
  });

  it('renders use, mixups, built-on words, and kanji-kin links that navigate via go() and preserves honest AI credit verbatim', async () => {
    const navigations = [];
    const dict = {
      市場: { r: 'しじょう', m: ['market'], jlpt: 'N3' },
      市場調査: { r: 'しじょうちょうさ', m: ['market research'], jlpt: 'N2' },
      株式市場: { r: 'かぶしきしじょう', m: ['stock market'], jlpt: 'N2' },
      会社: { r: 'かいしゃ', m: ['company'], jlpt: 'N5' },
      会議: { r: 'かいぎ', m: ['meeting'], jlpt: 'N4' },
    };
    const host = makeFakeHost({
      lang: 'en',
      D: {
        dict,
        kanjiWords: { 会: ['会社', '会議', '会場'] },
      },
      fetchData: async (relPath) => {
        const raw = readFileSync(resolve(CORRIDOR, relPath), 'utf8');
        return { ok: true, status: 200, json: async () => JSON.parse(raw) };
      },
      go: (target, options) => navigations.push({ target, options }),
    });
    wordGuideModule.configureWordGuideHost(host);
    await wordGuideModule.loadWordGuide('市場');

    const guide = wordGuideModule.wordGuide('市場', 'しじょう');
    expect(guide).toBeTruthy();

    const sheet = new FakeElement('div', 'sheet');
    const node = { t: 'word', id: '市場', from: { t: 'read', id: 'sample-article' } };

    expect(wordGuideModule.renderWordUse(sheet, guide)).toBe(true);
    expect(sheet.findAll((n) => n.className === 'word-use-note').length).toBe(1);
    expect(sheet.findAll((n) => n.className === 'use-kana').length).toBeGreaterThan(0);

    expect(wordGuideModule.renderWordMixups(sheet, guide, node)).toBe(true);
    const mixButtons = sheet.findAll((n) => n.className === 'mix-row');
    expect(mixButtons.length).toBeGreaterThan(0);
    mixButtons[0].click();
    expect(navigations[0].target).toEqual({
      t: 'word',
      id: guide[3][0][0],
      ...(guide[3][0][1] ? { reading: guide[3][0][1] } : {}),
      from: node.from,
    });
    expect(navigations[0].options.invoker).toBe(mixButtons[0]);

    expect(wordGuideModule.renderWordsBuiltOn(sheet, '市場', 'しじょう', node)).toBe(true);
    const builtButtons = sheet.findAll((n) => n.className === 'built-row');
    expect(builtButtons.map((b) => b.dataset.guideWord)).toEqual(['市場調査', '株式市場']);
    builtButtons[0].click();
    expect(navigations[1].target).toEqual({
      t: 'word',
      id: '市場調査',
      reading: 'しじょうちょうさ',
      from: node.from,
    });

    const kin = wordGuideModule.wordsWithKanjiAs('会', 'カイ', '会話');
    expect(kin.map((row) => row.word)).toEqual(['会社', '会議']);

    const enCredit = wordGuideModule.wordGuideCredit();
    expect(enCredit.dataset.guideCredit).toBe('');
    expect(enCredit.textContent).toBe('Usage, phrases and similar words: Bunki');

    wordGuideModule.configureWordGuideHost(makeFakeHost({ lang: 'ja' }));
    const jaCredit = wordGuideModule.wordGuideCredit();
    expect(jaCredit.textContent).toBe('使い方・言いまわし・言葉のちがい：Bunki');
  });
});

describe('sentence meanings follow a verified noun, particle and verb', () => {
  const data = (path) =>
    JSON.parse(readFileSync(resolve(CORRIDOR, 'data', path + '.json'), 'utf8'));
  const { words } = data('share_alike/dict');
  const last = data('proprietary_safe/examples/s-22');
  const bank = (i) => last[i - 44000][0].map(([s, b, r, c, p, , seq]) => ({ s, b, r, c, p, seq }));
  const detail = new Map();
  function record(seq) {
    const hex = (realExampleFnv(seq) % 16).toString(16).padStart(2, '0');
    if (!detail.has(hex))
      detail.set(
        hex,
        new Map(data('share_alike/dict-v2/' + hex).entries.map((row) => [String(row[0]), row])),
      );
    return detail.get(hex).get(seq);
  }

  it('every supported phrase names a real sense for this exact headword and reading', () => {
    const uses = new Function(
      corridorDeclarations('modules/word-guide.mjs', ['VERB_USES']) + '; return VERB_USES;',
    )();
    assert(uses.size >= 11);
    let count = 0;
    for (const [base, phrases] of uses) {
      for (const [marker, nouns, seq, k, gloss, lead = 0] of phrases) {
        const entry = record(seq);
        assert.equal(entry[3][k][10][lead][0], gloss);
        assert(
          entry[3].some((s) => s[10].some(([g]) => g === words[base].m[0])),
          base,
        );
        assert.equal(
          wordGuideModule.wordSenseLead(
            { id: base, sense: { seq, k, lead } },
            base,
            words[base].r,
            [entry],
          ),
          gloss,
          base,
        );
        for (const noun of nouns.split(' ')) {
          const r = noun === '頭' ? 'あたま' : words[noun].r;
          const t = [
            { s: noun, b: noun, r, c: 1, p: '名詞' },
            { s: marker, b: marker, p: '助詞', c: 0 },
            {
              s: base === 'できる' ? 'でき' : base,
              b: base,
              r: base === 'できる' ? 'でき' : words[base].r,
              c: 1,
              p: '動詞',
            },
            { s: 'て' },
          ];
          const use = wordGuideModule.sentenceWordSense(t, 2, { b: base, r: words[base].r }, words);
          assert.equal(use?.glosses[0], gloss, noun + marker + base);
          count++;
        }
      }
    }
    assert(count >= 90);
  });
  it('distinguishes actions with a phone, a meeting, a book, a stomach and a wall in the guide itself', () => {
    const lines = Array.from({ length: 16 }, (_, shard) =>
      Object.values(
        data('proprietary_safe/word-guide/w-' + String(shard).padStart(2, '0')).words,
      ).flatMap((entries) => entries.flatMap((row) => row[2])),
    ).flat();
    for (const [ja, verb, gloss] of [
      ['胃がもたれる', 'もたれる', 'to lie heavy (on the stomach)'],
      ['壁にもたれる', 'もたれる', null],
      ['会議を開く', '開く', 'to hold (meeting, party, etc.)'],
      ['本を開く', '開く', null],
      ['電話をかける', 'かける', 'to make (a call)'],
      ['電話に出る', '出る', 'to answer (phone, door, etc.)'],
      ['靴に土が付く', '付く', 'to stick'],
      ['辞書を引く', '引く', 'to consult'],
      ['家に上がる', '上がる', 'to enter (esp. from outdoors)'],
    ]) {
      const rows = lines.filter((phrase) => phrase[0] === ja);
      assert.ok(rows.length, ja);
      for (const phrase of rows) {
        const tokens = wordGuideModule.guidePhraseTokens(phrase);
        const at = tokens.findIndex((t) => t.b === verb);
        assert.ok(at >= 2, ja);
        const door = { b: verb, r: tokens[at].r };
        const choose = (t, d = door) => wordGuideModule.sentenceWordSense(t, at, d, words);
        assert.equal(choose(tokens)?.glosses[0] ?? null, gloss, ja);
        assert.equal(choose(tokens, { ...door, seq: '123' }), null);
        assert.equal(choose(tokens, { ...door, r: 'ちがう' }), null);
        for (const mismatch of [{ p: '接尾辞' }, { r: 'ちがう' }, { seq: '123' }]) {
          assert.equal(
            choose(tokens.map((t, i) => (i === at - 2 ? { ...t, ...mismatch } : t))),
            null,
          );
        }
      }
    }
  });

  it('pins the exact sense in the real shards without changing the entry', () => {
    for (const [id, base, seq, k] of [
      [45914, '押す', '1180470', 2],
      [45856, '渡す', '1444610', 2],
      [45864, 'まく', '1303400', 2],
      [45870, '起きる', '1223640', 2],
      [45931, 'つける', '1495770', 3],
      [45832, 'できる', '1340450', 3],
      [45912, '出る', '1338240', 6],
      [45882, '下げる', '1184170', 1],
      [45917, '合わせる', '1284480', 1],
      [45959, 'つける', '1495770', 2],
    ]) {
      const tokens = bank(id);
      const at = tokens.findIndex((t) => t.b === base);
      const door = { b: base, r: words[base].r };
      const original = JSON.stringify(tokens);
      const use = wordGuideModule.sentenceWordSense(tokens, at, door, words);
      assert.equal(use?.seq, seq, id + ' ' + base);
      assert.equal(use.k, k);
      assert.deepEqual(use.candidates, [[seq, k]]);
      const entry = record(seq);
      const expected = entry[3][k][10].map((row) => row[0]);
      assert(expected.includes(use.glosses[0]), base + ' ' + use.glosses[0]);
      assert(
        entry[3].some((s) => s[10].some(([g]) => g === words[base].m[0])),
        base,
      );
      const node = { t: 'word', id: base, sense: { seq, k, lead: use.lead } };
      assert.equal(
        wordGuideModule.wordSenseLead(node, base, door.r, [entry]),
        use.glosses[0],
        base,
      );
      assert.equal(JSON.stringify(tokens), original);
      for (const bad of [
        { r: 'べつ' },
        { seq: '2' },
        { b: '別' },
        { te: [['x']] },
        { unfit: true },
        { several: true },
      ]) {
        assert.equal(
          wordGuideModule.sentenceWordSense(tokens, at, { ...door, ...bad }, words),
          null,
          base,
        );
      }
    }
  });
  it('ordinary pushing, scattering and wearing do not take a different meaning', () => {
    const tokens = bank(45914),
      at = tokens.findIndex((t) => t.b === '押す');
    const door = { b: '押す', r: 'おす' };
    for (const [offset, patch] of [
      [-1, { p: '助動詞' }],
      [-1, { s: 'が', b: 'が' }],
      [-2, { s: 'ドア', b: 'ドア', r: 'ドア' }],
      [-2, { r: 'べつ' }],
      [-2, { seq: '3' }],
      [0, { sense: { k: 1 } }],
      [0, { seq: '4' }],
      [0, { r: 'べつ' }],
      [0, { s: '押す', r: 'おし' }],
      [0, { c: false }],
    ]) {
      const copy = tokens.map((t, j) => (j === at + offset ? { ...t, ...patch } : t));
      assert.equal(wordGuideModule.sentenceWordSense(copy, at, door, words), null);
    }
    const dust = bank(45859);
    assert.equal(
      wordGuideModule.sentenceWordSense(
        dust,
        dust.findIndex((t) => t.b === 'まく'),
        { b: 'まく', r: 'まく' },
        words,
      ),
      null,
    );
    const points = bank(45906);
    assert.equal(
      wordGuideModule.sentenceWordSense(
        points,
        points.findIndex((t) => t.b === 'つける'),
        { b: 'つける', r: 'つける' },
        words,
      ),
      null,
    );
  });
});

describe('context travels from the same word through a slip or a sentence', () => {
  it('preserves the chosen example of sense 7 of 出る and no sentence payload', () => {
    const choice = { seq: '1338240', k: 6, lead: 1, glosses: ['to participate'], why: ['phrase'] };
    const { wordSenseRef } = wordGuideModule;
    const ref = { seq: '1338240', k: 6, lead: 1 };
    assert.deepEqual(wordSenseRef(choice), ref);
    for (const lead of [0, undefined, -1, '1', 1.3, Infinity]) {
      assert.deepEqual(wordSenseRef({ ...choice, lead }), { seq: '1338240', k: 6 });
    }
    const senseRecord = new Function(
      'wordSenseRef',
      corridorDeclarations('modules/dictionary.mjs', ['senseRecord']) + ';return senseRecord;',
    )(wordSenseRef);
    const rec = senseRecord({ m: ['to exit'] }, choice);
    assert.deepEqual(rec.sense, ref);
    assert.equal(rec.m[0], 'to participate');
    const door = { seq: choice.seq, b: '出る', r: 'でる', sense: choice };
    const link = new Function(
      'wordSenseRef',
      'readingToken',
      'tokenReading',
      corridorDeclarations('modules/library.mjs', ['readerEntryNode']) + ';return readerEntryNode;',
    )(
      wordSenseRef,
      () => door,
      (t) => t.r,
    );
    const page = link({ s: '出た' }, 2, { id: 'source' });
    assert.deepEqual(page.sense, ref);
    assert.deepEqual(page.from, { passage: 'source', index: 2 });
    const entry = JSON.parse(
      readFileSync(
        resolve(
          CORRIDOR,
          'data/share_alike/dict-v2/' +
            (realExampleFnv(ref.seq) % 16).toString(16).padStart(2, '0') +
            '.json',
        ),
        'utf8',
      ),
    ).entries.find((x) => String(x[0]) === ref.seq);
    assert.equal(
      wordGuideModule.wordSenseLead(page, page.id, page.reading, [entry]),
      'to participate',
    );
    for (const lead of ['1', -1, Infinity, 900]) {
      assert.equal(
        wordGuideModule.wordSenseLead({ ...page, sense: { ...ref, lead } }, page.id, page.reading, [
          entry,
        ]),
        'to attend',
      );
    }
  });
});

it('a sentence keeps the bracket that closes it, and does not begin with the one before', () => {
  const tokens = (...cut) => cut.map((s) => ({ s }));
  const said = tokens(
    '彼',
    'は',
    '「',
    '行く',
    'よ',
    '。',
    '」',
    'と',
    '言っ',
    'た',
    '。',
    '雨',
    'だ',
    '。',
  );
  const around = (index) => {
    const { start, end } = wordGuideModule.sentenceAround(said, index);
    return said
      .slice(start, end + 1)
      .map((t) => t.s)
      .join('');
  };
  assert.equal(around(8), 'と言った。');
  assert.equal(around(3), '彼は「行くよ。」');
  assert.equal(around(12), '雨だ。');
  const plain = tokens('（', '笑', '）', '本', 'を', '読む');
  assert.deepEqual(wordGuideModule.sentenceAround(plain, 4), { start: 0, end: 5 });
});

/* What really applies to a control, not the first line that names it: every sheet of index.html in its order, with weight, layers,
 * nesting, `!important` and the width of the screen, asked for the elements the app's own renderers make. */
const SHEETS = [
  ...readFileSync(resolve(CORRIDOR, 'index.html'), 'utf8').matchAll(
    /rel="stylesheet" href="([^"]+)"/gu,
  ),
].map(([, file]) => [file, readFileSync(resolve(CORRIDOR, file), 'utf8')]);

it('the reading in a word’s facts has 44 pixels around its centre without taking another press', () => {
  const rules = new Map();
  for (const [file, css] of SHEETS) {
    if (!['editorial.css', 'rooms/words.css'].includes(file)) continue;
    postcss.parse(css).walkRules((rule) => {
      const key = rule.selector.match(/\.ww-(?:marks|reading-door).*$/u)?.[0];
      if (!key) return;
      const style = rules.get(key) ?? {};
      rule.walkDecls(({ prop, value }) => {
        style[prop] = value;
      });
      rules.set(key, style);
    });
  }
  const px = (value) => Number(value.replace(/px$/u, ''));
  const [padTop, padSide, padBottom] = rules.get('.ww-marks > div').padding.split(' ').map(px);
  const gap = px(rules.get('.ww-marks dd').margin.split(' ')[0]);
  const leading = (selector) => Number(rules.get(selector).font.split('/')[1].split(' ')[0]);
  const hit = rules.get('.ww-marks > div > dd > .ww-reading-door::before');
  expect(rules.get('.ww-reading-door::before')).toMatchObject({
    content: "''",
    position: 'absolute',
    'pointer-events': 'auto',
  });
  // The clipped dd is not the containing block. The cell starts with a caption.
  expect(rules.get('.ww-marks > div:has(> dd > .ww-reading-door)').position).toBe('relative');
  expect(rules.get('.ww-marks > div > dd > .ww-reading-door').position).toBe('static');
  // Words uses a 12px caption and a 15px control. Also try doubled text.
  for (const [caption, kana] of [
    [12, 15],
    [24, 30],
  ]) {
    const line = kana * leading(".ww-marks dd[lang='ja']");
    const start = padTop + caption * leading('.ww-marks dt') + gap;
    const centre = start + line / 2;
    const cell = start + line + padBottom;
    const top = hit.top ? px(hit.top) : cell - px(hit.bottom) - px(hit.height);
    const bottom = hit.height ? top + px(hit.height) : cell - px(hit.bottom);
    // The phone gate probes 21.5px each way, even on a 19px line like とうろく.
    expect(bottom - centre).toBeGreaterThanOrEqual(22);
    expect(centre - top).toBeGreaterThanOrEqual(22);
    expect(padSide + kana / 2 - px(hit.left)).toBeGreaterThanOrEqual(22);
    // A full column of kana may be clipped. Keep the far edge clear of the next
    // column, and leave room before another row or the next action below the grid.
    expect(px(hit.right)).toBeLessThanOrEqual(padSide);
    expect(px(hit.left) + px(hit.right)).toBeGreaterThanOrEqual(0);
    expect(bottom).toBeLessThanOrEqual(cell + Math.min(top, padTop));
    // A later positioned cell otherwise intercepts the part below this row.
    if (bottom > cell) expect(Number(hit['z-index'])).toBeGreaterThan(0);
  }
});

/* The whole app lays sheets of its own after these. This is what they do to the same controls. */
const WHOLE_APP = `html[data-weave~='pages'] #sheet:has(> h2.headword) {
  & .conj-form { min-width: 0; font: 600 22px/1.46 serif !important; color: navy !important; }
  & > .word-built .built-row { grid-template-columns: auto minmax(0, 1fr); }
}`;
/* Where a property stands before any sheet speaks, and what a browser gives a button instead. */
const START = {
  display: 'inline',
  visibility: 'visible',
  opacity: '1',
  position: 'static',
  top: 'auto',
  bottom: 'auto',
  left: 'auto',
  right: 'auto',
  margin: '0',
  'margin-top': '0',
  'margin-bottom': '0',
  transform: 'none',
  translate: 'none',
  scale: 'none',
  rotate: 'none',
  zoom: '1',
  'clip-path': 'none',
  'pointer-events': 'auto',
  width: 'auto',
  height: 'auto',
  'min-width': 'auto',
  'min-height': 'auto',
  'max-width': 'none',
  'max-height': 'none',
  'overflow-x': 'visible',
  'overflow-y': 'visible',
  'overflow-wrap': 'normal',
  'text-overflow': 'clip',
  'line-clamp': 'none',
  'white-space': 'normal',
  'flex-wrap': 'unsaid',
  'grid-template-columns': 'none',
  'grid-column': 'auto',
  padding: '0',
  border: 'none',
  background: 'none',
  color: 'canvastext',
  'font-family': 'serif',
  'font-size': '16px',
  'font-weight': '400',
  'line-height': 'normal',
  'letter-spacing': 'normal',
  'text-align': 'start',
  'text-transform': 'none',
};
const LETTERS = Object.keys(START).slice(Object.keys(START).indexOf('color'));
const INHERITED = new Set([
  ...LETTERS,
  'visibility',
  'pointer-events',
  'overflow-wrap',
  'white-space',
]);
const BUTTON = {
  display: 'inline-block',
  padding: '1px 6px',
  border: '2px outset',
  background: 'buttonface',
  color: 'buttontext',
  'font-family': 'system-ui',
  'font-size': '13.333px',
  'font-weight': '400',
  'line-height': 'normal',
  'letter-spacing': 'normal',
  'text-align': 'center',
  'text-transform': 'none',
};
const OTHER_NAMES = {
  'min-inline-size': 'min-width',
  'min-block-size': 'min-height',
  'max-inline-size': 'max-width',
  'max-block-size': 'max-height',
  'inline-size': 'width',
  'block-size': 'height',
  'word-wrap': 'overflow-wrap',
  'text-wrap': 'white-space',
  'text-wrap-mode': 'white-space',
  '-webkit-line-clamp': 'line-clamp',
  'flex-flow': 'flex-wrap',
  'grid-area': 'grid-column',
  'grid-template': 'grid-template-columns',
  grid: 'grid-template-columns',
};
const longhands = (prop, value) => {
  if (prop === 'all') return Object.keys(START);
  if (prop === 'overflow') return ['overflow-x', 'overflow-y'];
  if (prop === 'inset') return ['top', 'bottom', 'left', 'right'];
  if (prop === 'margin') return ['margin', 'margin-top', 'margin-bottom'];
  if (prop === 'font') return ['font-family', 'font-size', 'font-weight', 'line-height'];
  if (prop === 'flex-flow' && !/wrap/u.test(value)) return [];
  const name = OTHER_NAMES[prop] ?? prop;
  return name in START ? [name] : [];
};

const weigh = (tokens) =>
  tokens.reduce((sum, { type, name, ignoreCase, data }) => {
    if (type === 'tag') return sum + 1;
    if (type === 'attribute') return sum + (name === 'id' && ignoreCase === 'quirks' ? 1e6 : 1e3);
    if (type !== 'pseudo' || name === 'where') return sum;
    return sum + (Array.isArray(data) ? Math.max(...data.map(weigh)) : 1e3);
  }, 0);
/** The selectors of a rule, a nested one written out with the rule around it. */
const selectorsOf = (rule) => {
  let up = rule.parent;
  while (up.type === 'atrule') up = up.parent;
  if (up.type === 'root') return rule.selectors;
  const around = `:is(${selectorsOf(up).join(',')})`;
  return rule.selectors.map((one) =>
    one.includes('&') ? one.replaceAll('&', around) : `${around} ${one}`,
  );
};
const underFinger = (el) => (el.parent ? underFinger(el.parent) : 'touched' in el.attribs);
const never = () => false;
const pseudos = { 'popover-open': never, 'placeholder-shown': never };
for (const name of ['hover', 'active', 'focus', 'focus-visible', 'focus-within'])
  pseudos[name] = underFinger;

/** A selector, ready to be asked about an element: compiled only once its last part could be that element. */
function asked(selector) {
  const [tokens] = parseSelector(selector);
  const from = tokens.findLastIndex(({ type }) =>
    /^(?:descendant|child|sibling|adjacent)$/u.test(type),
  );
  const last = tokens.slice(from + 1);
  let fits;
  return {
    weight: weigh(tokens),
    fits: (el) =>
      last.every(
        ({ type, name, action, value }) =>
          (type !== 'tag' || name === el.name) &&
          (action !== 'element' || el.attribs[name]?.split(' ').includes(value)),
      ) && (fits ??= compile(selector, { pseudos }))(el),
  };
}

/** One sheet: what it says about our properties, kept with who it says it to. */
function readSheet(css) {
  const said = [];
  const known = new Map();
  postcss.parse(css).walkDecls((decl) => {
    const props = longhands(decl.prop, decl.value);
    const around = [];
    let rule = null;
    for (let up = decl.parent; up.type !== 'root'; up = up.parent)
      if (up.type === 'atrule') around.push(up);
      else rule ??= up;
    if (!props.length || !rule || around.some(({ name }) => /keyframes$/u.test(name))) return;
    if (!known.has(rule))
      known.set(
        rule,
        selectorsOf(rule)
          .filter((one) => !one.includes('::')) // a drawn extra, never the control itself
          .map(asked),
      );
    said.push({
      props,
      value: decl.value.replace(/\s+/gu, ' ').replace(/ ?([,/]) ?/gu, '$1'),
      selectors: known.get(rule),
      important: decl.important,
      layered: around.some(({ name }) => name === 'layer'),
      media: around.filter(({ name }) => name === 'media').map(({ params }) => params),
    });
  });
  return { said, heard: new Map() };
}
/** Everything this sheet says to this element, by property. */
function heardBy(sheet, el) {
  let mine = sheet.heard.get(el);
  if (mine) return mine;
  sheet.heard.set(el, (mine = {}));
  const fitting = new Map();
  for (const one of sheet.said) {
    if (!fitting.has(one.selectors))
      fitting.set(
        one.selectors,
        Math.max(-1, ...one.selectors.map(({ fits, weight }) => (fits(el) ? weight : -1))),
      );
    const weight = fitting.get(one.selectors);
    if (weight < 0) continue;
    const rank = one.important ? (one.layered ? 3 : 2) : one.layered ? 0 : 1;
    for (const prop of one.props)
      (mine[prop] ??= []).push({ ...one, strength: rank * 1e9 + weight });
  }
  return mine;
}
/** Widths are compared. Any other condition (a finger, a mouse, night, less motion) may hold, so its rule counts. */
const holds = (query, width) =>
  query
    .split(',')
    .some(
      (one) =>
        !/\bprint\b/u.test(one) &&
        [...one.matchAll(/\((min|max)-width:\s*([\d.]+)(px|r?em)\)/gu)].every(
          ([, edge, size, unit]) =>
            edge === 'min'
              ? width >= size * (unit === 'px' ? 1 : 16)
              : width <= size * (unit === 'px' ? 1 : 16),
        ),
    );
function applied(sheets, width, el, prop) {
  let wins = null;
  for (const sheet of sheets)
    for (const one of heardBy(sheet, el)[prop] ?? [])
      if (one.media.every((query) => holds(query, width)) && one.strength >= (wins?.strength ?? 0))
        wins = one;
  let value = wins?.value ?? (el.name === 'button' && BUTTON[prop]);
  if (!value || /^(?:unset|revert)/u.test(value))
    value = INHERITED.has(prop) ? 'inherit' : 'initial';
  if (value === 'inherit' && el.parent) return applied(sheets, width, el.parent, prop);
  return value === 'inherit' || value === 'initial' ? START[prop] : value;
}

describe('big enough to touch, and a meaning read to its end', () => {
  const node = (tag, attribs, ...children) => {
    const el = new Element(tag, attribs, children);
    children.forEach((child, i) => {
      Object.assign(child, { parent: el, prev: children[i - 1] ?? null });
      child.next = children[i + 1] ?? null;
    });
    return el;
  };
  const real = (made) => {
    const attribs = { class: made.className };
    for (const name of ['id', 'type', 'lang', 'role']) if (made[name]) attribs[name] = made[name];
    for (const [name, value] of Object.entries(made.dataset))
      attribs['data-' + name.replace(/[A-Z]/gu, (c) => '-' + c.toLowerCase())] = value;
    const inside = made.children.filter((child) => child instanceof FakeElement);
    return node(made.tagName.toLowerCase(), attribs, ...inside.map(real));
  };
  const all = (el, name) => [
    ...(el.attribs.class?.split(' ').includes(name) ? [el] : []),
    ...el.children.flatMap((child) => all(child, name)),
  ];

  const inbox = () => {
    const ownerDocument = { createElement: (tag) => new FakeElement(tag) };
    const main = Object.assign(new FakeElement('main'), { ownerDocument });
    const encounters = [
      { surface: '登録', reading: 'とうろく' },
      { surface: '山', reading: '' },
    ];
    renderWordsInboxTabs(main, { encounters }, { tx: (ja) => ja });
    return main.children.map(real);
  };
  const builtOn = () => {
    const D = { dict: { 登録: { r: 'とうろく', m: ['registration'] } } };
    D.dict.登録商標 = { r: 'とうろくしょうひょう', m: ['registered trademark'] };
    D.dict.登録者 = { r: 'とうろくしゃ', m: ['registrant'] };
    wordGuideModule.configureWordGuideHost(makeFakeHost({ D }));
    const sheet = new FakeElement('div');
    assert.ok(wordGuideModule.renderWordsBuiltOn(sheet, '登録', 'とうろく', { id: '登録' }));
    return sheet.children.map(real);
  };
  /* The form as the plain word it is today, and as a button. */
  const forms = () => {
    const row = (tag) =>
      node(
        'div',
        { class: 'conj-row' },
        node('span', { class: 'conj-label' }, node('span', { class: 'conj-en' })),
        node(tag, { class: 'conj-form' }),
      );
    return node('div', { class: 'conj-table' }, row('span'), row('button'));
  };
  const TOOLS = 'foundation-section words-index words-sec';
  const TOOLS_HEAD = 'words-index-row eyebrow';
  const tools = (open) => {
    const door = () => node('button', { class: 'foundation-door', type: 'button' });
    return node(
      'details',
      { class: TOOLS, ...(open && { open: '' }) },
      node('summary', { class: TOOLS_HEAD }),
      node('div', { class: 'foundation-doors' }, door(), door(), door(), door()),
    );
  };
  /* A word's page lying over the Words room, the one in the whole app's dress or not, at rest or under a finger. */
  const pageOf = ({ whole, touched, lang }) =>
    node(
      'html',
      {
        lang,
        'data-live-depth': '1',
        'data-room': 'search',
        'data-layout': 'places',
        ...(whole && { 'data-weave': 'sky pages rooms memory', 'data-new-sky': '' }),
        ...(touched && { touched: '' }),
      },
      node(
        'body',
        {
          class: lang === 'en' ? 'has-primary-tabs ui-bi' : 'has-primary-tabs',
          'data-view': 'search',
        },
        node(
          'div',
          { id: 'app' },
          node(
            'main',
            {},
            node('div', { class: 'words-book' }, ...inbox(), tools(true), tools(false)),
          ),
          node(
            'div',
            { class: 'sheet', id: 'sheet', role: 'dialog', 'data-node': 'word:登録' },
            node('h2', { class: 'headword' }),
            ...builtOn(),
            forms(),
          ),
        ),
      ),
    );

  let sheets, wholeApp, places;
  beforeAll(() => {
    sheets = SHEETS.map(([, css]) => readSheet(css));
    wholeApp = readSheet(WHOLE_APP);
    places = [false, true].flatMap((whole) =>
      [false, true].flatMap((touched) =>
        ['ja', 'en'].map((lang) => ({ whole, page: pageOf({ whole, touched, lang }) })),
      ),
    );
  });
  const WIDTHS = [320, 390, 1728];
  const UNMOVED = ['transform', 'translate', 'scale', 'rotate', 'clip-path', 'max-height'];

  it('the two parts drawn by hand here carry the names the app gives them', () => {
    const makes = (file, maker, names) => {
      const source = corridorDeclarations(file, [maker]);
      for (const name of names) expect(source).toContain(`'${name}'`);
    };
    makes('corridor.js', 'renderWordsDoors', [TOOLS, TOOLS_HEAD, 'foundation-doors']);
    makes('modules/dictionary.mjs', 'renderConjugation', ['conj-table', 'conj-row', 'conj-form']);
  });

  /** Every way a control fails the finger or a meaning is cut, in words. None: it holds. */
  function faults(own) {
    const found = new Set();
    for (const { whole, page } of places)
      for (const width of WIDTHS) {
        const at = (el, prop) => applied(whole ? [...own, wholeApp] : own, width, el, prop);
        const is = (el, name, prop, ok) => {
          const value = at(el, prop);
          if (!(typeof ok === 'function' ? ok(value) : ok.includes(value)))
            found.add(`${name}: ${prop} ${value}${whole ? ' in the whole app' : ''} at ${width}`);
        };
        const finger = (value) => /^[\d.]+px$/u.test(value) && parseFloat(value) >= 44;
        const inPlace = (el, name) => {
          for (let up = el; up; up = up.parent) {
            is(up, name, 'display', (value) => value !== 'none');
            is(up, name, 'opacity', (value) => parseFloat(value) >= 0.5); // a pressed control dims
          }
          is(el, name, 'visibility', ['visible']);
          is(el, name, 'pointer-events', ['auto']);
          is(el, name, 'position', ['static', 'relative']);
          for (const prop of UNMOVED) is(el, name, prop, ['none']);
          for (const prop of ['top', 'bottom', 'left', 'right', 'height'])
            is(el, name, prop, ['auto']);
          for (const prop of ['margin', 'margin-top', 'margin-bottom'])
            is(el, name, prop, (value) => !value.includes('-'));
          is(el, name, 'zoom', ['1']);
          is(el, name, 'width', ['auto', '100%']);
        };
        const bigEnough = (el, name) => {
          for (const prop of ['min-width', 'min-height']) is(el, name, prop, finger);
          is(el, name, 'display', (value) => value !== 'inline'); // no height counts on a line of text
        };
        const readWhole = (el, name, widest = ['none', '100%']) => {
          inPlace(el, name);
          is(el, name, 'max-width', widest);
          is(el, name, 'white-space', ['normal']);
          is(el, name, 'overflow-wrap', ['anywhere']);
          for (const prop of ['overflow-x', 'overflow-y']) is(el, name, prop, ['visible']);
          is(el, name, 'text-overflow', ['clip']);
          is(el, name, 'line-clamp', ['none']);
        };
        const some = (name, count) => {
          const list = all(page, name);
          assert.equal(list.length, count, `${name} on the page`);
          return list;
        };

        for (const button of some('ws-inbox-word-btn', 2)) {
          bigEnough(button, 'inbox word');
          readWhole(button, 'inbox word', ['100%']);
          is(button, 'inbox word', 'display', ['inline-flex']);
          is(button, 'inbox word', 'flex-wrap', ['wrap']);
          for (const word of all(button, 'ws-inbox-word')) readWhole(word, 'inbox word', ['100%']);
          for (const kana of all(button, 'ws-inbox-reading')) readWhole(kana, 'inbox reading');
        }
        for (const summary of some('words-index-row', 2)) {
          bigEnough(summary, 'language tools');
          inPlace(summary, 'language tools');
        }
        for (const door of some('foundation-door', 8)) is(door, 'a door', 'min-height', ['64px']);
        for (const row of some('built-row', 2)) {
          inPlace(row, 'longer word');
          is(row, 'longer word', 'min-height', finger);
          is(row, 'longer word', 'display', ['grid']);
          is(row, 'longer word', 'grid-template-columns', ['auto minmax(0,1fr)']);
          // it does nothing to a grid, but it asks for the very line that cut the meaning
          is(row, 'longer word', 'flex-wrap', (value) => value !== 'nowrap');
          const [word, kana, meaning] = row.children;
          readWhole(word, 'longer word', ['min(11em,52vw)']);
          readWhole(kana, 'its reading');
          readWhole(meaning, 'its meaning', ['none']);
          is(meaning, 'its meaning', 'grid-column', ['1/-1']);
        }
        const [plain, button] = some('conj-form', 2);
        is(plain, 'a plain form', 'min-height', ['auto']);
        is(plain, 'a plain form', 'min-width', [whole ? '0' : 'auto']);
        bigEnough(button, 'a touched form');
        readWhole(button, 'a touched form');
        for (const prop of LETTERS) is(button, 'a touched form', prop, [at(plain, prop)]);
        is(button, 'a touched form', 'padding', ['0']);
        is(button, 'a touched form', 'border', ['0']);
        is(button, 'a touched form', 'background', ['none']);
      }
    return [...found];
  }
  /** The app's sheets with one of them changed. */
  const changed = (file, change) =>
    SHEETS.map(([name, css], i) => (name === file ? readSheet(change(css)) : sheets[i]));

  it('the inbox word, the language tools and a touched form are 44 by 44, and a meaning is read to its end', () => {
    expect(faults(sheets)).toEqual([]);
  });

  const summary = "html[data-room='search']:not(#\\#):not(#\\#):not(#\\#) .words-index > summary";
  it.each([
    ['inbox word: min-height 23px', 'corridor.css', '.ws-inbox-word-btn { min-height: 23px; }'],
    [
      'inbox word: white-space nowrap at 320',
      'corridor.css',
      '@media (max-width: 320px) { .ws-inbox-word-btn .ws-inbox-word { max-width: none; white-space: nowrap; } }',
    ],
    [
      'inbox word: pointer-events none',
      'corridor.css',
      '.ws-inbox-card-top > button.ws-inbox-word-btn { pointer-events: none; }',
    ],
    ['language tools: min-height 0', 'rooms/words.css', `${summary} { min-height: 0; }`],
    ['language tools: display none', 'rooms/words.css', `${summary} { display: none; }`],
    ['language tools: display inline', 'rooms/words.css', `${summary} { display: inline; }`],
    [
      'its meaning: max-width 12px',
      'editorial.css',
      '#sheet .built-gloss { max-width: 12px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }',
    ],
    [
      'longer word: flex-wrap nowrap',
      'editorial.css',
      '@media (max-width: 320px) { #sheet button.built-row { flex-wrap: nowrap; } }',
    ],
    [
      'longer word: grid-template-columns auto auto',
      'editorial.css',
      '@media (max-width: 320px) { #sheet button.built-row { grid-template-columns: auto auto minmax(0, 1fr); } }',
    ],
    [
      'longer word: transform translateY(-24px)',
      'editorial.css',
      '#sheet .built-row + .built-row { transform: translateY(-24px); }',
    ],
    [
      'longer word: max-height 1em',
      'editorial.css',
      '#sheet span.built-word[lang="ja"] { overflow: clip; max-height: 1em; }',
    ],
    ['a touched form: min-height 0', 'corridor.css', 'button.conj-form { min-height: 0; }'],
    [
      'a touched form: min-width 0',
      'corridor.css',
      '#sheet button.conj-form:not(#\\#) { min-width: 0; }',
    ],
  ])('a later line is found out: %s', (fault, file, line) => {
    const found = faults(changed(file, (css) => `${css}\n${line}\n`));
    expect(found.filter((one) => one.startsWith(fault))).not.toEqual([]);
  });

  it('the whole app takes the width of a touched form away again wherever our line has less weight than its own', () => {
    const lighter = (css) => css.replace('#sheet button.conj-form:not(#\\#)', 'button.conj-form');
    const found = faults(changed('corridor.css', lighter));
    expect(found).not.toEqual([]);
    for (const one of found) expect(one).toMatch(/^a touched form: min-width 0 in the whole app/u);
  });
});
