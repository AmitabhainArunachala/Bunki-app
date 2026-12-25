/* global URL */
/** The look before the first paint (2026-11-14; one choice of colour, 2026-12-26). The app puts the look on the page
 * at the end of its start-up (boot(): setKairoTheme(themeId(), tintId())), so every load painted the bare default, 藍,
 * for about a quarter of a second first. A few marked lines in the head of index.html put the look on the html element
 * before any stylesheet is in. They cannot import the app's lists, so they carry their own: the looks, the night
 * looks, the sky's looks with the rooms' look under each, and the skies whose light the rooms wear as a tint.
 *
 * Since 26 December 2026 the rooms follow the sky where the build carries the new sky: the look somebody chose for the
 * rooms if one is kept, else the look under the sky's kept look, else 金. The whole build says that it carries the sky
 * with a mark on the html element (data-new-sky, written by scripts/build-whole.mjs). Without the mark nothing changed:
 * the kept look, else 藍, or 金 where the device asks for dark, and the sky's kept look is not read.
 *
 * This is the guard against those lists drifting. The marked lines are read out of index.html. Their lists are
 * compared with the app's own (THEME_UI, NIGHT_LOOKS, SKY_LOOKS), and the lines are run beside the actual themeId,
 * tintId and setKairoTheme, lifted from the source, over the same storage, system setting and page: the mark, the
 * tint, the colour scheme and its meta tag must come out the same for every look of the rooms under every look of the
 * sky, for kept values the app does not know, with nothing kept and with storage blocked. The lines never write to
 * storage, and neither does the app's start. The early copy in look-seal.js is held to the same lines, and the five
 * tints in corridor.css are measured: every written colour reads at 4.5 to 1 on every ground of a page. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, test } from 'vitest';
import { withSkyMark } from '../scripts/build-whole.mjs';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';

const BEGIN = '<!-- BEGIN look-before-first-paint -->';
const END = '<!-- END look-before-first-paint -->';
const index = readFileSync(new URL('index.html', CORRIDOR), 'utf8');
const count = (text, part) => text.split(part).length - 1;

/** the marked lines of the page, and the one script among them */
function headLines(html) {
  if (count(html, BEGIN) !== 1 || count(html, END) !== 1)
    throw new Error('index.html must carry the marked look-before-first-paint lines exactly once');
  const start = html.indexOf(BEGIN);
  const end = html.indexOf(END);
  const scripts = [...html.slice(start, end).matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gu)];
  if (start > end || scripts.length !== 1)
    throw new Error('the marked look-before-first-paint lines must hold exactly one script');
  return { start, end, attributes: scripts[0][1], code: scripts[0][2] };
}
/** a list as the head lines write it: var <name> = ['a', 'b']; */
function headList(code, name) {
  const found = new RegExp(`\\bvar ${name} = (\\[[^\\]]*\\]);`, 'u').exec(code);
  if (!found) throw new Error(`the look-before-first-paint lines name no list ${name}`);
  return JSON.parse(JSON.stringify(vm.runInNewContext(found[1])));
}

const lines = headLines(index);
const app = [
  corridorDeclarations('corridor.js', [
    'THEME_UI',
    'THEME_STORE',
    'SKY_LOOK_STORE',
    'NIGHT_LOOKS',
    'SKY_LOOKS',
    'keepLook',
    'setKairoTheme',
  ]),
  corridorDeclarations('modules/learner.mjs', ['carriesSky', 'skyLookKept', 'themeId', 'tintId']),
].join('\n');
const skyLooks = JSON.parse(JSON.stringify(vm.runInNewContext(`${app}\nSKY_LOOKS;`)));
const appLooks = JSON.parse(
  JSON.stringify(vm.runInNewContext(`${app}\nTHEME_UI.map((look) => look.id);`)),
);

/** A page as both readers meet it: one stored look (null = nothing stored), a light or a dark system, and storage that
 * answers, throws when it is read (blocked: 'read') or throws when it is touched at all (blocked: 'touch').
 * whole: the page carries the mark of the new sky, as the whole build writes it. */
