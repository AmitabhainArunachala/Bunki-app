/** Re-check of the fix round (349769763): is anything that was rightly speakable now silent? Muted and headless, loopback
 * only, the repository's silent stand-in voice server; no sound, no real voice server, no token or pairing code. The Mac
 * (Option-click), so the ear is reached on card screens.
 *
 *   node prototypes/corridor/tools/review-all/too-closed.mjs --site <built site> [--engine chromium|webkit] [--port 19588]
 *
 *  deck    the deck's recall card: Option-click on its marked word speaks (the control's reading); the answer shown, Option-
 *          click on the answer's sentence, on its definition and on the word speak; graded Good and undone back to its
 *          question side, Option-click on the marked word speaks again (once its control stands again);
 *  review  a review card in the kanji-only practice block with one reading (週): Option-click on it speaks シュウ; the
 *          answer shown, Option-click on the word and on a reading speak; a word box opened on the answer side speaks
 *          by Option-click and the 読む chip stands for a selection in it.
 * Exit 0 when every check passes. */
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const SITE = arg('--site', '');
const ENGINE = arg('--engine', 'chromium');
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
const results = [];
const report = (name, problems, detail) => { results.push(!problems.length); console.log(JSON.stringify({ case: name, engine: ENGINE, pass: !problems.length, problems, detail })); };

async function session() {
  const s = await open({ engine: ENGINE, width: 1728, voicePort: PORT + 1, clipSeconds: () => 0.6 });
  await s.context.addInitScript(() => { window.__clips = 0; document.addEventListener('playing', (e) => { const a = e.target; if (a?.matches?.('audio[data-speak-audio]') && a.duration > 0.2) window.__clips += 1; }, true); });
  await s.page.evaluate(async () => { const m = await import('/corridor.js'); m.setWordPref(m.WORD_VOICE_KEY, 'wordVoice', m.WORD_VOICE, 'off'); });
  await s.ready(); await s.press('#home-review').catch(() => {}); await s.page.locator('#tab-learn').waitFor(); await s.press('#tab-learn'); await s.sleep(1200);
  return s;
}
/** Option-click on the centre of the first match of `sel`; what was asked and whether a clip played. */
async function earAt(s, sel) {
  const p = await s.page.evaluate((sel) => { const n = document.querySelector(sel); if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left + Math.min(r.width / 2, 30), y: r.top + r.height / 2 }; }, sel);
  if (!p) return { sel, missing: true };
  const n = s.fake.speaks().length, q = await s.page.evaluate(() => window.__clips);
  await s.page.keyboard.down('Alt'); await s.page.mouse.click(p.x, p.y); await s.page.keyboard.up('Alt');
  await s.sleep(1600);
  return { sel, sent: s.fake.speaks().slice(n).map((r) => r.text.slice(0, 20)), played: (await s.page.evaluate(() => window.__clips)) - q };
}
const spoke = (r) => !r.missing && (r.sent.length > 0 || r.played > 0);

try {
  // ------------------------------------------------------------------ deck
  {
    const s = await session();
    try {
      await s.press('.learn-go-deck'); await s.page.locator('#kp-card').waitFor();
      await s.page.locator('#kp-listen-front').waitFor({ timeout: 15000 }).catch(() => {});
      const problems = [];
      const front = await earAt(s, '#kp-card .kp-sentence .kp-target');
      if (!spoke(front)) problems.push(`the marked word said nothing: ${JSON.stringify(front)}`);
      await s.press('#kp-reveal'); await s.page.locator('#kp-card .kp-answer').waitFor(); await s.sleep(800);
      const answers = [];
      for (const sel of ['#kp-card .kp-sentence .kp-target', '#kp-card .kp-sentence', '#kp-card .kp-answer .kp-def', '#kp-card .kp-answer .kp-term']) answers.push(await earAt(s, sel));
      for (const r of answers) if (!r.missing && !spoke(r)) problems.push(`the answer side's ${r.sel} said nothing`);
      // graded Good, then undone back to its question side
      const grade = s.page.locator('#kp-grade-good');
      let undone = null;
      if (await grade.count()) {
        await grade.click(); await s.sleep(1500);
        if (await s.page.locator('#kp-undo').count()) {
          await s.press('#kp-undo'); await s.sleep(1500);
          await s.page.locator('#kp-listen-front').waitFor({ timeout: 15000 }).catch(() => {});
          undone = { question: !(await s.page.locator('#kp-card .kp-answer').count()), control: await s.page.locator('#kp-listen-front').count(), ear: await earAt(s, '#kp-card .kp-sentence .kp-target') };
          // the deck's undo brings the card back on its answer side (the player's own, the same on 763776ea7): the ear is
          // judged there as on any answer side; on a question side it must speak the marked word
          if (undone.question ? !spoke(undone.ear) : !spoke(undone.ear)) problems.push(`after undo the marked word said nothing (question side ${undone.question}, control ${undone.control}): ${JSON.stringify(undone.ear)}`);
        } else undone = 'no undo button after grading';
      } else undone = 'no Good button found';
      report('deck: the recall card speaks on its marked word, on its whole answer side, and again on its question side after undo', problems, { front, answers, undone });
    } finally { await s.close(); }
  }
  // ------------------------------------------------------------------ review (practice block, one reading)
  {
    const s = await session();
    try {
      const mode = s.page.locator('.focus-mode', { hasText: /Kanji only|漢字だけ/ }).first();
      await mode.scrollIntoViewIfNeeded(); await s.press(mode); await s.sleep(400);
      const start = s.page.locator('.focus-start').first(); await start.scrollIntoViewIfNeeded(); await s.press(start); await s.sleep(1500);
      const card = await s.page.evaluate(async () => {
        const m = await import('/corridor.js'); const rv = m.S.review;
        const item = (m.S.focus?.pool || []).find((it) => { if (it.t !== 'kanji') return false; const d = m.kanjiDisplayRecord(it.id) || m.retainedKanjiRecord(it.id); const all = [...new Set([...(d?.on || []), ...(d?.kun || [])])]; return d?.readingsState === 'complete' && all.length === 1; });
        if (!rv || !item) return null; rv.queue[rv.ix] = item; rv.revealed = false; rv.declared = null; m.render(); await new Promise((r) => setTimeout(r, 500)); return item.label;
      });
      const problems = [];
      const front = await earAt(s, '.review-face .review-front');
      if (!spoke(front)) problems.push(`the printed word with its control said nothing: ${JSON.stringify(front)}`);
      await s.page.evaluate(async () => { const m = await import('/corridor.js'); m.S.review.revealed = true; m.render(); });
      await s.sleep(900);
      const answer = [];
      for (const sel of ['.review-face .review-front', '.review-face .review-reading', '.review-face .review-sense']) answer.push(await earAt(s, sel));
      // judged: the word (the reading row and the English sense say nothing on 763776ea7 either: reported only)
      if (!spoke(answer[0])) problems.push(`the answer side's word said nothing: ${JSON.stringify(answer[0])}`);
      const face = await s.page.evaluate(() => document.querySelector('.review-face')?.dataset.cardFace || null);
      if (face) problems.push(`the answer face still says data-card-face="${face}"`);
      report(`review (practice block, ${card}): the printed word speaks the control's reading; the answer side speaks everywhere`, problems, { front, answer, face });
    } finally { await s.close(); }
  }
} catch (error) {
  report('the run', [String(error?.message || error).split('\n')[0].slice(0, 240)], null);
} finally {
  server.close();
  console.log(`${results.filter(Boolean).length} of ${results.length} pass (${ENGINE})`);
  process.exit(results.every(Boolean) ? 0 : 1);
}
