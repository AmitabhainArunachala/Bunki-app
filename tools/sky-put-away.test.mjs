/* global Blob, URL, URLSearchParams, queueMicrotask, setImmediate */
/** A star sky that has been taken down stays down.
 *
 * The first screen changes under a learner: the switch goes between the star sky and the Kyoto street, and a change of
 * language mounts a new star sky in place of the old one. Each star sky draws on the graphics card and listens for keys
 * on the window. What is taken down must answer nothing more, and must give both back.
 *
 * The app's own files run here in Node on a small stand-in page: sky/mount.mjs, star6/sky.js, star7/sky-world.js,
 * star6/sky-web.js and star7/wall.js, whole. Only the page, the graphics card and the street are stand-ins; the clock
 * is the test's own. What the sky looks like is walked in a browser by sky-first-screen.test.mjs. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test } from 'vitest';

const SKY = new URL('../prototypes/corridor/sky/', import.meta.url);
const AT = 'https://bunki.test/sky/';
const read = (path) => readFileSync(new URL(path, SKY), 'utf8');
const BOX = { left: 0, top: 0, right: 1200, bottom: 800, width: 1200, height: 800, x: 0, y: 0 };

/** an element and all it stands in, up to the top of its own tree */
const lineOf = (node) => (node ? [node, ...lineOf(node.parentNode)] : []);
/** one simple selector (tag, #id, .class, [attribute], [attribute="value"]) against one element */
function fits(node, simple) {
  for (const [, not] of simple.matchAll(/:not\(([^)]*)\)/gu)) if (fits(node, not)) return false;
  const bare = simple.replace(/:not\([^)]*\)/gu, '');
  if (/:(?!host)/u.test(bare)) return false;
  for (const [part, id, name, attr, , value] of bare.matchAll(
    /#([\w-]+)|\.([\w-]+)|\[([\w-]+)([*^$~|]?=)?"?([^\]"]*)"?\]|[\w-]+/gu,
  )) {
    if (id ? node.id !== id : name ? !node.classList.contains(name) : false) return false;
    if (attr && !node.hasAttribute(attr)) return false;
    if (attr && value && node.getAttribute(attr) !== value) return false;
    if (!id && !name && !attr && node.tagName !== part.toUpperCase()) return false;
  }
  return bare !== '';
}
const chosen = (node, selector) =>
  selector.split(',').some((one) => {
    const steps = one.trim().split(/\s*>\s*|\s+/u);
    if (!fits(node, steps.pop())) return false;
    for (const up of lineOf(node.parentNode))
      if (steps.length && fits(up, steps.at(-1))) steps.pop();
    return !steps.length;
  });

