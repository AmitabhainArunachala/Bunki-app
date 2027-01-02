import { noteAdviceGiven } from '../advice';
import { leaveHalf, notedOn, noteWritten, sayHow } from '../came';
import { aheadFor, aheadOf, closed, ending, here } from '../fade';
import { named } from '../points';
import * as r from '../record';
import * as s from '../session';
import { KEY, parse } from '../store';
import type { Encounter, Look, Page, Reply, Told } from '../types';
import { pass, passClose, passVerdict } from '../wall';
import {
  changedDrafts,
  clock,
  afterImport,
  listenForRestores,
  RESTORE,
  desk,
  draw,
  isKept,
  isLed,
  justRestored,
  keep,
  keepPage,
  leave,
  mayQuote,
  moveOn,
  newer,
  now,
  opening,
  pageOf,
  painted,
  receiveBook,
  saved,
  shelf,
  tell,
  trial,
} from './desk';
import { beforeAction, both, el } from './dom';
import { otherPages, showDrafts } from './drafts';
import { begin, drillCard, leavePractice, offer } from './drill';
import { beginLead, hang, leaveTree, typedOn } from './choose';
import { adviceCard, besideBlock, isDone, leaveLesson, ownLinesBlock } from './coach';
import { ways } from './lead';
import { fetchCopy, helper } from './line';
import { dayInWords, placeInEnglish, ROAD } from './stations';

const sat = Date.now();
/** the mended words are covered, so that the sentence comes out of the learner's own head */
let hiding = false;
/** Replies and editor events belong to the book that was on screen when they started. */
let edition = 0;
let draftPage: () => Page | null = () => null;

const picture = document.querySelector<HTMLElement>('#picture')!;
const sheet = document.querySelector<HTMLElement>('#sheet')!;

