/** The one way into the kanji module: `mountKanji({ root, host })`.
 *
 *   root  the element the Wall is put into
 *   host  the app behind it: the port, method by method in docs/KANJI_STUDY_SUBSYSTEM/BOUNDARY.md
 *
 * The answer is the Wall's own handle, closed at first; `open()` shows it. Whoever shows the module loads this file and no
 * other of this folder. */
import { mountKanjiPoster } from './poster-app.mjs';

export async function mountKanji({ root, host }) {
  return mountKanjiPoster(host, root);
}
