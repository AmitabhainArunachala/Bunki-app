/** Four adapters: podcast, video lines, web page, file. Each gives a catch, and a Place with its second where a text stands.
 *  They fetch nothing and play nothing: what they read is handed to them. */
import { editionOf, exactPlace } from '../core/place';
import type { Ms, Place, Ref } from '../core/types';
import { mayOf } from './keep';
import type { Adapter, Catch, Caught, Press, Rail, Source, Sure } from './types';

/** a stretch runs from about twelve seconds before the press to three after */
export const BEFORE: Ms = 12_000;
export const AFTER: Ms = 3_000;

const ENDS = /[。！？!?]$/u;
const SURE: Record<Rail['by'], Sure> = {
  maker: 'checked',
  file: 'checked',
  'our ear': 'heard',
  you: 'heard',
};

/** A talk or a film with its text, as whoever loaded it hands it over. */
export interface Recording {
  ref: Ref;
  title: string;
  maker?: string;
  address?: string;
  /** the maker's server lets a page read the file */
  readable?: boolean;
  rail?: Rail;
}

/** The whole sentence round the line under the mark. */
export function sentenceAt(rail: Rail, second: Ms): { first: number; last: number } | null {
  const i = rail.lines.findIndex((l) => l.from <= second && second < l.to);
  if (i < 0) return null;
  let first = i;
  let last = i;
  while (first > 0 && !ENDS.test(rail.lines[first - 1]!.text)) first -= 1;
  while (last < rail.lines.length - 1 && !ENDS.test(rail.lines[last]!.text)) last += 1;
  return { first, last };
}

/** The lines under the mark as a place in the whole text of the recording, its lines joined by a line break. */
function stoodAt(
  heard: Recording,
  rail: Rail,
  first: number,
  last: number,
): { place?: Place; line: string; cue: [Ms, Ms] } {
  const join = (lines: Rail['lines']): string => lines.map((l) => l.text).join('\n');
  const start = rail.lines.slice(0, first).reduce((n, l) => n + l.text.length + 1, 0);
  const line = join(rail.lines.slice(first, last + 1));
  const cue: [Ms, Ms] = [rail.lines[first]!.from, rail.lines[last]!.to];
  const found = exactPlace(editionOf(heard.ref, join(rail.lines)), [start, start + line.length]);
  return { line, cue, ...(found.ok ? { place: { ...found.place, cue } } : {}) };
}

function stretch(press: Press): { from?: Ms; to?: Ms } {
  if (press.second === undefined) return {};
  return { from: Math.max(0, press.second - BEFORE), to: press.second + AFTER };
}

function fromRail(
  door: 'podcast' | 'file',
  heard: Recording,
  press: Press,
  source: Source,
): Caught {
  const base: Catch = { id: press.id, at: press.at, door, source, sure: 'nothing yet' };
  const hit =
    heard.rail && press.second !== undefined ? sentenceAt(heard.rail, press.second) : null;
  if (!heard.rail || !hit) return { catch: { ...base, ...stretch(press) } };
  const { place, line, cue } = stoodAt(heard, heard.rail, hit.first, hit.last);
  const c: Catch = { ...base, from: cue[0], to: cue[1], line, sure: SURE[heard.rail.by] };
  if (press.word) c.word = press.word;
  if (source.may === 'keep the sound') c.sound = heard.ref;
  return { catch: c, ...(place ? { place } : {}) };
}

const sourceOf = (h: Recording, may: Source['may']): Source => ({
  title: h.title,
  may,
  ...(h.maker ? { maker: h.maker } : {}),
  ...(h.address ? { address: h.address } : {}),
});

export const podcast: Adapter<Recording> = {
  door: 'podcast',
  press: (h, p) =>
    fromRail('podcast', h, p, sourceOf(h, mayOf({ door: 'podcast', readable: !!h.readable }))),
};