const newId = (): string =>
  `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;

function drawPicture(shown: Page): void {
  const here = ROAD[shown.station] ?? ROAD[0]!;
  const road = el('ol', { className: 'road', attr: { 'aria-label': 'The road so far' } });
  ROAD.forEach((st, i) => {
    const there = [...desk.book.pages].reverse().find((p) => p.station === i && p.text !== '');
    const now = i === shown.station;
    road.append(
      el(
        'li',
        { className: `${there ? 'walked' : ''} ${now ? 'here' : ''}` },
        el(
          'button',
          {
            title: st.name,
            set: { disabled: !there && i !== desk.page.station },
            attr: { 'aria-label': st.en, ...(now ? { 'aria-current': 'step' } : {}) },
            on: { click: () => turnTo(there ?? desk.page) },
          },
          el('i'),
        ),
      ),
    );
  });
  picture.replaceChildren(
    el('img', {
      set: { src: `img/${here.picture}.webp`, alt: `${here.name}, a print by Hiroshige` },
    }),
    el(
      'p',
      { className: 'place', lang: 'ja' },
      el('b', {}, here.name),
      el('span', {}, dayInWords(shown.day)),
      el('small', { lang: 'en' }, placeInEnglish(here, shown.day)),
    ),
    road,
  );
}

function turnTo(p: Page): void {
  // the road may have been drawn before a mark came: what is read is the page as the book has it now
  desk.reading = p.id === desk.page.id ? null : (pageOf(p.id) ?? p);
  desk.chosen = null;
  told = null;
  draw();
}

const count = (n: number): string => ['', 'ひとつ', 'ふたつ', 'みっつ'][n] ?? `${n}つ`;
const things = (n: number): string =>
  n === 1 ? 'One thing' : `${['', '', 'Two', 'Three'][n] ?? n} things`;

/** Where you are, what comes next, and one line that says what happens here. */
function path(step: Page['step']): HTMLElement {
  const p = desk.page;
  const n = p.care ? 0 : p.looks.length;
  const at = { writing: 0, looking: 1, done: 2 }[step];
  const says = [
    desk.drill
      ? both(
          'まず、ひとつだけ。それから書きます。',
          'First, one thing that has come back. Then you write.',
        )
      : !helper.here
        ? both(
            'ここでは、書いて残すところまで。',
            'You write, and your page stays here on this device. The choices, looking together and tomorrow’s question need the journal’s helper on the Mac, and it isn’t answering here.',
          )
        : isLed()
          ? both(
              'うすい字をなぞるか、下からひとつ選びます。',
              'Pick what comes next. Each choice opens the ones after it, and you can write something else at any time.',
            )
          : both(
              '書いているあいだは、何も直しません。',
              'Nothing is corrected while you write. A word that won’t come can stay in English.',
            ),
    n === 0
      ? both('読みました。', 'Read.')
      : both(
          `${count(n)}だけ見ます。まず、自分で。`,
          `${things(n)} to look at. Try each one yourself first.`,
        ),
    n === 0
      ? both('今日のページは、ここにあります。', 'Today’s page is written and kept.')
      : both(
          '今日の点は、形を変えて、また来ます。',
          'What you looked at comes back another day, each time in another form.',
        ),
  ][at];
  const names: [string, string][] = [
    ['書く', 'Write'],
    ['いっしょに見る', 'Look together'],
    ['また会う', 'Meet it again'],
  ];
  const skipped = (i: number): boolean => i === 1 && !helper.here && step !== 'looking';
  return el(
    'nav',
    { className: 'path', attr: { 'aria-label': 'Three steps' } },
    el(
      'ol',
      {},
      ...names.map(([ja, en], i) =>
        el(
          'li',
          {
            className: skipped(i) ? 'skipped' : i < at ? 'past' : i === at ? 'here' : '',
            attr: i === at ? { 'aria-current': 'step' } : {},
          },
          both(ja, en),
        ),
      ),
    ),
    el('p', {}, says ?? null),
  );
}

function habitLine(): HTMLElement {
  const h = desk.book.habit;
  if (!h) return habitForm();
  const line = el(
    'button',
    { className: 'habit', on: { click: () => line.replaceWith(habitForm()) } },
    both(`${h.when}、${h.where}で、${h.minutes}分`, 'Your time and place. Touch to change it.'),
  );
  return line;
}

function habitForm(): HTMLElement {
  const h = desk.book.habit;
  const when = el('input', {
    set: { value: h?.when ?? '', placeholder: '朝のコーヒーのあと', maxLength: 40 },
  });
  const where = el('input', {
    set: { value: h?.where ?? '', placeholder: '台所のテーブル', maxLength: 40 },
  });
  const minutes = el('div', {
    className: 'minutes',
    attr: { role: 'radiogroup', 'aria-label': 'How long' },
  });
  for (const n of [5, 10, 30])
    minutes.append(
      el(
        'label',
        {},
        el('input', {
          set: {
            type: 'radio',
            name: 'minutes',
            value: String(n),
            checked: n === (h?.minutes ?? 10),
          },
        }),
        `${n}分`,
      ),
    );
  return el(
    'form',
    {
      className: 'when',
      on: {
        submit: (e) => {
          e.preventDefault();
          const on = minutes.querySelector<HTMLInputElement>('input:checked');
          keep(
            s.settle(desk.book, {
              when: when.value.trim() || when.placeholder,
              where: where.value.trim() || where.placeholder,
              minutes: Number(on?.value ?? 10),
            }),
          );
          draw();
        },
      },
    },
    el(
      'h2',
      {},
      both('次は、いつ、どこで。', 'The same time and place make it easier to come back.'),
    ),
    el('label', {}, both('いつ', 'When, after what?'), when),
    el('label', {}, both('どこで', 'Where?'), where),
    minutes,
    el('button', { className: 'small' }, both('決める', 'That’s my time')),
  );
}

function drawWriting(): (Node | null)[] {
  const opened = edition;
  const { page, busy } = desk;
  const area = el('textarea', {
    id: 'page',
    lang: 'ja',
    attr: { 'aria-label': 'Your page', spellcheck: 'false', autocapitalize: 'off' },
    set: { value: page.text, maxLength: 6000 },
  });
  const back = drillCard();
  const led = isLed() && !back && busy !== 'look';
  if (!led) area.placeholder = '今日は……';
  const grow = (): void => {
    if (led) return; // the grey words behind the sheet give it its height
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight}px`;
  };
  const go = el(
    'button',
    { className: 'seal', on: { click: () => void lookTogether() } },
    both(
      busy === 'look' ? '読んでいます……' : '書けた。いっしょに見る',
      busy === 'look' ? 'Reading your page' : 'I’ve written it. Look together',
    ),
  );
  // one short line can be the whole evening
  const stop = el(
    'button',
    {
      className: helper.here ? 'quiet' : 'seal',
      on: {
        click: () => {
          leaveTree();
          close();
          draw();
        },
      },
    },
    both('今日はここまで', 'That’s it for today'),
  );
  const ready = (): void => {
    go.disabled = stop.disabled = busy === 'look' || desk.page.text.trim() === '';
  };
  // every letter is kept as it's typed, also in the middle of a word that isn't converted yet
  area.addEventListener('input', (e) => {
    if (opened !== edition) return;
    desk.silent = false;
    keepPage({ ...desk.page, text: area.value });
    if (opened !== edition) return;
    ready();
    grow();
    if (led) typedOn(e instanceof InputEvent && e.isComposing);
  });
  area.readOnly = busy === 'look';
  draftPage = () => (area.value === desk.page.text ? null : { ...desk.page, text: area.value });
  ready();
  requestAnimationFrame(grow);
  const tree = led ? hang(area, ready) : null;
  return [
    back,
    drawQuote(page),
    drawUnread(page),
    page.care ? null : ways(),
    tree
      ? el(
          'div',
          { className: 'trunk' },
          tree.head,
          el('div', { className: 'sheet' }, tree.ghost, area),
          along(),
        )
      : el('div', {}, back ? null : drawAsk(page), area),
    tree?.box ?? null,
    desk.silent ? noAnswer() : null,
    el('div', { className: 'foot end' }, stop, helper.here ? go : null),
    saved,
  ];
}

const along = (): HTMLElement =>
  el(
    'p',
    { id: 'along', className: 'along' },
    el(
      'span',
      { className: 'keys' },
      el('kbd', {}, '→'),
      ' takes the grey words　',
      el('kbd', {}, '↓'),
      ' shows another　or just type along them',
    ),
    el('span', { className: 'taps' }, 'Type along the grey words, or tap a choice'),
  );

const noAnswer = (): HTMLElement =>
  el(
    'p',
    { className: 'none', attr: { role: 'alert' } },
    both(
      'いまは返事がありません。ページはここにあります。',
      'No answer right now. Your page is safe here. Try again whenever you like.',
    ),
  );

async function readBy({ id, text }: Page): Promise<Reply | null> {
  const raw = await tell({ kind: 'look', on: id, page: here({ id, text }, text) })?.raw;
  return (raw && pass(text, raw)?.reply) || null;
}

