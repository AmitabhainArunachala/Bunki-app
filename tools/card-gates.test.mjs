/* global Buffer, URL, process */
// Tries to cheat the card studio. A step of a card can't be skipped, a card can't say more about itself than was done for
// it, and every attempt here has to be refused. The cards are made in an empty folder of the test's own.
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

const WORK = mkdtempSync(join(tmpdir(), 'card-gates-'));
process.env.CARD_STUDIO_WORK = WORK; // read when the studio is loaded, so it comes before the imports below
const { openBrowser } = await import('../design/studio/lib/browser.mjs');
const { tend } = await import('../design/studio/lib/lint.mjs');
const { openings } = await import('../design/studio/lib/opening.mjs');
const { press } = await import('../design/studio/lib/press.mjs');
const { BEFORE_LOCKS, hashOf, lintRecords, missing, note, readRecord } =
  await import('../design/studio/lib/record.mjs');
const { colourFaults } = await import('../design/studio/lib/colour.mjs');
const { library } = await import('../design/studio/lib/store.mjs');

const studio = (...args) => {
  const run = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('../design/studio/studio.mjs', import.meta.url)), ...args],
    { encoding: 'utf8' },
  );
  return { ok: run.status === 0, says: run.stdout + run.stderr };
};
const dir = (word) => join(WORK, 'cards', word);
const file = (word, name) => join(dir(word), name);
const json = (word) => JSON.parse(readFileSync(file(word, 'card.json'), 'utf8'));
const change = (word, fields) =>
  writeFileSync(file(word, 'card.json'), JSON.stringify({ ...json(word), ...fields }, null, 2));
const card = (word) => library().cards.find((c) => c.id === word);

const WHOLE = {
  made_by: 'maker-1',
  tier: 'letter',
  idea: 'Drops of the word fall down the page and the page fills.',
  directions: [0.9, 0.6, 0.4, 0.1].map((expected, i) => ({
    idea: `Direction ${i}`,
    expected,
    chosen: i === 3,
    why: '',
  })),
  moves: ['one-giant'],
  refs: { far: [] },
  claims: [{ says: '雨 is rain', source: 'JMdict 雨', kind: 'fact' }],
};
const ANSWER = {
  first_impression: 'Rain falls through the word.',
  could_read_word: true,
  faults: ['picture-twice: the bridge comes back on the last screen'],
  stronger_part: 'The sentence screen is calmer than the approved one.',
  weaker_part: 'The first screen has less depth than the approved one.',
  holds: true,
  facts_ok: true,
  facts_faults: [],
};

/** A card with its folder, up to the plan. What needs a browser is written the way the commands write it. */
const start = (word) => {
  expect(studio('context', word).ok).toBe(true);
  note(word, 'see', { asked: 'rain', works: ['x'] });
  expect(studio('hands', word).says).toContain('On the record');
  expect(studio('new', word).ok).toBe(true);
  change(word, WHOLE);
  writeFileSync(file(word, 'card.html'), `<section class="sc">${word}</section>`);
  writeFileSync(file(word, 'card.css'), '.sc { height: 844u; }');
};
const drawn = (word) => {
  start(word);
  note(word, 'opening', { pictures: [1, 2, 3], chosen: 1 });
  expect(studio('plan', word).says).toContain('is whole');
  expect(studio('build', word).ok).toBe(true);
  for (const step of ['check', 'shot', 'press'])
    note(word, step, { ok: true, colour: 'sRGB', state: hashOf(card(word)) });
};
const packed = (word, token) => note(word, 'pack', { token, state: hashOf(card(word)) });
const judge = (word, answer, by = 'judge-1') => {
  const from = join(WORK, 'answer.json');
  writeFileSync(from, JSON.stringify(answer));
  return studio('judge', word, '--by', by, '--from', from);
};
const judged = (word) => {
  drawn(word);
  packed(word, 't1');
  expect(judge(word, { ...ANSWER, token: 't1' }).says).toContain('Taken from judge-1');
};

