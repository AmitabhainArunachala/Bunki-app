/** Word art: a picture that says the word, placed before the app's own entry. The entry is the app's, unchanged.
 *
 * word-art/index.json is the one record of the pictures: { words: [{ seq, word, reading, en, file, w, h, kind, alt: { ja,
 * en }, ground, ink, say, face, focus, work | made }] }. `kind` is "open" (no letters in the file: the word is laid over it
 * as live type, inside `say`, a box in fractions of the picture; `down` writes it downward, `over` lets the small line
 * above it run wider than the box) or "lettered" (the word is brushed into the picture, so
 * all of it is shown and only the reading and meaning stand under it; `whole` marks the ones whose word runs low, which a
 * phone makes small enough to show to its last letter on the first screen). `work` credits a museum's picture, `made` one made
 * by AI. A picture is loaded when its word is opened, never ahead. */

const BASE = 'word-art/';
const keyOf = (word, reading) => `${word}\n${reading}`;
const unavailable = new Set();
let rows = null;
let loading = null;

const fromSite = async (signal) => {
  // the packaged copy that opens from a file has no pictures beside it, and a browser refuses to ask a file for them
  if (globalThis.location?.protocol === 'file:') return { words: [] };
  const response = await fetch(`${BASE}index.json`, { signal });
  if (!response.ok) throw new Error(`word art index: ${response.status}`);
  return response.json();
};

/** Reads the record once. A failure leaves every entry as it is without art, and the next word asks again. */
export function loadWordArt(read = fromSite) {
  loading ||= read().then(
    (record) => {
      rows = new Map(record.words.map((row) => [keyOf(row.word, row.reading), row]));
    },
    () => {
      loading = null;
    },
  );
  return loading;
}

/** The idle read reserves space for a picture before a word opens. WebKit can
 * run it after beforeunload, while the old page is still visible. Abandon
 * only this warm-up with the page's loads. A later word can still ask. */
export function warmWordArt(signal) {
  if (signal.aborted) return Promise.resolve();
  return loadWordArt(() => fromSite(signal));
}

export const wordArtReady = () => rows !== null;

/** The picture of an entry already told apart: its spellings, its reading, and every dictionary number known for it. */
export function wordArtFor({ spellings, reading, seqs = [] }) {
  if (!rows || !reading) return null;
  const row = spellings.map((word) => rows.get(keyOf(word, reading))).find(Boolean);
  const known = seqs.filter((seq) => seq != null && seq !== '');
  return row && !unavailable.has(row.file) && known.every((seq) => String(seq) === row.seq) ? row : null;
}

/** Whose picture it is, in one line for the page's Sources. */
export function wordArtCredit(row, lang = 'ja') {
  const ja = lang === 'ja';
  if (row.made) return ja ? `絵：AIで作成（${row.made.date}）` : `Picture: made with AI (${row.made.date})`;
  const { maker, title, date, museum, number, license, changed } = row.work;
  const named = [maker, title, date, museum, number, license].filter(Boolean).join(ja ? '、' : ', ');
  return ja ? `絵：${named}` : `Picture: ${named}${changed ? `. ${changed}` : ''}`;
}

/** Puts the picture before the entry's headword, as one element in one step. Its size stands before the file arrives, so
 * nothing moves; a file that cannot be had takes the whole element with it. */
export function mountWordArt(sheet, row, { lang = 'ja' } = {}) {
  const head = sheet.querySelector(':scope > h2.headword');
  if (!head) return null;
  removeWordArt(sheet);
  const doc = sheet.ownerDocument;
  const make = (tag, className, text, spoken) => {
    const node = doc.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    if (spoken) node.lang = spoken;
    return node;
  };
  const art = make('figure', 'word-art');
  art.dataset.kind = row.kind;
  art.dataset.japaneseLookup = 'off';
  art.style.setProperty('--wa-ground', row.ground);
  art.style.setProperty('--wa-ink', row.ink);
  art.style.setProperty('--wa-ratio', String(row.w / row.h));

  const picture = make('img', 'word-art-picture');
  picture.alt = row.alt[lang === 'ja' ? 'ja' : 'en'];
  picture.width = row.w;
  picture.height = row.h;
  picture.decoding = 'async';
  picture.draggable = false;
  if (row.focus) picture.style.objectPosition = row.focus.map((at) => `${at * 100}%`).join(' ');
  picture.addEventListener(
    'error',
    () => {
      unavailable.add(row.file);
      art.remove();
    },
    { once: true },
  );

  // The entry's own headword, reading and meaning follow: these letters belong to the picture and are not read out twice.
  const say = make('div', 'word-art-say');
  say.setAttribute('aria-hidden', 'true');
  const reading = row.reading === row.word ? null : make('span', 'word-art-reading', row.reading, 'ja');
  const meaning = make('span', 'word-art-meaning', row.en, 'en');
  if (row.kind === 'open') {
    const word = make('span', 'word-art-word', row.word, 'ja');
    word.dataset.face = row.face;
    word.style.setProperty('--wa-letters', String([...row.word].length));
    const line = make('span', 'word-art-line');
    line.append(...[reading, meaning].filter(Boolean));
    say.append(line, word);
    const [x0, y0, x1] = row.say;
    say.style.insetInline = `${x0 * 100}% ${(1 - x1) * 100}%`;
    say.style.top = `${y0 * 100}%`;
    say.style.setProperty('--wa-room', String(x1 - x0));
    if (row.down) say.dataset.down = '';
    if (row.over) say.dataset.over = '';
  } else {
    if (row.whole) art.dataset.whole = '';
    say.append(...[reading, meaning].filter(Boolean));
  }
  art.append(picture, say);
  picture.src = BASE + row.file;
  head.before(art);
  return art;
}

export function removeWordArt(sheet) {
  sheet.querySelector(':scope > .word-art')?.remove();
}
