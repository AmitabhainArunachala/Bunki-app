import { placeIn } from '../../core/place';
import type { Place, Ref, Return, Target, Words } from '../../core/types';
import type { Given, Host, Met, Room, RoomManifest } from '../../host/types';

export const manifest: RoomManifest = {
  id: 'tea',
  name: { en: 'The tea stand', ja: '茶店' },
  step: '0.3',
  replaces: [],
  plate: { firstLineKB: 30, memoryMB: 30 },
  needs: [],
};

/** One moment at the stand: the keeper needs something, and the learner chooses. */
export interface Moment {
  id: string;
  on: Target;
  place: Place;
  says: Words;
  prompt: Ref;
  choices: { ref: Ref; says: Words; then: Words }[];
}

export interface TeaView {
  moment?: Moment;
  reply?: Words;
  closed: boolean;
}

export interface TeaRoom extends Room {
  /** the learner turns to the keeper: one question through the host, one note, one reply */
  serve(): Promise<TeaView>;
}

const END = 'end';
const CLOSED = { en: 'The stand is closed for today.', ja: '今日はもう店じまいです。' };

function met(moment: Moment, given: Given): Met {
  return {
    place: moment.place,
    on: moment.on,
    by: 'eye',
    gave: given.outcome === 'answer' ? 'keys' : 'nothing',
    outcome: given.outcome,
    help: given.help,
    attempt: given.attempt,
    ...(given.response ? { response: given.response } : {}),
    ...(given.took === undefined ? {} : { took: given.took }),
  };
}

/** reads: the moments at the stand */
export function createTea(moments: readonly Moment[] = standInMoments): TeaRoom {
  let host: Host | null = null;
  /** an answer whose note isn't kept yet: it's handed over again and not asked again */
  let given: Given | null = null;
  let at: HTMLElement | null = null;
  let n = 0;
  let reply: Words | undefined;

  const view = (): TeaView => {
    const moment = moments[n];
    return { closed: !moment, ...(moment ? { moment } : {}), ...(reply ? { reply } : {}) };
  };
  const draw = (): void => {
    if (!at) return;
    const doc = at.ownerDocument;
    const put = (tag: string, text: string): HTMLElement => {
      const el = doc.createElement(tag);
      el.textContent = text;
      return el;
    };
    const go = put('button', 'Answer · 答える');
    go.addEventListener('click', () => void room.serve().catch(() => undefined));
    const next = moments[n]?.says ?? CLOSED;
    at.replaceChildren(
      ...[reply, next].flatMap((line) => (line ? [put('p', line.ja), put('p', line.en)] : [])),
      ...(moments[n] ? [go] : []),
    );
  };

  const room: TeaRoom = {
    manifest,
    async enter(h, el, back) {
      host = h;
      at = el;
      given = null;
      reply = undefined;
      const focus = back?.room === manifest.id ? back.focus : undefined;
      n =
        focus === END
          ? moments.length
          : Math.max(
              0,
              moments.findIndex((m) => m.id === focus),
            );
      draw();
    },
    async serve() {
      if (!host) throw new Error('the tea stand has not been entered');
      const moment = moments[n];
      if (!moment) return view();
      given ??= await host.ask({
        id: moment.id,
        on: moment.on,
        ability: 'read',
        prompt: moment.prompt,
        choices: moment.choices.map((choice) => choice.ref),
        place: moment.place,
      });
      await host.note(met(moment, given));
      if (moments[n] !== moment) return view();
      const chosen = given.response;
      reply = moment.choices.find((choice) => choice.ref === chosen)?.then;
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
        focus: moments[n]?.id ?? END,
      };
      if (at) at.textContent = '';
      host = null;
      at = null;
      return back;
    },
  };
  return room;
}

/** Two invented moments, until the loose page of step 0.3 brings its own. */
export const standInMoments: readonly Moment[] = [
  {
    id: 'tea-umbrella',
    on: { kind: 'word', id: 'entry:9000009:傘|かさ#s1' },
    place: placeIn('stand-in:tea-umbrella@0', '雨が降ってきましたね。傘はありますか。', '傘'),
    says: {
      en: 'It has started to rain. Do you have an umbrella?',
      ja: '雨が降ってきましたね。傘はありますか。',
    },
    prompt: 'stand-in:tea-umbrella-prompt@0',
    choices: [
      {
        ref: 'stand-in:tea-umbrella-yes@0',
        says: { en: 'Yes, I have one.', ja: 'はい、あります。' },
        then: { en: 'Good. Then take your time.', ja: 'よかった。では、ごゆっくり。' },
      },
      {
        ref: 'stand-in:tea-umbrella-no@0',
        says: { en: 'No, I don’t.', ja: 'いいえ、ありません。' },
        then: { en: 'Then wait here until it stops.', ja: 'じゃあ、やむまでここでどうぞ。' },
      },
    ],
  },
  {
    id: 'tea-order',
    on: { kind: 'word', id: 'entry:9000006:お茶|おちゃ#s1' },
    place: placeIn('stand-in:tea-order@0', 'お茶は温かいのと冷たいの、どちらにしますか。', 'お茶'),
    says: { en: 'Hot tea, or cold?', ja: 'お茶は温かいのと冷たいの、どちらにしますか。' },
    prompt: 'stand-in:tea-order-prompt@0',
    choices: [
      {
        ref: 'stand-in:tea-order-hot@0',
        says: { en: 'Hot, please.', ja: '温かいのをお願いします。' },
        then: { en: 'One hot tea, coming up.', ja: '温かいお茶ですね。少々お待ちください。' },
      },
      {
        ref: 'stand-in:tea-order-cold@0',
        says: { en: 'Cold, please.', ja: '冷たいのをお願いします。' },
        then: { en: 'One cold tea, coming up.', ja: '冷たいお茶ですね。少々お待ちください。' },
      },
    ],
  },
];

/** What the pointers of these stand-ins point to. Whoever hands a room its content hands in its texts. */
export const standInTexts: readonly (readonly [Ref, string])[] = standInMoments.flatMap(
  (moment) => [
    [moment.place.source, moment.says.ja] as const,
    [moment.prompt, `${moment.says.ja}\n${moment.says.en}`] as const,
    ...moment.choices.map(({ ref, says }) => [ref, `${says.ja} ${says.en}`] as const),
  ],
);