function page({
  stored = null,
  sky = null,
  dark = false,
  blocked = '',
  matchMedia = true,
  whole = true,
}) {
  const writes = [];
  const meta = {
    content: 'light',
    setAttribute(name, value) {
      if (name === 'content') this.content = value;
    },
  };
  const root = {
    mark: null,
    tint: '',
    style: { colorScheme: '' },
    hasAttribute: (name) => name === 'data-new-sky' && whole,
    setAttribute(name, value) {
      if (name === 'data-theme') this.mark = value;
      if (name === 'data-tint') this.tint = value;
    },
    removeAttribute(name) {
      if (name === 'data-tint') this.tint = '';
    },
  };
  const storage = {
    getItem(key) {
      if (blocked) throw new Error('storage is blocked');
      return key === 'kairo-theme' ? stored : key === 'bunki-sky-look' ? sky : null;
    },
    setItem(key, value) {
      if (blocked) throw new Error('storage is blocked');
      writes.push([key, value]);
    },
  };
  const media = (query) => ({ matches: dark && query === '(prefers-color-scheme: dark)' });
  const globals = {
    window: matchMedia ? { matchMedia: media } : {},
    document: {
      documentElement: root,
      querySelector: (selector) => (selector === 'meta[name="color-scheme"]' ? meta : null),
    },
    // the rest of setKairoTheme (the paper, the old first screen, the phone's bar) is not what the head lines do
    applyPaper() {},
    syncDriftTheme() {},
    syncThemeColor() {},
  };
  if (matchMedia) globals.matchMedia = media;
  Object.defineProperty(globals, 'localStorage', {
    enumerable: true,
    get() {
      if (blocked === 'touch') throw new Error('storage is blocked');
      return storage;
    },
  });
  return {
    globals,
    result: () => ({
      mark: root.mark,
      tint: root.tint,
      colorScheme: root.style.colorScheme,
      meta: meta.content,
    }),
    writes,
  };
}
/** what the head lines leave on a page, and what they wrote to storage */
function byHeadLines(setting, code = lines.code) {
  const at = page(setting);
  vm.runInNewContext(code, at.globals);
  return { ...at.result(), writes: at.writes };
}
/** what the app's own setKairoTheme(themeId(), tintId()) leaves on the same page, and what it wrote to storage */
function byApp(setting) {
  const at = page(setting);
  vm.runInNewContext(`${app}\nsetKairoTheme(themeId(), tintId());`, at.globals);
  return { ...at.result(), writes: at.writes };
}
/** the early copy in look-seal.js: the lines between its two marks, run as the file runs them */
function bySeal(setting) {
  const file = readFileSync(new URL('look-seal.js', CORRIDOR), 'utf8');
  const from = file.indexOf('// as the head of index.html does it');
  const to = file.indexOf('window.__bunkiLookSeal.early = id;');
  if (from < 0 || to < from)
    throw new Error('look-seal.js no longer carries its early copy of the look');
  const at = page(setting);
  vm.runInNewContext(`var de = document.documentElement;\n${file.slice(from, to)}`, at.globals);
  return { ...at.result(), writes: at.writes };
}

const SYSTEMS = [
  ['a light system', false],
  ['a dark system', true],
];
const SKIES = [null, ...Object.keys(skyLooks), 'a-sky-the-app-does-not-know'];
const settings = [];
for (const [build, whole] of [
  ['with the new sky', true],
  ['without it', false],
]) {
  for (const sky of SKIES) {
    for (const stored of [...appLooks, null, '', 'a-look-the-app-does-not-know']) {
      for (const dark of stored && appLooks.includes(stored) ? [false] : [false, true]) {
        settings.push([
          `${build}: rooms ${JSON.stringify(stored)}, sky ${JSON.stringify(sky)}${dark ? ', a dark system' : ''}`,
          { stored, sky, dark, whole },
        ]);
      }
    }
  }
  for (const [system, dark] of SYSTEMS) {
    settings.push([`${build}: nothing kept, ${system}`, { dark, whole }]);
    settings.push([
      `${build}: storage that throws when read, ${system}`,
      { blocked: 'read', dark, whole },
    ]);
    settings.push([
      `${build}: storage that throws when touched, ${system}`,
      { blocked: 'touch', dark, whole },
    ]);
  }
  settings.push([
    `${build}: nothing kept, a browser without matchMedia`,
    { matchMedia: false, whole },
  ]);
}

