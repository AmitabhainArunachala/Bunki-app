import type { Decision, LearnerCard, Place, Standing, Target } from '../core/types';
import type { Given, Question } from '../host/types';
import { createMind, realClock, standInThinker, writeCard } from '../mind/index';
import type { MindPart, Seen } from '../mind/index';
import { createDrawer } from '../record/index';
import type { Drawer } from '../record/index';
import { createStanding } from '../standing/index';
import type { StandingPart } from '../standing/index';
import { createStudy, standInSeat } from '../study/index';
import type { SharedEngine, Study } from '../study/index';
import { STORY, inventedCards, inventedFind, inventedLine, inventedPages } from './invented';
import type { PageEntry } from './invented';
import { createKeeper } from './keeper';
import type { KeepNote } from './keeper';
import { inventedLearner } from './learner';
import type { Learner } from './learner';
import { createLibrary } from './library';
import type { Library } from './library';
import { lookUpAt } from './look-up';
import { askFor, createMemory } from './memory';
import type { Memory } from './memory';
import { createOwnRecord } from './own-record';
import type { OwnRecord } from './own-record';
import { standIns } from './ports';
import type { Ports } from './ports';
import { createTries } from './tries';

/** Everything behind the host, wired once for one learner. It knows no screen and no room. */
export interface Parts {
  learner: Learner;
  ports: Ports;
  library: Library;
  drawer: Drawer;
  /** the one writer of notes; resolves when the note is on the device */
  keep: KeepNote;
  /** the page of a word or a sign, and how well it's known */
  pages: {
    entry(on: Target): PageEntry | undefined;
    standing(on: Target): { eye: Standing; ear: Standing };
  };
  standing: StandingPart;
  memory: Memory;
  mind: MindPart;
  own: OwnRecord;
  /** a word or a place was opened: notes the look-up and says whose page to show, null when nobody has one */
  open(what: Place | Target): Target | null;
  /** An answer came back. Its try is counted here. Only what the study engine handed out itself goes to the engine and
   *  gets a Decision; everybody else's question gets null, whatever it calls itself. */
  answered(question: Question, given: Given): Decision | null;
  /** the learner's card for the mind, written by code from what stands here now */
  card(): LearnerCard;
}

export function createParts(
  options: {
    learner?: Learner;
    ports?: Ports;
    /** the shared study engine; it may come after the first line. Without it no card is asked and nothing is due. */
    engine?: Promise<SharedEngine>;
  } = {},
): Parts {
  // taken in hand before anything is waited for: a file that didn't come must not go unheard
  const engine = Promise.resolve(options.engine ?? null).catch(() => null);
  const ports = options.ports ?? standIns();
  // one clock for everything behind the host: the device's own
  const clock = { ...realClock, now: ports.now };
  const learner = options.learner ?? inventedLearner;
  const library = createLibrary(ports.own);
  const drawer = createDrawer(ports.rows, {
    device: ports.device,
    learner: learner.id,
    texts: library,
  });

  const pages = inventedPages(library.add(STORY.source, STORY.text));
  const order = [...pages.values()].map((page) => page.on);
  const numbers = new Map(order.map((on, n) => [on.id, n]));

  const asks = inventedCards.map((card, i) => askFor(library, `item:invented-${i + 1}`, card));
  let study: Study | null = null;
  const ready = engine.then((here) => {
    if (!here) return;
    const seat = standInSeat(
      asks.map((one) => one.item),
      { learnerTimezone: ports.zone, newPerDayTotal: 3 },
    );
    study = createStudy({ engine: here, seat });
    standing.newDay();
  });
  const memory = createMemory({
    study: () => study,
    ready,
    asks,
    ports,
    changed: (on) => standing.changed(on),
  });
  const standing = createStanding({
    sources: memory,
    answers: memory,
    shelf: {
      size: order.length,
      numberOf: (on) => numbers.get(on.id) ?? null,
      targetAt: (n) => order[n] ?? null,
    },
    // the desk hasn't cut any text yet
    cuts: { cut: () => null },
  });
  const tries = createTries(() => memory.day().day);
  const known = (by: 'eye' | 'ear'): number =>
    order.filter((on) => standing.standing(on)[by].well === 'known').length;

  return {
    learner,
    ports,
    library,
    drawer,
    keep: createKeeper(drawer, ports, tries),
    pages: { entry: (on) => pages.get(on.id), standing: (on) => standing.standing(on) },
    standing,
    memory,
    // no provider is asked: an invented line stands where the small fast one will stand
    mind: createMind(
      { quick: standInThinker('invented-line', [inventedLine], 0, clock) },
      { face: 'aki', clock },
    ),
    own: createOwnRecord(learner.id, ports, () => ({ eye: known('eye'), ear: known('ear') })),
    open(what) {
      if (!('source' in what)) return what;
      const on = inventedFind(what.surface);
      if (!on) return null;
      const word = {
        on,
        reading: pages.get(on.id)?.am.reading ?? '',
        card: asks.find((one) => one.on.id === on.id)?.question.id ?? null,
      };
      memory.lookedUp(on, lookUpAt(what, word, library, ports.now()));
      return on;
    },
    answered(question, given) {
      // a card is asked anew each time the engine hands it out; anybody else's question is the same one all day
      const tryNo = tries.came(memory.asking(question) ?? question.id, given.attempt);
      return memory.answered(question, given, tryNo);
    },
    card: () =>
      writeCard({
        at: ports.now(),
        level: { set: 'N3', reads: 'N3', hears: 'N4', says: 'N5' },
        seen: memory
          .lookUps()
          .map(({ on, note, capture }): Seen => ({ on, note, why: 'looked up', at: capture.ts })),
        read: [],
        due: memory.due(),
        hand: [],
        wishes: [],
        days: { usually: 'evening', minutes: 20 },
      }),
  };
}
