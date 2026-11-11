/** Re-check of the fix round (349769763, edac2e1be): a kept clip that will not play. Muted and headless, loopback only, the
 * repository's silent stand-in voice server; no sound, no real voice server, no token or pairing code.
 *
 *   node prototypes/corridor/tools/review-all/kept-clip-fails.mjs --site <built site> [--engine webkit|chromium] [--width 390]
 *        [--port 19588]
 *
 * One word of an article, said by the word box's 音 (one request; the clip is kept on the device). Then:
 *   stress   ten taps on 音 in quick succession (each starts the word again): the clip stays kept, no line, still 1 request;
 *            after a reload the word plays from the device with no request (a good clip is not dropped by interruptions);
 *   corrupt  the kept clip's bytes overwritten on the device with bytes that are not audio (same length): after a reload a tap
 *            plays nothing and shows "Could not play. Tap to try again."; the row is gone from the device; the next tap asks
 *            once and plays;
 *   empty    the kept clip's bytes replaced by zero bytes: a tap asks once and plays (a miss, not a failure).
 * Exit 0 when every case passes. One JSON line per case. */
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const SITE = arg('--site', '');
const ENGINE = arg('--engine', 'webkit');
const WIDTH = Number(arg('--width', '390'));
const PORT = Number(arg('--port', '19588'));
if (!SITE) { console.error('usage: kept-clip-fails.mjs --site <built site>'); process.exit(2); }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml', '.m4a': 'audio/mp4', '.wasm': 'application/wasm', '.gz': 'application/gzip' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(SITE, path.endsWith('/') ? `${path}index.html` : path);
  try { if (statSync(file).isDirectory()) file = join(file, 'index.html'); statSync(file); } catch { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
process.env.REVIEW_BASE = `http://127.0.0.1:${PORT}/`;
const { open, openArticle } = await import('../review-ear/lib.mjs');
const s = await open({ engine: ENGINE, width: WIDTH, voicePort: PORT + 1, clipSeconds: () => 1.5 });
const { page, context } = s;
await context.addInitScript(() => {
  window.__clips = 0; window.__errors = 0;
  document.addEventListener('playing', (e) => { const a = e.target; if (a?.matches?.('audio[data-speak-audio]') && a.duration > 0.2) window.__clips += 1; }, true);
  document.addEventListener('error', (e) => { if (e.target?.matches?.('audio[data-speak-audio]')) window.__errors += 1; }, true);
});
const results = [];
const report = (name, problems, detail) => { results.push(!problems.length); console.log(JSON.stringify({ case: name, engine: ENGINE, width: WIDTH, pass: !problems.length, problems, detail })); };
const rows = () => page.evaluate(() => new Promise((done) => {
  const req = indexedDB.open('bunki-voice-clips-v1');
  req.onsuccess = () => { const db = req.result; try { const r = db.transaction(['index'], 'readonly').objectStore('index').getAll(); r.onsuccess = () => { done(r.result.map((x) => ({ key: x.key, size: x.size }))); db.close(); }; } catch (e) { done([]); db.close(); } };
  req.onerror = () => done([]);
}));
const setBytes = (key, how) => page.evaluate(({ key, how }) => new Promise((done) => {
  const req = indexedDB.open('bunki-voice-clips-v1');
  req.onsuccess = () => {
    const db = req.result; const tx = db.transaction(['clips'], 'readwrite'); const st = tx.objectStore('clips');
    const g = st.get(key);
    g.onsuccess = () => {
      const len = g.result?.byteLength || 0;
      const bytes = new Uint8Array(how === 'empty' ? 0 : len);
      if (how !== 'empty') for (let i = 0; i < len; i += 1) bytes[i] = (i * 37 + 11) & 0xff;
      st.put(bytes.buffer, key);
    };
    tx.oncomplete = () => { db.close(); done(true); };
    tx.onerror = () => { db.close(); done(false); };
  };
  req.onerror = () => done(false);
}), { key, how });
const N = 6;
async function box() {
  await openArticle(s, { start: false });
  const word = page.locator('.reader .tok.content').nth(N);
  await word.scrollIntoViewIfNeeded();
  for (let i = 0; i < 4 && !(await page.locator('#mini').isVisible().catch(() => false)); i += 1) { await s.press(word); await s.sleep(700); }
  await page.locator('#mini-voice').waitFor();
}
const tapVoice = async (wait = 1800) => { await s.press('#mini-voice'); await s.sleep(wait); };
const look = () => page.evaluate(() => ({ plays: window.__clips, errors: window.__errors, note: document.querySelector('#mini .say-note')?.textContent || '' }));
try {
  await page.evaluate(async () => { const m = await import('/corridor.js'); m.setWordPref(m.WORD_VOICE_KEY, 'wordVoice', m.WORD_VOICE, 'off'); });
  // the word, said once: kept
  await box();
  const n0 = s.fake.speaks().length;
  await tapVoice();
  const kept = await rows();
  const key = kept[0]?.key;
  const first = { asked: s.fake.speaks().length - n0, kept, ...(await look()) };
  // stress: ten quick taps
  const n1 = s.fake.speaks().length;
  for (let i = 0; i < 10; i += 1) { await s.press('#mini-voice'); await s.sleep(150); }
  await s.sleep(2500);
  const stressed = { asked: s.fake.speaks().length - n1, rows: await rows(), ...(await look()) };
  await box();
  const n2 = s.fake.speaks().length;
  await tapVoice();
  const reloaded = { asked: s.fake.speaks().length - n2, ...(await look()) };
  const p1 = [];
  if (!key || first.asked !== 1) p1.push(`the first tap: ${JSON.stringify(first)}`);
  if (stressed.asked) p1.push(`ten quick taps asked ${stressed.asked} time(s)`);
  if (!stressed.rows.some((r) => r.key === key)) p1.push('the kept clip was dropped by the quick taps');
  if (/play|再生/u.test(stressed.note)) p1.push(`a line after the quick taps: ${stressed.note}`);
  if (reloaded.asked || reloaded.plays < 1) p1.push(`after a reload: ${JSON.stringify(reloaded)}`);
  report('stress: ten quick taps on a kept word leave the clip kept and playable with no request', p1, { key, first, stressed, reloaded });
  // flurry: thirty clicks on 音 from inside the page, 1 to 40 ms apart (a play stopped while its clip still loads, then the next)
  const nf = s.fake.speaks().length;
  await page.evaluate(async () => { const b = document.getElementById('mini-voice'); for (let i = 0; i < 30; i += 1) { b.click(); await new Promise((r) => setTimeout(r, [1, 5, 15, 40][i % 4])); } });
  await s.sleep(2500);
  const flurry = { asked: s.fake.speaks().length - nf, rows: await rows(), ...(await look()) };
  const pf = [];
  if (!flurry.rows.some((r) => r.key === key)) pf.push('the kept clip was dropped by the flurry');
  if (flurry.asked) pf.push(`the flurry asked ${flurry.asked} time(s)`);
  if (/play|再生/u.test(flurry.note)) pf.push(`a line after the flurry: ${flurry.note}`);
  report('flurry: thirty clicks 1 to 40 ms apart leave a good kept clip kept, with no line and no request', pf, { flurry });
  // corrupt
  await setBytes(key, 'corrupt');
  await box();
  const n3 = s.fake.speaks().length;
  await tapVoice(2500);
  const failed = { asked: s.fake.speaks().length - n3, rows: await rows(), ...(await look()) };
  const n4 = s.fake.speaks().length;
  await tapVoice(2500);
  const again = { asked: s.fake.speaks().length - n4, rows: await rows(), ...(await look()) };
  const p2 = [];
  if (failed.asked) p2.push(`the corrupt clip's tap asked ${failed.asked} time(s)`);
  if (!/Could not play|再生できませんでした/u.test(failed.note)) p2.push(`the line is ${JSON.stringify(failed.note)}`);
  if (failed.rows.some((r) => r.key === key)) p2.push('the corrupt clip is still kept on the device');
  if (again.asked !== 1) p2.push(`the next tap asked ${again.asked} time(s), not once`);
  if (!again.rows.some((r) => r.key === key)) p2.push('the clip asked again was not kept');
  if (again.note && /Could not play|再生できませんでした/u.test(again.note)) p2.push(`the line stayed after the voice answered: ${again.note}`);
  report('corrupt: a kept clip that will not play says so, leaves the device, and the next tap asks once and plays', p2, { failed, again });
  // empty
  await setBytes(key, 'empty');
  await box();
  const n5 = s.fake.speaks().length;
  const q5 = (await look()).plays;
  await tapVoice(2500);
  const empty = { asked: s.fake.speaks().length - n5, ...(await look()) };
  const p3 = [];
  if (empty.asked !== 1) p3.push(`a zero-byte kept clip: the tap asked ${empty.asked} time(s)`);
  if (empty.plays <= q5) p3.push('nothing played');
  if (/play|再生/u.test(empty.note)) p3.push(`a line: ${empty.note}`);
  report('empty: a zero-byte kept clip is a miss: one request, and it plays', p3, { empty });
  // blocked: the browser refuses the next play (NotAllowedError), as a play without a tap is refused: the clip stays kept
  await box();
  await page.evaluate(() => {
    const media = HTMLMediaElement.prototype, play = media.play;
    // the first play of the voice's element after a load is the silence that primes it (inside the tap); the second is the clip
    let count = 0;
    media.play = function () {
      if (this.matches?.('audio[data-speak-audio]') && String(this.src).startsWith('blob:')) { count += 1; if (count === 2) return Promise.reject(new DOMException('refused', 'NotAllowedError')); }
      return play.call(this);
    };
  });
  const n6 = s.fake.speaks().length;
  await tapVoice(2000);
  const blocked = { asked: s.fake.speaks().length - n6, rows: await rows(), ...(await look()) };
  const n7 = s.fake.speaks().length, q7 = blocked.plays;
  await tapVoice(2000);
  const next = { asked: s.fake.speaks().length - n7, plays: (await look()).plays - q7 };
  const p4 = [];
  if (!blocked.rows.some((r) => r.key === key)) p4.push('a play the browser refused dropped the kept clip');
  if (blocked.asked) p4.push(`the refused play asked ${blocked.asked} time(s)`);
  if (next.asked || next.plays < 1) p4.push(`the next tap: ${JSON.stringify(next)}`);
  report('blocked: a play the browser refuses keeps the clip; the next tap plays it with no request', p4, { blocked, next });
} catch (error) {
  report('the run', [String(error?.message || error).split('\n')[0].slice(0, 240)], null);
} finally {
  await s.close(); server.close();
  console.log(`${results.filter(Boolean).length} of ${results.length} pass (${ENGINE}-${WIDTH})`);
  process.exit(results.every(Boolean) ? 0 : 1);
}
