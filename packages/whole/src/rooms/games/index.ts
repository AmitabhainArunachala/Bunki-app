import { placeIn } from '../../core/place';
import type { Place, Ref, Return, Target, Words } from '../../core/types';
import type { Given, Host, Met, Room, RoomManifest } from '../../host/types';

export const manifest: RoomManifest = {
  id: 'games',
  name: { en: 'Games', ja: 'あそび' },
  step: '9',
  replaces: [],
  plate: { firstLineKB: 30, memoryMB: 30 },
  needs: [],
};

/** One round of 切, the first game: where does the line cut? */
export interface Cut {
  id: string;
  on: Target;
  place: Place;
  line: Words;
  prompt: Ref;
  choices: { ref: Ref; text: string }[];
  right: Ref;
}

export interface GamesView {
  round?: Cut;
  missed: Target[];
  over: boolean;
}

export interface GamesRoom extends Room {
  /** one round: one question through the host and one note. A miss is noted like everything else. */
  play(): Promise<GamesView>;
}

const END = 'end';
const OVER = { en: 'That was the game.', ja: 'ここまでです。' };

function met(round: Cut, given: Given): Met {
  return {
    place: round.place,
    on: round.on,
    asked: round.id,
    by: 'eye',
    gave: given.outcome === 'answer' ? 'keys' : 'nothing',
    outcome: given.outcome,
    help: given.help,
    attempt: given.attempt,
    ...(given.response ? { response: given.response } : {}),
    ...(given.took === undefined ? {} : { took: given.took }),
  };
}

/** reads: the rounds of a game */
export function createGames(rounds: readonly Cut[] = standInCuts): GamesRoom {
  let host: Host | null = null;
  /** an answer whose note isn't kept yet: it's handed over again and not asked again */
  let given: Given | null = null;
  let at: HTMLElement | null = null;
  let n = 0;
  let missed: Target[] = [];

  const view = (): GamesView => {
    const round = rounds[n];
    return { missed, over: !round, ...(round ? { round } : {}) };
  };
  const draw = (): void => {
    if (!at) return;
    const doc = at.ownerDocument;
    const put = (tag: string, text: string): HTMLElement => {
      const el = doc.createElement(tag);
      el.textContent = text;
      return el;
    };
    const go = put('button', 'Cut it · 切る');
    go.addEventListener('click', () => void room.play().catch(() => undefined));
    const line = rounds[n]?.line ?? OVER;
    at.replaceChildren(put('p', line.ja), put('p', line.en), ...(rounds[n] ? [go] : []));
  };

  const room: GamesRoom = {
    manifest,
    async enter(h, el, back) {
      host = h;
      at = el;
      given = null;
      missed = [];
      const focus = back?.room === manifest.id ? back.focus : undefined;
      n =
        focus === END
          ? rounds.length
          : Math.max(
              0,
              rounds.findIndex((r) => r.id === focus),
            );
      draw();
    },
    async play() {
      if (!host) throw new Error('the games have not been entered');
      const round = rounds[n];
      if (!round) return view();
      given ??= await host.ask({
        id: round.id,
        on: round.on,
        ability: 'read',
        prompt: round.prompt,
        choices: round.choices.map((choice) => choice.ref),
        place: round.place,
      });
      await host.note(met(round, given));
      if (rounds[n] !== round) return view();
      if (given.response !== round.right) missed = [...missed, round.on];
      given = null;
      n += 1;
      draw();
      return view();
    },
    exit() {
      const back: Return = {
        room: manifest.id,
        scroll: 0,
        phase: 'reading',
        focus: rounds[n]?.id ?? END,
      };
      if (at) at.textContent = '';
      host = null;
      at = null;
      return back;
    },
  };
  return room;
}

const cut = (
  id: string,
  entry: string,
  ja: string,
  en: string,
  cuts: [right: string, wrong: string],
): Cut => ({
  id,
  on: { kind: 'word', id: `entry:${entry}#s1` },
  place: placeIn(`stand-in:${id}@0`, ja),
  line: { ja: `どこで切る？ ${ja}`, en: `Where does it cut? ${en}` },
  prompt: `stand-in:${id}-prompt@0`,
  choices: cuts.map((text, i) => ({ ref: `stand-in:${id}-${i}@0` as Ref, text })),
  right: `stand-in:${id}-0@0`,
});

/** Two invented rounds, until 切 has its own lines from the desk. */
export const standInCuts: readonly Cut[] = [
  cut(
    'cut-garden',
    '9000010:庭|にわ',
    'にわにはにわとりがいる',
    'There is a chicken in the garden.',
    ['にわには・にわとりが・いる', 'にわに・はにわとりが・いる'],
  ),
  cut('cut-here', '9000011:履物|はきもの', 'ここではきものをぬぐ', 'Take off your shoes here.', [
    'ここで・はきものを・ぬぐ',
    'ここでは・きものを・ぬぐ',
  ]),
];

/** What the pointers of these stand-ins point to. Whoever hands a room its content hands in its texts. */
export const standInTexts: readonly (readonly [Ref, string])[] = standInCuts.flatMap((round) => [
  [round.place.source, round.place.surface] as const,
  [round.prompt, `${round.line.ja}\n${round.line.en}`] as const,
  ...round.choices.map((choice) => [choice.ref, choice.text] as const),
]);
