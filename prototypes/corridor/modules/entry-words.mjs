/* global document, Intl */
/** The words of a sentence on the designed word page (modules/art-entry.mjs), touched one by one. That page draws in a tree
 * of its own, so three things are said here that the document is not told by itself: which word a press landed on, that
 * the page has scrolled, and which entry a word leads to. The steps are the app's own: reading, English, card, page. */
import { diveFromSlip, openJapaneseLookup } from '../corridor.js';
import { ensureJapaneseLookupRows, japaneseLookupRecord } from './dictionary.mjs';
import { standingSlip, travelSlip } from './word-entry.mjs';

/** What a press touched, as the word that is up sees it: a word inside such a tree, or the target as ever. */
export function pressedIn(event, word) {
  const tree = word?.getRootNode?.();
  const inner = tree && tree !== document ? event.composedPath?.()[0] : null;
  return inner?.getRootNode?.() === tree && inner ? inner : event.target;
}

/** A card in a scrolling page moves as its word does: its scroller has moved. */
export function pageMoved(scroller) {
  const card = standingSlip();
  if (card?._seat?.scroller === scroller) travelSlip(card);
}
// a scroll inside a page (any scroller but the window, whose cards ride in its own layer) carries its word's card along
if (typeof document !== 'undefined') document.addEventListener('scroll', (event) => pageMoved(event.target), { capture: true, passive: true });

/** The entry a word of the sentence leads to: as the page gives it, else read as printed text is (得た: 得る), else its
 * longest piece that has one (ている: いる, 中です: 中). Without any, the word as it is, and the card says so. */
export async function entryWord(word, given) {
  const answers = async (text, context) => {
    await ensureJapaneseLookupRows(text, context).catch(() => {});
    return japaneseLookupRecord(text, context) ? { text, context } : null;
  };
  const whole = await answers(word, given) || (given.reading || given.pos ? await answers(word, {}) : null);
  if (whole || typeof Intl.Segmenter !== 'function') return whole || { text: word, context: given };
  const pieces = [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(word)].map((part) => part.segment)
    .filter((part) => part !== word && !/^[\p{N}\p{P}\p{S}]+$/u.test(part)).sort((a, b) => b.length - a.length);
  for (const piece of pieces) {
    const found = await answers(piece, {});
    if (found) return found;
  }
  return { text: word, context: given };
}

/** One touch on a word. `read` and `mean` draw its reading and its English in the page's own hand, with the meaning the word
 * has in that sentence; `here` is the word the page is about, whose card has no door to where the reader already is. */
export async function touchWord(anchor, { surface, word, reading, spoken, here, helper, read, mean, keyboard }) {
  if (diveFromSlip(anchor)) return;
  const { text, context } = await entryWord(word, { ...(reading && reading !== word ? { reading } : {}), ...(helper ? { pos: '助詞' } : {}) });
  if (!anchor.isConnected) return;
  await openJapaneseLookup(anchor, text, { ...context, surface, surfaceReading: spoken, reveal: read, gloss: mean, entry: !here,
    focusPopup: keyboard, readingVisible: () => !!anchor.querySelector('rt') || !/[\p{Script=Han}々]/u.test(surface) });
}
