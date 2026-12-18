// Exercise the GPU fallback with the actual native dictionary host. No fetch,
// app startup, real visit history, browser, or network connection is needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { stillAtLevel, stillIndex, stillKana } from '../sky/star7/chart-still.mjs';
import { LEVELS, createLearningLevel, levelCode } from '../modules/learning-level.mjs';
import { kanaBands } from '../sky/level-sky.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const data = name => JSON.parse(read('data/share_alike/' + name + '.json'));
const D = { words: data('words').words, dict: data('dict').words, kanji: data('kanji').kanji };
const sky = data('sky');
const app = read('corridor.js');
const start = app.indexOf('hasGlyph:', app.indexOf('await showStillChart({'));
const end = app.indexOf('\n      open(', start);
assert.ok(start > 0 && end > start);
const host = runInNewContext([
  app.slice(app.indexOf('const KANA_VOWEL_ROWS ='), app.indexOf('function kanaReadingKey(')),
  ...['kataToHira', 'kanaReadingKey', 'discoveryWordGrade'].map(name => {
    const from = app.indexOf('function ' + name + '(');
    assert.ok(from >= 0, name);
    return app.slice(from, app.indexOf('\n}', from) + 2);
  }),
  '({' + app.slice(start, end) + '})',
].join('\n'), { D, levelCode, KATA_TO_HIRA_OFFSET: 96 });
const index = stillIndex(sky, JSON.parse(read('sky/star6/sky-stars.json')), host);

test('every region offers only words graded for the reading on its native sheet', () => {
  const available = new Map();
  for (const code of LEVELS) {
    const chart = stillAtLevel(index, code, host.grade);
    assert.equal(chart.regions.length, 8);
    for (const region of chart.regions) {
      assert.ok(region.families.length, code);
      for (const ci of region.families) {
        for (const k of chart.families.get(ci).members) {
          const ids = chart.character(k).words;
          assert.ok(ids.length);
          for (const id of ids) {
            const hit = chart.word(id);
            assert.equal(hit, index.word(id));
            assert.equal(hit.reading, host.reading(hit.text));
            assert.equal(host.grade(hit.text, hit.reading), code, hit.text);
            available.set(id, code);
          }
        }
      }
    }
  }
  for (const [text, reading, code] of [['一昨年', 'おととし', 'N5'], ['大分', 'だいぶん', 'N2']]) {
    const hit = index.find(text).find(w => w.kind === 'word' && w.text === text);
    assert.equal(hit.reading, reading);
    assert.equal(available.get(hit.id), code);
  }
  assert.equal(index.count(), 0);
});

test('an ungraded reading stays reachable through exact search and history alone', () => {
  const hit = index.find('一目').find(w => w.kind === 'word' && w.text === '一目');
  assert.equal(hit.reading, 'ひとめ');
  assert.equal(host.grade(hit.text, hit.reading), '');
  const ci = index.character(hit.members[0]).ci;
  index.visit(ci);
  for (const code of LEVELS) {
    const chart = stillAtLevel(index, code, host.grade);
    assert.equal(chart.find('一目').find(w => w.id === hit.id && w.kind === 'word'), hit);
    for (const k of hit.members) assert.ok(!chart.character(k)?.words.includes(hit.id));
    assert.deepEqual(chart.recent(), [ci]);
  }
  assert.equal(stillAtLevel(index, '', host.grade), index);
  assert.equal(stillAtLevel(index, 'all', host.grade), index);
  assert.equal(stillAtLevel(index, 'N2', () => '').families.size, 0);
});

