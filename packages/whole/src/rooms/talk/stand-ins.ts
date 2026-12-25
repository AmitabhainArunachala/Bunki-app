/** Stand-ins for the six parts of a spoken turn. Invented lines, no model, no sound, no outside call. */
import type { DoorCall, Line, LineId, Ms, Proposal } from '../../core/types';
import type { Heard } from '../../host/talk';
import type { Sound, VoiceId } from '../../host/types';
import type { TalkParts } from './sockets';

export const LINES: Line[] = [
  {
    id: 'line:1',
    ja: 'きのうは何をしましたか。',
    reading: 'きのうはなにをしましたか。',
    en: 'What did you do yesterday?',
    rests: [],
  },
  {
    id: 'line:2',
    ja: '映画を見たんですね。どうでしたか。',
    reading: 'えいがをみたんですね。どうでしたか。',
    en: 'So you saw a film. How was it?',
    rests: [],
  },
];

/** A line no check may let through: it has no reading and no English. */
export const UNCHECKED: Line = {
  id: 'line:unchecked',
  ja: '難しい言葉',
  reading: '',
  en: '',
  rests: [],
};

export interface StandIns extends TalkParts {
  cuts: { line: LineId; words: number }[];
  added: number;
}

export function standIns(
  script: (Line | DoorCall)[][] = [[LINES[0]!], [LINES[1]!]],
  proposals: Proposal[] = [],
): StandIns {
  let turnNo = 0;
  const parts: StandIns = {
    cuts: [],
    added: 0,
    ear: {
      async *hear(sound: AsyncIterable<Sound>) {
        const words: Heard[] = [];
        for await (const piece of sound) {
          const [from, to] = piece.cue ?? [0, 0];
          // the stand-in reads the letters out of the ref, as if it had heard them
          words.push({ letters: piece.ref.split('@')[0]!, from, to, sure: 0.9 });
          yield { words: [...words], final: false };
        }
        yield { words: [...words], final: true };
      },
    },
    timing: {
      at(_sound: Sound, heard: Heard[], usual: Ms) {
        const lastWord = heard[heard.length - 1];
        if (!lastWord) return 'go on';
        // a line that stops on a particle cannot end there
        if (/[はがをにでと]$/.test(lastWord.letters)) return 'go on';
        return lastWord.to - lastWord.from > usual ? 'your turn' : 'nod';
      },
    },
    begin() {
      return {
        add() {
          parts.added += 1;
        },
        async *answer() {
          const lines = script[turnNo % script.length] ?? [];
          turnNo += 1;
          for (const line of lines) yield line;
        },
        cut(line: LineId, words: number) {
          parts.cuts.push({ line, words });
        },
      };
    },
    check: {
      pass(line: Line) {
        return line.reading && line.en ? line : null;
      },
    },
    voice: {
      async *say(line: Line, who: VoiceId) {
        const words = (line.reading ?? '').split('。').filter(Boolean);
        yield {
          sound: { ref: `sound:stand-in-${line.id}@0`, voice: who },
          words: words.map((_, i) => ({ n: i + 1, at: i * 400 })),
        };
      },
    },
    judge: {
      look() {
        return Promise.resolve(proposals);
      },
    },
  };
  return parts;
}
