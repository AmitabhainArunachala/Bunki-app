import { here } from '../fade';
import { named } from '../points';
import { HOLE, met, ownDrill, waiting, standings, type Drill, type Standing } from '../record';
import { same } from '../session';
import type { Form, From, Told, Verdict } from '../types';
import { passDrill, passVerdict } from '../wall';
import { desk, draw, keep, mayQuote, now, pageOf, tell } from './desk';
import { both, el } from './dom';

/** A point that has come back, while it's being worked on. */
export interface Going {
  s: Standing;
  /** the page whose line it is, or is made after, and then the others that were in the question */
  from: [From, ...From[]];
  /** null while it's being made */
  item: Drill | null;
  tried: string[];
  hinted: boolean;
  /** true or false once it's settled, null when nobody could say */
  right: boolean | null | undefined;
  verdict: Verdict | null;
  judging: boolean;
}

type Made = Pick<Going, 'from'> & { item: Drill };
let used: Told[] = [];
let ready: { s: Standing; as: Form; own: From; made: Promise<Made | null> } | null = null;

/** A prepared exercise and a reply on its way belong to the previous book. */
export function leavePractice(): void {
  used = [];
  ready = null;
}

const source = ({ place: { page } }: Standing): From => ({ page, seal: pageOf(page)?.seal });

const line = (s: Standing): string => {
  const own = ownDrill(desk.book, s);
  return own === null ? '' : own.as === 'gap' ? own.line.replace(HOLE, own.answer) : own.answer;
};

async function make(s: Standing, as: Form): Promise<Made | null> {
  const own = source(s);
  const { level } = desk.book;
  const about = { kind: 'drill', on: null, point: s.point, as, level } as const;
  const history = used;
  const sent = tell({ ...about, page: { ja: line(s), from: [own] }, used: used.slice(-8) });
  const raw = await sent?.raw;
  const item = raw ? passDrill(raw, as, s.point) : null;
  if (!sent || !item || used !== history) return null;
  const from: Made['from'] = [own, ...sent.from];
  used.push({ ja: item.line || item.en, from });
  return { item, from };
}

const ORDER: readonly Form[] = ['gap', 'mend', 'turn', 'own'];
const after = (as: Form): Form => ORDER[(ORDER.indexOf(as) + 1) % ORDER.length] ?? 'gap';

/** The next one is made ahead of time, in silence, so that nobody waits for it. */
function prepare(s: Standing, as: Form): void {
  // the same point may have come back on another page since
  const there = ready?.s.key === s.key && ready.as === as && mayQuote([ready.own]);
  if (!there) ready = { s, as, own: source(s), made: make(s, as) };
}

/** An exercise as it begins: one that was made, or the learner's own line. */
const fresh = (s: Standing, own: Drill | null, made: Made | null = null): Going => ({
  s,
  from: made?.from ?? [source(s)],
  item: made?.item ?? own,
  tried: [],
  hinted: false,
  right: undefined,
  verdict: null,
  judging: false,
});

/**
 * The first time a point comes back it comes in the learner's own line. That needs nobody, so it's
 * there at once, and meanwhile the next one is made.
 */
export function begin(s: Standing, as: Form = s.next): void {
  const own = as === 'gap' && s.met < 3 ? ownDrill(desk.book, s) : null;
  desk.drill = fresh(s, own);
  if (own) prepare(s, after('gap'));
  else void fetchOne(s, as);
  draw();
}

async function fetchOne(s: Standing, as: Form): Promise<void> {
  const going = desk.drill;
  prepare(s, as);
  const coming = ready?.made;
  ready = null;
  const made = (await coming) ?? null;
  if (desk.drill !== going) return;
  const next = fresh(s, ownDrill(desk.book, s), made && mayQuote(made.from) ? made : null);
  desk.drill = next.item && next;
  if (next.item) prepare(s, after(next.item.as));
  draw();
}

export function another(): void {
  const g = desk.drill;
  if (!g?.item) return;
  const s = standings(desk.book).find((x) => x.key === g.s.key) ?? g.s;
  begin(s, after(g.item.as));
}

export const leave = (): void => {
  desk.drill = null;
  desk.offered = true;
  draw();
};

function settle(g: Going, right: boolean | null, verdict: Verdict | null = null): void {
  g.right = right;
  g.verdict = verdict;
  g.judging = false;
  const help = g.hinted ? 'hint' : 'none';
  if (g.item) keep(met(desk.book, g.s, { as: g.item.as, help, right }, now()));
  draw();
}

async function answer(g: Going, words: string): Promise<void> {
  const d = g.item;
  const tried = words.trim();
  if (!d || tried === '' || g.judging) return;
  g.tried.push(tried);
  if ([d.answer, ...d.others].some((a) => a !== '' && same(a, tried))) return settle(g, true);
  g.judging = true;
  draw();
  const of = (ja: string): Told => ({ ja, from: g.from });
  const task = d.as === 'turn' ? `Say in Japanese: ${d.en}` : `${WHAT[d.as]?.[1] ?? ''} ${d.line}`;
  const raw = await tell({
    ...{ kind: 'judge', on: desk.page.id, point: g.s.point, tried: here(desk.page, tried) },
    ...{ page: of(d.line), task: of(task), answer: of(d.answer) },
  })?.raw;
  if (desk.drill !== g) return;
  const v = raw ? passVerdict(raw) : null;
  if (v?.fits) return settle(g, true, v);
  // a second try with the rule in view, and after that always the answer
  if (d.as !== 'own' && !g.hinted) {
    g.judging = false;
    g.hinted = true;
    draw();
    return;
  }
  settle(g, v === null && d.as === 'own' ? null : false, v);
}

