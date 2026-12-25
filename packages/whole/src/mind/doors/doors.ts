import type { DoorCall, Id, Proposal, Return } from '../../core/types';
import { checkPage } from './blocks';
import { DOORS, door } from './list';
import { misfit } from './schema';
import { NEVER } from './types';
import type { Asked, Door, Hands, Outcome } from './types';
import type { Wall } from './wall';

export interface DoorsOptions {
  hands: Hands;
  /** does this id stand in our own catalogue? */
  knows: (id: Id) => boolean;
  /** has the learner opened the door for other AIs? */
  otherAIsOpen?: () => boolean;
}

/** Every caller goes through here: fingers, the search field, the test walk, the mind, a browser's helper, other AIs. */
export function createDoors(o: DoorsOptions) {
  const waiting = new Map<Id, { door: Door; input: unknown; from: Return }>();
  let last: (() => Promise<void>) | null = null;
  let n = 0;

  async function run(d: Door, input: unknown, from: Return): Promise<Outcome> {
    const got = await o.hands[d.name](input, from);
    const bad = misfit(d.gives, got.gives, 'gives');
    if (bad) return { kind: 'refused', why: 'the hand gave something else', detail: bad };
    if (d.undo && !got.undo)
      return { kind: 'refused', why: 'the hand gave something else', detail: 'no way back' };
    last = d.undo && got.undo ? got.undo : null;
    return { kind: 'done', door: d.name, gives: got.gives, undo: d.undo };
  }

  async function call(name: string, input: unknown, asked: Asked): Promise<Outcome> {
    const d = door(name);
    if (!d) {
      const never = (NEVER as readonly string[]).includes(name);
      return { kind: 'refused', why: never ? 'never on the list' : 'not on the list' };
    }
    if (asked.caller === 'other-ai' || asked.caller === 'browser-helper') {
      if (!o.otherAIsOpen?.()) return { kind: 'refused', why: 'this door is shut for other AIs' };
      if (d.effect !== 'looks') return { kind: 'refused', why: 'other AIs only look' };
    }
    const bad = misfit(d.takes, input);
    if (bad) return { kind: 'refused', why: 'the input does not fit', detail: bad };
    if (d.name === 'make_page') {
      const page = checkPage((input as { blocks: unknown }).blocks, o.knows);
      if (!page.ok)
        return {
          kind: 'refused',
          why: 'the page does not fit',
          detail: `block ${page.at}: ${page.why}`,
        };
    }
    const touched = asked.caller === 'finger' || asked.caller === 'walk';
    const straight =
      touched ||
      d.asks === 'never' ||
      (d.asks === 'if the mind thought of it' && asked.idea === 'yours');
    if (straight) return run(d, input, asked.from);
    n += 1;
    const button = `button:${n}`;
    waiting.set(button, { door: d, input, from: asked.from });
    return { kind: 'button', door: d.name, button, says: d.says };
  }

  return {
    list: DOORS,
    call,
    /** The mind's way in. Struck proposals come back as null: nobody sees them. */
    async propose(
      p: Extract<Proposal, DoorCall>,
      wall: Wall,
      from: Return,
    ): Promise<Outcome | null> {
      const said = wall.ask(p);
      if (!said.pass) return null;
      return call(p.door, p.input, { caller: 'mind', idea: said.idea, from });
    },
    /** The learner's touch on a button. A button does its one thing once. */
    async press(button: Id): Promise<Outcome> {
      const w = waiting.get(button);
      if (!w) return { kind: 'refused', why: 'no such button' };
      waiting.delete(button);
      return run(w.door, w.input, w.from);
    },
    /** One touch takes the last noted thing back. */
    async undo(): Promise<Outcome | { kind: 'undone' }> {
      if (!last) return { kind: 'refused', why: 'nothing to undo' };
      const back = last;
      last = null;
      await back();
      return { kind: 'undone' };
    },
    waiting: (): number => waiting.size,
  };
}
export type Doors = ReturnType<typeof createDoors>;
