import type { House } from './house';
import {
  STATUS,
  type Answered,
  type Asked,
  type Copy,
  type Handed,
  type Refusal,
  type Send,
} from './types';

const no = (why: Refusal, more: Record<string, unknown> = {}): Answered => ({
  status: STATUS[why],
  body: { why, ...more },
});
const yes = (body: unknown): Answered => ({ status: 200, body });

const isHanded = (x: unknown): x is Handed => {
  const h = x as Partial<Handed> | null;
  return (
    typeof h === 'object' &&
    h !== null &&
    typeof h.device === 'string' &&
    Number.isInteger(h.n) &&
    Number.isInteger(h.epoch) &&
    (h.kind === 'note' || h.kind === 'answer') &&
    typeof h.at === 'number' &&
    typeof h.body === 'string'
  );
};

/** The door of the server: one function from a request to an answer. The same one stands behind 127.0.0.1 and in the tests. */
export function createDoor(house: House): Send {
  return async (asked: Asked): Promise<Answered> => {
    const [, learner = '', verb = ''] = asked.path.split('/');
    const key = asked.key ?? '';
    const body = (asked.body ?? {}) as Record<string, unknown>;
    const device = typeof body['device'] === 'string' ? body['device'] : '';
    if (asked.engine !== house.engine) return no('old-engine', { engine: house.engine });

    if (verb === 'found') {
      const made = house.found(learner, key);
      return typeof made === 'string' ? no(made) : yes({ learner });
    }
    if (verb === 'back') {
      const made = house.putBack(body['copy'] as Copy, key);
      return typeof made === 'string'
        ? no(made)
        : yes({ learner: made.learner, last: made.last() });
    }

    const store = house.enter(learner, key);
    if (typeof store === 'string') return no(store);

    if (verb === 'pair' || verb === 'retire') {
      const done = verb === 'pair' ? store.pair(device) : store.retire(device);
      return done.ok ? yes({ epoch: done.epoch, last: done.last }) : no(done.why);
    }
    if (verb === 'rights') return yes(store.rights(device));
    if (verb === 'spent') return yes(store.spent());
    if (verb === 'in' || verb === 'return') {
      const items = Array.isArray(body['items']) ? body['items'] : [];
      if (!items.every(isHanded)) return no('changed');
      return yes({ taken: store.takeIn(device, items, verb === 'in' ? 'front' : 'return') });
    }
    if (verb === 'out') {
      const since = Number.isInteger(body['since']) ? (body['since'] as number) : 0;
      const page = store.handOut(device, Math.max(0, since));
      return typeof page === 'string' ? no(page) : yes(page);
    }
    if (verb === 'copy') return yes(store.copy(house.engine));
    if (verb === 'forget') {
      const gone = house.forget(learner, key);
      return gone === true ? yes({ gone: true }) : no(gone);
    }
    return no('not-found');
  };
}
