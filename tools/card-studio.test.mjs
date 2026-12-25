/* global URL, process */
// The card studio is the shared library and tool for word cards. This holds what an agent relies on when it opens the
// repository: the way in works from both tools, the library is sound, and no picture is kept without its source.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { align, sounds } from '../design/studio/entry/page.mjs';
import { checkCraft } from '../design/studio/lib/craft.mjs';
import { profileOf } from '../design/studio/lib/cut.mjs';
import { whenMade } from '../design/studio/lib/dates.mjs';
import { library, picks } from '../design/studio/lib/store.mjs';
import { pageHtml } from '../design/studio/lib/page.mjs';
import { column, facing, line, spoken } from '../design/studio/lib/type.mjs';
import { MODEL, ROSTER, linesOf, recordings, voiceOf } from '../design/studio/lib/voice.mjs';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const read = (path) => readFileSync(at(path), 'utf8');
const rows = (path) =>
  read(path)
    .split('\n')
    .filter(Boolean)
    .map((row) => JSON.parse(row));
const studio = (...args) =>
  execFileSync(process.execPath, [at('design/studio/studio.mjs'), ...args], { encoding: 'utf8' });
const cards = readdirSync(at('design/studio/cards'));
const card = (word) => JSON.parse(read(`design/studio/cards/${word}/card.json`));

