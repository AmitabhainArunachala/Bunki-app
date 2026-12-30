import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import vm from 'node:vm';

import ts from 'typescript';

import { shownAttribution } from '../prototypes/corridor/modules/article-source.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { fakeDocument } from './support/fake-dom.mjs';
import {
  creditsPastTheDoor,
  KEPT_AS_STORED,
  linesAboutMaking,
  MAY_STAY,
  plainLine,
  programFiles,
  saysHowItWasMade,
  textsOf,
} from './support/own-words.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const CORRIDOR = fileURLToPath(new URL('../prototypes/corridor/', import.meta.url));
/** One function out of a program file whose other imports only exist in a build. */
const lifted = (file, name) =>
  vm.runInNewContext(`${corridorDeclarations(file, [name]).replaceAll('export ', '')}\n${name}`);

test('no line of the app says how a text was made or checked', { timeout: 60_000 }, () => {
  assert.deepEqual(linesAboutMaking(CORRIDOR), []);
});

// Whole sentences only. Keep both languages and all occurrences, even in a newly added room.
const previous = JSON.parse(
  readFileSync(new URL('./support/previous-lines.json', import.meta.url), 'utf8'),
);
const retired = new Set(previous.flat().filter(Boolean).map(plainLine));
function previousLines(root) {
  return programFiles(root).flatMap((file) =>
    textsOf(readFileSync(join(root, file), 'utf8'), file)
      .filter(({ text }) => retired.has(plainLine(text)))
      .map(({ line, text }) => ({ file, line, text: plainLine(text) })),
  );
}

test('retired explanations stay off every screen', { timeout: 60_000 }, () => {
  assert.equal(previous.length, 134);
  assert.equal(previous.flat().filter(Boolean).length, 261);
  assert.deepEqual(previousLines(CORRIDOR), []);
});

