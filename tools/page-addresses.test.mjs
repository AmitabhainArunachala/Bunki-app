/* global Response, URL, URLSearchParams, setTimeout */
// The app is opened as a file on a plain file host (the candidate previews: .../index.html). Such a host answers a folder
// ("./", "./?room=me") with 404, so an address the app moves to must keep the page's own file name.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { ROWS } from '../prototypes/corridor/whats-new.mjs';
import { PHONE_URL } from '../scripts/release/publish.mjs';

const app = fileURLToPath(new URL('../prototypes/corridor/', import.meta.url));
const layer = readFileSync(join(app, 'prototype-layer.mjs'), 'utf8');

const listed = () => ROWS;
function travelFrom(address, go) {
  let to = null;
  const from = layer.indexOf('function travel(go) {');
  vm.runInNewContext(`${layer.slice(from, layer.indexOf('\n}', from) + 2)} travel(go)`, {
    go,
    URL,
    closeSheet() {},
    document: { baseURI: address },
    location: { href: address, assign: (href) => (to = href) },
  });
  return new URL(to);
}

describe('an address the app moves to', () => {
  it('every Go keeps the page it is pressed on, by file name or by folder', () => {
    const goes = [...listed().map((item) => item.go), '?layout=places&entry=shelf'];
    expect(goes.length).toBeGreaterThan(1);
    for (const page of [
      'https://preview.invalid/index.html',
      'https://live.invalid/next/',
      'file:///tmp/one.html',
    ]) {
      for (const go of goes) {
        const to = travelFrom(`${page}?room=me#x`, go);
        expect(`${to.protocol}//${to.host}${to.pathname}`, go).toBe(page);
        expect(to.search.length, go).toBeGreaterThan(1);
        expect(to.hash, go).toBe('');
      }
    }
  });

  it('every Go opens its own place, also over a review left open', () => {
    const boot = readFileSync(join(app, 'corridor.js'), 'utf8');
    const names = JSON.parse(/const namesPlace = (\[[^\]]+\])/u.exec(boot)[1].replaceAll("'", '"'));
    // an address with an article in it is opened before the open review is looked for
    for (const { go } of listed())
      expect(
        [...new URLSearchParams(go).keys()].some((name) => name === 'read' || names.includes(name)),
        go,
      ).toBe(true);
    expect(boot).toMatch(/!readRendered && !namesPlace\s+\? restorePendingReviewOnBoot\(\)/u);
  });

  it('no page or module of the app names its folder as an address', () => {
    const own = readdirSync(app, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(?:html|m?js)$/u.test(entry.name))
      .map((entry) => relative(app, join(entry.parentPath, entry.name)))
      .filter((path) => !/^(?:vendor|data|tools|node_modules)\//u.test(path));
    expect(own).toContain('prototype.html');
    const folder = /href="(?:\.\/|\/)?(?:\?[^"]*)?"|['"`](?:\.\/|\/)\?[a-z]/u;
    expect(own.filter((path) => folder.test(readFileSync(join(app, path), 'utf8')))).toEqual([]);
  });

  it('a candidate preview kept on the home screen starts at the page, and the release keeps its own start', () => {
    const preview = readFileSync(
      new URL('../.github/workflows/candidate-preview.yml', import.meta.url),
      'utf8',
    );
    expect(preview).toMatch(/manifest\.start_url = "index\.html"/u);
    expect(JSON.parse(readFileSync(join(app, 'manifest.webmanifest'), 'utf8')).start_url).toBe('.');
  });
});

/** An article opened where the offline worker has no file for it: what the reader says, and whether the app looked for a
 * newer version of itself. The answer is the worker's own (sw.js), and the steps are corridor.js's own. */
async function readerSaysWhen(response) {
  const boot = readFileSync(join(app, 'corridor.js'), 'utf8');
  const piece = (from, to, at = 0) => {
    const start = boot.indexOf(from, at);
    expect(start, from).toBeGreaterThan(0);
    return boot.slice(start, boot.indexOf(to, start) + to.length);
  };
  let looked = 0;
  const context = vm.createContext({
    S: { view: 'reader', passageId: 'a', loadError: false },
    p: { id: 'a', file: 'a.json' },
    id: 'a',
    bundledArticle: () => null,
    settleShownFrontVoice() {},
    console: { error() {} },
    render() {},
    tx: (ja, en) => en,
    wait: {},
    fetch: async () => response,
    offerNewVersion: () => (looked += 1),
  });
  const load = piece('async function ensureArticle(p) {', '\n}\n');
  const failed = piece(
    '.catch((err) => {',
    '\n      });',
    boot.indexOf('ensureArticle(p)\n      .then('),
  );
  await vm.runInContext(`${load}\nensureArticle(p)${failed}`, context);
  await new Promise((done) => setTimeout(done, 0));
  vm.runInContext(piece('wait.textContent = S.loadError', ';\n'), context);
  vm.runInContext(piece("if (S.loadError === 'not-here')", ';\n'), context);
  return { line: context.wait.textContent, looked };
}

describe('an article the offline worker cannot give', () => {
  it('says what helps, and looks for a newer version; any other failure keeps its own line', async () => {
    const worker = readFileSync(join(app, 'sw.js'), 'utf8');
    const from = worker.indexOf('function updateNeeded() {');
    const refusal = vm.runInNewContext(
      `${worker.slice(from, worker.indexOf('\n}', from) + 2)} updateNeeded()`,
      { Response },
    );
    expect(await readerSaysWhen(refusal)).toEqual({
      line: 'This text is not on this device yet. While you are online, close every window of the app, then open it again.',
      looked: 1,
    });
    expect(await readerSaysWhen(new Response('', { status: 404 }))).toEqual({
      line: 'The text failed to load — please open it again.',
      looked: 0,
    });
  });
});

/** corridor.js's own statement that brings in the owner's review layer, run at an address: did the layer open? */
function reviewLayerOpensAt(address, bundled = false) {
  const boot = readFileSync(join(app, 'corridor.js'), 'utf8');
  const call = boot.indexOf("import('./prototype-layer.mjs')");
  const statement = boot.slice(boot.lastIndexOf('\nif (', call), boot.indexOf('\n}', call) + 2);
  let opened = 0;
  const layer = { installPrototypeLayer: () => (opened += 1) };
  const location = new URL(address);
  vm.runInNewContext(statement.replace('import(', 'load('), {
    window: { __CORRIDOR_BUNDLE__: bundled, location },
    location,
    load: () => ({ then: (use) => (use(layer), { catch() {} }) }),
    S: {},
    tx() {},
    sealCaption() {},
    maintenanceServedBuild() {},
  });
  return opened === 1;
}

describe("the owner's list of new things and his notes", () => {
  it('never open at the public address, whatever stands behind it', () => {
    for (const page of ['', 'index.html', '?room=study-room', '?pl=wall-level#x'])
      expect(reviewLayerOpensAt(`${PHONE_URL}${page}`), page).toBe(false);
  });

  it('open on every copy he tries out, and are not in the one-file build', () => {
    for (const page of [
      'http://127.0.0.1:18841/',
      'https://pub-0.r2.dev/index.html',
      'https://preview.invalid/index.html',
    ])
      expect(reviewLayerOpensAt(page), page).toBe(true);
    expect(reviewLayerOpensAt('https://preview.invalid/one.html', true)).toBe(false);
  });
});
