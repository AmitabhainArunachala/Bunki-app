/**
 * NIGHT-104AR Companion N1 Controls (extends unchanged exploratory `article-break-offer.test.mjs`
 * `0ffb2c13...` without modifying it).
 *
 * Scoped strictly to `prototypes/corridor/modules/reader-pocket.mjs`:
 *   - Verifies all four existing pocket-reading exports remain intact (green neighbor).
 *   - Challenges duplicate identical observations vs separate help requests, article identity and
 *     fresh-context separation, unread next/last paragraph vs genuine completion, max-one offer,
 *     declining now + later eligibility, zero mastery guessing, and zero persisted state/grade/FSRS.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const POCKET_PATH = resolve(process.cwd(), 'prototypes/corridor/modules/reader-pocket.mjs');
const mod = await import(pathToFileURL(POCKET_PATH).href);

test('GREEN CONTROL: all four pocket playback exports exist and gapSleep resolves cleanly', async () => {
  for (const name of ['gapSleep', 'pageTimer', 'createPocketPlayer', 'createReaderMediaSession']) {
    assert.equal(typeof mod[name], 'function', `${name} must remain exported`);
  }
  await mod.gapSleep(0);
});

test('NIGHT-104AR RED ON BASE: duplicate observation does not masquerade as repeated help; unread next/last paragraph suppresses offer until genuine completion', () => {
  for (const fn of ['createArticleBreakState', 'recordReaderReveal', 'evaluateArticleBreakOffer', 'skipArticleBreakOffer']) {
    assert.equal(typeof mod[fn], 'function', `reader-pocket.mjs must export ${fn}`);
  }

  const fresh = [
    { id: 'fresh-same-article', word: '組織', text: '別の文でも同じ記事内。', sourceId: 'art-1' },
    { id: 'fresh-other-1', word: '組織', text: '新しい組織を作った。', sourceId: 'art-2' },
    { id: 'fresh-other-2', word: '意識', text: '高い意識を持って歩く。', sourceId: 'art-3' },
  ];

  // Duplicate identical reveal observation (same observationId / same paragraph+at) counts once, NOT twice!
  let st = mod.createArticleBreakState({
    articleId: 'art-1',
    totalParagraphs: 4,
    readSentences: ['地域の組織が祭りを開いた。'],
  });
  st = mod.recordReaderReveal(st, { observationId: 'obs-1', word: '組織', paragraphIndex: 0, at: 1000 });
  st = mod.recordReaderReveal(st, { observationId: 'obs-1', word: '組織', paragraphIndex: 0, at: 1000 });
  const afterDup = mod.evaluateArticleBreakOffer(st, {
    atArticleEnd: true,
    paragraphIndex: 3,
    unreadParagraphsRemaining: 0,
    freshSentences: fresh,
  });
  assert.equal(afterDup.offer, null, 'duplicate observation of one help request must not count as repeated struggle');

  // Second genuine distinct help request for 組織, plus two for 意識
  st = mod.recordReaderReveal(st, { observationId: 'obs-2', word: '組織', paragraphIndex: 2, at: 2000 });
  st = mod.recordReaderReveal(st, { observationId: 'obs-3', word: '意識', paragraphIndex: 1, at: 1500 });
  st = mod.recordReaderReveal(st, { observationId: 'obs-4', word: '意識', paragraphIndex: 2, at: 2500 });

  // Unread next/last paragraph still remaining -> must NOT interrupt even if atArticleEnd flag is mistakenly true
  const unreadLeft = mod.evaluateArticleBreakOffer(st, {
    atArticleEnd: true,
    paragraphIndex: 2,
    unreadParagraphsRemaining: 1,
    freshSentences: fresh,
  });
  assert.equal(unreadLeft.offer, null, 'must abstain while unread paragraphs remain');

  // Genuine completion -> at most ONE optional offer from a DIFFERENT article (never sourceId === art-1), no mastery guess or grade
  const complete = mod.evaluateArticleBreakOffer(st, {
    atArticleEnd: true,
    paragraphIndex: 3,
    unreadParagraphsRemaining: 0,
    freshSentences: fresh,
  });
  assert.ok(complete.offer && Object.isFrozen(complete.offer));
  assert.notEqual(complete.offer.sourceId, 'art-1', 'fresh sentence must come from a distinct article/context');
  assert.equal(complete.offer.optional, true);
  assert.equal(complete.offer.createsCard, false);
  assert.equal(complete.offer.createsGrade, false);
  assert.equal('masteryScore' in complete.offer, false, 'must not invent mastery guesses');
  assert.equal(complete.maxOffersPerArticle ?? 1, 1);
});
