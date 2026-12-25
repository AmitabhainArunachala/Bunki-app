import type { Return, Standing, Target } from '../../core/types';
import type { Host, Room } from '../../host/types';
import { SIX, WELL, manifest } from './manifest';
import type { Linked, WordReads } from './shelf';

export { SIX, WELL, manifest } from './manifest';
export type { Linked, WordEntry, WordReads } from './shelf';

const met = (how: string, s: Standing) =>
  `${how}: ${WELL[s.well]}${s.today ? ' — asked today · 今日の言葉' : ''}`;

/** One page for a word, a kanji, a part, a pattern or a pair: the same six questions, all on one screen. */
export function createWordPage(reads: WordReads, on: Target): Room {
  let root: HTMLElement | null = null;
  let pressed: string | undefined;

  const exit = (): Return => ({
    room: manifest.id,
    scroll: root?.scrollTop ?? 0,
    phase: 'reading',
    ...(pressed ? { focus: pressed } : {}),
  });

  return {
    manifest,
    exit,
    async enter(host: Host, at: HTMLElement, back?: Return) {
      const doc = at.ownerDocument;
      root = at;
      pressed = undefined;
      const el = (tag: string, text?: string, mark?: [string, string]) => {
        const node = doc.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (mark) node.setAttribute(`data-${mark[0]}`, mark[1]);
        return node;
      };
      const button = (text: string, mark: [string, string], press: () => void) => {
        const node = el('button', text, mark);
        node.setAttribute('type', 'button');
        node.addEventListener('click', press);
        return node;
      };
      const section = (key: keyof typeof SIX, ...body: HTMLElement[]) => {
        const node = el('section', undefined, ['q', key]);
        node.append(el('h2', SIX[key]), ...body);
        return node;
      };

      const home = button('Back · 戻る', ['act', 'back'], () => host.leave(exit()));
      const entry = reads.entry(on);
      if (!entry) {
        at.replaceChildren(
          home,
          el('p', 'There is no entry for this yet. · この項目はまだありません。', ['say', 'none']),
        );
        return;
      }

      const doors: HTMLElement[] = [];
      const links = (list: readonly Linked[]) =>
        list.map((l) => {
          const door = button(l.label, ['open', l.on.id], () => {
            pressed = l.on.id;
            void host.open(l.on);
          });
          doors.push(door);
          return door;
        });

      const head = el('p', entry.am.head, ['say', 'head']);
      head.setAttribute('lang', 'ja');
      const am = [head];
      if (entry.am.reading) am.push(el('p', entry.am.reading, ['say', 'reading']));
      am.push(el('p', `${entry.am.en} · ${entry.am.ja}`, ['say', 'meaning']));
      const sound = entry.sound;
      // a sound only when its key is pressed
      if (sound) am.push(button('Hear it · 聞く', ['act', 'play'], () => void host.play(sound)));

      const page = [section('am', ...am)];
      for (const key of ['madeOf', 'inside', 'like'] as const) {
        const list = entry[key];
        if (list?.length) page.push(section(key, ...links(list)));
      }
      if (entry.livesIn?.length)
        page.push(
          section(
            'livesIn',
            ...entry.livesIn.map((l, i) =>
              button(l.line, ['line', String(i)], () => void host.open(l.place)),
            ),
          ),
        );
      const stands = reads.standing(on);
      page.push(
        section(
          'met',
          el('p', met('Reading · 読む', stands.eye), ['say', 'eye']),
          el('p', met('Listening · 聞く', stands.ear), ['say', 'ear']),
        ),
      );

      at.replaceChildren(home, ...page);
      if (back) {
        at.scrollTop = back.scroll;
        const stood = doors.find((d) => d.getAttribute('data-open') === back.focus);
        if (stood) pressed = back.focus;
        stood?.focus();
      }
    },
  };
}
