/** Run either diagnostic against the same evidence contract as the release gate. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  BATCH3,
  batch3Digest,
  batch3RowNames,
  validateBatch3Sweep,
} from '../../../scripts/ci/vh-batch3-report-contracts.mjs';

export function runHfix2eSweep({ suite, runner, original, identity, env = process.env }) {
  const out = dirname(runner);
  const engine = env.KAIRO_BROWSER;
  const runId = env.KAIRO_GATE_RUN_ID || randomUUID();
  const file = join(out, `sweep-${engine}.json`);
  const copy = join(out, 'contrast-sweep.json');
  assert(!existsSync(file) && !existsSync(copy), 'Use fresh contrast evidence');
  assert.equal(identity.artifactSha256, env.KAIRO_ARTIFACT_SHA256, 'Wrong pinned contrast build');
  const sources = {
    'prototypes/corridor/tools/verify-contrast-sweep.mjs': batch3Digest(original),
    'prototypes/corridor/tools/vh-contrast-arrival.mjs': batch3Digest(
      readFileSync(new URL('./vh-contrast-arrival.mjs', import.meta.url)),
    ),
  };
  const selectors = suite === 'hfix2e2'
    ? { SWEEP_WORLDS: 'nami', SWEEP_STATES: 'learn,words,speak,speak-key' }
    : { SWEEP_STATES: 'learn,words' };
  const child = spawnSync(process.execPath, [runner], {
    stdio: 'inherit',
    env: { ...env, ...selectors, KAIRO_GATE_RUN_ID: runId, KAIRO_EVIDENCE_DIR: out },
  });
  if (child.error) throw child.error;
  assert.equal(child.signal, null, 'Contrast sweep interrupted');
  assert(existsSync(file) && existsSync(copy), `Missing contrast evidence (exit ${child.status})`);
  const bytes = readFileSync(file);
  assert(bytes.equals(readFileSync(copy)), 'Contrast sweep copies disagree');
  const report = JSON.parse(bytes);
  // Keep measured labels and mutation witnesses in a failed control's summary.
  let problem = null;
  try {
    validateBatch3Sweep(report, { suite, engine, runId, identity, sources }, child.status);
  } catch (error) {
    problem = `Contrast sweep failed: ${error.message}`;
  }
  return { report, status: child.status, problem };
}

/** Keep the published measurement count, but require the trace and sweep to pass as well. */
export function hfix2e2Tally(rows, engine, only = [], viewport = 'phone') {
  const names = batch3RowNames({ rows }, 'hfix2e2', engine);
  const expected = BATCH3.rows.hfix2e2[engine]
    .filter((name) => !only.length || only.includes(name.split(/[. ]/u)[0]))
    .map((name) => viewport === 'desktop' && name.startsWith('NAMI.')
      ? name.replace('390×844', '1440×900') : name);
  const counted = rows.filter((row) => !/^(G61\.trace|NAMI\.sweep) /u.test(row.name));
  const green = counted.filter((row) => row.pass === true).length;
  const pass = counted.length > 0 && rows.length === expected.length &&
    rows.every((row, i) => names[i] === expected[i] && row.pass === true && row.error === null && row.detail != null);
  return { pass, green, total: counted.length };
}
