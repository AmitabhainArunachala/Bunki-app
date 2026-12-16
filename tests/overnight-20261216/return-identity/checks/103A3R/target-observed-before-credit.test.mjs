/**
 * NIGHT-103A3R Independent Red-First Control (Node 22, return.mjs only, resolves from process.cwd()).
 *
 * Preserves all 33 locked controls (`2a3d4c8f...`) and Astra `extra-n2.mjs` (`a9e208df...`) untouched.
 * Proves on quarantined `e3551323` (`3c3f4869...`) that `classifyAttemptResponse` MUST require an
 * observed literal target in the reply (`targetInReply === true`) before crediting `targetMeasured`,
 * `independent`, or `prompted` — `targetUsed` may veto/narrow a literal mention, NEVER fabricate
 * measurement on a no-target reply.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const RETURN_PATH = resolve(process.cwd(), 'prototypes/corridor/contracts/return/return.mjs');
const r = await import(pathToFileURL(RETURN_PATH).href);

const SPONTANEOUS = {
  targetWord: '組織',
  promptText: 'ボランティア活動は、誰がまとめているんですか。',
  replyText: 'この地域の組織です。',
  tutorSuppliedTarget: false,
  conversationalSuccess: true,
};

test('GREEN CONTROL: spontaneous literal match, prompted literal match, natural no-target, and explicit targetUsed veto', () => {
  const indep = r.classifyAttemptResponse(SPONTANEOUS);
  assert.equal(indep.targetInReply, true);
  assert.equal(indep.targetMeasured, true);
  assert.equal(indep.independentEvidence, true);
  assert.equal(indep.evidenceKind, 'independent');
  assert.equal(indep.createsGrade, false);
  assert.equal(indep.countsAsFailure, false);

  const prompted = r.classifyAttemptResponse({ ...SPONTANEOUS, tutorSuppliedTarget: true });
  assert.equal(prompted.targetInReply, true);
  assert.equal(prompted.targetMeasured, true);
  assert.equal(prompted.independentEvidence, false);
  assert.equal(prompted.evidenceKind, 'prompted');

  const noTarget = r.classifyAttemptResponse({ ...SPONTANEOUS, replyText: '近所の人たちです。' });
  assert.equal(noTarget.targetInReply, false);
  assert.equal(noTarget.targetMeasured, false);
  assert.equal(noTarget.independentEvidence, false);
  assert.equal(noTarget.evidenceKind, 'unmeasured');
  assert.equal(noTarget.createsGrade, false);
  assert.equal(noTarget.countsAsFailure, false);

  for (const veto of [false, undefined, null, 'true', 1]) {
    const denied = r.classifyAttemptResponse({ ...SPONTANEOUS, targetUsed: veto });
    assert.equal(denied.targetInReply, true);
    assert.equal(denied.targetMeasured, false, `veto=${String(veto)} must prevent measurement`);
    assert.equal(denied.independentEvidence, false);
    assert.equal(denied.evidenceKind, 'unmeasured');
    assert.equal(denied.createsGrade, false);
    assert.equal(denied.countsAsFailure, false);
  }
});

test('NIGHT-103A3R RED ON e3551323: targetUsed true cannot fabricate independent credit on a no-target reply', () => {
  const out = r.classifyAttemptResponse({
    targetWord: '組織',
    promptText: 'ボランティア活動は、誰がまとめているんですか。',
    replyText: '近所の人たちです。',
    tutorSuppliedTarget: false,
    conversationalSuccess: true,
    targetUsed: true,
  });
  assert.equal(out.targetInReply, false);
  assert.equal(out.targetMeasured, false, 'targetUsed: true must NEVER fabricate targetMeasured when targetInReply is false');
  assert.equal(out.independentEvidence, false, 'targetUsed: true must NEVER fabricate independentEvidence when targetInReply is false');
  assert.equal(out.evidenceKind, 'unmeasured');
  assert.equal(out.createsGrade, false);
  assert.equal(out.countsAsFailure, false);
});

test('NIGHT-103A3R RED ON e3551323: targetUsed true cannot fabricate prompted or measured credit on a no-target reply even when tutor supplied or prompt contains target', () => {
  const withTutor = r.classifyAttemptResponse({
    targetWord: '組織',
    promptText: 'ボランティア活動は、誰がまとめているんですか。',
    replyText: '近所の人たちです。',
    tutorSuppliedTarget: true,
    conversationalSuccess: true,
    targetUsed: true,
  });
  assert.equal(withTutor.targetInReply, false);
  assert.equal(withTutor.targetMeasured, false, 'no-target reply must stay unmeasured even with tutorSuppliedTarget: true + targetUsed: true');
  assert.equal(withTutor.independentEvidence, false);
  assert.equal(withTutor.evidenceKind, 'unmeasured');
  assert.equal(withTutor.createsGrade, false);
  assert.equal(withTutor.countsAsFailure, false);

  const withPromptTarget = r.classifyAttemptResponse({
    targetWord: '組織',
    promptText: '組織について話してください。',
    replyText: '近所の人たちです。',
    tutorSuppliedTarget: false,
    conversationalSuccess: true,
    targetUsed: true,
  });
  assert.equal(withPromptTarget.targetInReply, false);
  assert.equal(withPromptTarget.targetMeasured, false, 'no-target reply must stay unmeasured even when prompt contains target + targetUsed: true');
  assert.equal(withPromptTarget.independentEvidence, false);
  assert.equal(withPromptTarget.evidenceKind, 'unmeasured');
  assert.equal(withPromptTarget.createsGrade, false);
  assert.equal(withPromptTarget.countsAsFailure, false);
});

test('NIGHT-103A3R RED ON e3551323: unsupported alternative/kana form absent from literal text remains unmeasured even with targetUsed true', () => {
  const kanaReply = r.classifyAttemptResponse({
    targetWord: '組織',
    promptText: 'ボランティア活動は、誰がまとめているんですか。',
    replyText: 'このちいきのそしきです。',
    tutorSuppliedTarget: false,
    conversationalSuccess: true,
    targetUsed: true,
  });
  assert.equal(kanaReply.targetInReply, false);
  assert.equal(kanaReply.targetMeasured, false, 'unsupported alternative forms remain unmeasured pending a form-attested contract');
  assert.equal(kanaReply.independentEvidence, false);
  assert.equal(kanaReply.evidenceKind, 'unmeasured');
  assert.equal(kanaReply.createsGrade, false);
  assert.equal(kanaReply.countsAsFailure, false);
});
