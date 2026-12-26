import type { Ask } from '../ask';
import { waiting } from '../record';
import { opener, ownLead } from '../steps';
import { passBranches, putRight, rest, sameWords, word, type Choice, type Branch } from '../tree';
import type { Level, Mend } from '../types';
import { desk, keep, keepPage, now } from './desk';
import { both, el } from './dom';
import { follow } from './line';

/**
 * The tree of choices for somebody who is led. The page up to `root` is the trunk; `choices` are
 * the branches there, each with a look at where it leads. One of them stands on the sheet in grey
 * and can be typed along. Only the parts below the sheet are drawn anew when more comes in, so
 * that a word half converted on the sheet is never disturbed.
 */
interface Turn {
  text: string;
  choices: Choice[];
}

let root = '';
let choices: Choice[] = [];
let shown: Choice | null = null;
let mend: Mend | null = null;
let silent = false;
let hidden = false;
/** a new question is on its way */
let asking = false;
let trail: Turn[] = [];
/** words typed by hand since the last piece was taken: only those can hold a slip */
let typed = false;
const letGo = new Set<string>();

let area: HTMLTextAreaElement | null = null;
let ghost: HTMLElement | null = null;
let box: HTMLElement | null = null;
let head: HTMLElement | null = null;

/* What's being asked for, by the page it goes on from. */
interface Stream {
  raw: string;
  done: boolean;
  page: string;
  stop: AbortController;
  hear: () => void;
}
const streams = new Map<string, Stream>();
let current: Stream | null = null;
const keyOf = (page: string): string => `${desk.lead?.ja ?? ''}\n${page}`;

function ask(
  page: string,
  how: { question: string | null; used?: string[]; typed?: boolean },
): Stream {
  const { book } = desk;
  const what: Ask = {
    kind: 'lead',
    page,
    question: how.question,
    asked: desk.page.asked.slice(-12),
    level: book.level,
    weave: waiting(book, now().day)[0]?.point ?? null,
    used: how.used ?? [],
    typed: how.typed ?? false,
  };
  const s: Stream = {
    raw: '',
    done: false,
    page,
    stop: new AbortController(),
    hear: () => undefined,
  };
  void follow(what, s.stop.signal, (soFar) => {
    s.raw = soFar;
    s.hear();
  }).then((whole) => {
    s.done = true;
    if (!whole) for (const [k, v] of streams) if (v === s) streams.delete(k);
    s.hear();
  });
  return s;
}

/** Nobody waits any more for what isn't the page as it stands. */
function only(...keep: (Stream | null)[]): void {
  for (const [k, s] of streams)
    if (!s.done && !keep.includes(s)) {
      s.stop.abort();
      streams.delete(k);
    }
}

const sameLevel = (level: Level): Choice | undefined => choices.find((c) => c.level === level);

function listen(s: Stream, before: Choice[]): void {
  current = s;
  s.hear = () => {
    if (current !== s) return;
    const b = passBranches(s.raw, s.page, s.done);
    if (b.question && b.question.ja !== desk.lead?.ja) setQuestion(b.question);
    if (b.mend && typed && !letGo.has(b.mend.quote + b.mend.better)) mend = b.mend;
    // what already stands there stays where it is, and no column gets longer than three
    const come = b.choices.filter((c) => !before.some((x) => sameWords(x, c)));
    choices = before.map((c) => b.choices.find((x) => sameWords(x, c)) ?? c);
    for (const c of come)
      if (choices.filter((x) => x.level === c.level).length < 3) choices.push(c);
    silent = s.done && s.raw === '';
    if (s.done && !b.question && asking) setQuestion(ownLead(desk.page.asked, desk.book.level));
    if (s.done) asking = false;
    if (s.done && choices.length === 0) fallBack();
    const was = shown;
    shown =
      choices.find((c) => c.ja === was?.ja) ?? sameLevel(desk.book.level) ?? choices[0] ?? null;
    match();
    drawTree();
  };
  s.hear();
}

/** Nobody answers: the words we have ourselves. */
function fallBack(): void {
  const own = desk.lead;
  if (!own) return;
  const start = own.start !== '' && root === '' ? [word(own.start, '', 'begin like this')] : [];
  choices = [...start, ...own.words.map((x) => word(x.ja, x.reading, x.en))].map((p) => ({
    ...p,
    level: 1 as const,
    then: [],
  }));
}

function setQuestion(q: { ja: string; en: string }): void {
  desk.lead = { ...q, start: '', words: ownLead(desk.page.asked, desk.book.level).words };
  keepPage({ ...desk.page, asked: [...desk.page.asked, q.ja] });
  head?.replaceChildren(both(q.ja, q.en));
}

function grow(page: string, before: Choice[], used: string[] = []): void {
  asking = false;
  root = page;
  choices = before;
  shown = before[0] ?? null;
  silent = false;
  hidden = false;
  const key = keyOf(page);
  let s = used.length === 0 ? streams.get(key) : undefined;
  if (!s) {
    s = ask(page, { question: desk.lead?.ja ?? null, used, typed });
    streams.set(key, s);
  }
  only(s);
  listen(s, before);
}