async function lookTogether(): Promise<void> {
  const opened = edition;
  const sent = desk.page;
  // a marked page goes nowhere, and says at once what it would say after a reading
  if (sent.care) return takeBack(sent.id);
  desk.busy = 'look';
  desk.silent = false;
  draw();
  const reply = await readBy(sent);
  if (opened !== edition) return;
  desk.busy = null;
  const next = reply && s.receive(desk.page, sent.text, reply);
  if (next) {
    keepPage(next);
    keep(r.mendedOnTheWay(r.found(desk.book, next, next.looks, now()), next, now()));
    desk.chosen = next.looks[0]?.at ?? null;
    desk.drill = null;
  } else desk.silent = true;
  draw();
  window.scrollTo({ top: 0 });
}

/** The page as printed, with a mark under each thing to look at. */
function printed(p: Page): HTMLElement {
  const out = el('div', { className: 'printed', lang: 'ja' });
  let from = 0;
  for (const l of [...p.looks].sort((a, b) => a.at - b.at)) {
    const choose = (): void => {
      desk.chosen = l.at;
      hiding = false;
      draw();
    };
    out.append(p.text.slice(from, l.at));
    // a span and not a button: a button never breaks over two lines and pushes the full stop to the next one
    out.append(
      el(
        'span',
        {
          className: `mark ${l.stands ? 'stands' : l.shown ? 'seen' : ''} ${l.at === desk.chosen ? 'chosen' : ''}`,
          attr: { role: 'button', tabindex: '0', 'aria-pressed': String(l.at === desk.chosen) },
          on: {
            click: choose,
            keydown: (e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              choose();
            },
          },
        },
        l.quote,
      ),
    );
    from = l.at + l.quote.length;
  }
  out.append(p.text.slice(from));
  return out;
}

const metIn = (l: Look, how: Pick<Encounter, 'as' | 'help' | 'right'>): void =>
  keep(r.metIn(desk.book, desk.page, l, how, now()));

function after(l: Look): Look | undefined {
  return desk.page.looks.find((x) => !x.shown && x.at !== l.at);
}

/** On to the next thing, or to the end of the page. */
function onward(l: Look): HTMLElement {
  const next = after(l);
  const done = l.stands || l.again !== null;
  // going on is a yes to the mend, and says so; before that it's only a proposal
  const yes = !l.stands && !r.accepted(desk.book, desk.page, l);
  return el(
    'button',
    {
      className: done ? 'small' : 'plain',
      on: {
        click: () => {
          hiding = false;
          if (yes) keep(r.accepts(desk.book, desk.page, l, now()));
          if (next) desk.chosen = next.at;
          else close();
          draw();
        },
      },
    },
    yes
      ? next
        ? both('直して、次へ', 'Mend it, and on to the next one')
        : both('直して、おしまい', 'Mend it. That was all')
      : next
        ? both('次へ', 'On to the next one')
        : both('おしまい', 'That was all'),
  );
}

function close(): void {
  // a page that was never looked at still has what was put right on the way
  if (desk.page.step === 'writing') keep(r.mendedOnTheWay(desk.book, desk.page, now()));
  keepPage(leaveHalf(desk.page, isLed() ? 'led' : 'alone'));
  // another window may have closed it by now, and its sentences count once
  if (desk.page.step !== 'done') keep(noteWritten(desk.book, desk.page, now()));
  keepPage(s.finish(desk.page));
  desk.chosen = null;
  window.scrollTo({ top: 0 });
  void lookAhead();
}

const morrow = el('div', { className: 'morrow', attr: { role: 'status' } });
let onAgain: HTMLButtonElement | null = null;

/** Tomorrow's question grows out of today's last line. It stands at the end of the page in grey. */
function drawMorrow(p: Page): HTMLElement {
  const ahead = aheadOf(desk.book, p);
  const line = s.cleared(p) && p.tomorrow;
  morrow.replaceChildren(
    ahead
      ? both(`あした：「${ahead.ja}」`, ahead.en)
      : desk.coming
        ? both('あした：……', 'Tomorrow’s question is on its way')
        : line
          ? both(`あした：${line}`, 'Next time begins with this line')
          : '',
  );
  if (onAgain) onAgain.disabled = desk.coming;
  return morrow;
}

/** A place on the sheet that is filled anew by itself, so that nothing typed beside it is lost. */
function place(make: (p: Page) => HTMLElement | null): (p: Page) => HTMLElement {
  const at = el('div');
  return (p) => {
    const made = make(p);
    at.replaceChildren(...(made ? [made] : []));
    at.hidden = made === null;
    return at;
  };
}

// what the journal says about a page waits until it has been read: somebody may be in danger
const drawCoach = place((p) => (desk.coming ? null : adviceCard(p)));
const drawBack = place((p) => (p.care ? null : comingBack(p)));
const drawHow = place((p) => {
  const how = s.cleared(p) ? sayHow(notedOn(desk.book, p)) : null;
  return how && el('p', { className: 'how' }, both(how.ja, how.en));
});
const drawQuote = place((p) => {
  const from = desk.drill || desk.offered ? null : s.fromLastTime(desk.book, p);
  return from
    ? el('blockquote', { lang: 'ja' }, el('small', { lang: 'en' }, 'From last time'), from)
    : null;
});
// alone there's no help, but there is something to write about
const drawAsk = place((p) => {
  const asks = s.askedOn(desk.book, p).at(-1) ?? aheadFor(desk.book, p);
  return asks && el('p', { className: 'quiet-ask', attr: { lang: 'ja' } }, asks.ja);
});

/** the finished page that is being read right now, and the last one that has something to be told */
let late: string | null = null;
let told: string | null = null;

/** A sheet that is being written on isn't touched: there only the line about this is drawn anew. */
const drawRead = (id: string): void =>
  (desk.reading ?? desk.page).id === id
    ? draw()
    : void [drawQuote, drawUnread, drawAsk].map((f) => f(desk.page));

