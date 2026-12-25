import { NOTE_FORM } from '../core/checks';
import { fingerprint } from '../core/fingerprint';
import type { Encounter, Id, Receipt } from '../core/types';
import type { Met } from '../host/types';
import type { Drawer, Refusal } from '../record/index';
import type { Ports } from './ports';
import type { Tries } from './tries';

/** resolves when the note is on the device */
export type KeepNote = (met: Met) => Promise<Receipt>;

export class NotKept extends Error {
  constructor(readonly reason: readonly Refusal[]) {
    super(`the note was not kept: ${reason.join(', ')}`);
    this.name = 'NotKept';
  }
}

/** The one writer of notes. A room hands over what the learner met; who, when, which attempt and which try is written
 *  here. The same thing handed over again is the same note. */
export function createKeeper(
  drawer: Drawer,
  ports: Pick<Ports, 'device' | 'zone' | 'now' | 'newId' | 'own'>,
  tries: Pick<Tries, 'of'>,
): KeepNote {
  /** what was handed over and isn't kept yet, with the attempt it goes under */
  const onTheWay = new Map<string, Id>();

  return async ({ attempt: answer, said, ...met }) => {
    const tryNo = answer === undefined ? 1 : tries.of(answer);
    if (tryNo === null) throw new NotKept(['unknown-attempt']);
    const deed = JSON.stringify([met, said, answer]);
    const attempt = answer ?? onTheWay.get(deed) ?? ports.newId();
    onTheWay.set(deed, attempt);

    const response =
      said === undefined ? met.response : await ports.own.keep(said, `${ports.device}-${attempt}`);
    const body: Encounter = { ...met, tryNo, ...(response === undefined ? {} : { response }) };
    const kept = await drawer.write({
      form: NOTE_FORM,
      learner: drawer.learner,
      epoch: 0,
      base: 0,
      seen: [],
      at: ports.now(),
      zone: ports.zone,
      rules: 'day-turns-at-four',
      kind: 'encounter',
      attempt: { device: ports.device, id: attempt },
      body,
    });
    if (!kept.ok) throw new NotKept(kept.reason);
    onTheWay.delete(deed);
    return { note: kept.row.key, body: fingerprint(kept.row.bytes), savedAt: kept.row.at };
  };
}
