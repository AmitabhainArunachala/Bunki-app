/**
 * One engine for every Bunki surface, and no way round it.
 *
 * modules/srs-days.mjs is the only door to the scheduler (srs-core and ts-fsrs under Anki's study day and steps, held to
 * Anki's own numbers by srs-anki-parity.test.mjs). This file fails when a surface builds a scheduler of its own, reads the
 * library past that door, prices an answer by anything but its grade, or gives a card another date or another day to be due
 * than the other surfaces do. The shared Study Room runs its own engine (vendor/shared-study-engine, kept in its own
 * repository and not changed here).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { studyClock } from '../prototypes/corridor/modules/study-day.mjs';
import { readableAccent } from '../prototypes/corridor/decks/player/room-skin.mjs';
import vm from 'node:vm';

const ROOT = fileURLToPath(new globalThis.URL('..', import.meta.url));
const CORRIDOR = join(ROOT, 'prototypes/corridor');
const VENDOR = 'vendor/shared-study-engine/client/vendor';
const DOOR = 'modules/srs-days.mjs';

/** the app's own script files: not the vendored engine, not data, not the verifiers and tests */
function appFiles(dir = CORRIDOR, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const rel = relative(CORRIDOR, path);
    if (['vendor', 'data', 'tools', 'contracts', 'node_modules'].includes(rel)) continue;
    if (statSync(path).isDirectory()) appFiles(path, out);
    else if (/\.(?:m?js|html)$/u.test(name) && !/\.test\.|(?:^|\/)verify-/u.test(rel))
      out.push(rel);
  }
  return out;
}
const files = new Map(appFiles().map((rel) => [rel, readFileSync(join(CORRIDOR, rel), 'utf8')]));
/** the text without comments, so a sentence about the scheduler is not taken for a use of it */
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/(^|\s)\/\/[^\n]*/gu, '$1');
const having = (pattern) =>
  [...files]
    .filter(([, text]) => pattern.test(code(text)))
    .map(([rel]) => rel)
    .sort();