describe('the way in', () => {
  it('both tools open the same skill, and the first file an agent reads names it', () => {
    expect(lstatSync(at('.claude/skills/make-word-card')).isSymbolicLink()).toBe(true);
    expect(realpathSync(at('.claude/skills/make-word-card'))).toBe(
      at('.agents/skills/make-word-card'),
    );
    expect(read('.agents/skills/make-word-card/SKILL.md')).toMatch(
      /^---\nname: make-word-card\ndescription: .+\n---\n/u,
    );
    expect(read('AGENTS.md')).toContain('.agents/skills/make-word-card/SKILL.md');
  });

  it('every file the skill and the studio point to exists', () => {
    for (const folder of ['.agents/skills/make-word-card', 'design/studio'])
      for (const file of readdirSync(at(folder)).filter((name) => name.endsWith('.md')))
        for (const [, link] of read(`${folder}/${file}`).matchAll(
          /\]\((?!https?:)([^)#]+)[^)]*\)/gu,
        ))
          expect(
            existsSync(at(`${folder}/${decodeURIComponent(link)}`)),
            `${folder}/${file}: ${link}`,
          ).toBe(true);
  });
});

describe('the library', () => {
  it('is sound', () => expect(studio('lint')).toMatch(/Library is sound/u));

  it('gives a maker a short pack for a word nobody has made', () => {
    const pack = studio('context', '夕焼け');
    expect(pack).toContain('夕焼け');
    expect(pack.length).toBeLessThan(30_000);
  });

  it('shows a picture for every work on the wall, and offers nothing it left out', () => {
    const table = (path) =>
      read(path)
        .trim()
        .split('\n')
        .slice(1)
        .map((row) => row.split('\t'));
    const wall = table('design/studio/shelf/wall.tsv');
    const shelf = new Set(table('design/studio/shelf/works.tsv').map(([id]) => id));
    expect(wall.length).toBeGreaterThan(400);
    for (const [id, , , , tags, does] of wall) {
      expect(existsSync(at(`design/studio/shelf/wall/${id}.webp`)), id).toBe(true);
      expect(tags && does, id).toBeTruthy();
      expect(shelf.has(id), id).toBe(true);
    }
    for (const [id] of table('design/studio/shelf/left-out.tsv'))
      expect(shelf.has(id), id).toBe(false);
  });

  it('keeps every lesson’s evidence, and why a retired one went', () => {
    for (const lesson of rows('design/studio/library/lessons.jsonl')) {
      expect(lesson.seen?.length, lesson.id).toBeGreaterThan(0);
      if (lesson.state === 'retired') expect(lesson.why_retired, lesson.id).toBeTruthy();
    }
  });
});

describe('what we learned gets used', () => {
  it('every finding in use points at the code or the step that uses it', () => {
    const list = rows('design/studio/library/findings.jsonl');
    expect(list.length).toBeGreaterThan(130);
    // No quota for rules: more of them made worse pages. What went out has to say why.
    for (const f of list.filter((x) => x.state === 'dropped')) expect(f.why, f.id).toBeTruthy();
    for (const f of list.filter((x) => ['check', 'shown', 'step', 'advice'].includes(x.state))) {
      const [file, ...words] = f.where.split('#');
      expect(read(file), f.id).toContain(words.join('#'));
    }
  });

  it('what one maker wrote down reaches the next one, before anybody has tended the library', () => {
    const pack = studio('context', '帽子');
    const fresh = library().cards.flatMap((c) =>
      c.learned.filter((l) => !l.settled && l.kind !== 'against'),
    );
    expect(fresh.length).toBeGreaterThan(0);
    expect(pack).toContain(fresh.at(-1).rule);
    expect(pack).toContain('Not proven');
  });

  it('a retired lesson stops reaching anybody', () => {
    const pack = studio('context', '帽子');
    for (const l of rows('design/studio/library/lessons.jsonl'))
      expect(pack.includes(`- ${l.id}: `), l.id).toBe(l.state !== 'retired');
  });

  it('what the owner said comes before what judges said', () => {
    const lessons = rows('design/studio/library/lessons.jsonl');
    const owner = lessons.filter((l) => l.seen.some((x) => x.by === 'owner')).map((l) => l.id);
    expect(owner).toContain('readable-hand');
    expect(lessons[0].id).toBe('readable-hand');
  });

  it('a picture page that stands on one work is asked for another', () => {
    const page = { tier: 'picture', state: 'made', works: ['a'] };
    expect(checkCraft(page).join()).toContain('stands on 1 works');
    expect(checkCraft({ ...page, works: ['a', 'b'] })).toEqual([]);
  });

  it('every hand on the shelf has its letters, its terms and a credit', () => {
    const hands = rows('design/studio/library/hands.jsonl');
    expect(hands.length).toBeGreaterThan(30);
    for (const hand of hands) {
      for (const field of ['name', 'work', 'holder', 'page', 'terms', 'credit'])
        expect(hand[field], `${hand.id} ${field}`).toBeTruthy();
      for (const c of Object.keys(hand.chars))
        expect(
          existsSync(at(`design/studio/library/hands/${hand.id}-${c}.webp`)),
          `${hand.id} ${c}`,
        ).toBe(true);
    }
    expect(studio('hands', '夕', '--list')).toContain('Azuma Yoshisada');
  });
});

describe('the cards', () => {
  const works = new Map(library().works.map((work) => [work.id, work]));

  it.each(cards)('%s credits an open work for its pictures', (word) => {
    const art = existsSync(at(`design/studio/cards/${word}/art`))
      ? readdirSync(at(`design/studio/cards/${word}/art`))
      : [];
    const used = (card(word).works ?? []).map((id) => works.get(id));
    if (art.length) expect(used.length).toBeGreaterThan(0);
    for (const work of used) {
      expect(work.terms, work.id).toBeTruthy();
      expect(work.page, work.id).toMatch(/^https:/u);
      expect(work.state, work.id).not.toBe('refused');
    }
  });

  it('only the owner approves a card, so no other card says it is approved', () => {
    const said = new Set(
      picks()
        .filter((p) => ['a', 'b'].includes(p.kept))
        .map((p) => p.approves),
    );
    for (const word of cards.filter((name) => name !== '水面' && !said.has(name)))
      expect(card(word).state).not.toContain('approved');
  });
});

describe('type set by its ink', () => {
  const lefts = (html) => [...html.matchAll(/left:(-?[\d.]+)u/gu)].map(([, n]) => Number(n));

  it('closes ま and で up in a line, and leaves a card spaced by eye alone', () => {
    const [, , close] = lefts(line({ t: 'まで', size: 100 }));
    const [, , square] = lefts(line({ t: 'まで', size: 100, spacing: 'eye' }));
    expect(close).toBeLessThan(square - 10);
  });

  it('spaces giants by the edges that face each other, and keeps 一 and 日 from becoming 百', () => {
    expect(facing(0.2, 0.2)).toBeLessThan(facing(0.9, 0.9));
    const tops = [
      ...column({ t: '一日', size: 100, w: 800, spacing: 'ink' }).matchAll(/top:(-?[\d.]+)u/gu),
    ].map(([, n]) => Number(n));
    expect(tops[2] - tops[1]).toBeGreaterThan(60);
  });

  it('gives the voice the reading on the page, not a kanji to guess at', () => {
    expect(spoken('六つ', 'む|')).toBe('むつ');
    expect(spoken('今日は', 'きょう|~|')).toBe('きょうは');
  });

  it('lets a card speak only in the four chosen voices, and leaves no line without a recording', async () => {
    const app = await import('../services/voice/speak.mjs');
    expect(MODEL).toBe(app.VOICE_MODEL);
    const lib = library();
    for (const one of lib.cards) {
      const { voice, model, lines } = recordings(one.word);
      const { name, id } = voiceOf(one.word);
      expect([voice, model, id], one.word).toEqual([
        name,
        MODEL,
        await app.voiceForSeed(`word:${one.word}`),
      ]);
      const says = linesOf(pageHtml(one, lib, { fonts: '' }));
      expect(says.length, one.word).toBeGreaterThan(0);
      expect(
        says.filter((s) => !(lines[s]?.mp3.length > 2000)),
        one.word,
      ).toEqual([]);
    }
    expect(ROSTER).toHaveLength(app.VOICE_ROSTER.length);
    for (const file of ['lib/say.js', 'entry/page.js'])
      expect(read(`design/studio/${file}`)).not.toMatch(/speechSynthesis/u);
  });

  it('never prints a painter’s life or a whole period as the year of a work', () => {
    expect(whenMade('1760-1849', '1760-1849')).toBe('undated');
    expect(whenMade('1615–1868')).toBe('Edo period');
    expect(whenMade('1857', '1797-1858')).toBe('1857');
  });

  it('sees which colour profile a museum picture carries, so none is cropped dull', () => {
    const icc = Buffer.alloc(200);
    icc.writeUInt32BE(1, 128); // one tag
    icc.write('desc', 132, 'latin1');
    icc.writeUInt32BE(150, 136); // where it stands
    icc.write('desc', 150, 'latin1');
    icc.writeUInt32BE(17, 158); // its length, with the closing zero
    icc.write('Adobe RGB (1998)\0', 162, 'latin1');
    const jpeg = Buffer.concat([
      Buffer.from('ffd8ffe200d8', 'hex'),
      Buffer.from('ICC_PROFILE\0\x01\x01', 'latin1'),
      icc,
    ]);
    expect(profileOf(jpeg)).toBe('Adobe RGB (1998)');
    expect(profileOf(Buffer.from('ffd8ffe0', 'hex'))).toBe('');
  });

  it('never packs two kana of a column closer than a tenth of their size', () => {
    const height = (html) => Number(/height:([\d.]+)u;font-weight/u.exec(html)[1]);
    expect(height(column({ t: 'っくり', size: 100 }))).toBeGreaterThan(
      height(column({ t: 'っくり', size: 100, spacing: 'eye' })),
    );
  });
});

describe('the word page', () => {
  it('puts each reading over its own kanji and leaves the kana alone', () => {
    expect(align('値段が上がる', 'ねだんがあがる')).toEqual([
      ['値段', 'ねだん'],
      ['が', ''],
      ['上', 'あ'],
      ['がる', ''],
    ]);
    expect(align('ぎりぎり', 'ぎりぎり')).toEqual([['ぎりぎり', '']]);
  });

  it('works out a missing sound only when a single kanji is open', () => {
    expect(sounds('値上げ', 'ねあげ', [{ sound: 'ね' }, { sound: '' }])).toEqual(['ね', 'あ']);
    expect(sounds('今日', 'きょう', [{ sound: '' }, { sound: '' }])).toEqual(['', '']);
  });

  it('fails when a line of the old entry is missing from the page', () => {
    const at = mkdtempSync(join(tmpdir(), 'word-page-'));
    const check = () =>
      execFileSync(
        'node',
        [
          fileURLToPath(new URL('../design/studio/entry/check.mjs', import.meta.url)),
          ...['--facts', at, '--site', at, '上がる'],
        ],
        { encoding: 'utf8', stdio: 'pipe' },
      );
    mkdirSync(join(at, '上がる'));
    writeFileSync(join(at, '上がる.txt'), 'to rise\nます形polite\n値段が上がる\n');
    const page =
      '<p>to rise</p><dt>polite ます形</dt><p><ruby>値段<rt>ねだん</rt></ruby>が<b>上がる</b></p>';
    writeFileSync(join(at, '上がる/index.html'), page);
    expect(check()).toContain('0 not found');
    writeFileSync(join(at, '上がる/index.html'), page.replace('polite', ''));
    let told = '';
    try {
      check();
    } catch (error) {
      told = error.stdout;
    }
    expect(told).toContain('missing: polite');
    rmSync(at, { recursive: true });
  });
});