describe('the look before the first paint (index.html) follows the app', () => {
  test('the marked lines stand once, in the head, above every stylesheet and below the colour-scheme meta they set', () => {
    expect(lines.attributes).toBe(''); // a plain script: one with src, defer, async or type="module" runs too late
    expect(lines.start).toBeGreaterThan(index.indexOf('<head>'));
    expect(lines.start).toBeGreaterThan(index.indexOf('<meta name="color-scheme"'));
    expect(index.indexOf('<meta name="color-scheme"')).toBeGreaterThan(-1);
    expect(lines.end).toBeLessThan(index.indexOf('<link rel="stylesheet"'));
    expect(lines.end).toBeLessThan(index.indexOf('</head>'));
  });

  test('its list of looks is the app’s list (THEME_UI)', () => {
    expect(headList(lines.code, 'ids').sort()).toEqual([...appLooks].sort());
  });

  test('its list of night looks is the looks the app’s setKairoTheme makes dark', () => {
    const appNight = appLooks.filter((stored) => byApp({ stored }).colorScheme === 'dark');
    expect(appNight.length).toBeGreaterThan(0);
    expect(headList(lines.code, 'night').sort()).toEqual(appNight.sort());
  });

  test('its looks of the sky, the rooms’ look under each and its tints are the app’s (SKY_LOOKS)', () => {
    const sky = headList(lines.code, 'sky');
    const under = headList(lines.code, 'under');
    expect([...sky].sort()).toEqual(Object.keys(skyLooks).sort());
    expect(sky.length).toBe(9);
    expect(Object.fromEntries(sky.map((id, at) => [id, under[at]]))).toEqual(
      Object.fromEntries(Object.entries(skyLooks).map(([id, look]) => [id, look.rooms])),
    );
    // every look under a sky is a night look of the rooms: a sky never puts the rooms on paper
    expect(under.every((id) => headList(lines.code, 'night').includes(id))).toBe(true);
    expect(headList(lines.code, 'tints').sort()).toEqual(
      Object.keys(skyLooks)
        .filter((id) => skyLooks[id].seal)
        .sort(),
    );
  });

  test('the whole build’s mark is the one the three readers ask for, and the page in the repository does not carry it', () => {
    const mark = /<html\b[^>]*\sdata-new-sky[\s>]/u;
    expect(count(index, '<html')).toBe(1);
    expect(mark.test(index)).toBe(false);
    expect(mark.test(withSkyMark(index))).toBe(true);
    // the rest of the page is left letter for letter
    expect(withSkyMark(index).replace('<html data-new-sky', '<html')).toBe(index);
    const asks = "hasAttribute('data-new-sky')";
    expect(count(lines.code, asks)).toBe(1);
    expect(count(readFileSync(new URL('look-seal.js', CORRIDOR), 'utf8'), asks)).toBe(1);
    expect(count(readFileSync(new URL('modules/learner.mjs', CORRIDOR), 'utf8'), asks)).toBe(1);
  });

  test('without the new sky nothing changed for somebody who chose no look: 藍, or 金 on a dark system; the sky’s kept look is not read', () => {
    for (const read of [byHeadLines, byApp, bySeal]) {
      expect(read({ whole: false })).toMatchObject({ mark: '', tint: '', colorScheme: 'light' });
      expect(read({ whole: false, dark: true })).toMatchObject({
        mark: 'yoru',
        tint: '',
        colorScheme: 'dark',
      });
      expect(read({ whole: false, sky: 'akane' })).toMatchObject({ mark: '', tint: '' });
      expect(read({ whole: false, sky: 'akane', stored: 'rokusho' })).toMatchObject({
        mark: 'rokusho',
        tint: '',
      });
      expect(read({ whole: false, stored: 'shu', dark: true })).toMatchObject({ mark: 'shu' });
    }
    // and putting a look on keeps it there, as it always did; under the sky only a choice is kept
    expect(byApp({ whole: false }).writes).toEqual([['kairo-theme', 'hokusai']]);
    expect(byApp({ whole: false, dark: true }).writes).toEqual([['kairo-theme', 'yoru']]);
    expect(byApp({ whole: false, stored: 'iwa' }).writes).toEqual([['kairo-theme', 'iwa']]);
    expect(byApp({ dark: true }).writes).toEqual([]);
    expect(byApp({ stored: 'iwa' }).writes).toEqual([]);
  });

  test('with the new sky and nothing kept the rooms are 金 on any system; under a kept sky they wear its look; a chosen look stays', () => {
    for (const dark of [false, true]) {
      expect(byHeadLines({ dark })).toMatchObject({ mark: 'yoru', tint: '', colorScheme: 'dark' });
    }
    expect(byHeadLines({ sky: 'nami' })).toMatchObject({ mark: 'nami', tint: '' });
    expect(byHeadLines({ sky: 'akane' })).toMatchObject({ mark: 'rokusho', tint: 'akane' });
    expect(byHeadLines({ sky: 'hisui' })).toMatchObject({ mark: 'nami', tint: 'hisui' });
    // a day look somebody chose in a room: paper under any sky, and no tint on paper
    expect(byHeadLines({ stored: 'sumi', sky: 'akane' })).toMatchObject({
      mark: 'sumi',
      tint: '',
      colorScheme: 'light',
    });
    expect(byHeadLines({ stored: 'hokusai', sky: 'kaku' })).toMatchObject({ mark: '', tint: '' });
    // a night look chosen in a room that is not the look under the sky: its own colours, no tint
    expect(byHeadLines({ stored: 'hakuu', sky: 'akane' })).toMatchObject({
      mark: 'hakuu',
      tint: '',
    });
  });

  test.each(settings)(
    'the lines and look-seal.js leave what setKairoTheme(themeId(), tintId()) leaves, and nothing is written: %s',
    (_name, setting) => {
      const { writes: headWrote, ...head } = byHeadLines(setting);
      const { writes: appWrote, ...appLeft } = byApp(setting);
      const { writes: sealWrote, ...seal } = bySeal(setting);
      expect(headWrote).toEqual([]);
      expect(sealWrote).toEqual([]);
      // under the sky putting the look on keeps nothing; without it the app keeps the look, as it always did
      expect(appWrote).toEqual(
        setting.whole || setting.blocked ? [] : [['kairo-theme', appLeft.mark || 'hokusai']],
      );
      expect(head).toEqual(appLeft);
      expect(seal).toEqual(appLeft);
    },
  );

  // The guard must fail on a fault. Each fault is planted in a copy of the lines, never in the page.
  test('a look missing from the lines, a night look missing from them, or a write to storage is caught', () => {
    const without = (code, name, look) => {
      const planted = code.replace(
        new RegExp(`(\\bvar ${name} = \\[[^\\]]*?)'${look}',? ?`, 'u'),
        '$1',
      );
      expect(planted).not.toBe(code);
      return planted;
    };
    const lostLook = without(lines.code, 'ids', 'shu');
    expect(headList(lostLook, 'ids')).not.toContain('shu');
    expect(byHeadLines({ stored: 'shu' }, lostLook).mark).not.toBe(byApp({ stored: 'shu' }).mark);
    const lostNight = without(lines.code, 'night', 'kaku');
    expect(headList(lostNight, 'night')).not.toContain('kaku');
    expect(byHeadLines({ stored: 'kaku' }, lostNight).colorScheme).not.toBe(
      byApp({ stored: 'kaku' }).colorScheme,
    );
    const writing = `${lines.code}\nlocalStorage.setItem('kairo-theme', 'shu');`;
    expect(byHeadLines({ stored: 'shu' }, writing).writes).toEqual([['kairo-theme', 'shu']]);
  });
});

