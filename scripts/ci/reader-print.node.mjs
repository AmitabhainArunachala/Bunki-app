import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const css = readFileSync('prototypes/corridor/depth.css', 'utf8');
const src = readFileSync('prototypes/corridor/corridor.js', 'utf8');
function el(tag, name) {
  return {
    tag,
    name,
    children: [],
    dataset: {},
    style: { setProperty() {} },
    addEventListener(ev, cb) {
      this[ev] = cb;
    },
    getAttribute(k) {
      return this[k] ?? null;
    },
    setAttribute(k, v) {
      this[k] = String(v);
    },
    closest() {
      return this.parent;
    },
    remove() {
      this.removed = true;
    },
    append(...nodes) {
      for (const n of nodes) {
        n.parent = this;
        this.children.push(n);
      }
    },
  };
}
function reader(en = true) {
  const start = src.indexOf('function readerPicture(p)');
  const end = src.indexOf('let readerPictureImg = null;', start);
  return vm.runInNewContext(
    src.slice(start, end) + '\nlet readerPictureImg = null;readerPicture;',
    {
      tx: (j, e) => (en ? e : j),
      el,
      storyPictureSource: (p) => p?.pic,
      storyVersions: (p) => p.versions,
      storyAccent: () => '',
    },
  );
}
const a = { pic: { src: 'paper.webp', w: 360, h: 240, alt: 'A wood shaving' } };
test('The original image and open state survive delayed text redraw without a second toggle', () => {
  const view = reader();
  const first = view(a);
  const [img, open] = first.children;
  assert.equal(img.alt, 'A wood shaving');
  assert.equal(open.tag, 'button');
  assert.equal(open.type, 'button');
  assert.equal(open['aria-expanded'], 'false');
  open.click();
  assert.equal(first.dataset.fullPrint, 'true');
  const again = view(a);
  assert.equal(again.children[0], img);
  const close = again.children[1];
  assert.equal(close['aria-expanded'], 'true');
  close.click();
  assert.equal(again.dataset.fullPrint, 'false');
  close.click();
  assert.equal(view({ pic: { src: 'second.webp' } }).dataset.fullPrint, 'false');
});
test('A print that cannot load takes its frame away, and a redraw never keeps the broken one', () => {
  const view = reader();
  const first = view(a);
  const [img] = first.children;
  img.error();
  assert.equal(first.removed, true);
  const again = view(a);
  assert.notEqual(again.children[0], img);
  assert.equal(again.children[0].src, 'data/paper.webp');
  again.children[0].error();
  assert.equal(again.removed, true);
});
test('A rewrite uses the original print, in the active language, or has no empty door', () => {
  const view = reader(false);
  assert.equal(view({}), null);
  const [img, opener] = view({ versions: { original: a } }).children;
  assert.equal(img.src, 'data/paper.webp');
  assert.match(opener['aria-label'], /全体/);
  opener.click();
  assert.match(opener['aria-label'], /たたむ/);
});
test('Room light stays off the print and full mode uses the uncropped sheet', () => {
  assert.match(
    css,
    /\.reader-hero[^{]*::before,[^{]+::after\s*\{\s*content: none;\s*background: none;/,
  );
  assert.doesNotMatch(css, /\.reader-hero::after\s*\{[^}]*linear-gradient/);
  assert.match(
    css,
    /\[data-full-print='true'\]\s*>\s*img\.reader-picture-img\s*\{[^}]*object-fit: contain;[^}]*height: auto/,
  );
});
