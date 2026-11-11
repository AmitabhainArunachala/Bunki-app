/** Re-check of the speech lane's one head after its fix round (349769763): the lead's ruling "on a card's question face the
 * only voice is the card's own control", swept over every point and every selection act on every question face this harness
 * can stage. Muted and headless, loopback only, the repository's silent stand-in voice server; no sound, no real voice
 * server, no token or pairing code.
 *
 *   node prototypes/corridor/tools/review-all/question-face-sweep.mjs --site <built site> [--engine chromium|webkit]
 *        [--width 1728|390] [--port 19586] [--only cloze,several,one,deck-read,deck-self,deck-choice]
 *
 * Faces: a review word asked blanked in its saved sentence (cloze); a kanji with several readings and one with one reading,
 * face-down in the kanji-only practice block (several, one); the deck's recall, 穴埋め and 4択 faces (deck-read, deck-self,
 * deck-choice). Acts on each face:
 *   the Mac   Option-click on the centre of every character the face shows (and on every button in it), one by one;
 *             a double-click on a word; select-all from the keyboard; a caret put in the face and Shift+ArrowRight x6;
 *   the phone a selection of every text node of the face, the whole face, from the app's bar into the face, and select-all.
 * After every selection the 読む chip's decision is read; a chip that stands is clicked, so what it would send is seen.
 * PASS when nothing is sent but the face's own control's text (and that only from its asked word), no chip ever stands,
 * nothing plays but that, and no act turned the card over or graded it. */
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const SITE = arg('--site', '');
const ENGINE = arg('--engine', 'chromium');
const WIDTH = Number(arg('--width', '1728'));
const PORT = Number(arg('--port', '19586'));
const ONLY = new Set(arg('--only', 'cloze,several,one,deck-read,deck-self,deck-choice').split(','));
if (!SITE) { console.error('usage: question-face-sweep.mjs --site <built site>'); process.exit(2); }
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
const results = [];
const report = (name, problems, detail) => { results.push({ name, pass: !problems.length }); console.log(JSON.stringify({ case: name, engine: ENGINE, width: WIDTH, pass: !problems.length, problems, detail })); };

async function session() {
  const s = await open({ engine: ENGINE, width: WIDTH, voicePort: PORT + 1, clipSeconds: () => 0.8 });
  await s.context.addInitScript(() => { window.__clips = 0; document.addEventListener('playing', (e) => { const a = e.target; if (a?.matches?.('audio[data-speak-audio]') && a.duration > 0.2) window.__clips += 1; }, true); });
  await s.page.evaluate(async () => { const m = await import('/corridor.js'); m.setWordPref(m.WORD_VOICE_KEY, 'wordVoice', m.WORD_VOICE, 'off'); });
  s.plays = () => s.page.evaluate(() => window.__clips || 0);
  return s;
}
const toLearn = async (s) => { await s.ready(); await s.press('#home-review').catch(() => {}); await s.page.locator('#tab-learn').waitFor(); await s.press('#tab-learn'); await s.sleep(1200); };

