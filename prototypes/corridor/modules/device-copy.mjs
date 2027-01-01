/* The part of a learner's work that is kept outside the study record, for the backup: progress in the decks that keep a
 * ledger of their own, the SRS Study Room of a device that is paired with nothing, their own collections, a guided set,
 * look-ups, "Study next" choices, the goal, the poster's practice and the writing journal. The backup file holds it as
 * one more part beside the record, with its own count and fingerprint; a file made before has none and is taken as it
 * always was.
 *
 * Only what CARRIED names is ever read or written, so a key, a password or another learner's rows cannot travel. The file
 * names no learner: a mark stands where the ids were, and the ids of the device it is put back on take its place. Every
 * place the app keeps something is listed in scripts/ci/learner-places.mjs, with whether it stands in CARRIED.
 *
 * Putting back takes no answer away from what stands here (the record itself is replaced, as it always was). A deck's
 * ledger that differs is set aside where the deck itself offers it again; two histories of a collection and two lists of
 * look-ups are joined; everything else is only filled in where nothing is. Putting the same file back twice changes
 * nothing the second time. The Study Room's record is the study engine's own and is taken whole or not at all: where both
 * devices have answers the other lacks, what is here stays, the learner is told, and the file keeps the rest. So it is
 * with two journals. */

const ASIDE = { 'bunki-cloze': 'before-restore', 'bunki-srs-deck': 'before-import' };
const LEDGERS = { 'bunki-cloze': 'bunki-cloze-state', 'bunki-srs-deck': 'bunki-srs-deck-state' };
const LOOKUPS_KEPT = 500; // as many as the reader keeps
/** The Study Room's record without a pairing: shared-study-preview-day.mjs and shared-study-runtime.mjs own these names. */
const ROOM = { scope: 'test-bunki-shared-preview', database: 'bunki-shared-study-preview-v1',
  name: 'bunki-shared-study:preview-install:v1', lock: 'bunki-shared-study-preview-profile-v1' };

export const CARRIED = [
  { what: 'decks', how: 'ledger', key: /^(bunki-cloze|bunki-srs-deck):(?!prefs$)([^:]+)$/u },
  { what: 'aside', how: 'aside', key: /^(bunki-cloze:[^:]+:(?:before-restore|quarantine)|bunki-srs-deck:[^:]+:(?:before-import|quarantine))(?::[1-9]\d*)?$/u },
  { what: 'choices', how: 'fill', key: /^(?:bunki-cloze:prefs:v3:[^:]+|bunki-srs-deck:[^:]+:look|bunki-goal-v1)$/u },
  { what: 'guided', how: 'fill', key: /^kairo-guided-session-v1:[^:]+(?::previous|:unreadable)?$/u },
  { what: 'lookups', how: 'join', key: /^bunki\.reading-encounters\.v1:(?:standalone:(?<learner>.+)|shared:.+)$/u },
  { what: 'next', how: 'fill', key: /^bunki\.intent-journal\.v1:(?<learner>.+:.+)$/u },
  { what: 'next', how: 'fill', key: /^bunki-shared-study:intent-journal:v1:test-bunki-shared-preview:test-bunki-shared-preview$/u },
  { what: 'journal', how: 'book', key: /^(bunki\.journal\.trial\.v1)$/u },
  { what: 'journal', how: 'aside', key: /^(bunki\.journal\.trial\.v1\.unread\.\d+)$/u },
  { what: 'practice', how: 'fill', key: /^(?:bunki\.poster\.(?:practice|games\.best)\.v1|bunki_v10_known_kanji)$/u },
];

const isPlain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const refuse = (why) => { throw Object.assign(new Error('incomplete or inconsistent backup'), { reason: why }); };
/** In the list of what a file leaves out, beside the titles of collections that were too large: '' stands for all that is
 * beside the record, and these for the collections, the Study Room, the journal or a deck as a whole. */
