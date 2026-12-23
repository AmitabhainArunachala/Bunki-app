/* global URL, URLSearchParams */
// The app is opened as a file on a plain file host (the candidate previews: .../index.html). Such a host answers a folder
// ("./", "./?room=me") with 404, so an address the app moves to must keep the page's own file name.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const app = fileURLToPath(new URL('../prototypes/corridor/', import.meta.url));
const layer = readFileSync(join(app, 'prototype-layer.mjs'), 'utf8');

function listed() {
  const from = layer.indexOf('const NEW = [');
  return vm
    .runInNewContext(`${layer.slice(from, layer.indexOf('\n];', from) + 3)} NEW`)
    .filter((item) => !item.rule);
}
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
    const goes = listed().flatMap((item) => [item.go, item.back].filter(Boolean));
    expect(goes.length).toBeGreaterThan(20);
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

  it('a row that says which button to press names one the character pages have', () => {
    const boot = readFileSync(join(app, 'corridor.js'), 'utf8');
    expect(boot).toMatch(/name \|\| tx\('部品と練習', 'Parts and practice'\)/u);
    for (const id of ['lens', 'worldcraft'])
      expect(listed().find((item) => item.id === id).lineEn).toMatch(/press Parts and practice/u);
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
