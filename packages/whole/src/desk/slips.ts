/** Thirty real slips from the app's public data: nineteen counted on our own pages and cards
 *  (docs/master-plan/tickets/0.3-08-the-reading-check.md) and eleven the reader's list already mends
 *  (docs/content/reading-overrides.json, the wrong reading as its note states it). No names of people. */
import type { Slip } from './types';

type Row = [
  written: string,
  shown: string,
  right: string,
  rule: string,
  note: string,
  alsoRight?: string[],
];

const TICKET: Row[] = [
  ['お父さん', 'おちちさん', 'おとうさん', 'kin-before-san', 'father, said to him or of him'],
  ['母さん', 'ははさん', 'かあさん', 'kin-before-san', 'mother, said to her'],
  ['一本', 'いちぽん', 'いっぽん', 'by-example', 'number and counter'],
  ['二本', 'にぽん', 'にほん', 'by-example', 'number and counter'],
  ['三柱', 'さんはしら', 'みはしら', 'by-example', 'counted gods'],
  ['一艘', 'いちそう', 'いっそう', 'by-example', 'number and counter'],
  ['（火）', 'ひ', 'か', 'weekday-in-brackets', 'a weekday in brackets'],
  ['25日', 'にじゅうごか', 'にじゅうごにち', 'by-example', 'a date'],
  ['2人', 'ににん', 'ふたり', 'people-count', 'two people'],
  ['外国人', 'がいこくにん', 'がいこくじん', 'person-after-country', '人 after a country'],
  ['八つ', 'ようつ', 'やっつ', 'by-example', 'eight things'],
  ['一行', 'いっこう', 'いちぎょう', 'by-example', 'one line of text'],
  ['何も', 'なんも', 'なにも', 'by-example', 'nothing at all'],
  ['仏', 'ふつ', 'ほとけ', 'by-example', 'a buddha, not France', ['ぶつ']],
  ['正義', 'まさよし', 'せいぎ', 'by-example', 'justice, read as a given name'],
  ['大勢の人', 'たいせいのひと', 'おおぜいのひと', 'by-example', 'many people'],
  ['札', 'さつ', 'ふだ', 'by-example', 'a label'],
  ['谷', 'こく', 'たに', 'by-example', 'a valley'],
  ['いつの間に', 'いつのあいだに', 'いつのまに', 'by-example', 'before one knew it'],
];

const OVERRIDES: Row[] = [
  ['日本語', 'にっぽんご', 'にほんご', 'by-example', 'the language'],
  ['屋久島', 'やくとう', 'やくしま', 'by-example', 'the island'],
  ['大安寺', 'たいあんじ', 'だいあんじ', 'by-example', 'a temple in Nara'],
  ['霊鷲山', 'れいしゅうさん', 'りょうじゅせん', 'by-example', 'Vulture Peak'],
  ['大金持ち', 'おおかねもち', 'おおがねもち', 'by-example', 'the sound changes in the join'],
  ['盛りなる', 'もりなる', 'さかりなる', 'by-example', 'at its height'],
  ['府中町', 'ふちゅうまち', 'ふちゅうちょう', 'by-example', 'the town in Hiroshima'],
  ['日本書紀', 'にっぽんしょき', 'にほんしょき', 'by-example', 'the chronicle'],
  ['続日本紀', 'ぞくにっぽんき', 'しょくにほんぎ', 'by-example', 'the later chronicle'],
  ['都', 'と', 'みやこ', 'by-example', 'the capital, in an old text'],
  ['最高神', 'さいこうかみ', 'さいこうしん', 'by-example', 'a compound read the Chinese way'],
];

const rows = (source: Slip['source'], list: Row[], from: number): Slip[] =>
  list.map(([written, shown, right, rule, note, alsoRight], i) => ({
    id: `slip-${String(from + i).padStart(2, '0')}`,
    written,
    shown,
    right,
    ...(alsoRight ? { alsoRight } : {}),
    rule,
    source,
    note,
  }));

export const SLIPS: readonly Slip[] = Object.freeze([
  ...rows('ticket-0.3-08', TICKET, 1),
  ...rows('reading-overrides', OVERRIDES, TICKET.length + 1),
]);
