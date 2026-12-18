// Pure world door: decides whether an external caller may open a real
// word/kanji view, and keeps a single close callback for that view.
// It never guesses: word and character identities must match the corpus
// exactly, and a word must resolve to exactly one visible row.

const KATAKANA = /[\u30a1-\u30f6\u30fd-\u30ff]/g;

function normalizeReading(value) {
  if (typeof value !== 'string') return null;
  let text = value;
  try {
    text = text.normalize('NFKC');
  } catch {}
  // Fold katakana onto hiragana without dropping dakuten/handakuten, so a
  // caller's フットウ and the corpus's ふっとう name the same reading.
  return text.replace(KATAKANA, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

export function createWorldDoor({ ready, open, wordRows, starRecords, kanjiByChar, hideWordSet } = {}) {
  let alive = true;
  let owner = null;
  let visitEpoch = 0;

  function canOpen() {
    if (!alive) return false;
    if (typeof ready !== 'function') return false;
    try {
      return Boolean(ready());
    } catch {
      return false;
    }
  }

  function isHidden(index) {
    if (!hideWordSet) return false;
    if (typeof hideWordSet.has === 'function') return hideWordSet.has(index);
    if (Array.isArray(hideWordSet)) return hideWordSet.includes(index);
    return false;
  }

  function fireOpen(kind, id) {
    if (typeof open !== 'function') return false;
    try {
      return open(kind, id) === true;
    } catch {
      return false;
    }
  }

  function accept(kind, id, onClose) {
    if (!canOpen()) return false;
    if (!fireOpen(kind, id)) return false;

    const next = typeof onClose === 'function' ? onClose : null;
    const previous = owner;
    owner = null;
    const epoch = visitEpoch;
    if (previous) previous(false);

    // A previous callback may have opened a newer visit reentrantly. Only
    // claim ownership if this accepted visit is still the latest one.
    if (alive && epoch === visitEpoch) {
      owner = next;
      visitEpoch++;
    }
    return true;
  }

  function openKanji(ch, onClose) {
    if (!canOpen()) return false;
    if (typeof ch !== 'string') return false;
    if ([...ch].length !== 1) return false;
    if (!kanjiByChar || typeof kanjiByChar.get !== 'function') return false;

    const ki = kanjiByChar.get(ch);
    if (!Number.isInteger(ki) || ki < 0) return false;
    const sr = Array.isArray(starRecords) ? starRecords[ki] : null;
    if (!sr || sr.ch !== ch) return false;

    return accept('k', ki, onClose);
  }

  function openWord(word, reading, onClose) {
    if (!canOpen()) return false;
    if (typeof reading === 'function' && onClose === undefined) {
      onClose = reading;
      reading = undefined;
    }
    if (typeof word !== 'string' || word.length === 0) return false;
    if (reading != null && typeof reading !== 'string') return false;
    if (!Array.isArray(wordRows)) return false;

    const hasReading = typeof reading === 'string';
    const wantedReading = hasReading ? normalizeReading(reading) : null;
    let match = -1;

    for (let i = 0; i < wordRows.length; i++) {
      if (isHidden(i)) continue;
      const row = wordRows[i];
      if (!Array.isArray(row)) continue;
      if (row[0] !== word) continue;
      if (hasReading) {
        if (typeof row[1] !== 'string') continue;
        if (normalizeReading(row[1]) !== wantedReading) continue;
      }
      if (match !== -1) return false;
      match = i;
    }

    if (match < 0) return false;
    return accept('w', match, onClose);
  }

  function close() {
    const cb = owner;
    owner = null;
    if (cb) cb();
  }

  function supersede() {
    const cb = owner;
    owner = null;
    if (cb) cb(false);
  }

  function destroy() {
    if (!alive) return;
    alive = false;
    const cb = owner;
    owner = null;
    if (cb) cb(false);
  }

  return { openKanji, openWord, close, supersede, destroy };
}