export const UNREAD = ':collections-unread', ROOM_UNREAD = ':study-room-unread', ROOM_LARGE = ':study-room-large';
const JOURNAL = ':journal', DECK = ':deck';
const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };
/** The place a key belongs to, when a backup of this learner carries it; null otherwise. */
export function carriedPlace(key, learner) {
  for (const place of CARRIED) {
    const match = place.key.exec(key);
    if (match) return match.groups?.learner && match.groups.learner !== learner ? null : { ...place, match };
  }
  return null;
}
export const learnerOf = (scope) => `${scope?.accountId}:${scope?.learnerId}`;
const MARK = { accountId: '<account>', learnerId: '<learner>' };
const ANYONE = learnerOf(MARK);
const unnamed = (text, scope) => text.replaceAll(learnerOf(scope), ANYONE).replaceAll(scope.accountId, MARK.accountId).replaceAll(scope.learnerId, MARK.learnerId);
const named = (text, scope) => text.replaceAll(MARK.accountId, scope.accountId).replaceAll(MARK.learnerId, scope.learnerId);
/** The same in a text, only in the fields that hold ids: what a learner looked up can read like a mark. */
const ID_FIELD = /^(?:learner|installId|draftId|\w*cmdId)$/iu;
function namedText(text, scope) {
  try { return JSON.stringify(JSON.parse(text, (field, value) => (typeof value === 'string' && ID_FIELD.test(field) ? named(value, scope) : value))); }
  catch { return named(text, scope); } // no such text: it goes back as it was
}
const isLedger = (text, [, family, deck]) => {
  const raw = parsed(text);
  return isPlain(raw) && raw.format === LEDGERS[family] && raw.deckId === deck && isPlain(raw.cards);
};
/** The answers in a Study Room record, by their names. Null for a text that is no such record. */
function roomAnswers(text) {
  const row = parsed(text);
  if (!isPlain(row) || row.format !== 'nsrs-replica-store/v1' || !Number.isSafeInteger(row.storageRevision) || !isPlain(row.canonical) || !isPlain(row.local) ||
    row.scope?.learner !== ROOM.scope || row.scope.environment !== ROOM.scope || !/^test-bunki-[\w-]+$/u.test(row.scope.installation)) return null;
  const own = [...Object.values(row.canonical), ...Object.values(row.local)].filter((one) => one?.event && one.event.install !== '@server');
  const reviews = new Set(own.filter((one) => one.event.type === 'review').map((one) => one.event.id)).size;
  return { row, events: new Map(own.map((one) => [one.event.id, one.bodyHash])), reviews };
}
const countPart = (local, personal, room) => {
  const of = (what) => Object.keys(local).filter((key) => carriedPlace(key, ANYONE)?.what === what);
  return { decks: of('decks').length, room: room === null ? 0 : roomAnswers(room)?.reviews, collections: personal.length,
    lookups: of('lookups').reduce((n, key) => n + (parsed(local[key])?.length || 0), 0), places: Object.keys(local).length };
};
const body = ({ version, local, room, personal, left }) => ({ version, local, room, personal, left });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Everything outside the record, as text. */
async function gather({ storage, scope, personal, room }) {
  const local = {};
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).sort();
  for (const key of keys) {
    const place = carriedPlace(key, learnerOf(scope));
    const text = place && storage.getItem(key);
    if (typeof text !== 'string') continue;
    if (place.match.groups?.learner) local[unnamed(key, scope)] = unnamed(text, scope);
    else local[key] = text;
  }
  const left = [], or = (mark, none) => () => { left.push(mark); return none; };
  return { local, rows: await personal.list().catch(or(UNREAD, [])), record: await room.read().catch(or(ROOM_UNREAD, null)), left };
}
/** Whether Export writes this part. The app first learns to read it: a version that does not know the part refuses the
 * whole file. It says true once the version that reads it is out; docs/migrations/backup-device-part.md has the steps.
 * Import takes the part either way. */
