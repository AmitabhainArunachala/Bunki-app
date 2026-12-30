/** R12a, R12b, R12c: the back of a kanji card in the review, and the button that takes the last answer back. */
const repo = process.env.KANJI_REPO;
const { learner } = await import(`file://${repo}/scripts/prototype/kanji-checks/learner.mjs`);
const back = async (page, lib) => {
  await lib.startReview(page);
  await lib.turnCard(page);
};
const undo = async (page, lib) => {
  await back(page, lib);
  await lib.answerCard(page);
};
const timed = async (page, lib) => {
  await lib.startKanjiSitting(page);
  await lib.turnCard(page);
  await lib.answerCard(page);
};
const two = (name, lang, go, due, step) => ({
  name,
  lang,
  go,
  record: learner({ due }),
  before: step,
  after: step,
});
export const pictures = [
  two('R12-card-en', 'en', '?room=tray', '生', back),
  two('R12-card-ja', 'ja', '?room=tray', '生', back),
  two('R12-kun-only-en', 'en', '?room=tray', '峠', back),
  two('R12-undo-en', 'en', '?room=tray', '日人方', undo),
  two('R12-undo-ja', 'ja', '?room=tray', '日人方', undo),
  two('R12-timed-en', 'en', '?room=dojo', '日人方', timed),
];
