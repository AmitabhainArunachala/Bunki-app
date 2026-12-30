/** What the page of the writing room is made of, for a few kanji: its elements, their attributes and their words, in
 * order. Row M01 compares it with the record of the ground in writing-room.ground.json.
 *
 * Left out is what lives and moves: the ink engine's own canvases, how far the writing has come, which engine draws, which
 * element has the focus, and the two rails of a preview build that stand over every screen. Read are the quiet room asleep and awake, and the fuller page (`minimal=0`).
 *
 * The record was made from a build of the ground. To make it again:
 *   node scripts/prototype/kanji-checks/writing-room.mjs <built site of the ground> */
/* global document */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const RECORD = new URL('./writing-room.ground.json', import.meta.url);
/** The kanji, the language and the mode of each view. */
const VIEWS = [
  { kanji: '音', lang: 'en', quiet: true },
  { kanji: '語', lang: 'ja', quiet: true },
  { kanji: '鬱', lang: 'en', quiet: false },
];

/** Runs in the page: opens the room and reads it as lists of lines, one for each state. All in one breath, because the ink
 * engine takes parts of the drawing away again as soon as it is awake. */
async function readRoom({ kanji, quiet }) {
  const { openStrokePage } = await import(new URL('corridor.js', document.baseURI).href);
  openStrokePage(kanji);
  const page = document.getElementById('stroke-page');
  if (!quiet) return { 'the fuller page': outline() };
  const asleep = outline();
  page.querySelector('.stroke-chrome-trigger').click();
  if (page.dataset.chrome !== 'awake') throw new Error('the writing room does not wake');
  return { asleep, awake: outline() };

  function outline() {
    const MOVES =
      /^(?:style|width|height|tabindex|data-(?:living|state|ink-ready|stroke-shown|current|engine|canvas-.*|frame.*)|aria-pressed)$/u;
    const lines = [];
    const visit = (node, depth) => {
      if (node.nodeType === 3) {
        const words = node.data.replace(/\s+/gu, ' ').trim();
        if (words) lines.push(`${'  '.repeat(depth)}"${words}"`);
        return;
      }
      if (node.nodeType !== 1 || node.localName === 'canvas') return;
      if (node.matches('.ink-sheet, .stroke-nums-lift, #bunki-reports-root, #bunki-prototype-root'))
        return;
      const attributes = [...node.attributes]
        .filter(({ name }) => !MOVES.test(name))
        .map(({ name, value }) =>
          name === 'class'
            ? `class=${value
                .split(/\s+/u)
                .filter((one) => !/^(?:is-|on$|done$|drawn$|now$|active$|pressed$)/u.test(one))
                .sort()
                .join('.')}`
            : `${name}=${value}`,
        )
        .sort();
      lines.push(`${'  '.repeat(depth)}${node.localName} ${attributes.join(' ')}`.trimEnd());
      // the engine's name, and how far the writing has come
      if (node.matches('#stroke-engine, #stroke-count, #stroke-live-status')) return;
      for (const child of node.childNodes) visit(child, depth + 1);
    };
    visit(page, 0);
    return lines;
  }
}

/** Opens the views one after the other, each for a new learner, and gives back { name: lines }. */
export async function readRooms(open) {
  const rooms = {};
  await Promise.all(
    VIEWS.map(async ({ kanji, lang, quiet }) => {
      const { page, context } = await open({
        go: `?kanji=${encodeURIComponent(kanji)}${quiet ? '' : '&minimal=0'}`,
        lang,
      });
      // the kanji page stands with its strokes: from here on the room has everything it shows
      await page.locator('#sheet .kj-stroke-player-mount').first().waitFor({ state: 'attached' });
      const views = await page.evaluate(readRoom, { kanji, quiet });
      for (const [state, lines] of Object.entries(views))
        rooms[`${kanji} ${lang}, ${state}`] = lines;
      await context.close();
    }),
  );
  return rooms;
}

const short = (line) => createHash('sha256').update(line).digest('hex').slice(0, 8);
export const recordOf = (rooms) =>
  Object.fromEntries(
    Object.keys(rooms)
      .sort()
      .map((name) => [name, rooms[name].map(short).join(' ')]),
  );

/** What differs from the record of the ground, in words; an empty list means the same page. */
export function changesFrom(rooms) {
  const ground = JSON.parse(readFileSync(RECORD, 'utf8')).rooms;
  const changes = [];
  for (const [name, marks] of Object.entries(ground)) {
    const before = marks.split(' ');
    const now = rooms[name];
    if (!now) changes.push(`${name} was not read`);
    else if (now.map(short).join(' ') !== marks) {
      const at = now.findIndex((line, index) => short(line) !== before[index]);
      changes.push(
        `${name}: ${before.length} parts before and ${now.length} now, first other at ${(now[at] ?? 'its end').trim().slice(0, 100)}`,
      );
    }
  }
  return { changes, rooms: Object.keys(ground).length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { startRoom } = await import('./lib.mjs');
  const room = await startRoom({ site: process.argv[2] });
  try {
    const rooms = recordOf(await readRooms(room.for('M01').open));
    const about =
      'The writing room as the ground builds it: a mark for each element and each piece of text, in order. Written by writing-room.mjs.';
    writeFileSync(RECORD, `${JSON.stringify({ about, rooms }, null, 2)}\n`);
    for (const [name, marks] of Object.entries(rooms))
      console.log(name, marks.split(' ').length, 'parts');
  } finally {
    await room.close();
  }
}
