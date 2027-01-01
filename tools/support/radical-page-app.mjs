/* global URL, queueMicrotask, setTimeout */
// The radical page as the app builds it, without a browser. Every function of the page is the real one, read from the
// source with the app's real data; only the shell around it is a small copy of corridor.js:
// renderSheet (42850: built loose, then hung into the document), enterWord (43256: the covered page is kept with its
// epoch), recede (43321: kept page if nothing changed since, else built anew), mountPageEffects (scroll and focus).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { makeDocument, MutationObserverStub } from './radical-page-dom.mjs';

export const CORRIDOR = fileURLToPath(new URL('../../prototypes/corridor', import.meta.url));
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const share = (f) => json(join(CORRIDOR, 'data/share_alike', f));

const modules = join(CORRIDOR, 'modules');
const files = {
  strokes: join(CORRIDOR, 'data/share_alike/radical-strokes.json'),
  alikes: join(CORRIDOR, 'data/original/radical-alikes.json'),
};

const kanjiDoc = share('kanji.json'),
  strokesDoc = share('strokes.json');
const BASE = {
  kanji: kanjiDoc.kanji,
  radicals: kanjiDoc.radicals,
  strokes: strokesDoc.strokes,
  kmeta: strokesDoc.meta,
  radInfo: share('radicals214.json'),
  referenceExtra: share('reference-extra.json'),
  kanjiIndexes: share('kanji-indexes.json'),
};
BASE.radByGlyph = {};
for (const r of Object.values(BASE.radInfo)) {
  BASE.radByGlyph[r.c] = r;
  if (r.var) BASE.radByGlyph[r.var] = r;
}
export const DATA = BASE;

const corridorText = readFileSync(join(CORRIDOR, 'corridor.js'), 'utf8');
const corridorAst = ts.createSourceFile(
  'corridor.js',
  corridorText,
  ts.ScriptTarget.Latest,
  false,
  ts.ScriptKind.JS,
);
function lift(names) {
  return names
    .map((name) => {
      const s = corridorAst.statements.find(
        (n) =>
          (ts.isFunctionDeclaration(n) && n.name?.text === name) ||
          (ts.isVariableStatement(n) &&
            n.declarationList.declarations.some((d) => d.name.text === name)),
      );
      if (!s) throw new Error('corridor.js has no ' + name);
      return corridorText.slice(s.getStart(corridorAst), s.end).replace(/^export\s+/u, '');
    })
    .join('\n');
}
const plain = (file) =>
  readFileSync(file, 'utf8')
    .replace(/^import[\s\S]*?from\s*'[^']*';\s*$/gmu, '')
    .replace(/^export\s*\{[\s\S]*?\};?\s*$/gmu, '')
    .replace(/^export\s+(?=(async\s+)?(function|const|let|class))/gmu, '');