export const file: Adapter<Recording> = {
  door: 'file',
  press: (h, p) => fromRail('file', h, p, sourceOf(h, mayOf({ door: 'file', own: true }))),
};

/** A film in its maker's own player. The line is the maker's published text, or what the learner said or typed. Never its sound. */
export const video: Adapter<Recording> = {
  door: 'youtube',
  press(h, p) {
    const source = sourceOf(h, mayOf({ door: 'youtube' }));
    const base: Catch = {
      id: p.id,
      at: p.at,
      door: 'youtube',
      source,
      sure: 'nothing yet',
      ...stretch(p),
    };
    if (p.word) base.word = p.word;
    if (h.rail?.by === 'maker' && p.second !== undefined) {
      const hit = sentenceAt(h.rail, p.second);
      if (hit) {
        const { place, line } = stoodAt(h, h.rail, hit.first, hit.last);
        return {
          catch: { ...base, line, sure: 'checked' },
          ...(place ? { place: { ...place, cue: [base.from!, base.to!] } } : {}),
        };
      }
    }
    if (p.typed) return { catch: { ...base, line: p.typed, sure: 'heard' } };
    return { catch: base };
  },
};

/** A page as the plug sees it: the last lines shown, the clock if there is one. */
export interface Page {
  ref: Ref;
  title: string;
  address: string;
  /** the last lines shown, oldest first */
  shown: string[];
  clock?: Ms;
  /** `video.mediaKeys` is set */
  locked?: boolean;
}

/** never switched on there */
export const OFF_HOSTS = ['netflix.com', 'primevideo.com', 'disneyplus.com'] as const;
export const OFF_SAYS = {
  en: 'The plug is off on this page. Type or say the title, the minute and the line.',
  ja: 'このページではプラグは動きません。題名・時間・行を入力するか、声で言ってください。',
};

export function isOff(page: Pick<Page, 'address' | 'locked'>): boolean {
  let host = '';
  try {
    host = new URL(page.address).hostname;
  } catch {
    return true;
  }
  return !!page.locked || OFF_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

/** The whole sentence out of the last lines shown. */
export function sentenceShown(shown: string[]): string {
  let first = shown.length - 1;
  while (first > 0 && !ENDS.test(shown[first - 1]!)) first -= 1;
  return shown.slice(Math.max(0, first)).join('');
}

export const page: Adapter<Page> = {
  door: 'chrome',
  press(pg, p) {
    if (isOff(pg)) {
      const c: Catch = {
        id: p.id,
        at: p.at,
        door: 'typed',
        source: { title: pg.title, may: 'name it only' },
        sure: p.typed ? 'heard' : 'nothing yet',
      };
      if (p.second !== undefined) c.from = p.second;
      if (p.typed) c.line = p.typed;
      return { catch: c, off: OFF_SAYS };
    }
    const line = sentenceShown(pg.shown);
    const clock = pg.clock ?? p.second;
    const source: Source = {
      title: pg.title,
      address: line
        ? `${pg.address.split('#')[0]}#:~:text=${encodeURIComponent(line)}`
        : pg.address,
      may: mayOf({ door: 'chrome' }),
    };
    const c: Catch = {
      id: p.id,
      at: p.at,
      door: 'chrome',
      source,
      sure: line ? 'checked' : 'nothing yet',
    };
    if (p.word) c.word = p.word;
    if (clock !== undefined) Object.assign(c, stretch({ ...p, second: clock }));
    if (!line) return { catch: c };
    c.line = line;
    // the text of this place is what the plug saw: the lines shown, and the sentence stands at their end
    const shown = pg.shown.join('');
    const found = exactPlace(editionOf(pg.ref, shown), [shown.length - line.length, shown.length]);
    if (!found.ok) return { catch: c };
    const { place } = found;
    if (c.from !== undefined && c.to !== undefined) place.cue = [c.from, c.to];
    return { catch: c, place };
  },
};
