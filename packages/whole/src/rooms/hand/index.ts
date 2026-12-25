import { placeIn } from '../../core/place';
import type { Place, Ref, Return, Target, Words } from '../../core/types';
import type { Given, Host, Met, Room, RoomManifest } from '../../host/types';

export const manifest: RoomManifest = {
  id: 'hand',
  name: { en: 'The hand', ja: '手' },
  step: '8',
  replaces: [],
  plate: { firstLineKB: 40, memoryMB: 40 },
  needs: ['pen'],
};

/** The strokes the app has. The real one wraps prototypes/corridor/modules/stroke-player.mjs (getStrokePaths). */
export interface Strokes {
  /** the paths of one sign in their order, or null where the app has none */
  of(sign: string): readonly string[] | null;
}

export interface Sign {
  sign: string;
  meaning: Words;
  prompt: Ref;
  place: Place;
}

export interface HandView {
  sign?: Sign;
  /** shown only after the sheet has come back */
  strokes?: readonly string[];
  plain?: Words;
  done: boolean;
}

export interface HandRoom extends Room {
  /** one sign: an empty sheet through the host, one note, then the strokes to compare with */
  write(): Promise<HandView>;
}

const END = 'end';
const DONE = { en: 'That was the last sign.', ja: 'これで終わりです。' };
/** the plain word where the app has no strokes for a sign */
export const NO_STROKES = {
  en: 'There is no stroke order for this sign yet.',
  ja: 'この字の書き順はまだありません。',
};

const target = (sign: string): Target => ({ kind: 'kanji', id: `kanji:${sign}` });

function met(sign: Sign, given: Given): Met {
  return {
    place: sign.place,
    on: target(sign.sign),
    by: 'eye',
    gave: given.outcome === 'answer' ? 'hand' : 'nothing',
    outcome: given.outcome,
    help: given.help,
    attempt: given.attempt,
    ...(given.response ? { response: given.response } : {}),
    ...(given.took === undefined ? {} : { took: given.took }),
  };
}

/** reads: the strokes the app has, and the signs to write */
export function createHand(
  strokes: Strokes = standInStrokes,
  signs: readonly Sign[] = standInSigns,
): HandRoom {
  let host: Host | null = null;
  /** an answer whose note isn't kept yet: it's handed over again and not asked again */
  let given: Given | null = null;
  let at: HTMLElement | null = null;
  let n = 0;
  let shown: HandView = { done: false };

  const draw = (): void => {
    if (!at) return;
    const line = shown.plain ?? shown.sign?.meaning ?? signs[n]?.meaning ?? DONE;
    const doc = at.ownerDocument;
    const put = (tag: string, text: string): HTMLElement => {
      const el = doc.createElement(tag);
      el.textContent = text;
      return el;
    };
    const go = put('button', 'Write · 書く');
    go.addEventListener('click', () => void room.write().catch(() => undefined));
    const compare = shown.strokes ? [`${shown.sign?.sign ?? ''} ${shown.strokes.length}`] : [];
    at.replaceChildren(
      ...[...compare, line.ja, line.en].map((text) => put('p', text)),
      ...(shown.done ? [] : [go]),
    );
  };

  const room: HandRoom = {
    manifest,
    async enter(h, el, back) {
      host = h;
      at = el;
      given = null;
      shown = { done: false };
      const focus = back?.room === manifest.id ? back.focus : undefined;
      const i = signs.findIndex((s) => s.sign === focus);
      const revealed = back?.phase === 'revealed' ? signs[i] : undefined;
      const paths = revealed ? strokes.of(revealed.sign) : null;
      if (revealed && paths) {
        n = i + 1;
        shown = { sign: revealed, strokes: paths, done: n >= signs.length };
      } else {
        n = focus === END ? signs.length : Math.max(0, i);
      }
      draw();
    },
    async write() {
      if (!host) throw new Error('the hand has not been entered');
      const sign = signs[n];
      if (!sign) {
        shown = { done: true };
        draw();
        return shown;
      }
      const paths = strokes.of(sign.sign);
      if (!paths) {
        n += 1;
        shown = { sign, plain: NO_STROKES, done: n >= signs.length };
        draw();
        return shown;
      }
      given ??= await host.ask({
        id: `write-${sign.sign}`,
        on: target(sign.sign),
        ability: 'write',
        prompt: sign.prompt,
        place: sign.place,
      });
      await host.note(met(sign, given));
      if (signs[n] !== sign) return shown;
      given = null;
      // only now: a sign that was left half-written is asked again
      n += 1;
      shown = { sign, strokes: paths, done: n >= signs.length };
      draw();
      return shown;
    },
    exit() {
      const back: Return = {
        room: manifest.id,
        scroll: 0,
        phase: shown.strokes ? 'revealed' : 'reading',
        focus: (shown.strokes ? shown.sign?.sign : undefined) ?? signs[n]?.sign ?? END,
      };
      if (at) at.textContent = '';
      host = null;
      at = null;
      return back;
    },
  };
  return room;
}

const sign = (s: string, en: string, ja: string): Sign => ({
  sign: s,
  meaning: { en, ja },
  prompt: `stand-in:write-${s}-prompt@0`,
  place: placeIn(`stand-in:write-${s}@0`, s),
});

/** Three signs, for this scaffold. */
export const standInSigns: readonly Sign[] = [
  sign('一', 'one', 'いち'),
  sign('二', 'two', 'に'),
  sign('端', 'edge', 'はし'),
];

/** What the pointers of these stand-ins point to. Whoever hands a room its content hands in its texts. */
export const standInTexts: readonly (readonly [Ref, string])[] = standInSigns.flatMap((one) => [
  [one.place.source, one.sign] as const,
  // the sign itself isn't in the question: it's written from memory
  [one.prompt, `${one.meaning.ja}\n${one.meaning.en}`] as const,
]);

/** Straight lines drawn for this scaffold on the 109-point sheet. No stroke data of anybody is copied here. */
export const standInStrokes: Strokes = {
  of: (s) =>
    ({ 一: ['M12,54 L97,54'], 二: ['M26,34 L83,34', 'M12,78 L97,78'] })[s as '一' | '二'] ?? null,
};
