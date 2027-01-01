/* global queueMicrotask, setTimeout */
// A small document for Node: only what the radical page and the stroke player use, with the browser's own rules where
// they matter here: isConnected is computed, a details element tells of its own toggle a moment later, and
// MutationObserver calls come as microtasks.
const kebab = (k) => 'data-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
const camel = (a) => a.slice(5).replace(/-([a-z])/g, (_, m) => m.toUpperCase());
let observers = new Set();
function changed(target) {
  for (const o of observers) {
    if (!o.targets.some((t) => t === target || t.contains(target))) continue;
    if (!o.queued) {
      o.queued = true;
      queueMicrotask(() => {
        o.queued = false;
        if (o.targets.length) o.fn([{ target }], o);
      });
    }
  }
}
export class MutationObserverStub {
  constructor(fn) {
    this.fn = fn;
    this.targets = [];
  }
  observe(t) {
    this.targets.push(t);
    observers.add(this);
  }
  disconnect() {
    this.targets = [];
    observers.delete(this);
  }
  takeRecords() {
    return [];
  }
}
/** a node and everything it stands in */
const chain = (node) => {
  const out = [];
  for (let n = node; n; n = n.parentNode) out.push(n);
  return out;
};
class Text {
  constructor(s) {
    this.nodeType = 3;
    this.data = String(s);
    this.parentNode = null;
  }
  get textContent() {
    return this.data;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
}
export class Element {
  constructor(tag, doc) {
    this.nodeType = 1;
    this.localName = String(tag).toLowerCase();
    this.tagName = this.localName.toUpperCase();
    this.ownerDocument = doc;
    this.parentNode = null;
    this.childNodes = [];
    this.attrs = new Map();
    this.events = new Map();
    this.scrollTop = 0;
    this.style = {
      setProperty(k, v) {
        this[k] = v;
      },
      removeProperty(k) {
        delete this[k];
      },
      getPropertyValue(k) {
        return this[k] || '';
      },
    };
    this.dataset = new Proxy(
      {},
      {
        get: (_, k) => (typeof k === 'string' ? this.attrs.get(kebab(k)) : undefined),
        set: (_, k, v) => {
          this.attrs.set(kebab(k), String(v));
          return true;
        },
        has: (_, k) => this.attrs.has(kebab(k)),
        deleteProperty: (_, k) => {
          this.attrs.delete(kebab(k));
          return true;
        },
        ownKeys: () => [...this.attrs.keys()].filter((a) => a.startsWith('data-')).map(camel),
        getOwnPropertyDescriptor: (_, k) =>
          this.attrs.has(kebab(k))
            ? { enumerable: true, configurable: true, value: this.attrs.get(kebab(k)) }
            : undefined,
      },
    );
    this.classList = {
      list: () => (this.attrs.get('class') || '').split(/\s+/).filter(Boolean),
      contains: (c) => this.classList.list().includes(c),
      add: (...cs) =>
        this.attrs.set('class', [...new Set([...this.classList.list(), ...cs])].join(' ')),
      remove: (...cs) =>
        this.attrs.set(
          'class',
          this.classList
            .list()
            .filter((c) => !cs.includes(c))
            .join(' '),
        ),
      toggle: (c, on = !this.classList.contains(c)) => {
        this.classList[on ? 'add' : 'remove'](c);
        return on;
      },
    };
  }
  get className() {
    return this.attrs.get('class') || '';
  }
  set className(v) {
    this.attrs.set('class', String(v));
  }
  get id() {
    return this.attrs.get('id') || '';
  }
  set id(v) {
    this.attrs.set('id', String(v));
  }
  get lang() {
    return this.attrs.get('lang') || '';
  }
  set lang(v) {
    this.attrs.set('lang', v);
  }
  get href() {
    return this.attrs.get('href') || '';
  }
  set href(v) {
    this.attrs.set('href', v);
  }
  get hidden() {
    return this.attrs.has('hidden');
  }
  set hidden(v) {
    if (v) this.attrs.set('hidden', '');
    else this.attrs.delete('hidden');
  }
  get open() {
    return this.attrs.has('open');
  }
  set open(v) {
    if (!!v === this.open) return;
    if (v) this.attrs.set('open', '');
    else this.attrs.delete('open');
    if (this.localName === 'details') setTimeout(() => this.dispatch('toggle'), 0);
  }
  get children() {
    return this.childNodes.filter((n) => n.nodeType === 1);
  }
  get childElementCount() {
    return this.children.length;
  }
  get firstChild() {
    return this.childNodes[0] || null;
  }
  get firstElementChild() {
    return this.children[0] || null;
  }
  get parentElement() {
    return this.parentNode?.nodeType === 1 ? this.parentNode : null;
  }
  get isConnected() {
    return chain(this).at(-1) === this.ownerDocument;
  }
  get textContent() {
    return this.childNodes.map((n) => n.textContent).join('');
  }
  set textContent(s) {
    for (const n of this.childNodes) n.parentNode = null;
    this.childNodes = [];
    if (s !== '' && s != null) this.append(String(s));
  }
  setAttribute(k, v) {
    this.attrs.set(k, String(v));
  }
  getAttribute(k) {
    return this.attrs.has(k) ? this.attrs.get(k) : null;
  }
  hasAttribute(k) {
    return this.attrs.has(k);
  }
  removeAttribute(k) {
    this.attrs.delete(k);
  }
  toggleAttribute(k, on = !this.attrs.has(k)) {
    if (on) this.attrs.set(k, '');
    else this.attrs.delete(k);
    return on;
  }
  append(...items) {
    for (const i of items) this.insert(i, this.childNodes.length);
  }
  prepend(...items) {
    let at = 0;
    for (const i of items) this.insert(i, at++);
  }
  appendChild(n) {
    this.append(n);
    return n;
  }
  insert(item, at) {
    const n = item && typeof item === 'object' ? item : new Text(item);
    n.parentNode?.removeChild?.(n);
    this.childNodes.splice(Math.min(at, this.childNodes.length), 0, n);
    n.parentNode = this;
    changed(this);
  }
  removeChild(n) {
    const i = this.childNodes.indexOf(n);
    if (i >= 0) {
      this.childNodes.splice(i, 1);
      n.parentNode = null;
      changed(this);
    }
    return n;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
  replaceChildren(...items) {
    for (const n of this.childNodes) n.parentNode = null;
    this.childNodes = [];
    this.append(...items);
    changed(this);
  }
  replaceWith(...items) {
    const p = this.parentNode;
    if (!p) return;
    const at = p.childNodes.indexOf(this);
    this.remove();
    items.forEach((x, i) => p.insert(x, at + i));
  }
  after(...items) {
    const p = this.parentNode,
      at = p.childNodes.indexOf(this) + 1;
    items.forEach((x, i) => p.insert(x, at + i));
  }
  contains(n) {
    for (let c = n; c; c = c.parentNode) if (c === this) return true;
    return false;
  }
  addEventListener(k, fn) {
    if (!this.events.has(k)) this.events.set(k, new Set());
    this.events.get(k).add(fn);
  }
  removeEventListener(k, fn) {
    this.events.get(k)?.delete(fn);
  }
  dispatch(type, init = {}) {
    const ev = {
      type,
      target: this,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {
        this.stopped = true;
      },
      ...init,
    };
    const bubbles = type !== 'toggle' && type !== 'focus';
    for (const n of bubbles ? chain(this) : [this]) {
      if (ev.stopped) break;
      ev.currentTarget = n;
      for (const fn of [...(n.events?.get(type) || [])]) fn.call(n, ev);
    }
    return ev;
  }
  click() {
    const ev = this.dispatch('click', { detail: 1 });
    const s = this.closest('summary');
    if (s && s.parentElement?.localName === 'details' && !ev.defaultPrevented)
      s.parentElement.open = !s.parentElement.open;
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
  blur() {
    this.ownerDocument.activeElement = null;
  }
  scrollIntoView() {}
  getBoundingClientRect() {
    return { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 };
  }
  getTotalLength() {
    return 60;
  }
  getContext() {
    return null;
  }
  matches(sel) {
    return sel.split(',').some((s) => matchOne(this, s.trim()));
  }
  closest(sel) {
    return chain(this).find((n) => n.nodeType === 1 && n.matches(sel)) || null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => {
      for (const c of n.children) {
        if (c.matches(sel)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) {
    const walk = (n) => {
      for (const c of n.children) {
        if (c.matches(sel)) return c;
        const d = walk(c);
        if (d) return d;
      }
      return null;
    };
    return walk(this);
  }
}
function simple(el, s) {
  const parts = s.match(/^[a-z*][\w-]*|#[\w-]+|\.[\w-]+|\[[^\]]+\]/gi) || [];
  if (parts.join('') !== s) throw new Error('selector not known to the stub: ' + s);
  return parts.every((p) => {
    if (p[0] === '#') return el.id === p.slice(1);
    if (p[0] === '.') return el.classList.contains(p.slice(1));
    if (p[0] === '[') {
      const [, k, op, v] = /^\[([\w-]+)(?:([\^$*]?=)["']?([^"'\]]*)["']?)?\]$/.exec(p) || [];
      const has = el.getAttribute(k);
      if (has == null) return false;
      return (
        !op ||
        (op === '='
          ? has === v
          : op === '^='
            ? has.startsWith(v)
            : op === '$='
              ? has.endsWith(v)
              : has.includes(v))
      );
    }
    return p === '*' || el.localName === p.toLowerCase();
  });
}
function matchOne(el, sel) {
  const steps = sel.replace(/\s*>\s*/g, ' > ').split(/\s+/);
  const go = (n, i) => {
    if (steps[i] === ':scope') return true;
    if (!simple(n, steps[i])) return false;
    if (i === 0) return true;
    if (steps[i - 1] === '>')
      return steps[i - 2] === ':scope' ? true : !!n.parentElement && go(n.parentElement, i - 2);
    for (let p = n.parentElement; p; p = p.parentElement) if (go(p, i - 1)) return true;
    return false;
  };
  return go(el, steps.length - 1);
}
export function makeDocument() {
  const doc = new Element('#document', null);
  doc.ownerDocument = doc;
  doc.nodeType = 9;
  doc.createElement = (t) => new Element(t, doc);
  doc.createElementNS = (_, t) => new Element(t, doc);
  doc.createTextNode = (s) => new Text(s);
  doc.documentElement = doc.createElement('html');
  doc.append(doc.documentElement);
  doc.head = doc.createElement('head');
  doc.body = doc.createElement('body');
  doc.documentElement.append(doc.head, doc.body);
  doc.activeElement = doc.body;
  doc.hidden = false;
  doc.getElementById = (id) => doc.querySelector('#' + id);
  return doc;
}