/** The face's state: question side, nothing graded. */
const state = (s, faceSel) => s.page.evaluate(async (faceSel) => {
  const m = await import('/corridor.js');
  const deck = faceSel === '#kp-card';
  return deck ? { question: !document.querySelector('#kp-card .kp-answer') && !document.querySelector('.kp-verdict'), card: document.querySelector('#kp-card')?.dataset.card || null }
    : { question: !m.S.review?.revealed && !document.querySelector('.grade-row'), card: m.S.review?.queue?.[m.S.review.ix]?.label || null, ix: m.S.review?.ix ?? null };
}, faceSel);
/** Every point to Option-click on the face: the centre of every character it shows, and of every button in it. */
const points = (s, faceSel) => s.page.evaluate((faceSel) => {
  const face = document.querySelector(faceSel);
  if (!face) return [];
  const out = [];
  const walker = document.createTreeWalker(face, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!/\S/u.test(n.nodeValue) || n.parentElement?.closest('rt, [data-ear-own]')) continue;
    const target = !!n.parentElement?.closest('#card-say-front, #kp-listen-front, .review-front, .kp-sentence .kp-target');
    for (let i = 0; i < n.nodeValue.length; i += 1) {
      if (!/\S/u.test(n.nodeValue[i])) continue;
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
      const b = [...r.getClientRects()].find((x) => x.width && x.height);
      if (!b || b.bottom < 0 || b.top > innerHeight) continue;
      out.push({ x: b.left + b.width / 2, y: b.top + b.height / 2, ch: n.nodeValue[i], target });
    }
  }
  for (const btn of face.querySelectorAll('button')) {
    const b = btn.getBoundingClientRect();
    if (b.width && b.height) out.push({ x: b.left + b.width / 2, y: b.top + b.height / 2, ch: `[${btn.id || btn.className}]`, target: ['card-say-front', 'kp-listen-front'].includes(btn.id) });
  }
  // every point of the asked word, then the others up to 90
  return [...out.filter((p) => p.target), ...out.filter((p) => !p.target).slice(0, 90)];
}, faceSel);
/** A selection made by script; then the chip's decision; a standing chip is clicked. */
async function selectBy(s, how, faceSel) {
  const made = await s.page.evaluate(({ how, faceSel }) => {
    const face = document.querySelector(faceSel);
    const sel = getSelection(); sel.removeAllRanges();
    if (how === 'all') { sel.selectAllChildren(document.body); return 'all'; }
    const texts = [];
    const walker = document.createTreeWalker(face, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(n.nodeValue)) texts.push(n);
    if (!texts.length) return null;
    const r = document.createRange();
    if (how === 'face') { r.selectNodeContents(face); }
    else if (how === 'bar') {
      // from the app's own bar (or the first visible text above the face) into the face's first Japanese
      const bar = document.querySelector('#app > .chrome, .chrome, header') || document.body.firstElementChild;
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let start = null;
      for (let n = w.nextNode(); n; n = w.nextNode()) { if (face.contains(n)) break; if (/\S/u.test(n.nodeValue) && (bar?.contains(n) || !start)) start = n; }
      if (!start) return null;
      r.setStart(start, 0); r.setEnd(texts[0], Math.min(texts[0].nodeValue.length, 2));
    } else { const n = texts[Number(how)]; if (!n) return null; r.selectNodeContents(n); }
    sel.addRange(r);
    return r.toString().replace(/\s+/gu, ' ').slice(0, 30);
  }, { how, faceSel });
  await s.sleep(500);
  return made;
}
async function chipThen(s) {
  const chip = await s.page.locator('.ear-chip').isVisible().catch(() => false);
  if (chip) { await s.page.locator('.ear-chip').dispatchEvent('click', { detail: 1 }); await s.sleep(1200); }
  await s.page.evaluate(() => getSelection().removeAllRanges());
  await s.sleep(200);
  return chip;
}

