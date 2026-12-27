import assert from 'node:assert/strict';
import { learnerGlosses } from '../prototypes/corridor/modules/word-guide.mjs';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import * as compounds from '../prototypes/corridor/modules/example-compounds.mjs';
import { kanjiExampleWord } from '../prototypes/corridor/modules/kanji-example-words.mjs';
const file = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const json = (p) => JSON.parse(file('prototypes/corridor/data/' + p + '.json'));
const { words: dict } = json('share_alike/dict');
const { kanji } = json('share_alike/kanji');
const dir = 'proprietary_safe/examples/';
const { sharding, sources } = json(dir + 'manifest');
const get = (kind, n) => json(dir + kind + '-' + String(n).padStart(2, '0'));
const index = Object.assign({}, ...Array.from({ length: 16 }, (_, i) => get('ex', i)));
const sentences = Array.from({ length: sharding.sentenceShards }, (_, i) => get('s', i)).flat();
const D = { dict, kanji, kanjiWords: {}, exampleBank: new Map() };
const host = vm.runInNewContext(
  corridorDeclarations('corridor.js', [
    'inflateExampleToken',
    'livingWordFor',
    'beginnerWords',
    'sentenceRuby',
    'practiceExampleRows',
    'livingWorldHost',
    'FLAGSHIP_LIVING',
    'livingPlainLines',
    'livingSentenceProof',
    'livingReadingLines',
  ]) +
    corridorDeclarations('modules/worlds.mjs', ['livingWords']) +
    corridorDeclarations('modules/learner.mjs', [
      'listedLevelNumber',
      'levelDistance',
      'nearLevelFirst',
    ]) +
    '; ({...livingWorldHost(), inflateExampleToken, beginnerWords})',
  {
    D,
    learnerLevel: () => null,
    learnerGlosses,
    kanjiExampleWord,
    recordEpoch: 5,
    reviewTokenMatcher: (id, answer) => (t) => t.c && t.b === id && t.r === answer.reading,
    tx: (_, en) => en,
    wordExamples: () => {
      throw Error('the dictionary selection already lost exact examples');
    },
    Map,
  },
);
const rows = (w) =>
  (index[w] || []).map((sid) => {
    const [t, en, s, flag] = sentences[sid];
    return {
      tokens: t.map(host.inflateExampleToken),
      en,
      bank: true,
      grim: flag === 'g',
      late: flag ? 2 : Number(sources[s].name.startsWith('ja.wikinews')),
    };
  });
