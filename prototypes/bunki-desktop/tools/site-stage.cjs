'use strict';

// Build-time only. Production packaging (tools/build.cjs) and verification tests
// execute the exact same closed corridor-site staging and digest verification path.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { verifyBundledArtifact } = require('../lib/artifact.cjs');

const BUNDLED_SITE_RELATIVE_PATH = 'Contents/Resources/site/corridor';

function siteExtraResource(stagedSiteDir) {
  return {
    from: stagedSiteDir,
    to: 'site/corridor',
    filter: ['**/*'],
  };
}

function verifyStagedDesktopSite({ site, bundled, expectedSha256, verifyArtifact }) {
  assert.equal(verifyArtifact(site).artifactSha256, expectedSha256, 'Source site digest changed during staging');
  const after = verifyArtifact(bundled);
  assert.equal(after.artifactSha256, expectedSha256, 'Bundled desktop site digest differs from source site');
  const portable = verifyBundledArtifact(bundled);
  assert.equal(portable.artifactSha256, expectedSha256, 'Portable desktop site digest differs from source site');
  return portable;
}

function stageDesktopSite({ site, destination, verifyArtifact }) {
  assert.equal(typeof verifyArtifact, 'function', 'stageDesktopSite requires verifyArtifact');
  const canonicalSite = fs.realpathSync(site);
  const before = verifyArtifact(canonicalSite);
  const portableBefore = verifyBundledArtifact(canonicalSite);
  assert.equal(
    portableBefore.artifactSha256,
    before.artifactSha256,
    'Canonical site portable digest mismatch before staging',
  );
  assert(!fs.existsSync(destination), 'Desktop site staging destination must be fresh');

  fs.mkdirSync(destination, { recursive: true });
  const stagedDir = fs.realpathSync(destination);
  const filesToCopy = [...portableBefore.files.map((entry) => entry.path), 'build-identity.json'];

  for (const relPath of filesToCopy) {
    const srcPath = path.join(canonicalSite, relPath);
    const stat = fs.lstatSync(srcPath);
    assert(!stat.isSymbolicLink() && stat.isFile(), `Refusing non-regular file in desktop site staging: ${relPath}`);
    const dstPath = path.join(stagedDir, relPath);
    fs.mkdirSync(path.dirname(dstPath), { recursive: true });
    fs.writeFileSync(dstPath, fs.readFileSync(srcPath), { flag: 'wx' });
  }

  const after = verifyStagedDesktopSite({
    site: canonicalSite,
    bundled: stagedDir,
    expectedSha256: before.artifactSha256,
    verifyArtifact,
  });

  return {
    directory: stagedDir,
    before,
    after,
    artifactSha256: before.artifactSha256,
    fileCount: portableBefore.files.length,
    extraResource: siteExtraResource(stagedDir),
  };
}

module.exports = {
  BUNDLED_SITE_RELATIVE_PATH,
  siteExtraResource,
  stageDesktopSite,
  verifyStagedDesktopSite,
};
