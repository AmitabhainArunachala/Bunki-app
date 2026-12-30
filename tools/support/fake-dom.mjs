/** A small DOM for tests that run the voice layer's own code without a browser: elements, text, class lists, data
 * attributes, and selectors made of tag, #id, .class, [attribute], :not() and the descendant and child combinators.
 * Anything it does not know throws, so a test never passes on a selector that was silently ignored. */
const DATA = /^data-(.+)$/u;
const camel = (name) => name.replace(/-([a-z])/gu, (_, letter) => letter.toUpperCase());

function splitTop(text, mark) {
  const out = [''];
  let depth = 0;
  for (const ch of text) {
    if ('(['.includes(ch)) depth += 1;
    if (')]'.includes(ch)) depth -= 1;
    if (ch === mark && depth === 0) out.push('');
    else out[out.length - 1] += ch;
  }
  return out.map((part) => part.trim()).filter(Boolean);
}
function matchesCompound(node, compound, scope) {
  let rest = compound;
  const take = (pattern) => {
    const found = pattern.exec(rest);
    if (found) rest = rest.slice(found[0].length);
    return found;
  };
  while (rest) {
    let found;
    if (take(/^\*/u)) continue;
    if (take(/^:scope/u)) {
      if (node !== scope) return false;
    } else if ((found = take(/^:is\(([^()]*(?:\([^()]*\)[^()]*)*)\)/u))) {
      if (!matchesSelector(node, found[1], scope)) return false;
    } else if ((found = take(/^:not\(([^()]*)\)/u))) {
      if (matchesSelector(node, found[1], scope)) return false;
    } else if ((found = take(/^#([\w-]+)/u))) {
      if (node.id !== found[1]) return false;
    } else if ((found = take(/^\.([\w-]+)/u))) {
      if (!node.classList.contains(found[1])) return false;
    } else if ((found = take(/^\[([\w-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/u))) {
      const has = node.getAttribute(found[1]);
      const want = found[2] ?? found[3] ?? found[4];
      if (has === null || (want !== undefined && has !== want)) return false;
    } else if ((found = take(/^[a-z][a-z0-9]*/iu))) {
      if (node.tagName !== found[0].toUpperCase()) return false;
    } else throw new Error(`fake DOM: unknown selector part "${rest}"`);
  }
  return true;
}
function matchesSelector(node, selector, scope = null) {
  return splitTop(selector, ',').some((complex) => {
    const steps = splitTop(complex.replace(/\s*([>+])\s*/gu, ' $1 '), ' ');
    const walk = (at, i) => {
      if (!at || at.nodeType !== 1 || !matchesCompound(at, steps[i], scope)) return false;
      if (i === 0) return true;
      if (steps[i - 1] === '>') return walk(at.parentElement, i - 2);
      if (steps[i - 1] === '+') return walk(at.previousElementSibling, i - 2);
      for (let up = at.parentElement; up; up = up.parentElement) if (walk(up, i - 1)) return true;
      return false;
    };
    return walk(node, steps.length - 1);
  });
}

class Node {
  constructor(nodeType, ownerDocument) {
    this.nodeType = nodeType;
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
    this.childNodes = [];
  }
  get parentElement() {
    return this.parentNode?.nodeType === 1 ? this.parentNode : null;
  }
  get isConnected() {
    const root = this.ownerDocument.documentElement;
    return this === root || !!this.parentNode?.isConnected;
  }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1);
    this.parentNode = null;
  }
  siblingsAt(offset, nodes) {
    const parent = this.parentNode;
    for (const [i, node] of nodes.entries()) {
      node.remove?.();
      parent.insertAt(parent.childNodes.indexOf(this) + offset + (offset ? i : 0), node);
    }
  }
  before(...nodes) {
    this.siblingsAt(0, nodes);
  }
  after(...nodes) {
    this.siblingsAt(1, nodes);
  }
  replaceWith(node) {
    this.before(node);
    this.remove();
  }
}
class Text extends Node {
  constructor(text, doc) {
    super(3, doc);
    this.nodeValue = text;
  }
  get textContent() {
    return this.nodeValue;
  }
}
class Element extends Node {
  constructor(tag, doc) {
    super(1, doc);
    this.tagName = tag.toUpperCase();
    this.id = '';
    this.className = '';
    this.hidden = false;
    this.inert = false;
    this.attributes = new Map();
    this.dataset = {};
    this.listeners = {};
    this.style = { setProperty() {}, removeProperty() {} };
  }
  get classList() {
    const all = () => this.className.split(/\s+/u).filter(Boolean);
    const set = (names) => (this.className = [...new Set(names)].join(' '));
    return {
      contains: (name) => all().includes(name),
      add: (...names) => set([...all(), ...names]),
      remove: (...names) => set(all().filter((name) => !names.includes(name))),
      toggle: (name, on = !all().includes(name)) =>
        on ? set([...all(), name]) : set(all().filter((one) => one !== name)),
    };
  }
  getAttribute(name) {
    if (name === 'id') return this.id || null;
    if (name === 'class') return this.className || null;
    if (name === 'hidden' || name === 'inert') return this[name] ? '' : null;
    const data = DATA.exec(name);
    if (data) return this.dataset[camel(data[1])] ?? null;
    return this.attributes.get(name) ?? null;
  }
  hasAttribute(name) {
    return this.getAttribute(name) !== null;
  }
  setAttribute(name, value) {
    const data = DATA.exec(name);
    if (data) this.dataset[camel(data[1])] = String(value);
    else if (name === 'inert') this.inert = true;
    else this.attributes.set(name, String(value));
  }
  removeAttribute(name) {
    if (name === 'inert') this.inert = false;
    this.attributes.delete(name);
  }
  insertAt(index, node) {
    // a fragment leaves itself behind and hands over what it holds
    if (node.nodeType === 11) {
      for (const [i, child] of [...node.childNodes].entries()) this.insertAt(index + i, child);
      return;
    }
    const child = typeof node === 'string' ? new Text(node, this.ownerDocument) : node;
    child.remove();
    child.parentNode = this;
    this.childNodes.splice(index, 0, child);
  }
  append(...nodes) {
    for (const node of nodes) this.insertAt(this.childNodes.length, node);
  }
  prepend(node) {
    this.insertAt(0, node);
  }
  replaceChild(next, previous) {
    this.insertAt(this.childNodes.indexOf(previous), next);
    previous.remove();
  }
  replaceChildren(...nodes) {
    for (const node of [...this.childNodes]) node.remove();
    this.append(...nodes);
  }
  get children() {
    return this.childNodes.filter((node) => node.nodeType === 1);
  }
  get lastChild() {
    return this.childNodes.at(-1) ?? null;
  }
  beside(step) {
    const row = this.parentElement?.children || [];
    return row[row.indexOf(this) + step] ?? null;
  }
  get previousElementSibling() {
    return this.beside(-1);
  }
  get nextElementSibling() {
    return this.beside(1);
  }
  get textContent() {
    return this.childNodes.map((node) => node.textContent).join('');
  }
  set textContent(text) {
    this.replaceChildren(...(text === '' ? [] : [String(text)]));
  }
  matches(selector) {
    return matchesSelector(this, selector);
  }
  closest(selector) {
    return this.matches(selector) ? this : (this.parentElement?.closest(selector) ?? null);
  }
  contains(node) {
    for (let at = node; at; at = at.parentNode) if (at === this) return true;
    return false;
  }
  querySelectorAll(selector) {
    return this.children.flatMap((child) => [
      ...(matchesSelector(child, selector, this) ? [child] : []),
      ...child.querySelectorAll2(selector, this),
    ]);
  }
  querySelectorAll2(selector, scope) {
    return this.children.flatMap((child) => [
      ...(matchesSelector(child, selector, scope) ? [child] : []),
      ...child.querySelectorAll2(selector, scope),
    ]);
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  addEventListener(type, run) {
    (this.listeners[type] ??= []).push(run);
  }
  dispatch(type, extra = {}) {
    for (const run of this.listeners[type] || [])
      run({ type, target: this, detail: 1, preventDefault() {}, stopPropagation() {}, ...extra });
  }
  click() {
    this.dispatch('click');
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
  blur() {}
  getClientRects() {
    return [];
  }
}

/** A document with an empty body. `html(tag, attributes, ...children)` builds an element of it. */
export function fakeDocument() {
  const doc = { nodeType: 9, hidden: false, listeners: {}, baseURI: 'http://127.0.0.1/' };
  doc.createElement = (tag) => new Element(tag, doc);
  doc.createTextNode = (text) => new Text(text, doc);
  doc.createDocumentFragment = () => Object.assign(new Element('fragment', doc), { nodeType: 11 });
  /** Text nodes only: the one walk the app's prose pass asks for. */
  doc.createTreeWalker = (root) => {
    const inside = (node) =>
      node.childNodes.flatMap((child) => (child.nodeType === 3 ? [child] : inside(child)));
    const texts = inside(root);
    return {
      currentNode: root,
      nextNode() {
        const next = texts.shift() ?? null;
        if (next) this.currentNode = next;
        return next;
      },
    };
  };
  doc.documentElement = doc.createElement('html');
  doc.body = doc.createElement('body');
  doc.documentElement.append(doc.body);
  doc.querySelector = (selector) => doc.documentElement.querySelector(selector);
  doc.querySelectorAll = (selector) => doc.documentElement.querySelectorAll(selector);
  doc.getElementById = (id) => doc.querySelector(`#${id}`);
  doc.addEventListener = (type, run) => (doc.listeners[type] ??= []).push(run);
  const html = (tag, attributes = {}, ...children) => {
    const node = doc.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
      if (name === 'class') node.className = value;
      else if (name === 'id') node.id = value;
      else if (name === 'hidden') node.hidden = value;
      else node.setAttribute(name, value);
    }
    node.append(...children);
    return node;
  };
  /** The app's own `el(tag, class, text)`. */
  const el = (tag, className = '', text = undefined) => {
    const node = doc.createElement(tag);
    node.className = className;
    if (text !== undefined && text !== '') node.append(String(text));
    return node;
  };
  return { doc, html, el };
}