describe('no surface has a scheduler of its own', () => {
  it('scans the app', () => {
    expect(files.size).toBeGreaterThan(80);
    for (const rel of ['corridor.js', 'decks/player/engine.js', DOOR])
      expect([...files.keys()]).toContain(rel);
  });

  it('only the one door imports the vendored schedule owner', () => {
    expect(having(/(?:from|import\()\s*['"][^'"]*srs-core\.mjs['"]/u)).toEqual([DOOR]);
  });

  it('nothing builds a scheduler from the library', () => {
    expect(
      having(
        /\bgeneratorParameters\s*\(|\.fsrs\s*\(|\bnew\s+(?:FSRS|FSRSAlgorithm)\b|\bforgetting_curve\s*\(/u,
      ),
    ).toEqual([DOOR]);
  });

  it('only the surfaces that hand it to the door load the library', () => {
    expect(having(/(?:from|import\()\s*['"][^'"]*ts-fsrs\.mjs['"]/u)).toEqual([
      'corridor.js',
      'decks/context-dense/mount.js',
      'decks/personal/mount.mjs',
      'decks/player/mount.js',
    ]);
  });

  it('every surface goes through the door', () => {
    expect(having(/(?:from|import\()\s*['"][^'"]*srs-days\.mjs['"]/u)).toEqual([
      'corridor.js',
      'decks/context-dense/engine.js',
      'decks/personal/engine.mjs',
      'decks/personal/mount.mjs',
      'decks/player/engine.js',
    ]);
  });

  it("the old day count is kept only to replay your own texts' earlier answers", () => {
    expect(having(/createUtcDayScheduler/u)).toEqual(['decks/personal/engine.mjs', DOOR]);
  });

  it('no surface decides by its own clock that a card is due, or files the day’s counts under the calendar’s midnight', () => {
    const own =
      /(?:new Date|Date\.parse)\(\w+\??\.due\)(?:\.getTime\(\))?\s*<=?\s*(?:now|Date)|S\.stats\[\s*dayKey/gu;
    const found = [...files].flatMap(([rel, text]) =>
      (code(text).match(own) ?? []).map((hit) => `${rel}: ${hit}`),
    );
    // the one rule itself, for the moment before the scheduler has loaded
    expect(found).toEqual(['corridor.js: Date.parse(rec.due) <= now']);
  });

  it('settings come from one pin, and no surface names weights, steps or a retention of its own to a scheduler', () => {
    const read = (path) => JSON.parse(readFileSync(join(CORRIDOR, path), 'utf8'));
    expect(read(`${VENDOR}/fsrs-pin.json`)).toEqual(read('data/fsrs-pin.json'));
    expect(
      having(/(?<![.\w])(?:request_retention|relearning_steps|maximum_interval|enable_fuzz)\s*:/u),
    ).toEqual([]);
  });
});

describe('an answer is priced by its grade, never by its speed', () => {
  it('no surface works out a grade from the time an answer took', () => {
    const line =
      /\b(?:last)?(?:rating|grade)\s*=[^=;\n]*(?:elapsed|duration|performance\.now|Date\.now|\bms\b)/iu;
    const found = [];
    for (const [rel, text] of files)
      code(text)
        .split('\n')
        .forEach((row) => {
          if (line.test(row)) found.push(`${rel}: ${row.trim().slice(0, 160)}`);
        });
    expect(found).toEqual([]);
  });

  it('the Living World grades right as Good and wrong as Again', () => {
    expect(files.get('living-world/lw-modal.mjs')).toContain(
      'lastRating = s3WrongCount > 0 ? 1 : 3;',
    );
  });
});

describe('the same answers give the same dates everywhere', () => {
  it('the saved-word review, the deck player, the context deck and your own texts agree at awkward hours', () => {
    const run = spawnSync(process.execPath, [join(ROOT, 'tools/support/srs-surfaces.mjs')], {
      encoding: 'utf8',
      env: { ...process.env, TZ: 'Asia/Tokyo' },
    });
    expect(run.status, run.stderr).toBe(0);
    const { rows, gates, moved } = JSON.parse(run.stdout);
    expect(rows).toHaveLength(8);
    for (const row of rows)
      expect([row.deck, row.context, row.personal]).toEqual([row.review, row.review, row.review]);
    // 08:52 Good, 09:03 Good: one sitting, so the first interval, never a day counted between them
    expect(rows.map((row) => row.days)).toEqual([0, 2, 11, 0, 2, 4, 12, 27]);
    // a known card opens everywhere at the first minute of its study day, and nowhere a minute sooner
    expect(gates).toHaveLength(5);
    for (const [sooner, opened] of gates) {
      expect(sooner).toEqual([false, false, false, false, false]);
      expect(opened).toEqual([true, true, true, true, true]);
    }
    // answers your own texts kept from before the study day replay to the dates they had
    expect(moved).toEqual([]);
  });
});

it('the month on Me names the study day: at 00:40 today is still the evening before', () => {
  const at = (iso) =>
    class extends Date {
      constructor(...args) {
        super(...(args.length ? args : [iso]));
      }
    };
  const lifted = corridorDeclarations('corridor.js', ['meSealsPart']);
  const month = (iso, seal) => {
    const cells = [];
    const el = (tag, cls = '', text = '') => {
      const node = {
        tag,
        cls,
        text,
        kids: [],
        dataset: {},
        style: { setProperty() {} },
        setAttribute() {},
        addEventListener() {},
      };
      node.classList = { add: (...more) => (node.cls += ` ${more.join(' ')}`) };
      node.append = (...kids) => node.kids.push(...kids);
      if (/^me-day($| )/u.test(cls)) cells.push(node);
      return node;
    };
    const key = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    vm.runInNewContext(`${lifted}\nmeSealsPart(days, null)`, {
      Date: at(iso),
      days: new Map([[seal, { cards: 3 }]]),
      dayKey: key,
      studyClock,
      el,
      tx: (ja) => ja,
      bi: () => false,
      meMonthBack: 0,
      ME_MONTHS_EN: Array(12).fill('month'),
      Map,
      Set,
      Math,
      String,
      Array,
    });
    const today = cells.filter((cell) => cell.cls.includes('is-today'));
    return today.map((cell) => [cell.kids[0].text, cell.cls.includes('seal')]);
  };
  expect(month('2027-01-15T00:40:00', '2027-01-14')).toEqual([['14', true]]);
  expect(month('2027-01-01T00:40:00', '2026-12-31')).toEqual([['31', true]]);
  expect(month('2027-01-15T12:00:00', '2027-01-15')).toEqual([['15', true]]);
});

it('a colour of the learner stays visible on the ground of the room', () => {
  const light = { ink: '#1b2430', surface: '#ffffff' };
  const seen = (hex, on) => {
    const lum = (h) =>
      [1, 3, 5]
        .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const [a, b] = [lum(hex), lum(on)].sort((p, q) => q - p);
    return (a + 0.05) / (b + 0.05);
  };
  for (const pick of ['#ffff66', '#fdfdfd', '#e8ff6b', '#2f5bd3'])
    expect(
      seen(readableAccent({ accent: pick, ...light, floor: 3 }), light.surface),
    ).toBeGreaterThanOrEqual(3);
  expect(readableAccent({ accent: '#2f5bd3', ...light, floor: 3 })).toBe('#2f5bd3');
});
