/**
 * Page Light reads the current shell throughout a visit. The voice layer, visit,
 * article catalog and paired study bridge can all change after the first paint.
 * Only the navigation frame is writable here. There is no record writer.
 */
export function pageLightHost(read) {
  return Object.freeze({
    get visit() { return read().S.navigationReturns.at(-1)?.pageLight; },
    get frames() { return read().S.navigationReturns; },
    get view() { return read().S.view; },
    get personalHost() { return read().personalHost; },
    get busy() {
      const { S, learningSourceVisit } = read();
      return learningSourceVisit || S.aiQuiz || S.focus || S.review?.pending;
    },
    get covered() {
      const { S, worldPickerEls } = read();
      return S.navOpen || S.stack.length || worldPickerEls;
    },
    get taken() { return read().S.taken; },
    get readDone() { return read().S.readDone; },
    get catalog() { return read().D.passages; },
    get filmSources() { return read().D.filmSources; },
    get voiceLayer() { return read().voiceLayer; },
    get articleNarration() { return read().articleNarration; },
    get studyBridge() { return read().getCorridorStudyBridge?.(); },
    get savedAnswerFor() { return read().savedAnswerFor; },
    get cancelExcerptPlayback() { return read().cancelExcerptPlayback; },
    discoverable(row) { return read().D.libraryDiscoverable?.(row); },
    recordReady(epoch) { return read().recordReady(epoch); },
    ensureArticle(row) { return read().ensureArticle(row); },
    el(...args) { return read().el(...args); },
    tx(...args) { return read().tx(...args); },
    bi() { return read().bi(); },
    playNarratedExcerpt(...args) { return read().playNarratedExcerpt(...args); },
    roomTransition(change) { return read().roomTransition(change); },

    close(visit) {
      const { S, back, render } = read();
      if (visit) back();
      else { S.view = 'shelf'; render(); }
    },
    clearReturn(visit) {
      delete visit.sourceY;
      delete visit.focusId;
    },
    setPair(visit, pair) { Object.assign(visit, pair); },
    setInvitation(visit, invited) {
      visit.source = invited.source;
      visit.personalized = ['confused', 'kept', 'seen'].includes(invited.kind);
      visit.reread = invited.reread === true;
    },
    setChoices(visit, choices) {
      visit.choices = choices;
      visit.active ??= choices[0];
    },
    rememberLine(visit, key) {
      const i = visit.lines.indexOf(key);
      if (i >= 0) visit.lines.splice(i, 1);
      visit.lines.push(key);
      if (visit.lines.length > 12) visit.lines.shift();
    },
    select(visit, choice, state) {
      visit.active = choice;
      visit.state = state;
    },
    openWord(actual, invoker) {
      const { D, readerEntryNode, go } = read();
      const article = D.passages.find(row => row.id === actual.passage);
      go(readerEntryNode(article.tokens[actual.index], actual.index, article), { invoker });
    },
    openOccurrence(visit, actual, focusId) {
      const { learningSourceCaller, openPassage } = read();
      const caller = learningSourceCaller(focusId);
      visit.sourceY = caller.scroll;
      visit.focusId = focusId;
      openPassage(actual.passage, { index: actual.index, visit: caller, selectTarget: false, markPlace: true });
    },
  });
}
