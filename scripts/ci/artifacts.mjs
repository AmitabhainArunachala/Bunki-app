/** Common artifact admission for preflight and trusted consumers. No npm setup required. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const REPOSITORY = 'AmitabhainArunachala/Bunki-app';
const hash = (data) => createHash('sha256').update(data).digest('hex');
const endpoint = (suffix) => `repos/${REPOSITORY}/${suffix}`;

export function assertArtifactMetadata(artifact, { runId, id, name, digest } = {}) {
  assert.equal(artifact.expired, false, 'Artifact expired');
  assert.equal(artifact.workflow_run?.id, Number(runId), 'Artifact belongs to another run');
  if (id !== undefined) assert.equal(artifact.id, Number(id), 'Artifact ID differs');
  if (name !== undefined) assert.equal(artifact.name, name, 'Artifact name differs');
  assert.match(artifact.digest || '', /^sha256:[a-f0-9]{64}$/, 'Artifact has no SHA256 digest');
  if (digest !== undefined)
    assert.equal(
      artifact.digest,
      digest.startsWith('sha256:') ? digest : `sha256:${digest}`,
      'Artifact digest differs',
    );
}

export function downloadArchive(artifact, directory, maxBuffer = 1024 * 1024 * 1024) {
  assert(Number.isSafeInteger(artifact.id) && artifact.id > 0, 'Invalid artifact ID');
  mkdirSync(directory, { recursive: true });
  const archive = execFileSync('gh', ['api', endpoint(`actions/artifacts/${artifact.id}/zip`)], {
    maxBuffer,
  });
  assert.equal(`sha256:${hash(archive)}`, artifact.digest, 'Downloaded archive digest mismatch');
  const file = join(directory, `${artifact.id}.zip`);
  writeFileSync(file, archive);
  return file;
}

/** ZIP is digest-checked; only one bounded JSON member is read, never extracted. */
export function readArtifact(artifact, runId, member, temp) {
  assertArtifactMetadata(artifact, { runId });
  assert(Number.isSafeInteger(artifact.id) && artifact.id > 0, 'Invalid artifact ID');
  assert(artifact.size_in_bytes <= 8 * 1024 * 1024, 'Oversized observation artifact');
  const file = downloadArchive(artifact, temp, 8 * 1024 * 1024);
  let json;
  try {
    json = execFileSync(
      'python3',
      [
        '-I',
        '-c',
        'import sys,zipfile\ntry:\n with zipfile.ZipFile(sys.argv[1]) as z:\n  names=z.namelist(); allowed=[sys.argv[2]]+(["parity.json"] if sys.argv[2]=="plan.json" else [])\n  assert len(names)==len(set(names)) and sys.argv[2] in names and all(n in allowed for n in names), "unexpected archive members"\n  i=z.getinfo(sys.argv[2]); assert i.file_size<=4194304, "oversized JSON"\n  data=z.read(i)\nexcept Exception as e:\n sys.stderr.write(str(e)); sys.exit(3)\nsys.stdout.buffer.write(data)',
        file,
        member,
      ],
      { maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' },
    );
  } catch (error) {
    if (error.status === 3) assert.fail(`Malformed observation archive: ${error.stderr}`);
    throw error;
  }
  try {
    return JSON.parse(json);
  } catch {
    assert.fail(`Malformed observation JSON: ${member}`);
  }
}
