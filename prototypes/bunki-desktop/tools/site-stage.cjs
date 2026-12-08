'use strict';

// Build-time only. Production packaging (tools/build.cjs) and verification tests
// execute the exact same closed corridor-site staging and digest verification path.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { verifyBundledArtifact } = require('../lib/artifact.cjs');

const BUNDLED_SITE_RELATIVE_PATH = 'Contents/Resources/site/corridor';
const REQUIRED_POOLS = Object.freeze([
  'proprietary_safe',
  'share_alike',
  'arphic_copyleft',
  'gov_cc_by',
  'original',
]);
const REQUIRED_LICENCE_NOTICES = Object.freeze([
  'data/arphic_copyleft/animcjk/ARPHIC-PUBLIC-LICENSE.txt',
  'data/gov_cc_by/iji-dokun/NOTICE.txt',
]);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function siteExtraResource(stagedSiteDir) {
  return {
    from: stagedSiteDir,
    to: 'site/corridor',
    filter: ['**/*'],
  };
}

/**
 * Enforce the 5-pool licence firewall directly on any bundled desktop site
 * (e.g. Bunki.app/Contents/Resources/site/corridor):
 *   - Every distributed pool file declared in data/manifest.json exists with exact byte length + SHA-256
 *   - data/jmdict-pin.json exists with exact SHA-256 matching manifest.jmdictPin.sha256
 *   - Required legal notices (Arphic Public License + 文化庁 CC BY notice) are present
 *   - Excluded build-only G5 provenance fixtures declared in excludedFromPackagedRuntime are absent.
 */
function verifyPackagedLicencePools(bundledDir) {
  const manifestPath = path.join(bundledDir, 'data/manifest.json');
  assert(fs.existsSync(manifestPath), 'Bundled desktop site is missing data/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const excluded = new Set(Array.isArray(manifest.excludedFromPackagedRuntime) ? manifest.excludedFromPackagedRuntime : []);
  assert(excluded.size > 0, 'data/manifest.json must declare excludedFromPackagedRuntime');
  for (const rel of excluded) {
    assert(
      !fs.existsSync(path.join(bundledDir, rel)),
      `Excluded build-only fixture leaked into bundled desktop site: ${rel}`,
    );
  }

  for (const noticeRel of REQUIRED_LICENCE_NOTICES) {
    assert(
      fs.existsSync(path.join(bundledDir, noticeRel)),
      `Required legal notice missing from bundled desktop site: ${noticeRel}`,
    );
  }

  let verifiedPoolFiles = 0;
  for (const pool of REQUIRED_POOLS) {
    const files = manifest.pools?.[pool];
    const digests = manifest.poolFileDigests?.[pool];
    assert(Array.isArray(files) && files.length > 0, `Missing pool inventory for ${pool} in data/manifest.json`);
    assert(digests && typeof digests === 'object', `Missing poolFileDigests for ${pool} in data/manifest.json`);

    for (const relFile of files) {
      const siteRel = `data/${pool}/${relFile}`;
      if (excluded.has(siteRel)) continue;
      const expected = digests[relFile];
      assert(expected && typeof expected.sha256 === 'string', `Missing digest record for ${siteRel}`);
      const fullPath = path.join(bundledDir, siteRel);
      assert(fs.existsSync(fullPath), `Missing licence-pool asset in bundled desktop site: ${siteRel}`);
      const stat = fs.lstatSync(fullPath);
      assert(!stat.isSymbolicLink() && stat.isFile(), `Non-regular licence-pool asset in bundled desktop site: ${siteRel}`);
      const bytes = fs.readFileSync(fullPath);
      assert.equal(bytes.length, expected.bytes, `Licence-pool asset size mismatch in bundled desktop site: ${siteRel}`);
      assert.equal(sha256(bytes), expected.sha256, `Licence-pool asset SHA-256 mismatch in bundled desktop site: ${siteRel}`);
      verifiedPoolFiles += 1;
    }
  }

  const pinPath = path.join(bundledDir, 'data/jmdict-pin.json');
  assert(fs.existsSync(pinPath), 'Bundled desktop site is missing data/jmdict-pin.json');
  assert.equal(
    sha256(fs.readFileSync(pinPath)),
    manifest.jmdictPin?.sha256,
    'Bundled desktop site data/jmdict-pin.json SHA-256 differs from data/manifest.json',
  );

  return {
    verifiedPoolFiles,
    verifiedDistributedFiles: verifiedPoolFiles + 2, // + data/manifest.json + data/jmdict-pin.json
    excludedCount: excluded.size,
  };
}

function verifyStagedDesktopSite({ site, bundled, expectedSha256, verifyArtifact }) {
  assert.equal(verifyArtifact(site).artifactSha256, expectedSha256, 'Source site digest changed during staging');
  const after = verifyArtifact(bundled);
  assert.equal(after.artifactSha256, expectedSha256, 'Bundled desktop site digest differs from source site');
  const portable = verifyBundledArtifact(bundled);
  assert.equal(portable.artifactSha256, expectedSha256, 'Portable desktop site digest differs from source site');
  verifyPackagedLicencePools(bundled);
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
  verifyPackagedLicencePools,
  verifyStagedDesktopSite,
};
