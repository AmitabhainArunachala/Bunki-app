/**
 * NIGHT-104AR Standalone Red Judge (for Wave-2 NIGHT-104A — Offer practice at an article break).
 *
 * Scoped strictly to `prototypes/corridor/modules/reader-pocket.mjs` (preserving all four existing
 * pocket-reading exports untouched as green controls; zero storage/FSRS/DOM coupling).
 *
 * Proves PLAN Step 5 & BOARD row NIGHT-104A:
 *   - Immediate help during reading is always allowed without interrupting at a paragraph turn.
 *   - Only after repeated reveals of a word (e.g., 組織 >= 2 reveals in the article) AND only at
 *     an article break (`atArticleEnd: true`), offer at most ONE optional practice item in a
 *     fresh sentence distinct from the article's own sentences.
 *   - Single lookup never triggers an offer; mid-article paragraph turn never triggers an offer;
 *     unavailable fresh sentence abstains safely (returns null offer, never reuses same quote).
 *   - Skip ("not now") clears the offer cleanly with ZERO failure, ZERO FSRS card/enrollment,
 *     ZERO permanent ban, and preserves eligibility for a later independent encounter/article.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const POCKET_PATH = resolve(ROOT, 'prototypes/corridor/modules/reader-pocket.mjs');
const mod = await import(pathToFileURL(POCKET_PATH).href);

test('GREEN CONTROL: existing pocket-reading exports stay intact', () => {
  for (const name of ['gapSleep', 'pageTimer', 'createPocketPlayer', 'createReaderMediaSession']) {
    assert.equal(typeof mod[name], 'function', `existing export ${name} must remain intact`);
  }
});

test('NIGHT-104A RED ON BASE: no interruption at paragraph turn; repeated reveals earn one optional fresh-line offer only at article end', () => {
  for (const fn of ['createArticleBreakState', 'recordReaderReveal', 'evaluateArticleBreakOffer', 'skipArticleBreakOffer']) {
    assert.equal(typeof mod[fn], 'function', `reader-pocket.mjs must export ${fn}`);
  }

  const articleText = '地域の組織が祭りを開いた。組織の役割は広い。';
  const freshCandidates = [
    { id: 'fresh-same', word: '組織', text: '地域の組織が祭りを開いた。', sourceId: 'art-1' }, // duplicate of read sentence -> MUST reject!
    { id: 'fresh-new', word: '組織', text: '新しい組織を作った。', sourceId: 'art-other' },    // genuine fresh sentence!
  ];

  let st = mod.createArticleBreakState({ articleId: 'art-1', readSentences: ['地域の組織が祭りを開いた。', '組織の役割は広い。'] });
  assert.ok(Object.isFrozen(st));

  // Immediate help #1 (single reveal) -> always allowed, NEVER triggers an offer even at end
  st = mod.recordReaderReveal(st, { word: '組織', paragraphIndex: 0, at: 1000 });
  assert.equal(st.immediateHelpAllowed, true);
  assert.equal(
    mod.evaluateArticleBreakOffer(st, { atArticleEnd: false, paragraphIndex: 0, freshSentences: freshCandidates }).offer,
    null,
    'single reveal at paragraph turn must not interrupt',
  );
  assert.equal(
    mod.evaluateArticleBreakOffer(st, { atArticleEnd: true, paragraphIndex: 1, freshSentences: freshCandidates }).offer,
    null,
    'single reveal alone does not trigger end-of-article offer',
  );

  // Repeated reveal #2 at paragraph turn -> STILL zero interruption mid-article!
  st = mod.recordReaderReveal(st, { word: '組織', paragraphIndex: 1, at: 2000 });
  const midTurn = mod.evaluateArticleBreakOffer(st, { atArticleEnd: false, paragraphIndex: 1, freshSentences: freshCandidates });
  assert.equal(midTurn.offer, null, 'must NEVER interrupt at a paragraph turn even after repeated reveals');
  assert.equal(midTurn.reason, 'not-at-article-end');

  // At article end -> offers ONE optional practice item in the genuinely FRESH sentence!
  const endEval = mod.evaluateArticleBreakOffer(st, { atArticleEnd: true, paragraphIndex: 2, freshSentences: freshCandidates });
  assert.ok(Object.isFrozen(endEval) && endEval.offer && Object.isFrozen(endEval.offer));
  assert.equal(endEval.offer.word, '組織');
  assert.equal(endEval.offer.sentenceId, 'fresh-new');
  assert.equal(endEval.offer.text, '新しい組織を作った。');
  assert.notEqual(endEval.offer.text, '地域の組織が祭りを開いた。', 'must never reuse an already-read sentence as fresh');
  assert.equal(endEval.offer.optional, true);
  assert.equal(endEval.offer.createsCard, false);
  assert.equal(endEval.offer.createsGrade, false);

  // If ONLY already-read sentences exist, abstain cleanly (no fabricated/recycled fresh offer)
  const noFresh = mod.evaluateArticleBreakOffer(st, {
    atArticleEnd: true,
    paragraphIndex: 2,
    freshSentences: [freshCandidates[0]],
  });
  assert.equal(noFresh.offer, null);
  assert.equal(noFresh.reason, 'no-fresh-sentence');
});

test('NIGHT-104A RED ON BASE: Skip ("not now") clears offer with zero failure, card, or ban and preserves later independent eligibility', () => {
  for (const fn of ['createArticleBreakState', 'recordReaderReveal', 'evaluateArticleBreakOffer', 'skipArticleBreakOffer']) {
    assert.equal(typeof mod[fn], 'function');
  }

  const fresh = [{ id: 'fresh-1', word: '組織', text: '新しい組織を作った。', sourceId: 'art-other' }];
  let st = mod.createArticleBreakState({ articleId: 'art-1', readSentences: ['地域の組織が祭りを開いた。'] });
  st = mod.recordReaderReveal(st, { word: '組織', paragraphIndex: 0, at: 1000 });
  st = mod.recordReaderReveal(st, { word: '組織', paragraphIndex: 1, at: 2000 });

  const offered = mod.evaluateArticleBreakOffer(st, { atArticleEnd: true, freshSentences: fresh });
  assert.ok(offered.offer);

  const skipped = mod.skipArticleBreakOffer(st, { offerId: offered.offer.offerId, word: '組織', at: 3000 });
  assert.ok(Object.isFrozen(skipped));
  assert.equal(skipped.state.dismissedInArticle, true);
  assert.equal(skipped.effect.failureRecorded, false, 'Skip must NEVER record a failure');
  assert.equal(skipped.effect.cardCreated, false, 'Skip must NEVER create a card or enrollment');
  assert.equal(skipped.effect.banned, false, 'Skip must NEVER permanently exclude the word');
  assert.equal(skipped.effect.laterEligible, true, 'Skip must preserve later independent eligibility');

  // Within the same article after Skip, the offer stays cleared
  const afterSkipSameArticle = mod.evaluateArticleBreakOffer(skipped.state, { atArticleEnd: true, freshSentences: fresh });
  assert.equal(afterSkipSameArticle.offer, null);

  // In a NEW later article with independent repeated reveals, 組織 remains eligible!
  let later = mod.createArticleBreakState({
    articleId: 'art-2',
    readSentences: ['市民の組織が広がった。'],
    priorHistory: skipped.history,
  });
  later = mod.recordReaderReveal(later, { word: '組織', paragraphIndex: 0, at: 90_000 });
  later = mod.recordReaderReveal(later, { word: '組織', paragraphIndex: 1, at: 91_000 });
  const laterOffer = mod.evaluateArticleBreakOffer(later, { atArticleEnd: true, freshSentences: fresh });
  assert.ok(laterOffer.offer, 'skipped word must remain eligible in a later independent article');
  assert.equal(laterOffer.offer.word, '組織');
});