/* The one choice (corridor.js, chooseLook): what each menu's press leaves on the page, in storage and on the sky. The
 * actual functions are lifted and run over a page, a storage and a sky that only record what they are told. */
const choice = [
  corridorDeclarations('corridor.js', [
    'THEME_UI',
    'THEME_STORE',
    'SKY_LOOK_STORE',
    'NIGHT_LOOKS',
    'SKY_LOOKS',
    'SKY_OF_ROOMS',
    'LOOK_LINKED_STORE',
    'lookKept',
    'keepLook',
    'setKairoTheme',
    'lookNow',
    'roomsOnPaper',
    'chooseLook',
    'roomsLook',
    'nightSkyStands',
  ]),
  corridorDeclarations('modules/learner.mjs', [
    'carriesSky',
    'skyLookKept',
    'themeId',
    'tintId',
    'themeIx',
  ]),
].join('\n');
/** a device: what is kept on it, whether the night sky stands, whether the page carries the mark of the new sky
 * (whole), and what the sky was asked to wear */
function device(kept = {}, { sky = true, whole = true } = {}) {
  const store = new Map(Object.entries(kept));
  const worn = [];
  const root = {
    mark: null,
    tint: '',
    whole,
    style: { colorScheme: '' },
    hasAttribute(name) {
      return name === 'data-new-sky' && this.whole;
    },
    setAttribute(name, value) {
      if (name === 'data-theme') this.mark = value;
      if (name === 'data-tint') this.tint = value;
      if (name === 'data-new-sky') this.whole = true;
    },
    removeAttribute(name) {
      if (name === 'data-tint') this.tint = '';
    },
  };
  const globals = {
    window: sky ? { __SKY__: { wearLook: (id) => worn.push(id) } } : {},
    document: { documentElement: root, querySelector: () => null },
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
    S: {},
    applyPaper() {},
    syncDriftTheme() {},
    syncThemeColor() {},
    applyWorldSwap() {},
    worldName: (look) => look.en || look.name,
  };
  vm.createContext(globals);
  vm.runInContext(choice, globals);
  const run = (code) => JSON.parse(JSON.stringify(vm.runInContext(code, globals) ?? null));
  return {
    run,
    worn,
    kept: () => Object.fromEntries(store),
    page: () => ({ mark: root.mark, tint: root.tint, colorScheme: root.style.colorScheme }),
  };
}

