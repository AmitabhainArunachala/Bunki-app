/** What a model is asked in the two steps that need one. Its answer is one JSON object; the tests in rules.mjs decide. */
const give = (value) => JSON.stringify(value, null, 1);

export const writePrompt = ({
  article,
  facts,
  faults = [],
  draft = null,
}) => `You write for a reader of Japanese who studies it.
Write one article in Japanese at level ${article.level}, about 700 characters, and an easier version at N3 in です・ます, about 350.
Use only the claims below. Say a thing no more surely than its claim does. Where a claim has "named", name its source in the text.
Your own wording throughout: nothing taken over from a source, no quotation that is not listed. In politics every side is
heard, and it is always clear who says what. No verdict of your own.
One sentence on each line, then "|", then its English. An empty line between paragraphs.
${faults.length ? `Your last version had these faults. Mend them and change nothing else.\n${give(faults)}\nThe last version:\n${give(draft)}\n` : ''}
The facts:
${give(facts)}

Answer with one JSON object and nothing else:
{"title":"","titleEn":"","easyTitle":"","easyTitleEn":"","lines":"文。|Its English.\\n文。|Its English.","easyLines":""}`;

export const checkPrompt = ({ facts, draft }) => `Check this article. You did not write it.
1. Facts: name every sentence that says more than its claims, or says it more surely, or leaves out who says it.
2. Japanese: name every phrase a native editor would change, and give the better one.
3. English: name every line that does not say what the Japanese says.
Leave out matters of taste.

The facts:
${give(facts)}

The article:
${give(draft)}

Answer with one JSON object and nothing else: {"findings":[{"where":"the sentence","why":"what is wrong and what would be right"}]}`;