/** The first question of a page is our own, so that it's there at once. */
export function beginLead(): void {
  if (!desk.lead) {
    desk.lead =
      desk.page.asked.length === 0
        ? opener(desk.book.pages.length, desk.book.level)
        : { ...ownLead(desk.page.asked, desk.book.level) };
    keepPage({ ...desk.page, asked: [...desk.page.asked, desk.lead.ja] });
  }
  head?.replaceChildren(both(desk.lead.ja, desk.lead.en));
  trail = [];
  mend = null;
  typed = desk.page.text !== '';
  grow(desk.page.text, []);
}

function another(): void {
  root = desk.page.text;
  choices = [];
  shown = null;
  mend = null;
  asking = true;
  head?.replaceChildren(both('考えています……', 'Thinking of another question'));
  const s = ask(root, { question: null, typed });
  streams.set(`?${Date.now()}`, s);
  only(s);
  listen(s, []);
}

export function leaveTree(): void {
  only();
  window.clearTimeout(pause);
  current = null;
  desk.lead = null;
  choices = [];
  shown = null;
  mend = null;
  trail = [];
  letGo.clear();
}

/* Going up the tree, and back. */

function write(text: string): void {
  keepPage({ ...desk.page, text });
  if (area) area.value = text;
  // on a phone the keyboard would cover the choices
  if (area && window.matchMedia('(hover: hover)').matches) {
    area.focus({ preventScroll: true });
    area.setSelectionRange(text.length, text.length);
  }
  changed();
}

let changed = (): void => undefined;

function take(c: Choice, and: Branch | null = null, written: string | null = null): void {
  trail.push({ text: root, choices });
  if (c.level !== desk.book.level) keep({ ...desk.book, level: c.level });
  const whole = root + c.ja;
  const next: Choice[] = (and ? [] : c.then).map((p) => ({ ...p, level: c.level, then: [] }));
  if (and)
    trail.push({ text: whole, choices: c.then.map((p) => ({ ...p, level: c.level, then: [] })) });
  typed = false;
  mend = null;
  const text = and ? whole + and.ja : (written ?? whole);
  if (written === null) write(text);
  grow(text, next);
}

function backOne(): void {
  const t = trail.pop();
  if (!t) return;
  typed = false;
  mend = null;
  write(t.text);
  grow(t.text, t.choices);
}

function takeMend(m: Mend): void {
  const done = putRight(desk.page.text, m);
  mend = null;
  letGo.add(m.quote + m.better);
  if (!done) return drawTree();
  keepPage({ ...desk.page, mends: [...desk.page.mends, m] });
  write(done.text);
  typed = false;
  grow(done.text, []);
}

/* Typing along. */

let pause = 0;
let ahead: string | null = null;

/** The piece that fits what was typed since the root, if there is one. */
function match(): string | null {
  const text = desk.page.text;
  if (!text.startsWith(root)) return null;
  const since = text.slice(root.length);
  const fits = (c: Choice): boolean => rest(c, since) !== null;
  if (since === '') return shown?.ja ?? null;
  if (!shown || !fits(shown)) shown = choices.find(fits) ?? shown;
  return shown && fits(shown) ? rest(shown, since) : null;
}

/** Called after every letter. `open` while a word is still being converted. */
export function typedOn(open: boolean): void {
  window.clearTimeout(pause);
  hidden = false;
  const left = match();
  const since = desk.page.text.slice(root.length);
  if (left === '' && since !== '' && shown && !open) return take(shown, null, desk.page.text);
  if (left !== null && since !== '' && shown && ahead !== root + shown.ja) {
    // somebody is typing this one: what follows is fetched meanwhile
    ahead = root + shown.ja;
    if (!streams.has(keyOf(ahead)))
      streams.set(keyOf(ahead), ask(ahead, { question: desk.lead?.ja ?? null }));
  }
  if (left === null) {
    typed = true;
    if (!open) pause = window.setTimeout(() => grow(desk.page.text, []), 900);
  }
  drawTree();
}

function key(e: KeyboardEvent): void {
  if (e.isComposing || e.keyCode === 229 || !area || e.metaKey || e.ctrlKey || e.altKey) return;
  const end = area.selectionStart === area.value.length && area.selectionEnd === area.value.length;
  const grey = !hidden && match();
  if (!end || !grey || !shown) return;
  if (e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) {
    e.preventDefault();
    take(shown);
  } else if (e.key === 'ArrowDown') {
    const since = desk.page.text.slice(root.length);
    const fit = choices.filter((c) => rest(c, since) !== null);
    shown = fit[(fit.indexOf(shown) + 1) % fit.length] ?? shown;
    e.preventDefault();
    drawTree();
  } else if (e.key === 'Escape') {
    hidden = true;
    drawTree();
  }
}

/* Drawing. */

function printed(p: Branch): HTMLElement {
  const line = el('span', { className: 'piece', lang: 'ja' });
  for (const x of p.parts)
    line.append(
      /\p{Script=Han}/u.test(x.ja) && x.kana !== x.ja
        ? el('ruby', {}, x.ja, el('rt', {}, x.kana))
        : x.ja,
    );
  return line;
}

