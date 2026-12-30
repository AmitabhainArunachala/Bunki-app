/* global document, window, location, history, fetch, requestAnimationFrame */
/**
 * The row of rooms in Learn (and in Tests, in the layout under test): what each door says and its button. What a door
 * does stays with the room it opens, so the actions are handed in, by the door's name.
 *
 * 書く / Write leads out of the app's page to the journal's own page. It stands in the row only when this build carries
 * the journal (`journal/door.json` says so; the repository's own says no). The app lets go of the study record when its
 * page is left, and a page that the browser brings back out of its memory could no longer save. So the door leaves the
 * address of its room behind, and the way back loads the app there and shows the door again.
 */
const LEFT = '#write';
const at = (file) => new URL(`journal/${file}`, document.baseURI).href;

let carried = null; // null until it was asked
let left = false; // the door was pressed on this very page
const turns = new Set();
let owed = 0; // turns of 25 ms in which the click of a lifted finger may still come
let owedTimer;
/** Runs `draw` in a turn of its own, once however often it was asked for. An answer that lands while a press is being
 * told to its listeners runs between two of them, before the app knows that a finger is down. A phone sends the click a
 * moment after the finger is up: until it has come, or for half a second when none does, `draw` waits. The half second
 * is counted in turns, not by the clock: a page that stands still for longer would find it over before its click. */
export function inItsOwnTurn(draw) {
  if (turns.has(draw)) return;
  turns.add(draw);
  const turn = () => {
    if (owed) return void setTimeout(turn, 25);
    turns.delete(draw);
    draw();
  };
  setTimeout(turn);
}
const countOwed = () => { if (owed && --owed) owedTimer = setTimeout(countOwed, 25); };
window.addEventListener('pointerup', (event) => {
  if (event.pointerType !== 'touch') return;
  owed = 20;
  clearTimeout(owedTimer);
  owedTimer = setTimeout(countOwed, 25);
}, true);
window.addEventListener('click', () => { owed = 0; }, true);

/** Asks once whether this build carries the journal; `arrived` draws the row again when it does. */
export function askForJournal(arrived) {
  if (carried !== null) return;
  carried = false;
  fetch(at('door.json')).then((r) => (r.ok ? r.json() : null)).then((door) => {
    if (door?.v !== 1 || door.open !== true) return;
    carried = true;
    window.addEventListener('pageshow', (event) => { if (event.persisted && left) location.reload(); });
    arrived();
  }).catch(() => { /* no journal on this visit */ });
}

function toJournal(room) {
  left = true;
  const back = new URL(location.href);
  back.search = '';
  back.searchParams.set('room', room);
  back.hash = LEFT;
  try { history.replaceState(history.state, '', back); } catch { /* the way back then opens the app's first page */ }
  location.assign(at(`index.html?from=${room}`));
}
let arriving = false; // back from the journal, and the room is still drawing itself
/** From the first drawing of the door until its reader does something, and for three seconds at most. */
function arrive() {
  arriving = true;
  const hand = new AbortController();
  const done = () => { arriving = false; hand.abort(); };
  for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown'])
    window.addEventListener(type, done, { capture: true, passive: true, signal: hand.signal });
  setTimeout(done, 3000);
  // the address forgets the door, so a later reload is as ever
  const here = new URL(location.href);
  here.searchParams.delete('room');
  here.hash = '';
  try { history.replaceState(history.state, '', here); } catch { /* it stays in the address */ }
}
/** Back from the journal the door comes into view, also when late counts draw the room again from its top. */
function welcome(door) {
  if (!arriving && location.hash !== LEFT) return;
  requestAnimationFrame(() => {
    if (left || !door.isConnected) return; // on the way out the address belongs to the way back
    if (location.hash === LEFT) arrive();
    if (!arriving) return;
    door.scrollIntoView({ block: 'center' });
    door.focus({ preventScroll: true });
  });
}

/** @returns {Record<string, HTMLButtonElement> & { due: number }} */
export function studyDoors({ el, tx, bi, due, counts, places, guided, speaks, room, go }) {
  const { tests, sections, written } = counts;
  const rows = [
    ['review', '復習', 'Review cards', due ? tx(`${due} 枚 待っている`, `${due} card${due === 1 ? '' : 's'} waiting`) : tx('待っている札はない', 'none waiting')],
    ['mock', 'JLPT 模試・練習', 'JLPT tests & practice', tests
      ? tx(`${tests}組 · 級と長さを選ぶ`, `${tests} tests · choose a level and length`)
      : written ? tx(`筆記テスト ${written}組`, `${written} written test${written === 1 ? '' : 's'}`)
      : sections ? tx(`${sections}組の練習`, `${sections} practice set${sections === 1 ? '' : 's'} · practice sets available`)
        : tx('以前の練習', 'Earlier practice exercises')],
    ['guided', '案内つきの練習', 'Guided test practice', guided],
    ...(speaks ? [['speak', '話す', 'Speak', tx('先生と、今日のことばで', 'with the tutor, in your words')]] : []),
    ...(speaks && carried ? [['write', '書く', 'Write', tx('今日の一枚を、日本語で', 'today’s page, in Japanese')]] : []),
    ['lessons', 'レッスン', 'lessons', tx('漢字コースと語彙の稽古', 'the kanji course and vocabulary lessons')],
    ['sentence', '文の練習', 'sentence practice', tx('保存した文で作る', 'from the sentences you saved')],
    ['probe', '読みの確認', 'Reading check', tx('まだ保存していない熟語を読む', 'read compounds you haven’t saved')],
    // the Wall, where this build has it
    ...(go.wall ? [['wall', '漢字一覧表', 'Kanji Wall', tx('学年・部首・読みから漢字を選ぶ', 'choose a kanji by grade, radical or reading')]] : []),
    // the reference library, named in the layout under test for what it holds
    places ? ['levels', 'JLPT・漢検の一覧', 'JLPT & Kanken lists', tx('級ごとの語・漢字・文法', 'Words, kanji and grammar by level')]
      : ['levels', '参考書庫', 'reference library', tx('JLPT・漢検の一覧', 'JLPT and Kanji Kentei lists')],
  ];
  const actions = { ...go, write: () => toJournal(room) };
  const doors = { due };
  // every door in sentence case, as the places are named (tighten pass: both layouts)
  const cap = (text) => (bi() ? text.replace(/^[a-z]/, (c) => c.toUpperCase()) : text);
  for (const [id, ja, en, sub] of rows) {
    const b = el('button', 'study-door');
    b.type = 'button';
    b.dataset.studyDoor = id;
    b.append(el('span', 'study-door-t', cap(tx(ja, en))));
    b.append(el('span', 'study-door-sub', cap(sub)));
    b.addEventListener('click', actions[id]);
    doors[id] = b;
  }
  if (doors.write) welcome(doors.write);
  return doors;
}
