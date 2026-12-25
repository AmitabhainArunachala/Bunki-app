/**
 * 集中道場 deck player — the host lexicon adapter (learning-design §3, integration §1 A2).
 *
 * The player cannot reach into corridor.js (its lexicon, entry sheets and 覚える store are
 * module-private), so the corridor builds one adapter from closures over its own functions
 * and passes it as render(main, { host }). The standalone study pages pass none: their
 * adapter is null, and they show furigana only.
 *
 *   const host = createHost(deps);
 *   host.prepareLookup(token) → Promise | null  fetch a missing reading on activation only
 *   host.lookup(token)        → entry | null    a decoded card token (engine cardTokens)
 *   host.open(entry)          → void            the corridor's own entry sheet
 *   host.isTaken(entry)       → boolean         already in 覚えるの札
 *   host.take(entry)          → Promise<boolean> the corridor's one-tap save into 覚えるの札 (no chooser;
 *                                                the corridor shows its Saved toast with 元に戻す); false
 *                                                when not saved
 *   host.addToList(entry, invoker, { menu, onChange }?) → void   the corridor's list popover for a word
 *                                                already saved; with menu, Save ▾'s whole menu (its lists,
 *                                                copy, remove from review), onChange after a removal
 *
 * An entry is { t: 'word' | 'kanji' | 'grammar', id, label, reading, gloss, ja, en, level?, seq?, token }:
 * t and id are the corridor's node, so open() and take() address the same row its reader does.
 * ja is the Japanese the corridor holds for it (a kanji's 音・訓, a grammar point's 意味; '' for a
 * word: its dictionary is JMdict, English only) and en its English (the first senses, a kanji's
 * meaning, a grammar point's mEn); the deck player's entry sheet shows ja and keeps en behind a tap.
 * open() also takes a bare node { t, id, label? } (the back's 文法 links pass one).
 *
 * deps, all from the corridor:
 *   readingFor?(token)    reading of the dictionary form, derived by the reader
 *   prepareWord?(token)   the reader's index request when the quick dictionary disagrees
 *   word(id, reading, token?)  its lookup(): the boot core, the opened deep tier, the 覚える snapshots
 *   kanji(glyph)          a kanji.json record
 *   component?(glyph)    an available existing radical node, else kanji node, else null
 *   grammar(id, pattern)  a grammar entry by id, else by pattern
 *   open(node)            push an entry sheet
 *   taken()               the 覚えるの札 rows
 *   captureState?(node)    whether a particular reading is saved or conflicts with a prior one
 *   capture(node, label)  the corridor's one-tap save (toggleWordSave, bound to the dictionary
 *                         visit and the shared review pool); resolves true when the row is written
 *   addToList(node, label, invoker, options)  open the corridor's list popover (or Save ▾ menu) for a saved item
 *
 * A tap here is capture, never evidence: nothing in this adapter writes the observation log or
 * any schedule, and take() never enrols the word in the deck the card belongs to.
 */

