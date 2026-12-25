/* global document, window, localStorage, parent, addEventListener, Blob, URL, navigator, DESK */
/* The review desk. DESK comes from the build: every text of every entry as drafted, and the decisions already in the repository. */
import { decide, latest, rewritable } from './review.mjs';

const $ = (s, at = document) => at.querySelector(s);
const KEY = 'bunki.review.v1';
const framed = parent !== window;
const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
const button = (text, act, cls = '') => {
  const b = el('button', text, cls);
  b.type = 'button';
  b.addEventListener('click', act);
  return b;
};
const JA = /[぀-ヿ㐀-鿿]+(?:[぀-ヿ㐀-鿿　-〿／]+)*/gu;
/** Text with its Japanese runs in the Japanese type; [漢字|かんじ] shows as 漢字. Always set as text, never as markup. */
const put = (e, text) => {
  const plain = text.replace(/\[([^|\]]+)\|[^\]]+\]/gu, '$1');
  let at = 0;
  for (const m of plain.matchAll(JA)) {
    e.append(plain.slice(at, m.index));
    const s = el('span', m[0], 'jp');
    s.lang = 'ja';
    e.append(s);
    at = m.index + m[0].length;
  }
  e.append(plain.slice(at));
  return e;
};
const words = (t) => t.match(/[A-Za-z0-9’'-]+|\s+|[\s\S]/gu) ?? [];
/** The difference between two texts, word by word in English and letter by letter in Japanese. */
export function changes(a, b) {
  const [x, y] = [words(a), words(b)];
  const t = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  const add = (k, c) => (out.at(-1)?.[0] === k ? (out.at(-1)[1] += c) : out.push([k, c]));
  let [i, j] = [0, 0];
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) {
      add('same', x[i]);
      i += 1;
      j += 1;
    } else if (i < x.length && (j >= y.length || t[i + 1][j] >= t[i][j + 1])) add('del', x[i++]);
    else add('ins', y[j++]);
  }
  return out;
}
const diff = (a, b) => {
  const p = el('p', '', 'diff');
  for (const [k, t] of changes(a, b)) p.append(k === 'same' ? t : el(k, t));
  return p;
};

const store = {
  read() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) ?? { by: '', rows: [] };
    } catch {
      return store.memory;
    }
  },
  memory: { by: '', rows: [] },
  write(s) {
    store.memory = s;
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
      return true;
    } catch {
      return framed;
    }
  },
};
let mine = store.read();
let shared = [];
let slug = Object.keys(DESK).find((k) => DESK[k].items);
let show = 'todo';
let at = 0;

const uid = (r) => `${r.slug}|${r.id}|${r.at}|${r.by}`;
const rows = () => {
  const all = new Map();
  for (const r of [...DESK[slug].reviews.map((q) => ({ ...q, slug })), ...shared, ...mine.rows]) if (r.slug === slug) all.set(uid(r), r);
  return [...all.values()];
};
/** Every text as it stands after the decisions, with the part of the entry it belongs to. */
const state = () => {
  const last = latest(rows());
  return DESK[slug].items.map((it) => {
    const texts = it.ids.map((id) => {
      const draft = DESK[slug].claims[id];
      return { id, draft, now: decide(draft, last[id]), last: last[id] };
    });
    const main = texts.filter((q) => q.draft.source_type === 'ai_draft');
    const has = (f) => texts.some(f);
    const kind = has((q) => q.now.source_type === 'community_flagged') ? 'asked' : has((q) => q.now.review?.stale && !q.now.review.locked) ? 'changed' : main.length === 0 ? 'source' : main.every((q) => q.now.review) ? 'done' : 'todo';
    return { ...it, texts, kind };
  });
};
const FILTERS = { todo: 'To check', changed: 'Changed since', asked: 'Questioned', done: 'Checked', source: 'From a source' };

