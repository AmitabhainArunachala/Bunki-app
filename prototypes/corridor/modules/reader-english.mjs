/**
 * Parallel text belongs to the printed article, never to the learner record.
 * An equivalent spelling is not evidence that two occurrences are interchangeable.
 */
import { articlePointer, publicArticle } from './article-source.mjs';
import { furtherEdition, loadFurtherEnglish } from './further-english.mjs';

const catalog = new WeakMap();
export function registerEnglishEditions(articles) {
  for (const p of articles || []) {
    if (p && typeof p === 'object' && publicArticle(p) && !p.libraryCandidate && !catalog.has(p))
      catalog.set(p, articlePointer(p));
  }
}
const original = p => catalog.has(p) && publicArticle(p) && !p.libraryCandidate &&
  catalog.get(p) === articlePointer(p);
export function hasEnglishEdition(p) {
  return Array.isArray(p?.tokens) && p.tokens.length > 0 && (original(p) || !!furtherEdition(p));
}
// A heading describes a reading. The original title still identifies its source
// in a quotation, voice recording, saved context and translation seal.
export function readingTitle(p, english = false) {
  const h = p?.editorialHeading;
  if (h && h.id === p.id && h.title === p.title && h.titleEn === p.titleEn &&
      typeof h.ja === 'string' && h.ja.trim() && typeof h.en === 'string' && h.en.trim()) {
    return english ? h.en : h.ja;
  }
  return english ? p?.titleEn : p?.title;
}

const encoder = new TextEncoder();
const editionSignature = (p) => JSON.stringify([p.id, p.title, p.text, p.tokens.map(t => [t.s, t.b || '']), p.paras || []]);
async function editionHash(bytes) {
  const result = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(result), x => x.toString(16).padStart(2, '0')).join('');
}
export async function alignEnglish(p, book) {
  if (!original(p) || !hasEnglishEdition(p) || !book || !Object.hasOwn(book, p.id)) return null;
  const row = book[p.id], tokens = p.tokens;
  if (!Array.isArray(row?.lines) || row.lines.length === 0) return null;
  const snapshot = editionSignature(p);
  if (await editionHash(encoder.encode(snapshot)) !== row.seal || tokens !== p.tokens || snapshot !== editionSignature(p)) return null;
  let start = 0;
  const lines = [];
  for (const [i, t] of tokens.entries()) {
    if (!'。！？'.includes(t.s) && i + 1 < tokens.length) continue;
    const pair = row.lines[lines.length];
    if (!Array.isArray(pair) || pair.length !== 2 || pair[0] !== i + 1 || typeof pair[1] !== 'string' || !pair[1].trim()) return null;
    lines.push({ start, end: i + 1, text: pair[1] });
    start = i + 1;
  }
  return lines.length === row.lines.length && original(p) ? issue(p, lines, false) : null;
}

