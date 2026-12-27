/* global document */
/** The words of a sentence on the designed word page (modules/art-entry.mjs), touched one by one. That page draws in a tree
 * of its own, so three things are said here that the document is not told by itself: which word a press landed on, which
 * entry a word leads to, and which dialogs stand open. The steps are the app's own: reading, English, card, page. It imports nothing: the app hands it
 * its lookup and its card. */

/** What a press touched, as the word that is up sees it: a word inside such a tree, or the target as ever. */
export function pressedIn(event, word) {
  const tree = word?.getRootNode?.();
  const inner = tree && tree !== document ? event.composedPath?.()[0] : null;
  return inner?.getRootNode?.() === tree && inner ? inner : event.target;
}

/** Every dialog that stands open, last the one inside the word page (its large view of a picture): the device's Back closes
 * that one alone before it leaves the page. */
export function openDialogs() {
  const page = document.querySelector('#sheet > .art-entry')?.shadowRoot;
  return [document, page].flatMap((tree) => [...(tree?.querySelectorAll('dialog[open]') ?? [])]);
}

export function wordTouches({ diveFromSlip, openJapaneseLookup, ensureJapaneseLookupRows, japaneseLookupRecord }) {
  /** The entry a word of the sentence leads to. The page names it (`named`: spelling, reading, entry number) where the
   * spelling alone would lead to another word (もつ "to have" is 持つ, never もつ "entrails"), and says 0 where the dictionary
   * has none. Else the word as the page gives it, or a bent form read as printed text is (見た: 見る). Never a part of the
   * word, and never the same letters read another way: with no entry of its own the card says what the page says. */
  async function entryWord(word, given = {}, named) {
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
   * has in that sentence (`english`), which is all a word without an entry has on its card: there is nothing to save then, but
   * a lone kanji keeps its own Save; `here` is the word the page is about, whose card has no door to where the reader already is. */
  async function touchWord(anchor, { surface, word, reading, spoken, here, helper, named, english, read, mean, keyboard }) {
    if (diveFromSlip(anchor)) return;
    const { text, context, alone } = await entryWord(word, { ...(reading && reading !== word ? { reading } : {}), ...(helper ? { pos: '助詞' } : {}) }, named);
    if (!anchor.isConnected) return;
    await openJapaneseLookup(anchor, text, { ...context, surface, surfaceReading: spoken, reveal: read, gloss: mean, entry: !here,
      ...(alone && english ? { look: { gloss: english, glossLang: 'en' }, ...(/^\p{Script=Han}$/u.test(text) ? {} : { save: 'none' }) } : {}),
      focusPopup: keyboard, readingVisible: () => !!anchor.querySelector('rt') || !/[\p{Script=Han}々]/u.test(surface) });
  }

  return { entryWord, touchWord };
}
