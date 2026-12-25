/** The talk as a room: it draws, reacts and asks through the Host. It writes nothing itself. */
import type { Encounter, Line, Return } from '../../core/types';
import type { Turn } from '../../host/talk';
import type { Host, Playing, Room, RoomManifest, Sound } from '../../host/types';
import { oneLineToMend, type OwnLine } from './mend';
import { isLine, type TalkReads } from './sockets';
import { begin, step, type Effect, type Mode, type TalkEvent, type TurnState } from './turn';

export const manifest: RoomManifest = {
  id: 'talk',
  name: { en: 'Talk', ja: '会話' },
  step: '4',
  replaces: ['prototypes/corridor/speak.js', 'prototypes/corridor/speak-core.mjs'],
  plate: { firstLineKB: 60, memoryMB: 40 },
  needs: ['network', 'microphone', 'sound'],
};

export interface TalkRoom extends Room {
  send(event: TalkEvent): void;
  hear(sound: AsyncIterable<Sound>): Promise<void>;
  /** resolves when nothing of ours is under way */
  settled(): Promise<void>;
  state(): TurnState;
  struck(): number;
}

/** Plain and warm: paper, ink, one accent. */
const LOOK =
  'font: 17px/1.8 serif; background: #fbf6ec; color: #2b2622; padding: 1.25rem; border-radius: 14px; max-width: 40rem';

const WORDS = {
  heard: 'heard 聞こえた',
  written: 'written 書いた',
  send: 'Send 送る',
  speak: 'Speak 話す',
  write: 'Write 書く',
  pass: 'Not this time 今回は答えない',
  end: 'End 終わる',
  nod: 'うん',
  late: 'One moment. 少々お待ちください。',
  micDead:
    'The microphone gives no sound. You can go on in writing. マイクから音が届いていません。文字で続けられます。',
  mend: 'One line to mend 直す一文',
  mended: 'Mended 直した',
  leave: 'Leave it そのままにする',
  nothing: 'Nothing to mend today. 今日は直すところはありません。',
} as const;

/** Stands at the top before anybody has spoken. */
export const OPENING: Line = {
  id: 'line:talk-opening',
  ja: '何でも話してください。',
  en: 'Talk about anything you like.',
  reading: 'なんでもはなしてください。',
  rests: [],
};

