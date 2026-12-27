import assert from 'node:assert/strict';

/**
 * Split the mutation walks after the clean reader has run. Each job owns its mutant and
 * the subsequent restore. They share only the browser, static host and clean fixtures.
 * Keep the original serial order if a control requires a prior control as a baseline.
 */
export async function runReaderControls(engine, specs, run) {
  const names = specs.map(spec => spec.name);
  assert.equal(new Set(names).size, names.length, 'Duplicate reader control');
  const width = engine === 'webkit' && !specs.some(spec => spec.baseline) ? 3 : 1;
  const results = new Array(specs.length);
  let next = 0;
  async function worker() {
    while (next < specs.length) {
      const index = next++;
      const spec = specs[index];
      const baseline = spec.baseline && results[names.indexOf(spec.baseline)];
      const control = await run(spec, baseline);
      assert.equal(control?.name, spec.name, `Missing or misplaced reader control ${spec.name}`);
      results[index] = control;
    }
  }
  // Never close another worker's live context or print an early success on a failed job.
  const workers = await Promise.allSettled(Array.from({ length: width }, worker));
  const failed = workers.find(row => row.status === 'rejected');
  if (failed) throw failed.reason;
  return results;
}
