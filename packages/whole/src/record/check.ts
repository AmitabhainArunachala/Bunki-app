/** Our own check, in front of the list. The shape is the core's; whether a text is the learner's own is asked here. */
import { isObj } from '../core/gate';
import type { Checked } from '../core/gate';
import { checkEncounter, checkJudgment } from '../core/checks';
import { isRef } from '../core/keys';
import { checkRange } from '../core/letters';
import type { Encounter } from '../core/types';
import type { Draft, Texts } from './types';

const codes = (checked: Checked<unknown>): string[] =>
  checked.ok ? [] : checked.faults.map((fault) => fault.code);

function encounterFaults(body: unknown, texts: Texts): string[] {
  const place = isObj(body) && isObj(body['place']) ? body['place'] : {};
  const source = place['source'];
  const found = isRef(source) ? texts.look(source) : null;
  // a text of ours is compared letter for letter
  const shape = codes(checkEncounter(body, found && !found.own ? found.text : undefined));
  if (shape.length > 0) return shape;
  if (!found) return ['text-unknown'];
  const met = body as Encounter;
  // the pointer is right and the letters may even fit, but it was another text
  if (met.place.sha256 !== found.sha256) return ['other-edition'];
  const faults: string[] = [];
  if (found.own) {
    // the learner's own words never stand in a note, only a pointer to them
    faults.push(...codes(checkRange(found.text, met.place.range)));
    if (!isRef(met.place.surface) || !texts.own(met.place.surface)) faults.push('own-text-inside');
  }
  if (met.response !== undefined && !texts.own(met.response) && !texts.look(met.response))
    faults.push('pointer-missing');
  return faults;
}

export function draftFaults(draft: Draft<unknown>, texts: Texts): string[] {
  if (draft.kind === 'encounter') return encounterFaults(draft.body, texts);
  if (draft.kind === 'judgment') return codes(checkJudgment(draft.body));
  return draft.kind === 'control' ? [] : ['not-in-the-list'];
}
