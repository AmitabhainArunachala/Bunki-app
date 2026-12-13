// @vitest-environment node
/* global URL, Buffer */
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const WORLD = join(REPO, 'prototypes/corridor/world');
const MODULE_URL = new URL('../scripts/kyoto-provenance.mjs', import.meta.url);
const modulePromise = import(MODULE_URL.href).catch((importError) => ({ importError }));
const COMMIT = 'fd6f82212cf74cc8b3f34a290c1dcda2409781aa';
const TAG_OBJECT = '282461742c6a4602aaa6d7c1f5be1d068e42cf4d';
const CAMERA_PREFIX = Buffer.from(
  'import { cameraWindow as window } from "./input-scope.mjs";\n',
  'ascii',
);
const cleanups = [];

const SOURCES = [
  [
    'atlas.js',
    'C',
    '7a219cad25690ec3a23f1b0ba098990245f7d5d3',
    'ddea0ec981dcb713592f1f7bb6661195fcee564d43daec37d159a9027f62eefd',
  ],
  [
    'audio.js',
    'D',
    '0815f6566ba7018031d872336a0e10075b4d4440',
    '5608630cee01dfd838e1c430a40029d4645f6cef071942d1e8314c1cfdb94973',
  ],
  [
    'camera.js',
    'I',
    '3c8ba44c4f3a3e970b6b991cd8de1b2fa7f1413b',
    '5415b7aa30e3817dfc6a3e1472eda14e7da2f0b60df971a3804737e2888eed19',
  ],
  [
    'city-colliders.js',
    'I',
    '3c436f688f2ca8f9dae5d98ad69c9fe1f25ab338',
    '83106eb07744eb43b67e8569fdfe4a7fa5f7b62a9b3b9dc993db62063b3ed458',
  ],
  [
    'city.js',
    'C',
    '5c1125bcf8972d98baeeeb8b5aeb498cfbe712a1',
    '5a65c0dfcc1685e8701e6a26242d7ee13c8f1bd88068b1f272250ee66bc9769c',
  ],
  [
    'corpus.js',
    'C',
    '6fe68f33ffde70bce67d677fc1cfedcc23fa4279',
    'd986ef43fdd5de0bf6adc9d1c2adf8541622b07c9cfc81dafd9603cc1f6d806c',
  ],
  [
    'fractal-world.js',
    'C',
    '724301b067f97fc8ad28669bda0ea25280aa5935',
    '4ee708717cb964a8d5d9f0b848c2cfd9abe8168322fcad6ba226df12368a6998',
  ],
  [
    'kyoto-engine.js',
    'C',
    'cbc3a76fb3e9feb3f817bccdf000ad61f19f0f93',
    '6df3e7c71c9c0354fac9af811b7d9f0c5b69258e4edf7e8bd5c5236e84920e42',
  ],
  [
    'lexical-relations.js',
    'D',
    'd07262aa5b3accb1e577e52d74b88da024b62754',
    'b282312259069d02e95268f46f1addcdf03441122b7879f57f2551d25e4c0b6a',
  ],
  [
    'main.js',
    'D',
    'd415056adc352b34cc5c53c3e4b55a9e1e9a2212',
    '579ee6f509fa6b3e710b0439459cd7ef63fabf42f8954575af03debb3ea55103',
  ],
  [
    'palette.js',
    'I',
    '8914b9c7f0879b9ef31103b49d4fecfeecb2555d',
    'fff4e0c317791b31b88b9bbb7014f27c481cabfd2aaf9011bab22bee076e2525',
  ],
  [
    'pbr-materials.js',
    'C',
    '92f6d1894de60a14a001baef10fdea37ccce6b3d',
    '91847d41c4707e3d01de2d61cf5f7d11a89f43aac5f8f8d69ff729e98b403e75',
  ],
  [
    'shaders.js',
    'C',
    'e0f95ac352d8cb328ba8bee0780cafc56ddb2ce6',
    'f948640efacda80f20f74496dda6da0f92080da976076f4b132e328826159f7a',
  ],
  [
    'sky-layout.js',
    'I',
    '38c3c0696d893f22bb3830a78ed07ee008cdae72',
    'd3ce7db461fefc4c6d2328b2a927b0251172d0b4aa5faa70d08a13d816aa3183',
  ],
  [
    'strokes-player.js',
    'D',
    'd38a93286c13af587df46d505f93f09331ebb971',
    'c2ab893230fa3f73d0de2462cb7ccfa8d190d5c928f550e08e405ba37eed907f',
  ],
  [
    'style.css',
    'C',
    'eddf943fce6936ee4244ff224312d3dfc881bc37',
    '5c53895013a9451a1dce42ae8b8b632b9c8bd99b13db62eaa482d1fd8582a389',
  ],
];