/** A finished page that nobody has read yet, sent by a press alone. True if the next one may follow. */
async function lookBack(p: Page): Promise<boolean> {
  const opened = edition;
  const { id } = p;
  late = id;
  told = null;
  drawRead(id);
  const reply = await readBy(p);
  if (opened !== edition) return false;
  late = null;
  const page = pageOf(id);
  const next = reply && page ? s.receiveLate(page, p.text, reply) : null;
  told = next && !next.care ? null : id;
  if (next)
    keep(next.care ? s.mark(s.put(desk.book, next), new Set([id])) : s.put(desk.book, next));
  if (next?.care) takeBack(id);
  else drawRead(id);
  return told === null;
}

/** Of the last four finished pages those that nobody has read in this version, the newest first. */
const unread = (): Page[] =>
  desk.book.pages
    .filter((p) => p.step === 'done' && !p.care && p.id !== desk.page.id)
    .slice(-4)
    .filter((p) => !s.cleared(p))
    .reverse();

/** One after the other, by one press. It ends where nobody answers or somebody may be in danger. */
async function lookBackAll(): Promise<void> {
  for (const p of unread()) if (!(await lookBack(p))) return;
  if (desk.page.text === '' && isLed()) beginLead();
  offer();
}

/** What has finished pages read. As long as one is being read, no other can be sent. */
const reads = (go: () => Promise<unknown>, busy: boolean, ja: string, en: string): HTMLElement =>
  el(
    'button',
    { className: 'quiet', set: { disabled: late !== null }, on: { click: () => void go() } },
    busy ? both('読んでいます……', 'Reading your page') : both(ja, en),
  );

/** A page from before this was kept lends nothing until it's read, and that is said here. */
const drawUnread = place((p) => {
  if (told !== null && pageOf(told)?.care) return careLine();
  const first = p.care || !helper.here ? undefined : unread()[0];
  const says = both(
    'まだ読み直していないページがあります。',
    'Some earlier pages haven’t been read since the update. Nothing comes back from those yet.',
  );
  const go = reads(lookBackAll, late !== null, '読んでもらう', 'Have the last ones read');
  return first ? el('div', { className: 'none' }, told === first.id ? noAnswer() : says, go) : null;
});

/** Not while its own reading is on the way, and never for a page that was marked or read already. */
const drawLate = place((p) =>
  p.care || s.cleared(p) || p.text.trim() === '' || !helper.here || (desk.coming && !desk.reading)
    ? null
    : reads(() => lookBack(p), late === p.id, 'いっしょに見る', 'Look together'),
);

async function lookAhead(): Promise<void> {
  const opened = edition;
  const { page } = desk;
  const sent = page.ahead ? null : tell(ending(desk.book, page));
  if (!sent) return;
  desk.coming = true;
  drawMorrow(page);
  drawCoach(page);
  const raw = await sent.raw;
  if (opened !== edition) return;
  const open = desk.page.id === page.id;
  if (open) desk.coming = false;
  const got = raw === null ? null : passClose(raw, sent.ask);
  const now = pageOf(page.id);
  // it counts only for the words that were sent; a mark holds whatever stands there by now
  if (got && (got.care || (now && s.mended(now) === sent.ask.page))) {
    const ahead = got.ahead && { ...got.ahead, from: sent.from };
    keep(closed(desk.book, page.id, { ...got, ahead }));
  }
  if (got?.care) return takeBack(page.id);
  if (!open || desk.reading !== null) return;
  drawMorrow(desk.page);
  drawCoach(desk.page);
  drawHow(desk.page);
  drawLate(desk.page);
  // its own points come with the answer, but not over an exercise that is being worked on
  if (desk.drill === null && desk.page.mends.length > 0) drawBack(desk.page);
}

/**
 * Somebody may be in danger: then there's no question, and the page says what matters more. What it
 * had lent to other places goes at once, and a sheet that is being written on isn't touched.
 */
function takeBack(id: string): void {
  if (desk.page.id === id) keepPage({ ...desk.page, step: 'looking' });
  const its = desk.drill?.from.some((f) => f.page === id) === true;
  if (its || desk.reading !== null || desk.page.step !== 'writing') draw();
  else drawRead(id);
  // and the pieces it lent to the choices
  if (desk.page.step === 'writing' && isLed()) beginLead();
}

/** What the page says when somebody may be in danger. */
const careLine = (): HTMLElement =>
  el(
    'p',
    { className: 'care' },
    both(
      '今日は何も直しません。ひとりでいないで、だれかに話してください。',
      'Nothing gets mended today. Please don’t stay alone with this: talk to somebody near you, or call your local emergency number if it’s urgent.',
    ),
  );

const leaveIt = (l: Look): HTMLElement =>
  el(
    'button',
    {
      className: 'quiet',
      set: { type: 'button' },
      on: {
        click: () => {
          keepPage(s.stand(desk.page, l.at));
          keep(r.standsBy(desk.book, desk.page, l, now()));
          draw();
        },
      },
    },
    both('このままでいい', 'I meant it this way. Leave it'),
  );