let pending;
async function readEnglish() {
  if (!pending) pending = (async () => {
    const response = await fetch('data/catalog-english.json', { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('Missing edition');
    const bytes = await response.arrayBuffer();
    if (await editionHash(bytes) !== 'ddaaa62ab5be5118f10a54b965aa72a27b604686c4c50e937db633cbac9147f3') throw new Error('Edition changed');
    return JSON.parse(new TextDecoder().decode(bytes));
  })().catch(error => { pending = null; throw error; });
  return pending;
}
export async function loadEnglish(p) {
  if (!hasEnglishEdition(p)) return null;
  if (!original(p)) {
    const lines = await loadFurtherEnglish(p);
    return lines && furtherEdition(p) ? issue(p, lines, true) : null;
  }
  const tokens = p.tokens, book = await readEnglish();
  return p.tokens === tokens ? alignEnglish(p, book) : null;
}

// The translation, source address and printed token stream travel together.
// Store the binding off both the network record and the learner's copy.
const editions = new WeakMap();
function issue(p, lines, extended) {
  for (const line of lines) Object.freeze(line);
  editions.set(lines, { p, tokens: p.tokens, text: editionSignature(p), extended });
  return Object.freeze(lines);
}
const separator = /^[\s。、×…‥!?,・︰―！？”“「」『』〔〕（）()〈〉【】]*$/u;
function translatedRange(p, lines, start, end) {
  // The Japanese reader can attach a closing quote to the following
  // sentence or include a short heading. Only join complete translations
  // inside this range. Never widen a clipped passage to take in a word.
  const hasText = (lo, hi) => {
    for (let i = lo; i < hi; i++) if (!separator.test(p.tokens[i].s)) return true;
    return false;
  };
  if (!hasText(start, end)) return '';
  let value = '';
  for (const row of lines) {
    if (row.start >= end) break;
    if (!row.text || row.end <= start || !hasText(Math.max(start, row.start), Math.min(end, row.end))) continue;
    if (hasText(row.start, start) || hasText(end, row.end)) return '';
    value += (value ? ' ' : '') + row.text;
  }
  return value;
}

export function lineEnglish(p, lines, { passage, start, tokens } = {}) {
  if (!Array.isArray(lines) || !Array.isArray(tokens) || !tokens.length || !hasEnglishEdition(p) ||
      passage !== p.id || !Number.isInteger(start) || start < 0 || start + tokens.length > p.tokens.length) return '';
  if (!tokens.every((t, i) => t.s === p.tokens[start + i].s && t.b === p.tokens[start + i].b)) return '';
  const binding = editions.get(lines);
  if (binding?.p !== p || binding.tokens !== p.tokens || binding.text !== editionSignature(p)) return '';
  const end = start + tokens.length;
  if (binding.extended) return translatedRange(p, lines, start, end);
  return lines.find(l => l.start === start && l.end === end)?.text || '';
}

/** A sentence may run past a paragraph break. Bind at its last printed token.
 * Final quotation marks occasionally form their own short reader segment. */
export function englishByParagraph(lines, paragraphEnds) {
  if (!Array.isArray(lines) || !lines.length || !paragraphEnds.length ||
      paragraphEnds.at(-1) !== lines.at(-1).end ||
      paragraphEnds.some((end, i) => !Number.isInteger(end) || end <= (paragraphEnds[i - 1] ?? 0))) return null;
  let cursor = 0;
  return paragraphEnds.map(end => {
    let value = '';
    while (cursor < lines.length && lines[cursor].end <= end) {
      const { text } = lines[cursor++];
      if (!text) continue;
      value += value && !/^[)”’\]?!.,](?:[)”’\]?!.,]*$|\s)/u.test(text) ? ' ' + text : text;
    }
    return value;
  });
}

// A disclosure belongs to one visit and one exact source range. Reader,
// example lists and individual sentences do not cue one another or a test.
// Keep nothing in the learner record. Leaving a visit makes its slots collectible.
const expanded = new WeakMap();
const ranges = new WeakMap();
function sentenceSlot(owner, p, example) {
  if (!owner || typeof owner !== 'object' || !hasEnglishEdition(p) ||
      example.passage !== p.id || !Number.isInteger(example.start) || !example.tokens?.length) return null;
  let slots = ranges.get(owner);
  if (!slots) ranges.set(owner, slots = new Map());
  const key = JSON.stringify([p.id, example.start, example.tokens.length]);
  if (!slots.has(key)) slots.set(key, {});
  return slots.get(key);
}
function rememberedEnglish(owner, p) {
  const old = owner && expanded.get(owner);
  if (!old) return null;
  if (old.edition === p && hasEnglishEdition(p) && old.tok === p.tokens && old.stamp === editionSignature(p)) return old.data;
  expanded.delete(owner);
  return null;
}
function parallelText(el, text, extra = '') {
  const para = el('p', ('parallel-english ' + extra).trim(), text);
  para.lang = 'en';
  para.dir = 'ltr';
  para.dataset.uiContent = 'learning';
  para.dataset.japaneseLookup = 'off';
  return para;
}