const PHOTOS = [
  [
    'kyoto-secondary-facade.jpg',
    '1cffad1bcaf3da254eebc2730a3f45aa28578583',
    'd22550dd7513d6bea61ef299a8ec043afb21fa06f3c4b9536f8c5414f7aaec2c',
  ],
  [
    'mat-kawara-tiles.jpg',
    '15b877f8da623e2a2e1d6cf165e3dc719f3018af',
    'c431fdf70404a40ada9c242013b30ee83fc60224f59093d8e6f5def9259583ee',
  ],
  [
    'mat-shikkui-plaster.jpg',
    'c79c56ef4b3e615947899e35cbb1b631c4017246',
    '4d0d869aee1dd1e06af820896e91bd8ec378b49389addbf3c69e589990aab9a6',
  ],
  [
    'mat-wet-ishidatami.jpg',
    'cf88d0ba9ca8388eec25c2006e89814d743cd3da',
    '77e1e8d42d380cb9d24ad5f8e60d981e19a398f7f1d07ec38fea176e1b0ba81d',
  ],
  [
    'mat-yakisugi-cedar.jpg',
    '657f637d88891fce5fd088b390e54c71667b0620',
    'd39fb145112c853b710126ebef03e68c0fab447edc0fecf1d12c9cd2774e9a67',
  ],
  [
    'shop-bookshop-interior.jpg',
    '6603e6991d8912f7d91c420ac499d1b97c165fc1',
    '8aa446ee41ddaa5904eec5daf49de874d30587bc15d0e99ecf843c12a22bc618',
  ],
  [
    'shop-izakaya-interior.jpg',
    '9522448999c9d7c922e642a7ef4e2ad7da038456',
    'e5ea4ffa97676060c163766df6abcc61a8c5d61d5e9b02a8ddd9cbd2569e896e',
  ],
  [
    'shop-kissaten-interior.jpg',
    'bc5c44488b5a8b8182224df4ccb4c7870a710aa7',
    'ed5252c95c07718f981ac3190bd71bb211d992a8acc1421e0b4064034c4c947b',
  ],
  [
    'shop-pharmacy-interior.jpg',
    '78b67b6bfc020d8d055be4010a01e8f8c49f9edf',
    '3b64845ddba3a2fac14b9be5b3cbe7ce7794f9fa98c175e6b922c7f71547875c',
  ],
  [
    'shop-soba-interior.jpg',
    '04c36a0c48e360b23ea97b7a321b721c458d3693',
    'fbfaecdfb87dcbfded11f225c05548b708ef8547e835b1f1f82c572411d32b25',
  ],
  [
    'shop-tea-interior.jpg',
    'b256b140de9fb2f93239262816efe9bb6a3392ba',
    '01484b93946bc2182d91a2ae05b0963824d2c9c60e912667f94580ea04e9169b',
  ],
];

const IDENTICAL = SOURCES.filter(([, status]) => status === 'I').map(([name]) => name);
const DROPPED = SOURCES.filter(([, status]) => status === 'D').map(([name]) => name);

async function provenanceModule() {
  const module = await modulePromise;
  if ('importError' in module) throw module.importError;
  return module;
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const blobId = (bytes) =>
  createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const destination = (name) => `prototypes/corridor/world/src/${name}`;

function temporaryRoot() {
  const root = mkdtempSync(join(tmpdir(), 'kyoto-provenance-'));
  cleanups.push(root);
  return root;
}

function clonePinsRoot() {
  const root = temporaryRoot();
  const source = join(WORLD, 'src');
  const target = join(root, 'prototypes/corridor/world/src');
  mkdirSync(target, { recursive: true });
  for (const name of [...IDENTICAL, 'PROVENANCE.json']) {
    copyFileSync(join(source, name), join(target, name));
  }
  return root;
}

function provenanceFile(root) {
  return join(root, 'prototypes/corridor/world/src/PROVENANCE.json');
}

function syntheticPack() {
  return {
    schemaVersion: 1,
    commit: COMMIT,
    clearanceRef: 'synthetic-owner-clearance-reference',
    approvedFor: { source: true, distribution: true, derivatives: true },
    files: PHOTOS.map(([name, blob, digest]) => ({ name, blob, sha256: digest, bytes: 1 })),
  };
}

function writePack(root, pack = syntheticPack(), withFiles = true) {
  const directory = join(root, 'prototypes/corridor/world/approved-photos');
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'pack.json'), JSON.stringify(pack));
  if (withFiles) {
    for (const row of pack.files) {
      if (row.name.includes('/')) continue;
      writeFileSync(join(directory, row.name), Buffer.from([0]));
    }
  }
  return directory;
}