export function talkRoom(reads: TalkReads): TalkRoom {
  let state = begin(reads.device, 'written', reads.usual);
  let turn: Turn | null = null;
  let host: Host | null = null;
  let root: HTMLElement | null = null;
  let lines: HTMLElement | null = null;
  let notice: HTMLElement | null = null;
  let mendBox: HTMLElement | null = null;
  let mine: HTMLElement | null = null;
  let playing: Playing | null = null;
  let round = 0;
  let struck = 0;
  let work: Promise<void> = Promise.resolve();
  let lastOurs = OPENING;
  let own: OwnLine[] = [];

  const make = (tag: string, text = '', part = ''): HTMLElement => {
    const el = root!.ownerDocument.createElement(tag);
    el.textContent = text;
    if (part) el.setAttribute('data-part', part);
    return el;
  };
  const button = (text: string, part: string, on: () => void): HTMLElement => {
    const el = make('button', text, part);
    el.addEventListener('click', on);
    return el;
  };
  const after = (job: () => Promise<void>): void => {
    work = work.then(job).catch(() => undefined);
  };

  function drawOurs(line: Line): void {
    const li = make('li', '', 'ours');
    li.append(
      make('p', line.ja, 'ja'),
      make('p', line.reading ?? '', 'reading'),
      make('p', line.en, 'en'),
    );
    lines?.append(li);
    lastOurs = line;
  }

  async function answer(): Promise<void> {
    if (!turn) return;
    const my = ++round;
    let current: Line | null = null;
    for await (const piece of turn.answer()) {
      if (my !== round) return;
      if (!isLine(piece)) continue;
      const line = reads.check.pass(piece);
      if (!line) {
        struck += 1;
        continue;
      }
      current = line;
      send({ is: 'first-words', at: reads.passed(), line: line.id });
      drawOurs(line);
      if (state.mode !== 'spoken') continue;
      for await (const part of reads.voice.say(line, reads.who)) {
        if (my !== round) return;
        playing = host!.play(part.sound);
        for (const w of part.words) send({ is: 'word', at: reads.passed(), line: line.id, n: w.n });
        if ((await playing.done) !== 'ended') return;
      }
    }
    if (my === round && current) send({ is: 'line-ended', at: reads.passed(), line: current.id });
  }

  async function mend(): Promise<void> {
    const found = oneLineToMend(own, await reads.judge.look(reads.talk));
    struck += found.struck;
    const done = () => send({ is: 'mended', at: reads.passed() });
    if (!found.mend) {
      mendBox?.replaceChildren(make('p', WORDS.nothing, 'nothing'));
      done();
      return;
    }
    mendBox?.replaceChildren(
      make('p', WORDS.mend, 'mend-title'),
      make('p', found.mend.line.text, 'mend-line'),
      make('input', '', 'mend-input'),
      button(WORDS.mended, 'mended', done),
      button(WORDS.leave, 'leave-it', done),
    );
  }

  function note(outcome: Encounter['outcome'], gave: Encounter['gave']): void {
    const text = state.heard.map((h) => h.letters).join('');
    const met = lastOurs;
    const by = state.mode === 'spoken' ? 'ear' : 'eye';
    if (outcome === 'answer') mine = null;
    const to = host;
    after(async () => {
      const receipt = await to?.note({
        place: reads.ours(met),
        by,
        gave,
        outcome,
        help: [],
        ...(outcome === 'answer' ? { said: text } : {}),
      });
      // a line that isn't kept is nowhere a judge could look at it
      if (receipt && outcome === 'answer') own.push({ id: receipt.note, text });
    });
  }

  function apply(effect: Effect): void {
    switch (effect.do) {
      case 'mic':
        reads.mic?.(effect.open);
        break;
      case 'show': {
        if (!mine) {
          mine = make('li', '', 'mine');
          lines?.append(mine);
        }
        mine.textContent = effect.words.map((w) => w.letters).join('');
        mine.setAttribute('data-mark', WORDS[effect.mark]);
        turn?.add(effect.words);
        break;
      }
      case 'nod':
        if (notice) notice.textContent = WORDS.nod;
        break;
      case 'late':
        if (notice) notice.textContent = WORDS.late;
        break;
      case 'write-instead':
        if (notice) notice.textContent = WORDS.micDead;
        break;
      case 'your-turn':
        after(answer);
        break;
      case 'take-back':
        round += 1;
        break;
      case 'hush':
        playing?.stop();
        playing = null;
        break;
      case 'cut':
        round += 1;
        turn?.cut(effect.line, effect.words);
        break;
      case 'note':
        note(effect.outcome, effect.gave);
        break;
      case 'mend':
        after(mend);
        break;
    }
  }

  function send(event: TalkEvent): void {
    const out = step(state, event);
    state = out.state;
    for (const effect of out.effects) apply(effect);
  }

  return {
    manifest,
    send,
    state: () => state,
    struck: () => struck,
    settled: async () => {
      let seen: Promise<void> | null = null;
      while (seen !== work) {
        seen = work;
        await seen;
      }
    },
    async hear(sound) {
      let last: Sound | null = null;
      const through = async function* (): AsyncIterable<Sound> {
        for await (const piece of sound) {
          last = piece;
          send({ is: 'sound', at: reads.passed() });
          yield piece;
        }
      };
      for await (const got of reads.ear.hear(through())) {
        if (!last) continue;
        const verdict = reads.timing.at(last, got.words, state.usual);
        send({ is: 'heard', at: reads.passed(), words: got.words, canEnd: verdict !== 'go on' });
      }
    },
    // each visit is a talk of its own, and the mind begins it with what it knows by then
    enter(to: Host, at: HTMLElement): Promise<void> {
      host = to;
      state = begin(reads.device, 'written', reads.usual);
      turn = reads.begin({ room: manifest.id, last: [] });
      own = [];
      mine = null;
      struck = 0;
      lastOurs = OPENING;
      root = at.ownerDocument.createElement('section');
      root.setAttribute('style', LOOK);
      root.setAttribute('lang', 'ja');
      lines = make('ol', '', 'lines');
      notice = make('p', '', 'notice');
      notice.setAttribute('aria-live', 'polite');
      mendBox = make('div', '', 'mend');
      const input = make('input', '', 'input') as HTMLInputElement;
      const now = () => reads.passed();
      const mode = (m: Mode) => send({ is: 'mode', at: now(), to: m });
      root.append(
        make('h2', `${manifest.name.ja} ${manifest.name.en}`, 'title'),
        make('p', `${OPENING.ja} ${OPENING.en}`, 'opening'),
        lines,
        notice,
        input,
        button(WORDS.send, 'send', () => {
          send({ is: 'typed', at: now(), text: input.value });
          input.value = '';
        }),
        // one touch turns the sound on until the learner leaves
        button(WORDS.speak, 'speak', () => mode('spoken')),
        button(WORDS.write, 'write', () => mode('written')),
        button(WORDS.pass, 'pass', () => send({ is: 'pass', at: now() })),
        button(WORDS.end, 'end', () => send({ is: 'end', at: now() })),
        mendBox,
      );
      at.append(root);
      send({ is: 'open', at: now() });
      return Promise.resolve();
    },
    exit(): Return {
      round += 1;
      if (state.mic === 'open') reads.mic?.(false);
      root?.remove();
      return {
        room: manifest.id,
        scroll: 0,
        phase: state.phase === 'mending' ? 'editing' : 'reading',
      };
    },
  };
}
