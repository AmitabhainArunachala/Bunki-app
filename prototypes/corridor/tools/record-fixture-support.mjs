/** Setup and probes for isolated rendered-app fixtures. Changing a fixture
 * after boot uses the actual import UI; it never rewrites a migration fence or
 * patches application storage APIs. Only verifier-created loopback origins are
 * supported. These helpers must never receive an operator browser profile.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readAppRecord, readAppRecordSnapshot, waitForJourneyStart } from './record-test-support.mjs';
import { assertJourneyStart, studyDayEnd } from './restore-journey-support.mjs';

function fixtureOrigin(page) {
  const url = new URL(page.url());
  assert(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && url.port,
    'Record fixture setup requires an isolated loopback origin');
  return url.origin;
}
const normalized = (value) => Array.isArray(value) ? value.map(normalized)
  : value !== null && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, normalized(value[key])])) : value;
const digest = (value) => createHash('sha256').update(JSON.stringify(normalized(value))).digest('hex');

/** Accept only the actual backup confirmation, for this one file selection.
 * Rejected files need no dialog; dismissal and cancellation have separate rows. */
export async function selectBackupFile(page, file, { requireConfirmation = false } = {}) {
  let problem;
  let confirmed = false;
  const confirm = async (dialog) => {
    try {
      assert.equal(confirmed, false, 'Unexpected second restore prompt');
      assert.equal(dialog.type(), 'confirm');
      assert.match(dialog.message(), /^Restore saved words, lists, notes, learning records and \d+ conversation turns/u);
      assert.match(dialog.message(), /Separate deck progress is not included\./u);
      confirmed = true;
      await dialog.accept();
    } catch (error) { problem = error; await dialog.dismiss().catch(() => {}); }
  };
  page.on('dialog', confirm);
  try {
    await page.locator('#import-file').setInputFiles(file);
    await page.waitForFunction(() => !document.querySelector('#import-file')?.value, null, { timeout: 20000 });
    if (problem) throw problem;
    if (requireConfirmation) assert(confirmed, 'Backup restore must ask for confirmation');
  } finally { page.off('dialog', confirm); }
}

/** A download can finish before the export timestamp commits. During that
 * write the app disables Import and ignores file changes. */
export async function restoreExportedBackup(page, file) {
  await page.locator('#import-store:enabled').waitFor({ state: 'visible' });
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  await selectBackupFile(page, file, { requireConfirmation: true });
  await page.waitForFunction(
    (old) => performance.timeOrigin !== old && document.body?.dataset.ready === '1',
    timeOrigin,
    { timeout: 30000 },
  );
}

/** Synthetic portable file bytes; production code is not used to calculate
 * the fixture's expected digests or counts. */
export function createAppBackupFixture(record, turns, journal) {
  const archive = { version: 1, turns };
  return { format: 'kairo-backup', version: journal ? 2 : 1,
    completeness: record.aiEvidenceIncomplete ? 'incomplete' : 'complete', record, archive,
    ...(journal ? { journal } : {}),
    counts: { archiveTurns: turns.length, chatTurns: record.aiChat?.length || 0,
      readingVersions: (record.aiReadings?.length || 0) + (record.aiReading ? 1 : 0),
      ...(journal ? { syncOperations: journal.operations.length } : {}) },
    sha256: { record: digest(record), archive: digest(archive), ...(journal ? { journal: digest(journal) } : {}) } };
}

/** An expression may combine DOM measurements with `record`, which is a real
 * native snapshot obtained before evaluation. Test source supplies the code;
 * learner content is passed as data, never interpolated into executable text.
 */
export async function evaluateAppRecord(page, expression) {
  assert.equal(typeof expression, 'string');
  const recordText = JSON.stringify(await readAppRecord(page));
  return page.evaluate(({ expression, recordText }) => {
    const evaluate = new Function('record', `"use strict"; return (${expression});`);
    return evaluate(JSON.parse(recordText));
  }, { expression, recordText });
}

/** A sitting left open comes back when the app opens, and has no bar: it is left by its own ×, as a learner leaves it.
 * Where no sitting stands, this only waits for the way to Today. */
export async function leaveOpenSitting(page) {
  await page.locator('#tray:visible, #tab-today:visible, #zen-exit:visible').first().waitFor();
  if (!await page.locator('#zen-exit:visible').count()) return;
  await page.locator('#zen-exit').click();
  await page.locator('#tray:visible, #tab-today:visible').first().waitFor();
}

/** Deliberately replace synthetic learner roots through the actual file import.
 * Preserve the current archive and Drift unless the fixture explicitly supplies
 * them. Local installation identity and source custody must survive the import.
 */
export async function restoreAppFixture(page, value, { archive, journal } = {}) {
  const origin = fixtureOrigin(page);
  const before = await readAppRecordSnapshot(page);
  const record = JSON.parse(JSON.stringify(value ?? { v: 1, taken: [] }));
  if (!Object.hasOwn(record, 'taken')) record.taken = [];
  if (!Object.hasOwn(record, 'driftState')) record.driftState = before.record.driftState;
  const turns = archive ?? before.archive.turns;
  const portableArchive = { version: 1, turns };
  const backup = createAppBackupFixture(record, turns, journal);
  await page.goto(`${origin}/index.html?entry=shelf&ui=bi`);
  await page.waitForFunction(() => document.body?.dataset.ready === '1');
  await leaveOpenSitting(page);
  // Today: the bar's bookmark, or the Today tab where the tabs stand (the gate frame, 2026-11-10)
  await page.locator('#tray, #tab-today').click();
  const { lastWriterBuild } = (await waitForJourneyStart(page)).record.m4Journey; // this build, as the journey before the restore names it
  const marker = randomUUID();
  await page.evaluate((marker) => { window.__fixtureImportDocument = marker; }, marker);
  await selectBackupFile(page, { name: 'synthetic-fixture-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await page.waitForFunction((marker) => window.__fixtureImportDocument !== marker && document.body?.dataset.ready === '1', marker, { timeout: 20000 });
  // The restored generation starts its own journey right after ready, and that is the only thing that may happen to it: the
  // importer's own bytes are proved by its receipt, the journey is rebuilt from the file, the restore and the study day.
  const after = await waitForJourneyStart(page);
  const { restore, starts, later } = after.generation;
  assert.equal(restore?.recordSha256, digest(record), 'The actual importer must commit the supplied synthetic record');
  assert.equal(starts.length, 1, 'Exactly one journey write after the import');
  assert.equal(later.length, 1, 'Nothing else is written before the fixture is handed over');
  assert.equal(after.revision, starts[0].committedRevision);
  const { accountId, learnerId } = after.installation.binding;
  const { migrationId } = after.documents.find((row) => row.collection === 'kairo:migration' && row.id === 'manifest').value;
  const dayEnd = await page.evaluate(studyDayEnd, starts[0].occurredAt); // in the page's own time zone
  const expected = assertJourneyStart({ start: starts[0], restore, migrationId, scope: { accountId, learnerId }, record, build: lastWriterBuild, dayEnd });
  assert.deepEqual(after.record, expected, 'The record comes back whole, with its one new journey');
  assert.deepEqual(after.archive, portableArchive);
  assert.deepEqual(after.installation, before.installation, 'Fixture restore cannot change installation authority');
  return after;
}