afterEach(() => {
  while (cleanups.length) rmSync(cleanups.pop(), { recursive: true, force: true });
});

describe('independent Git and camera identities', () => {
  it('computes known empty and hello Git blob identities', async () => {
    const { gitBlobId } = await provenanceModule();
    expect(gitBlobId(new Uint8Array())).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    expect(gitBlobId(Buffer.from('hello\n'))).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
  });

  it('does not mutate the supplied bytes', async () => {
    const { gitBlobId } = await provenanceModule();
    const bytes = new Uint8Array([0, 1, 2, 255]);
    const before = bytes.slice();
    expect(gitBlobId(bytes)).toBe(blobId(bytes));
    expect(bytes).toEqual(before);
  });

  it.each(IDENTICAL)('independently hashes the complete identical file %s', async (name) => {
    await provenanceModule();
    const bytes = readFileSync(join(WORLD, 'src', name));
    const row = SOURCES.find(([source]) => source === name);
    expect(sha256(bytes)).toBe(row[3]);
    expect(blobId(bytes)).toBe(row[2]);
  });

  it('prepends only the exact camera import and preserves every remaining byte', async () => {
    const { transformKyotoCamera: transform } = await provenanceModule();
    const camera = readFileSync(join(WORLD, 'src/camera.js'));
    const output = transform(camera);
    expect(Buffer.isBuffer(output)).toBe(true);
    expect(output.subarray(0, CAMERA_PREFIX.length)).toEqual(CAMERA_PREFIX);
    expect(output.subarray(CAMERA_PREFIX.length)).toEqual(camera);
    expect(sha256(output)).toBe('3129ce61a430d6c6ce285fdc98593be7bb96b95ef757ed4f33cda33851847276');
  });

  it('rejects empty, changed and extended camera inputs', async () => {
    const { transformKyotoCamera: transform } = await provenanceModule();
    const camera = readFileSync(join(WORLD, 'src/camera.js'));
    const changed = Buffer.from(camera);
    changed[0] ^= 1;
    expect(() => transform(new Uint8Array())).toThrow();
    expect(() => transform(changed)).toThrow();
    expect(() => transform(Buffer.concat([camera, Buffer.from('\n')]))).toThrow();
  });
});