const save = (list) => {
  mine = { ...mine, rows: [...mine.rows, ...list] };
  const ok = store.write(mine);
  if (framed) for (const r of list) parent.postMessage({ bunki: 'save', kind: 'review', id: uid(r), row: r }, '*');
  $('#said').textContent = ok ? '' : 'This browser cannot keep your decisions. Download them before you close the page.';
  draw();
};
const decisive = (texts, action, over = {}) => {
  if (!mine.by) {
    $('#by').focus();
    $('#said').textContent = 'Write your name first, so people can see who checked it.';
    return;
  }
  const now = new Date().toISOString();
  save(texts.map((q) => ({ slug, id: q.id, action, text: over.text ?? q.now.text, by: mine.by, at: now, note: over.note ?? null, base: q.draft.base })));
};

const card = (it) => {
  const li = el('li', '', `item ${it.kind}`);
  const open = it.texts.filter((q) => q.draft.source_type === 'ai_draft');
  const target = open.length ? open : it.texts;
  const head = el('p', '', 'field');
  head.append(put(el('span'), it.title));
  const who = target.find((q) => q.now.review)?.now.review;
  if (who) head.append(el('em', `${who.locked ? 'Locked' : who.action === 'edit' ? 'Rewritten' : 'Approved'} by ${who.by}, ${who.at.slice(0, 10)}`));
  li.append(head);
  for (const q of it.texts) {
    const p = put(el('p', '', /[a-z]{3}/u.test(q.now.text) ? 'text' : 'text ja'), q.now.text);
    li.append(p);
    const src = el('p', '', 'src');
    src.append(q.draft.source_type === 'ai_draft' ? `AI draft${q.draft.reviewer_note ? `. ${q.draft.reviewer_note}` : ''}` : `${DESK.sources[q.draft.source]}, ${q.draft.license}${q.draft.reviewer_note ? `. ${q.draft.reviewer_note}` : ''}`);
    if (/^https:\/\//u.test(q.draft.url ?? '')) {
      const a = el('a', 'Open the source');
      a.href = q.draft.url;
      a.target = '_blank';
      a.rel = 'noopener';
      src.append(' ', a);
    }
    li.append(src);
    if (q.now.source_type === 'community_flagged') li.append(put(el('p', '', 'why'), `${q.last.by} asks: ${q.now.reviewer_note}`));
    if (q.now.review && q.now.draft && !q.now.review.stale) li.append(el('p', `The draft before ${q.now.review.by} changed it, and the change:`, 'src'), diff(q.now.draft, q.now.text));
    if (q.now.review?.stale && !q.now.review.locked && q.now.draft) {
      li.append(el('p', `The draft has changed since ${q.now.review.by} looked. Their text is still the one readers see. The new draft would change it like this:`, 'src'), diff(q.now.text, q.now.draft));
      const two = el('div', '', 'acts');
      two.append(button(`Keep ${q.now.review.by}’s text`, () => decisive([q], 'approve')), button('Use the new draft', () => decisive([q], 'approve', { text: q.now.draft })));
      li.append(two);
    }
  }
  if (it.beside) li.append(put(el('p', '', 'beside'), it.beside));
  const acts = el('div', '', 'acts');
  const form = el('form');
  form.hidden = true;
  const ask = (label, action, start, go) => {
    form.hidden = false;
    acts.hidden = true;
    const box = el('textarea');
    box.value = start;
    box.rows = 3;
    box.maxLength = action === 'edit' ? 2000 : 600;
    box.setAttribute('aria-label', label);
    const note = el('input');
    note.placeholder = 'Why? (optional, shown with the text)';
    note.maxLength = 600;
    note.setAttribute('aria-label', 'Why?');
    const view = el('div');
    const live = () => view.replaceChildren(...(action === 'edit' && box.value !== start ? [diff(start, box.value)] : []));
    box.addEventListener('input', live);
    const yes = el('button', go, 'main');
    form.replaceChildren(el('label', label), box, view, ...(action === 'edit' ? [note] : []), yes, button('Cancel', () => {
      form.hidden = true;
      acts.hidden = false;
    }));
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!box.value.trim()) return;
      if (action === 'edit') decisive([edited], 'edit', { text: box.value.trim(), note: note.value.trim() || null });
      else decisive([target.at(-1)], 'flag', { note: box.value.trim() });
    };
    box.focus();
  };
  const edited = target.filter((q) => rewritable(q.draft)).at(-1);
  if (it.kind !== 'done' && it.kind !== 'source') acts.append(button('Approve', () => decisive(target, 'approve'), 'main'));
  if (it.kind === 'done' && !who?.locked) acts.append(button('Lock', () => decisive(target, 'lock')));
  if (it.kind === 'todo') acts.append(button('Approve and lock', () => decisive(target, 'lock')));
  if (edited) acts.append(button('Rewrite', () => ask(it.texts.length > 1 ? 'The English' : 'The text', 'edit', edited.now.text, 'Save my text')));
  acts.append(button('Question it', () => ask(edited ? 'What is wrong with it?' : 'What is wrong with it? A Japanese line needs new readings and a new recording, so write the line you would use.', 'flag', '', 'Send the question')));
  if (target.some((q) => q.last && q.last.action !== 'reopen')) acts.append(button('Undo', () => decisive(target.filter((q) => q.last), 'reopen')));
  li.append(acts, form);
  return li;
};

