/* global clearTimeout, document, queueMicrotask, setTimeout */
/** The doors that lead from Bunki's own screens into the kanji module.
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
  // A keyboard stands on the menu's gate again, as when the menu itself is closed. What the Wall covered is out of reach
  // until the page has heard that it is gone, which is the next thing that happens.
  const gate = () => document.querySelector('#bar-gate, #ginga-symbol')?.focus({ preventScroll: true });
  wall.open({ onWallExit: () => queueMicrotask(gate) });
  document.querySelector('#bunki-poster-root [data-act="close"]')?.focus({ preventScroll: true });
}