function makePage() {
  const contexts = [];
  const said = [];
  const timers = new Map();
  let clock = 0;
  let serial = 0;

  class Target {
    heard = [];
    addEventListener(type, fn, options) {
      const capture = typeof options === 'object' ? !!options?.capture : !!options;
      if (!this.heard.some((h) => h.type === type && h.fn === fn && h.capture === capture))
        this.heard.push({ type, fn, capture });
    }
    // as in a browser: a listener added for the capture phase is only taken off for the capture phase
    removeEventListener(type, fn, options) {
      const capture = typeof options === 'object' ? !!options?.capture : !!options;
      this.heard = this.heard.filter(
        (h) => h.type !== type || h.fn !== fn || h.capture !== capture,
      );
    }
    hear(type, more = {}) {
      const event = {
        type,
        target: this,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopPropagation() {},
        composedPath: () => [this],
        ...more,
      };
      for (const h of [...this.heard]) if (h.type === type) h.fn.call(this, event);
      return event;
    }
  }

  /** a graphics card that takes every order and draws nothing; it can be lost, and says so as a browser does */
  function graphics(canvas) {
    const own = { canvas, lost: false };
    own.lose = () => {
      if (own.lost) return;
      own.lost = true;
      later(() => canvas.hear('webglcontextlost'), 0);
    };
    const orders = {
      getExtension: (name) => (name === 'WEBGL_lose_context' ? { loseContext: own.lose } : null),
      getParameter: (what) => (what === 'RENDERER' ? 'A graphics card' : 4096),
      getShaderParameter: () => true,
      getProgramParameter: (_, what) => (what === 'ACTIVE_UNIFORMS' ? 0 : true),
    };
    own.gl = new Proxy(orders, {
      get: (all, key) =>
        key in all ? all[key] : /^[A-Z][A-Z0-9_]*$/u.test(String(key)) ? key : () => ({}),
    });
    contexts.push(own);
    return own.gl;
  }
  const pen = () =>
    new Proxy(
      {
        measureText: (text) => ({ width: String(text).length * 10 }),
        getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
      },
      { get: (all, key) => (key in all ? all[key] : () => {}) },
    );

  class Node extends Target {
    constructor(tag) {
      super();
      Object.assign(this, { tagName: tag.toUpperCase(), childNodes: [], parentNode: null });
      Object.assign(this, { attributes: {}, words: '', scrollTop: 0, scrollLeft: 0 });
      const names = () => (this.attributes.class || '').split(/\s+/u).filter(Boolean);
      const put = (list) => (this.attributes.class = [...new Set(list)].join(' '));
      this.classList = {
        contains: (name) => names().includes(name),
        add: (...more) => void put([...names(), ...more]),
        remove: (...gone) => void put(names().filter((name) => !gone.includes(name))),
        toggle: (name, on = !names().includes(name)) =>
          void put(on ? [...names(), name] : names().filter((n) => n !== name)),
      };
      this.style = {
        setProperty: (key, value) => void (this.style[key] = String(value)),
        getPropertyValue: (key) => this.style[key] || '',
        removeProperty: (key) => void delete this.style[key],
      };
      const dash = (key) => 'data-' + key.replace(/[A-Z]/gu, (c) => '-' + c.toLowerCase());
      this.dataset = new Proxy(this.attributes, {
        get: (all, key) => all[dash(String(key))],
        set: (all, key, value) => ((all[dash(key)] = String(value)), true),
        has: (all, key) => dash(String(key)) in all,
        deleteProperty: (all, key) => delete all[dash(key)],
      });
    }
    get className() {
      return this.attributes.class || '';
    }
    set className(value) {
      this.attributes.class = value;
    }
    get id() {
      return this.attributes.id || '';
    }
    set id(value) {
      this.attributes.id = value;
    }
    get children() {
      return this.childNodes.filter((n) => n.tagName !== '#TEXT');
    }
    get firstChild() {
      return this.childNodes[0] || null;
    }
    get isConnected() {
      const top = this.getRootNode();
      return top.host ? top.host.isConnected : top === document.root;
    }
    get textContent() {
      return this.words + this.childNodes.map((n) => n.textContent).join('');
    }
    set textContent(value) {
      this.innerHTML = '';
      this.words = String(value ?? '');
    }
    get innerHTML() {
      return this.textContent;
    }
    set innerHTML(value) {
      for (const n of this.childNodes) n.parentNode = null;
      this.childNodes = [];
      this.words = String(value ?? '');
    }
    insertBefore(node, next) {
      node.remove();
      const at = this.childNodes.indexOf(next);
      this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, node);
      node.parentNode = this;
      if (node.isConnected) arrive(node);
      return node;
    }
    appendChild(node) {
      return this.insertBefore(node, null);
    }
    append(...nodes) {
      for (const n of nodes)
        this.appendChild(n instanceof Node ? n : document.createTextNode(String(n)));
    }
    prepend(...nodes) {
      const first = this.firstChild;
      for (const n of nodes) this.insertBefore(n, first);
    }
    replaceChildren(...nodes) {
      this.innerHTML = '';
      this.append(...nodes);
    }
    remove() {
      if (this.parentNode)
        this.parentNode.childNodes = this.parentNode.childNodes.filter((n) => n !== this);
      this.parentNode = null;
    }
    contains(node) {
      return lineOf(node).includes(this);
    }
    setAttribute(key, value) {
      this.attributes[key] = String(value);
    }
    getAttribute(key) {
      return this.attributes[key] ?? null;
    }
    hasAttribute(key) {
      return key in this.attributes;
    }
    removeAttribute(key) {
      delete this.attributes[key];
    }
    toggleAttribute(key, on = !(key in this.attributes)) {
      if (on) this.attributes[key] = '';
      else delete this.attributes[key];
    }
    *all() {
      for (const n of this.childNodes) {
        yield n;
        yield* n.all();
      }
    }
    querySelectorAll(selector) {
      return [...this.all()].filter((n) => n.tagName !== '#TEXT' && chosen(n, selector));
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
    matches(selector) {
      return chosen(this, selector);
    }
    closest(selector) {
      return lineOf(this).find((n) => chosen(n, selector)) || null;
    }
    attachShadow() {
      this.shadowRoot = new Node('#shadow');
      this.shadowRoot.host = this;
      return this.shadowRoot;
    }
    getRootNode() {
      return lineOf(this).at(-1);
    }
    getContext(kind) {
      return kind === 'webgl2' ? graphics(this) : pen();
    }
    getBoundingClientRect() {
      return BOX;
    }
    getClientRects() {
      return this.isConnected ? [BOX] : [];
    }
    focus() {}
    blur() {}
  }

  const document = new Target();
  Object.assign(document, {
    hidden: false,
    createElement: (tag) => new Node(tag),
    createTextNode: (text) => Object.assign(new Node('#text'), { words: String(text) }),
    getElementById: (id) => [...document.root.all()].find((n) => n.id === id) || null,
    querySelector: (selector) => document.root.querySelector(selector),
    querySelectorAll: (selector) => document.root.querySelectorAll(selector),
  });
  document.root = document.documentElement = new Node('html');
  document.head = new Node('head');
  document.body = document.activeElement = new Node('body');
  document.root.append(document.head, document.body);
  Object.assign(document.body.dataset, { ready: '1', view: 'drift' });
  const layer = document.createElement('div');
  layer.id = 'drift-layer';
  document.body.append(layer);

  const later = (fn, ms = 0, every = 0) => {
    timers.set(++serial, { fn, at: clock + ms, every });
    return serial;
  };
  const stop = (id) => void timers.delete(id);
  const store = () => {
    const kept = new Map();
    return {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => void kept.set(key, String(value)),
      removeItem: (key) => void kept.delete(key),
    };
  };
  class Watch {
    constructor(tell) {
      this.tell = tell;
    }
    observe(node) {
      if (node === document.body) page.classChanged = this.tell;
    }
    disconnect() {}
  }

  /** the street: it stands at once, holds nothing, and says when it is taken down */
  const streets = [];
  const mountKyoto = (host, options) => {
    const street = { ok: true, S: {}, wrap: host, ready: Promise.resolve(true), options };
    street.destroy = () => void (street.gone = true);
    street.setPaused = () => {};
    streets.push(street);
    return street;
  };
  const files = {
    'share_alike/sky.json': { words: [], kanji: [], parts: [] },
    'proprietary_safe/sky-sem.json': { sem: [] },
  };

  const window = new Target();
  Object.assign(window, {
    window,
    document,
    location: new URL('https://bunki.test/?skydir=star7'),
    navigator: { webdriver: false },
    localStorage: store(),
    sessionStorage: store(),
    performance: { now: () => clock },
    console: {
      log() {},
      warn() {},
      error: (what, err) => said.push(`${what}: ${err?.stack || err}`),
    },
    setTimeout: later,
    clearTimeout: stop,
    setInterval: (fn, ms) => later(fn, ms, ms),
    clearInterval: stop,
    requestAnimationFrame: (fn) => later(() => fn(clock), 16),
    cancelAnimationFrame: stop,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    getComputedStyle: (node) => ({ ...node.style, getPropertyValue: () => '' }),
    MutationObserver: Watch,
    ResizeObserver: Watch,
    Image: class {},
    Blob,
    URL: class extends URL {
      static createObjectURL = () => 'blob:data';
    },
    URLSearchParams,
    innerWidth: BOX.width,
    innerHeight: BOX.height,
    devicePixelRatio: 2,
    // the mount's two files and its context arrive; what a sky asks for itself stays on its way
    fetch: (url) =>
      String(url).includes('/data/')
        ? Promise.resolve({
            ok: true,
            json: async () => files[String(url).split('/data/')[1]] || {},
          })
        : new Promise(() => {}),
    // no private sky lies beside this copy: the door says so, as the app's own does
    bringIn: async (url) =>
      url.endsWith('kyoto/kyoto.mjs')
        ? { mountKyoto }
        : url.includes('night-door.mjs')
          ? { nightPlan: () => null }
          : {},
  });
  vm.createContext(window);

  /** a script or a style sheet that has come into the page: it is run, and says that it is there */
  function arrive(node) {
    if (node.tagName === 'SCRIPT') vm.runInContext(read(node.src.slice(AT.length)), window);
    if (node.onload) queueMicrotask(node.onload);
  }

  const page = {
    window,
    document,
    contexts,
    said,
    streets,
    status: () => window.__bunkiSkyApp,
    keys: () => window.heard.filter((h) => h.type === 'keydown').length,
    /** time passes: every timer and frame that falls due, and the promises between them */
    async pass(ms) {
      for (const end = clock + ms; ;) {
        for (let i = 0; i < 4; i += 1) await new Promise((done) => setImmediate(done));
        const [id, due] =
          [...timers].sort(([a, x], [b, y]) => x.at - y.at || a - b).find(([, t]) => t.at <= end) ||
          [];
        if (!due) return void (clock = end);
        clock = Math.max(clock, due.at);
        if (due.every) due.at = clock + due.every;
        else timers.delete(id);
        due.fn();
      }
    },
    async press() {
      document.getElementById('bunki-sky-switch').hear('click');
      await page.pass(200);
    },
    async changeLanguage() {
      document.body.classList.toggle('ui-bi');
      page.classChanged();
      await page.pass(200);
    },
  };
  return page;
}

