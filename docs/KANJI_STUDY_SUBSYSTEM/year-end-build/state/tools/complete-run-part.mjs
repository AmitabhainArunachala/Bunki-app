/** Runs named programs of the complete run on a checkout and its own build, one after the other, judged by the
 * repository's own runner. The required check does not start these programs; a change that touches the screens they open
 * has to try them here before it goes up (log, 30 December, 23:55).
 *
 *   node complete-run-part.mjs <checkout> <build> <folder for the results> --list
 *   node complete-run-part.mjs <checkout> <build> <folder for the results> <name> [<name> …]
 *
 * The checkout has to be clean, and the build has to come from its commit
 * (`node scripts/build-corridor-site.mjs --out <folder>`). Where a program asks for every browser it gets Chromium. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, site, out, ...names] = process.argv
  .slice(2)
  .map((one, i) => (i < 3 ? resolve(one) : one));
process.chdir(root);
const from = (path) => import(pathToFileURL(join(root, path)).href);
const { batteryGates, runGates, verifyArtifact } = await from('scripts/verify-release-gates.mjs');
const { supplementalGates } = await from('scripts/ci/supplemental.mjs');

const { artifactSha256 } = verifyArtifact(site);
const env = {
  KAIRO_SITE_DIR: site,
  KAIRO_VERIFIED_ARTIFACT_SHA256: artifactSha256,
  KAIRO_ARTIFACT_SHA256: artifactSha256,
};
const all = [...batteryGates(out, { ...process.env, ...env }), ...supplementalGates(out)];
if (names[0] === '--list') {
  for (const { name, args = [] } of all) console.log(name.padEnd(36), args.join(' '));
  process.exit(0);
}
const gates = names.map((name) => {
  const gate = all.find((one) => one.name === name);
  if (!gate) throw new Error(`no program is called ${name}`);
  const own = { ...gate.env, ...env };
  if (own.KAIRO_BROWSER === 'all') own.KAIRO_BROWSER = 'chromium';
  return { ...gate, env: own };
});
if (existsSync(out)) rmSync(out, { recursive: true }); // several programs want an empty folder of their own
const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
let result;
try {
  result = await runGates({
    gates,
    root,
    out,
    source: { sha, dirty: false, site, artifactSha256 },
  });
} catch (error) {
  console.log(`the runner stopped: ${error.message}`);
  result = JSON.parse(readFileSync(join(out, 'battery.json'), 'utf8'));
}
console.log(`== ${result.status}`);
for (const gate of result.gates)
  console.log(gate.status.padEnd(10), gate.name, gate.status === 'passed' ? '' : (gate.log ?? ''));
process.exit(result.status === 'passed' ? 0 : 1);