function slipOfPaper(l: Look): HTMLElement {
  const all = desk.page.looks;
  const place = el('small', { className: 'soft' }, `${all.indexOf(l) + 1} / ${all.length}`);
  if (l.stands)
    return el(
      'section',
      { className: 'slip' },
      place,
      el('p', { className: 'now', lang: 'ja' }, l.quote),
      el(
        'p',
        { className: 'hit' },
        both('このままで。', 'It stays as you wrote it, and won’t come back.'),
      ),
      el('div', { className: 'foot end' }, onward(l)),
    );
  if (hiding) return sayItAgain(l);
  if (l.shown) return shown(l, place);
  const input = el('input', {
    lang: 'ja',
    set: { value: l.quote, maxLength: 160 },
    attr: { 'aria-label': 'Your own version', autocomplete: 'off', spellcheck: 'false' },
  });
  draftPage = () => (input.value === l.quote ? null : s.attempt(desk.page, l.at, input.value));
  return el(
    'form',
    {
      className: 'slip',
      on: {
        submit: (e) => {
          e.preventDefault();
          void attempt(l, input.value);
        },
      },
    },
    place,
    el('p', { className: 'hint' }, both(l.hint, l.hintEn)),
    input,
    el(
      'div',
      { className: 'foot' },
      el(
        'button',
        {
          className: 'plain',
          set: { type: 'button' },
          on: {
            click: () => {
              keepPage(s.show(desk.page, l.at));
              metIn(l, { as: 'mend', help: 'shown', right: false });
              draw();
            },
          },
        },
        both('見せて', 'Show me'),
      ),
      el('button', { className: 'small' }, both('これでどう？', 'Check mine')),
    ),
    leaveIt(l),
  );
}

function shown(l: Look, place: HTMLElement): HTMLElement {
  const mine = l.tries[l.tries.length - 1];
  const hit = mine !== undefined && s.same(mine, l.better);
  const name = named(l.point);
  const full = s.sentenceAt(desk.page, l.at);
  const [before = '', behind = ''] = full.split(l.better);
  return el(
    'section',
    { className: 'slip', attr: { 'aria-live': 'polite' } },
    place,
    el('p', { className: 'was', lang: 'ja' }, l.quote),
    el('p', { className: 'now', lang: 'ja' }, before, el('mark', {}, l.better), behind),
    hit ? el('p', { className: 'hit' }, both('そのとおり。', 'You had it.')) : null,
    mine !== undefined && !hit
      ? el(
          'p',
          { className: 'mine' },
          el('small', {}, 'Yours'),
          el('span', { lang: 'ja' }, mine),
          l.also ? el('em', {}, l.also.fits ? `Works too. ${l.also.why}` : l.also.why) : null,
        )
      : null,
    el('p', { className: 'why' }, l.why),
    el('p', { className: 'about' }, both(name.ja, name.en)),
    l.again ? againSaid(l) : null,
    el(
      'div',
      { className: 'foot' },
      l.again
        ? null
        : el(
            'button',
            {
              className: 'small',
              on: {
                click: () => {
                  hiding = true;
                  draw();
                  document.querySelector<HTMLElement>('.whole')?.focus();
                },
              },
            },
            both('見ないで、もう一度', 'Now the whole line, without looking'),
          ),
      onward(l),
    ),
    r.accepted(desk.book, desk.page, l) ? null : leaveIt(l),
  );
}

function againSaid(l: Look): HTMLElement {
  const full = s.sentenceAt(desk.page, l.at);
  const line = l.again?.line ?? '';
  const hit = s.same(line, full);
  const also = l.again?.also;
  return el(
    'p',
    { className: 'mine' },
    el('small', {}, 'The whole line, your way'),
    el('span', { lang: 'ja' }, line),
    hit
      ? el('em', {}, 'Every letter right.')
      : also
        ? el('em', {}, also.fits ? `Good. ${also.why}` : also.why)
        : null,
  );
}

function sayItAgain(l: Look): HTMLElement {
  const area = el('textarea', {
    className: 'whole',
    lang: 'ja',
    set: { maxLength: 300 },
    attr: { 'aria-label': 'The whole line once more', autocomplete: 'off', spellcheck: 'false' },
  });
  draftPage = () => (area.value ? s.sayAgain(desk.page, l.at, area.value) : null);
  const [before = '', behind = ''] = s.sentenceAt(desk.page, l.at, r.HOLE).split(r.HOLE);
  return el(
    'form',
    {
      className: 'slip',
      on: {
        submit: (e) => {
          e.preventDefault();
          void again(l, area.value);
        },
      },
    },
    el(
      'p',
      { className: 'hint' },
      both(
        '文ぜんぶを、もう一度。少し変えても、足してもいい。',
        'The whole line once more. Change it or add to it if you like.',
      ),
    ),
    el('p', { className: 'line faint', lang: 'ja' }, before, el('i', {}, '\u3000\u3000'), behind),
    area,
    el(
      'div',
      { className: 'foot' },
      el(
        'button',
        {
          className: 'plain',
          set: { type: 'button' },
          on: {
            click: () => {
              hiding = false;
              draw();
            },
          },
        },
        both('もう一度見る', 'Let me look again'),
      ),
      el('button', { className: 'small' }, both('これでどう？', 'Check mine')),
    ),
  );
}

async function second(
  quote: string,
  better: string,
  tried: string,
): Promise<ReturnType<typeof passVerdict>> {
  const { id, text } = desk.page;
  const of = (ja: string): Told => here(desk.page, ja);
  const words = { quote: of(quote), better: of(better), tried: of(tried) };
  const raw = await tell({ kind: 'also', on: id, page: of(text), ...words })?.raw;
  return raw && desk.page.text === text ? passVerdict(raw) : null;
}