test('catches both languages in a new room, including a translated phrase beside a value', () => {
  const folder = mkdtempSync(join(tmpdir(), 'previous-lines-'));
  try {
    const file = join(folder, 'added-room.mjs');
    const [ja, en] = previous[0];
    writeFileSync(
      file,
      `const note = label + ' ' + tx(${JSON.stringify(ja)}, ${JSON.stringify(en)});`,
    );
    assert.deepEqual(
      previousLines(folder).map((row) => row.text),
      [plainLine(ja), plainLine(en)],
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('every line that may stay is still there; a stale one leaves the list', () => {
  for (const { file, text, why } of MAY_STAY) {
    const lines = textsOf(readFileSync(join(CORRIDOR, file), 'utf8'), file);
    assert(why && lines.some((row) => plainLine(row.text) === plainLine(text)), `${file}: ${text}`);
  }
});

test('such a line in a new file is found, in both languages and in joined pieces', () => {
  const folder = mkdtempSync(join(tmpdir(), 'own-words-'));
  try {
    const faults = [
      "'This note was written by AI and read by two other models.'",
      "'The order was ' + 'made by AI'",
      "'Usage note, not yet checked by a teacher'",
      "'No teacher has checked this entry yet.'",
      "'AI-written, not yet checked'",
      '`${n} of these texts were made by another AI`',
      "'使い方の説明はAI作成。'",
      "'AIが書いた説明です'",
      "'教師の確認はまだです'",
      "'この説明はAIが書きました。'",
      "'この項目はAIが書き、別のAIが確かめました。'",
      "'読みはAIが確認しました'",
      "'絵：AIで生成'",
      "'英語：AIが翻訳'",
      "'元の問題はAI審査済みです'",
      "'Checked by a separate model'",
      "'Every line was read twice and checked by two other models.'",
      "'Original items have AI review evidence.'",
      "'The added notes are an authored draft.'",
    ];
    const fine = [
      "'Usage, phrases and similar words: Bunki'",
      "'注釈：Bunki'",
      "'Semiconductors, AI and investing'",
      "'名義人の確認が先です。'",
      "'The tutor answers your questions through an AI service of your own.'",
      "'original-ai'",
      "'The report was checked by the reporter.'",
      // an article about AI is an article
      "'AIが書く小説は面白いか'",
      "'シリーズ「人から見たAIという存在」の一環として書かれた。'",
      "'AI翻訳の精度が上がっている'",
      "'AIが生成する画像の見分け方'",
      "'AIの答えを確認してください。'",
      "'The little bridge was made by a model builder.'",
      "'How AI models learn to read'",
    ];
    const file = join(folder, 'new-room.mjs');
    writeFileSync(file, `export const lines = (n) => [\n${[...faults, ...fine].join(',\n')}\n];\n`);
    assert.deepEqual(
      linesAboutMaking(folder).map((row) => row.line),
      faults.map((_, index) => index + 2),
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('a page of the app is read like its programs', () => {
  const page = `<!doctype html>
<title>Bunki</title>
<p>Written by AI</p>
<button aria-label="Not checked by a teacher yet">＋</button>
<script>
  note.textContent = 'AIが書いた説明です';
</script>`;
  const lines = textsOf(page, 'page.html').filter(({ text }) => saysHowItWasMade(text));
  assert.deepEqual(lines.map((row) => row.line).sort(), [3, 4, 6]);
  assert(programFiles(CORRIDOR).includes('index.html'));
});

test('a test card keeps its stored credit, and the learner reads it without the making', () => {
  const stored = lifted(
    'assessment-cloze.mjs',
    'assessmentSourceAttribution',
  )({
    provenance: { kind: 'original-ai' },
  });
  // these exact words are part of the number an existing card is found by
  assert.equal(stored, 'KAIRO original practice · AI authored');
  for (const [credit, shown] of [
    [stored, "Bunki's own practice"],
    ['KAIRO original practice', "Bunki's own practice"],
    ['ウィキニュース · 検収前', 'ウィキニュース'],
    ['ウィキニュース · 検収前（2026-05-03）の見出し。', 'ウィキニュース（2026-05-03）の見出し。'],
    ['用語集 · 検収前（）の見出し。', '用語集の見出し。'],
    ['青空文庫 · AI authored ·', '青空文庫'],
    ['青空文庫 · 検収前 · CC BY 4.0', '青空文庫 · CC BY 4.0'],
    ['AI作成・AI校閲（ネイティブ未確認）', ''],
    ['AI作成・AI校閲（ネイティブ未確認） · N3 · g016', 'N3 · g016'],
    ['NASA · public domain', 'NASA · public domain'],
    [undefined, ''],
  ])
    assert.equal(shownAttribution(credit), shown);
});

test('a stored credit reaches the page through one door only', () => {
  const past = {};
  for (const file of programFiles(CORRIDOR)) {
    if (file.endsWith('.html')) continue;
    const places = creditsPastTheDoor(readFileSync(join(CORRIDOR, file), 'utf8'), file);
    if (places.length) past[file] = places.map((place) => place.text);
  }
  assert.deepEqual(
    past,
    Object.fromEntries(
      Object.entries(KEPT_AS_STORED).map(([file, { why, places }]) => [why && file, places]),
    ),
  );
  const planted = [
    "line.append(el('p', 'fine', source.attribution));",
    "line.textContent = source['attribution'];",
    'const { attribution } = source; line.append(attribution);',
    'const { attribution: from, url } = source; line.append(from, url);',
    'line.append(`${row.sourceLabel} · ${row.level}`);',
    'line.append(question.source.label);',
  ];
  for (const fault of planted) assert.equal(creditsPastTheDoor(fault).length, 1, fault);
  const fine = "line.append(el('p', 'fine', shownAttribution(source.attribution)), source.url);";
  assert.deepEqual(creditsPastTheDoor(fine), []);
});

/** Fields of the shipped data that carry such words, and what keeps them off the page. */
const MARKED_FIELDS = {
  sourceLabel: 'learnerSourceLabel',
  source: 'the source under a passage of a practice set goes through the door',
  why: 'the note after a practice question goes through the door',
  contentLabel: 'the source line on the back of a grammar card goes through the door',
  articles: 'the sky’s own rows of articles; the sky shows the title',
};
/** The files whose own record of a review carries such words in a field that no page shows: file and field together. */
const ON_NO_PAGE = [
  [/^data\/grammar-definitions-ja\.json$/u, 'label'],
  [/^data\/assessment\/(?:catalog|reviews\/[^/]+)\.json$/u, 'label'],
  [/^data\/original\/sky-context\.json$/u, 'notes'],
];
const onNoPage = (file, field) =>
  ON_NO_PAGE.some(([files, name]) => name === field && files.test(file));
const MARK = /検収前|AI作成|AI校閲|ネイティブ未確認|AI authored/u;

function markedStrings(value, field, found = []) {
  if (typeof value === 'string') {
    if (MARK.test(value)) found.push([field, value]);
  } else if (Array.isArray(value)) value.forEach((entry) => markedStrings(entry, field, found));
  else if (value && typeof value === 'object')
    Object.entries(value).forEach(([key, entry]) => markedStrings(entry, key, found));
  return found;
}

test('no credit in the shipped data brings such words onto the page', { timeout: 60_000 }, () => {
  const fields = new Set();
  const left = [];
  for (const folder of ['data', 'decks', 'guided'])
    for (const name of readdirSync(join(CORRIDOR, folder), { recursive: true })) {
      if (!name.endsWith('.json')) continue;
      const text = readFileSync(join(CORRIDOR, folder, name), 'utf8');
      if (!MARK.test(text) && !/"(?:attribution|credit)"/u.test(text)) continue;
      const data = JSON.parse(text);
      for (const [field, value] of markedStrings(data)) {
        if (onNoPage(join(folder, name), field)) continue;
        fields.add(field);
        if (MARK.test(shownAttribution(value))) left.push([name, field, value]);
      }
      for (const [, value] of credits(data))
        if (saysHowItWasMade(shownAttribution(value))) left.push([name, 'credit', value]);
    }
  assert.deepEqual(left, []);
  assert.deepEqual([...fields].sort(), Object.keys(MARKED_FIELDS).sort());
  // planted: a credit in other words, and a mark in a field nobody knows
  assert.deepEqual(credits({ a: [{ attribution: 'Note written by AI' }] }), [
    ['attribution', 'Note written by AI'],
  ]);
  assert(saysHowItWasMade(shownAttribution('Note written by AI')));
  assert.deepEqual(markedStrings({ rows: [{ by: '環境省 · 検収前' }] }), [
    ['by', '環境省 · 検収前'],
  ]);
  // the same field in another file is not let through
  assert(onNoPage('data/assessment/catalog.json', 'label'));
  for (const [file, field] of [
    ['guided/sets/n2-living-thread-01.json', 'label'],
    ['data/assessment/catalog.json', 'title'],
    ['data/mock/sets/n2-03.json', 'label'],
  ])
    assert(!onNoPage(file, field), `${file} ${field}`);
});

test('two sources whose stored credits differ only in the making keep a line and a link each', () => {
  const { doc: document } = fakeDocument();
  const lines = [];
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  vm.runInNewContext(
    `${corridorDeclarations('corridor.js', ['creditSources'], ['creditSources'])}; creditSources(sheet, credits)`,
    {
      document,
      el,
      shownAttribution,
      tx: (ja, en) => en,
      sheet: { querySelectorAll: () => [] },
      toSources: (_sheet, ...rows) => lines.push(...rows),
      credits: [
        { attribution: 'NASA · AI authored', url: 'https://example.org/a', licence: 'CC0' },
        { attribution: 'NASA · 検収前', url: 'https://example.org/b', licence: 'CC0' },
        { attribution: 'NASA · 検収前', url: 'https://example.org/b', licence: 'CC0' },
      ],
    },
  );
  assert.deepEqual(
    lines.map((line) => [line.textContent, line.querySelector('a').href]),
    [
      ['Examples: NASA · CC0', 'https://example.org/a'],
      ['Examples: NASA · CC0', 'https://example.org/b'],
    ],
  );
});

function credits(value, found = []) {
  if (Array.isArray(value)) value.forEach((entry) => credits(entry, found));
  else if (value && typeof value === 'object')
    for (const [key, entry] of Object.entries(value))
      if (typeof entry === 'string' && /^(?:attribution|credit)$/u.test(key))
        found.push([key, entry]);
      else credits(entry, found);
  return found;
}

test('the credit under a practice passage names its source, licence once, and nothing of the making', () => {
  const { doc: document } = fakeDocument();
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const scope = {
    document,
    el,
    shownAttribution,
    biLabel: (tag, className, ja, en) => el(tag, className, en),
    tx: (ja, en) => en,
    practiceSelection: () => null,
    recordEpoch: 1,
    mockPending: false,
    leaveMockRun() {},
    dropMockRun() {},
  };
  vm.runInNewContext(
    `${corridorDeclarations('corridor.js', ['renderMockItem'])}; globalThis.draw = renderMockItem;`,
    scope,
  );
  const credit = (passage, set = { level: 'N3' }) => {
    const main = document.createElement('main');
    const section = {
      title: { ja: '読解', en: 'Reading' },
      passage: { text: '本文。', ...passage },
    };
    const flat = [{ section, item: { q: '問い', opts: ['一', '二'] } }];
    scope.draw(main, set, flat, { ix: 0, answers: [] });
    return main.querySelector('.mock-passage-source').textContent;
  };
  let marked = 0;
  for (const name of readdirSync(join(CORRIDOR, 'data/mock/sets'))) {
    const set = JSON.parse(readFileSync(join(CORRIDOR, 'data/mock/sets', name), 'utf8'));
    for (const { passage } of set.sections.filter((section) => section.passage)) {
      if (MARK.test(passage.source)) marked += 1;
      const shown = credit(passage, set);
      assert(!MARK.test(shown), `${name}: ${shown}`);
      for (const part of [passage.source.split(' · ')[0], passage.attribution, passage.licence])
        assert(shown.includes(part), `${name}: ${shown}`);
      assert.equal(shown.split(passage.licence).length, 2, `${name} names its licence twice`);
    }
  }
  assert(marked > 0);
  // a part that was nothing but the mark leaves no dash behind
  const name = { source: 'ウィキニュース', attribution: 'ja.wikinews', licence: 'CC BY 2.5' };
  assert.equal(credit(name), 'ウィキニュース — ja.wikinews（CC BY 2.5）');
  assert.equal(credit({ ...name, source: '検収前' }), 'ja.wikinews（CC BY 2.5）');
  assert.equal(credit({ ...name, attribution: 'AI authored' }), 'ウィキニュース（CC BY 2.5）');
});

test('the decks tell how they work without telling how they were checked', () => {
  const shownMethod = lifted('decks/player/mount.js', 'shownMethod');
  for (const id of ['n1', 'n2', 'senmon', 'kotoba-master', 'kotoba-mcd', 'kotoba-mine']) {
    const deck = JSON.parse(readFileSync(join(CORRIDOR, `decks/${id}/deck.json`), 'utf8'));
    const lines = [...shownMethod(deck)];
    assert.equal(lines.length, deck.method.length, id);
    if (id === 'kotoba-mcd') {
      assert(lines.includes('文章全体の中で、一語を思い出します。'));
      assert(lines.includes('漢字カードは一字をかくし、読みをかっこに入れます。'));
      assert(deck.method.some((line) => line.includes('AJATT')));
    }
    if (id === 'kotoba-mine') assert(lines.includes('このデッキは「1文1語」の読みカードです。'));
    if (deck.method.some((line) => line.includes('open-anki-jlpt-decks'))) {
      assert(lines.includes('レベルは目安です。JLPTは公式の一覧を出していません。'));
    }
    assert.deepEqual(
      lines.filter((line) => saysHowItWasMade(line) || /モデル/u.test(line)),
      [],
      id,
    );
  }
});

// Exercise the shipped editor with a synthetic local row. Never contact a receiver or open a real record.
function reportFixture(locale = 'en') {
  const file = 'maintenance/report-client.js';
  const tree = ts.createSourceFile(
    file,
    readFileSync(join(CORRIDOR, file), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const definitions = [];
  const select = (node) => {
    if (
      ts.isFunctionDeclaration(node) &&
      [
        'newMarkup',
        'validView',
        'saveView',
        'freezePayload',
        'setMessage',
        'notice',
        'localRow',
      ].includes(node.name?.text)
    )
      definitions.push(node.getText(tree));
    if (
      ts.isVariableStatement(node) &&
      node.declarationList.declarations.some((d) => ['L', 'unsent'].includes(d.name.getText(tree)))
    )
      definitions.push(node.getText(tree));
    ts.forEachChild(node, select);
  };
  select(tree);
  const saved = [];
  const sheet = { hidden: false, textContent: 'Saved on this device. It has not been sent.' };
  const hash = 'a'.repeat(64);
  const scope = {
    root: { dataset: { locale } },
    config: {},
    configError: '',
    service: 'local',
    serviceUnavailable: false,
    selectedId: 'current',
    draft: {},
    options: {},
    savedDrafts: [],
    attachmentBusy: false,
    busy: false,
    closing: false,
    message: sheet.textContent,
    esc: String,
    canonical: JSON.stringify,
    capture: () => ({ context: {} }),
    boundedLimits: () => ({}),
    canQueueReview: () => false,
    githubMode: () => false,
    exactContext: (_context, notice) => notice,
    recoveryMarkup: () => '',
    preview: () => '',
    announce: () => {},
    body: { querySelector: () => sheet },
    read: () => ({ wire_sha256: hash }),
    digest: () => hash,
    ensureFollowup: () => {},
    transact: (_names, write) => write({ objectStore: () => ({ put: (row) => saved.push(row) }) }),
  };
  const api = vm.runInNewContext(
    definitions.join('\n') + '\n;({newMarkup,saveView,freezePayload})',
    scope,
  );
  const report = (id, payload = hash) => ({
    report: { id },
    receipt: { report_id: id, receipt_id: 'receipt', payload_sha256: payload },
  });
  return { api, scope, report, sheet, saved, hash };
}

test('bad receipts and session changes keep the saved report intact', async () => {
  for (const locale of ['ja', 'en']) {
    const { api, scope, report, sheet, saved, hash } = reportFixture(locale);
    const message = scope.message;
    const mismatch = report('current');
    mismatch.receipt.report_id = 'other';
    await assert.rejects(api.saveView(mismatch), /matching receipt/u);
    await assert.rejects(
      api.saveView(report('current', 'b'.repeat(64))),
      locale === 'ja' ? /届いたことを確かめられませんでした/u : /Couldn't confirm that it arrived/u,
    );
    await assert.rejects(
      api.freezePayload(
        { wire_text: 'saved', wire_sha256: hash, report: { origin: { actor_ref: 'one' } } },
        { actor_ref: 'two' },
      ),
      locale === 'ja' ? /まだ送られていません/u : /Not sent yet/u,
    );
    assert.equal(saved.length, 0);
    assert.equal(scope.message, message);
    assert.equal(sheet.textContent, message);
  }
});

test('a report stops saying unsent only after its own matching receipt is saved', async () => {
  for (const locale of ['ja', 'en']) {
    const { api, scope, report, sheet, saved } = reportFixture(locale);
    const message = scope.message;
    await api.saveView(report('other'));
    assert.equal(scope.message, message);
    assert.equal(sheet.textContent, message);
    await api.saveView(report('current'));
    assert.equal(saved.length, 2);
    assert.equal(saved[1].view.receipt.report_id, 'current');
    assert.equal(scope.message, '');
    assert.equal(sheet.textContent, '');
    assert.equal(sheet.hidden, true);
    scope.message = 'A new draft needs attention';
    await api.saveView(report('current'));
    assert.equal(scope.message, 'A new draft needs attention');
  }
});

test('the reporting sheet names a public issue only when that is the destination', () => {
  for (const locale of ['ja', 'en']) {
    const { api, scope } = reportFixture(locale);
    for (const mode of [undefined, false, 'false', true]) {
      scope.config.public_reports = mode;
      const form = api.newMarkup();
      assert.match(form, /data-delivery="service"/u);
      assert.equal(form.includes('GitHub'), mode === true);
      if (mode === true)
        assert.match(form, locale === 'ja' ? /公開ページ/u : /public GitHub issue/u);
    }
    scope.githubMode = () => true;
    const form = api.newMarkup();
    assert.match(form, /data-delivery="github"/u);
    assert.match(form, locale === 'ja' ? /公開ページ/u : /Issues in this repository are public/u);
  }
});

// Run the relevant branches of the real renderers without requiring a browser or a study record.
function displayBranch(file, start, end, locals, includeStart = false) {
  const program = readFileSync(join(CORRIDOR, file), 'utf8');
  const from = program.indexOf(start);
  const to = program.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, file);
  return vm.runInNewContext(
    '(function () {' + program.slice(includeStart ? from : from + start.length, to) + '})()',
    locals,
  );
}

test('four-choice practice is explained only in the choice settings', () => {
  const source = readFileSync(join(CORRIDOR, 'decks/player/mount.js'), 'utf8');
  for (const [language, expected] of [
    [0, '練習だけです。復習の予定は変わりません。'],
    [1, 'Practice only. Your reviews stay as they are.'],
  ]) {
    assert.equal(source.split(expected).length - 1, 1);
    for (const mode of ['read', 'self', 'choice']) {
      const lines = [];
      displayBranch(
        'decks/player/mount.js',
        '[\'choice\', t("4択")]]);',
        'box.append(answering);',
        {
          ctx: { prefs: { mode } },
          answering: { append: (line) => lines.push(line) },
          el: (tag, style, text) => text,
          t: (...pair) => pair[language],
        },
      );
      assert.deepEqual(lines, mode === 'choice' ? [expected] : []);
    }
  }
});

test('an unknown count of unaided answers stays unknown in both languages', () => {
  for (const [independent, expected] of [
    [null, ['ヒントあり 2 ・未回答 1', 'With help 2 · Unanswered 1']],
    [3, ['自力 3 · 助けあり 2 · 未回答 1', 'Independent 3 · With help 2 · Unanswered 1']],
  ]) {
    const lines = [];
    displayBranch(
      'assessment-view.mjs',
      "if (independence) main.append(node('p', 'exam-independence',",
      "const counts = node('dl', 'exam-counts');",
      {
        independence: { answered: 5, assisted: 2, unanswered: 1, independent },
        main: { append: (line) => lines.push(...line) },
        node: (tag, style, text) => text,
        tx: (...pair) => pair,
      },
      true,
    );
    assert.deepEqual(lines, expected);
  }
});

test('a question unavailable here still has its answers', () => {
  const version = {};
  displayBranch(
    'corridor.js',
    "version.textContent = resolved.status === 'available'",
    'body.append(version);',
    {
      resolved: { status: 'unavailable' },
      loading: null,
      version,
      tx: (...pair) => pair,
    },
    true,
  );
  assert.deepEqual(version.textContent, [
    'この問題はここでは表示できません。答えは下にあります。',
    "This question can't be shown here. Your answers are below.",
  ]);
});

test('the practice chooser adds a status paragraph only on error', () => {
  for (const error of [undefined, '', 'test error']) {
    const nodes = [];
    const note = {};
    displayBranch(
      'corridor.js',
      "['cloze', 'production', 'listening'].filter((mode) => state[mode])));",
      '\n  }\n  const hasCloze = entry.plan',
      {
        state: { error },
        choices: 'choices',
        confirm: 'confirm',
        note,
        main: { append: (...values) => nodes.push(...values) },
      },
    );
    assert.deepEqual(
      nodes,
      error ? ['choices', 'confirm', { textContent: error }] : ['choices', 'confirm'],
    );
  }
});