function englishControl(holder, { p, el, tx, mount, after, reader, remembered, owner, available }) {
  const button = el('button', 'english-switch', tx('英訳', 'English'));
  button.type = 'button';
  const message = el('span', 'english-message');
  message.setAttribute('role', 'status');
  message.hidden = true;
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', reader ? tx('段落ごとに英訳を表示', 'English after each paragraph')
    : tx('この文の英訳', 'English for this sentence'));
  if (reader) {
    button.id = 'reader-english';
    button.setAttribute('aria-controls', reader.id);
  }
  holder.append(button, message);
  let active = [], ticket = 0;
  const clear = () => {
    for (const n of active) n.remove();
    active = [];
    message.hidden = true;
    message.textContent = '';
    button.setAttribute('aria-pressed', 'false');
    button.removeAttribute('aria-busy');
  };
  const show = async () => {
    const tok = p?.tokens;
    const mine = ++ticket;
    clear();
    button.setAttribute('aria-busy', 'true');
    try {
      const data = available || await loadEnglish(p);
      if (mine !== ticket || !button.isConnected) return;
      if (!data || p?.tokens !== tok || (!available && !hasEnglishEdition(p))) throw new Error();
      active = mount(data);
      if (!active.length) throw new Error();
      button.setAttribute('aria-pressed', 'true');
      if (owner) expanded.set(owner, { data, tok, stamp: editionSignature(p), edition: p });
    } catch {
      if (mine !== ticket || !button.isConnected) return;
      if (owner) expanded.delete(owner);
      clear();
      message.textContent = tx('この箇所の英訳を確認できません。', 'The translation could not be matched to this text.');
      message.hidden = false;
    } finally {
      if (mine === ticket && button.isConnected) {
        button.removeAttribute('aria-busy');
        after?.();
      }
    }
  };
  button.addEventListener('click', event => {
    event.stopPropagation();
    if (button.hasAttribute('aria-busy') || active.length) {
      ticket++;
      if (owner) expanded.delete(owner);
      clear();
      after?.();
    } else void show();
  });
  if (remembered) {
    // Reconstitute before scroll restoration or an exact occurrence can move.
    active = mount(remembered);
    button.setAttribute('aria-pressed', String(!!active.length));
  }
  return button;
}

export function articleEnglishControl(head, reader, p, { el, tx }) {
  if (!hasEnglishEdition(p)) return;
  const paragraphs = Array.from(reader.querySelectorAll(':scope > [data-reader-prose]'));
  if (!paragraphs.length) return;
  const remembered = rememberedEnglish(p, p);
  const mount = lines => {
    const ends = paragraphs.slice(1).map(q => Number(q.querySelector('.tok[data-index]')?.dataset.index));
    ends.push(p.tokens.length);
    const blocks = englishByParagraph(lines, ends);
    if (!blocks) return [];
    const inserted = [];
    blocks.forEach((text, index) => {
      if (!text) return;
      const node = parallelText(el, text);
      paragraphs[index].after(node);
      inserted.push(node);
    });
    return inserted;
  };
  return englishControl(head, { p, el, tx, mount, reader, remembered, owner: p });
}

export function sentenceEnglish(holder, p, example, { el, tx, after, extra = '', owner = null }) {
  const available = typeof example?.en === 'string' && example.en.trim() || '';
  if (!available && (!hasEnglishEdition(p) || example?.passage !== p.id ||
      !Number.isInteger(example.start) || !example.tokens?.length)) return;
  const wrap = el('div', 'sentence-translation');
  holder.append(wrap);
  const place = data => {
    const value = available || lineEnglish(p, data, example);
    if (!value) return [];
    const node = parallelText(el, value, extra);
    wrap.append(node);
    return [node];
  };
  const slot = available ? null : sentenceSlot(owner, p, example);
  return englishControl(wrap, { p, el, tx, after, mount: place, available,
    owner: slot, remembered: rememberedEnglish(slot, p) });
}
