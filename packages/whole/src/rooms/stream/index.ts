import { placeIn } from '../../core/place';
import type { Place, Ref, Return, Target, Words } from '../../core/types';
import type { Host, Playing, Room, RoomManifest } from '../../host/types';

export const manifest: RoomManifest = {
  id: 'stream',
  name: { en: 'The stream', ja: '流れ' },
  step: '6',
  replaces: [],
  plate: { firstLineKB: 40, memoryMB: 60 },
  needs: ['network', 'sound'],
};

/** A set is seven and then it is over. */
export const SET_SIZE = 7;
export type Slot = 'due' | 'taste' | 'easy' | 'surprise';
/** three for words that are due, two to your taste, an easy one again, a surprise */
export const SET_SHAPE: readonly [Slot, number][] = [
  ['due', 3],
  ['taste', 2],
  ['easy', 1],
  ['surprise', 1],
];

export interface Film {
  id: string;
  /** the maker's own player is the host's; the room only names the film */
  address: Ref;
  on: Target;
  slot: Slot;
  place: Place;
  /** filled in by code from an entry of the record, or absent */
  reason?: Words;
}

/** The shelf of step 6. It says which slot a film fills; the room never learns when a card is due. */
export interface Shelf {
  films(): Film[];
}

/** Three, two, one, one, and no word twice. */
export function makeSet(films: readonly Film[]): Film[] {
  const set: Film[] = [];
  const words = new Set<string>();
  for (const [slot, wanted] of SET_SHAPE) {
    let left = wanted;
    for (const film of films) {
      if (left === 0) break;
      if (film.slot !== slot || words.has(film.on.id)) continue;
      set.push(film);
      words.add(film.on.id);
      left -= 1;
    }
    if (left > 0) throw new Error(`the shelf has too few films for the slot "${slot}"`);
  }
  return set;
}

export interface StreamView {
  seen: number;
  over: boolean;
  film?: Film;
}

export interface StreamRoom extends Room {
  /** the learner's touch: every film starts with a touch of its own */
  touch(): Promise<StreamView>;
}

const OVER = { en: 'Seven. That was the set.', ja: '七本。ここまでです。' };
const START = { en: 'Touch to start the first film.', ja: 'ふれると、最初の一本が始まります。' };

/** reads: the shelf of films */
export function createStream(shelf: Shelf = standInShelf): StreamRoom {
  let host: Host | null = null;
  let at: HTMLElement | null = null;
  let set: Film[] = [];
  let seen = 0;
  let playing: Playing | null = null;

  const view = (): StreamView => {
    const film = set[seen - 1];
    return { seen, over: seen >= SET_SIZE, ...(film ? { film } : {}) };
  };
  const draw = (): void => {
    if (!at) return;
    const now = view();
    const line = now.over ? OVER : (now.film?.reason ?? (now.film ? { en: '', ja: '' } : START));
    const doc = at.ownerDocument;
    const put = (tag: string, text: string): HTMLElement => {
      const el = doc.createElement(tag);
      el.textContent = text;
      return el;
    };
    const next = put('button', 'Next film · 次の一本');
    next.addEventListener('click', () => void room.touch().catch(() => undefined));
    at.replaceChildren(
      put('p', `${now.seen}/${SET_SIZE}`),
      put('p', line.ja),
      put('p', line.en),
      ...(now.over ? [] : [next]),
    );
  };

  const room: StreamRoom = {
    manifest,
    async enter(h, el, back) {
      host = h;
      at = el;
      set = makeSet(shelf.films());
      seen = back?.room === manifest.id ? set.findIndex((film) => film.id === back.focus) + 1 : 0;
      draw();
    },
    async touch() {
      if (!host) throw new Error('the stream has not been entered');
      const film = set[seen];
      if (seen >= SET_SIZE || !film) return view();
      playing?.stop();
      seen += 1;
      playing = host.play({ ref: film.address });
      await host.note({
        place: film.place,
        on: film.on,
        by: 'ear',
        gave: 'nothing',
        outcome: 'no-answer',
        help: [],
      });
      draw();
      return view();
    },
    exit() {
      playing?.stop();
      playing = null;
      const film = set[seen - 1];
      const back: Return = {
        room: manifest.id,
        scroll: 0,
        phase: 'reading',
        ...(film ? { focus: film.id } : {}),
      };
      if (at) at.textContent = '';
      host = null;
      at = null;
      return back;
    },
  };
  return room;
}

/** Seven invented films, until the desk's shelves of step 6 stand. No address here leads anywhere.
 *  The slot, the word's entry, the line it's said in, and the reason shown under the film. */
const FILMS: readonly [Slot, string, string, Words][] = [
  [
    'due',
    '9000008:渡る|わたる',
    '橋を渡ると、駅が見えます。',
    { en: 'because you looked up 渡る', ja: '渡るを調べたから' },
  ],
  [
    'due',
    '9000007:端|はし',
    '道の端を歩きましょう。',
    { en: 'because 端 comes round today', ja: '端が今日もどってくるから' },
  ],
  [
    'due',
    '9000003:橋|はし',
    'この橋は百年前に作られました。',
    { en: 'because you mixed up 橋 and 端', ja: '橋と端をまちがえたから' },
  ],
  [
    'taste',
    '9000012:大工|だいく',
    '父は大工です。',
    { en: 'you stayed with this maker last week', ja: '先週この人の動画を最後まで見たから' },
  ],
  [
    'taste',
    '9000013:鉋|かんな',
    '鉋で板を削ります。',
    { en: 'you stayed with this subject', ja: 'この話題が好きだから' },
  ],
  [
    'easy',
    '9000001:雨|あめ',
    '雨がやみました。',
    { en: 'an easy one again', ja: 'もう一度、やさしいのを' },
  ],
  ['surprise', '9000014:鮭|さけ', '朝ご飯に鮭を焼きました。', { en: 'a surprise', ja: 'おまけ' }],
];

export const standInShelf: Shelf = {
  films: () =>
    FILMS.map(([slot, entry, line, reason], i) => {
      const word = entry.slice(entry.indexOf(':') + 1, entry.indexOf('|'));
      return {
        id: `film-${i + 1}`,
        address: `stand-in:film-${i + 1}@0`,
        on: { kind: 'word', id: `entry:${entry}#s1` },
        slot,
        place: placeIn(`stand-in:film-${i + 1}@0`, line, word),
        reason,
      };
    }),
};

/** What the pointers of these stand-ins point to. Whoever hands a room its content hands in its texts. */
export const standInTexts: readonly (readonly [Ref, string])[] = FILMS.map(([, , line], i) => [
  `stand-in:film-${i + 1}@0`,
  line,
]);
