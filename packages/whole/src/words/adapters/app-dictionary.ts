/** The app's dictionary behind the words part's interface. The app's module
 *  (prototypes/corridor/modules/dictionary.mjs) reaches into screens, so it isn't imported here:
 *  the shell hands in its two functions, and a test hands in a stand-in. */
import type { Dictionary, Entry } from '../find';

/** a row of the app's full index: number, spelling, reading, first gloss, written forms, kana forms, glosses */
export type AppRow = readonly [
  seq: string | number,
  head: string,
  reading: string,
  gloss: string,
  written?: unknown,
  kana?: unknown,
  glosses?: readonly string[],
];
export interface AppDictionary {
  /** `dictionaryRowsForForm(id)` of the app */
  rowsForForm(spelling: string): readonly AppRow[];
}

export function fromApp(app: AppDictionary): Dictionary {
  return {
    entries(spelling: string): Entry[] {
      return app.rowsForForm(spelling).map((row) => ({
        seq: String(row[0]),
        spelling,
        reading: row[2],
        senses: row[6] && row[6].length > 0 ? row[6] : [row[3]],
      }));
    },
  };
}
