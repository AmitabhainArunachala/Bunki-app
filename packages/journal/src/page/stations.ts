import { readableDay } from '../record';

/** Fourteen stations of the old road from Edo to Kyoto, in its order. Each page walks one on. */
export interface Station {
  picture: string;
  name: string;
  en: string;
}

export const ROAD: readonly Station[] = [
  { picture: 'nihonbashi', name: '日本橋', en: 'Nihonbashi, where the road begins' },
  { picture: 'fujisawa', name: '藤沢', en: 'Fujisawa' },
  { picture: 'hiratsuka', name: '平塚', en: 'Hiratsuka' },
  { picture: 'hakone', name: '箱根', en: 'Hakone' },
  { picture: 'kanbara', name: '蒲原', en: 'Kanbara' },
  { picture: 'mariko', name: '鞠子', en: 'Mariko' },
  { picture: 'nissaka', name: '日坂', en: 'Nissaka' },
  { picture: 'yoshida', name: '吉田', en: 'Yoshida' },
  { picture: 'narumi', name: '鳴海', en: 'Narumi' },
  { picture: 'kuwana', name: '桑名', en: 'Kuwana' },
  { picture: 'yokkaichi', name: '四日市', en: 'Yokkaichi' },
  { picture: 'shono', name: '庄野', en: 'Shōno' },
  { picture: 'kameyama', name: '亀山', en: 'Kameyama' },
  { picture: 'kyoto', name: '京都', en: 'Kyoto, where it ends' },
];

const DAYS = ['日', '月', '火', '水', '木', '金', '土'];

export const noDate = 'This page has no readable date.';
/** 2026-12-26 as 十二月二十六日（土） */
export function dayInWords(day: string): string {
  if (!readableDay(day)) return 'このページの日付は読み取れません。';
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number);
  const digits = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const number = (n: number): string => {
    const tens = Math.floor(n / 10);
    const ten = tens === 0 ? '' : `${tens === 1 ? '' : (digits[tens] ?? '')}十`;
    return `${ten}${digits[n % 10] ?? ''}`;
  };
  return `${number(m)}月${number(d)}日（${DAYS[new Date(y, m - 1, d).getDay()] ?? ''}）`;
}

/** The same place and day for the small line under it: Nihonbashi · Saturday 26 December */
export function placeInEnglish(here: Station, day: string): string {
  if (!readableDay(day)) return noDate;
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number);
  const say = (part: Intl.DateTimeFormatOptions): string =>
    new Date(y, m - 1, d).toLocaleDateString('en-GB', part);
  return `${here.en.split(',')[0]} · ${say({ weekday: 'long' })} ${d} ${say({ month: 'long' })}`;
}
