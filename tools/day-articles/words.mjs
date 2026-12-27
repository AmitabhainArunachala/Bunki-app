/* global URL */
/** The readings and the words of a day's bodies, asked of the app's own check and the app's own dictionary. No browser. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { checkLine, openDictionary, pageLine, readExamples } from '../../scripts/desk/readings.mjs';
import * as words from '../../prototypes/corridor/modules/article-words.mjs';
import * as display from '../../prototypes/corridor/modules/calendar-display.mjs';
import * as calendar from '../../prototypes/corridor/modules/calendar-readings.mjs';

const CORRIDOR = fileURLToPath(new URL('../../prototypes/corridor', import.meta.url));

/** Every reading the check calls wrong or cannot settle. `asked`: the places somebody has looked up and settled. */
export function readingFaults(bodies, asked = []) {
  const dictionary = openDictionary(CORRIDOR, { also: readExamples().also });
  const settled = new Set(asked);
  const faults = [];
  for (const body of bodies) {
    const { line, mended } = pageLine(body, { ...calendar, ...display });
    for (const one of checkLine(line, dictionary, { mended }).found) {
      if (settled.has(one.context)) continue;
      faults.push(`${body.id}: ${one.verdict} ${one.context}${one.right ? ` → ${one.right}` : ''}`);
    }
  }
  return faults;
}

/** Every printed word that opens no entry, once the day's own short entries are in. Names and dates are no words of the
 * dictionary (`c` is false on them): the reader opens them with their reading. */
export function wordFaults(bodies, { own = [], ways = [] } = {}) {
  words.addDayWords(own, ways);
  const index = JSON.parse(readFileSync(`${CORRIDOR}/data/share_alike/dict-v2/index.json`, 'utf8'));
  const known = new Set();
  for (const row of [...index.entries, ...words.articleWordRows()])
    for (const form of [row[1], row[2], ...(row[4] || []), ...(row[5] || [])]) known.add(form);
  const missing = new Map();
  for (const { id, tokens } of bodies) {
    tokens.forEach((token, at) => {
      if (!token.c) return;
      if (!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(token.s)) return;
      if (known.has(token.b) || known.has(token.s)) return;
      if (words.articleWordAt(token, { at: (k) => tokens[at + k], passage: id })) return;
      const near = tokens.slice(Math.max(0, at - 2), at + 3).map((one) => one.s);
      if (!missing.has(token.s))
        missing.set(token.s, `${id}: no entry for ${token.s} in ${near.join('|')}`);
    });
  }
  return [...missing.values()];
}
