/* global AbortController, URL, URLSearchParams, setImmediate */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { is } from 'css-select';
import { Element } from 'domhandler';
import postcss from 'postcss';
import { expect, it } from 'vitest';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';

const read = (file) => readFileSync(new URL(file, CORRIDOR), 'utf8');
const app = read('corridor.js');
const paper = postcss.parse(read('corridor.css'));
const reader = postcss.parse(read('rooms/read.css'));
const depth = postcss.parse(read('depth.css'));
const editorial = postcss.parse(read('editorial.css'));
const child = (parent, tag, cls, attrs = {}) => {
  const node = new Element(tag, { class: cls, ...attrs });
  node.parent = parent;
  parent?.children.push(node);
  return node;
};
const html = child(null, 'html', '', { 'data-room': 'reader', 'data-live-depth': '1' });
const body = child(html, 'body', '', { 'data-view': 'reader' });
const root = child(body, 'div', '', { id: 'app' });
const about = child(
  child(child(root, 'main'), 'footer', 'article-footer'),
  'details',
  'article-sources',
);
const facts = child(child(about, 'section', 'article-about'), 'dl', 'article-facts');
const dd = child(facts, 'dd');
const chip = child(dd, 'span', 'level-chip');

// Only the reader rules for these controls, in sheet order. The night override follows the day rule.
function style(node, part) {
  const values = {};
  for (const sheet of [editorial, reader]) {
    sheet.walkRules((rule) => {
      if (!rule.selector.includes(part) || rule.selector.includes('::') || !is(node, rule.selector))
        return;
      rule.walkDecls((d) => (values[d.prop] = d.value));
    });
  }
  return values;
}

