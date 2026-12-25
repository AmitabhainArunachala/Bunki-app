import type { Return, Words } from '../../core/types';
import type { Given, Question, Room } from '../../host/types';
import { studyManifest } from './manifest';

/** What the room reads: the next card, as the study engine hands it out. */
export interface StudyReads {
  next(): Promise<Question | null>;
}

export interface StudyRoom extends Room {
  /** resolves when the pile is through, or the room was left */
  idle(): Promise<void>;
}

const CAME_BACK: Record<Given['outcome'], Words> = {
  answer: { en: 'Answered.', ja: '答えました。' },
  'silence-meant': { en: 'Left open, as you chose.', ja: 'あえて答えませんでした。' },
  'no-answer': { en: 'No answer came.', ja: '答えはありませんでした。' },
  'mic-dead': { en: 'The microphone gave nothing.', ja: 'マイクが音を拾えませんでした。' },
};
const WAIT: Words = { en: 'One moment.', ja: '少しお待ちください。' };
const DONE: Words = { en: 'That is all for now.', ja: 'ここまでです。' };
const BACK: Words = { en: 'Back', ja: '戻る' };
const FAILED: Words = {
  en: 'The question could not be asked. Nothing was counted.',
  ja: '質問できませんでした。何も記録されていません。',
};

/** A shut door: no bar, no view, only the card. The host asks; the room keeps the place. */
export function createStudyRoom(reads: StudyReads): StudyRoom {
  let focus: string | undefined;
  // each visit has its own number: a card that comes too late belongs to nobody
  let visit = 0;
  let pile: Promise<void> = Promise.resolve();

  function show(at: HTMLElement, line: Words): void {
    const card = at.ownerDocument.createElement('section');
    const ja = at.ownerDocument.createElement('p');
    ja.lang = 'ja';
    ja.textContent = line.ja;
    const en = at.ownerDocument.createElement('p');
    en.lang = 'en';
    en.textContent = line.en;
    card.append(ja, en);
    at.replaceChildren(card);
  }

  const room: StudyRoom = {
    manifest: studyManifest,

    async enter(host, at, back) {
      const mine = ++visit;
      const left = (): boolean => visit !== mine;
      focus = back?.focus;
      show(at, WAIT);

      pile = (async () => {
        let first = true;
        try {
          for (;;) {
            const question = await reads.next();
            if (left()) return;
            if (!question) break;
            focus = question.id;
            if (first) at.replaceChildren();
            first = false;
            const given = await host.ask(question);
            if (left()) return;
            show(at, CAME_BACK[given.outcome]);
          }
        } catch {
          if (!left()) show(at, FAILED);
          return;
        }
        focus = undefined;
        show(at, DONE);
        const button = at.ownerDocument.createElement('button');
        button.textContent = `${BACK.ja} · ${BACK.en}`;
        button.addEventListener('click', () => host.leave(room.exit()));
        at.append(button);
      })();
    },

    exit() {
      visit += 1;
      const back: Return = { room: studyManifest.id, scroll: 0, phase: 'reading' };
      if (focus !== undefined) back.focus = focus;
      return back;
    },

    idle: () => pile,
  };
  return room;
}