const text = (r) => r.tokens.map((t) => t.s).join('');
const see = (w) => {
  D.exampleBank.set(w, rows(w));
  return host.findExamples(w, 2);
};
test('the actual host selects only verified spelling, reading, source and word, even before dictionary shards arrive', () => {
  for (const w of ['二人', '街角', '伸びる', '緩い', '臭い', '博士', '規則', '携帯', '祭り']) {
    const chosen = see(w);
    assert(chosen.length, w);
    assert(chosen[0].ja.includes(w), w);
    assert.doesNotMatch(chosen[0].ja, /不規則|後の祭り|携帯電話/u);
    for (const pick of chosen) {
      assert(
        rows(w).some(
          (r) =>
            !r.late &&
            r.en === pick.en &&
            text(r) === pick.ja &&
            r.tokens.some((t) => t.s === w && t.b === w && t.c && t.r === dict[w].r),
        ),
        w,
      );
    }
  }
});
test('a word keeps its short learner gloss in both the kanji list and the first exercise', () => {
  const saved = D.kanjiWords;
  try {
    D.kanjiWords = {};
    let tested = 0;
    for (const [word, record] of Object.entries(dict)) {
      const rendered = learnerGlosses(word, record, dict);
      if (rendered === record.m || /[;；、()（）～〜\s]/u.test(word)) continue;
      const c = Array.from(word).find((ch) => kanji[ch]);
      if (!c) continue;
      D.kanjiWords[c] = [word];
      const expected = rendered[0].split(';')[0].trim();
      const page = host.getWord(word);
      assert.equal(page.reading, record.r);
      assert.equal(page.meaning, rendered.slice(0, 2).join(', '));
      for (const row of [...host.beginnerWords(c), ...host.findWords(c)]) {
        assert.equal(row.meaning, expected, word);
        assert.equal(row.reading, record.r);
      }
      tested++;
    }
    assert(tested > 0);
    for (const [word, age] of [
      ['伯父さん', 'older'],
      ['叔父さん', 'younger'],
    ]) {
      D.kanjiWords[word[0]] = [word];
      const row = host.beginnerWords(word[0])[0];
      assert.equal(row.meaning, "a parent's " + age + ' brother (uncle)');
      assert.equal(host.findWords(word[0])[0].meaning, row.meaning);
    }
  } finally {
    D.kanjiWords = saved;
  }
});
test('automatically chosen practice takes the generated word and an exact bilingual example from the raw bank', () => {
  let checked = 0;
  for (const c of Object.keys(kanji)) {
    const w = kanjiExampleWord(c);
    if (!w) continue;
    D.kanjiWords[c] = ['川; 河', '地図', '一人', w];
    assert.equal(host.findBeginnerWord(c).word, w, c);
    assert(!host.beginnerWords(c).some((i) => i.word.includes(';')));
    const chosen = see(w);
    assert(chosen.length, 'No complete example for ' + c + ' in ' + w);
    assert(chosen[0].ja.length <= 26, 'Use a shorter first practice sentence for ' + w);
    ++checked;
    for (const ex of chosen) {
      assert(ex.ja.includes(c) && ex.en && ex.ja.length <= 46 && ex.ruby.includes('{TARGET}'), w);
      assert(
        rows(w).some(
          (r) =>
            !r.late &&
            r.en === ex.en &&
            text(r) === ex.ja &&
            r.tokens.some((t) => t.s === w && t.b === w && t.c && t.r === dict[w].r),
        ),
        w,
      );
    }
  }
  assert(checked >= 2000, 'real coverage: ' + checked);
});
test('cold prompts pass through the same selector and never use an unmatched or unsupported hint', () => {
  const w = '規則';
  const t = { s: w, b: w, c: true, r: dict[w].r };
  const entry = { tokens: [t, { s: 'を守る。' }], en: 'Follow the rules.', bank: true, late: 0 };
  D.exampleBank.set(w, [
    { ...entry, late: 1 },
    { ...entry, grim: true },
    { ...entry, bank: false },
    { ...entry, en: '' },
    { ...entry, tokens: [t, { s: 'を守る。』' }] },
    { ...entry, tokens: [t, { s: 'を守る。' }, t, { s: 'だ。' }] },
  ]);
  assert.equal(host.findExamples(w).length, 0);
  D.exampleBank.set(w, [entry, entry]);
  assert.equal(host.findExamples(w).length, 1);
  assert.match(
    corridorDeclarations('corridor.js', ['livingReadingLines']),
    /practiceExampleRows\(/u,
  );
});
test('the build contains the new leaves and only missing compound keys request the supplement', () => {
  const builder = file('scripts/build-corridor-site.mjs');
  for (const name of ['kanji-example-words', 'kanji-in-word', 'example-compounds'])
    assert(builder.includes('modules/' + name + '.mjs'), name);
  const source = corridorDeclarations('corridor.js', ['ensureBankExamples']);
  assert(source.includes("import('./modules/example-compounds.mjs')"));
  assert.match(source, /compoundExampleIds\(word\)/u);
  assert.match(source, /compoundExampleTokens\(word/u);
  assert.match(file('prototypes/corridor/corridor.js'), /import \{ kanjiExampleWord \} from/u);
});

test('new entries have a real match, a reading, English, and the right source on every page', () => {
  let total = 0;
  const visited = new Set();
  // Only these six secondary readings differ from the core headword. Pin
  // their spellings, entry numbers, exact sentences and reading constraints.
  const alternatives = new Map([
    [45786, ['開く', 'あく', '1586270', '鍵を回すとドアが開く。']],
    [45825, ['下手', 'へた', '1185200', '私はまだ料理が下手です。']],
    [45826, ['辛い', 'つらい', '1365860', '友達と別れるのは辛い。']],
    [45827, ['一日', 'ついたち', '2225040', '毎月一日は休館日です。']],
    [45828, ['入る', 'はいる', '1465590', '靴を脱いで部屋に入る。']],
    [45830, ['市場', 'しじょう', '1308305', '新しい製品で海外の市場を開拓する。']],
  ]);
  const entries = new Map(
    json('share_alike/dict-v2/index')
      .entries.filter((row) =>
        [...alternatives.values()].some(([, , seq]) => seq === String(row[0])),
      )
      .map((row) => [String(row[0]), row]),
  );
  for (const [term, ids] of Object.entries(index)) {
    for (const sid of ids) {
      const [tokens, en, src, flag] = sentences[sid];
      if (sources[src].name !== 'bunki-learning-originals') continue;
      assert(!flag);
      assert.match(en, /[A-Za-z]{2}/u);
      assert.doesNotMatch(en, /[ぁ-ゖァ-ヾ一-鿿<>]/u);
      assert.match(tokens.map(([surface]) => surface).join(''), /[。！？]$/u);
      if (alternatives.has(sid)) {
        const [word, kana, seq, sentence] = alternatives.get(sid);
        assert.equal(term, word);
        assert.notEqual(kana, dict[term].r);
        assert.equal(tokens.map(([s]) => s).join(''), sentence);
        assert.equal(
          tokens.filter(
            ([s, b, r, c, , , tag]) => c && s === term && b === term && r === kana && tag === seq,
          ).length,
          1,
        );
        const row = entries.get(seq);
        const i = row[5].indexOf(kana),
          j = row[4].indexOf(term);
        assert(i >= 0 && j >= 0);
        const scope = row[11][i];
        assert(scope === 0 || (Array.isArray(scope) && scope.includes(j)));
      } else {
        assert(
          tokens.some(([s, b, r, c]) => c && s === term && b === term && r === dict[term]?.r),
          term,
        );
      }
      for (const [s, , r, , , parts] of tokens) {
        assert.equal(parts.map(([surface]) => surface).join(''), s, term);
        if (r && /[一-鿿]/u.test(s))
          assert.equal(parts.map(([surface, kana]) => kana || surface).join(''), r, term + s);
      }
      visited.add(sid);
      total++;
    }
  }
  assert(total >= 556);
  for (const sid of alternatives.keys()) assert(visited.has(sid), String(sid));
  assert.equal(
    visited.size,
    sentences.filter(([, , src]) => sources[src].name === 'bunki-learning-originals').length,
  );
  assert.equal(see('辛い')[0].en, 'This curry is spicy.');
  assert(see('拝見').some((x) => x.en.trim()));
});

test('saving examples leave a full verb for 努める in Living World practice', () => {
  const [effort] = see('努める');
  assert.equal(effort?.ja, '電気の節約に努める。');
  assert.equal(effort.en, 'I make an effort to save electricity.');
  assert.deepEqual(
    Array.from(see('節約'), (x) => x.ja),
    ['今月は水を節約した。', '近道をして時間を節約した。'],
  );
});

test('Words with only sensitive news now have ordinary bilingual first examples in practice', () => {
  for (const [term, line, english] of [
    ['山林', 'この町には広い山林がある。', 'This town has a vast stretch of mountain forest.'],
    [
      'スニーカー',
      '旅行には白いスニーカーを履いていく。',
      "I'll wear my white sneakers on the trip.",
    ],
    [
      '田植え',
      '今年も祖父の田植えを手伝った。',
      'I helped my grandfather plant rice again this year.',
    ],
    [
      '死ぬ',
      'このゲームでは死ぬと最初に戻る。',
      'In this game, you go back to the start when you die.',
    ],
  ]) {
    const choices = see(term);
    assert(
      rows(term).some((entry) => entry.grim),
      term + ' retains its source context',
    );
    assert(choices.length > 0, term);
    assert.equal(choices[0].ja, line);
    assert.equal(choices[0].en, english);
    for (const choice of choices) {
      assert(
        rows(term).some(
          (row) => !row.late && !row.grim && text(row) === choice.ja && row.en === choice.en,
        ),
      );
    }
  }
  const cold = rows('併発').find((entry) => text(entry) === '風邪が悪化して肺炎を併発した。');
  assert(cold);
  assert(cold.tokens.some((token) => token.b === '悪化' && token.r === 'あっか'));
  assert(!cold.tokens.some((token) => token.b === 'こじる'));
  const box = rows('空').find((entry) => text(entry) === '箱を開けると中は空だった。');
  assert(box);
  assert.equal(box.tokens[0].r, 'はこ');
  assert.equal(box.tokens.find((token) => token.s === '空')?.r, 'から');
});

test('new practice sentences retain verified split examples, their source, and a useful page offline', async () => {
  const manifest = json(dir + 'manifest');
  const code = corridorDeclarations('corridor.js', [
    'inflateExampleToken',
    'standaloneNewsExample',
    'ensureBankExamples',
  ]).replaceAll("import('./modules/example-compounds.mjs')", 'loadCompounds()');
  let imports = 0;
  async function read(w, { dropModule = false, dropShard = -1, meta = manifest } = {}) {
    const ensure = vm.runInNewContext(code + ';ensureBankExamples', {
      D: { dict },
      window: {},
      exampleFnv: () => 0,
      tx: (_, en) => en,
      loadCompounds: async () => {
        imports++;
        if (dropModule) throw Error('offline');
        return compounds;
      },
      fetchExampleJson: async (file) => {
        if (file === 'manifest.json') return meta;
        if (file === 'ex-00.json') return index;
        const shard = Number(/^s-(\d+)\.json$/u.exec(file)[1]);
        if (shard === dropShard) throw Error('offline');
        return sentences.slice(2000 * shard, 2000 * (shard + 1));
      },
    });
    return Array.from(await ensure(w));
  }
  assert((await read('拝見')).length);
  assert.equal(imports, 0, 'direct-only words should not load the compound module');
  for (const [term, sid] of [
    ['明日', 892],
    ['奴隷', 4554],
    ['歩く', 3155],
    ['乞食', 6121],
  ]) {
    assert(index[term].includes(sid));
    assert(['x', 'w'].includes(sentences[sid][3]));
    const selected = await read(term);
    assert(!selected.some((ex) => ex.en === sentences[sid][1]), term);
  }
  const subways = await read('地下鉄');
  assert.equal(subways.length, 5);
  for (const sid of [12581, 20297, 22995, 30477, 1813])
    assert(subways.some((x) => x.en === sentences[sid][1]));
  for (const [word, ids] of Object.entries({
    管制塔: [27833, 28157],
    蛍光灯: [32771],
    望遠鏡: [32065],
    顕微鏡: [13299, 23035],
  })) {
    const primary = index[word],
      all = await read(word);
    assert(primary.length);
    assert.equal(all.length, primary.length + ids.length, word);
    for (const sid of [...primary, ...ids]) {
      const [tokens, en, source] = sentences[sid];
      const exact = all.find((x) => x.en === en);
      assert(exact, word + sid);
      assert.equal(text(exact), tokens.map((t) => t[0]).join(''));
      assert(exact.tokens.some((t) => t.c && t.s === word && t.r === dict[word].r));
      assert.equal(exact.credit?.attribution, sources[source].attribution);
    }
    for (const opts of [
      { dropModule: true },
      { dropShard: Math.floor(ids[0] / 2000) },
      { meta: { ...manifest, joinedExamples: { [word]: [...primary, 123, 123, -1, null] } } },
    ]) {
      const partial = await read(word, opts);
      for (const sid of primary)
        assert.equal(partial.filter((x) => x.en === sentences[sid][1]).length, 1);
      if (opts.meta) assert.equal(partial.length, primary.length);
    }
  }
});

test('a plain question keeps its own English in memory and the proof carries no display text', () => {
  const term = '会場';
  const reading = dict[term].r;
  const live = { kind: 'word', term, reading };
  const source = rows(term);
  D.exampleBank.set(term, source);
  const lines = host.readingLines(live);
  assert(lines.length >= 2);
  assert.notEqual(lines[0].english, lines[1].english);
  for (const line of lines) {
    assert(
      line.english &&
        source.some((row) => !row.late && text(row) === line.text && row.en === line.english),
    );
    assert.equal(JSON.stringify(line.proof), '{}');
    assert(Object.isFrozen(line) && Object.isFrozen(line.proof));
  }
  assert.notEqual(lines[0].proof, lines[1].proof);
  const wordSpec = {
    word: '清水',
    reading: 'しみず',
    warmPassage: '清水を飲む。',
    warmEnglish: 'I drink spring water.',
    coldPassage: '庭に清水がわく。',
    coldEnglish: 'Spring water wells up in the garden.',
  };
  const scene = { kind: 'word', term: '清水', reading: 'しみず', hasScene: true, wordSpec };
  const plain = host.readingLines(scene);
  assert.equal(plain[0].english, wordSpec.warmEnglish);
  assert.equal(plain[1].english, wordSpec.coldEnglish);
  // Rejecting the first Japanese line cannot shift its translation onto the second.
  assert.equal(
    host.readingLines({ ...scene, wordSpec: { ...wordSpec, warmPassage: '清水' } })[0].english,
    wordSpec.coldEnglish,
  );
});

test('Reader examples exclude clipped news and headings while keeping complete quotes and genuine repetition', async () => {
  const name = '開票';
  const ids = [
    35016, 35028, 35059, 35060, 35097, 35111, 35138, 35165, 35180, 35306, 35552, 39018, 35993,
    36707, 37022, 37028,
  ];
  const good = [10867, 35662, 35260, 41703];
  const pairs = [
    ['彼は「よく来たね」と言った。', true],
    ['彼は『また「明日」と言った』と答えた。', true],
    ['彼は「明日（昼）」と言った。', true],
    ['来週(火)は休みです。', true],
    ['来週( )は休みです。', false],
    ['彼は「明日（昼」）と言った。', false],
    ['」たとえば「。', false],
    ['話し合いは来週です。', true],
    ['どうぞどうぞ。', true],
    ['なかなか言葉が出ない。', true],
    ['彼女は次の通りで右に曲がった。', true],
    ['候補者は次のとおり（届け出順）。', false],
  ];
  const module = corridorDeclarations(
    'corridor.js',
    ['inflateExampleToken', 'standaloneNewsExample', 'ensureBankExamples'],
    ['standaloneNewsExample'],
  );
  const news = sources.findIndex((src) => src.name.startsWith('ja.wikinews'));
  assert(news >= 0);
  const synthetic = pairs.map(([s]) => [[[s, name, s, 1, '名詞', [[s]]]], 'Only a fixture.', news]);
  const extra = [
    [[['どうぞどうぞ。', name, 'どうぞどうぞ', 1, '名詞', []]], 'After you.', 0],
    [[['彼は勇敢な人だ', name, '', 1, '名詞', []]], 'He is a brave man.', 0],
  ];
  const bank = [...sentences, ...synthetic, ...extra];
  const assigned = [
    ...ids,
    ...good,
    ...synthetic.concat(extra).map((_, i) => sentences.length + i),
  ];
  const stored = JSON.stringify(assigned.map((i) => bank[i]));
  const D = { dict };
  const ensure = vm.runInNewContext(module + ';ensureBankExamples', {
    D,
    window: {},
    exampleFnv: () => 0,
    tx: (_, en) => en,
    fetchExampleJson: async (file) => {
      if (file === 'manifest.json') return { sources, sharding };
      if (file === 'ex-00.json') return { [name]: assigned };
      const n = Number(/^s-(\d+)\.json$/u.exec(file)[1]);
      return bank.slice(n * sharding.sentsPerShard, (n + 1) * sharding.sentsPerShard);
    },
  });
  const rows = await ensure(name);
  assert.deepEqual(Array.from(rows, text), [
    ...good.map((i) => bank[i][0].map((t) => t[0]).join('')),
    ...pairs.filter(([, ok]) => ok).map(([s]) => s),
    ...extra.map((row) => row[0][0][0]),
  ]);
  assert.equal(JSON.stringify(assigned.map((i) => bank[i])), stored);
  assert.equal(D.exampleBank.get(name), rows);
});

test('Words that relied on a clipped news excerpt still have a complete everyday example', () => {
  const terms =
    'ばりばり ギャップ ギャル ジャッジ ドラマチック ドラ息子 パビリオン ヘリウム ポンポン ルーキー レタス 印鑑 引き締まる 皆無 完遂 還流 丸刈り 喜寿 岐路 気丈 気泡 義父 極寒 原点 固め 綱紀 豪快 国益 獄中 細分 酸味 死活 重苦しい 潤む 照準 神風 神妙 尋常 ちどり 代謝 衷心 東邦 発芽 表する 報じる 無念 冥福 名実 黙とう 余力 あゆ 覚書 育む 総論 巻き返し 部局 カチューシャ 小口 新政 絶賛 白地 都議 怒涛 エコ'.split(
      ' ',
    );
  assert.equal(new Set(terms).size, 64);
  for (const term of terms) {
    const direct = index[term].map((sid) => sentences[sid]);
    assert(
      direct.some(([, , source]) => sources[source].name.startsWith('ja.wikinews')),
      term,
    );
    assert(
      direct.some(
        ([tokens, en, source, flag]) =>
          sources[source].name === 'bunki-learning-originals' &&
          !flag &&
          en.trim() &&
          tokens.some(([s, b, r, c]) => c && s === term && b === term && r === dict[term].r),
      ),
      term,
    );
  }
  const seed = rows('発芽').find((row) => text(row) === '先週蒔いた種が発芽した。');
  assert.equal(seed?.tokens.find((token) => token.s === '種')?.r, 'たね');
  assert.equal(seed.tokens.find((token) => token.s === '蒔い')?.b, '蒔く');
  const river = rows('あゆ').find((row) => text(row) === 'この川にはあゆが棲んでいる。');
  assert.equal(river?.tokens.find((token) => token.s === '棲ん')?.b, '棲む');
  const leader = rows('名実').find((row) => text(row) === '彼は名実共にチームのリーダーだ。');
  assert.equal(leader?.tokens.find((token) => token.s === '共')?.r, 'とも');
});