function luminance(rgb) {
  const [r, g, b] = rgb.map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

it('article facts use the readable level seal in every look', () => {
  const [themes, skies] = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['THEME_UI', 'SKY_LOOKS']) + '\n[THEME_UI, SKY_LOOKS]',
  );
  const looks = themes.map(({ id }) => [id]);
  for (const [tint, sky] of Object.entries(skies)) if (sky.seal) looks.push([sky.rooms, tint]);
  expect(looks.length).toBeGreaterThanOrEqual(16);
  for (const [theme, tint] of looks) {
    html.attribs['data-theme'] = theme;
    html.attribs['data-tint'] = tint || '';
    const palette = {};
    // The two print corrections to red apply to room themes. Sky tints outrank them.
    for (const sheet of tint ? [paper] : [paper, depth])
      sheet.walkRules((rule) => {
        if (
          rule.selector === ':root' ||
          (/^:root\[data-theme='\w+'\]$|^html\[data-tint=|^html\[data-live-depth='1'\]\[data-theme='\w+'\]$/u.test(
            rule.selector,
          ) &&
            is(html, rule.selector))
        ) {
          rule.walkDecls(/^--(red|ink|ground|ground-0)$/u, (d) => {
            if (!/^#[a-f0-9]{6}$/iu.test(d.value)) return;
            palette[d.prop] = d.value.match(/[\da-f]{2}/giu).map((n) => parseInt(n, 16) / 255);
          });
        }
      });
    const seal = style(chip, '.level-chip');
    expect(seal.background, theme).toBe('transparent');
    expect(seal.border).toBe('1px solid currentColor');
    const mix = /^color-mix\(in srgb, var\(--color-signal\) (\d+)%, var\(--color-ink\)\)$/u.exec(
      seal.color,
    );
    if (!mix) expect(seal.color).toBe('var(--color-signal)');
    const fraction = mix ? Number(mix[1]) / 100 : 1;
    const ink = luminance(
      palette['--red'].map((v, i) => v * fraction + palette['--ink'][i] * (1 - fraction)),
    );
    for (const ground of ['--ground', '--ground-0']) {
      const bg = luminance(palette[ground]);
      const ratio = (Math.max(bg, ink) + 0.05) / (Math.min(bg, ink) + 0.05);
      expect(ratio, [theme, tint, ground].join(' ')).toBeGreaterThanOrEqual(4.5);
    }
  }
});

it('licence and source each reserve a finger width and height without stretching wrapped lines', () => {
  for (const parent of [dd, child(facts.parent, 'div', 'note')]) {
    const link = style(child(parent, 'a', 'inline-link'), '.inline-link');
    expect(link.display).toBe('inline-block');
    expect(link['min-width']).toBe('44px');
    expect(link['min-height']).toBe('44px');
    expect(link['max-width']).toBe('100%');
    expect(link['line-height']).toBe('inherit');
    // Two adjacent credits may share the 8px gap, never each other's target.
    const margin = /^(-?\d+)px$/u.exec(link['margin-block']);
    expect(Number(margin?.[1])).toBeGreaterThanOrEqual(-4);
  }
});

it('the phone trail lays out the article title within one line, including unbroken names', () => {
  const nav = child(root, 'nav', 'scale-thread', { 'data-scale': 'article' });
  const current = child(nav, 'span', 'scale-current', { 'data-scale-bead': 'article' });
  const rule = style(current, '.scale-current');
  expect(rule['white-space']).toBe('normal');
  expect(rule['overflow-wrap']).toBe('anywhere');
  expect(rule.overflow).toBe('hidden');
  expect(rule['-webkit-line-clamp']).toBe('1');
  expect(rule['-webkit-box-orient']).toBe('vertical');
  expect(rule.display).toBe('-webkit-box');
  expect(rule['max-width']).toBeTruthy();
  const rail = read('modules/return.mjs');
  expect(rail).toContain('button.textContent = bead.label');
  expect(rail).toContain('Current · ${label}');
});

it('the reader breadcrumb identifies the current page and names the whole path', () => {
  const el = (tag, cls, text) => ({
    tag,
    cls,
    text,
    dataset: {},
    setAttribute(k, v) {
      this[k] = v;
    },
    replaceChildren(last) {
      this.last = last;
    },
  });
  const draw = (view) =>
    vm.runInNewContext(
      corridorDeclarations('corridor.js', ['paintCrumb']) +
        '\n' +
        app.slice(
          app.indexOf('const crumb = el('),
          app.indexOf('paintCrumb(crumb);', app.indexOf('const crumb = el(')),
        ) +
        'paintCrumb(crumb); crumb',
      {
        el,
        S: { view, stack: [] },
        placesLayout: () => true,
        crumbPlaces: (parts) => parts.push('Read', '静かな朝'),
      },
    );
  const crumb = draw('reader');
  expect(draw('shelf').last['aria-current']).toBeUndefined();
  expect(crumb['aria-label']).toBe('Read › 静かな朝');
  expect(crumb.tag).toBe('nav');
  expect(crumb.last.text).toBe('静かな朝');
  expect(crumb.last['aria-current']).toBe('page');
});

const articleId = 'wikinews:43815';
const index = JSON.parse(read('data/articles/archive-index.json'));
const shelf = JSON.parse(read('data/articles/index.json')).articles;
const turn = () => new Promise((done) => setImmediate(done));
const addressCode = corridorDeclarations(
  'corridor.js',
  ['ensureArchiveIndex', 'openPassage', 'passage', 'renderReader', 'readerWait'],
  ['readerWait'],
);
const route = app.slice(
  app.indexOf('await preparePendingReviewOnBoot();'),
  app.indexOf("document.body.dataset.ready = '1';", app.indexOf('// with &word=')),
);
function visit(fetch, id = articleId, standalone = false, retry = false) {
  const S = { view: 'drift', stack: [], readerPos: {} };
  const D = { passages: shelf.map((row) => ({ ...row })) };
  const requests = [],
    bodies = [],
    timers = new Map();
  const main = {
    children: [],
    append(...items) {
      this.children.push(...items);
    },
  };
  const context = {
    params: new URLSearchParams({ read: id }),
    S,
    D,
    window: { __CORRIDOR_STANDALONE__: standalone, scrollTo() {} },
    AbortController,
    back() {
      S.view = 'shelf';
    },
    recordEpoch: 1,
    readingVisits: 0,
    roomTransitionUpdating: true,
    pageEpoch: 0,
    quietWordMarksEpoch: 0,
    readerTokenPainters: new Set(),
    readerPicture() {},
    keepScroll() {},
    stopReadAloud() {},
    preparePendingReviewOnBoot() {},
    restoreRetryRoute: () => retry,
    registerFurtherEditions() {},
    settleShownFrontVoice() {},
    setTimeout(fn, ms) {
      timers.set(fn, ms);
      return fn;
    },
    clearTimeout(fn) {
      timers.delete(fn);
    },
    fetch(path) {
      requests.push(path);
      return fetch();
    },
    async ensureArticle(p) {
      bodies.push(p.id);
      p.tokens = [];
      return p;
    },
    withoutRoomTransition: (fn) => fn(),
    tx: (_, en) => en,
    el(tag, cls, textContent) {
      return {
        tag,
        isConnected: true,
        cls,
        textContent,
        addEventListener(name, fn) {
          this[name] = fn;
        },
      };
    },
    renderShelf() {},
    render() {
      main.children = [];
      if (S.view === 'reader' && !context.passage())
        context.renderReader({ ...main, toggleAttribute() {} });
    },
  };
  const boot = vm.runInNewContext(
    addressCode + '\nthis.passage = passage; (async()=>{' + route + '})()',
    context,
  );
  return { S, D, requests, bodies, timers, main, boot, context };
}
const goodIndex = async () => ({
  ok: true,
  json: () => ({ articles: index.articles.map((row) => ({ ...row })) }),
});
it('starts immediately, shows the reader and fills the same visit when the list arrives', async () => {
  let release;
  const v = visit(
    () =>
      new Promise((done) => {
        release = done;
      }),
  );
  expect(await Promise.race([v.boot.then(() => true), turn().then(() => false)])).toBe(true);
  expect(v.S.view).toBe('reader');
  expect(v.main.children.map((n) => n.textContent)).toContain('Fetching the text…');
  release(await goodIndex());
  await turn();
  expect(v.S.passageId).toBe(articleId);
  expect(v.context.readingVisits).toBe(1);
  expect(v.S.stack).toEqual([]);
  expect(v.bodies).toEqual([articleId]);
  expect(v.timers.size).toBe(0);
});
it('a late list cannot reopen a reader the learner left', async () => {
  let release;
  const v = visit(
    () =>
      new Promise((done) => {
        release = done;
      }),
  );
  await turn();
  v.S.view = 'shelf';
  release(await goodIndex());
  await v.boot;
  await turn();
  expect(v.S.view).toBe('shelf');
  expect(v.bodies).toEqual([]);
});
it('does not repaint over a different room when the article body arrives late', async () => {
  const v = visit(goodIndex);
  let release;
  v.context.ensureArticle = () =>
    new Promise((done) => {
      release = done;
    });
  await turn();
  expect(v.S.passageId).toBe(articleId);
  v.S.view = 'shelf';
  let paints = 0;
  v.context.render = () => {
    paints += 1;
  };
  release();
  await turn();
  expect(paints).toBe(0);
  expect(v.S.view).toBe('shelf');
});
for (const fault of ['503', 'timeout'])
  it('offers a fresh request after ' + fault, async () => {
    let release;
    const v = visit(() =>
      v.requests.length > 1
        ? goodIndex()
        : fault === '503'
          ? Promise.resolve({ ok: false, status: 503 })
          : new Promise((done) => {
              release = done;
            }),
    );
    await turn();
    if (fault === 'timeout') {
      const [timer, ms] = [...v.timers][0] || [];
      expect(ms).toBe(8000);
      timer();
      await turn();
    }
    expect(v.S.view).toBe('reader');
    expect(v.main.children.map((n) => n.textContent)).toContain(
      'The text failed to load — please open it again.',
    );
    expect(v.D.archiveLoading).toBeUndefined();
    v.main.children.find((n) => n.textContent === 'Try again').click();
    await turn();
    expect(v.requests).toEqual(Array(2).fill('data/articles/archive-index.json'));
    expect(v.bodies).toEqual([articleId]);
    release?.({ ok: true, json: () => ({ articles: [] }) });
    await turn();
    expect(v.D.archive.some((row) => row.id === articleId)).toBe(true);
  });
it('explains missing articles, including a hyphenated id, with a direct way to the shelf', async () => {
  for (const id of ['wikinews-43815', 'wikinews:unknown', 'unknown']) {
    const v = visit(goodIndex, id);
    await v.boot;
    await turn();
    expect(v.requests.length).toBe(id.includes(':') ? 1 : 0);
    expect(v.main.children.map((n) => n.textContent)).toContain('This article isn’t here.');
    v.main.children.find((n) => n.textContent === 'Bookshelf').click();
    expect(v.S.view).toBe('shelf');
  }
});
it('keeps the retry route, standalone and ordinary shelf reads off the archive network', async () => {
  const standalone = visit(goodIndex, articleId, true);
  const retry = visit(goodIndex, articleId, false, true);
  const known = visit(goodIndex, 'bunki-graded-n5-morning');
  for (const v of [standalone, retry, known]) {
    await v.boot;
    expect(v.requests).toEqual([]);
  }
  expect(standalone.bodies).toEqual([]);
  expect(retry.S.view).toBe('drift');
  expect(known.S.passageId).toBe('bunki-graded-n5-morning');
});

it('a gloss opens a layer so the comparison stays mounted with its place and playback', () => {
  const source = corridorDeclarations('corridor.js', ['LAYER_ROOMS', 'layerPathFor']);
  const layered = vm.runInNewContext(source + '\nlayerPathFor()', {
    S: { ready: true, view: 'page-light' },
    personalHost: null,
    document: { querySelector: (selector) => selector === '#app > main' },
  });
  expect(layered).toBe(true);
});