describe('pins-stage provenance', () => {
  it('returns the exact top-level schema and all independent source pins', async () => {
    const { verifyKyotoSources: verify } = await provenanceModule();
    const record = verify(REPO, 'pins');
    expect(record).toMatchObject({
      schemaVersion: 1,
      stage: 'pins',
      tag: 'v14.1-hand-mends-verified',
      tagObject: TAG_OBJECT,
      commit: COMMIT,
      licence: 'ISC',
    });
    expect(Object.keys(record).sort()).toEqual([
      'commit',
      'licence',
      'photos',
      'schemaVersion',
      'sources',
      'stage',
      'tag',
      'tagObject',
      'transforms',
    ]);
    expect(record.sources.map((row) => row.path)).toEqual(SOURCES.map(([name]) => `src/${name}`));
    expect(record.sources.map((row) => [row.path, row.status, row.blob, row.sha256])).toEqual(
      SOURCES.map(([name, status, blob, digest]) => [`src/${name}`, status, blob, digest]),
    );
    for (const row of record.sources) {
      expect(Object.keys(row).sort()).toEqual([
        'blob',
        'destinations',
        'mode',
        'path',
        'ranges',
        'reason',
        'sha256',
        'status',
      ]);
      expect(row.mode).toBe('100644');
      expect(Array.isArray(row.ranges)).toBe(true);
      for (const range of row.ranges) {
        expect(Array.isArray(range)).toBe(true);
        expect(range).toHaveLength(2);
        const [first, last] = range;
        expect(Number.isSafeInteger(first) && first >= 1).toBe(true);
        expect(Number.isSafeInteger(last) && last >= first).toBe(true);
      }
      expect(typeof row.reason).toBe('string');
    }
    expect(record).toEqual(JSON.parse(readFileSync(join(WORLD, 'src/PROVENANCE.json'), 'utf8')));
  });

  it('pins the exact camera transform row, path, hashes and LF prefix', async () => {
    const { verifyKyotoSources: verify } = await provenanceModule();
    const record = verify(REPO, 'pins');
    expect(record.transforms).toEqual([
      {
        name: 'camera-window-v1',
        path: destination('camera.js'),
        before: SOURCES.find(([name]) => name === 'camera.js')[3],
        after: '3129ce61a430d6c6ce285fdc98593be7bb96b95ef757ed4f33cda33851847276',
        prefix: CAMERA_PREFIX.toString('ascii'),
      },
    ]);
  });

  it('requires exactly the four identical destinations and no dropped or adapted destination at pins', async () => {
    const { verifyKyotoSources: verify } = await provenanceModule();
    const record = verify(REPO, 'pins');
    for (const [name, status, , digest] of SOURCES) {
      const row = record.sources.find((source) => source.path === `src/${name}`);
      if (status === 'I')
        expect(row.destinations).toEqual([{ path: destination(name), sha256: digest }]);
      else expect(row.destinations).toEqual([]);
    }
    expect(record.sources.filter((row) => row.status === 'I')).toHaveLength(4);
    expect(record.sources.filter((row) => row.status === 'D')).toHaveLength(4);
    expect(record.sources.filter((row) => row.status === 'C')).toHaveLength(8);
  });

  it('returns all eleven exact independent photo pin rows', async () => {
    const { verifyKyotoSources: verify } = await provenanceModule();
    const record = verify(REPO, 'pins');
    expect(record.photos.map((row) => [row.name, row.blob, row.sha256])).toEqual(PHOTOS);
    for (const row of record.photos)
      expect(Object.keys(row).sort()).toEqual(['blob', 'name', 'sha256']);
  });

  it.each(['full', 'complete'])('refuses stage %s before those files exist', async (stage) => {
    const { verifyKyotoSources: verify } = await provenanceModule();
    const root = clonePinsRoot();
    expect(() => verify(root, stage)).toThrow();
  });

  it('accepts an unmodified clone, rejects a non-camera substitution and accepts after restore', async () => {
    const { verifyKyotoSources: verify } = await provenanceModule();
    const root = clonePinsRoot();
    expect(verify(root, 'pins')).toMatchObject({ stage: 'pins' });
    const file = join(root, destination('camera.js'));
    const original = readFileSync(file);
    const recordPath = provenanceFile(root);
    const originalRecord = readFileSync(recordPath, 'utf8');
    const substitute = readFileSync(join(root, destination('palette.js')));
    writeFileSync(file, substitute);
    const record = JSON.parse(originalRecord);
    const row = record.sources.find((source) => source.path === 'src/camera.js');
    row.blob = blobId(substitute);
    row.sha256 = sha256(substitute);
    row.destinations[0].sha256 = row.sha256;
    writeFileSync(recordPath, JSON.stringify(record));
    expect(() => verify(root, 'pins')).toThrow();
    writeFileSync(file, original);
    writeFileSync(recordPath, originalRecord);
    expect(verify(root, 'pins')).toMatchObject({ stage: 'pins' });
  });

  it.each(IDENTICAL)('rejects missing identical destination %s', async (name) => {
    const { verifyKyotoSources: verify } = await provenanceModule();
    const root = clonePinsRoot();
    unlinkSync(join(root, destination(name)));
    expect(() => verify(root, 'pins')).toThrow();
  });

  it.each(IDENTICAL)('rejects altered identical destination %s', async (name) => {
    const { verifyKyotoSources: verify } = await provenanceModule();
    const root = clonePinsRoot();
    const file = join(root, destination(name));
    const changed = Buffer.from(readFileSync(file));
    changed[0] ^= 1;
    writeFileSync(file, changed);
    expect(() => verify(root, 'pins')).toThrow();
  });

  it.each(DROPPED)('rejects present dropped destination %s', async (name) => {
    const { verifyKyotoSources: verify } = await provenanceModule();
    const root = clonePinsRoot();
    writeFileSync(join(root, destination(name)), 'dropped code must not return\n');
    expect(() => verify(root, 'pins')).toThrow();
  });

  it.each([
    ['an unsorted source array', (record) => record.sources.reverse()],
    [
      'a duplicate source row',
      (record) => {
        record.sources[1] = record.sources[0];
      },
    ],
    [
      'a wrong schema version',
      (record) => {
        record.schemaVersion = 2;
      },
    ],
    [
      'an extra top-level field',
      (record) => {
        record.extra = true;
      },
    ],
    [
      'an extra source field',
      (record) => {
        record.sources[0].extra = true;
      },
    ],
    [
      'record-only source hash tampering',
      (record) => {
        record.sources.find((row) => row.path === 'src/camera.js').sha256 = '0'.repeat(64);
      },
    ],
    [
      'an extra photo field',
      (record) => {
        record.photos[0].bytes = 1;
      },
    ],
    [
      'a duplicate photo row',
      (record) => {
        record.photos[1] = record.photos[0];
      },
    ],
    ['an incomplete photo pin list', (record) => record.photos.pop()],
    [
      'a missing camera transform',
      (record) => {
        record.transforms = [];
      },
    ],
    [
      'a false camera transform prefix',
      (record) => {
        record.transforms[0].prefix = 'x';
      },
    ],
    [
      'a false camera transform path',
      (record) => {
        record.transforms[0].path = destination('palette.js');
      },
    ],
    [
      'a zero range start',
      (record) => {
        record.sources.find((row) => row.path === 'src/camera.js').ranges = [[0, 1]];
      },
    ],
    [
      'a reversed range',
      (record) => {
        record.sources.find((row) => row.path === 'src/camera.js').ranges = [[2, 1]];
      },
    ],
    [
      'a noninteger range',
      (record) => {
        record.sources.find((row) => row.path === 'src/camera.js').ranges = [[1.5, 2]];
      },
    ],
  ])('rejects %s', async (_name, mutate) => {
    const { verifyKyotoSources: verify } = await provenanceModule();
    const root = clonePinsRoot();
    const recordPath = provenanceFile(root);
    const record = JSON.parse(readFileSync(recordPath, 'utf8'));
    mutate(record);
    writeFileSync(recordPath, JSON.stringify(record));
    expect(() => verify(root, 'pins')).toThrow();
  });
});