function draw() {
  const all = state();
  const n = (k) => all.filter((q) => q.kind === k).length;
  $('#words').replaceChildren(...Object.keys(DESK).filter((k) => DESK[k].items).map((k) => {
    const b = button(DESK[k].word, () => {
      slug = k;
      at = 0;
      draw();
    });
    b.lang = 'ja';
    b.setAttribute('aria-pressed', String(k === slug));
    return b;
  }));
  $('#filters').replaceChildren(...Object.entries(FILTERS).map(([k, t]) => {
    const b = button(`${t} ${n(k)}`, () => {
      show = k;
      at = 0;
      draw();
    });
    b.setAttribute('aria-pressed', String(k === show));
    return b;
  }));
  const drafts = all.filter((q) => q.kind !== 'source').length;
  $('#bar i').style.width = `${drafts ? (n('done') / drafts) * 100 : 0}%`;
  $('#far').textContent = `${n('done')} of ${drafts} AI drafts checked for ${DESK[slug].word}.`;
  const list = all.filter((q) => q.kind === show);
  const out = $('#list');
  out.replaceChildren();
  let part = null;
  for (const it of list.slice(0, at + 40)) {
    if (it.part !== part) {
      part = it.part;
      out.append(el('li', part, 'part'));
    }
    out.append(card(it));
  }
  if (list.length > at + 40) {
    const li = el('li');
    li.append(button(`Show ${Math.min(40, list.length - at - 40)} more`, () => {
      at += 40;
      draw();
    }));
    out.append(li);
  }
  if (!list.length) out.append(el('li', show === 'todo' ? 'Nothing left to check here.' : 'Nothing here.', 'none'));
  $('#mine').textContent = mine.rows.length ? `You made ${mine.rows.length} ${mine.rows.length === 1 ? 'decision' : 'decisions'} on this machine.` : 'You have not decided anything yet.';
}

$('#by').value = mine.by;
$('#by').addEventListener('input', (e) => {
  mine = { ...mine, by: e.target.value.trim().slice(0, 60) };
  store.write(mine);
  $('#said').textContent = '';
});
$('#download').addEventListener('click', () => {
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([mine.rows.map((r) => JSON.stringify(r)).join('\n')], { type: 'application/x-ndjson' }));
  a.download = 'bunki-reviews.jsonl';
  a.click();
});
addEventListener('message', (e) => {
  if (e.source !== parent || e.data?.bunki !== 'reviews' || !Array.isArray(e.data.rows)) return;
  shared = e.data.rows.filter((r) => r && DESK[r.slug]?.claims?.[r.id]);
  draw();
});
if (framed) parent.postMessage({ bunki: 'reviews?' }, '*');
draw();
