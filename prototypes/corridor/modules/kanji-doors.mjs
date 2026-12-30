/* global clearTimeout, document, history, location, MutationObserver, queueMicrotask, setTimeout, URL, window */
/** The doors that lead from Bunki's own screens into the kanji module, and what a kanji sitting says when it is over.
 *
 * The Wall stands over the screen it was opened on and changes nothing there: leaving it, by its own way out or by the
 * phone's Back, shows that screen as it was. This file knows no screen of Bunki. What every door needs is handed in once,
 * when Bunki starts (`hostKanjiDoors`):
 *
 *   boot   gives the Wall, or nothing when it cannot be had
 *   place  names the screen the learner is on, as a string
 *   refresh brings the Save of the page that lies on top up to date, in place, as after a save on that page
 *   say    shows the learner one line, in Japanese or English, and gives back the element it stands in */
let host = {};
export function hostKanjiDoors(tools) { host = tools; }

/** Opens the Wall over the screen the learner is on now. A Wall that arrives late does not open over another one.
 * `back` finds the door that was pressed, where a keyboard stands again when the Wall is closed: the menu's gate, or a
 * row of the screen below, which may have been drawn again in the meantime. With `at` it opens over a kanji's own page,
 * with that kanji in its middle. When the visit ends that page stands as it was left, its folds and its place, and its Save
 * says what is true now: the kanji may have been put into Review on the Wall. */
export async function openWall({ back = '#bar-gate, #ginga-symbol', at = '', ...own } = {}) {
  const { boot, place, refresh, say } = { ...host, ...own };
  const from = place();
  // The first opening fetches the Wall, which takes seconds on a slow line: the press is answered meanwhile.
  let line = null;
  const waiting = setTimeout(() => { line = say('漢字一覧表を開いています…', 'Opening the Kanji Wall…'); }, 400);
  const wall = await boot();
  clearTimeout(waiting);
  if (line) line.hidden = true;
  if (place() !== from) return;
  if (!wall) { say('今は開けません。検索からも探せます。', 'Unavailable right now. Try Search.'); return; }
  // The keyboard stands on the door again, as when a menu is closed. What the Wall covered is out of reach until the page
  // has heard that it is gone, which is the next thing that happens.
  wall.open({ at, onWallExit: () => queueMicrotask(() => {
    document.querySelector(back)?.focus({ preventScroll: true });
    if (at) refresh();
  }) });
  document.querySelector('#bunki-poster-root [data-act="close"]')?.focus({ preventScroll: true });
}

const LEARN_ROW = '[data-study-door="wall"]';
/** The address `?room=kanji` opens the Wall over Learn, with no press. From then on the address says where the learner is, so
 * that a reload shows the same place: the Wall, also while a page opened from it lies over it, or else the tab they went
 * to. Any other start leaves the address alone. `tabs` gives the screens that have an address of their own. */
export async function openAtKanjiAddress(tabs) {
  const room = () => new URL(location.href).searchParams.get('room');
  if (room() !== 'kanji') return;
  await openWall({ back: LEARN_ROW });
  const keep = () => {
    const wall = document.documentElement.hasAttribute('data-poster-open');
    if (!wall && document.getElementById('sheet')) return;
    const { view } = document.body.dataset;
    // the first screen has no name in the address; a room behind a tab keeps the tab's
    const now = wall ? 'kanji' : tabs().includes(view) ? view : ['kanji', null].includes(room()) || view === 'drift' ? '' : room();
    if (now === (room() ?? '')) return;
    const here = new URL(location.href);
    if (now) here.searchParams.set('room', now);
    else here.searchParams.delete('room');
    if (!wall) here.searchParams.delete('pl'); // the row of What's new that led here is done with
    try { history.replaceState(history.state, '', here); } catch { /* the address stays as it was */ }
  };
  keep();
  // every drawing of a screen names it on the body, and the Wall says on the page's root whether it stands
  const watch = new MutationObserver(keep);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-poster-open'] });
  watch.observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
  window.addEventListener('popstate', () => setTimeout(keep));
}

/** The Review home's line for the kanji that wait today, or nothing when none waits. `order` is today's queue, the one a
 * review serves; it is counted here and never judged. `start` begins the kanji-only sitting. */
export function waitingKanjiLine(order, { biLabel, el, start }) {
  const n = order.filter((item) => item.t === 'kanji').length;
  if (!n) return null;
  const line = biLabel('button', 'today-kanji', `漢字 · ${n} 枚 待っている`, `Kanji · ${n} waiting`);
  line.type = 'button';
  line.id = 'review-kanji';
  line.append(el('i', 'today-arrow'));
  line.addEventListener('click', () => start());
  return line;
}

/** The closing words of a kanji-only sitting: how many different kanji were answered, and after how many reviews when a
 * kanji came back. An answer that was taken back does not stand in the history. */
export function kanjiSittingDone(sitting, reviews, tx) {
  const n = new Set(sitting.history.filter((one) => one.key in sitting.done).map((one) => one.item.id)).size;
  const more = reviews > n;
  return tx(`漢字の練習おわり — ${n} 字${more ? `（${reviews} 回）` : ''}`,
    `Session done — ${n} kanji${more ? `, ${reviews} reviews` : ''}`);
}

/** What was answered in a finished unit of the kanji course, for each kind of question. */
export function courseUnitScore(main, { visit, result, el, tx }) {
  for (const [kind, counts] of Object.entries(result.targets)) {
    if (!counts.total) continue;
    const label = kind === 'meaning' ? tx('意味の選択', 'Meaning recognition') : tx('ことば全体の読み', 'Whole-word reading');
    main.append(el('p', 'gloss', `${label}: ${counts.correct} / ${counts.total}`));
    main.append(el('p', 'fine', tx(
      `誤答 ${counts.wrong}・答えを見た ${counts.revealed}・スキップ ${counts.skipped}`,
      `${counts.wrong} incorrect · ${counts.revealed} revealed · ${counts.skipped} skipped`,
    )));
  }
  if (visit.run.schemaVersion === 2) {
    const assisted = result.results.filter((row) => row.assisted).length;
    main.append(el('p', 'fine', tx(`ヒントを使った答え：${assisted}`,
      `Answers with help: ${assisted}`)));
  }
}

/** The foot of a finished unit of the kanji course: how its kanji come into Review, and a door to each kanji's page. */
export function courseUnitFoot(main, { visit, unit, button, el, tx, go, kanjiCourseEntryNode }) {
  main.append(el('p', 'fine', tx('カードにする場合は全項目を開き、そこで保存を選びます。', 'To add a review card, open its full entry and choose Save there.')));
  for (const target of unit.targets) {
    const row = button(`kanji-course-result-${target.id}`, target.kanji, target.kanji,
      () => go(kanjiCourseEntryNode(visit, target, 'kanji'), { invoker: row }), 'chip');
    main.append(row);
  }
}
