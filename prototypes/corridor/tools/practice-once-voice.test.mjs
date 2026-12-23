/* global URL, document, localStorage, window */
// Row 85 — Practice-once sentence speaker:
// 1. Q10 rule: before Show answer, ZERO speaker button, ZERO automatic speech,
//    and a tap or a selection cannot speak inside the unrevealed Practice-once dialog.
// 2. Approved-source playback: after Show answer on a bundled passage sentence,
//    the quiet speaker mounts and plays through the existing voice seam on tap
//    (verified end-to-end against the repository's offline fake voice server),
//    with ZERO FSRS/review/permit mutations, and stops immediately on close.
// 3. Explicit unavailable state: unsupported text (unapproved source, blanked
//    cloze text, non-Japanese text) shows a disabled speaker + plain-language
//    status message in both EN and JA and triggers ZERO voice requests.
// 4. Anti-tamper: mutating the revealed sentence DOM and clicking synchronously
//    refuses speech, transitions to unavailable, and triggers ZERO requests.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';
import { startFakeVoiceServer } from './fake-voice-server.mjs';
import { buildCorridorModules } from '../../../scripts/build-reading-module.mjs';

const CORRIDOR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(CORRIDOR, '../..');
const { chromium } = createRequire(join(CORRIDOR, '../../package.json'))('playwright-core');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

const ARTICLE = 'wikinews:1403';
const WORD = '開催';

let server;
let base;
let fake;
let browser;
let pairedContext;

