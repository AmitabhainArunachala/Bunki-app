import { placeIn } from '../../core/place';
import type { Place, Ref, Return, Target, Words } from '../../core/types';
import type { Given, Host, Met, Room, RoomManifest } from '../../host/types';

export const manifest: RoomManifest = {
  id: 'papers',
  name: { en: 'The papers', ja: '試験' },
  step: '8',
  replaces: [],
  plate: { firstLineKB: 40, memoryMB: 40 },
  needs: [],
};

export interface PaperQuestion {
  id: string;
  on: Target;
  place: Place;
  asks: Words;
  prompt: Ref;
  choices: { ref: Ref; text: string }[];
  right: Ref;
}

export interface Paper {
  id: string;
  title: Words;
  questions: readonly PaperQuestion[];
}

/** A paper must not be won without Japanese. The first thing code can check: the longest answer is not the right one
 *  more often than chance allows. An empty list is a pass. */
export function paperFaults(paper: Paper): string[] {
  const faults: string[] = [];
  let longest = 0;
  let chance = 0;
  for (const question of paper.questions) {
    const right = question.choices.find((choice) => choice.ref === question.right);
    if (!right) {
      faults.push(`${question.id}: the right answer is not among the choices`);
      continue;
    }
    const most = Math.max(...question.choices.map((choice) => choice.text.length));
    if (right.text.length === most) longest += 1;
    chance += 1 / question.choices.length;
  }
  if (paper.questions.length > 1 && longest > Math.ceil(chance)) {
    faults.push(`the longest answer is right ${longest} times in ${paper.questions.length}`);
  }
  return faults;
}

export interface PapersView {
  question?: PaperQuestion;
  answered: number;
  missed: Target[];
  finished: boolean;
}

export interface PapersRoom extends Room {
  /** the next question of the paper: one question through the host, one note */
  answer(): Promise<PapersView>;
}

const END = 'end';
const FINISHED = { en: 'The paper is handed in.', ja: '答案を出しました。' };

function met(question: PaperQuestion, given: Given): Met {
  return {
    place: question.place,
    on: question.on,
    asked: question.id,
    by: 'eye',
    gave: given.outcome === 'answer' ? 'keys' : 'nothing',
    outcome: given.outcome,
    help: given.help,
    attempt: given.attempt,
    ...(given.response ? { response: given.response } : {}),
    ...(given.took === undefined ? {} : { took: given.took }),
  };
}

/** reads: one paper */
export function createPapers(paper: Paper = standInPaper): PapersRoom {
  const faults = paperFaults(paper);
  if (faults.length > 0)
    throw new Error(`the paper "${paper.id}" is refused: ${faults.join('; ')}`);
  const { questions } = paper;
  let host: Host | null = null;
  /** an answer whose note isn't kept yet: it's handed over again and not asked again */
  let given: Given | null = null;
  let at: HTMLElement | null = null;
  let n = 0;
  let missed: Target[] = [];

  const view = (): PapersView => {
    const question = questions[n];
    return { answered: n, missed, finished: !question, ...(question ? { question } : {}) };
  };
  const draw = (): void => {
    if (!at) return;
    const line = questions[n]?.asks ?? FINISHED;
    const doc = at.ownerDocument;
    const put = (tag: string, text: string): HTMLElement => {
      const el = doc.createElement(tag);
      el.textContent = text;
      return el;
    };
    const go = put('button', 'Answer · 答える');
    go.addEventListener('click', () => void room.answer().catch(() => undefined));
    at.replaceChildren(
      put('h2', `${paper.title.ja} · ${paper.title.en}`),
      put('p', line.ja),
      put('p', line.en),
      ...(questions[n] ? [go] : []),
    );
  };

  const room: PapersRoom = {
    manifest,
    async enter(h, el, back) {
      host = h;
      at = el;
      given = null;
      missed = [];
      const focus = back?.room === manifest.id ? back.focus : undefined;
      n =
        focus === END
          ? questions.length
          : Math.max(
              0,
              questions.findIndex((q) => q.id === focus),
            );
      draw();
    },
    async answer() {
      if (!host) throw new Error('the papers have not been entered');
      const question = questions[n];
      if (!question) return view();
      given ??= await host.ask({
        id: question.id,
        on: question.on,
        ability: 'read',
        prompt: question.prompt,
        choices: question.choices.map((choice) => choice.ref),
        place: question.place,
      });
      await host.note(met(question, given));
      if (questions[n] !== question) return view();
      if (given.response !== question.right) missed = [...missed, question.on];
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
        focus: questions[n]?.id ?? END,
      };
      if (at) at.textContent = '';
      host = null;
      at = null;
      return back;
    },
  };
  return room;
}

const ask = (
  id: string,
  entry: string,
  ja: string,
  en: string,
  texts: [string, string, string],
  right: 0 | 1 | 2,
): PaperQuestion => {
  const choices = texts.map((text, i) => ({ ref: `stand-in:${id}-${i}@0` as Ref, text }));
  return {
    id,
    on: { kind: 'word', id: `entry:${entry}#s1` },
    // the whole line is the place: the word itself is what's missing in it
    place: placeIn(`stand-in:${id}@0`, ja),
    asks: { ja, en },
    prompt: `stand-in:${id}-prompt@0`,
    choices,
    right: `stand-in:${id}-${right}@0`,
  };
};

/** Three invented questions, until the desk's papers of step 8 stand. */
export const standInPaper: Paper = {
  id: 'stand-in-paper',
  title: { en: 'A first paper', ja: 'はじめての試験' },
  questions: [
    ask(
      'paper-1',
      '9000007:端|はし',
      '道の（　）を歩いてください。',
      'Please walk along the ( ) of the road.',
      ['端', '橋', '箸'],
      0,
    ),
    ask(
      'paper-2',
      '9000008:渡る|わたる',
      '橋を（　）。',
      '( ) the bridge.',
      // neither of the other two can take を with a bridge
      ['すわる', 'わたる', 'あつまる'],
      1,
    ),
    ask(
      'paper-3',
      '9000009:傘|かさ',
      '雨なので（　）を持っていきます。',
      'It is raining, so I will take an ( ).',
      ['かさ', 'くつ', 'ぼうし'],
      0,
    ),
  ],
};

/** What the pointers of these stand-ins point to. Whoever hands a room its content hands in its texts. */
export const standInTexts: readonly (readonly [Ref, string])[] = standInPaper.questions.flatMap(
  (question) => [
    [question.place.source, question.place.surface] as const,
    [question.prompt, `${question.asks.ja}\n${question.asks.en}`] as const,
    ...question.choices.map((choice) => [choice.ref, choice.text] as const),
  ],
);