describe('one choice of colour for the sky and the rooms (chooseLook)', () => {
  test('a look chosen in the sky goes on the rooms: its twin, or the nearest night look under its own light', () => {
    // the sky keeps its own look before it tells the app
    const twin = device({ 'bunki-sky-look': 'nami' });
    expect(twin.run("chooseLook('nami', 'sky')")).toMatchObject({
      id: 'nami',
      seal: '浪',
      paper: false,
    });
    expect(twin.page()).toEqual({ mark: 'nami', tint: '', colorScheme: 'dark' });
    expect(twin.kept()).toMatchObject({ 'kairo-theme': 'nami' });
    const tinted = device({ 'bunki-sky-look': 'akane' });
    expect(tinted.run("chooseLook('akane', 'sky')")).toMatchObject({
      id: 'rokusho',
      seal: '茜',
      paper: false,
    });
    expect(tinted.page()).toEqual({ mark: 'rokusho', tint: 'akane', colorScheme: 'dark' });
    // the sky is never asked to wear what it has just chosen itself
    expect(twin.worn).toEqual([]);
    expect(tinted.worn).toEqual([]);
  });

  test('a night look chosen in a room goes on the sky as well; 雷, which has no sky, takes the lacquer sky', () => {
    const at = device({ 'bunki-sky-look': 'akane', 'kairo-theme': 'rokusho' });
    at.run("chooseLook('nami')");
    expect(at.worn).toEqual(['nami']);
    expect(at.page()).toEqual({ mark: 'nami', tint: '', colorScheme: 'dark' });
    expect(at.kept()['kairo-theme']).toBe('nami');
    at.run("chooseLook('hakuu')");
    expect(at.worn).toEqual(['nami', 'rokusho']);
    expect(at.page()).toMatchObject({ mark: 'hakuu', tint: '' });
  });

  test('a day look chosen in a room is paper for the rooms alone, and stays until its owner says otherwise', () => {
    const at = device({ 'bunki-sky-look': 'kaku' });
    expect(at.run("chooseLook('hokusai')")).toMatchObject({
      id: 'hokusai',
      seal: '藍',
      paper: true,
    });
    expect(at.worn).toEqual([]); // the sky stays night
    expect(at.page()).toEqual({ mark: '', tint: '', colorScheme: 'light' });
    expect(at.kept()).toMatchObject({ 'kairo-theme': 'hokusai', 'bunki-sky-look': 'kaku' });
    // another look is chosen in the sky: the rooms keep their paper, and the sky's menu is told so
    at.run("localStorage.setItem('bunki-sky-look', 'hisui')");
    expect(at.run("chooseLook('hisui', 'sky')")).toMatchObject({ id: 'hokusai', paper: true });
    expect(at.page()).toMatchObject({ mark: '', colorScheme: 'light' });
    // the press under the stones: the rooms come back under the sky
    expect(at.run("chooseLook('hisui', 'sky', { rooms: true })")).toMatchObject({
      id: 'nami',
      seal: '翡',
      paper: false,
    });
    expect(at.page()).toEqual({ mark: 'nami', tint: 'hisui', colorScheme: 'dark' });
  });

  test('where the sky does not stand yet, a night look chosen in a room is kept for the sky’s next start', () => {
    const chosen = { 'bunki-look-linked': '1' }; // a choice in a room leaves the mark that it was one
    const at = device({ 'bunki-sky-wash': 'a b c' }, { sky: false });
    at.run("chooseLook('kaku')");
    expect(at.kept()).toEqual({ 'kairo-theme': 'kaku', 'bunki-sky-look': 'kaku', ...chosen });
    at.run("chooseLook('yoru')"); // the sky's plain look is kept as nothing at all, as the sky keeps it
    expect(at.kept()).toEqual({ 'kairo-theme': 'yoru', ...chosen });
    at.run("chooseLook('shu')"); // a day look leaves the sky's kept look alone
    at.run("localStorage.setItem('bunki-sky-look', 'yuki')");
    at.run("chooseLook('iwa')");
    expect(at.kept()).toEqual({ 'kairo-theme': 'iwa', 'bunki-sky-look': 'yuki', ...chosen });
  });

  test('a build without the new sky keeps a chosen look as before and writes nothing for a sky it does not have', () => {
    const at = device({}, { sky: false, whole: false });
    expect(at.run("chooseLook('nami')")).toMatchObject({ id: 'nami', seal: '浪', paper: false });
    expect(at.page()).toEqual({ mark: 'nami', tint: '', colorScheme: 'dark' });
    expect(at.kept()).toEqual({ 'kairo-theme': 'nami', 'bunki-look-linked': '1' });
    at.run("chooseLook('hokusai')");
    expect(at.page()).toEqual({ mark: '', tint: '', colorScheme: 'light' });
    expect(at.kept()).toEqual({ 'kairo-theme': 'hokusai', 'bunki-look-linked': '1' });
  });

  test('a look nobody knows changes nothing', () => {
    const at = device({ 'kairo-theme': 'shu' });
    at.run(
      "chooseLook('no-such-look'); chooseLook('no-such-sky', 'sky'); chooseLook('constructor', 'sky')",
    );
    expect(at.kept()).toEqual({ 'kairo-theme': 'shu' });
    expect(at.page()).toEqual({ mark: null, tint: '', colorScheme: '' });
  });

  test('the first time the night sky stands, a kept 藍 from before is let go once; a 藍 chosen later stays', () => {
    const old = device({ 'kairo-theme': 'hokusai', 'bunki-sky-look': 'akebono' });
    old.run('nightSkyStands()');
    expect(old.kept()).toEqual({ 'bunki-sky-look': 'akebono', 'bunki-look-linked': '1' });
    expect(old.page()).toEqual({ mark: 'yoru', tint: 'akebono', colorScheme: 'dark' });
    old.run("chooseLook('hokusai'); nightSkyStands()");
    expect(old.kept()['kairo-theme']).toBe('hokusai');
    // any other kept look was chosen: it stays
    for (const chosen of ['sumi', 'keyblock', 'yoru', 'hakuu']) {
      const at = device({ 'kairo-theme': chosen });
      at.run('nightSkyStands()');
      expect(at.kept()).toEqual({ 'kairo-theme': chosen, 'bunki-look-linked': '1' });
    }
  });

  test('藍 chosen in a room in the seconds before the night sky first stands is a choice: it stays', () => {
    const at = device({}, { sky: false });
    at.run("chooseLook('hokusai')");
    at.run('nightSkyStands()');
    expect(at.kept()).toEqual({ 'kairo-theme': 'hokusai', 'bunki-look-linked': '1' });
    expect(at.page()).toEqual({ mark: '', tint: '', colorScheme: 'light' });
    expect(at.run('roomsLook()')).toMatchObject({ id: 'hokusai', paper: true });
  });

  test('the night sky let in where the page does not say so: the mark is set then, and the rooms follow from that moment', () => {
    // a start without the mark: 藍 on a light system, kept as a start without the sky keeps it
    const at = device({ 'bunki-sky-look': 'hisui' }, { whole: false });
    at.run('setKairoTheme(themeId(), tintId());');
    expect(at.page()).toEqual({ mark: '', tint: '', colorScheme: 'light' });
    expect(at.kept()['kairo-theme']).toBe('hokusai');
    at.run('nightSkyStands()');
    expect(at.run('carriesSky()')).toBe(true);
    expect(at.page()).toEqual({ mark: 'nami', tint: 'hisui', colorScheme: 'dark' });
    expect(at.kept()).toEqual({ 'bunki-sky-look': 'hisui', 'bunki-look-linked': '1' });
    // where the page carries the mark and nothing is to be let go, the sky standing changes nothing
    const whole = device({ 'bunki-sky-look': 'hisui' });
    whole.run('setKairoTheme(themeId(), tintId());');
    const before = whole.page();
    whole.run("document.documentElement.mark = 'untouched'; nightSkyStands()");
    expect(whole.page()).toEqual({ ...before, mark: 'untouched' });
  });
});

