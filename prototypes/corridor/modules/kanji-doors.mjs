/* global clearTimeout, document, setTimeout */
/** The doors that lead from Bunki's own screens into the kanji module, and what a kanji sitting says when it is over.
 *
 * The Wall stands over the screen it was opened on and changes nothing there: leaving it, by its own way out or by the
 * phone's Back, shows that screen as it was. This file knows no screen of Bunki. What a door needs is handed in:
 *
 *   boot   gives the Wall, or nothing when it cannot be had
 *   place  names the screen the learner is on, as a string
 *   say    shows the learner one line, in Japanese or English, and gives back the element it stands in */

/** Opens the Wall over the screen the learner is on now. A Wall that arrives late does not open over another one. */
export async function openWall({ boot, place, say }) {
  const from = place();
  // The first opening fetches the Wall, which takes seconds on a slow line: the press is answered meanwhile.
  let line = null;
  const waiting = setTimeout(() => { line = say('漢字一覧表を開いています…', 'Opening the Kanji Wall…'); }, 400);
  const wall = await boot();
  clearTimeout(waiting);
  if (line) line.hidden = true;
  if (place() !== from) return;
  if (!wall) { say('今は開けません。検索からも探せます。', 'Unavailable right now. Try Search.'); return; }
  // a keyboard stands on the menu's gate again, as when the menu itself is closed
  wall.open({ onWallExit() { document.getElementById('bar-gate')?.focus({ preventScroll: true }); } });
  document.querySelector('#bunki-poster-root [data-act="close"]')?.focus({ preventScroll: true });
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