async function again(l: Look, line: string): Promise<void> {
  if (line.trim() === '') return;
  const id = desk.page.id;
  const full = s.sentenceAt(desk.page, l.at);
  const hit = s.same(line, full);
  hiding = false;
  keepPage(s.sayAgain(desk.page, l.at, line));
  if (hit) metIn(l, { as: 'again', help: 'none', right: true });
  draw();
  if (hit) return;
  const opened = edition;
  const also = await second(s.sentenceAt(desk.page, l.at, null), full, line.trim());
  if (opened !== edition || id !== desk.page.id) return;
  metIn(l, { as: 'again', help: 'none', right: also?.fits ?? null });
  if (also) keepPage(s.sayAgain(desk.page, l.at, line, also));
  if (desk.reading === null && !hiding) draw();
}

async function attempt(l: Look, line: string): Promise<void> {
  const tried = line.trim();
  if (tried === '' || s.same(tried, l.quote)) {
    keepPage(s.show(desk.page, l.at));
    metIn(l, { as: 'mend', help: 'shown', right: false });
    draw();
    return;
  }
  keepPage(s.attempt(desk.page, l.at, tried));
  const hit = s.same(tried, l.better);
  if (hit) metIn(l, { as: 'mend', help: 'hint', right: true });
  draw();
  if (hit) return;
  const id = desk.page.id;
  const opened = edition;
  const also = await second(l.quote, l.better, tried);
  if (opened !== edition || id !== desk.page.id) return;
  metIn(l, { as: 'mend', help: 'hint', right: also?.fits ?? null });
  if (also) keepPage(s.change(desk.page, l.at, { also }));
  if (desk.reading === null && !hiding) draw();
}

function drawLooking(): (Node | null)[] {
  const page = desk.page.care ? { ...desk.page, looks: [], more: [] } : desk.page;
  const chosen = page.looks.find((l) => l.at === desk.chosen) ?? null;
  const next = page.looks.find((l) => !l.shown);
  const parts: (Node | null)[] = [printed(page)];
  if (page.care) parts.push(careLine());
  else if (page.looks.length === 0)
    parts.push(
      el('p', { className: 'clean' }, both('直すところはありません。', 'There’s nothing to mend.')),
    );
  if (chosen) parts.push(slipOfPaper(chosen));
  if (!next && page.more.length > 0)
    parts.push(
      el(
        'button',
        {
          className: 'plain more',
          on: {
            click: () => {
              const before = page.looks.length;
              keepPage(s.more(page));
              keep(r.found(desk.book, desk.page, desk.page.looks.slice(before), now()));
              desk.chosen = desk.page.looks.find((l) => !l.shown)?.at ?? null;
              draw();
            },
          },
        },
        both('ほかにも見る', `${page.more.length} more, if you want them`),
      ),
    );
  parts.push(wordsMissing(), besideBlock(desk.page));
  // the slip itself leads on; this is for a page with nothing on it, and for stopping early
  parts.push(
    el(
      'div',
      { className: 'foot end' },
      el(
        'button',
        {
          className: chosen ? 'quiet' : 'seal',
          on: {
            click: () => {
              close();
              draw();
            },
          },
        },
        both('今日はここまで', 'That’s it for today'),
      ),
    ),
    saved,
  );
  return parts;
}

function wordsMissing(): HTMLElement | null {
  const shown = desk.reading ?? desk.page;
  if (shown.missing.length === 0) return null;
  const ul = el('ul', { className: 'words' });
  for (const m of shown.missing)
    ul.append(
      el(
        'li',
        {},
        el(
          'label',
          {},
          el('input', {
            set: { type: 'checkbox', checked: m.kept, disabled: desk.reading !== null },
            on: {
              change: (e) =>
                keepPage(s.keepWord(desk.page, m.en, (e.target as HTMLInputElement).checked)),
            },
          }),
          /\p{Script=Han}/u.test(m.ja)
            ? el('ruby', { lang: 'ja' }, m.ja, el('rt', {}, m.reading))
            : el('b', { lang: 'ja' }, m.ja),
          el('span', {}, m.en),
        ),
      ),
    );
  return el(
    'section',
    { className: 'missing' },
    el(
      'h2',
      {},
      both(
        '出てこなかったことば',
        'Words that wouldn’t come. Ticked ones are kept with this page.',
      ),
    ),
    ul,
  );
}

const HOW: Partial<Record<Encounter['as'], [string, string]>> = {
  gap: ['穴うめ', 'fill the gap'],
  mend: ['まちがいさがし', 'find the slip'],
  turn: ['日本語で', 'say it in Japanese'],
  own: ['自分の一文', 'a line of your own'],
};

function whenItComes(from: string): [string, string] {
  const today = now().day;
  if (from <= today) return ['今日', 'today'];
  if (from === r.dayAfter(today, 1)) return ['明日', 'tomorrow'];
  const days = Math.round((Date.parse(from) - Date.parse(today)) / 86_400_000);
  return [`${days}日後`, `in ${days} days`];
}

function pointRow(p: r.Standing): HTMLElement {
  const name = named(p.point);
  const when = whenItComes(p.from);
  const how = HOW[p.next] ?? ['', ''];
  const l = pageOf(p.place.page)?.looks.find((x) => x.at === p.place.range[0]);
  return el(
    'li',
    {},
    el(
      'div',
      {},
      both(name.ja, name.en),
      l ? el('span', { className: 'soft', lang: 'ja' }, `${l.quote} → ${l.better}`) : null,
    ),
    el(
      'div',
      { className: 'then' },
      both(`${when[0]}・${how[0]}`, `Back ${when[1]}: ${how[1]}`),
      p.sure > 0
        ? el(
            'span',
            { className: 'soft' },
            p.sure === 1 ? 'Right on one day so far' : `Right on ${p.sure} days so far`,
          )
        : null,
    ),
    el(
      'button',
      { className: 'plain', on: { click: () => begin(p) } },
      both('いま、ひとつ', 'One now'),
    ),
  );
}