/** the app with the star sky standing on its first screen */
async function open() {
  const page = makePage();
  const mount = read('mount.mjs')
    .replaceAll('import.meta.url', JSON.stringify(AT + 'mount.mjs'))
    .replaceAll('import(', 'bringIn(');
  vm.runInContext(`(function () {${mount}\n})();`, page.window);
  await page.pass(7000);
  expect(page.status(), page.said.join('\n')).toMatchObject({ state: 'mounted', engine: 'star7' });
  expect(page.document.getElementById('bunki-sky-switch')).toBeTruthy();
  return page;
}
const standing = (page) => page.contexts.filter((c) => !c.lost);

test('the street stands when the star sky before it loses its graphics', async () => {
  const page = await open();
  const [stars] = standing(page);
  await page.press();
  expect(page.status()).toMatchObject({ state: 'mounted', engine: 'kyoto' });

  // the device resets its graphics: every canvas that ever drew hears of it, whether it still stands or not
  const heard = stars.canvas.hear('webglcontextlost');
  await page.pass(2000);
  expect(page.status()).toMatchObject({ state: 'mounted', engine: 'kyoto' });
  expect(page.streets.map((street) => !!street.gone)).toEqual([false]);
  expect(page.document.getElementById('bunki-sky-switch')).toBeTruthy();
  expect(heard.defaultPrevented).toBe(false);
}, 60000);