before(async () => {
  const compiled = new Map(buildCorridorModules(REPO).map((m) => [m.path, m.bytes]));
  server = createServer((request, response) => {
    const rawPath = decodeURIComponent((request.url || '/').split('?')[0]);
    const rel = rawPath === '/' ? 'index.html' : rawPath.replace(/^\/+/, '');
    if (compiled.has(rel)) {
      response.writeHead(200, { 'content-type': MIME['.mjs'], 'cache-control': 'no-store' });
      response.end(compiled.get(rel));
      return;
    }
    const file = resolve(CORRIDOR, rel);
    if (!file.startsWith(CORRIDOR) || !existsSync(file) || statSync(file).isDirectory()) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    response.end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}/`;
  fake = await startFakeVoiceServer({ origins: [base.slice(0, -1)], missesPerMinute: 100000 });
  browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });

  pairedContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: 'en-US',
    timezoneId: 'Asia/Tokyo',
    serviceWorkers: 'block',
  });
  await silenceBrowserAudio(pairedContext);
  await pairedContext.addInitScript(() => {
    if (globalThis.speechSynthesis) Object.getPrototypeOf(globalThis.speechSynthesis).speak = function () {};
    window.__PRACTICE_AUDIO_PLAYS__ = 0;
    document.addEventListener(
      'playing',
      (event) => {
        if (event.target?.matches?.('audio[data-speak-audio]') && event.target.duration > 0.2) {
          window.__PRACTICE_AUDIO_PLAYS__ += 1;
        }
      },
      true,
    );
    try {
      localStorage.setItem('kairo-voice-by-itself-v2', 'off');
      localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
    } catch { /* ignore */ }
  });
  await pairedContext.route('**/*', (route) =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
  );

  // Pair once via Settings against the local stand-in server (nothing leaves 127.0.0.1)
  const pairPage = await pairedContext.newPage();
  pairPage.setDefaultTimeout(20000);
  await pairPage.goto(`${base}?ui=bi&room=me`, { waitUntil: 'load' });
  await pairPage.waitForFunction(() => document.body.dataset.ready === '1' && !!document.getElementById('read-selection-style'), null, { timeout: 30000 });
  await pairPage.locator('#me-settings').click();
  await pairPage.locator('#voice-connect').click();
  await pairPage.locator('#voice-pair-learner').fill(
    `Bunki voice code: ${fake.issue({ learner: 'practice-test' })} (10 minutes) · learner: practice-test · server: ${fake.origin}`,
  );
  await pairPage.locator('#voice-pair-submit').click();
  await pairPage.waitForFunction(
    () => document.getElementById('settings-voice-server')?.dataset.paired === 'true',
    null,
    { timeout: 30000 },
  );
  await pairPage.close();
});

after(async () => {
  await pairedContext?.close().catch(() => {});
  await browser?.close().catch(() => {});
  await fake?.close().catch(() => {});
  await new Promise((done) => server?.close(done) ?? done());
});

async function openWordSheet({ lang = 'bi', query = `?read=${ARTICLE}&word=${encodeURIComponent(WORD)}` } = {}) {
  const page = await pairedContext.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err.message || err)));
  const qs = `${query}&ui=${lang === 'ja' ? 'ja' : 'bi'}`;
  await page.goto(base + qs, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.ready === '1' && !!document.getElementById('read-selection-style'), null, { timeout: 30000 });
  await page.locator('#sheet[data-node^="word:"]').waitFor();
  await page.locator('[data-practice-once="true"]').waitFor({ timeout: 15000 });
  await page.waitForTimeout(250);
  return { page, errors };
}

test('Practice once enforces Q10 pre-reveal lock, plays approved bundled sentence post-reveal, and adds zero FSRS credit', async () => {
  const { page, errors } = await openWordSheet({ lang: 'bi' });
  try {
    const speaksStart = fake.speaks().length;
    const stateBefore = await page.evaluate(() => ({
      corridor: window.__BUNKI_STUDY_BRIDGE__?.readCorridorState?.() || null,
      fsrs: window.__BUNKI_STUDY_BRIDGE__?.getBridge?.()?.getFsrsProjection?.() || null,
    }));

    await page.locator('[data-practice-once="true"]').click();
    await page.locator('[data-practice-once-modal="true"]').waitFor();
    await page.waitForTimeout(200);

    // 1. Pre-reveal Q10 invariant: no speaker, withheld attribute set, zero voice calls
    const preReveal = await page.evaluate(() => {
      const modal = document.querySelector('[data-practice-once-modal="true"]');
      const sent = modal?.querySelector('.ws-practice-once-sentence');
      const answer = modal?.querySelector('[data-practice-once-answer="true"]');
      const speakers = [...(modal?.querySelectorAll('.voice-say, [data-voice-say]') || [])].filter(
        (el) => !el.hidden && el.getBoundingClientRect().width > 0,
      );
      return {
        revealedAttr: modal?.dataset?.practiceOnceRevealed || null,
        clozeWithheld: sent?.dataset?.clozeWithheld || null,
        answerHidden: Boolean(answer?.hidden),
        visibleSpeakerCount: speakers.length,
        sentenceText: (sent?.textContent || '').trim(),
      };
    });
    assert.equal(preReveal.answerHidden, true, 'answer is hidden before reveal');
    assert.equal(preReveal.revealedAttr, 'false', 'modal marks unrevealed before Show answer');
    assert.equal(preReveal.clozeWithheld, '1', 'sentence marks clozeWithheld before Show answer');
    assert.equal(preReveal.visibleSpeakerCount, 0, 'no speaker button before Show answer');
    assert.equal(fake.speaks().length, speaksStart, 'zero voice requests before Show answer');
    assert.ok(preReveal.sentenceText.length > 0, 'practice sentence rendered');

    // 2. A tap on the unrevealed sentence says nothing, and selecting it offers no Listen button (Q10!)
    await page.locator('.ws-practice-once-sentence').click();
    await page.evaluate(() => getSelection().selectAllChildren(document.querySelector('.ws-practice-once-sentence')));
    await page.waitForTimeout(400);
    assert.equal(await page.locator('.read-selection:visible').count(), 0, 'no Listen button on an unrevealed sentence');
    await page.evaluate(() => getSelection().removeAllRanges());
    assert.equal(fake.speaks().length, speaksStart, 'the unrevealed Practice-once sentence stays silent');

    // 3. Reveal answer -> speaker appears for approved bundled sentence, still zero auto-speak
    await page.locator('[data-practice-once-reveal="true"]').click();
    await page.locator('[data-practice-once-modal="true"] [data-voice-say="practice-once"]').waitFor({ timeout: 5000 });
    await page.waitForTimeout(150);

    const postReveal = await page.evaluate(() => {
      const modal = document.querySelector('[data-practice-once-modal="true"]');
      const sent = modal?.querySelector('.ws-practice-once-sentence');
      const btn = modal?.querySelector('[data-voice-say="practice-once"]');
      const rect = btn?.getBoundingClientRect();
      return {
        revealedAttr: modal?.dataset?.practiceOnceRevealed || null,
        clozeWithheld: sent?.dataset?.clozeWithheld || null,
        disabled: Boolean(btn?.disabled),
        unavailable: btn?.dataset?.voiceUnavailable || null,
        ariaLabel: btn?.getAttribute('aria-label') || '',
        width: rect ? rect.width : 0,
        height: rect ? rect.height : 0,
      };
    });
    assert.equal(postReveal.revealedAttr, 'true', 'modal marks revealed');
    assert.equal(postReveal.clozeWithheld, null, 'clozeWithheld cleared after reveal');
    assert.equal(postReveal.disabled, false, 'speaker enabled for approved bundled sentence');
    assert.equal(postReveal.unavailable, null, 'speaker not marked unavailable for approved bundled sentence');
    assert.match(postReveal.ariaLabel, /Listen|聞く/u);
    assert.ok(postReveal.width >= 44 && postReveal.height >= 44, `44px tap target (${postReveal.width}x${postReveal.height})`);
    assert.equal(fake.speaks().length, speaksStart, 'zero automatic speech on reveal');

    // 4. Tap speaker -> plays exact revealed sentence via existing voice seam + audio plays
    const playsBefore = await page.evaluate(() => window.__PRACTICE_AUDIO_PLAYS__);
    await page.locator('[data-practice-once-modal="true"] [data-voice-say="practice-once"]').click();
    await page.waitForFunction(
      (prev) => window.__PRACTICE_AUDIO_PLAYS__ > prev,
      playsBefore,
      { timeout: 10000 },
    );
    const newSpeaks = fake.speaks().slice(speaksStart);
    assert.equal(newSpeaks.length, 1, 'exactly one voice request on tap');
    assert.equal(newSpeaks[0].status, 200, 'voice request succeeded');
    assert.equal(newSpeaks[0].text, preReveal.sentenceText, 'voice speaks the exact revealed sentence');
    assert.match(newSpeaks[0].voiceKey, /^(article|word):/u, `approved voice key (${newSpeaks[0].voiceKey})`);

    // 5. Close modal -> stops playback immediately and mutates zero FSRS/review credit
    await page.locator('[data-practice-once-return="true"]').click();
    await page.locator('[data-practice-once-modal="true"]').waitFor({ state: 'detached', timeout: 5000 });
    const audioPaused = await page.evaluate(() => {
      const audio = document.querySelector('audio[data-speak-audio]');
      return !audio || audio.paused || audio.ended;
    });
    assert.equal(audioPaused, true, 'closing Practice once stops active audio playback');

    const stateAfter = await page.evaluate(() => ({
      corridor: window.__BUNKI_STUDY_BRIDGE__?.readCorridorState?.() || null,
      fsrs: window.__BUNKI_STUDY_BRIDGE__?.getBridge?.()?.getFsrsProjection?.() || null,
    }));
    assert.deepEqual(stateAfter, stateBefore, 'Practice once + audio adds zero grading or FSRS credit');
    assert.deepEqual(errors, [], 'no page errors');
  } finally {
    await page.close();
  }
});

test('Practice once shows explicit unavailable state for unsupported text in EN and JA without calling voice', async () => {
  for (const lang of ['bi', 'ja']) {
    const { page, errors } = await openWordSheet({ lang });
    try {
      const cases = [
        { name: 'unapproved-source', surface: '会う', reading: 'あう', contextSentence: 'これは出典のない任意の文です。' },
        { name: 'blanked-cloze', surface: '開催', reading: 'かいさい', contextSentence: '大会が＿＿＿された。' },
        { name: 'non-japanese', surface: 'test', reading: '', contextSentence: 'Management and administration.' },
      ];
      for (const c of cases) {
        const speaksBefore = fake.speaks().length;
        await page.evaluate((payload) => {
          window.__BUNKI_STUDY_BRIDGE__.launchUngradedPracticeOnce(
            document.body,
            {
              surface: payload.surface,
              reading: payload.reading,
              gloss: 'gloss',
              contextSentence: payload.contextSentence,
            },
            { bi: () => document.body.classList.contains('ui-bi') },
          );
        }, c);
        await page.locator('[data-practice-once-modal="true"]').waitFor();
        await page.waitForTimeout(150);

        // Before reveal: zero speakers and zero calls
        const before = await page.evaluate(() => ({
          speakers: document.querySelectorAll('[data-practice-once-modal="true"] [data-voice-say="practice-once"]').length,
        }));
        assert.equal(before.speakers, 0, `${lang}/${c.name}: no speaker before reveal`);
        assert.equal(fake.speaks().length, speaksBefore, `${lang}/${c.name}: zero calls before reveal`);

        // Reveal -> explicit unavailable state
        await page.locator('[data-practice-once-reveal="true"]').click();
        await page.locator('[data-practice-once-modal="true"] [data-voice-say="practice-once"][data-voice-unavailable="true"]').waitFor({ timeout: 5000 });
        await page.waitForTimeout(150);

        const state = await page.evaluate(() => {
          const modal = document.querySelector('[data-practice-once-modal="true"]');
          const btn = modal?.querySelector('[data-voice-say="practice-once"]');
          const note = modal?.querySelector('[data-voice-unavailable-note="true"]');
          return {
            disabled: Boolean(btn?.disabled),
            ariaDisabled: btn?.getAttribute('aria-disabled'),
            unavailable: btn?.dataset?.voiceUnavailable,
            noteText: (note?.textContent || '').trim(),
            noteVisible: Boolean(note && note.getBoundingClientRect().width > 0),
          };
        });
        assert.equal(state.disabled, true, `${lang}/${c.name}: speaker disabled`);
        assert.equal(state.ariaDisabled, 'true', `${lang}/${c.name}: aria-disabled="true"`);
        assert.equal(state.unavailable, 'true', `${lang}/${c.name}: data-voice-unavailable="true"`);
        assert.equal(state.noteVisible, true, `${lang}/${c.name}: unavailable explanation visible`);
        assert.ok(state.noteText.length > 0, `${lang}/${c.name}: non-empty explanation`);
        if (lang === 'ja') {
          assert.match(state.noteText, /音声|日本語/u, `${lang}/${c.name}: Japanese explanation (${state.noteText})`);
        } else {
          assert.match(state.noteText, /unavailable|Japanese/iu, `${lang}/${c.name}: English explanation (${state.noteText})`);
        }
        assert.equal(fake.speaks().length, speaksBefore, `${lang}/${c.name}: zero voice calls`);

        await page.locator('[data-practice-once-return="true"]').click();
        await page.locator('[data-practice-once-modal="true"]').waitFor({ state: 'detached', timeout: 5000 });
      }
      assert.deepEqual(errors, [], `${lang}: no page errors`);
    } finally {
      await page.close();
    }
  }
});

test('Practice once refuses tampered DOM sentence text synchronously at click time', async () => {
  const { page, errors } = await openWordSheet({ lang: 'bi' });
  try {
    const speaksBefore = fake.speaks().length;
    await page.locator('[data-practice-once="true"]').click();
    await page.locator('[data-practice-once-modal="true"]').waitFor();
    await page.locator('[data-practice-once-reveal="true"]').click();
    await page.locator('[data-practice-once-modal="true"] [data-voice-say="practice-once"]:not([disabled])').waitFor({ timeout: 5000 });

    // Mutate the sentence DOM and click synchronously in the same tick (before the 16 ms MutationObserver rescan!)
    await page.evaluate(() => {
      const modal = document.querySelector('[data-practice-once-modal="true"]');
      const sent = modal?.querySelector('.ws-practice-once-sentence');
      const btn = modal?.querySelector('[data-voice-say="practice-once"]');
      if (sent) sent.textContent = 'これは改ざんされた文です。';
      btn?.click();
    });
    await page.waitForTimeout(250);

    const afterTamper = await page.evaluate(() => {
      const modal = document.querySelector('[data-practice-once-modal="true"]');
      const btn = modal?.querySelector('[data-voice-say="practice-once"]');
      const note = modal?.querySelector('[data-voice-unavailable-note="true"]');
      return {
        disabled: Boolean(btn?.disabled),
        unavailable: btn?.dataset?.voiceUnavailable || null,
        noteText: (note?.textContent || '').trim(),
      };
    });
    assert.equal(fake.speaks().length, speaksBefore, 'tampered sentence triggers zero voice requests');
    assert.equal(afterTamper.disabled, true, 'speaker becomes disabled after tamper check');
    assert.equal(afterTamper.unavailable, 'true', 'speaker switches to explicit unavailable state');
    assert.ok(afterTamper.noteText.length > 0, 'explicit unavailable note shown');
    assert.deepEqual(errors, [], 'no page errors');
  } finally {
    await page.close();
  }
});