/** What the page has left behind to learn, and what else is on its way. */
function comingBack(shownPage: Page): HTMLElement | null {
  const all = r.standings(desk.book).sort((a, b) => a.from.localeCompare(b.from));
  if (all.length === 0) return null;
  const here = all.filter((p) => p.place.page === shownPage.id);
  const rest = all.filter((p) => p.place.page !== shownPage.id);
  return el(
    'section',
    { className: 'back' },
    here.length > 0 ? el('h2', {}, both('また会う点', 'What comes back from this page')) : null,
    here.length > 0 ? el('ul', {}, ...here.map(pointRow)) : null,
    drillCard(),
    rest.length > 0
      ? el(
          'details',
          {},
          el('summary', {}, both(`これまでの点（${rest.length}）`, 'From earlier pages')),
          el('ul', {}, ...rest.map(pointRow)),
        )
      : null,
  );
}

function drawDone(p: Page): (Node | null)[] {
  const right = el('div', { className: 'printed', lang: 'ja' });
  const all = s.pieces(p);
  for (const { text, by } of all)
    right.append(by === 'writer' ? text : el('mark', { className: by }, text));
  const twice = all.some((x) => x.by !== 'writer');
  return [
    told === p.id ? (p.care ? careLine() : noAnswer()) : null,
    el(
      'div',
      { className: twice ? 'pair' : '' },
      el(
        'section',
        {},
        el(
          'h2',
          {},
          twice
            ? both('今日のページ、直したもの', 'Your page, put right')
            : both('今日のページ', 'Your page'),
        ),
        right,
        drawHow(p),
        ownLinesBlock(p),
      ),
      drawCoach(p),
      twice
        ? el(
            'details',
            {},
            el('summary', {}, both('書いたまま', 'As you wrote it')),
            el('div', { className: 'printed', lang: 'ja' }, p.text),
          )
        : null,
    ),
    drawBack(p),
    wordsMissing(),
    besideBlock(p),
    desk.reading === null && !p.care ? drawMorrow(p) : null,
    desk.reading === null && !p.care ? habitLine() : null,
    el(
      'div',
      { className: 'foot end' },
      drawLate(p),
      trial && desk.reading === null
        ? (onAgain = el(
            'button',
            {
              className: 'plain trial',
              set: { disabled: desk.coming },
              on: { click: tomorrow },
            },
            both('明日へ進む', 'Trial only: see what tomorrow looks like'),
          ))
        : null,
      el(
        'button',
        {
          className: 'plain',
          on: {
            click: () => {
              if (desk.reading === null) turnPage();
              else turnTo(desk.page);
            },
          },
        },
        desk.reading === null
          ? both(
              `${ROAD[(p.station + 1) % ROAD.length]?.name ?? ''}へ`,
              'On to the next station, a new page',
            )
          : both('今日のページへ', 'Back to today’s page'),
      ),
    ),
    saved,
  ];
}

function tomorrow(): void {
  moveOn();
  desk.offered = false;
  turnPage();
}

/** A new page, or the one that lies open. The advice on the last one stood there to be read. */
function nextPage(): ReturnType<typeof s.open> {
  const left = s.last(desk.book);
  const read = left && !desk.coming && !isDone(left);
  const book = read ? noteAdviceGiven(desk.book, left, left.day, now()) : desk.book;
  return s.open(book, clock(), newId());
}

function turnPage(): void {
  const o = nextPage();
  desk.page = o.page;
  keep(o.book);
  desk.reading = null;
  desk.chosen = null;
  desk.drill = null;
  desk.coming = false;
  told = null;
  leaveTree();
  settleIn();
  window.scrollTo({ top: 0 });
}

/** A page that begins: what came back is offered, and the first step lies ready. */
function settleIn(): void {
  draw();
  offer();
  if (desk.page.step === 'writing' && isLed() && desk.lead === null) beginLead();
}

function paint(): void {
  desk.line = null;
  draftPage = () => null;
  if (desk.drill && !mayQuote(desk.drill.from)) desk.drill = null;
  const shownPage = desk.reading ?? desk.page;
  const step = desk.reading ? 'done' : desk.page.step;
  document.body.dataset['step'] = step;
  document.body.dataset['half'] = isLed() ? 'led' : 'alone';
  drawPicture(shownPage);
  const held = document.activeElement?.id === 'page';
  const cursor = document.querySelector<HTMLTextAreaElement>('#page')?.selectionStart ?? 0;
  const parts =
    step === 'writing' ? drawWriting() : step === 'looking' ? drawLooking() : drawDone(shownPage);
  showDrafts(unfinished);
  sheet.replaceChildren(...[wayBack(), path(step), ...parts, otherPages].filter((n) => n !== null));
  const area = document.querySelector<HTMLTextAreaElement>('#page');
  if (held && area) {
    area.focus({ preventScroll: true });
    area.setSelectionRange(cursor, cursor);
  }
}
painted(paint, showRestored, (editOnly) => showDrafts(unfinished, editOnly));

/** Inside the app the page was opened from a room, and that's where it leads back to. */
function wayBack(): HTMLElement | null {
  const app = document.documentElement.dataset['app'];
  if (app === undefined) return null;
  const tests = new URLSearchParams(location.search).get('from') === 'tests';
  return el(
    'a',
    { className: 'home', set: { href: `${app}?room=${tests ? 'tests' : 'dojo'}#write` } },
    both('← 戻る', tests ? 'Back to Tests' : 'Back to Learn'),
  );
}

