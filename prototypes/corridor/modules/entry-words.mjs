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

/** The entry a word of the sentence leads to. The page names it (`named`: spelling, reading, entry number) where the
 * spelling alone would lead to another word (もつ "to have" is 持つ, never もつ "entrails"), and says 0 where the dictionary
 * has none. Else the word as the page gives it, or a bent form read as printed text is (見た: 見る). Never a part of the
 * word, and never the same letters read another way: with no entry of its own the card says what the page says. */
export async function entryWord(word, given = {}, named) {
  if (named) return { text: named[0], context: { reading: named[1], sense: { door: { b: named[0], r: named[1], seq: named[2] } } } };
  const answers = async (context) => {
    await ensureJapaneseLookupRows(word, context).catch(() => {});
    return japaneseLookupRecord(word, context);
  };
  if (named !== 0) {
    if (await answers(given)) return { text: word, context: given };
    const printed = given.reading || given.pos ? await answers({}) : null;
    // a particle is read otherwise than it is written (は: わ)
    if (printed && (given.pos || printed.head !== word)) return { text: word, context: {} };
  }
  return { text: word, context: { ...given, kanjiOnly: true }, alone: true };
}

/** One touch on a word. `read` and `mean` draw its reading and its English in the page's own hand, with the meaning the word
 * has in that sentence (`english`); `here` is the word the page is about, whose card has no door to where the reader already is. */
export async function touchWord(anchor, { surface, word, reading, spoken, here, helper, named, english, read, mean, keyboard }) {
  if (diveFromSlip(anchor)) return;
  const { text, context, alone } = await entryWord(word, { ...(reading && reading !== word ? { reading } : {}), ...(helper ? { pos: '助詞' } : {}) }, named);
  if (!anchor.isConnected) return;
  await openJapaneseLookup(anchor, text, { ...context, surface, surfaceReading: spoken, reveal: read, gloss: mean, entry: !here,
    ...(alone && english ? { look: { gloss: english, glossLang: 'en' } } : {}),
    focusPopup: keyboard, readingVisible: () => !!anchor.querySelector('rt') || !/[\p{Script=Han}々]/u.test(surface) });
}