export function writesPart() { return false; }
/** What stands beside Import, true of the file Export writes. */
export const importGuide = (tx, writes = writesPart()) => (writes
  ? tx('今の記録が置き換わることがあります。下書きを保存し、自分の控えを書き出して確認してください。控えには学習カードの進み、SRS学習室、自分の教材も入ります。「話す」で残した声、読み込んだ試験問題、ペアリングした学習室の記録は入りません。',
    'Import may replace this record. Save drafts, export your own backup and check the file first. A backup also holds your study decks, the SRS Study Room and your own collections. Voices kept in Speak, exam papers you added and a paired Study Room are not in it.')
  : tx('今の記録が置き換わることがあります。下書きを保存し、自分の控えを書き出して確認してください。デッキ独自の進捗は含まれません。',
    'Import may replace this record. Save drafts, export your own backup and check the file first. Separate deck progress is excluded.'));

/** The backup's text with that part added, when Export writes it. `fits` says whether a file of this text can be read back. Whatever goes wrong
 * here, the learner still gets the record. What does not fit or cannot be read is left out and named, the largest
 * collection first. `unread`: something here could not be read, so this is no full backup and the next one stays due. */
export async function addDevicePart(text, ports, writes = writesPart()) {
  if (!writes) return { text, left: [], unread: false };
  try { return await withDevicePart(text, ports); }
  catch { return { text, left: [''], unread: true }; }
}
async function withDevicePart(text, { storage, scope, personal, room, sha256, fits }) {
  const { local, rows, record, left } = await gather({ storage, scope, personal, room });
  const unread = left.length > 0;
  if (!Object.keys(local).length && !rows.length && record === null && !unread) return { text, left, unread };
  const kept = [...(record === null ? [] : [{ title: ROOM_LARGE, text: record, room: true }]),
    ...rows.map((row) => ({ title: String(row.collection?.title || row.id), text: JSON.stringify(row) }))]
    .sort((a, b) => a.text.length - b.text.length);
  for (;;) {
    const part = { version: 1, local, room: kept.find((row) => row.room)?.text ?? null,
      personal: kept.filter((row) => !row.room).map((row) => row.text), left: [...left] };
    const whole = `${text.slice(0, -1)},"device":${JSON.stringify({ ...part,
      counts: countPart(local, part.personal, part.room), sha256: await sha256(body(part)) })}}`;
    if (fits(whole)) return { text: whole, left, unread };
    if (!kept.length) return { text, left: [...left, ''], unread };
    left.push(kept.pop().title);
  }
}

/** The part of a chosen file, checked whole before anything is asked or written. Null for a file that has none. */
export async function readDevicePart(part, { personal, sha256 }) {
  if (part === undefined) return null;
  if (part?.version > 1) refuse('newer');
  if (!isPlain(part) || !same(Object.keys(part).sort(), ['counts', 'left', 'local', 'personal', 'room', 'sha256', 'version']) ||
    !isPlain(part.local) || !Object.values(part.local).every((text) => typeof text === 'string') ||
    !(part.room === null || (typeof part.room === 'string' && roomAnswers(part.room))) ||
    !Array.isArray(part.personal) || !part.personal.every((text) => typeof text === 'string') ||
    !Array.isArray(part.left) || !part.left.every((title) => typeof title === 'string') || part.version !== 1) refuse('shape');
  if (part.sha256 !== await sha256(body(part)) || !same(part.counts, countPart(part.local, part.personal, part.room))) refuse('fingerprint');
  if (!Object.keys(part.local).every((key) => carriedPlace(key, ANYONE))) refuse('place');
  // a collection this version cannot read stays in the file; the record and the rest must not wait for it
  const rows = [];
  for (const text of part.personal) {
    try { rows.push(await personal.check(parsed(text))); } catch { /* counted below */ }
  }
  return { local: part.local, rows, room: part.room, counts: part.counts, left: part.left, unread: part.personal.length - rows.length };
}

/** The nth text set aside under a key: the key itself, then :2, :3; the journal counts in the key's own last number. An
 * earlier, different one is never written over. */
