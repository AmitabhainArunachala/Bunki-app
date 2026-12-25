import { gate } from './gate';
import type { Checked } from './gate';
import type { Decision, Due, NoteId, Words } from './types';

type Effect = Decision['effect'];

/** Every reason a Decision may carry, with the words a learner reads. The record keeps the short name, never a translation. */
export const REASONS = {
  'first-answer-due': {
    effect: 'counted',
    en: 'Counted. You answered when it was due, on the first try and without help.',
    ja: '数えました。予定の日に、一回目で、ヒントなしで答えました。',
  },
  'early-answer': {
    effect: 'counted',
    en: 'Counted as early. Nothing else was waiting, and half of the step had passed.',
    ja: '早めの復習として数えました。ほかに待っているものがなく、間隔の半分が過ぎていました。',
  },
  import: {
    effect: 'counted',
    en: 'Counted. It came in with an import, with its source and its days.',
    ja: '数えました。取りこんだ記録で、出どころと日数がついています。',
  },
  undo: {
    effect: 'counted',
    en: 'Taken back. The date is what it was before.',
    ja: '取り消しました。日付は前のとおりです。',
  },
  'set-aside': {
    effect: 'counted',
    en: 'Set aside. It will not come up until you take it back.',
    ja: 'わきに置きました。戻すまで出てきません。',
  },
  known: {
    effect: 'counted',
    en: 'Marked as known. It will not come up until you take it back.',
    ja: '「知っている」にしました。戻すまで出てきません。',
  },
  'take-back': {
    effect: 'counted',
    en: 'Back among your reviews.',
    ja: '復習に戻しました。',
  },
  'new-rule': {
    effect: 'counted',
    en: 'Counted by the new rule, from its set day on. Older answers keep the old rule.',
    ja: '決まった日から新しいルールで数えます。それより前の答えは前のルールのままです。',
  },
  noted: {
    effect: 'practice',
    en: 'Noted. No date moved.',
    ja: '記録しました。日付は動いていません。',
  },
  'with-help': {
    effect: 'practice',
    en: 'Practice. You had help before you answered, so no date moved.',
    ja: '練習です。答える前にヒントを見たので、日付は動いていません。',
  },
  'second-try': {
    effect: 'practice',
    en: 'Practice. Only the first try counts, so no date moved.',
    ja: '練習です。数えるのは一回目だけなので、日付は動いていません。',
  },
  'not-due': {
    effect: 'practice',
    en: 'Practice. It was not due yet, so no date moved.',
    ja: '練習です。まだ予定の日ではなかったので、日付は動いていません。',
  },
  'not-offered': {
    effect: 'practice',
    en: 'Practice. It was not the question the study engine had asked, so no date moved.',
    ja: '練習です。学習エンジンが出した問題ではなかったので、日付は動いていません。',
  },
  'question-withdrawn': {
    effect: 'held',
    en: 'On hold. We withdrew this question. Its date stays where it is until the old answers have been looked at.',
    ja: '保留中です。この問題は取り下げました。前の答えを確かめるまで、日付は止まっています。',
  },
  'newer-app': {
    effect: 'held',
    en: 'Kept and handed on, not counted. A newer version of the app wrote it.',
    ja: '新しいバージョンが書いた記録です。保管して渡しますが、数えていません。',
  },
  'leans-on-unknown': {
    effect: 'left-out',
    en: 'Not counted. It rests on a note this version cannot read yet.',
    ja: '数えていません。このバージョンではまだ読めない記録をもとにしています。',
  },
  'not-here-yet': {
    effect: 'waiting',
    en: 'Waiting. A note it rests on has not arrived here yet.',
    ja: '待っています。もとになる記録が、まだここに届いていません。',
  },
  'no-card': {
    effect: 'held',
    en: 'On hold. There is no card here for this answer yet.',
    ja: '保留中です。この答えのカードが、まだここにありません。',
  },
  'not-the-last': {
    effect: 'held',
    en: 'Not taken back. Only the last answer on a card can be taken back.',
    ja: '取り消していません。取り消せるのは、そのカードの最後の答えだけです。',
  },
  'not-allowed': {
    effect: 'left-out',
    en: 'Not counted. It would have moved a date that nothing here may move.',
    ja: '数えていません。動かしてはいけない日付が動くところでした。',
  },
  'lost-right': {
    effect: 'left-out',
    en: 'Left out. This device was no longer allowed to write when it sent this.',
    ja: '数えていません。送ったとき、この端末にはもう書きこむ権利がありませんでした。',
  },
} as const satisfies Record<string, Words & { effect: Effect }>;

export type Reason = keyof typeof REASONS;

/** What a learner reads when the reason is one this version does not know. */
export const EFFECT_WORDS: Record<Effect, Words> = {
  counted: { en: 'Counted.', ja: '数えました。' },
  practice: { en: 'Practice. No date moved.', ja: '練習です。日付は動いていません。' },
  'left-out': { en: 'Left out. No date moved.', ja: '数えていません。日付は動いていません。' },
  waiting: { en: 'Waiting.', ja: '待っています。' },
  held: { en: 'On hold. The date stays where it is.', ja: '保留中です。日付は止まっています。' },
};

export function isReason(v: unknown): v is Reason {
  return typeof v === 'string' && Object.hasOwn(REASONS, v);
}

/** Builds a Decision. Practice and left-out never carry a date. */
export function decide(note: NoteId, reason: Reason, due?: Due): Checked<Decision> {
  const d = gate();
  const effect: Effect = REASONS[reason].effect;
  if (due && (effect === 'practice' || effect === 'left-out'))
    d.no('due', 'moves-nothing', `"${reason}" moves no date, so it carries none`);
  return d.end<Decision>(due ? { note, effect, reason, due } : { note, effect, reason });
}

/** The one Decision of every note in the list beside the engine. */
export function noted(note: NoteId): Decision {
  return { note, effect: 'practice', reason: 'noted' };
}

/** A Decision in words a learner can read, in both languages. Never shows a short name. */
export function decisionWords(decision: Pick<Decision, 'effect' | 'reason'>): Words {
  if (isReason(decision.reason) && REASONS[decision.reason].effect === decision.effect) {
    const { en, ja } = REASONS[decision.reason];
    return { en, ja };
  }
  return EFFECT_WORDS[decision.effect];
}
