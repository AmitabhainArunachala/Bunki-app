/** Re-check of the fix round (349769763): on a question face the ear takes only its own gesture; a plain click, a tap and a key
 * stay the card's own. Measures, on a kanji-only practice block (a face that turns on any click), with no ear voice going:
 * a plain click (or a tap) on the closed face of 一 and on the open printed word of 週, Space on each, and an Option-click
 * on each. Muted, headless, loopback, the silent stand-in. Run it on two sites to compare.
 *   node prototypes/corridor/tools/review-all/plain-acts.mjs --site <built site> [--engine chromium|webkit] [--width 1728|390]
 *        [--port 19588]
 * Prints one JSON line: for each face and act, whether the card turned over and what was sent. */
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const SITE = arg('--site', '');
const ENGINE = arg('--engine', 'chromium');
const WIDTH = Number(arg('--width', '1728'));
const PORT = Number(arg('--port', '19588'));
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
const { open } = await import('../review-ear/lib.mjs');
const s = await open({ engine: ENGINE, width: WIDTH, voicePort: PORT + 1, clipSeconds: () => 0.6 });
const out = { engine: ENGINE, width: WIDTH, site: SITE.split('/').pop(), rows: [] };
try {
  await s.page.evaluate(async () => { const m = await import('/corridor.js'); m.setWordPref(m.WORD_VOICE_KEY, 'wordVoice', m.WORD_VOICE, 'off'); });
  await s.ready(); await s.press('#home-review').catch(() => {}); await s.page.locator('#tab-learn').waitFor(); await s.press('#tab-learn'); await s.sleep(1200);
  const mode = s.page.locator('.focus-mode', { hasText: /Kanji only|漢字だけ/ }).first();
  await mode.scrollIntoViewIfNeeded(); await s.press(mode); await s.sleep(400);
  const start = s.page.locator('.focus-start').first(); await start.scrollIntoViewIfNeeded(); await s.press(start); await s.sleep(1500);
  const stage = (kind) => s.page.evaluate(async (kind) => {
    const m = await import('/corridor.js'); const rv = m.S.review;
    const readingsOf = (it) => { const d = m.kanjiDisplayRecord(it.id) || m.retainedKanjiRecord(it.id); return { state: d?.readingsState || null, all: [...new Set([...(d?.on || []), ...(d?.kun || [])])] }; };
    const item = (m.S.focus?.pool || []).find((it) => { if (it.t !== 'kanji') return false; const r = readingsOf(it); const one = r.state === 'complete' && r.all.length === 1; return kind === 'one' ? one : r.all.length > 1; });
    rv.queue[rv.ix] = item; rv.revealed = false; rv.declared = null; m.render();
    await new Promise((r) => setTimeout(r, 500));
    document.activeElement?.blur?.();
    const f = document.querySelector('.review-face .review-front').getBoundingClientRect();
    return { card: item.label, x: f.left + f.width / 2, y: f.top + f.height / 2 };
  }, kind);
  const revealed = () => s.page.evaluate(async () => { const m = await import('/corridor.js'); return !!m.S.review?.revealed; });
  for (const kind of ['several', 'one']) {
    for (const act of ['plain', 'space', 'option']) {
      if (act === 'option' && s.phone) continue;
      const at = await stage(kind);
      const n = s.fake.speaks().length;
      if (act === 'plain') { if (s.phone) await s.page.touchscreen.tap(at.x, at.y); else await s.page.mouse.click(at.x, at.y); }
      if (act === 'space') await s.page.keyboard.press('Space');
      if (act === 'option') { await s.page.keyboard.down('Alt'); await s.page.mouse.click(at.x, at.y); await s.page.keyboard.up('Alt'); }
      await s.sleep(1300);
      out.rows.push({ card: at.card, act: act === 'plain' && s.phone ? 'tap' : act, turned: await revealed(), sent: s.fake.speaks().slice(n).map((r) => r.text) });
    }
  }
} catch (error) { out.error = String(error?.message || error).split('\n')[0].slice(0, 240); }
finally { console.log(JSON.stringify(out)); await s.close(); server.close(); process.exit(0); }
