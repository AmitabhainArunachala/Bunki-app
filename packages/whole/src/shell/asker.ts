import type { Id, Ms, Ref } from '../core/types';
import type { Given, Question } from '../host/types';

export class QuestionLeft extends Error {
  constructor(readonly question: Id) {
    super(`the learner went on before ${question} was answered`);
    this.name = 'QuestionLeft';
  }
}

export interface Asker {
  /** puts one question in front of the learner, beside the room and never inside it */
  show(question: Question): Promise<Given>;
  /** the learner goes elsewhere: the open question is taken away, and nothing is noted for it */
  drop(): void;
}

const SAYS = {
  written: 'Written · 書きました',
  thought: 'I have it · 分かりました',
  unknown: "I don't know · 分かりません",
} as const;

export function createAsker(parts: {
  at: HTMLElement;
  words(ref: Ref): string | null;
  now(): Ms;
  newId(): Id;
}): Asker {
  const { at, now } = parts;
  let open: { id: Id; left(why: QuestionLeft): void } | null = null;

  const words = (ref: Ref): string => {
    const found = parts.words(ref);
    if (found === null) throw new RangeError(`nobody has the words of ${ref}`);
    return found;
  };

  return {
    async show(question) {
      const doc = at.ownerDocument;
      // every word is looked up first: a question with a hole in it is never shown
      const asks = doc.createElement('p');
      asks.setAttribute('data-question', question.id);
      asks.textContent = words(question.prompt);
      const shownAt = now();
      const given = await new Promise<Omit<Given, 'attempt' | 'took'>>((resolve, reject) => {
        const button = (text: string, answer: Omit<Given, 'attempt' | 'took'>): HTMLElement => {
          const el = doc.createElement('button');
          el.setAttribute('type', 'button');
          el.setAttribute('data-answer', answer.response ?? answer.outcome);
          el.textContent = text;
          el.addEventListener('click', () => resolve(answer));
          return el;
        };
        const choices = (question.choices ?? []).map((ref) =>
          button(words(ref), { outcome: 'answer', response: ref, help: [] }),
        );
        const without =
          choices.length > 0
            ? []
            : [
                button(question.ability === 'write' ? SAYS.written : SAYS.thought, {
                  outcome: 'answer',
                  help: [],
                }),
              ];
        const unknown = button(SAYS.unknown, { outcome: 'no-answer', help: [] });
        open = { id: question.id, left: reject };
        at.replaceChildren(asks, ...choices, ...without, unknown);
      }).finally(() => {
        open = null;
        at.replaceChildren();
      });
      return { attempt: parts.newId(), ...given, took: Math.max(0, Math.round(now() - shownAt)) };
    },
    drop() {
      open?.left(new QuestionLeft(open.id));
    },
  };
}
