/** Browser evidence for the same-installation restore in verify-journey-record P2.
 * The caller compares the raw import with the backup before navigating. Later,
 * independently reconstruct the one new journey and verify both durable writes. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const canonical = value => Array.isArray(value) ? value.map(canonical) : value !== null && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const digest = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const commands = snapshot => snapshot.documents.filter(row => row.collection === 'kairo:record-host-commands')
  .map(row => row.value).sort((a, b) => a.committedRevision - b.committedRevision);
const migration = snapshot => snapshot.documents.find(row => row.collection === 'kairo:migration' && row.id === 'manifest')?.value;

export function assertRestoredJourney({ restored, after, expectedRecord, manifest, restoreType = 'host.restore/2' }) {
  const imported = restored.record.m4Journey;
  assert.ok(imported, 'This flow restores a journey');
  assert.deepEqual(expectedRecord.m4Journey, imported, 'The expectation still carries the exact imported journey');
  assert.deepEqual(after.installation, restored.installation);
  assert.deepEqual(after.archive, restored.archive);
  for (const kind of ['operation', 'actor', 'outbox'])
    assert.deepEqual(after.rows.filter(row => row.kind === kind), restored.rows.filter(row => row.kind === kind), kind);
  const { accountId, learnerId } = restored.installation.binding;
  const scope = { accountId, learnerId };
  const owner = migration(restored);
  assert.equal(owner?.phase, 'active');
  assert.deepEqual(migration(after), owner);

  const before = commands(restored), restore = before.at(-1);
  assert.equal(restore.type, restoreType);
  assert.deepEqual(restore.scope, scope);
  assert.equal(restore.beforeRevision, restored.revision - 1);
  assert.equal(restore.committedRevision, restored.revision);
  assert.equal(restore.recordSha256, digest(restored.record), 'The restore receipt covers the unmodified import');
  assert.equal(restore.archiveSha256, digest(restored.archive));
  const history = commands(after);
  assert.deepEqual(history.slice(0, before.length), before, 'All commands through restore survive intact');
  const later = history.slice(before.length);
  assert.equal(later.filter(row => row.type === 'journey.lifecycle/1').length, 1, 'Exactly one journey write after restore');
  assert.ok(later.every(row => !row.type.startsWith('host.restore/')), 'No second restore');
  const retirement = later[0];
  assert.equal(retirement.type, 'journey.lifecycle/1', 'Retire the imported journey before any later edits');
  assert.deepEqual(retirement.scope, scope);
  assert.equal(retirement.beforeRevision, restored.revision);
  assert.equal(retirement.committedRevision, restored.revision + 1);
  assert.equal(history.at(-1).committedRevision, after.revision);

  // The only generated value is the next UUID. Its independent witness is the
  // lifecycle command. Everything else follows from the restore and build.
  const generation = digest([owner.migrationId, scope, restore.changeId]);
  const id = retirement.journey.journeyId;
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  assert.notEqual(id, imported.id);
  assert.notEqual(generation, imported.generation);
  const dayEnd = new Date(retirement.occurredAt).setHours(23, 59, 59, 999);
  const root = {
    version: 1, protocol: 'journey-r2', lastWriterBuild: `${manifest.gitSha}/${manifest.artifactSha256}`, id, generation,
    revision: 1, dayEpoch: 1, dayEnd, location: 'reading', focus: null, goals: [], projects: [], nextGoal: 0, nextProject: 0,
    daily: { events: [], attempts: [], visits: 0 }, guard: { reason: 'cold-activation', until: dayEnd },
    progress: { participated: 0, retiredGoals: 0, retiredProjects: 0 }, lastRetired: null,
    retired: { id: imported.id, generation: imported.generation, hash: digest(imported), restore: restore.changeId },
  };
  const journey = { action: 'retire-generation', journeyId: id };
  assert.deepEqual(retirement.journey, { ...journey, generation, rootSha256: digest(root) });
  const input = { expected: { rootSha256: root.retired.hash, generation }, root, journey };
  assert.equal(retirement.commandSha256, digest({ scope, type: retirement.type, occurredAt: retirement.occurredAt, input }));
  assert.equal(retirement.recordSha256, digest({ ...restored.record, m4Journey: root }), 'Retirement changes only the journey');
  assert.equal(retirement.archiveSha256, restore.archiveSha256);
  const expected = { ...expectedRecord, m4Journey: root };
  assert.deepEqual(after.record, expected, 'Every expected learner root and the complete new journey survive');
  assert.equal(history.at(-1).recordSha256, digest(expected));
  return expected;
}