function setAside(storage, base, text, colon = true) {
  for (let n = 1; ; n += 1) {
    const at = n === 1 ? base : colon ? `${base}:${n}` : base.replace(/\d+$/u, n);
    const held = storage.getItem(at);
    if (held === text) return;
    if (held === null) return void keep(storage, at, text);
  }
}
function keep(storage, key, text) {
  storage.setItem(key, text);
  if (storage.getItem(key) !== text) throw new Error('not-kept');
}
/* The writing journal: whether one book goes on from another. What was written, mended and noted is only ever added to;
 * where a page stands and what the app reads out of its text move with the text. Anything else that differs parts them. */
const MOVES = new Set(['step', 'halves', 'uses', 'ahead', 'shows']);
const goesOn = (now, was) => was === undefined || was === null || was === false || was === '' || same(now, was) ||
  (Array.isArray(was) ? was.every((one, i) => goesOn(now?.[i], one))
    : isPlain(was) && Object.entries(was).every(([name, value]) => goesOn(now?.[name], value)));
const pageGoesOn = (now, was) => !!now && Object.entries(was).every(([name, value]) => MOVES.has(name) || goesOn(now[name], value) ||
  (name === 'text' && String(now.text).startsWith(value)));
const bookGoesOn = (now, was) => now.v === was.v && goesOn(now.notes, was.notes) &&
  was.pages.every((page) => pageGoesOn(now.pages.find((one) => one.id === page.id), page));
const bookOf = (text) => { const book = parsed(text); return Array.isArray(book?.pages) && book.pages.every(isPlain) ? book : null; };
function journalReceipt(previous, here, text) {
  const prior = parsed(previous);
  const before = bookOf(here), after = bookOf(text);
  const pages = new Map(before?.pages.map((p) => [p.id, p]));
  const unchanged = Object.fromEntries(after.pages.filter((p) => same(p, pages.get(p.id)))
    .map((p) => [p.id, before?.changed?.[p.id] ?? 0]));
  const clocks = prior?.raw === text && here === text
    ? { count: prior.count, unchanged: prior.unchanged }
    : { count: before?.count ?? 0, unchanged };
  return JSON.stringify({ id: globalThis.crypto.randomUUID(), ...clocks, raw: text });
}

/* The journal leaves a place for notices when it first opens. This device-only copy lets even
 * a sleeping editor see what was restored if an old window has already saved over it. Reserve the
 * space before touching the book. Only the complete notice counts, once per window. */