const browser = await openBrowser().catch((error) => {
  if (process.env.KAIRO_BROWSER) throw error; // CI has a browser, so there these tests never skip themselves
  return null;
});
beforeEach(() => {
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(join(WORK, 'cards'), { recursive: true });
});
afterAll(async () => {
  await browser?.close();
  rmSync(WORK, { recursive: true, force: true });
});

describe('the honest way through', { timeout: 60_000 }, () => {
  it('leads to ready, with a record that lint accepts', () => {
    judged('雨');
    expect(studio('ready', '雨').says).toContain('雨 is ready for the owner');
    expect(json('雨').state).toBe('ready');
    expect(studio('lint').says).toContain('Library is sound');
    expect(readRecord('雨').rows.map((r) => r.step)).toEqual(
      'context see hands opening plan build check shot press pack judge ready'.split(' '),
    );
  });

  it('keeps what was looked at before the folder existed', () => {
    studio('context', '雨');
    expect(existsSync(dir('雨'))).toBe(false);
    studio('new', '雨');
    expect(readRecord('雨')).toMatchObject({ broken: 0, rows: [{ step: 'context' }] });
  });

  it('counts state and cost as no change to the card', () => {
    drawn('雨');
    const before = hashOf(card('雨'));
    studio('cost', '雨', '--tokens', '500000', '--minutes', '12', '--tries', '2');
    studio('hold', '雨', 'the rain is only a backdrop');
    expect(json('雨').state).toBe('held back: the rain is only a backdrop');
    expect(hashOf(card('雨'))).toBe(before);
  });

  it('takes the design from one judge and the facts from another', () => {
    drawn('雨');
    packed('雨', 't1');
    const { facts_ok, facts_faults, ...design } = ANSWER;
    expect(judge('雨', { ...design, token: 't1' }).ok).toBe(true);
    expect(missing(card('雨')).join()).toContain('nobody has judged the facts');
    expect(judge('雨', { facts_ok, facts_faults, token: 't1' }, 'judge-2').ok).toBe(true);
    expect(missing(card('雨'))).toEqual([]);
  });
});