/** Capture live fields even before an input or submit event. No grade is recorded. */
function unfinished(): Page | null {
  const draft = draftPage();
  const line = desk.line?.();
  if (!line) return draft;
  const page = draft ?? desk.page;
  return { ...page, ownLines: [...(page.ownLines ?? []), line] };
}

/** Stop a whole press before any of its saves can belong to a different page. */
function watchBook(): void {
  beforeAction(() => {
    const there = newer();
    if (!there || (isKept() && !afterImport())) return true;
    receiveBook(unfinished());
    return false;
  });
}

function showRestored(selected?: string): void {
  watchBook();
  edition += 1;
  leaveTree();
  leaveLesson();
  leavePractice();
  desk.reading = desk.drill = desk.busy = late = told = null;
  desk.coming = desk.silent = hiding = false;
  const page = s.last(desk.book);
  if (page) desk.page = page;
  else Object.assign(desk, s.open(desk.book, clock(), newId()));
  desk.chosen = desk.page.looks.find((l) => !l.shown)?.at ?? null;
  if (selected && selected !== desk.page.id) desk.reading = pageOf(selected) ?? null;
  draw();
  if (selected) {
    const target = document.querySelector<HTMLElement>('#page') ?? sheet;
    if (target === sheet) target.tabIndex = -1;
    target.focus();
  }
}

/** The history entry survives a reload. The flag also covers a reload that stalls. */
let reloading = false;
function reloadOnce(): void {
  if (reloading || window.history?.state?.journalReloaded) return;
  reloading = true;
  window.history?.replaceState({ ...window.history.state, journalReloaded: true }, '');
  location.reload();
}

/**
 * Somebody comes back to the page. By now another window may have saved a newer book, or the helper
 * may be there. Every letter is kept already.
 */
function lookAgain(): void {
  if (document.visibilityState !== 'visible') return;
  const there = newer();
  if (there) {
    const draft = unfinished();
    if (!isKept() || draft || afterImport() || (there.count ?? 0) <= (desk.book.count ?? 0))
      return receiveBook(draft);
    return reloadOnce();
  }
  if (helper.here) return;
  void fetchCopy().then(() => {
    if (helper.here && isKept()) reloadOnce();
  });
}

/**
 * Only one window writes, as in the app. False when another one does, and otherwise the way to let it
 * go again. It fails where the browser can't make sure, or keeps nothing.
 */
const alone = (): Promise<(() => void) | false> =>
  new Promise((free, fail) => {
    desk.seen = shelf.get(KEY);
    let late = false;
    window.setTimeout(() => fail((late = true)), 5000);
    const hold = (lock: Lock | null): Promise<void> | undefined => {
      if (lock === null) free(false);
      // one that comes too late is let go again: by then the pages stand there to be read only
      return lock === null || late ? undefined : new Promise(free);
    };
    navigator.locks.request('bunki.journal.trial', { ifAvailable: true }, hold).catch(fail);
  });

async function start(): Promise<void> {
  const mine = await alone().catch(() => null);
  if (mine) listenForRestores();
  const opened = mine && fetchCopy().then(opening);
  const book = opened && (await opened.catch(() => null));
  if (!book) {
    if (mine) mine();
    const says =
      mine === false
        ? both(
            'ほかの窓で開いています。',
            'The journal is open in another window. Go on there, or close it and reload this one.',
          )
        : both(
            'ここでは読むだけです。書くには、新しいブラウザーで、Bunkiの安全なアドレス（https）を開いてください。もう一度読み込むと、書けることもあります。',
            'You can only read here. To write, open Bunki in an up-to-date browser, at its secure address (https). Loading this page again may help too.',
          );
    // where the browser doesn't let anybody read either, the sentence stands alone
    const kept = async (): Promise<Page[]> => parse(shelf.get(KEY))?.pages ?? [];
    const pages = mine === false ? [] : await kept().catch(() => []);
    const plain = (p: Page): HTMLElement =>
      el('p', { className: 'printed', lang: 'ja' }, `${dayInWords(p.day)}\n${p.text}`);
    const read = pages.filter((p) => p.text !== '').reverse();
    sheet.replaceChildren(el('p', { className: 'none' }, says), ...read.map(plain));
    return;
  }
  desk.book = book;
  if (justRestored()) showRestored();
  else {
    // a page finished on an earlier day makes room for a new one; today's finished page stays open to be read
    const before = s.last(desk.book);
    if (before && before.step === 'done' && before.day === now().day) desk.page = before;
    else {
      const o = nextPage();
      desk.book = o.book;
      desk.page = o.page;
    }
    if (desk.page.step === 'looking')
      desk.chosen = (desk.page.looks.find((l) => !l.shown) ?? desk.page.looks[0])?.at ?? null;
    watchBook();
    settleIn();
  }
  window.addEventListener('storage', (event) => {
    if (event.key === KEY || event.key === RESTORE) receiveBook(unfinished());
    else if (event.key?.startsWith(KEY + '.unread.')) changedDrafts(unfinished());
  });
  window.addEventListener('pagehide', () => {
    const draft = unfinished();
    if (newer() && (!isKept() || draft || afterImport())) return receiveBook(draft);
    leave();
  });
  document.addEventListener('visibilitychange', lookAgain);
  window.setInterval(() => {
    const m = desk.book.habit?.minutes;
    if (!m || desk.page.step !== 'writing' || document.querySelector('.enough')) return;
    if (Date.now() - sat < m * 60_000) return;
    saved.before(
      el(
        'p',
        { className: 'enough' },
        both(
          `${m}分たちました。ここまででも、続けても。`,
          'That’s your time. Stop here, or go on.',
        ),
      ),
    );
  }, 5000);
}

void start();