test('the bundled kana river keeps all 500 spellings outside the kanji index, with identical rail membership', () => {
  const sourceRows = JSON.parse(read('sky/star6/sky-kana.json')).words;
  const before = JSON.stringify(sourceRows);
  const control = createLearningLevel();
  const river = stillKana(sourceRows, host, control);
  assert.equal(river.browse().length, 500);
  const full = river.browse();
  const bands = kanaBands(sourceRows, host.grade);
  const primary = full.filter(hit => hit.available);
  assert.equal(primary.length, 477);
  for (const hit of full) {
    const entry = river.word(hit.id);
    if (hit.available) {
      assert.deepEqual(entry, {kind:'word',text:hit.text,reading:hit.text});
      assert.equal(host.primaryReading(hit.text), entry.reading);
      assert.equal(host.reading(hit.text), entry.reading);
    } else assert.equal(entry, null);
    assert.ok(river.find(hit.text).some(row => row === hit));
  }
  for (const code of LEVELS) {
    control.choose(code);
    const expected = full.filter(hit => bands[hit.id] === Number(code[1]));
    assert.deepEqual(river.browse(), expected, code);
    assert.ok(expected.every(hit => hit.available && hit.grade === code));
  }
  control.choose('N1');
  assert.deepEqual(river.browse(), []);
  assert.equal(river.find('アア')[0].text, 'ああ');
  assert.equal(control.value, 'N1');
  control.choose('all');
  assert.deepEqual(river.browse(), full);
  assert.equal(JSON.stringify(sourceRows), before);
});

test('unavailable, malformed and changed kana cannot map to a convenient chart number', () => {
  const known = new Map([['かな','かな'],['みな','べつ']]);
  const source = { primaryReading: text => known.get(text), grade: () => 'N3' };
  const control = createLearningLevel();
  assert.equal(stillKana(null, source, control), null);
  const river = stillKana([null, ['上手'], ['かな','syllables'], ['みな','everyone'], ['かな','duplicate']], source, control);
  assert.deepEqual(river.browse().map(row => row.id), [2, 3]);
  assert.equal(river.word(0), null);
  assert.equal(river.word(3), null);
  assert.equal(river.word(4), null);
  control.choose('N3');
  assert.deepEqual(river.browse().map(row => row.text), ['かな']);
  known.set('かな', 'べつ');
  assert.equal(river.word(2), null);
});

test('still chart and picker hold contrast across the theme inks, including the brightest wash and hover', () => {
  const sheet = read('sky/star7/chart-still.mjs').split('const sheetInk = ')[1].split('async function source')[0];
  const css = read('corridor.css');
  assert.doesNotMatch(sheet, /var\(--red/);
  assert.match(sheet, /::placeholder\s*\{\s*color:var\(--nc-sheet-muted\)/);
  const percent = matcher => Number(sheet.match(matcher)?.[1]) / 100;
  const muted = percent(/--nc-sheet-muted: color-mix\(in srgb, var\(--ink-2\) (\d+)%/);
  const wash = percent(/var\(--nc-sheet-gold\) (\d+)%, transparent/);
  const hover = percent(/--nc-hover: color-mix\(in srgb, var\(--ink\) (\d+)%/);
  const rgb = hex => hex.match(/[\da-f]{2}/gi).map(s => parseInt(s, 16));
  const mix = (a, b, t) => a.map((v,i) => v + (b[i] - v)*t);
  const lum = c => c.map(x => x/255).reduce((sum,x,i) =>
    sum + [.2126,.7152,.0722][i]*(x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4), .05);
  const golds = [rgb(css.match(/--gold:\s*(#[\da-f]{6})/i)[1]),rgb(sheet.match(/var\(--gold,\s*(#[\da-f]{6})/i)[1])];
  let tested = 0;
  for (const block of css.split('}')) {
    const colors = Object.fromEntries([...block.matchAll(/--(ground(?:-2)?|ink(?:-2)?):\s*(#[\da-f]{6})\b/gi)]
      .map(([,name,value]) => [name,rgb(value)]));
    if (Object.keys(colors).length !== 4) continue;
    tested++;
    const {ground,ink} = colors;
    for (const gold of golds) {
      const top = mix(ground, gold, wash);
      for (const fill of [ground, colors['ground-2'], top, mix(top,ink,hover), mix(ground,ink,hover)])
        for (const text of [ink, mix(ink, colors['ink-2'], muted)]) {
          const contrast = Math.max(lum(text)/lum(fill),lum(fill)/lum(text));
          assert.ok(contrast >= 4.5, 'palette '+tested+' contrast '+contrast);
        }
    }
  }
  assert.ok(tested >= 11);
});