/** A press must not take the cursor off the sheet. */
const press = (go: () => void) => ({
  mousedown: (e: Event): void => e.preventDefault(),
  click: go,
});

let resting = 0;
function card(c: Choice): HTMLElement {
  return el(
    'button',
    {
      className: c === shown && !hidden ? 'choice on' : 'choice',
      on: {
        ...press(() => take(c)),
        // the mouse has to rest on it, so that it can cross others on its way down
        mouseenter: () => {
          window.clearTimeout(resting);
          resting = window.setTimeout(() => {
            if (!choices.includes(c) || desk.page.text !== root) return;
            shown = c;
            hidden = false;
            drawTree();
          }, 220);
        },
        mouseleave: () => window.clearTimeout(resting),
      },
    },
    printed(c),
    el('small', {}, c.en),
  );
}

const ROWS: readonly [Level, string, string][] = [
  [1, 'みじかく', 'Short'],
  [2, 'もう少し', 'A little more'],
  [3, 'くわしく', 'In full'],
];

function drawTree(): void {
  if (!ghost || !box || !area) return;
  const grey = hidden ? null : match();
  const since = desk.page.text.startsWith(root) ? desk.page.text.slice(root.length) : null;
  ghost.replaceChildren(
    el('span', {}, desk.page.text),
    grey ? el('b', {}, grey) : '',
    // a line that ends in a line break needs a letter to have its height
    '\u200b',
  );
  const busy = current !== null && !current.done;
  const parts: (Node | null)[] = [];
  if (mend && desk.page.text.includes(mend.quote)) {
    const m = mend;
    parts.push(
      el(
        'div',
        { className: 'mend' },
        el(
          'button',
          { on: press(() => takeMend(m)) },
          el('small', {}, 'もしかして · Did you mean'),
          el('span', { lang: 'ja' }, el('s', {}, m.quote), ' → ', el('b', {}, m.better)),
          el('small', {}, m.why),
        ),
        el(
          'button',
          {
            className: 'leave',
            on: press(() => {
              letGo.add(m.quote + m.better);
              mend = null;
              drawTree();
            }),
          },
          both('このままで', 'Leave it'),
        ),
      ),
    );
  }
  parts.push(
    el(
      'div',
      { className: 'levels' },
      ...ROWS.map(([level, ja, en]) => {
        const here = choices.filter((c) => c.level === level);
        const gaps = busy ? Math.max(0, 3 - here.length) : 0;
        return el(
          'div',
          { attr: { role: 'group', 'aria-label': en } },
          el('h3', {}, both(ja, en)),
          ...here.map(card),
          ...Array.from({ length: gaps }, () => el('i', { className: 'coming' })),
        );
      }),
    ),
  );
  const c = shown;
  const then = c && !hidden && grey !== null ? c.then : [];
  parts.push(
    el(
      'div',
      { className: 'then' },
      el('small', {}, 'その先 · Where the grey one leads'),
      ...then.map((p) =>
        el(
          'button',
          { className: 'choice', on: press(() => c && take(c, p)) },
          printed(p),
          el('small', {}, p.en),
        ),
      ),
    ),
  );
  if (silent)
    parts.push(
      el(
        'p',
        { className: 'soft' },
        both('いまは返事がありません。', 'No answer right now. Write on, your page is safe.'),
      ),
    );
  parts.push(
    el(
      'div',
      { className: 'turns' },
      el(
        'button',
        { set: { disabled: trail.length === 0 }, on: press(backOne) },
        both('ひとつ戻る', 'Back one'),
      ),
      el(
        'button',
        {
          set: { disabled: busy },
          on: press(() => grow(desk.page.text, [], since === '' ? choices.map((x) => x.ja) : [])),
        },
        both('ほかの案', 'Other choices'),
      ),
      el('button', { className: 'go', on: press(another) }, both('別の質問', 'Another question')),
    ),
  );
  box.replaceChildren(...parts.filter((n) => n !== null));
}

export interface Led {
  head: HTMLElement;
  ghost: HTMLElement;
  box: HTMLElement;
}

/** Hangs the tree on a sheet. The sheet stays the writer's: it can be written on at any moment. */
export function hang(sheet: HTMLTextAreaElement, after: () => void): Led {
  area = sheet;
  changed = after;
  sheet.addEventListener('keydown', key);
  sheet.addEventListener('compositionend', () => window.setTimeout(() => typedOn(false)));
  sheet.setAttribute('aria-describedby', 'along');
  head = el('p', { className: 'ask', attr: { 'aria-live': 'polite' } });
  if (desk.lead) head.append(both(desk.lead.ja, desk.lead.en));
  ghost = el('div', { className: 'ghost', lang: 'ja', attr: { 'aria-hidden': 'true' } });
  box = el('section', { className: 'tree', attr: { 'aria-label': 'What can come next' } });
  drawTree();
  return { head, ghost, box };
}
