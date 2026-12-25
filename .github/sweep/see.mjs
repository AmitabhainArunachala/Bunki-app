// Opens a built site by a list of steps and takes pictures. One browser, an empty profile, no sound.
//   SITE=<built site> SIZE=393x659 ENGINE=webkit|chromium OUT=<folder> STEPS=<file.json> node see.mjs
//   ["load","?room=read",2500] ["door","Today|今日"] ["press","regex",500] ["tap","css",500] ["back",1000] ["wait",800] ["shot","name"]
//   ["key","Escape"] ["type","css","text"] ["wheel",dx,dy,x,y] ["eval","expression"] ["until","expression",8000] ["in","shared-frame"|"top"]
//   ["state"] ["heard"] ["store"] ["reload"]
import pw from 'playwright';
import { createServer } from 'node:http';
import { createReadStream, statSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
const E = process.env, [W, H] = (E.SIZE || '393x659').split('x').map(Number), phone = W < 600, G = E.ENGINE || 'webkit', OUT = E.OUT || 'pic', SITE = E.SITE;
mkdirSync(OUT, { recursive: true });
const steps = JSON.parse(readFileSync(E.STEPS, 'utf8'));
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };
const server = createServer((q, r) => {
  let u = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/+/, '');
  u = normalize(u || 'index.html'); if (u.endsWith('/')) u += 'index.html';
  let s; const f = join(SITE, u); try { s = statSync(f); } catch { /* not there */ }
  if (!s?.isFile() || u.startsWith('..')) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream', 'content-length': s.size, 'cache-control': 'no-store' });
  return q.method === 'HEAD' ? r.end() : createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const b = await pw[G].launch(G === 'chromium' ? { args: ['--mute-audio'] } : {});
const c = await b.newContext({ viewport: { width: W, height: H }, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1, ...(G === 'chromium' && phone ? { isMobile: true } : {}) });
await c.addInitScript(() => { try { Object.defineProperty(navigator, 'webdriver', { get: () => false }); } catch { /* fixed */ } const M = HTMLMediaElement.prototype, play = M.play; window.__heard = []; M.play = function () { this.muted = true; window.__heard.push((this.currentSrc || this.src || '').replace(location.origin, '').slice(0, 120)); return play.apply(this, arguments); }; if (window.speechSynthesis) window.speechSynthesis.speak = (u) => window.__heard.push(`system voice: ${String(u?.text).slice(0, 40)}`); });
const p = await c.newPage(), t0 = Date.now(), errs = new Map();
const say = (...x) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`, ...x), err = (x) => errs.set(x, (errs.get(x) || 0) + 1);
p.on('pageerror', (e) => err(`page: ${String(e).slice(0, 200)}`)); p.on('console', (m) => m.type() === 'error' && err(`console: ${m.text().slice(0, 200)}`)); p.on('response', (r) => r.status() >= 400 && err(`${r.status()} ${r.url().replace(BASE, '/').slice(0, 140)}`));
let f = p.mainFrame();
const ready = () => p.waitForFunction(() => document.body?.dataset.view, null, { timeout: 40000 });
const at = (how, what) => f.evaluate(({ how, what }) => {
  const seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 3 && r.height > 3 && r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0 && s.visibility !== 'hidden' && (e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true); };
  const names = (e) => [e.getAttribute('aria-label'), e.innerText, e.title].filter(Boolean).map((t) => t.replace(/\s+/g, ' ').trim()), re = how === 'name' ? new RegExp(what, 'iu') : null;
  const all = [...document.querySelectorAll(how === 'name' ? 'button,a,summary,label,input,[role=menuitem],[role=button],[role=tab],[role=link],[role=option],[data-word],[data-id]' : what)].filter(seen);
  const e = how === 'name' ? all.find((x) => names(x).some((t) => re.test(t))) : all[0]; if (!e) return null;
  const r = e.getBoundingClientRect(), x = Math.min(innerWidth - 2, Math.max(1, r.x + r.width / 2)), y = Math.min(innerHeight - 2, Math.max(1, r.y + r.height / 2)), top = document.elementFromPoint(x, y);
  return { x, y, say: (names(e)[0] || e.className || e.tagName).toString().slice(0, 60), covered: !!top && !(e === top || e.contains(top) || top.contains(e)) ? (top.id || top.className || top.tagName).toString().slice(0, 60) : '' };
}, { how, what });
const hit = async (how, what) => { const a = await at(how, what); if (!a) throw Error(`not found: ${what}`); let o = { x: 0, y: 0 }; if (f !== p.mainFrame()) o = await (await f.frameElement()).boundingBox(); if (phone) await p.touchscreen.tap(a.x + o.x, a.y + o.y); else await p.mouse.click(a.x + o.x, a.y + o.y); return a.say + (a.covered ? ` (COVERED by ${a.covered})` : ''); };
const state = () => p.evaluate(() => ({ view: document.body?.dataset.view, look: document.documentElement.dataset.theme || document.documentElement.dataset.kairoTheme, lang: document.documentElement.lang, history: history.length, at: location.pathname + location.search + location.hash })).catch(() => ({ gone: p.url().slice(0, 80) }));
for (const s of steps) {
  const [k, ...x] = s;
  try {
    if (k === 'open' || k === 'load') { f = p.mainFrame(); await p.goto(BASE + (x[0] || ''), { waitUntil: 'load', timeout: 60000 }); await ready(); await p.waitForTimeout(+x[1] || 2000); say('load', x[0] || ''); }
    else if (k === 'reload') { f = p.mainFrame(); await p.reload({ waitUntil: 'load' }); await ready(); await p.waitForTimeout(+x[0] || 2000); say('reload'); }
    else if (k === 'door') { f = p.mainFrame(); say('door', await hit('name', x[0])); await p.waitForTimeout(+x[1] || 1500); }
    else if (k === 'press') { say('press', await hit('name', x[0])); await p.waitForTimeout(+x[1] || 500); }
    else if (k === 'tap') { say('tap', await hit('css', x[0])); await p.waitForTimeout(+x[1] || 500); }
    else if (k === 'back') { await p.goBack({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(+x[0] || 1000); say('back', JSON.stringify(await state())); }
    else if (k === 'wait') await p.waitForTimeout(+x[0]);
    else if (k === 'shot') { await p.screenshot({ path: join(OUT, `${G[0]}${W}-${x[0]}.jpg`), type: 'jpeg', quality: 82, scale: 'css' }); say('shot', x[0]); }
    else if (k === 'key') await p.keyboard.press(x[0]);
    else if (k === 'type') { await f.locator(x[0]).first().fill(x[1]); say('typed', x[1]); }
    else if (k === 'wheel') { await p.mouse.move(x[2] ?? W / 2, x[3] ?? H / 2); await p.mouse.wheel(x[0], x[1]); }
    else if (k === 'eval') say('eval', JSON.stringify(await f.evaluate(x[0]))?.slice(0, 3000));
    else if (k === 'until') { await f.waitForFunction(x[0], null, { timeout: +x[1] || 8000 }); say('until, true'); }
    else if (k === 'in') { if (x[0] === 'top') f = p.mainFrame(); else { const end = Date.now() + 20000; let g; while (!(g = p.frames().find((h) => h !== p.mainFrame() && h.url().includes(x[0]))) && Date.now() < end) await p.waitForTimeout(200); if (!g) throw Error(`no frame ${x[0]}`); f = g; } say('in', f.url().replace(BASE, '/').slice(0, 90)); }
    else if (k === 'state') say('state', JSON.stringify(await state()));
    else if (k === 'heard') say('heard', JSON.stringify(await f.evaluate(() => window.__heard)));
    else if (k === 'store') say('store', JSON.stringify(await p.evaluate(async () => { const o = { ls: {}, db: {} }; for (let i = 0; i < localStorage.length; i += 1) { const n = localStorage.key(i); o.ls[n] = localStorage.getItem(n).length; } for (const d of await indexedDB.databases?.() || []) o.db[d.name] = d.version; return o; })));
    else throw Error(`unknown step ${k}`);
  } catch (e) { say('FAILED', JSON.stringify(s).slice(0, 160), String(e.message).split('\n')[0].slice(0, 200)); }
}
say('errors', errs.size ? JSON.stringify([...errs].slice(0, 12)) : 'none');
await b.close(); server.close();
