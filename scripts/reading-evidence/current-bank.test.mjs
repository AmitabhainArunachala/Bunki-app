/* global structuredClone */
// Explicit post-integration proof for the current reviewed bank only.
// A changed edition gets its own signed-off expectations, never a relaxed gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from './generate.mjs';
import { project } from './project.mjs';
const {
  LEARN_CANDIDATE_SITE: dir,
  READING_WITNESSES: src,
  READING_EXPECTED_HEAD: head,
} = process.env;
assert(
  dir && src && /^[a-f0-9]{40}$/u.test(head || ''),
  'supply a clean package, exact source HEAD and reviewed witnesses',
);
const site = realpathSync(dir),
  read = (name) => readFileSync(join(site, name), 'utf8');
const identity = JSON.parse(read('build-identity.json'));
assert.equal(identity.gitSha, head);
assert.equal(identity.sourceDirty, false);
const { witnesses } = JSON.parse(readFileSync(src, 'utf8'));
test('whole admitted bank, all written choices, historical examples and no stale projection', async () => {
  const m = await build(site, witnesses),
    c = m.counts;
  assert.deepEqual(
    [c.forms, c.items, c.questions, c.options, c.exactSubjects],
    [27, 869, 87, 261, 86],
  );
  assert.deepEqual(m.skip, {});
  assert.deepEqual(
    [m.dictionary.entries, m.dictionary.senses, m.dictionary.files.length, m.dictionary.bytes],
    [70890, 91024, 17, 33644141],
  );
  assert.deepEqual(
    [m.articles.stats.catalog, m.articles.stats.public, m.articles.stats.originals],
    [156, 156, 78],
  );
  assert.equal(c.choices.shared, 2);
  const siblings = m.facts.flatMap((row) =>
    row.proof.choices.filter((x) => x.state === 'shared').map((x) => [row.term, x.seq, x.id]),
  );
  assert.deepEqual(
    siblings.sort(),
    [
      ['乗客', '1580490', 'choice-1'],
      ['毎朝', '1524700', 'choice-1'],
    ].sort(),
  );
  assert.equal(c.choices['surface-only'], 3);
  const [surface] = m.facts.filter((row) => !row.proof.literal);
  assert.equal(surface.term, '賄って');
  assert.equal(surface.passage, null);
  assert.deepEqual([c.reviewed, c.stale, witnesses.length], [18, 0, 18]);
  for (const w of witnesses) {
    const row = m.facts.find(
      (r) => r.formSHA === w.formSha256 && 'assessment-item:' + r.itemSHA === w.itemRevision,
    );
    const p = row?.passage;
    assert(p?.pinned);
    assert.deepEqual(
      [p.article, p.hash, p.token, p.start, p.end, p.title, p.text],
      [
        w.article,
        w.sourceSha256,
        w.token,
        w.fromToken,
        w.throughExclusive,
        w.sourceTitle,
        w.sentence,
      ],
    );
    const body = JSON.parse(read('data/articles/' + p.article + '.json'));
    assert.equal(body.text.slice(p.from, p.to), p.text);
    assert.equal(body.tokens[p.token].r, w.reading);
  }
  // Preserve the exact baseline gate. If a newly verified automatic invitation
  // appears, independently examine its article, then add affirmative expectations
  // and rebaseline the historical contrast-probe together on that new edition.
  assert.equal(c.auto, 0, 'new exact windows need independent baseline review');
  assert.equal(c.unavailable, 69);
  const files = ['assessment-v2-controller.mjs', 'assessment-view.mjs', 'corridor.js'].map(read);
  assert.equal(project(m, ...files)['reading-facts.patch'], '');
  const controller = await import(pathToFileURL(join(site, 'assessment-v2-controller.mjs')));
  assert.equal(controller.assessmentReadingEdition, m.edition);
  assert(!files[0].includes('const listedReadings ='));
  assert(!/READING_PASSAGES|READING_PRACTICE_FORMS/u.test(files[1]));
  const snapshot = structuredClone(m);
  snapshot.facts[0].term = '別';
  assert.throws(() => project(snapshot, ...files));
  assert.throws(() =>
    project(m, files[0], files[1].replace('if (!trusted()) return false;', ''), files[2]),
  );
});
