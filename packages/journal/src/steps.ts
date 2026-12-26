import type { Level } from './types';
import type { Lead } from './wall';

/**
 * Steps of our own, for the first moment and for when nobody answers. Each level is one short walk
 * through a day: where, what, how it was, and then.
 */
const w = (ja: string, reading: string, en: string): Lead['words'][number] => ({ ja, reading, en });

const STEPS: Record<Level, readonly Lead[]> = {
  1: [
    {
      ja: '今朝、何を食べましたか。',
      en: 'What did you eat this morning?',
      start: '今朝、',
      words: [w('朝ご飯', 'あさごはん', 'breakfast'), w('飲む', 'のむ', 'to drink')],
    },
    {
      ja: '昨日、どこへ行きましたか。',
      en: 'Where did you go yesterday?',
      start: '昨日、',
      words: [w('近く', 'ちかく', 'nearby'), w('駅', 'えき', 'station')],
    },
    {
      ja: 'そこで何をしましたか。',
      en: 'What did you do there?',
      start: 'そこで、',
      words: [w('見る', 'みる', 'to look at'), w('買う', 'かう', 'to buy')],
    },
    {
      ja: 'どうでしたか。',
      en: 'How was it?',
      start: 'とても',
      words: [w('楽しい', 'たのしい', 'fun'), w('静か', 'しずか', 'quiet')],
    },
    {
      ja: 'そのあと、何をしましたか。',
      en: 'What did you do after that?',
      start: 'そのあと、',
      words: [w('帰る', 'かえる', 'to go home'), w('休む', 'やすむ', 'to rest')],
    },
  ],
  2: [
    {
      ja: '昨日、だれと話しましたか。',
      en: 'Who did you talk with yesterday?',
      start: '昨日、',
      words: [w('友達', 'ともだち', 'friend'), w('電話', 'でんわ', 'phone')],
    },
    {
      ja: '何の話をしましたか。',
      en: 'What did you talk about?',
      start: '',
      words: [w('話', 'はなし', 'talk'), w('予定', 'よてい', 'plans')],
    },
    {
      ja: '相手は何と言いましたか。',
      en: 'What did the other person say?',
      start: '',
      words: [w('言う', 'いう', 'to say'), w('笑う', 'わらう', 'to laugh')],
    },
    {
      ja: '周りはどんな様子でしたか。',
      en: 'What was it like around you?',
      start: '周りは',
      words: [w('混む', 'こむ', 'to be crowded'), w('明るい', 'あかるい', 'bright')],
    },
    {
      ja: '帰ってから、何をしましたか。',
      en: 'What did you do once you were back?',
      start: '帰ってから、',
      words: [w('片付ける', 'かたづける', 'to tidy up'), w('寝る', 'ねる', 'to sleep')],
    },
  ],
  3: [
    {
      ja: '最近、考えが変わったことは何ですか。',
      en: 'What have you changed your mind about lately?',
      start: '前は',
      words: [w('思う', 'おもう', 'to think'), w('気づく', 'きづく', 'to notice')],
    },
    {
      ja: 'どうしてそう思いましたか。',
      en: 'What made you think so?',
      start: '',
      words: [w('理由', 'りゆう', 'reason'), w('経験', 'けいけん', 'experience')],
    },
    {
      ja: '前と比べて、何が違いますか。',
      en: 'What is different from before?',
      start: '前と比べて、',
      words: [w('比べる', 'くらべる', 'to compare'), w('増える', 'ふえる', 'to increase')],
    },
    {
      ja: 'もう一度できたら、どうしますか。',
      en: 'If you could do it again, what would you do?',
      start: 'もう一度できたら、',
      words: [w('選ぶ', 'えらぶ', 'to choose'), w('続ける', 'つづける', 'to go on')],
    },
    {
      ja: '明日の自分に、何を伝えたいですか。',
      en: 'What would you tell yourself tomorrow?',
      start: '明日の自分へ。',
      words: [w('大切', 'たいせつ', 'important'), w('忘れる', 'わすれる', 'to forget')],
    },
  ],
};

export function ownLead(asked: string[], level: Level): Lead {
  const all = STEPS[level];
  const fresh = all.find((s) => !asked.includes(s.ja));
  return fresh ?? all[asked.length % all.length] ?? all[0]!;
}

/** Ways into a page, so that no two days running begin with the same question. */
const OPENERS: Record<Level, readonly Lead[]> = {
  1: [
    STEPS[1][0]!,
    {
      ja: '昨日の夜、何をしましたか。',
      en: 'What did you do last night?',
      start: '昨日の夜、',
      words: [w('見る', 'みる', 'to watch'), w('寝る', 'ねる', 'to sleep')],
    },
    {
      ja: '今日は、どんな天気ですか。',
      en: 'What is the weather like today?',
      start: '今日は、',
      words: [w('晴れ', 'はれ', 'sunny'), w('寒い', 'さむい', 'cold')],
    },
    STEPS[1][1]!,
  ],
  2: [
    STEPS[2][0]!,
    {
      ja: '最近、何を買いましたか。',
      en: 'What have you bought lately?',
      start: '先週、',
      words: [w('店', 'みせ', 'shop'), w('選ぶ', 'えらぶ', 'to choose')],
    },
    {
      ja: '昨日、いちばん楽しかったことは何ですか。',
      en: 'What was the best part of yesterday?',
      start: '昨日、',
      words: [w('時間', 'じかん', 'time'), w('一緒に', 'いっしょに', 'together')],
    },
  ],
  3: [
    STEPS[3][0]!,
    {
      ja: 'もう一度行きたい所は、どこですか。',
      en: 'Where would you like to go again, and why?',
      start: 'もう一度',
      words: [w('景色', 'けしき', 'view'), w('思い出', 'おもいで', 'memory')],
    },
    {
      ja: '子どものころ、何が好きでしたか。',
      en: 'What did you love as a child?',
      start: '子どものころ、',
      words: [w('遊ぶ', 'あそぶ', 'to play'), w('夢中', 'むちゅう', 'absorbed in')],
    },
  ],
};

/** `n` counts the pages, so the first page begins with the first. */
export function opener(n: number, level: Level): Lead {
  const all = OPENERS[level];
  return all[(Math.max(n, 1) - 1) % all.length] ?? STEPS[level][0]!;
}
