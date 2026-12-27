/** Browser evidence for the same-installation restore in verify-journey-record P2.
 * Verify the raw import from its durable receipt even if the first boot has
 * already retired the imported journey. Independently reconstruct that write.
 * A backup without a journey (1.2.3, or a synthetic record) gets its first one
 * instead: the same write, with nothing retired. `restoreType` and
 * `expectedArchive` name what the file itself carries. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const canonical = value => Array.isArray(value) ? value.map(canonical) : value !== null && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const digest = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const commands = snapshot => snapshot.documents.filter(row => row.collection === 'kairo:record-host-commands')
  .map(row => row.value).sort((a, b) => a.committedRevision - b.committedRevision);
const migration = snapshot => snapshot.documents.find(row => row.collection === 'kairo:migration' && row.id === 'manifest')?.value;

/** The learner's study day rolls over at 04:00 local time, including across DST. A page in another time zone passes its own. */
export function studyDayEnd(at) {
  const next = new Date(at);
  if (next.getHours() >= 4) next.setDate(next.getDate() + 1);
  return next.setHours(4, 0, 0, 0) - 1;
}

/** The one journey write after a restore, rebuilt from the restore, the build and the file. The only generated value is the
 * next UUID; its independent witness is the lifecycle command. `record` is what the file brought, `imported` its journey or
 * null. Returns the whole record that must stand afterwards. */
export function assertJourneyStart({ start, restore, migrationId, scope, record, build, dayEnd = studyDayEnd(start.occurredAt) }) {
  const imported = record.m4Journey ?? null;
  assert.equal(start.type, 'journey.lifecycle/1', 'The journey starts before any later edits');
  assert.deepEqual(start.scope, scope);
  assert.equal(start.beforeRevision, restore.committedRevision);
  assert.equal(start.committedRevision, restore.committedRevision + 1);
  const generation = digest([migrationId, scope, restore.changeId]);
  const id = start.journey.journeyId;
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  if (imported) {
    assert.notEqual(id, imported.id);
    assert.notEqual(generation, imported.generation);
  }
  const root = {
    version: 1, protocol: 'journey-r2', lastWriterBuild: build, id, generation,
    revision: 1, dayEpoch: 1, dayEnd, location: 'reading', focus: null, goals: [], projects: [], nextGoal: 0, nextProject: 0,
    daily: { events: [], attempts: [], visits: 0 }, guard: { reason: 'cold-activation', until: dayEnd },
    progress: { participated: 0, retiredGoals: 0, retiredProjects: 0 }, lastRetired: null,
    retired: imported && { id: imported.id, generation: imported.generation, hash: digest(imported), restore: restore.changeId },
  };
  const journey = { action: imported ? 'retire-generation' : 'bootstrap', journeyId: id };
  assert.equal(start.journey.action, journey.action, imported ? 'The journey the file brought is retired, not lost' : 'A file without a journey gets its first one');
  assert.deepEqual(start.journey, { ...journey, generation, rootSha256: digest(root) }, 'The journey is the one this restore, day and build call for');
  const input = { expected: { rootSha256: digest(imported), generation }, root, journey };
  assert.equal(start.commandSha256, digest({ scope, type: start.type, occurredAt: start.occurredAt, input }));
  const expected = { ...record, m4Journey: root };
  assert.equal(start.recordSha256, digest(expected), 'The start changes only the journey');
  assert.equal(start.archiveSha256, restore.archiveSha256);
  return expected;
}

export function assertRestoredJourney({ checkpoint, after, expectedRecord, manifest,
  expectedArchive = checkpoint.archive, restoreType = 'host.restore/2', withoutJourney = false }) {
  const imported = expectedRecord.m4Journey ?? null;
  assert.equal(imported === null, withoutJourney, withoutJourney ? 'This flow restores a record without a journey' : 'This flow restores a journey');
  assert.deepEqual(after.installation, checkpoint.installation);
  assert.deepEqual(after.archive, expectedArchive);
  for (const kind of ['operation', 'actor', 'outbox'])
    assert.deepEqual(after.rows.filter(row => row.kind === kind), checkpoint.rows.filter(row => row.kind === kind), kind);
  const { accountId, learnerId } = checkpoint.installation.binding;
  const scope = { accountId, learnerId };
  const owner = migration(checkpoint);
  assert.equal(owner?.phase, 'active');
  assert.deepEqual(migration(after), owner);

  const before = commands(checkpoint);
  const history = commands(after);
  assert.deepEqual(history.slice(0, before.length), before, 'All checkpoint commands survive intact');
  const [restore, ...later] = history.slice(before.length);
  assert.equal(restore.type, restoreType);
  assert.deepEqual(restore.scope, scope);
  assert.equal(restore.beforeRevision, checkpoint.revision);
  assert.equal(restore.committedRevision, checkpoint.revision + 1);
  assert.equal(restore.recordSha256, digest(expectedRecord), 'The restore receipt covers the unmodified import');
  assert.equal(restore.archiveSha256, digest(after.archive));
  assert.equal(later.filter(row => row.type === 'journey.lifecycle/1').length, 1, 'Exactly one journey write after restore');
  assert.ok(later.every(row => !row.type.startsWith('host.restore/')), 'No second restore');
  assert.equal(history.at(-1).committedRevision, after.revision);
  const expected = assertJourneyStart({ start: later[0], restore, migrationId: owner.migrationId, scope, record: expectedRecord,
    build: `${manifest.gitSha}/${manifest.artifactSha256}` });
  assert.deepEqual(after.record, expected, 'Every expected learner root and the complete new journey survive');
  assert.equal(history.at(-1).recordSha256, digest(expected));
  return expected;
}