test('a star sky that stands and loses its graphics still gives the old first screen back', async () => {
  const page = await open();
  const [stars] = standing(page);
  stars.lose();
  await page.pass(100);
  expect(page.status()).toMatchObject({ state: 'gave-back', reason: 'graphics context lost' });
  expect(page.document.getElementById('bunki-sky')).toBeNull();
}, 60000);

test('a star sky that is taken down gives its graphics back', async () => {
  const page = await open();
  expect(standing(page)).toHaveLength(1);
  await page.press();
  expect(standing(page)).toHaveLength(0);
  for (let i = 0; i < 3; i += 1) await page.press();
  for (let i = 0; i < 2; i += 1) await page.changeLanguage();
  expect(page.status()).toMatchObject({ state: 'mounted', engine: 'star7' });
  expect(standing(page)).toHaveLength(1);
}, 60000);

test('a star sky that is taken down leaves no key behind on the window', async () => {
  const page = await open();
  const own = page.keys();
  // the sky's own keys, the search's / and the wall's
  expect(own).toBeGreaterThanOrEqual(3);
  await page.press();
  expect(page.status()).toMatchObject({ engine: 'kyoto' });
  expect(page.keys()).toBe(own - 3);
  for (let i = 0; i < 3; i += 1) await page.press();
  for (let i = 0; i < 2; i += 1) await page.changeLanguage();
  expect(page.status()).toMatchObject({ state: 'mounted', engine: 'star7' });
  expect(page.keys()).toBe(own);
  // and the sky that stands still has its search under /
  expect(page.window.hear('keydown', { key: '/' }).defaultPrevented).toBe(true);
}, 60000);
