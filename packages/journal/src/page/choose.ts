import { aheadFor, comeAgain, grey, here, middle, phrases, veil, type Phrase } from '../fade';
import { waiting } from '../record';
import { askedOn, readAs } from '../session';
import { opener, ownLead } from '../steps';
import { passBranches, putRight, rest, sameWords, word, type Choice } from '../tree';
import type { Branch, From, Level, Mend, Taken, Told, Way } from '../types';
import type { Lead } from '../wall';
import { desk, keep, keepPage, mayQuote, now, tell } from './desk';
import { both, el } from './dom';

/**
 * The tree of choices for somebody who is led. The page up to `root` is the trunk; `choices` are
 * the branches there, each with a look at where it leads. One of them stands on the sheet in grey
 * and can be typed along. Only the parts below the sheet are drawn anew when more comes in, so
 * that a word half converted on the sheet is never disturbed.
 */
interface Turn {
  text: string;
  /** the page with the piece on it: as long as it's that, the piece can be taken back */
  whole: string;
  /** how many pieces lay on the page then */
  pieces: number;
  choices: Offer[];
}

/** A choice with the earlier pages that were in the question it answers, or that it's quoted from. */
type Offer = Choice & { from: From[] };

let root = '';
let choices: Offer[] = [];
let shown: Offer | null = null;
let mend: Mend | null = null;
let silent = false;
let hidden = false;
/** a new question is on its way */
let asking = false;
let trail: Turn[] = [];
/** words typed by hand since the last piece was taken: only those can hold a slip */
let typed = false;
const letGo = new Set<string>();
/** Empty lines that were touched to have their English back. */
const looked = new Set<string>();
/** the pieces of earlier days, as they come back today */
let past: Phrase[] = [];
const before = (b: Branch): Phrase | undefined => past.find((p) => sameWords(p, b));
const lessOf = (b: Branch): Taken['less'] => {
  const p = before(b);
  return p?.less === 3 && looked.has(p.ja) ? 2 : (p?.less ?? 0);
};

let area: HTMLTextAreaElement | null = null;
let ghost: HTMLElement | null = null;
let box: HTMLElement | null = null;
let head: HTMLElement | null = null;

/* What's being asked for, by the page it goes on from. */
interface Stream {
  raw: string;
  done: boolean;
  page: string;
  /** the earlier pages that are in the question */
  from: From[];
  stop: AbortController;
  hear: () => void;
}
const streams = new Map<string, Stream>();
let current: Stream | null = null;
const keyOf = (page: string): string => `${desk.lead?.ja ?? ''}\n${page}`;