function putBook(storage, key, here, text) {
  const notice = `${key}.restore`;
  const previous = storage.getItem(notice);
  // A full browser may have refused the empty slot when the journal opened.
  // Try once more after writing the book. Only a readable page can have an open editor.
  if (previous === null) {
    if (here !== text) keep(storage, key, text);
    try {
      if (bookOf(text).pages.some((page) => Array.isArray(page.looks) && Array.isArray(page.more)) &&
          storage.getItem(key) === text && storage.getItem(notice) === null)
        keep(storage, notice, journalReceipt(previous, here, text));
    } catch {
      // Without a notice the journal joins both copies and offers the other draft.
    }
    return;
  }
  const receipt = journalReceipt(previous, here, text);
  const pending = '?' + receipt;
  try {
    keep(storage, notice, pending);
    if (storage.getItem(key) !== here) throw new Error('not-kept');
    if (here !== text) keep(storage, key, text);
    keep(storage, notice, receipt);
  } catch (error) {
    if (storage.getItem(notice) === pending) {
      if (here !== null && storage.getItem(key) === text && here !== text) keep(storage, key, here);
      keep(storage, notice, previous);
    }
    throw error;
  }
}
function putOne(storage, key, text, { what, how, match }, srs) {
  const here = storage.getItem(key);
  if (here === text) {
    if (how === 'book' && bookOf(text)) putBook(storage, key, here, text);
    return;
  }
  if (how === 'aside') return void setAside(storage, match[1], text, what !== 'journal');
  if (how === 'ledger') {
    // an unreadable ledger travels too, but never into the place of one that can be read
    if (!isLedger(text, match)) return void setAside(storage, `${key}:quarantine`, text);
    const [mine, theirs] = [here !== null && isLedger(here, match) && parsed(here), parsed(text)];
    const goesOn = mine ? srs.goesOnFrom(mine, theirs) : 'no';
    if (goesOn === 'unsure') throw new Error('apart');
    if (goesOn === 'yes') return;
    if (here !== null) setAside(storage, `${key}:${ASIDE[match[1]]}`, here);
    return void keep(storage, key, text);
  }
  if (how === 'join') {
    const rows = [parsed(text), parsed(here)].filter(Array.isArray).flat().filter(isPlain);
    const all = [...new Map(rows.map((row) => [row.id ?? JSON.stringify(row), row])).values()].sort((a, b) => (a.ts || 0) - (b.ts || 0));
    return void keep(storage, key, JSON.stringify(all.slice(-LOOKUPS_KEPT)));
  }
  if (how === 'book') {
    const mine = here !== null && bookOf(here), theirs = bookOf(text);
    const layAside = (book) => setAside(storage, `${key}.unread.1`, book, false);
    if (!theirs) return void layAside(text); // on an empty device too: the live place is for a book that can be read
    if (!mine) { if (here !== null) layAside(here); return putBook(storage, key, here, text); }
    // of two that part, the one from the file is laid aside
    const on = bookGoesOn(mine, theirs) ? mine : bookGoesOn(theirs, mine) ? theirs : null;
    if (!on) { layAside(text); throw new Error('apart'); }
    // what this device chose stays chosen; a book that was only opened has chosen nothing, and the file's choices stand
    const [first, then] = mine.pages.length || mine.notes?.length ? [mine, theirs] : [theirs, mine];
    const next = { ...on, habit: mine.habit ?? theirs.habit, led: first.led ?? then.led, level: first.level ?? then.level };
    if (!same(next, mine)) putBook(storage, key, here, JSON.stringify(next));
    else if (bookGoesOn(theirs, mine)) putBook(storage, key, here, here);
    return;
  }
  if (here === null) keep(storage, key, text);
}
/** Put a checked part back, once the record itself is safely in place. `srs`: the app's one schedule
 * (srs-days.mjs), as the app loaded it; it says of two records of a deck whether one goes on from the other. `failed` counts what could not be kept: the same
 * file can simply be chosen again. `apart` names what stays in the file, because this device's own cannot be joined with it. `moved`: the Study Room was
 * in use meanwhile, so the exchange did not take place. */
export async function putDevicePart(part, { storage, scope, personal, room, srs }) {
  let failed = 0, moved = false;
  const apart = [], or = (title) => (error) => {
    if (error?.message === 'moved') moved = true;
    else if (error?.message !== 'apart') failed += 1;
    else if (!apart.includes(title)) apart.push(title);
  };
  for (const [key, text] of Object.entries(part?.local || {})) {
    const place = carriedPlace(key, ANYONE);
    try {
      if (place.match.groups?.learner) putOne(storage, named(key, scope), namedText(text, scope), place, srs);
      else putOne(storage, key, text, place, srs);
    } catch (error) { or(place.how === 'ledger' ? DECK : JOURNAL)(error); }
  }
  for (const row of part?.rows || []) {
    await personal.put(row).catch(or(String(row.collection.title || row.id)));
  }
  if (typeof part?.room === 'string') await room.put(part.room).catch(or(ROOM_LARGE));
  return { failed, apart, moved };
}

