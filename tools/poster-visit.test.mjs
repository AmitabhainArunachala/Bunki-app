/* global document, process, setImmediate, window */
import * as runtime from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
// Vitest delegates to a fresh Node process so the synthetic environment cannot leak to another suite.
if (process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT) {
  const { test } = await import('vitest');
  test('Wall navigation in isolation', () => {
    const out = execFileSync(process.execPath, ['--test', fileURLToPath(import.meta.url)], {
      encoding: 'utf8',
    });
    assert.match(out, /tests 6/);
  });
} else {
  const { test } = await import('node:test');

  // Mount the real poster and search data in isolation. No actual record, drawing surface, network, games, audio or browser.
  const noop = () => {};
  const camera = { x: 52, y: 23, zoom: 2.1 };
  let lens = 'none',
    current = '',
    raised = false,
    paused = true,
    spotlight = null;
  const trace = [],
    pauses = [];
  globalThis.wallFixture = (stage, mini, hooks) => ({
    resize: noop,
    setSearchPreview: noop,
    setPaper: noop,
    setFullscreen: noop,
    getVisibleCount: () => 5,
    setLayout: ({ autoFit }) => {
      if (autoFit) Object.assign(camera, { x: 0, y: 0, zoom: 1 });
    },
    getZoom: () => camera.zoom,
    getCamera: () => ({ ...camera }),
    setCamera: (c) => Object.assign(camera, c),
    zoomToKanji: (c) => trace.push(c),
    pulseBeacon: (c) => {
      spotlight = c;
    },
    setSelected: (c) => {
      current = c;
    },
    setRelationLens: (l) => {
      lens = l;
    },
    getRelationLens: () => lens,
    getRelationEntries: () => [{ char: '化' }],
    getRelationCount: () => (lens === 'none' ? 0 : 1),
    setElevated: (b) => {
      raised = !!b;
      hooks.onElevatedChange(raised);
    },
    isElevated: () => raised,
    setPaused: (b) => {
      pauses.push(b);
      paused = b;
    },
    isPaused: () => paused,
    frameChars: (chars) => trace.push(chars),
    highlightWordOnWall: (w, m, chars) => trace.push(chars),
    fitToScreen: () => Object.assign(camera, { x: 0, y: 0, zoom: 1 }),
  });
  const inert = '()=>({close(){},isOpen:()=>false})';
  const fixtures = {
    './poster-canvas.mjs': 'export const createPosterCanvas=globalThis.wallFixture',
    '../modules/stroke-player.mjs':
      'export const createStrokeBox=()=>({getState:()=>({}),setKanji:async()=>{},hasStrokes:()=>true,destroy(){}}),isReducedMotionPreferred=()=>true',
    './poster-games.mjs': 'export const createPosterGames=' + inert,
    './poster-practice.mjs': 'export const createPosterPractice=' + inert,
    '../living-world/lw-foley.mjs': 'export class LwAudio{}',
  };
  function resolve(id, ctx, next) {
    if (ctx.parentURL?.endsWith('/poster-app.mjs') && Object.hasOwn(fixtures, id))
      return {
        shortCircuit: true,
        url: 'data:text/javascript,' + encodeURIComponent(fixtures[id]),
      };
    return next(id, ctx);
  }
  if (runtime.registerHooks) runtime.registerHooks({ resolve });
  else
    runtime.register(
      'data:text/javascript,' +
        encodeURIComponent(`const fixtures=${JSON.stringify(fixtures)};export ${resolve}`),
    );
  const { mountKanjiPoster } = await import('../prototypes/corridor/poster/poster-app.mjs');

  let frames = [];
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  globalThis.cancelAnimationFrame = noop;
  const settle = async () => {
    await new Promise((ok) => setImmediate(ok));
    for (const fn of frames.splice(0)) fn(0);
  };
  const dataKey = (k) => k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  class El {
    constructor(name = 'div') {
      this.localName = this.tagName = name;
      this.ownerDocument = globalThis.document;
      this.value = '';
      this.scrollTop = 0;
      this.hidden = false;
      this.attrs = {};
      this.children = [];
      this.dataset = {};
      this.style = {
        setProperty(k, v) {
          this[k] = v;
        },
      };
      this.listeners = {};
      this.classes = new Set();
      this.classList = {
        add: (...xs) => xs.forEach((x) => this.classes.add(x)),
        remove: (...xs) => xs.forEach((x) => this.classes.delete(x)),
        contains: (x) => this.classes.has(x),
        toggle: (x, force = !this.classes.has(x)) => {
          if (force) this.classes.add(x);
          else this.classes.delete(x);
          return force;
        },
      };
    }
    set className(v) {
      this.classes = new Set(v.split(/\s+/).filter(Boolean));
    }
    get className() {
      return [...this.classes].join(' ');
    }
    setAttribute(k, v) {
      if (k === 'class') this.className = String(v);
      if (k.startsWith('data-')) this.dataset[dataKey(k)] = String(v);
      this.attrs[k] = String(v);
    }
    removeAttribute(k) {
      delete this.attrs[k];
      if (k.startsWith('data-')) delete this.dataset[dataKey(k)];
    }
    getAttribute(k) {
      if (k.startsWith('data-')) return this.dataset[dataKey(k)] ?? null;
      return k === 'class' ? this.className : (this.attrs[k] ?? null);
    }
    set innerHTML(html) {
      this._text = null;
      this.raw = String(html);
      html = this.raw;
      for (const c of this.children) c.parentNode = null;
      this.children = [];
      const parents = [this];
      for (const [, closing, name, attrs] of html.matchAll(/<(\/?)([a-z]+)\b([^>]*)>/gi)) {
        if (closing) {
          if (parents.length > 1) parents.pop();
          continue;
        }
        const el = parents.at(-1).appendChild(new El(name));
        for (const [, k, v] of attrs.matchAll(/([a-z][\w-]*)(?:="([^"]*)")?/gi))
          el.setAttribute(k, v ?? '');
        if (!['hr', 'br', 'img', 'input'].includes(name)) parents.push(el);
      }
    }
    get innerHTML() {
      return this.raw ?? '';
    }
    appendChild(c) {
      if (typeof c === 'string') c = Object.assign(new El('text'), { textContent: c });
      c.remove();
      this.children.push(c);
      c.parentNode = this;
      return c;
    }
    append(...xs) {
      xs.forEach((x) => this.appendChild(x));
    }
    removeChild(c) {
      this.children = this.children.filter((v) => v !== c);
      c.parentNode = null;
    }
    remove() {
      this.parentNode?.removeChild(this);
    }
    replaceChildren(...xs) {
      this.innerHTML = '';
      this.append(...xs);
    }
    insertBefore(c, b) {
      if (!b) return this.appendChild(c);
      c.remove();
      this.children.splice(this.children.indexOf(b), 0, c);
      c.parentNode = this;
      return c;
    }
    get textContent() {
      return (
        this._text ??
        (this.raw ?? '').replace(/<[^>]+>/g, '') + this.children.map((c) => c.textContent).join('')
      );
    }
    set textContent(v) {
      this.innerHTML = '';
      this._text = String(v);
    }
    get firstElementChild() {
      return this.children[0] ?? null;
    }
    get lastElementChild() {
      return this.children.at(-1) ?? null;
    }
    get nextElementSibling() {
      const sibs = this.parentNode?.children.filter((c) => c.localName !== 'text') ?? [];
      return sibs[sibs.indexOf(this) + 1] ?? null;
    }
    contains(c) {
      return this === c || this.children.some((v) => v.contains(c));
    }
    hasAttribute(k) {
      return this.getAttribute(k) != null;
    }
    // Simple selectors, compounds of them, commas and descendant combinators: what the Atlas workbench queries.
    matches(s) {
      if (s.includes(',')) return s.split(',').some((p) => this.matches(p.trim()));
      const path = s.trim().split(/\s+/);
      if (path.length > 1) {
        if (!this.matches(path.pop())) return false;
        for (let el = this.parentNode; el && path.length; el = el.parentNode)
          if (el.matches?.(path.at(-1))) path.pop();
        return !path.length;
      }
      const parts = s.match(/\[[^\]]*\]|[.#]?[^.#[]+/g) ?? [];
      return (
        parts.length > 0 &&
        parts.every((p) => {
          if (p[0] === '[') {
            const [k, v] = p.slice(1, -1).split('=');
            return v
              ? this.getAttribute(k) === v.replace(/['"]/g, '')
              : this.getAttribute(k) != null;
          }
          if (p[0] === '.') return this.classes.has(p.slice(1));
          if (p[0] === '#') return this.attrs.id === p.slice(1);
          return p === this.localName;
        })
      );
    }
    closest(s) {
      return this.matches(s) ? this : this.parentNode?.closest(s);
    }
    querySelectorAll(s) {
      return this.children.flatMap((c) => [...(c.matches(s) ? [c] : []), ...c.querySelectorAll(s)]);
    }
    querySelector(s) {
      return this.querySelectorAll(s)[0] ?? null;
    }
    getBoundingClientRect() {
      return { width: 120, height: 120, top: 0, left: 0 };
    }
    getClientRects() {
      return [this.getBoundingClientRect()];
    }
    addEventListener(k, fn) {
      (this.listeners[k] ??= []).push(fn);
    }
    removeEventListener(k, fn) {
      this.listeners[k] = (this.listeners[k] ?? []).filter((f) => f !== fn);
    }
    fire(k, input = {}) {
      let stop = false;
      const e = {
        target: this,
        detail: 1,
        stopPropagation() {
          stop = true;
        },
        preventDefault() {},
        ...input,
      };
      e.currentTarget = this;
      for (const fn of this.listeners[k] ?? []) fn(e);
      for (let el = this.parentNode; el && !stop; el = el.parentNode) {
        e.currentTarget = el;
        for (const fn of el.listeners[k] ?? []) fn(e);
      }
    }
    click() {
      this.fire('click');
    }
    focus() {
      document.activeElement = this;
    }
    blur() {
      document.activeElement = null;
    }
    scrollIntoView() {}
  }
  globalThis.document = Object.assign(new El('document'), {
    createElement: (n) => new El(n),
    createTextNode: (v) => Object.assign(new El('text'), { textContent: v }),
    querySelector: (q) =>
      q === 'link[data-poster-css]' ? { sheet: {} } : document.body.querySelector(q),
    getElementById: () => null,
    body: new El('body'),
    documentElement: new El('html'),
  });
  document.body.dataset.view = 'drift';
  document.body.classList.add('ui-bi');
  globalThis.window = Object.assign(new El('window'), { innerWidth: 390, innerHeight: 790 });
  globalThis.localStorage = {
    getItem: () => null,
    setItem() {
      throw new Error('unexpected write');
    },
  };
  globalThis.MutationObserver = class {
    observe() {}
    disconnect() {}
  };
  globalThis.fetch = async () => ({ ok: false });
  const glyph = (rad, on, parts = []) => ({
    rad,
    on: [on],
    m: 'ink',
    parts,
    kr: 1,
    st: 6,
    kk: '10級',
  });
  const kanji = {
    文: glyph(67, 'ブン'),
    化: glyph(21, 'カ'),
    紋: glyph(120, 'モン', ['文']),
    蚊: glyph(142, 'カ', ['文']),
    沸: glyph(85, 'フツ'),
    騰: glyph(187, 'トウ'),
    今: glyph(9, 'コン'),
    日: glyph(72, 'ニチ'),
  };
  const words = {
    文化: { w: '文化', g: 'culture', r: 'ぶんか' },
    沸騰: { w: '沸騰', g: 'boiling', r: 'ふっとう' },
    今日: { w: '今日', r: 'きょう', g: 'today' },
  };
  const writes = [];
  const host = {
    getAllKanji: () => kanji,
    getAllWords: () => words,
    getRadInfo: () => ({ 67: { c: '文', name: 'ぶん' }, 85: { c: '水' }, 120: { c: '糸' } }),
    getWordsForKanji: () => [],
    lightStarInFsrs: (...args) => writes.push(args),
    sky: () => window.__SKY__,
  };
  const wall = await mountKanjiPoster(host),
    root = document.body.children[0];
  const act = (a) => root.querySelector('[data-act="' + a + '"]'),
    node = (k) => root.querySelector('[data-el="' + k + '"]');
  const search = (s) => {
    const input = node('search');
    input.value = s;
    input.fire('input');
    input.fire('keydown', { key: 'Enter' });
  };
  const pose = { x: 77.123, y: 88.2, zoom: 4.125 };
  const prepare = async () => {
    wall.close();
    window.__SKY__ = { openKanji: () => false, openWord: () => false };
    wall.open();
    await settle();
    act('toggle-fullscreen').click();
    await settle();
    search('文');
    await settle();
  };
  test('fixture mounts real word and character records without persistence', async () => {
    await prepare();
    assert.ok(wall.data.byChar.has('文'));
    assert.equal(wall.data.suggestQueries('沸騰')[0].reading, 'ふっとう');
    wall.showDetail('文');
    assert.equal(current, '文');
    assert.deepEqual(writes, []);
  });
  test('文 wins over an exact radical and two visual matches, retaining a full-size focus', async () => {
    await prepare();
    assert.ok(wall.state.fullscreen);
    assert.equal(wall.state.selectedChar, '文');
    assert.equal(current, '文');
    assert.equal(spotlight, '文');
    assert.equal(wall.state.filters.length, 0);
    assert.ok(root.querySelector('[data-rel-lens="parts"]'));
    assert.equal(root.querySelector('[data-rel-lens="sound"]'), null);
  });
  test('absent and refused sky leave the original focus, pose and pause state untouched', async () => {
    await prepare();
    wall.showDetail('文');
    wall.setCamera(pose);
    const b = act('open-in-sky');
    const before = pauses.length;
    for (const api of [
      {},
      { openKanji: () => false },
      {
        openKanji() {
          throw Error('offline');
        },
      },
      { openKanji: () => undefined },
    ]) {
      window.__SKY__ = api;
      b.focus();
      b.click();
      await settle();
      assert.ok(wall.isOpen());
      assert.equal(pauses.length, before);
      assert.ok(!paused);
      assert.ok(wall.state.fullscreen);
      assert.equal(document.activeElement === b, true);
      assert.deepEqual(wall.getCamera(), pose);
    }
  });
  test('accepted sky visit restores query, focus, layout, elevation, lens, detail scroll and camera just once', async () => {
    await prepare();
    wall.showDetail('文');
    wall.setColorBy('funky');
    wall.setRelationLens('words');
    root.querySelector('[data-act-gather]').click();
    assert.ok(raised);
    await settle();
    wall.setCamera(pose);
    node('detail').scrollTop = 83;
    node('search').value = '文';
    let exit;
    window.__SKY__.openKanji = (ch, done) => {
      assert.equal(ch, '文');
      exit = done;
      return true;
    };
    act('open-in-sky').focus();
    act('open-in-sky').click();
    assert.ok(!wall.isOpen() && paused);
    assert.equal(typeof exit, 'function');
    node('detail').scrollTop = 0;
    node('search').value = '';
    Object.assign(camera, { x: 0, y: 0, zoom: 1 });
    raised = false;
    document.activeElement = null;
    exit();
    await settle();
    assert.ok(wall.isOpen() && !paused);
    assert.ok(wall.state.fullscreen);
    assert.equal(wall.state.colorBy, 'funky');
    assert.equal(lens, 'words');
    assert.ok(raised);
    assert.equal(node('search').value, '文');
    assert.equal(node('detail').scrollTop, 83);
    assert.equal(current, '文');
    assert.equal(document.activeElement === act('open-in-sky'), true);
    assert.deepEqual(wall.getCamera(), pose);
    wall.setCamera({ x: 29 });
    exit();
    await settle();
    assert.equal(camera.x, 29);
  });
  test('whole-word focus stays atomic across reading ambiguity, refusal and return', async () => {
    await prepare();
    search('沸騰');
    await settle();
    assert.equal(wall.state.selectedChar, null);
    assert.equal(wall.state.wordFocus?.word, '沸騰');
    assert.ok(node('detail').classList.contains('is-hidden'));
    assert.match(node('word-focus').textContent, /沸騰/);
    assert.match(node('word-focus').textContent, /ふっとう/);
    assert.ok(trace.some((t) => Array.isArray(t) && t.join('') === '沸騰'));
    const calls = [];
    let refuse, exit;
    window.__SKY__.openKanji = () => {
      throw Error('must not split a word');
    };
    window.__SKY__.openWord = (w, r, done) => {
      calls.push([w, r]);
      refuse = done;
      return false;
    };
    wall.setCamera(pose);
    act('open-word-in-sky').click();
    await settle();
    assert.deepEqual(calls, [['沸騰', 'ふっとう']]);
    assert.ok(wall.isOpen());
    assert.deepEqual(wall.getCamera(), pose);
    window.__SKY__.openWord = (w, r, done) => {
      calls.push([w, r]);
      exit = done;
      return true;
    };
    act('open-word-in-sky').click();
    assert.ok(!wall.isOpen());
    refuse();
    await settle();
    assert.ok(!wall.isOpen());
    exit();
    await settle();
    assert.equal(wall.state.wordFocus?.word, '沸騰');
    assert.deepEqual(wall.getCamera(), pose);
    search('今日');
    await settle();
    window.__SKY__.openWord = (w, r) => {
      calls.push([w, r]);
      return r === 'こんにち';
    };
    act('open-word-in-sky').click();
    await settle();
    assert.deepEqual(calls.at(-1), ['今日', 'きょう']);
    assert.ok(wall.isOpen());
    assert.equal(wall.state.selectedChar, null);
    wall.showDetail('今');
    assert.ok(!wall.state.wordFocus);
    assert.equal(wall.state.selectedChar, '今');
  });
  test('a superseded or late return cannot reopen a retired wall or steal the next camera', async () => {
    await prepare();
    wall.showDetail('文');
    let done;
    window.__SKY__.openKanji = (ch, fn) => {
      done = fn;
      return true;
    };
    act('open-in-sky').click();
    done(false);
    await settle();
    assert.ok(!wall.isOpen());
    wall.open();
    await settle();
    wall.showDetail('文');
    act('open-in-sky').click();
    const stale = done;
    wall.open();
    await settle();
    wall.showDetail('化');
    wall.setCamera(pose);
    stale();
    await settle();
    assert.equal(wall.state.selectedChar, '化');
    assert.deepEqual(wall.getCamera(), pose);
    act('open-in-sky').click();
    done();
    wall.close();
    wall.open();
    wall.setCamera({ x: 119 });
    await settle();
    assert.equal(camera.x, 119);
    assert.deepEqual(writes, []);
  });
}