describe('approved photo pack negatives with synthetic bytes', () => {
  it('selects procedural only when the optional pack is wholly absent', async () => {
    const { readKyotoPhotoPack: read } = await provenanceModule();
    const root = temporaryRoot();
    expect(read(root)).toEqual({ mode: 'procedural', files: [], pack: null });
  });

  it('rejects an empty present pack directory and malformed JSON', async () => {
    const { readKyotoPhotoPack: read } = await provenanceModule();
    const empty = temporaryRoot();
    mkdirSync(join(empty, 'prototypes/corridor/world/approved-photos'), { recursive: true });
    expect(() => read(empty)).toThrow();
    const malformed = temporaryRoot();
    const directory = join(malformed, 'prototypes/corridor/world/approved-photos');
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'pack.json'), '{');
    expect(() => read(malformed)).toThrow();
  });

  it('rejects an incomplete, unsorted or duplicate manifest', async () => {
    const { readKyotoPhotoPack: read } = await provenanceModule();
    for (const mutate of [
      (pack) => {
        pack.files.pop();
      },
      (pack) => {
        pack.files.reverse();
      },
      (pack) => {
        pack.files[1] = pack.files[0];
      },
    ]) {
      const root = temporaryRoot();
      const pack = syntheticPack();
      mutate(pack);
      writePack(root, pack);
      expect(() => read(root)).toThrow();
    }
  });

  it('rejects a wrong commit or empty clearance reference', async () => {
    const { readKyotoPhotoPack: read } = await provenanceModule();
    for (const patch of [{ commit: '0'.repeat(40) }, { clearanceRef: '' }]) {
      const root = temporaryRoot();
      writePack(root, { ...syntheticPack(), ...patch });
      expect(() => read(root)).toThrow();
    }
  });

  it.each([
    [
      'a wrong schema version',
      (pack) => {
        pack.schemaVersion = 2;
      },
    ],
    [
      'an extra top-level key',
      (pack) => {
        pack.extra = true;
      },
    ],
    [
      'a missing commit',
      (pack) => {
        delete pack.commit;
      },
    ],
    [
      'a missing file list',
      (pack) => {
        delete pack.files;
      },
    ],
    [
      'an extra file-row key',
      (pack) => {
        pack.files[0].extra = true;
      },
    ],
    [
      'an unverifiable nonempty clearance reference',
      (pack) => {
        pack.clearanceRef = 'not a resolvable owner decision';
      },
    ],
  ])('rejects %s', async (_name, mutate) => {
    const { readKyotoPhotoPack: read } = await provenanceModule();
    const root = temporaryRoot();
    const pack = syntheticPack();
    mutate(pack);
    writePack(root, pack);
    expect(() => read(root)).toThrow();
  });

  it.each(['source', 'distribution', 'derivatives'])(
    'rejects missing approval for %s',
    async (name) => {
      const { readKyotoPhotoPack: read } = await provenanceModule();
      const root = temporaryRoot();
      const pack = syntheticPack();
      pack.approvedFor[name] = false;
      writePack(root, pack);
      expect(() => read(root)).toThrow();
    },
  );

  it('rejects escaping paths, extra files and missing siblings', async () => {
    const { readKyotoPhotoPack: read } = await provenanceModule();
    const escaping = temporaryRoot();
    const pack = syntheticPack();
    pack.files[0].name = '../escape.jpg';
    writePack(escaping, pack);
    expect(() => read(escaping)).toThrow();
    const extra = temporaryRoot();
    const extraDirectory = writePack(extra);
    writeFileSync(join(extraDirectory, 'notes.txt'), 'not allowed');
    expect(() => read(extra)).toThrow();
    const missing = temporaryRoot();
    const missingDirectory = writePack(missing);
    unlinkSync(join(missingDirectory, PHOTOS[0][0]));
    expect(() => read(missing)).toThrow();
  });

  it('rejects symlinked manifests and sibling files', async () => {
    const { readKyotoPhotoPack: read } = await provenanceModule();
    const manifest = temporaryRoot();
    const manifestDirectory = writePack(manifest);
    const manifestBytes = readFileSync(join(manifestDirectory, 'pack.json'));
    unlinkSync(join(manifestDirectory, 'pack.json'));
    writeFileSync(join(manifest, 'actual.json'), manifestBytes);
    symlinkSync(join(manifest, 'actual.json'), join(manifestDirectory, 'pack.json'));
    expect(() => read(manifest)).toThrow();
    const sibling = temporaryRoot();
    const siblingDirectory = writePack(sibling);
    unlinkSync(join(siblingDirectory, PHOTOS[0][0]));
    symlinkSync(join(siblingDirectory, PHOTOS[1][0]), join(siblingDirectory, PHOTOS[0][0]));
    expect(() => read(sibling)).toThrow();
  });

  it('rejects a symlinked pack directory', async () => {
    const { readKyotoPhotoPack: read } = await provenanceModule();
    const source = temporaryRoot();
    const sourceDirectory = writePack(source);
    const linked = temporaryRoot();
    const world = join(linked, 'prototypes/corridor/world');
    mkdirSync(world, { recursive: true });
    symlinkSync(sourceDirectory, join(world, 'approved-photos'), 'dir');
    expect(() => read(linked)).toThrow();
  });

  it('rejects a nonregular sibling file', async () => {
    const { readKyotoPhotoPack: read } = await provenanceModule();
    const root = temporaryRoot();
    const directory = writePack(root);
    unlinkSync(join(directory, PHOTOS[0][0]));
    mkdirSync(join(directory, PHOTOS[0][0]));
    expect(() => read(root)).toThrow();
  });

  it('rejects wrong row bytes, blob and SHA-256 values', async () => {
    const { readKyotoPhotoPack: read } = await provenanceModule();
    for (const patch of [{ bytes: 2 }, { blob: '0'.repeat(40) }, { sha256: '0'.repeat(64) }]) {
      const root = temporaryRoot();
      const pack = syntheticPack();
      Object.assign(pack.files[0], patch);
      writePack(root, pack);
      expect(() => read(root)).toThrow();
    }
  });
});
