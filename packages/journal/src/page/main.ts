import { ownQuestion } from '../ask';
import * as s from '../session';
import { lay, take, type Shelf } from '../store';
import type { Book, Look, Page } from '../types';
import { pass, read } from '../wall';
import { both, el } from './dom';
import { fetchCopy, say, send } from './line';
import { dayInWords, ROAD } from './stations';

const shelf: Shelf = {
  get: (k) => localStorage.getItem(k),
  set: (k, v) => localStorage.setItem(k, v),
};

let book: Book;
let page: Page;
/** an older page being read again, or null for the one that lies open */
let reading: Page | null = null;
let chosen: number | null = null;
let busy: 'question' | 'look' | null = null;
let silent = false;
let sending = 0;
const sat = Date.now();

const picture = document.querySelector<HTMLElement>('#picture')!;
const sheet = document.querySelector<HTMLElement>('#sheet')!;
const saved = el('p', { className: 'saved', attr: { role: 'status' } });

/** Kept at once in this browser, and a moment later as a file on this computer. */
function keep(next: Page): void {
  page = next;
  book = s.put(book, page);
  try {
    lay(shelf, book);
    saved.textContent = '残しました · kept on this computer';
  } catch {
    saved.textContent =
      '残せませんでした · the browser is full; copy your page before you close it';
  }
  window.clearTimeout(sending);
  sending = window.setTimeout(() => void send(book), 1200);
}

