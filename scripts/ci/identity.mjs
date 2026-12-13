/** Shared with preflight, before the runner installs any packages. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const digest = (value) =>
  createHash('sha256')
    .update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value))
    .digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
export function policyDigest() {
  const files = git(
    'ls-files',
    '--',
    '.github/workflows',
    'scripts/ci',
    'scripts/release',
    'scripts/verify-release-gates.mjs',
    'docs/ci/gate-timings.json',
    '.github/actions',
  )
    .split('\n')
    .filter(Boolean);
  // Include new implementation files before their first commit as well.
  const walk = (dir) => {
    if (!existsSync(join(ROOT, dir))) return;
    for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(file);
      else if (/\.(mjs|json|ya?ml|sh|py|txt)$/.test(file)) files.push(file);
    }
  };
  for (const dir of ['scripts/ci', 'scripts/release', '.github/workflows', '.github/actions'])
    walk(dir);
  return digest(
    [...new Set(files)]
      .sort()
      .filter((file) => existsSync(join(ROOT, file)))
      .map((file) => [file, digest(readFileSync(join(ROOT, file)))]),
  );
}
export function candidateIdentity(env = process.env) {
  return {
    repository: env.GITHUB_REPOSITORY || 'AmitabhainArunachala/Bunki-app',
    sha: git('rev-parse', 'HEAD'),
    tree: git('rev-parse', 'HEAD^{tree}'),
    runId: String(env.GITHUB_RUN_ID || 'local'),
    runAttempt: Number(env.GITHUB_RUN_ATTEMPT || 1),
    policyDigest: policyDigest(),
  };
}
