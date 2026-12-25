/** The whole sentence round a letter, from one 。 to the next: the same cut for a look-up and for a word's page. */
export function sentenceRound(text: string, at: number): string {
  const from = text.lastIndexOf('。', at - 1) + 1;
  const end = text.indexOf('。', at);
  return text.slice(from, end < 0 ? text.length : end + 1);
}