const WHAT: Partial<Record<Form, [string, string]>> = {
  gap: ['あいているところに、何が入りますか。', 'What goes into the gap?'],
  mend: [
    'ひとつだけ、おかしいところがあります。直してください。',
    'One thing is off in this line. Put it right.',
  ],
  turn: ['日本語で言ってください。', 'Say it in Japanese.'],
  own: ['あなたのことばで、一文。', 'One sentence of your own.'],
};

function solved(d: Drill): (Node | string)[] {
  if (d.as !== 'gap') return [d.answer];
  const [before = '', behind = ''] = d.line.split(HOLE);
  return [before, el('mark', {}, d.answer), behind];
}

export function drillCard(): HTMLElement | null {
  const g = desk.drill;
  if (!g) return null;
  const name = named(g.s.point);
  const d = g.item;
  const head = el(
    'header',
    {},
    both(
      d?.mine ? 'この前のあなたの一文' : '同じ点を、別の文で',
      d?.mine ? 'A line of yours from last time' : 'The same point in another line',
    ),
  );
  if (!d)
    return el(
      'section',
      { className: 'slip drill' },
      head,
      el(
        'p',
        { className: 'soft', attr: { role: 'status' } },
        both('つくっています……', 'Making one for you'),
      ),
    );
  const [ja, en] = WHAT[d.as] ?? ['', ''];
  const foot = el('div', { className: 'foot' });
  const card = el('section', { className: 'slip drill', attr: { 'aria-live': 'polite' } }, head);
  if (g.right !== undefined) {
    const mine = g.tried[g.tried.length - 1] ?? '';
    card.append(
      el('p', { className: 'now', lang: 'ja' }, ...(d.as === 'own' ? [mine] : solved(d))),
      g.right === true
        ? el('p', { className: 'hit' }, both('そのとおり。', 'That’s it.'))
        : g.right === null
          ? el(
              'p',
              { className: 'soft' },
              both('いまは返事がありません。', 'No answer right now. It’s kept.'),
            )
          : el(
              'p',
              { className: 'mine' },
              el('small', {}, 'Yours'),
              el('span', { lang: 'ja' }, mine),
            ),
      el('p', { className: 'why' }, g.verdict?.why || d.why),
      el('p', { className: 'about' }, both(name.ja, name.en)),
    );
    foot.append(
      el(
        'button',
        { className: 'plain', on: { click: another } },
        both('もうひとつ', 'Another one, in another form'),
      ),
      el(
        'button',
        { className: 'small', on: { click: leave } },
        both('ここまで', desk.page.step === 'writing' ? 'Done. On to today’s page' : 'Done'),
      ),
    );
    card.append(foot);
    return card;
  }
  const input = el(d.as === 'gap' ? 'input' : 'textarea', {
    lang: 'ja',
    className: d.as === 'gap' ? 'hole' : 'whole',
    attr: { 'aria-label': en, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' },
  });
  input.maxLength = 160;
  input.value = g.tried.at(-1) ?? (d.as === 'mend' ? d.line : '');
  input.readOnly = g.judging;
  desk.line = () =>
    input.value && !(d.as === 'mend' && input.value === d.line)
      ? { ja: input.value, target: g.s.key }
      : null;
  const [before = '', behind = ''] = d.line.split(HOLE);
  const form = el('form', {
    on: {
      submit: (e) => {
        e.preventDefault();
        void answer(g, input.value);
      },
    },
  });
  form.append(
    el(
      'p',
      { className: 'hint' },
      both(ja, d.en && d.as !== 'own' && d.as !== 'turn' ? `${en} “${d.en}”` : en),
    ),
  );
  if (d.as === 'gap')
    form.append(el('p', { className: 'line', lang: 'ja' }, before, input, behind));
  else {
    if (d.as === 'turn') form.append(el('p', { className: 'line', lang: 'en' }, d.en));
    else if (d.as === 'own') form.append(el('p', { className: 'line', lang: 'ja' }, d.line));
    if (d.as === 'own') form.append(el('p', { className: 'soft' }, d.en));
    form.append(input);
  }
  if (g.hinted) form.append(el('p', { className: 'why' }, `Not quite. ${name.rule}`));
  foot.append(
    el(
      'button',
      { className: 'plain', set: { type: 'button' }, on: { click: leave } },
      both('あとで', 'Later'),
    ),
    el(
      'button',
      { className: 'small', set: { disabled: g.judging } },
      both(g.judging ? '見ています……' : 'これでどう？', g.judging ? 'Looking' : 'Check mine'),
    ),
  );
  form.append(foot);
  card.append(form);
  return card;
}

/** What came back today, if anything did. An offer: it can be put off, and nothing piles up. */
export function offer(): void {
  if (desk.offered || desk.drill || desk.page.step !== 'writing' || desk.page.text !== '') return;
  const first = waiting(desk.book, now().day)[0];
  if (first) begin(first);
}