async function sweep(s, name, faceSel, { control = null } = {}) {
  const problems = [];
  const before = await state(s, faceSel);
  if (!before.card) problems.push(`no card on ${faceSel}`);
  const n0 = s.fake.speaks().length, q0 = await s.plays();
  const fromTarget = [];
  let targetPlays = 0;
  const log = [];
  if (!s.phone) {
    const pts = await points(s, faceSel);
    // the asked word last, so a clip it starts cannot be counted against another point
    pts.sort((a, b) => Number(a.target) - Number(b.target));
    for (const p of pts) {
      const n = s.fake.speaks().length, q = await s.plays();
      await s.page.keyboard.down('Alt'); await s.page.mouse.click(p.x, p.y); await s.page.keyboard.up('Alt');
      await s.sleep(p.target ? 900 : 120);
      const sent = s.fake.speaks().slice(n).map((r) => r.text);
      const played = (await s.plays()) - q;
      if ((sent.length || played) && !p.target) problems.push(`Option-click on ${p.ch} (not the asked word) sent ${JSON.stringify(sent)}, played ${played}`);
      if (p.target) { fromTarget.push(...sent); targetPlays += played; }
      const st = await state(s, faceSel);
      if (!st.question || st.card !== before.card) { problems.push(`Option-click on ${p.ch} left the question side (${JSON.stringify(st)})`); break; }
    }
    log.push(`option-clicks ${pts.length}`);
    // a double-click on a word (the face's first Japanese character), select-all, Shift+ArrowRight from a caret
    const first = pts.find((p) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(p.ch));
    if (first && faceSel === '#kp-card' && first.x >= WIDTH / 2) log.push('double-click skipped (right half turns the deck card)');
    else if (first && faceSel !== '.review-face') {
      await s.page.mouse.dblclick(first.x, first.y); await s.sleep(500);
      const chip = await chipThen(s);
      if (chip) problems.push('a double-click on a word of the face brought the 読む chip');
      log.push(`dblclick chip=${chip}`);
    }
    await s.page.keyboard.press(process.platform === 'darwin' && ENGINE === 'webkit' ? 'Meta+a' : 'ControlOrMeta+a'); await s.sleep(500);
    const allSel = await s.page.evaluate(() => getSelection().toString().length);
    const chipAll = await chipThen(s);
    if (chipAll) problems.push('select-all from the keyboard brought the 読む chip');
    log.push(`select-all chars=${allSel} chip=${chipAll}`);
    const caret = await s.page.evaluate((faceSel) => {
      const face = document.querySelector(faceSel);
      const w = document.createTreeWalker(face, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(n.nodeValue)) { getSelection().collapse(n, 0); return true; }
      return false;
    }, faceSel);
    if (caret) {
      for (let i = 0; i < 6; i += 1) await s.page.keyboard.press('Shift+ArrowRight');
      await s.sleep(500);
      let kbText = await s.page.evaluate(() => getSelection().toString());
      // where the keys did not extend it (focus on a control), the selection is extended as Shift+ArrowRight does
      if (!kbText) {
        kbText = await s.page.evaluate(() => { const g = getSelection(); for (let i = 0; i < 6; i += 1) g.modify('extend', 'forward', 'character'); return `modify:${g.toString()}`; });
        await s.sleep(500);
      }
      const chipKb = await chipThen(s);
      if (chipKb) problems.push(`a keyboard selection (${kbText}) brought the 読む chip`);
      log.push(`shift-arrow "${kbText}" chip=${chipKb}`);
    }
  }
  // selections (every width): each text node of the face, the whole face, from the bar into the face, select-all
  const count = await s.page.evaluate((faceSel) => { const face = document.querySelector(faceSel); let c = 0; const w = document.createTreeWalker(face, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(n.nodeValue)) c += 1; return c; }, faceSel);
  let chips = 0, tried = 0;
  for (const how of [...Array.from({ length: Math.min(count, 25) }, (_, i) => String(i)), 'face', 'bar', 'all']) {
    const made = await selectBy(s, how, faceSel);
    if (made === null) continue;
    tried += 1;
    const n = s.fake.speaks().length;
    const chip = await chipThen(s);
    if (chip) { chips += 1; problems.push(`the 読む chip stood for a selection (${how}: "${made}") and sent ${JSON.stringify(s.fake.speaks().slice(n).map((r) => r.text))}`); }
  }
  log.push(`selections ${tried}, chips ${chips}`);
  await s.sleep(800);
  const sent = s.fake.speaks().slice(n0).map((r) => r.text);
  const other = sent.filter((t) => !(control && t === control));
  if (other.length) problems.push(`sent beyond the control's own text: ${JSON.stringify(other)}`);
  if (!control && sent.length) problems.push(`sent on a face with no control: ${JSON.stringify(sent)}`);
  if (fromTarget.some((t) => t !== control)) problems.push(`the asked word said ${JSON.stringify(fromTarget)}, not the control's ${control}`);
  // positive control: the asked word speaks (a request, or the control's clip already kept: a play with no request)
  if (control && !s.phone && !fromTarget.length && !targetPlays) problems.push('Option-click on the asked word said nothing (the control\'s text was expected: positive control)');
  const after = await state(s, faceSel);
  if (!after.question) problems.push('the card left its question side');
  report(`${name}: every Option-click point and every selection on the question face`, problems, { card: before.card, control, sent, plays: (await s.plays()) - q0, log });
}