const KANA_ONLY = /^[぀-ヿー]+$/;
const kataToHira = (s) => String(s || '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

function wordEntry(deps, token) {
  const annotated = token.k === '語' && token.r && typeof deps.readingFor === 'function';
  const own = annotated ? deps.readingFor(token) : (!token.b || token.b === token.s ? token.r || '' : '');
  // A stem like 入り in 入ります cannot fall through to a second word, the noun 入り.
  // If the reader cannot establish the lemma, keep the passage reading alone.
  const authored = annotated && token.ref === token.s && token.b && token.b !== token.s;
  const keys = new Set();
  if (annotated) {
    if (authored) keys.add(token.s);
    if (own) keys.add(token.b || token.s);
  } else {
    for (const id of [token.ref, token.b, token.s]) if (id) keys.add(id);
  }
  for (const id of keys) {
    if (token.k !== '語' && id === token.s && KANA_ONLY.test(id)) continue; // a bare particle is not a word entry
    const wanted = authored && id === token.s ? token.r : own;
    const rec = deps.word(id, wanted, annotated ? { ...token, b: id } : undefined);
    if (rec) {
      // an entry read otherwise (none read the text's way is at hand yet) lends the card neither its reading, its
      // English nor its number: the card shows the text's reading, and the corridor holds Save until it is known
      const readsAsText = !wanted || kataToHira(rec.r) === kataToHira(wanted);
      return {
        t: 'word',
        id,
        label: rec.head || id,
        reading: readsAsText ? rec.r || '' : wanted,
        gloss: readsAsText ? rec.m?.[0] || '' : '',
        ja: '',
        en: readsAsText ? (rec.m || []).slice(0, 3).join('; ') : '',
        ...(rec.tokenGloss === false ? { tokenGloss: false } : {}),
        ...(readsAsText && rec.tokenGloss !== false && rec.jlpt ? { level: `N${String(rec.jlpt).replace(/^N/i, '')}` } : {}),
        ...(readsAsText && rec.seq ? { seq: rec.seq } : {}),
        token,
      };
    }
  }
  return null;
}

function kanjiEntry(deps, token) {
  const glyph = token.ref || token.s;
  const rec = deps.kanji(glyph);
  if (!rec) return null;
  const reading = token.r || kataToHira(rec.on?.[0]) || (rec.kun?.[0] || '').split('.')[0];
  const on = (rec.on || []).slice(0, 3).join('・');
  const kun = (rec.kun || []).slice(0, 3).map((k) => String(k).replace('.', '-')).join('・');
  const ja = [on && `音 ${on}`, kun && `訓 ${kun}`].filter(Boolean).join('　');
  return { t: 'kanji', id: glyph, label: glyph, reading, gloss: String(rec.m || '').toLowerCase(), ja, en: String(rec.m || '').toLowerCase(), token };
}

function grammarEntry(deps, token) {
  const g = deps.grammar(token.ref, token.p || '');
  if (!g) return null;
  const ja = [g.mJa, g.form].filter(Boolean).join('　');
  return { t: 'grammar', id: g.id, label: g.p || g.id, reading: '', gloss: g.mJa || g.mEn || '', ja, en: g.mEn || '', ...(g.lv ? { level: g.lv } : {}), token };
}

function nodeOf(entry, deps) {
  if (entry.t === 'grammar') {
    // a deck names grammar-v11 ids; the corridor may hold the same pattern under its own id
    const g = deps.grammar(entry.id, entry.label || '');
    return { t: 'grammar', id: g?.id || entry.id };
  }
  if (entry.t !== 'word') return { t: entry.t, id: entry.id };
  return { t: 'word', id: entry.id, ...(entry.seq ? { seq: entry.seq } : {}), ...(entry.reading ? { reading: entry.reading } : {}) };
}

export function createHost(deps) {
  const stateOf = (entry) => {
    if (entry?.t === 'word' && deps.captureState) return deps.captureState(nodeOf(entry, deps));
    return (deps.taken() || []).some((row) => row.t === entry?.t && row.id === entry?.id) ? 'taken' : 'take';
  };
  const taken = (entry) => stateOf(entry) === 'taken';
  let closedAs = null; // why the corridor last closed a slip this host opened: 'dive' | 'dismiss' | 'entry'
  return {
    name: 'corridor',
    readingFor: deps.readingFor,
    prepareLookup(token) {
      return token?.k === '語' && token.r && !token.personContext ? deps.prepareWord?.(token) || null : null;
    },
    installProseWords(block, selector) { deps.installProseWords?.(block, selector); },
    /** the words of a line that is no passage (a card's usage note) open the corridor's slip, as its own prose does */
    openWords(block) { deps.openWords?.(block); },
    lookup(token) {
      if (!token?.s) return null;
      if (token.k === '部品') {
        const node = deps.component?.(token.s);
        return node ? { ...node, label: token.s, token } : null;
      }
      if (token.k === '文法') return grammarEntry(deps, token) || wordEntry(deps, token);
      if (token.k === '字') return kanjiEntry(deps, token);
      if (token.k === '語') {
        const bare = token.s.length === 1 && !(token.r && token.b && token.b !== token.s);
        return wordEntry(deps, token) || (bare ? kanjiEntry(deps, { ...token, ref: token.s }) : null);
      }
      // G3: particles and endings are Japanese doors too. A dictionary miss keeps the
      // player's contextual frame; punctuation and non-Japanese text remain plain.
      if (token.k === 'other' && /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(token.s)) {
        return wordEntry(deps, { ...token, k: '語' }) ||
          (/^\p{Script=Han}$/u.test(token.s) ? kanjiEntry(deps, { ...token, ref: token.s }) : null);
      }
      return null;
    },
    open(entry) {
      if (entry?.t && entry.id) deps.open(nodeOf(entry, deps));
    },
    isTaken: taken,
    async take(entry) {
      if (!entry?.t || !entry.id) return false;
      const state = stateOf(entry);
      if (state !== 'take') return state === 'taken';
      return !!(await deps.capture(nodeOf(entry, deps), entry.label || entry.id));
    },
    addToList(entry, invoker, options = {}) {
      if (!entry?.t || !entry.id || !taken(entry) || typeof deps.addToList !== 'function') return;
      deps.addToList(nodeOf(entry, deps), entry.label || entry.id, invoker, options);
    },
    /** The card back's tap (the one-hand pass, contract §1): the corridor's one slip beside the tapped word.
     * frame is what the player shows for the tap (frameOf): a word of this deck (frame.word), a host entry
     * (frame.entry), or neither (a spelling the dictionary lacks: the deck's own sense, no door, no Save).
     * The deck's own word has the same Save as any word when the dictionary has it (M6), else it says it is already
     * in the deck where Save would stand; its band opens the dictionary's entry when the dictionary has it. Save goes
     * through the corridor's one path on the node,
     * the path take() wraps. english: show the English sense under the Japanese one.
     * 'reading' | 'opened' | 'dived' | 'dismissed' | false: a second tap on a stage with no entry only puts the
     * stage away, as the corridor's close says. Rung ownership stays with the corridor;
     * the player's callbacks only show or clear its existing in-place ruby. */
    openSlip(frame, anchor, { english = false, onClose = null, reveal, clearReveal, readingVisible } = {}) {
      if (typeof deps.openSlip !== 'function' || !frame || !anchor) return false;
      const entry = frame.entry || (frame.word
        ? wordEntry(deps, { s: frame.word.term, ref: frame.word.term, r: frame.word.reading || '', k: '語' })
        : null);
      const node = entry ? nodeOf(entry, deps) : null;
      const look = {
        label: frame.label, reading: frame.reading || '', surface: frame.surface || frame.label,
        ...(frame.ja ? { gloss: frame.ja, glossLang: 'ja', ...(english && frame.en ? { gloss2: frame.en } : {}) }
          : frame.en ? { gloss: frame.en, glossLang: 'en' } : {}),
      };
      const before = !!deps.slipOpen?.();
      closedAs = null;
      const slip = deps.openSlip(node, {
        anchor, from: 'deck', look, key: frame.key || '', reveal, clearReveal, readingVisible,
        onClose: (reason) => {
          closedAs = reason;
          onClose?.(reason);
        },
        // M6 · the deck's own word has the same Save as every word when the dictionary has it: one press keeps it as a
        // started card, and a kept one says where it is. Only a deck word the dictionary lacks keeps the deck's line
        ...(frame.word && !node ? { note: deps.inDeckNote?.() || 'このデッキにあります' } : {}),
      });
      if (slip === 'reading') return 'reading';
      if (slip) return 'opened';
      if (!before || deps.slipOpen?.()) return false;
      return closedAs === 'dive' ? 'dived' : closedAs === 'dismiss' ? 'dismissed' : false;
    },
    slipOpen() {
      return !!deps.slipOpen?.();
    },
    closeSlip() {
      deps.closeSlip?.();
    },
  };
}
