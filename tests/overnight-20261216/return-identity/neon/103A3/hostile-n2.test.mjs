import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const mod = await import(pathToFileURL(resolve(process.cwd(), 'prototypes/corridor/contracts/return/return.mjs')).href);
const { classifyAttemptResponse } = mod;

test('NIGHT-103A3 hostile: absent target NEVER measures across positive, negative, absent, undefined, and malformed targetUsed', () => {
  const base = {
    targetWord: '組織',
    promptText: '会社について話してください。',
    replyText: 'そしきは大切だと思います。', // hiragana only; literal 組織 is absent
    conversationalSuccess: true,
    tutorSuppliedTarget: false,
  };
  for (const extra of [
    {},
    { targetUsed: true },
    { targetUsed: false },
    { targetUsed: undefined },
    { targetUsed: 1 },
    { targetUsed: 'true' },
    { targetUsed: null },
    { targetUsed: {} },
    { targetUsed: [] },
    { targetUsed: Number.NaN },
  ]) {
    const input = Object.freeze({ ...base, ...extra });
    const res = classifyAttemptResponse(input);
    assert.equal(Object.isFrozen(res), true);
    assert.equal(res.targetInReply, false, `variant ${JSON.stringify(extra)}`);
    assert.equal(res.targetMeasured, false, `variant ${JSON.stringify(extra)}`);
    assert.equal(res.independentEvidence, false, `variant ${JSON.stringify(extra)}`);
    assert.equal(res.evidenceKind, 'unmeasured', `variant ${JSON.stringify(extra)}`);
    assert.equal(res.conversationalSuccess, true);
    assert.equal(res.prompted, false);
    assert.equal(res.countsAsFailure, false);
    assert.equal(res.createsGrade, false);
  }
});

test('NIGHT-103A3 hostile: absent target with prompted tutor still preserves prompted=true and conversationalSuccess=true while unmeasured', () => {
  const res = classifyAttemptResponse({
    targetWord: '組織',
    promptText: '「組織」を使って答えてください。',
    replyText: 'チームで協力します。',
    conversationalSuccess: true,
    tutorSuppliedTarget: true,
    targetUsed: true,
  });
  assert.equal(res.targetInPrompt, true);
  assert.equal(res.prompted, true);
  assert.equal(res.targetInReply, false);
  assert.equal(res.targetMeasured, false);
  assert.equal(res.independentEvidence, false);
  assert.equal(res.evidenceKind, 'unmeasured');
  assert.equal(res.conversationalSuccess, true);
  assert.equal(res.createsGrade, false);
});

test('NIGHT-103A3 hostile: observed literal target respects explicit true/false/omitted/malformed targetUsed', () => {
  const base = {
    targetWord: '組織',
    promptText: 'どんな仕事ですか。',
    replyText: '大きな組織で働いています。',
    conversationalSuccess: true,
    tutorSuppliedTarget: false,
  };
  const omitted = classifyAttemptResponse(base);
  assert.equal(omitted.evidenceKind, 'independent');
  assert.equal(omitted.targetMeasured, true);
  assert.equal(omitted.independentEvidence, true);

  const explicitTrue = classifyAttemptResponse({ ...base, targetUsed: true });
  assert.equal(explicitTrue.evidenceKind, 'independent');
  assert.equal(explicitTrue.targetMeasured, true);

  const explicitFalse = classifyAttemptResponse({ ...base, targetUsed: false });
  assert.equal(explicitFalse.evidenceKind, 'unmeasured');
  assert.equal(explicitFalse.targetMeasured, false);
  assert.equal(explicitFalse.independentEvidence, false);
  assert.equal(explicitFalse.targetInReply, true);
  assert.equal(explicitFalse.conversationalSuccess, true);

  for (const bad of [1, 'true', null, {}, []]) {
    const r = classifyAttemptResponse({ ...base, targetUsed: bad });
    assert.equal(r.evidenceKind, 'unmeasured', `malformed ${JSON.stringify(bad)}`);
    assert.equal(r.targetMeasured, false);
    assert.equal(r.independentEvidence, false);
    assert.equal(r.targetInReply, true);
  }
});

test('NIGHT-103A3 hostile: observed target with tutorSuppliedTarget=true yields prompted (never independent) when targetUsed=true', () => {
  const res = classifyAttemptResponse({
    targetWord: '組織',
    promptText: '「組織」はどうですか。',
    replyText: '組織は大きいです。',
    conversationalSuccess: true,
    tutorSuppliedTarget: true,
    targetUsed: true,
  });
  assert.equal(res.evidenceKind, 'prompted');
  assert.equal(res.targetMeasured, true);
  assert.equal(res.independentEvidence, false);
  assert.equal(res.prompted, true);
  assert.equal(res.createsGrade, false);
});