/* ---------------------------------------------------------------- what the learner is told */
const titled = (tx) => (title) => ({ [ROOM_LARGE]: tx('SRS学習室', 'SRS Study Room'), [JOURNAL]: tx('日記', 'Journal'), [DECK]: tx('学習カード', 'Study deck') })[title] || title;
/** What a file leaves out, after an export and before an import; '' when it holds everything. */
export function leftNote(left, tx, chosen = false) {
  if (left.includes('')) return tx('学習カードの進み、SRS学習室の答え、自分の教材、調べたことばは入れられませんでした。',
    'Study decks, the SRS Study Room, your own collections and look-ups could not be included.');
  const large = left.filter((title) => title !== UNREAD && title !== ROOM_UNREAD).map(titled(tx));
  const own = !chosen && left.some((title) => ![UNREAD, ROOM_UNREAD, ROOM_LARGE].includes(title)); // the room has no export
  return [
    left.includes(ROOM_UNREAD) ? tx('SRS学習室の記録は読み取れず、入っていません。', 'The SRS Study Room could not be read and is not in it.') : '',
    left.includes(UNREAD) ? tx('自分の教材は読み取れず、入っていません。', 'Your own collections could not be read and are not in it.') : '',
    large.length ? tx(`大きすぎるため、入っていないもの：${large.join('、')}。${own ? '自分の教材は、それぞれの画面から書き出せます。' : ''}`,
      `Too large to include: ${large.join(', ')}.${own ? ' Export each from its own screen.' : ''}`) : '',
  ].filter(Boolean).join(' ');
}
/** Why a file was refused, when there is more to say than that it was damaged; '' otherwise. */
export const refusalNote = (error, tx) => (error?.reason === 'newer'
  ? tx('新しい版の Bunki で書き出したファイルです。この端末の Bunki を更新してから、もう一度読み込んでください。', 'This file comes from a newer version of Bunki. Update Bunki here, then import it again.') : '');
/** What a chosen file holds beside the record, before the learner says yes. */
export function besideNote(part, tx) {
  const { decks = 0, room = 0, collections = 0, lookups = 0 } = part?.counts || {};
  const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const held = [[decks, `学習カード ${decks} 組`, many(decks, 'study deck')],
    [room, `SRS学習室の答え ${room} 件`, many(room, 'answer') + ' in the SRS Study Room'],
    [collections, `自分の教材 ${collections} 点`, many(collections, 'collection') + ' of your own'],
    [lookups, `調べたことば ${lookups} 件`, many(lookups, 'look-up')]].filter(([n]) => n);
  return [
    decks + room + collections ? '' : tx('デッキ独自の進捗は含まれません。', 'Separate deck progress is not included.'),
    held.length ? tx(`ほかに：${held.map((row) => row[1]).join('、')}。`, `Also: ${held.map((row) => row[2]).join(', ')}.`) : '',
    decks + collections ? tx('学習カードと自分の教材で、この端末の答えが消えることはありません。', 'In your decks and collections, no answer on this device is deleted.') : '',
    decks ? tx('この端末にない答えがファイルにあるデッキは、ファイルの記録で続きます。そのデッキの「前の記録に戻す」で、この端末の記録に戻せます。',
      'Where the file has deck answers that this device lacks, the deck goes on with the file’s; “Put back an earlier record” in that deck brings this device’s back.') : '',
    // it keeps no log of its answers (decks/context-dense/engine.js), so it cannot always tell that one is missing
    decks && Object.keys(part.local || {}).some((key) => carriedPlace(key, ANYONE)?.match[1] === 'bunki-srs-deck')
      ? tx('文脈札では出ないことがありますが、この端末の記録は消さずに残します。', 'The context deck may not offer it, but this device’s record is kept all the same.') : '',
    lookups ? tx(`調べたことばは、両方を合わせて新しい ${LOOKUPS_KEPT} 件が残ります。`, `The newest ${LOOKUPS_KEPT} look-ups of both are kept.`) : '',
    part?.unread ? tx(`この版で読めない教材が ${part.unread} 点あり、ファイルに残します。`, `${many(part.unread, 'collection')} cannot be read by this version and will stay in the file.`) : '',
    part ? leftNote(part.left, tx, true) : '',
  ].filter(Boolean).join(' ');
}
/** After an import that could not put everything back; '' when all of it is here. */
export const unkeptNote = ({ failed, apart, moved }, tx) => [
  failed ? tx('記録は戻りました。学習カードなどの一部は戻せていません。空きを作り、再読み込みして、同じファイルをもう一度読み込んでください。',
    'Your record is restored, but some study decks, collections or Study Room answers are not. Free some space, reload, and import the same file again.') : '',
  moved ? (failed ? '' : tx('記録は戻りました。', 'Your record is restored. ')) + tx('読み込み中にSRS学習室の記録が変わったため、学習室はそのまま残しました。ほかの Bunki の窓を閉じ、再読み込みして、同じファイルをもう一度読み込んでください。',
    'The SRS Study Room changed while the file came in, so it stays as it is. Close other Bunki windows, reload, and import the same file again.') : '',
  apart.length ? tx(`この端末の「${apart.map(titled(tx)).join('」「')}」には、ファイルにないものがあるため、そのまま残しました。ファイルの分は加えていません。このファイルを残しておいてください。`,
    `${apart.map(titled(tx)).join(', ')}: this device has work of its own that the file lacks, so it stays as it is and nothing from the file was added. Keep the file.`) : '',
].filter(Boolean).join(' ');

