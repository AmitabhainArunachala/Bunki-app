#!/usr/bin/env node
/** The street and its sky for the app: node build-app.mjs --out <dir>
 * Writes kyoto.mjs (one module, three inside, no tuning panel), kyoto.css (every rule held under the app's own wrap, so
 * nothing of it reaches the app's own pages) and assets/*.jpg. It removes nothing. */
import { build } from 'vite';
import postcss from 'postcss';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const at = process.argv.indexOf('--out');
if (at < 0 || !process.argv[at + 1]) { console.error('need --out <dir>'); process.exit(2); }
const out = resolve(process.argv[at + 1]);
// (the app's first-screen layer clears every margin and padding under it by its id, so the scope carries an id too)
const SCOPE = '#bunki-sky .bunki-kyoto-wrap';

/** One selector, held under the wrap. The page-wide ones (:root, html, body, #sky-app) become the wrap itself. */
function held(selector) {
  const s = selector.trim();
  if (/^(:root|html|body|#sky-app)$/.test(s)) return SCOPE;
  if (s === '*') return `${SCOPE} *`;
  if (s.startsWith('body[')) return SCOPE + s.slice(4);   // a state the wrap itself carries (app.css)
  if (s.startsWith('.is-lifting-ink ')) return SCOPE + s;  // this class is on the wrap itself, not below it
  return `${SCOPE} ${s}`;
}
export function scopeCss(text) {
  const root = postcss.parse(text);
  root.walkAtRules('keyframes', (rule) => { rule.params = `kyoto-${rule.params}`; });
  const names = new Set();
  root.walkAtRules('keyframes', (rule) => names.add(rule.params.replace(/^kyoto-/, '')));
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
    rule.selectors = [...new Set(rule.selectors.map(held))];
  });
  root.walkDecls((decl) => {
    // the wrap is the whole of this picture's world: what was fixed to the window is placed in the wrap
    if (decl.prop === 'position' && decl.value === 'fixed') decl.value = 'absolute';
    if (/^animation(-name)?$/.test(decl.prop))
      decl.value = decl.value.replace(/[A-Za-z_][\w-]*/g, (word) => (names.has(word) ? `kyoto-${word}` : word));
  });
  return root.toString();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync(join(out, 'assets'), { recursive: true });
  const result = await build({
    root: here,
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    // every Japanese letter the street's signs are painted with (the engine waits for their type before it paints)
    define: { __SIGN_LETTERS__: JSON.stringify([...new Set(readFileSync(join(here, 'src/city.js'), 'utf8').match(/[\u3040-\u30ff\u3400-\u9fff]/g))].sort().join('')) },
    build: {
      write: false,
      target: 'es2022',
      minify: true,
      lib: { entry: join(here, 'src/app-entry.js'), formats: ['es'], fileName: () => 'kyoto.mjs' },
      // (a library build keeps its line breaks and names each source file with this machine's own path; a shipped file does neither)
      rolldownOptions: { output: { minify: true, comments: { legal: true, annotation: false, jsdoc: false } } },
    },
  });
  const chunks = [result].flat().flatMap((r) => r.output);
  if (chunks.length !== 1) throw new Error(`expected one module, got ${chunks.map((c) => c.fileName).join(', ')}`);
  if (/tp-dfwv|tp-rotv_c/.test(chunks[0].code)) throw new Error('the tuning panel is in the bundle');
  if (/\/Users\/|\/home\/|\/private\//.test(chunks[0].code)) throw new Error('a path of this machine is in the bundle');
  writeFileSync(join(out, 'kyoto.mjs'), chunks[0].code);
  writeFileSync(
    join(out, 'kyoto.css'),
    ['src/style.css', 'src/app.css', 'src/ink-relief.css'].map((path) => scopeCss(readFileSync(join(here, path), 'utf8'))).join('\n'),
  );
  const pictures = join(here, 'public/assets/kyoto');
  for (const name of readdirSync(pictures).filter((n) => /\.(jpg|webp)$/.test(n))) copyFileSync(join(pictures, name), join(out, 'assets', name));
  const size = (path) => statSync(join(out, path)).size;
  console.log(JSON.stringify({
    out, js: size('kyoto.mjs'), css: size('kyoto.css'),
    pictures: readdirSync(join(out, 'assets')).reduce((n, name) => n + size(`assets/${name}`), 0),
  }));
}