function newId(): string {
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

function drawPicture(shown: Page): void {
  const here = ROAD[shown.station] ?? ROAD[0]!;
  const road = el('ol', { className: 'road', attr: { 'aria-label': 'The road so far' } });
  ROAD.forEach((st, i) => {
    const there = [...book.pages].reverse().find((p) => p.station === i && p.text !== '');
    const now = i === shown.station;
    road.append(
      el(
        'li',
        { className: `${there ? 'walked' : ''} ${now ? 'here' : ''}` },
        el(
          'button',
          {
            title: st.name,
            set: { disabled: !there && i !== page.station },
            attr: { 'aria-label': st.en, ...(now ? { 'aria-current': 'step' } : {}) },
            on: { click: () => turnTo(there ?? page) },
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
    ),
    road,
  );
}

function turnTo(p: Page): void {
  reading = p.id === page.id ? null : p;
  chosen = null;
  draw();
}

function habitLine(): HTMLElement {
  const h = book.habit;
  if (!h) return habitForm();
  const line = el(
    'button',
    { className: 'habit', on: { click: () => line.replaceWith(habitForm()) } },
    both(`${h.when}、${h.where}で、${h.minutes}分`, 'Your time and place. Touch to change it.'),
  );
  return line;
}

function habitForm(): HTMLElement {
  const h = book.habit;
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
          book = s.settle(book, {
            when: when.value.trim() || when.placeholder,
            where: where.value.trim() || where.placeholder,
            minutes: Number(on?.value ?? 10),
          });
          keep(page);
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

function drawWriting(): Node[] {
  const from = s.fromLastTime(book, page);
  const area = el('textarea', {
    lang: 'ja',
    attr: { 'aria-label': 'Your page', spellcheck: 'false', autocapitalize: 'off' },
    set: {
      value: page.text,
      maxLength: 6000,
      placeholder:
        '今日は……\nことばが出てこなかったら、英語のままで。\nIf a word won’t come, leave it in English.',
    },
  });
  const grow = (): void => {
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight}px`;
  };
  const go = el(
    'button',
    { className: 'seal', on: { click: () => void lookTogether() } },
    both(
      busy === 'look' ? '読んでいます……' : 'いっしょに見る',
      busy === 'look' ? 'Reading your page' : 'Go through it together',
    ),
  );
  const ready = (): void => {
    go.disabled = busy !== null || page.text.trim() === '';
  };
  // every letter is kept as it's typed, also in the middle of a word that isn't converted yet
  area.addEventListener('input', () => {
    silent = false;
    keep({ ...page, text: area.value });
    ready();
    grow();
  });
  area.readOnly = busy === 'look';
  ready();
  requestAnimationFrame(grow);
  const asked = page.asked[page.asked.length - 1];
  return [
    book.habit ? habitLine() : null,
    from
      ? el('blockquote', { lang: 'ja' }, el('small', { lang: 'en' }, 'From last time'), from)
      : null,
    asked ? el('p', { className: 'asked', lang: 'ja', attr: { role: 'status' } }, asked) : null,
    area,
    silent ? noAnswer() : null,
    el(
      'div',
      { className: 'foot' },
      el(
        'button',
        { className: 'plain', set: { disabled: busy !== null }, on: { click: () => void askMe() } },
        both(
          busy === 'question' ? '考えています……' : 'ひとつ聞いて',
          busy === 'question' ? 'Thinking' : 'I’m stuck. Ask me something.',
        ),
      ),
      go,
    ),
    saved,
  ].filter((n) => n !== null);
}

const noAnswer = (): HTMLElement =>
  el(
    'p',
    { className: 'none', attr: { role: 'alert' } },
    both(
      'いまは返事がありません。ページはここにあります。',
      'No answer right now. Your page is safe here. Try again whenever you like.',
    ),
  );

async function askMe(): Promise<void> {
  busy = 'question';
  draw();
  const raw = await say({ kind: 'question', page: page.text, asked: page.asked });
  const q = raw === null ? null : read(raw)?.['question'];
  const question =
    typeof q === 'string' && q.length > 0 && q.length <= 80 ? q : ownQuestion(page.asked);
  busy = null;
  keep({ ...page, asked: [...page.asked, question] });
  draw();
  document.querySelector('textarea')?.focus();
}

async function lookTogether(): Promise<void> {
  const sent = page.text;
  busy = 'look';
  silent = false;
  draw();
  const raw = await say({ kind: 'look', page: sent });
  busy = null;
  const passed = raw === null ? null : pass(sent, raw);
  const next = passed ? s.receive(page, sent, passed.reply) : null;
  if (next) {
    keep(next);
    chosen = next.looks[0]?.at ?? null;
  } else silent = true;
  draw();
}

/** The page as printed, with a mark under each thing to look at. */
function printed(p: Page): HTMLElement {
  const out = el('div', { className: 'printed', lang: 'ja' });
  let from = 0;
  for (const l of [...p.looks].sort((a, b) => a.at - b.at)) {
    const choose = (): void => {
      chosen = l.at;
      draw();
    };
    out.append(p.text.slice(from, l.at));
    // a span and not a button: a button never breaks over two lines and pushes the full stop to the next one
    out.append(
      el(
        'span',
        {
          className: `mark ${l.shown ? 'seen' : ''} ${l.at === chosen ? 'chosen' : ''}`,
          attr: { role: 'button', tabindex: '0', 'aria-pressed': String(l.at === chosen) },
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

function slipOfPaper(l: Look): HTMLElement {
  if (l.shown) {
    const mine = l.tries[l.tries.length - 1];
    const hit = mine !== undefined && s.same(mine, l.better);
    return el(
      'section',
      { className: 'slip', attr: { 'aria-live': 'polite' } },
      el('p', { className: 'was', lang: 'ja' }, l.quote),
      el('p', { className: 'now', lang: 'ja' }, l.better),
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
    );
  }
  const input = el('input', {
    lang: 'ja',
    set: { value: l.quote, maxLength: 160 },
    attr: { 'aria-label': 'Your own version', autocomplete: 'off', spellcheck: 'false' },
  });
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
    el('p', { className: 'hint', lang: 'ja' }, l.hint),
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
              keep(s.show(page, l.at));
              draw();
            },
          },
        },
        both('見せて', 'Show me'),
      ),
      el('button', { className: 'small' }, both('直してみる', 'Try mine')),
    ),
  );
}

async function attempt(l: Look, line: string): Promise<void> {
  const tried = line.trim();
  if (tried === '' || s.same(tried, l.quote)) {
    keep(s.show(page, l.at));
    draw();
    return;
  }
  keep(s.attempt(page, l.at, tried));
  draw();
  if (s.same(tried, l.better)) return;
  const id = page.id;
  const raw = await say({ kind: 'also', page: page.text, quote: l.quote, better: l.better, tried });
  const v = raw === null ? null : read(raw);
  const why = v?.['why'];
  if (id !== page.id || typeof v?.['fits'] !== 'boolean' || typeof why !== 'string') return;
  keep(s.change(page, l.at, { also: { fits: v['fits'], why: why.slice(0, 300) } }));
  if (reading === null) draw();
}

function drawLooking(): Node[] {
  const now = page.looks.find((l) => l.at === chosen) ?? null;
  const next = page.looks.find((l) => !l.shown);
  const parts: (Node | null)[] = [printed(page)];
  if (page.care)
    parts.push(
      el(
        'p',
        { className: 'care' },
        both(
          '今日は何も直しません。ひとりでいないで、だれかに話してください。',
          'Nothing gets mended today. Please don’t stay alone with this: talk to somebody near you, or call your local emergency number if it’s urgent.',
        ),
      ),
    );
  else if (page.looks.length === 0)
    parts.push(
      el('p', { className: 'clean' }, both('直すところはありません。', 'There’s nothing to mend.')),
    );
  if (now) parts.push(slipOfPaper(now));
  if (now?.shown && next)
    parts.push(
      el(
        'button',
        {
          className: 'small next',
          on: {
            click: () => {
              chosen = next.at;
              draw();
            },
          },
        },
        both('次', 'The next one'),
      ),
    );
  if (!next && page.more.length > 0)
    parts.push(
      el(
        'button',
        {
          className: 'plain',
          on: {
            click: () => {
              keep(s.more(page));
              chosen = page.looks.find((l) => !l.shown)?.at ?? null;
              draw();
            },
          },
        },
        both('ほかにも見る', `${page.more.length} more, if you want them`),
      ),
    );
  parts.push(wordsMissing());
  parts.push(
    el(
      'div',
      { className: 'foot end' },
      el(
        'button',
        {
          className: next ? 'plain' : 'seal',
          on: {
            click: () => {
              keep(s.finish(page));
              chosen = null;
              draw();
            },
          },
        },
        both('今日はここまで', 'That’s it for today'),
      ),
    ),
    saved,
  );
  return parts.filter((n) => n !== null);
}

function wordsMissing(): HTMLElement | null {
  const shown = reading ?? page;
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
            set: { type: 'checkbox', checked: m.kept, disabled: reading !== null },
            on: {
              change: (e) => keep(s.keepWord(page, m.en, (e.target as HTMLInputElement).checked)),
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

function drawDone(p: Page): Node[] {
  const right = el('div', { className: 'printed', lang: 'ja' });
  const all = s.pieces(p);
  for (const { text, by } of all)
    right.append(by === 'writer' ? text : el('mark', { className: by }, text));
  const twice = all.some((x) => x.by !== 'writer');
  return [
    el(
      'div',
      { className: twice ? 'pair' : '' },
      twice
        ? el(
            'section',
            {},
            el('h2', {}, both('書いたまま', 'As you wrote it')),
            el('div', { className: 'printed', lang: 'ja' }, p.text),
          )
        : null,
      el(
        'section',
        {},
        el('h2', {}, twice ? both('直したもの', 'Mended') : both('今日のページ', 'Your page')),
        right,
      ),
    ),
    wordsMissing(),
    p.tomorrow
      ? el(
          'blockquote',
          { lang: 'ja' },
          el('small', { lang: 'en' }, 'Next time begins with'),
          p.tomorrow,
        )
      : null,
    reading === null && !p.care ? habitLine() : null,
    el(
      'div',
      { className: 'foot end' },
      el(
        'button',
        {
          className: 'plain',
          on: {
            click: () => {
              if (reading === null) turnPage();
              else turnTo(page);
            },
          },
        },
        reading === null
          ? both(
              `${ROAD[(p.station + 1) % ROAD.length]?.name ?? ''}へ`,
              'On to the next station, a new page',
            )
          : both('今日のページへ', 'Back to today’s page'),
      ),
    ),
    saved,
  ].filter((n) => n !== null);
}

function turnPage(): void {
  const o = s.open(book, new Date(), newId());
  book = o.book;
  keep(o.page);
  reading = null;
  chosen = null;
  draw();
  window.scrollTo({ top: 0 });
}

function draw(): void {
  const shown = reading ?? page;
  const step = reading ? 'done' : page.step;
  document.body.dataset['step'] = step;
  drawPicture(shown);
  if (step === 'writing') sheet.replaceChildren(...drawWriting());
  else if (step === 'looking') sheet.replaceChildren(...drawLooking());
  else sheet.replaceChildren(...drawDone(shown));
}

/** A second window would write over the first. It says so and lets go. */
async function alone(): Promise<boolean> {
  if (!('locks' in navigator)) return true;
  return new Promise((free) => {
    void navigator.locks.request('bunki.journal.trial', { ifAvailable: true }, (lock) => {
      free(lock !== null);
      return lock === null ? undefined : new Promise<void>(() => undefined);
    });
  });
}

async function start(): Promise<void> {
  if (!(await alone())) {
    sheet.replaceChildren(
      el(
        'p',
        { className: 'none' },
        both(
          'ほかの窓で開いています。',
          'The journal is open in another window. Go on there, or close it and reload this one.',
        ),
      ),
    );
    return;
  }
  book = take(shelf, await fetchCopy(), Date.now());
  const o = s.open(book, new Date(), newId());
  // a page finished on an earlier day makes room for a new one; today's finished page stays open to be read
  const before = s.last(book);
  if (before && before.step === 'done' && before.day === s.dayOf(new Date())) page = before;
  else {
    book = o.book;
    page = o.page;
  }
  draw();
  window.addEventListener('pagehide', () => lay(shelf, book));
  window.setInterval(() => {
    const m = book.habit?.minutes;
    if (!m || page.step !== 'writing' || document.querySelector('.enough')) return;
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