/* ---------------------------------------------------------------- the learner's own collections (decks/personal)
 * Their store, their checks and their way of joining two histories of one collection are the deck's own. */
/** All rows of a store that is there, without making a database in a fresh browser. An aborted initial version
 * transaction leaves none behind, also on Cancel. A store this build does not know, or cannot read, is not an empty one. */
function rowsOf(database, name) {
  return new Promise((resolve, reject) => {
    let absent = false, blocked = false;
    const request = indexedDB.open(database);
    request.onupgradeneeded = () => { absent = true; request.transaction.abort(); };
    request.onerror = (event) => { event.preventDefault(); void (absent ? resolve([]) : reject(request.error)); };
    request.onblocked = () => { blocked = true; reject(new Error('store-blocked')); };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; } // too late: nobody waits for it, and it must not stand in another window's way
      db.onversionchange = () => db.close();
      try {
        if (db.version !== 1 || !same([...db.objectStoreNames], [name])) throw new Error('store-unknown');
        const tx = db.transaction(name, 'readonly');
        const query = tx.objectStore(name).getAll();
        tx.oncomplete = () => { db.close(); resolve(query.result); };
        tx.onabort = tx.onerror = () => { db.close(); reject(tx.error || new Error('store-unreadable')); };
      } catch (error) { db.close(); reject(error); }
    };
  });
}
export async function personalRows() {
  const { DB_NAME } = await import('../decks/personal/store.mjs');
  return rowsOf(DB_NAME, 'collections');
}
/** Whether nothing of the learner's own is here. A store this build does not know is not empty. */
export async function personalCollectionsEmptyForAdoption() {
  try { return !(await personalRows()).length; }
  catch (error) { if (error?.message === 'store-unknown') return false; throw error; }
}
async function tools(library, pin) {
  const [{ createEngine }, { validateCollection, validateEnrichment }, { openStore }, { mergeEnrichment }] = await Promise.all([
    import('../decks/personal/engine.mjs'), import('../decks/personal/schema.mjs'), import('../decks/personal/store.mjs'), import('../decks/personal/enrichment.mjs')]);
  return { engine: (collection) => createEngine(collection, library, pin), validateCollection, validateEnrichment, openStore, mergeEnrichment };
}
/** `library` and `pin`: the scheduling library and its pinned settings, as the app loaded them. */
export const personalPort = (library, pin) => ({
  list: personalRows,
  async check(row) {
    const { engine, validateCollection, validateEnrichment } = await tools(library, pin);
    if (!isPlain(row) || !isPlain(row.collection) || row.id !== row.collection.id) refuse('collection');
    await validateCollection(row.collection);
    if (row.enrichment !== undefined) await validateEnrichment(row.enrichment, row.collection);
    engine(row.collection).validate(row.progress);
    return row;
  },
  async put(row) {
    const { engine, openStore, mergeEnrichment } = await tools(library, pin);
    const store = await openStore();
    try {
      const here = await store.get(row.id);
      const next = here ? joinCollection(here, row, { engine: engine(here.collection), mergeEnrichment }) : row;
      if (!same(next, here)) await store.update(row.id, here?.revision ?? null, () => next);
    } finally { store.close(); }
  },
});
/** The row here with what the file's adds to it, by the deck's own rules. Another edition, two histories that each hold
 * answers of their own, two different explanations of one number: these cannot be joined, and what is here stays. */
