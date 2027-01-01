/* global URL, URLSearchParams */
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
  const crumb = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['paintCrumb']) +
      '\n' +
      app.slice(
        app.indexOf('const crumb = el('),
        app.indexOf('paintCrumb(crumb);', app.indexOf('const crumb = el(')),
      ) +
      'paintCrumb(crumb); crumb',
    {
      el,
      S: { view: 'reader', stack: [] },
      placesLayout: () => true,
      crumbPlaces: (parts) => parts.push('Read', '静かな朝'),
    },
  );
  expect(crumb['aria-label']).toBe('Read › 静かな朝');
  expect(crumb.tag).toBe('nav');
  expect(crumb.last.text).toBe('静かな朝');
  expect(crumb.last['aria-current']).toBe('page');
});

it('a cold article address resolves a real archive id and leaves other routes alone', async () => {
  const shelf = JSON.parse(read('data/articles/index.json')).articles;
  const archive = JSON.parse(read('data/articles/archive-index.json'));
  const route = app.slice(
    app.indexOf('await preparePendingReviewOnBoot();'),
    app.indexOf('// with &word='),
  );
  const load = corridorDeclarations('corridor.js', ['ensureArchiveIndex']);
  async function visit(query, standalone = false, retry = false, offline = false) {
    const opened = [],
      requests = [];
    await vm.runInNewContext(load + '\n(async () => {\n' + route + '\n})()', {
      params: new URLSearchParams(query),
      S: {},
      D: { passages: [...shelf] },
      window: { __CORRIDOR_STANDALONE__: standalone },
      preparePendingReviewOnBoot() {},
      restoreRetryRoute: () => retry,
      registerFurtherEditions() {},
      settleShownFrontVoice() {},
      async fetch(path) {
        requests.push(path);
        return { ok: !offline, json: () => archive };
      },
      withoutRoomTransition: (fn) => fn(),
      openPassage: (id) => opened.push(id),
    });
    return [opened, requests];
  }
  const query = '?read=wikinews%3A43815';
  const request = ['data/articles/archive-index.json'];
  expect(await visit(query)).toEqual([['wikinews:43815'], request]);
  expect(await visit(query, false, false, true)).toEqual([[], request]);
  expect(await visit(query, true)).toEqual([[], []]);
  expect(await visit(query, false, true)).toEqual([[], []]);
  expect(await visit('?read=wikinews-43815')).toEqual([[], []]);
  expect(await visit('?read=bunki-graded-n5-morning')).toEqual([['bunki-graded-n5-morning'], []]);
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