/** run a module's text inside the app's names; what it does not find is noted, and throws once the page is running */
function evaluate(text, env, give) {
  let running = false;
  const blank = () =>
    new Proxy(function () {}, {
      get: (_, k) =>
        k === Symbol.toPrimitive
          ? () => ''
          : k === Symbol.iterator
            ? [][Symbol.iterator].bind([])
            : blank(),
      apply: () => blank(),
      construct: () => ({}),
    });
  const scope = new Proxy(env, {
    has: (t, k) => typeof k === 'string' && k !== 'undefined' && (k in t || !(k in globalThis)),
    get: (t, k) => {
      if (k === Symbol.unscopables) return undefined;
      if (k in t) return t[k];
      if (!running) return blank();
      throw new Error('the page asks for ' + String(k) + ', which this check does not have');
    },
  });
  const fn = new Function(
    'scope',
    `with (scope) { ${text}\n return { ${give.map((n) => `${n}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(', ')} }; }`,
  );
  const out = fn(scope);
  running = true;
  return out;
}

const referenceCore = (await import(pathToFileURL(join(CORRIDOR, 'reference-core.js')))).default;

export const settle = async (n = 6) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};

let copy = 0;
export async function makeApp({
  level = null,
  lang = 'bi',
  reduced = false,
  fetchDelay = 0,
  offline = false,
} = {}) {
  const document = makeDocument();
  const frames = new Map();
  let frameId = 0,
    now = 0;
  const win = {
    matchMedia: () => ({ matches: reduced, addEventListener() {}, removeEventListener() {} }),
    BunkiReferenceCore: referenceCore,
    document,
  };
  const fetched = [];
  Object.assign(globalThis, {
    document,
    window: win,
    MutationObserver: MutationObserverStub,
    requestAnimationFrame: (fn) => {
      frames.set(++frameId, fn);
      return frameId;
    },
    cancelAnimationFrame: (id) => frames.delete(id),
    fetch: async (url) => {
      fetched.push(String(url));
      if (fetchDelay) await new Promise((r) => setTimeout(r, fetchDelay));
      if (offline) throw new TypeError('offline');
      const file = String(url).includes('radical-strokes')
        ? files.strokes
        : String(url).includes('radical-alikes')
          ? files.alikes
          : null;
      return file
        ? { ok: true, json: async () => json(file) }
        : { ok: false, status: 404, json: async () => null };
    },
  });
  Object.defineProperty(globalThis, 'performance', {
    value: { now: () => now },
    configurable: true,
  });
  /** let the drawing run on by so many milliseconds of its own clock */
  const play = (ms) => {
    for (const end = now + ms; now < end;) {
      now += 16;
      const due = [...frames.values()];
      frames.clear();
      for (const fn of due) fn(now);
    }
  };

  // a fresh copy of the modules for each app, as after a reload
  const tag = '?app=' + ++copy;
  const room = await import(pathToFileURL(join(modules, 'radical-room.mjs')) + tag);
  const parts = await import(pathToFileURL(join(modules, 'kanji-parts.mjs')));
  const state = { level, lang, stack: [], epoch: 0, owner: 0 };
  const visits = room.createRadicalVisits({});
  const S = {
    get stack() {
      return state.stack;
    },
    set stack(v) {
      state.stack = v;
    },
    get lang() {
      return state.lang;
    },
    teacherContexts: { entries: [] },
    readDone: {},
  };
  const D = { ...BASE };
  const env = {
    S,
    D,
    ...room,
    ...parts,
    window: win,
    document,
    learnerLevel: () => state.level,
    render: () => api.renderAll(),
    loadReferenceExtra: async () => {},
    kanjiReadingsState: () => 'pending',
    go: (node, options) => api.go(node, options),
    // joining Japanese words across a line: type only, nothing of the page hangs on it
    jaFlow: () => false,
  };
  Object.defineProperty(env, 'recordEpoch', { get: () => state.owner, enumerable: true });
  Object.assign(
    env,
    evaluate(
      'let kanjiReferenceIndexFor = null, kanjiReferenceIndex = null, _compsCache = new Map();\n' +
        lift([
          'el',
          'bi',
          'tx',
          'withEn',
          'biLabel',
          'kanjiReferenceRows',
          'PART_WRITTEN',
          'PART_STROKES',
          'GLUE_STROKE',
        ]),
      env,
      [
        'el',
        'bi',
        'tx',
        'withEn',
        'biLabel',
        'kanjiReferenceRows',
        'PART_WRITTEN',
        'PART_STROKES',
        'GLUE_STROKE',
        '_compsCache',
      ],
    ),
  );
  Object.assign(
    env,
    evaluate(plain(join(modules, 'learner.mjs')), env, [
      'kanjiLevelNumber',
      'levelDistance',
      'kankenLevelNumber',
      'nearLevelFirst',
    ]),
  );
  Object.assign(
    env,
    evaluate(plain(join(CORRIDOR, 'modules/shape-labels.mjs')), env, [
      'shapeLabelsFor',
      'shapeHeading',
    ]),
  );
  Object.assign(
    env,
    evaluate(plain(join(modules, 'worlds.mjs')), env, [
      'kanjiFactsState',
      'kanjiFacts',
      'kanjiFactsStatus',
      'kanjiReferenceView',
      'kanjiReference',
      'classicalRadicalHits',
      'mainParts',
      'renderRadicalNode',
      'kanjiFinderUniverse',
    ]),
  );
  Object.assign(
    env,
    evaluate(plain(join(modules, 'library.mjs')), env, [
      'renderRadicalPage',
      'renderCatalogNode',
      'radicalInKanji',
      'radicalDictionaryEntries',
      'radicalPageCard',
      'kanjiTile',
    ]),
  );

  const app = document.createElement('div');
  app.id = 'app';
  document.body.append(app);
  const kept = new WeakMap();
  let returnFocus = null;
  const sheetNow = () => document.getElementById('sheet');
  function build(node) {
    const sheet = env.el('div', 'sheet');
    sheet.id = 'sheet';
    sheet.dataset.node = `${node.t}:${node.id}`;
    const bar = env.el('button', 'sheet-back');
    bar.id = 'sheet-back';
    sheet.append(bar);
    if (node.t === 'catalog') env.renderCatalogNode(sheet, node);
    else if (node.t === 'radical') env.renderRadicalNode(sheet, node);
    else sheet.append(env.el('h1', 'headword', String(node.id)));
    const sources = sheet.querySelector(':scope > .entry-sources');
    if (sources) sheet.append(sources);
    return sheet;
  }
  function show(prebuilt) {
    for (const old of [sheetNow()].filter(Boolean)) old.remove();
    const node = state.stack.at(-1);
    if (!node) return;
    const sheet = prebuilt || build(node);
    app.append(sheet); // 42850: only now does the page stand in the document
    sheet.scrollTop = node.sheetScroll || 0;
    const wanted = returnFocus;
    returnFocus = null;
    queueMicrotask(() => {
      const found =
        wanted && sheet.querySelectorAll('button').find((b) => b.dataset.kanji === wanted);
      document.activeElement = found || bar(sheet);
    });
  }
  const bar = (sheet) => sheet.querySelector('#sheet-back');
  const api = {
    env,
    state,
    document,
    play,
    room,
    fetched,
    frames,
    build,
    sheet: sheetNow,
    renderAll() {
      state.epoch++;
      show(null);
    },
    /** the record is given to somebody else while the page stands: as corridor.js does it (3227, 20005, 37085), the epoch
     * rises, the visits of radicals are discarded, and the app draws everything anew */
    switchLearner({ level = state.level, closes = false } = {}) {
      state.owner++;
      visits.discard();
      state.level = level;
      if (closes) state.stack = [];
      api.renderAll();
    },
    go(node, { invoker = null } = {}) {
      const top = state.stack.at(-1),
        below = sheetNow();
      if (top && below) {
        top.sheetScroll = below.scrollTop;
        top.returnFocus = invoker?.dataset?.kanji || null;
        kept.set(top, { page: below, epoch: state.epoch });
      }
      state.stack.push(node);
      show(null);
    },
    back({ changed = false } = {}) {
      if (changed) state.epoch++;
      state.stack.pop();
      const top = state.stack.at(-1);
      const was = top && kept.get(top);
      if (top) kept.delete(top);
      returnFocus = top?.returnFocus || null;
      show(was && was.epoch === state.epoch ? was.page : null);
    },
    closeAll() {
      state.stack = [];
      show(null);
    },
    radical: (n, form) =>
      api.go({ ...room.radicalDestination(n, null), ...(form ? { form } : {}) }),
    bySign: (id) => api.go({ t: 'radical', id }),
    settle: () => settle(),
  };
  return api;
}

/** what the learner sees on the page that stands */
export function look(app) {
  const sheet = app.sheet();
  const glyph = sheet.querySelector('.radical-glyph');
  const inks = glyph.querySelectorAll('.kp-stroke-inks path');
  const written = () =>
    inks.length
      ? glyph
          .querySelectorAll('.kp-stroke-inks path')
          .filter((p) => p.style.strokeDashoffset === '0').length
      : 0;
  const sections = sheet.querySelectorAll('[data-sec]').map((head) => {
    const at = sheet.children.indexOf(head),
      grid = sheet.children[at + 1];
    const fold = grid?.querySelector('details');
    const tiles = (grid?.querySelectorAll('[data-kanji]') || []).map((b) => ({
      c: b.dataset.kanji,
      folded: !!fold && fold.contains(b),
      lit: b
        .querySelectorAll('path')
        .filter((p) => p.classList.contains('is-radical'))
        .map((p) => Number(p.dataset.strokeIndex)),
      drawn: b.querySelectorAll('path').length,
      text: b.textContent,
      button: b,
    }));
    return {
      id: head.dataset.sec,
      title: head.textContent,
      tiles,
      fold: fold && { el: fold, open: fold.open, text: fold.querySelector('summary').textContent },
    };
  });
  return {
    sheet,
    glyph,
    strokes: inks.length,
    written,
    sections,
    tiles: sections.flatMap((s) => s.tiles),
    alikes: sheet.querySelectorAll('.radical-alike'),
    folds: sections.map((s) => s.fold).filter(Boolean),
  };
}