export function joinCollection(here, row, { engine, mergeEnrichment }) {
  if (here.collection.contentDigest !== row.collection.contentDigest) throw new Error('apart');
  try {
    const older = row.enrichment?.revision < here.enrichment?.revision;
    const enrichment = older ? here.enrichment : mergeEnrichment(here.enrichment, row.enrichment);
    return { ...here, progress: engine.previewImport(here.progress, row.progress).result, ...(enrichment ? { enrichment } : {}) };
  } catch { throw new Error('apart'); }
}

/* ---------------------------------------------------------------- the SRS Study Room without a pairing
 * One row of the study engine's store, as the engine wrote it, put back by the engine's own writer. A paired room's record
 * is kept by its server and is never read here. */
/** The record the room opens on this device (ownInstallation in shared-study-preview-day.mjs), or null. */
async function roomHere() {
  const rows = (await rowsOf(ROOM.database, 'replicas')).map((row) => roomAnswers(JSON.stringify(row))).filter(Boolean);
  const name = localStorage.getItem(ROOM.name), named = rows.find(({ row }) => row.scope.installation === name);
  if (!named && rows.length > 1) throw new Error('room-unclear');
  return named || rows[0] || null;
}
const holdsAll = (more, less) => [...less.events].every(([id, hash]) => more.events.get(id) === hash);
/** One exchange of the room's record for the file's. False: an open room saved something meanwhile, and what is here stays. */
async function exchangeRoom(storage, file) {
  // The revision is read first and the answers after it. One that an open room saves from here on moves the revision,
  // and the swap below fails; and that room holds an older revision, so it cannot write over this one.
  const before = await storage.read(file.row.scope), there = before && roomAnswers(JSON.stringify(before));
  const here = await roomHere();
  if (here && holdsAll(here, file)) return true;
  if ((here && !holdsAll(file, here)) || (before && !(there && holdsAll(file, there)))) throw new Error('apart');
  const row = { ...file.row, storageRevision: Math.max(before?.storageRevision || 0, file.row.storageRevision) + 1 };
  if (!(await storage.compareAndSwap(file.row.scope, before?.storageRevision ?? null, row))) return false;
  keep(localStorage, ROOM.name, file.row.scope.installation);
  // The record that stood here under another name stays, whole, and is closed: the engine saves nothing more into a
  // record of another epoch, and opens none. So the name goes first: at every moment it is that of a record that opens.
  // An answer saved here since the look above has moved the revision; then this cannot be closed, and its name comes back.
  const was = here?.row;
  if (!was || was.scope.installation === file.row.scope.installation) return true;
  let closed = false;
  try {
    closed = await storage.compareAndSwap(was.scope, was.storageRevision, { ...was, storageRevision: was.storageRevision + 1, epoch: was.epoch + 1 });
  } finally { if (!closed) keep(localStorage, ROOM.name, was.scope.installation); }
  return closed;
}
export const roomPort = {
  async read() {
    const here = await roomHere();
    return here?.events.size ? JSON.stringify(here.row) : null;
  },
  put: (text) => navigator.locks.request(ROOM.lock, async () => {
    const file = roomAnswers(text);
    const { createSharedStudyStorage } = await import('../shared-study-storage.mjs');
    const storage = createSharedStudyStorage({ databaseName: ROOM.database });
    try {
      // The next look tells what was saved meanwhile. An answer that the file lacks keeps the room as it is, and the
      // learner is told so at once; the day's new cards do not.
      for (let looks = 1; !(await exchangeRoom(storage, file)); looks += 1) if (looks === 3) throw new Error('moved');
    } finally { await storage.close(); }
    // a room still open on the record that was here must end (onRecordReplaced in shared-study-preview-day.mjs); other windows
    // hear it from the browser, this one does not
    globalThis.dispatchEvent(new Event('bunki:study-room-replaced'));
  }),
};
