/** One answer for the two ways of finding a word's number, until they agree.
 *  Way one: the number the text carries for the word that was touched. Way two: the number the dictionary's index
 *  gives for that spelling and reading. Where they differ the text's number answers, because somebody chose it for
 *  this sentence and the index only sorts; the difference is handed on so that it can be counted and mended. */
export type Seq = string;
export type WordNumber =
  | { state: 'agreed'; seq: Seq }
  | { state: 'one-way'; seq: Seq; way: 'text' | 'index' }
  | { state: 'apart'; seq: Seq; text: Seq; index: Seq }
  | { state: 'unknown'; seq: null };

const clean = (seq: string | number | null | undefined): Seq | null => {
  const text = seq == null ? '' : String(seq).trim();
  return text === '' ? null : text;
};

export function wordNumber(
  fromText: string | number | null | undefined,
  fromIndex: string | number | null | undefined,
): WordNumber {
  const text = clean(fromText);
  const index = clean(fromIndex);
  if (text && index) {
    return text === index
      ? { state: 'agreed', seq: text }
      : { state: 'apart', seq: text, text, index };
  }
  if (text) return { state: 'one-way', seq: text, way: 'text' };
  if (index) return { state: 'one-way', seq: index, way: 'index' };
  return { state: 'unknown', seq: null };
}