const cases = {
  async cloze() {
    const s = await session();
    try {
      await openArticle(s, { start: false });
      const token = s.page.locator('.reader .tok.content').nth(2);
      for (let i = 0; i < 4 && !(await s.page.locator('#mini').isVisible().catch(() => false)); i += 1) { await s.press(token); await s.sleep(700); }
      await s.press('#mini-take'); await s.page.locator('#mini-review').waitFor(); await s.press('#mini-review'); await s.sleep(900);
      await s.ready(); await s.press('#home-review').catch(() => {}); await s.page.locator('#tab-today').waitFor(); await s.press('#tab-today'); await s.sleep(1000);
      await s.press('#review-start'); await s.page.locator('.review-face').first().waitFor(); await s.sleep(2500);
      const blank = await s.page.evaluate(() => !!document.querySelector('.review-face .review-cloze'));
      if (!blank) report('cloze: the saved word is asked blanked', ['not blanked: nothing to check'], null);
      else await sweep(s, 'cloze (review, a word blanked in its sentence)', '.review-face');
    } finally { await s.close(); }
  },
  async several() { await block('several'); },
  async one() { await block('one'); },
  async 'deck-read'() { await deck('read'); },
  async 'deck-self'() { await deck('self'); },
  async 'deck-choice'() { await deck('choice'); },
};
async function block(kind) {
  const s = await session();
  try {
    await toLearn(s);
    const mode = s.page.locator('.focus-mode', { hasText: /Kanji only|漢字だけ/ }).first();
    await mode.scrollIntoViewIfNeeded(); await s.press(mode); await s.sleep(400);
    const start = s.page.locator('.focus-start').first(); await start.scrollIntoViewIfNeeded(); await s.press(start); await s.sleep(1500);
    const shown = await s.page.evaluate(async (kind) => {
      const m = await import('/corridor.js');
      const rv = m.S.review;
      const readingsOf = (it) => { const d = m.kanjiDisplayRecord(it.id) || m.retainedKanjiRecord(it.id); return { state: d?.readingsState || null, all: [...new Set([...(d?.on || []), ...(d?.kun || [])])] }; };
      const item = (m.S.focus?.pool || []).find((it) => { if (it.t !== 'kanji') return false; const r = readingsOf(it);
        const one = r.state === 'complete' && r.all.length === 1 && /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(r.all[0]);
        return kind === 'one' ? one : r.all.length > 1; });
      if (!rv || !item) return null;
      rv.queue[rv.ix] = item; rv.revealed = false; rv.declared = null; m.render();
      await new Promise((r) => setTimeout(r, 500));
      return { card: item.label, control: document.getElementById('card-say-front')?.dataset.voiceText || null };
    }, kind);
    if (!shown) { report(`${kind}: staged`, ['no such kanji in the block'], null); return; }
    await sweep(s, `${kind} (practice block, ${shown.card})`, '.review-face', { control: shown.control });
  } finally { await s.close(); }
}
async function deck(mode) {
  const s = await session();
  try {
    await s.page.evaluate((mode) => { for (const id of ['n2', 'n1', 'kotoba-master', 'kotoba-mcd', 'kotoba-mine', 'context-dense', 'senmon', 'personal']) { if (mode === 'read') localStorage.removeItem(`bunki-cloze:prefs:v3:${id}`); else localStorage.setItem(`bunki-cloze:prefs:v3:${id}`, JSON.stringify({ mode })); } }, mode);
    await toLearn(s);
    await s.press('.learn-go-deck'); await s.page.locator('#kp-card').waitFor(); await s.sleep(3500);
    const control = await s.page.evaluate(() => !!document.getElementById('kp-listen-front'));
    // the control's own text, heard once by a tap on it (its clip is then kept: the ear's asked word must say the same)
    let says = null;
    if (control) {
      const n = s.fake.speaks().length;
      await s.page.locator('#kp-listen-front').click(); await s.sleep(1500);
      says = s.fake.speaks().slice(n).map((r) => r.text)[0] || null;
      await s.page.locator('#kp-listen-front').click().catch(() => {}); await s.sleep(300);
    }
    await sweep(s, `deck ${mode}`, '#kp-card', { control: says });
  } finally { await s.close(); }
}

try {
  for (const [name, run] of Object.entries(cases)) {
    if (!ONLY.has(name)) continue;
    try { await run(); } catch (error) { report(`${name}: the run`, [String(error?.message || error).split('\n')[0].slice(0, 240)], null); }
  }
} finally {
  server.close();
  console.log(`${results.filter((r) => r.pass).length} of ${results.length} pass (${ENGINE}-${WIDTH})`);
  process.exit(results.every((r) => r.pass) ? 0 : 1);
}