function ask(page: Told, question: Told | null, used: Told[] = [], byHand = false): Stream {
  const { book } = desk;
  const stop = new AbortController();
  const s: Stream = { raw: '', done: false, page: page.ja, from: [], stop, hear: () => undefined };
  const hear = (soFar: string): void => {
    s.raw = soFar;
    s.hear();
  };
  const sent = tell(
    {
      ...{ kind: 'lead', on: desk.page.id, page, question, used, typed: byHand },
      asked: askedOn(book, desk.page).slice(-12),
      level: book.level,
      weave: waiting(book, now().day)[0]?.point ?? null,
      again: comeAgain(past, desk.page),
      middle: middle(book),
    },
    { signal: stop.signal, hear },
  );
  s.from = sent?.from ?? [];
  void (sent?.raw ?? Promise.resolve(null)).then((end) => {
    s.done = true;
    if (end === null) for (const [k, v] of streams) if (v === s) streams.delete(k);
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

/** The one that stands on the sheet first: of the writer's depth, and with as much to see as there is. */
const first = (): Offer | null => {
  const most = [...choices].sort((a, b) => lessOf(a) - lessOf(b));
  return most.find((c) => c.level === desk.book.level && lessOf(c) < 3) ?? most[0] ?? null;
};

/** A piece of an earlier day is that very piece again, or its open places would be somewhere else. */
function asBefore(c: Offer): Offer {
  const p = before(c);
  return p ? { ...c, ja: p.ja, parts: p.parts, en: p.en, from: [...c.from, ...p.from] } : c;
}

function listen(s: Stream, there: Offer[]): void {
  current = s;
  s.hear = () => {
    if (current !== s) return;
    // once a page that is in the question may not be quoted any more, it's as if nobody had answered
    const raw = mayQuote(s.from) ? s.raw : '';
    const b = passBranches(raw, s.page, s.done);
    if (b.question && b.question.ja !== desk.lead?.ja) pose({ ...b.question, from: s.from });
    if (b.mend && typed && !letGo.has(b.mend.quote + b.mend.better)) mend = b.mend;
    // what already stands there stays where it is, and no column gets longer than three
    const come = b.choices
      .filter((c) => !there.some((x) => sameWords(x, c)))
      .map((c) => asBefore({ ...c, from: s.from }));
    choices = there.map((c) => {
      const same = b.choices.find((x) => sameWords(x, c));
      return same && same.then.length > 0
        ? { ...c, then: same.then, from: [...c.from, ...s.from] }
        : c;
    });
    for (const c of come)
      if (choices.filter((x) => x.level === c.level).length < 3) choices.push(c);
    silent = s.done && raw === '';
    if (s.done && !b.question && asking)
      pose({ ...ownLead(desk.page.asked, desk.book.level), from: [] });
    if (s.done) asking = false;
    if (s.done && choices.length === 0) fallBack();
    const was = shown;
    const stays = choices.find((c) => c.ja === was?.ja);
    // an empty line gives way to the first one that can be read
    shown = stays && lessOf(stays) < 3 ? stays : first();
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
    from: [],
  }));
}

/**
 * A question stands over the page from now on, and the page keeps it with where it comes from: the
 * page itself, and the others. Over a page that was marked meanwhile none is put any more.
 */
function pose({ ja, en, from, ...own }: Told & Pick<Lead, 'en'> & Partial<Lead>): void {
  if (desk.page.care) return;
  const { words } = ownLead(desk.page.asked, desk.book.level);
  desk.lead = { start: '', words, ...own, ja, en, from };
  const { asked, asks = [] } = desk.page;
  const q = { ja, from: [readAs(desk.page), ...from] };
  keepPage({ ...desk.page, asked: [...asked, ja], asks: [...asks, q] });
  head?.replaceChildren(both(ja, en));
}

function grow(page: string, there: Offer[], used: Offer[] = []): void {
  asking = false;
  root = page;
  choices = there;
  shown = first();
  silent = false;
  hidden = false;
  const key = keyOf(page);
  let s = used.length === 0 ? streams.get(key) : undefined;
  if (!s || !mayQuote(s.from)) {
    s = ask(here(desk.page, page), desk.lead, used, typed);
    streams.set(key, s);
  }
  only(s);
  listen(s, there);
}

/**
 * The first question of a page lies ready, so that it's there at once: the one that the last page
 * left, with the pieces that can answer it, or one of our own.
 */
export function beginLead(): void {
  past = phrases(desk.book, now().day);
  let there: Offer[] = [];
  if (!desk.lead || !mayQuote(desk.lead.from)) {
    const { page, book } = desk;
    const first = page.asked.length === 0;
    const left = first && page.text === '' ? aheadFor(book, page) : null;
    const own = first ? opener(book.pages.length, book.level) : ownLead(page.asked, book.level);
    there = (left?.fits ?? []).flatMap((ja) => {
      const p = past.find((x) => x.ja === ja && !x.known);
      return p ? [{ ...p, then: [] }] : [];
    });
    pose({ ...own, from: [], ...(left && { ...left, start: '' }) });
  }
  trail = [];
  mend = null;
  typed = desk.page.text !== '';
  grow(desk.page.text, there);
}

function another(): void {
  root = desk.page.text;
  choices = [];
  shown = null;
  mend = null;
  asking = true;
  head?.replaceChildren(both('考えています……', 'Thinking of another question'));
  const s = ask(here(desk.page, root), null, [], typed);
  streams.set(`?${Date.now()}`, s);
  only(s);
  listen(s, []);
}

export function leaveTree(): void {
  only();
  streams.clear();
  past = [];
  ahead = null;
  window.clearTimeout(pause);
  current = null;
  desk.lead = null;
  choices = [];
  shown = null;
  mend = null;
  trail = [];
  letGo.clear();
  looked.clear();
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

/** Every piece on the page remembers how it came there. */
function put(b: Branch, level: Level, by: Way, written = b.ja): Taken {
  const less = lessOf(b);
  return {
    ...{ ja: b.ja, parts: b.parts, en: b.en, level, less },
    put: written,
    // typed to the end with nothing to go by but the question
    way: by === 'along' && less === 3 ? 'own' : by,
    open: before(b)?.open ?? null,
    points: null,
    cue: before(b)?.cue ?? null,
  };
}

/** What was typed is the beginning of this very piece, which takes it up. Of a word nothing is sure. */
const begins = (c: Choice, text: string): boolean =>
  text.startsWith(root) &&
  rest(c, text.slice(root.length)) !== null &&
  !/[a-zａ-ｚ]$/iu.test(text.slice(root.length));

/**
 * Up the tree by one piece, or by two. `written` is the page when the piece was typed to its end. A
 * piece goes where it was made for, or else behind all that stands on the page by now.
 */
function take(c: Offer, by: Way, and: Branch | null = null, written: string | null = null): void {
  if (!mayQuote(c.from)) return drawTree();
  if (written === null && !begins(c, desk.page.text)) root = desk.page.text;
  const n = desk.page.pieces.length;
  const whole = written ?? root + c.ja;
  const next: Offer[] = c.then.map((p) => ({ ...p, level: c.level, then: [], from: c.from }));
  const pieces = [...desk.page.pieces, put(c, c.level, by, written?.slice(root.length))];
  trail.push({ text: root, whole, choices, pieces: n });
  const text = whole + (and?.ja ?? '');
  if (and) {
    trail.push({ text: whole, whole: text, choices: next, pieces: n + 1 });
    pieces.push(put(and, c.level, by));
  }
  if (c.level !== desk.book.level) keep({ ...desk.book, level: c.level });
  keepPage({ ...desk.page, pieces });
  typed = false;
  mend = null;
  if (written === null) write(text);
  grow(text, and ? [] : next);
}

/** The last piece can be taken back as long as nothing else was written since. */
const canGoBack = (): boolean => trail.at(-1)?.whole === desk.page.text;

function backOne(): void {
  const t = canGoBack() ? trail.pop() : undefined;
  if (!t) return;
  typed = false;
  mend = null;
  keepPage({ ...desk.page, pieces: desk.page.pieces.slice(0, t.pieces) });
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
  if (!shown || !fits(shown))
    // one that can be seen goes before one that can't
    shown = choices.filter(fits).sort((a, b) => lessOf(a) - lessOf(b))[0] ?? shown;
  return shown && fits(shown) ? rest(shown, since) : null;
}

/** Called after every letter. `open` while a word is still being converted. */
export function typedOn(open: boolean): void {
  window.clearTimeout(pause);
  hidden = false;
  const left = match();
  const since = desk.page.text.slice(root.length);
  if (left === '' && since !== '' && shown && !open)
    return take(shown, 'along', null, desk.page.text);
  if (left !== null && since !== '' && shown && ahead !== root + shown.ja) {
    // somebody is typing this one: what follows is fetched meanwhile
    ahead = root + shown.ja;
    const { from } = here(desk.page, ahead);
    if (!streams.has(keyOf(ahead)))
      streams.set(keyOf(ahead), ask({ ja: ahead, from: [...from, ...shown.from] }, desk.lead));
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
  const left = hidden ? null : match();
  if (!end || !left || !shown) return;
  if (e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) {
    e.preventDefault();
    take(shown, 'arrow');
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
  const old = before(p);
  const all = old?.less === 1 ? veil(p.ja, old.open ?? []) : p.ja;
  let at = 0;
  for (const x of p.parts) {
    const read = /\p{Script=Han}/u.test(x.ja) && x.kana !== x.ja;
    const ja = all.slice(at, (at += x.ja.length));
    line.append(read ? el('ruby', {}, ja, el('rt', {}, x.kana)) : ja);
  }
  return line;
}

/** What a choice shows of itself: of one that comes back, less each time. A press gives it whole. */
function face(p: Branch): HTMLElement[] {
  const less = lessOf(p);
  const line = less > 1 ? el('span', { className: 'piece blank' }) : printed(p);
  return [line, el('small', {}, less === 3 ? hint(p) : p.en)];
}

/** Of a piece that comes back without its words: what it says, or at last only what it's for. */
const hint = (p: Branch): string => (lessOf(p) === 3 ? (before(p)?.cue ?? p.en) : p.en);

/** The first touch of an empty line brings its English back, the next one takes all of it. */
const orLook = (p: Branch, go: () => void) => (): void => {
  if (lessOf(p) < 3) return go();
  looked.add(before(p)?.ja ?? p.ja);
  const c = choices.find((x) => x.ja === p.ja);
  if (c) [shown, hidden] = [c, false];
  drawTree();
};

/** A press must not take the cursor off the sheet. */
const press = (go: () => void) => ({
  mousedown: (e: Event): void => e.preventDefault(),
  click: go,
});

let resting = 0;
function card(c: Offer): HTMLElement {
  return el(
    'button',
    {
      className: c === shown && !hidden ? 'choice on' : 'choice',
      on: {
        ...press(orLook(c, () => take(c, 'click'))),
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
    ...face(c),
  );
}

const ROWS: readonly [Level, string, string][] = [
  [1, 'みじかく', 'Short'],
  [2, 'もう少し', 'A little more'],
  [3, 'くわしく', 'In full'],
];

function drawTree(): void {
  if (!ghost || !box || !area) return;
  choices = choices.filter((c) => mayQuote(c.from));
  if (shown && !choices.includes(shown)) shown = first();
  const left = hidden ? null : match();
  const since = desk.page.text.startsWith(root) ? desk.page.text.slice(root.length) : null;
  ghost.replaceChildren(
    el('span', {}, desk.page.text),
    left && shown
      ? el('b', {}, grey({ open: null, less: 0, ...before(shown), ja: shown.ja }, left))
      : '',
    // of a piece that comes back without its words, this says where the sentence is going
    left && shown && since === '' && lessOf(shown) > 1 ? el('i', { lang: 'en' }, hint(shown)) : '',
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
  const then = c && !hidden && left !== null ? c.then : [];
  parts.push(
    el(
      'div',
      { className: 'then' },
      el('small', {}, 'その先 · Where the grey one leads'),
      ...then.map((p) =>
        el(
          'button',
          { className: 'choice', on: press(orLook(p, () => c && take(c, 'click', p))) },
          ...face(p),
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
        { set: { disabled: !canGoBack() }, on: press(backOne) },
        both('ひとつ戻る', 'Back one'),
      ),
      el(
        'button',
        {
          set: { disabled: busy },
          on: press(() => grow(desk.page.text, [], since === '' ? choices : [])),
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
  if (desk.lead && mayQuote(desk.lead.from)) head.append(both(desk.lead.ja, desk.lead.en));
  ghost = el('div', { className: 'ghost', lang: 'ja', attr: { 'aria-hidden': 'true' } });
  box = el('section', { className: 'tree', attr: { 'aria-label': 'What can come next' } });
  drawTree();
  return { head, ghost, box };
}