describe('cheating is refused', { timeout: 60_000 }, () => {
  it('starting, planning or drawing before the steps ahead of it', () => {
    expect(studio('new', '雨').says).toContain('Read what is known first');
    start('雨');
    expect(studio('plan', '雨').says).toContain('opening: not done');
    expect(studio('build', '雨')).toMatchObject({ ok: false });
    expect(studio('judge', '雨', '--pack').says).toContain('press: not done');
  });

  it('marking a card ready with nothing done', () => {
    studio('context', '雨');
    studio('new', '雨');
    const { ok, says } = studio('ready', '雨');
    expect(ok).toBe(false);
    for (const step of 'see hands opening plan build check shot press judge'.split(' '))
      expect(says).toContain(`${step}: not done`);
    expect(says).toContain('"made_by" must name');
    expect(json('雨').state).toBe('planned');
  });

  it.each([
    ['its looks', () => writeFileSync(file('雨', 'card.css'), '.sc { height: 900u; }')],
    ['a picture', () => writeFileSync(file('雨', 'art/new.webp'), 'x')],
    ['a claim', () => change('雨', { claims: [{ says: 'a', source: 'b', kind: 'fact' }] })],
    ['its maker', () => change('雨', { made_by: 'somebody else' })],
  ])('changing the card after it was judged: %s', (_, edit) => {
    judged('雨');
    edit();
    const { ok, says } = studio('ready', '雨');
    expect(ok).toBe(false);
    for (const step of ['build', 'check', 'shot', 'press'])
      expect(says).toContain(`${step}: the card has changed since`);
    expect(says).toContain('the card has changed since the design was judged');
  });

  it('changing a card that is already ready', () => {
    judged('雨');
    studio('ready', '雨');
    writeFileSync(file('雨', 'card.css'), '');
    expect(studio('lint').says).toContain('it says ready, but check: the card has changed since');
  });

  it('a check that didn’t look at the colours', () => {
    drawn('雨');
    // the whole test run may stand on one earlier day, so this check carries its own
    const at = '2026-12-25T00:00:00.000Z';
    note('雨', 'check', { ok: true, at, state: hashOf(card('雨')) });
    expect(studio('judge', '雨', '--pack').says).toContain('museums’ colours were kept');
  });

  it('a museum’s file left in its own wide colours, which every crop would come out dull from', () => {
    start('雨');
    change('雨', { works: ['met-1'] });
    const icc = Buffer.alloc(200);
    icc.writeUInt32BE(1, 128);
    icc.write('desc', 132, 'latin1');
    icc.writeUInt32BE(150, 136);
    icc.write('desc', 150, 'latin1');
    icc.writeUInt32BE(17, 158);
    icc.write('Adobe RGB (1998)\0', 162, 'latin1');
    const jpeg = [
      Buffer.from('ffd8ffe200d8', 'hex'),
      Buffer.from('ICC_PROFILE\0\x01\x01', 'latin1'),
      icc,
    ];
    mkdirSync(join(dir('雨'), 'raw'), { recursive: true });
    writeFileSync(file('雨', 'raw/met-1.jpg'), Buffer.concat(jpeg));
    expect(colourFaults(card('雨')).join()).toContain('still in Adobe RGB (1998)');
    writeFileSync(file('雨', 'raw/met-1.jpg'), Buffer.from('ffd8ffe0', 'hex'));
    expect(colourFaults(card('雨'))).toEqual([]);
  });

  it('judging your own card', () => {
    drawn('雨');
    packed('雨', 't1');
    for (const by of ['maker-1', ' Maker-1 '])
      expect(judge('雨', { ...ANSWER, token: 't1' }, by).says).toContain('can’t judge it');
    change('雨', { made_by: '' });
    packed('雨', 't2');
    expect(judge('雨', { ...ANSWER, token: 't2' }).says).toContain('Not yet');
  });

  it('bringing back an old token, a used one, a made-up one or none', () => {
    drawn('雨');
    packed('雨', 'old');
    writeFileSync(file('雨', 'card.css'), '.sc { height: 900u; }');
    studio('build', '雨');
    for (const step of ['check', 'shot', 'press'])
      note('雨', step, { ok: true, colour: 'sRGB', state: hashOf(card('雨')) });
    expect(judge('雨', { ...ANSWER, token: 'old' }).says).toContain('an older version');
    expect(judge('雨', { ...ANSWER, token: 'made-up' }).says).toContain('no token from a pack');
    expect(judge('雨', ANSWER).says).toContain('no token from a pack');
    packed('雨', 'new');
    expect(judge('雨', { ...ANSWER, token: 'new' }).ok).toBe(true);
    expect(judge('雨', { ...ANSWER, token: 'new' }, 'judge-2').says).toContain('already used');
  });

  it('an answer that never compared the card with the approved page', () => {
    drawn('雨');
    packed('雨', 't1');
    for (const field of ['stronger_part', 'weaker_part'])
      expect(judge('雨', { ...ANSWER, [field]: '', token: 't1' }).says).toContain('No comparison');
    expect(judge('雨', { ...ANSWER, holds: 'yes', token: 't1' }).says).toContain('true or false');
  });

  it('asking judges until one says yes', () => {
    drawn('雨');
    packed('雨', 't1');
    judge('雨', { ...ANSWER, holds: false, token: 't1' });
    packed('雨', 't2');
    judge('雨', { ...ANSWER, token: 't2' }, 'judge-2');
    expect(studio('ready', '雨').says).toContain('doesn’t hold beside the approved page');
  });

  it.each([
    ['changing a line', (l) => l.map((x) => x.replace('"ok":true', '"ok":true,"by":"me"'))],
    ['taking a line out', (l) => l.toSpliced(3, 1)],
    ['swapping two lines', (l) => [l[1], l[0], ...l.slice(2)]],
    ['writing a line in', (l) => [...l, JSON.stringify({ step: 'judge', answer: ANSWER })]],
    ['writing something that isn’t a line', (l) => ['{', ...l]],
  ])('a record touched by hand: %s', (_, edit) => {
    judged('雨');
    const path = file('雨', 'record.jsonl');
    const lines = readFileSync(path, 'utf8').trim().split('\n');
    writeFileSync(path, `${edit(lines).join('\n')}\n`);
    expect(studio('ready', '雨').says).toMatch(/the record: line \d+ was changed/u);
    expect(studio('lint').says).toMatch(/line \d+ of record\.jsonl was changed/u);
  });

  it('another card’s record', () => {
    judged('雨');
    start('雪');
    cpSync(file('雨', 'record.jsonl'), file('雪', 'record.jsonl'));
    expect(studio('ready', '雪').says).toContain('the record: line 1 was changed');
  });

  it('writing the state "ready" by hand, whatever the record holds', () => {
    judged('雨');
    change('雨', { state: 'ready' });
    expect(studio('lint').says).toContain('"studio ready" didn’t say so of this version');
    for (const state of ['Ready', 'ready, waiting for the owner', 'done', 'judged']) {
      change('雨', { state });
      expect(studio('lint'), state).toMatchObject({ ok: false });
    }
    rmSync(file('雨', 'record.jsonl'));
    change('雨', { state: 'made' });
    expect(studio('lint').says).toContain('it has no record.jsonl');
  });

  it('going back to ready after the card was held back', () => {
    judged('雨');
    studio('ready', '雨');
    studio('hold', '雨', 'the owner would scroll past it');
    change('雨', { state: 'ready' });
    expect(studio('lint')).toMatchObject({ ok: false });
  });

  it('writing "approved", which is the owner’s word alone', () => {
    judged('雨');
    for (const state of ['approved', 'look approved']) {
      change('雨', { state, owner: 'yes' });
      expect(studio('lint').says).toContain('only the owner approves');
    }
    change('雨', { state: 'approved' });
    expect(lintRecords([card('雨')], [{ approves: '雨', kept: null }]).join()).toContain(
      'approves',
    );
    expect(lintRecords([card('雨')], [{ approves: '雨', kept: 'a' }])).toEqual([]);
  });

  it('leaving out the hands without saying why, or using one nobody has', () => {
    studio('context', '雨');
    expect(studio('hands', '--for', '雨', '--no-hand').says).toContain('Say why');
    expect(studio('hands', '--for', '雨', '--no-hand', 'the printed 雨 is stronger').ok).toBe(true);
    expect(readRecord('雨').rows.at(-1).none).toBe('the printed 雨 is stronger');
    studio('new', '雨');
    change('雨', { hands: ['nobody'] });
    expect(studio('ready', '雨').says).toContain('Hand "nobody" isn\'t in library/hands.jsonl');
  });

  it('waving every machine check through with one short word', () => {
    start('雨');
    change('雨', { known: [{ has: 'e', why: 'fine' }] });
    expect(studio('plan', '雨').says).toContain('"known" sets aside "e"');
  });

  it('adding a card to the seven that came before the locks', () => {
    expect(BEFORE_LOCKS).toEqual(['まで', 'ゆっくり', '五つ', '夕立', '水面', '矛盾', '迷う']);
  });
});