/* The five tints (corridor.css, between the two "sky tints" marks): the rooms under a sky that has no twin among the
 * rooms' night looks. Each must name the same variables as a night look, and everything written must read. */
const css = readFileSync(new URL('corridor.css', CORRIDOR), 'utf8');
const block = (text, selector) => {
  const at = text.indexOf(`${selector} {`);
  if (at < 0) return null;
  const body = text.slice(text.indexOf('{', at) + 1, text.indexOf('}', at));
  return Object.fromEntries(
    [...body.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/gu)].map((row) => [row[1], row[2].trim()]),
  );
};
const channels = (colour) => {
  if (colour.startsWith('#'))
    return [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)).concat(1);
  const n = colour.match(/[\d.]+/gu).map(Number);
  return [n[0], n[1], n[2], n[3] ?? 1];
};
const light = (rgb) =>
  rgb
    .slice(0, 3)
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, at) => sum + v * [0.2126, 0.7152, 0.0722][at], 0);
/** contrast of a written colour (it may let its ground through) on a ground */
const reads = (written, ground) => {
  const back = channels(ground);
  const fore = channels(written);
  const seen = [0, 1, 2].map((at) => fore[at] * fore[3] + back[at] * (1 - fore[3]));
  const [hi, lo] = [light(seen), light(back)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
};

describe('the rooms under a sky without a twin (corridor.css, sky tints)', () => {
  const tinted = Object.keys(skyLooks).filter((id) => skyLooks[id].seal);
  const night = block(css, ":root[data-theme='yoru']");

  test('every such sky has its rules, with the variables of a night look and no other', () => {
    expect(tinted.length).toBe(5);
    expect(count(css, '/* BEGIN sky tints')).toBe(1);
    expect(count(css, '/* END sky tints */')).toBe(1);
    for (const id of tinted) {
      const rules = block(css, `html[data-tint='${id}']:not(#\\#)`);
      expect(rules, id).not.toBeNull();
      expect(Object.keys(rules).sort(), id).toEqual(Object.keys(night).sort());
      // the colours the stones and seals show for it are the ones the page wears
      expect(skyLooks[id].ink, id).toBe(rules['--ink']);
      expect(skyLooks[id].red, id).toBe(rules['--red']);
      expect(skyLooks[id].g, id).toBe(rules['--ground']);
    }
  });

  test.each(tinted)(
    '%s: ink, second ink, red, blue and both quiet inks read at 4.5 to 1 on all three grounds',
    (id) => {
      const rules = block(css, `html[data-tint='${id}']:not(#\\#)`);
      for (const written of ['--ink', '--ink-2', '--red', '--ai', '--faint', '--faint-2']) {
        for (const ground of ['--ground', '--ground-2', '--ground-0']) {
          expect(
            reads(rules[written], rules[ground]),
            `${written} on ${ground}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
      for (const written of ['--zen-text', '--zen-accent', '--zen-red']) {
        expect(reads(rules[written], rules['--zen-stage-crown']), written).toBeGreaterThanOrEqual(
          4.5,
        );
      }
      // a page is made of three grounds, each lighter than the one beneath
      expect(light(channels(rules['--ground-2']))).toBeGreaterThan(
        light(channels(rules['--ground'])),
      );
      expect(light(channels(rules['--ground-0']))).toBeGreaterThanOrEqual(
        light(channels(rules['--ground-2'])),
      );
    },
  );
});
