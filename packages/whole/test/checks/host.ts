/** The one stand-in for the host: it writes down what a room asked of it, and whether the room looked at a time. */
import type { Place, Receipt, Return, Target } from '../../src/core/types';
import type { Given, Host, Met, Playing, Question, Sound } from '../../src/host/types';

export interface Watched {
  host: Host;
  /** the names of the calls, in the order they came */
  calls: string[];
  opened: (Place | Target)[];
  asked: Question[];
  played: Sound[];
  /** how many sounds the room stopped itself */
  stopped: number;
  noted: Met[];
  left: Return[];
  /** every time the room looked at that no room may see */
  datesRead: string[];
  /** what the invented learner gives next; when it's empty, the first choice without help */
  answers: Partial<Given>[];
}

export function standInHost(own: Partial<Pick<Host, 'ask' | 'note'>> = {}): Watched {
  const seen: Omit<Watched, 'host'> = {
    calls: [],
    opened: [],
    asked: [],
    played: [],
    stopped: 0,
    noted: [],
    left: [],
    datesRead: [],
    answers: [],
  };
  const host: Host = {
    async open(what) {
      seen.calls.push('open');
      seen.opened.push(what);
    },
    async ask(question) {
      seen.calls.push('ask');
      seen.asked.push(question);
      if (own.ask) return own.ask(question);
      const first = question.choices?.[0];
      const given: Given = {
        attempt: `attempt-${seen.asked.length}`,
        outcome: 'answer',
        help: [],
        ...(first ? { response: first } : {}),
      };
      return { ...given, ...seen.answers.shift() };
    },
    play(sound): Playing {
      seen.calls.push('play');
      seen.played.push(sound);
      let end: (how: 'ended' | 'stopped' | 'failed') => void = () => {};
      return {
        id: `playing-${seen.played.length}`,
        pause() {},
        resume() {},
        stop() {
          seen.stopped += 1;
          end('stopped');
        },
        done: new Promise((done) => (end = done)),
      };
    },
    async note(met) {
      seen.calls.push('note');
      seen.noted.push(met);
      if (own.note) return own.note(met);
      const receipt: Receipt = { note: `t:${seen.noted.length}`, body: 'stand-in', savedAt: 0 };
      return new Proxy(receipt, {
        get(target, key, self) {
          if (key === 'savedAt' || key === 'server') seen.datesRead.push(`receipt.${key}`);
          return Reflect.get(target, key, self) as unknown;
        },
      });
    },
    leave(back) {
      seen.calls.push('leave');
      seen.left.push(back);
    },
  };
  return Object.assign(seen, { host: Object.freeze(host) });
}