describe('seen in a browser', { timeout: 60_000 }, () => {
  const picture = async (name, colour, options = {}) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, ...options });
    await page.setContent(
      `<body style="margin:0;background:${colour}"><p style="font:200px serif">雨</p>`,
    );
    const path = join(WORK, name);
    await page.screenshot({ path, type: 'jpeg', quality: options.quality ?? 90 });
    await page.close();
    return path;
  };

  it.skipIf(!browser)('three copies of one opening are one opening', async () => {
    start('雨');
    const one = await picture('one.jpg', '#cde');
    const copy = join(WORK, 'copy.jpg');
    writeFileSync(copy, readFileSync(one));
    const again = await picture('again.jpg', '#cde', { quality: 40 });
    const larger = await picture('larger.jpg', '#cde', { deviceScaleFactor: 2 });
    expect(studio('opening', '雨', one, copy, again, '--chosen', '1').says).toContain(
      '1 and 2, 1 and 3, 2 and 3 are the same picture',
    );
    expect((await openings(browser, card('雨'), [one, again, larger], 1)).same).toHaveLength(3);
    expect(readRecord('雨').rows.some((r) => r.step === 'opening')).toBe(false);
    expect(studio('opening', '雨', one, copy, '--chosen', '1').says).toContain('three pictures');

    const [two, three] = [await picture('two.jpg', '#a86'), await picture('three.jpg', '#233')];
    expect(studio('opening', '雨', one, two, three).says).toContain('Which one was chosen?');
    expect(studio('opening', '雨', one, two, three, '--chosen', '2').ok).toBe(true);
    expect(readRecord('雨').rows.at(-1)).toMatchObject({ step: 'opening', chosen: 2 });
    expect(existsSync(file('雨', 'stills/openings.jpg'))).toBe(true);
  });

  it.skipIf(!browser)('a page is pressed, and what fails is named', async () => {
    const path = join(WORK, 'page.html');
    const page = (body) =>
      writeFileSync(
        path,
        `<!doctype html><body style="margin:0">${body}<script>for (const el of document.querySelectorAll('[data-say]')) el.onclick = () => speechSynthesis.speak(new SpeechSynthesisUtterance(el.dataset.say))</script>`,
      );
    page('<p data-say="あめ">雨</p><button onclick="this.className = 1">Write it</button>');
    expect(await press(browser, path)).toEqual({
      bad: [],
      said: [
        { press: 'あめ', heard: 'あめ' },
        { press: 'Write it', heard: null },
      ],
    });
    page(
      '<button>Dead</button><p data-say="">雨</p><div style="position:relative"><p data-say="した">下</p><b style="position:absolute;inset:0;background:red"></b></div><img src="none.webp" style="width:500px;height:9px"><script>setTimeout(() => { throw new Error("oops") })</script>',
    );
    const { bad } = await press(browser, path);
    for (const fault of [
      '"Dead" says nothing and changes nothing',
      '"雨" says nothing',
      '"した" can’t be pressed',
      'The page is 500 wide',
      'none.webp doesn’t load',
      'The page throws: oops',
    ])
      expect(bad.join('\n')).toContain(fault);
  });
});

