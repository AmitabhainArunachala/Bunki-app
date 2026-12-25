// Does an update keep what a learner saved? One browser profile, one address (/next/), two built versions of the app.
// Before: in the old version a word is saved while reading, three cards of a deck are graded, a day is used.
// Then the files behind the address become the new version's, the app is opened again twice, and everything is looked for.
//   node update-keeps.mjs <old site> <new site> <engine> <pictures folder>
import { createServer } from 'node:http';
import { createReadStream, statSync, readFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import pw from 'playwright';
const [OLD, NEW, ENGINE = 'webkit', OUT = 'pic'] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };
let root = OLD;
const server = createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (!u.pathname.startsWith('/next/')) { r.writeHead(404); r.end(); return; }
  let p = normalize(decodeURIComponent(u.pathname.slice(6))); if (p === '.' || p === '') p = 'index.html';
  const f = join(root, p); let s; try { s = statSync(f); } catch { /* not there */ }
  if (!s?.isFile() || p.startsWith('..')) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream', 'content-length': s.size, 'cache-control': 'no-store' });
  if (q.method === 'HEAD') return r.end();
  createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const AT = `http://127.0.0.1:${server.address().port}/next/`;
const t0 = Date.now(), bad = [], good = [];
const say = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s`, ...a);
const yes = (ok, what) => { (ok ? good : bad).push(what); say(ok ? 'ok   ' : 'FAIL ', what); };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const release = (d) => { try { const j = JSON.parse(readFileSync(join(d, 'build-identity.json'), 'utf8')); return `${j.release?.version} ${String(j.gitSha).slice(0, 9)}`; } catch { return '?'; } };
say('old', release(OLD), '| new', release(NEW), '|', ENGINE);

const browser = await pw[ENGINE].launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block', locale: 'en-US' });
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); try { if (!localStorage.getItem('kairo-ui-lang')) localStorage.setItem('kairo-ui-lang', 'en'); } catch { /* storage closed */ } });
const p = await ctx.newPage(), errors = [];
p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
const open = async (q) => { await p.goto(AT + q, { waitUntil: 'load', timeout: 90000 }); await p.waitForFunction(() => document.body?.dataset.view, null, { timeout: 60000 }); await wait(700); };
const shot = (n) => p.screenshot({ path: join(OUT, `${n}.png`) }).catch(() => {});
const seen = (sel, ms = 20000) => p.locator(sel).first().waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false);

/** Everything the browser keeps for this address: each store's rows, each record's text. */
const stored = () => p.evaluate(async () => {
  const out = { idb: {}, ls: {} };
  for (let i = 0; i < localStorage.length; i += 1) { const k = localStorage.key(i); out.ls[k] = localStorage.getItem(k); }
  for (const { name } of await indexedDB.databases()) {
    out.idb[name] = await new Promise((res) => {
      const rq = indexedDB.open(name);
      rq.onerror = () => res(null);
      rq.onsuccess = () => {
        const db = rq.result, names = [...db.objectStoreNames], rows = {};
        if (!names.length) { db.close(); res(rows); return; }
        const tx = db.transaction(names, 'readonly');
        for (const n of names) {
          const all = tx.objectStore(n).getAll();
          all.onsuccess = () => { let text = ''; try { text = JSON.stringify(all.result, (k, v) => (v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? `bytes ${v.byteLength}` : v)); } catch (e) { text = `unreadable ${e}`; } rows[n] = { count: all.result.length, text }; };
        }
        tx.oncomplete = () => { db.close(); res(rows); };
        tx.onerror = () => { db.close(); res(rows); };
      };
    });
  }
  return out;
});
const summary = (s) => Object.entries(s.idb).map(([d, st]) => `${d}{${Object.entries(st || {}).map(([n, v]) => `${n}:${v.count}`).join(' ')}}`).join(' ') + ` | localStorage ${Object.keys(s.ls).length}`;
const where = (s, needle) => [...Object.entries(s.idb).flatMap(([d, st]) => Object.entries(st || {}).filter(([, v]) => v.text.includes(needle)).map(([n]) => `${d}/${n}`)), ...Object.entries(s.ls).filter(([, v]) => v.includes(needle)).map(([k]) => `localStorage:${k}`)];

let word = '', graded = [], tilesBefore = '';
try {
  // 1. A day with the old version
  const articles = (d) => readdirSync(join(d, 'data/articles')).filter((f) => f.endsWith('.json') && f !== 'index.json').sort().map((f) => { try { return JSON.parse(readFileSync(join(d, 'data/articles', f), 'utf8')).id; } catch { return null; } }).filter(Boolean);
  const both = existsSync(join(OLD, 'data/articles')) ? articles(OLD).filter((id) => articles(NEW).includes(id)) : [];
  const id = both[2] || both[0];
  await open(`?read=${encodeURIComponent(id)}&ui=en`);
  if (!(await seen('#reader .tok.content[data-word]', 15000))) {
    // a version that does not know that address yet: through its Read room, as a person would
    await open('?room=shelf&ui=en');
    if (!(await seen('.shelf-open', 9000))) await open('?room=read&ui=en');
    if (!(await seen('.shelf-open', 20000))) await shot('0-read-room');
    await p.locator('.shelf-open').first().click();
    await p.locator('#reader .tok.content[data-word]').first().waitFor({ timeout: 40000 });
  }
  const tok = p.locator('#reader .tok.content[data-word]').nth(5);
  await tok.scrollIntoViewIfNeeded();
  for (let i = 0; i < 4 && !(await p.locator('#mini:visible').count()); i += 1) { await tok.click(); await wait(700); }
  await p.locator('#mini-take').first().waitFor({ timeout: 10000 });
  word = (await p.locator('#mini .mini-word').first().evaluate((n) => { const c = n.cloneNode(true); c.querySelectorAll('rt,rp').forEach((r) => r.remove()); return c.textContent.trim(); })) || await tok.getAttribute('data-word');
  await p.locator('#mini-take').first().click(); await wait(1200);
  if (await p.locator('#mini-review:visible').count()) { await p.locator('#mini-review').first().click(); await wait(900); }
  await shot('1-saved-in-old');
  await open('?deck=n2&ui=en');
  if (await seen('#kp-start')) {
    await p.locator('#kp-start').click();
    for (let i = 0; i < 3; i += 1) {
      if (!(await seen('#kp-reveal'))) break;
      const card = await p.locator('[data-card]').first().getAttribute('data-card');
      await p.locator('#kp-reveal').first().click();
      if (!(await seen('#kp-grade-good'))) break;
      await p.locator('#kp-grade-good').first().click(); graded.push(card); await wait(900);
    }
  }
  say('saved in the old version:', word, '| graded', graded.length, 'cards');
  await wait(1500);
  const before = await stored();
  say('kept before:', summary(before)); say('the word stands in:', where(before, word).join(', ') || 'nowhere');
  yes(where(before, word).length > 0, 'the old version really stored the saved word');
  yes(graded.length === 3, 'the old version really graded three cards');

  // 2. The update: the same address now gives the new version; opened twice
  root = NEW;
  await open('?ui=en'); await wait(5000); await shot('2-first-opening-of-new');
  await open('?ui=en'); await wait(4000);
  const after = await stored();
  say('kept after: ', summary(after)); say('the word stands in:', where(after, word).join(', ') || 'nowhere');
  for (const [d, st] of Object.entries(before.idb)) for (const [n, v] of Object.entries(st || {})) if (v.count) yes((after.idb[d]?.[n]?.count || 0) >= v.count, `store ${d}/${n}: ${v.count} rows before, ${after.idb[d]?.[n]?.count ?? 'none'} after`);
  const gone = Object.keys(before.ls).filter((k) => before.ls[k].length > 2 && !(k in after.ls));
  yes(!gone.length, `every small record is still there${gone.length ? `; gone: ${gone.join(', ')}` : ''}`);
  yes(where(after, word).length >= 1, 'the saved word is still in the stored record');

  // 3. The new version shows it
  await open('?room=search&ui=en');
  const shelf = await seen('#saved-shelf-review');
  await shot('3-words-room');
  yes(shelf, `the Words room shows the saved list: ${shelf ? (await p.locator('#saved-shelf-review').innerText()).replace(/\s+/g, ' ') : 'no list'}`);
  if (shelf) {
    await p.locator('#saved-shelf-review').click(); await wait(1500); await shot('4-saved-list');
    const text = await p.locator('#app main').first().evaluate((n) => { const c = n.cloneNode(true); c.querySelectorAll('rt,rp').forEach((r) => r.remove()); return c.textContent; });
    yes(text.includes(word), `the opened list shows ${word}`);
  }
  await open('?deck=n2&ui=en');
  const start = await seen('#kp-start', 30000);
  await shot('5-deck');
  yes(start, 'the deck opens after the update');
  if (start) {
    say('deck tiles:', (await p.locator('.kp-tiles').innerText().catch(() => '')).replace(/\s+/g, ' '), '| button:', (await p.locator('#kp-start').innerText()).replace(/\s+/g, ' '), '| enabled', await p.locator('#kp-start').isEnabled());
    await p.locator('#kp-start').click();
    if (await seen('#kp-reveal')) { const first = await p.locator('[data-card]').first().getAttribute('data-card'); yes(!graded.includes(first), 'the first card offered is not one that was already graded'); }
    else yes(false, 'a card comes after Begin');
    await shot('6-first-card');
  }
} catch (e) { yes(false, `the walk stopped: ${String(e.message || e).split('\n').slice(0, 2).join(' ').slice(0, 260)}`); await shot('stopped'); }
if (errors.length) say('page errors:', [...new Set(errors)].slice(0, 5).join(' || '));
await browser.close(); server.close();
say(bad.length ? `NOT KEPT: ${bad.length} of ${bad.length + good.length}` : `KEPT: all ${good.length}`);
process.exit(bad.length ? 1 : 0);