describe('the batch', { timeout: 60_000 }, () => {
  it('counts what the cards cost and why some were held back', () => {
    expect(studio('counts').says).toContain('No card has all three numbers yet');
    for (const [word, tokens] of [
      ['雨', '400000'],
      ['雪', '600000'],
    ]) {
      studio('context', word);
      studio('new', word);
      studio('cost', word, '--tokens', tokens, '--minutes', '10', '--tries', '2');
    }
    studio('hold', '雪', 'no picture says it');
    const { says } = studio('counts');
    expect(says).toContain('雪\t2\t600,000\t10\theld back\tno picture says it');
    expect(says).toContain('Average of the 2 with all three numbers: 2 tries, 500,000 tokens');
    expect(studio('cost', '雨', '--tokens', 'many').ok).toBe(false);
  });

  it('says where the plan stands, and copes without one', () => {
    expect(studio('queue')).toMatchObject({
      ok: true,
      says: expect.stringContaining('There is no plan yet'),
    });
    const line = (n, word) =>
      JSON.stringify({ n, word, reading: 'よみ', kind: 'picture', level: 'N5', idea: 'i' });
    writeFileSync(
      join(WORK, 'plan-100.jsonl'),
      ['雨', '雪', '風', '空', '海'].map((word, i) => line(i + 1, word)).join('\n'),
    );
    for (const word of ['雨', '雪', '風']) studio('context', word);
    studio('hands', '風'); // 空 is only read about
    studio('context', '空');
    for (const word of ['雨', '雪']) studio('new', word);
    change('雨', { state: 'ready' });
    studio('hold', '雪', 'no picture says it');
    expect(studio('queue').says).toMatch(/^1 done, 1 in work, 1 held back, 2 left/u);
  });

  it('names a fault that judges found on three cards', () => {
    for (const word of ['雨', '雪', '風']) {
      studio('context', word);
      studio('new', word);
      if (word === '風') expect(tend(library()).repeats).toEqual([]);
      note(word, 'judge', { answer: ANSWER });
    }
    expect(tend(library()).repeats).toEqual([['picture-twice', ['雨', '雪', '風']]]);
    expect(studio('tend').says).toContain('repeats: make it a check or say why not: 1');
  });
});
