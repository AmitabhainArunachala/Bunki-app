/* global process, URL, window, document, localStorage, MediaDevices */
/**
 * The Speak room in the four agreed voices (2026-12-20). The owner's agreed voices are Sakura, Asahi, Aki and Takumi,
 * and no other: all Japanese speech is in the four, each talk keeps one voice, and no screen names any other voice.
 * The tutor in the Speak room is "the tutor" (先生, seal 師), and has no name of a voice.
 *
 * These checks prove, silently (by requests and the answer's x-nsrs-audio-voice-id header, never by sound):
 *  - the tutor's voice key (speak-core): conv:tutor-open, or the tutor context's own key; a second person's key is
 *    another of the four voices by the server's own rule (services/voice/speak.mjs);
 *  - in a muted browser on a built site: the Speak station's label and the room's text, in English and in Japanese,
 *    name no other voice; every tutor line asks /v1/audio/speak with the tutor's voice key and is answered in one of
 *    the four; one talk keeps one voice; a two-person scene's second person speaks in another of the four.
 * The voice route is the app's own (the static host with the Node half), its provider a stand-in; the ears and brain
 * are answered in the page by canned turns (the Speak mock partner's lines). No check reaches a provider or reads a key.
 *
 * The same harness holds whose words a talk is made of (2026-12-29): a typed line is kept as it was written, a
 * correction of words nobody wrote never reaches the record, and a line that is too long stays in its field, unsent.
 *
 * Planted faults (SPEAK_FOUR_VOICES_FAULT, for a person proving the check; never set in CI): `label` puts the old name
 * back in the station label, `fifth` answers a tutor line in a fifth voice, `switch` moves a talk to another voice
 * after its first line. Each must fail an assertion here.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

import {
  SPEAK_PATH,
  VOICE_ROSTER,
  createLoopGuard,
  voiceForSeed,
  voiceSeed,
} from '../services/voice/speak.mjs';
import { createNodeVoice } from '../services/voice/node.mjs';
import { stubSynthesize } from '../services/voice/test-support.mjs';
import * as core from '../prototypes/corridor/speak-core.mjs';
import { MOCK_LINES } from '../prototypes/corridor/tools/speak-mock-partner.mjs';
import { startStaticHost } from '../prototypes/bunki-desktop/lib/static-host.cjs';
import { silenceBrowserAudio } from '../prototypes/corridor/tools/browser-audio-silence.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const acceptance = Boolean(process.env.CI || process.env.KAIRO_SITE_DIR);
const siteDir =
  process.env.KAIRO_SITE_DIR || fileURLToPath(new URL('../prototypes/corridor', import.meta.url));
const FAULT = process.env.SPEAK_FOUR_VOICES_FAULT || '';
const STAND_IN_KEY = 'stand-in-not-a-key-0000';
const SPEAK_KEY = 'speak-test-dummy-key-7f3a';
const FOUR = new Set(VOICE_ROSTER);
const FIFTH = 'outside-voice-not-of-the-four';
const lock = JSON.parse(
  readFileSync(new URL('../prototypes/corridor/audio/voice-lock.json', import.meta.url), 'utf8'),
);
const manifest = JSON.parse(
  readFileSync(new URL('../prototypes/corridor/audio/manifest.json', import.meta.url), 'utf8'),
);
// every voice name outside the four: the lock's retired render voices, the withdrawn word voices (by id and by the
// name a learner was once shown), and Google's other prebuilt voices
const OTHER_NAMES = [
  ...new Set([
    lock.voices.main.prebuilt,
    lock.voices.second.prebuilt,
    ...lock.rejected.filter((id) => id !== 'deviceTTS'),
    ...Object.values(manifest.voices).map((voice) => voice.label),
    ...[
      'Puck',
      'Zephyr',
      'Fenrir',
      'Aoede',
      'Callirrhoe',
      'Autonoe',
      'Enceladus',
      'Iapetus',
      'Umbriel',
    ],
    ...[
      'Algieba',
      'Despina',
      'Erinome',
      'Algenib',
      'Rasalgethi',
      'Laomedeia',
      'Achernar',
      'Alnilam',
    ],
    ...['Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi', 'Vindemiatrix', 'Sadachbia'],
    ...['Sadaltager', 'Sulafat', 'Orus', 'Leda'],
  ]),
];
const NAME_RE = new RegExp(`(?<![A-Za-z])(?:${OTHER_NAMES.join('|')})(?![A-Za-z])`, 'iu');
const namesIn = (text) => [...new Set(String(text).match(new RegExp(NAME_RE, 'giu')) || [])];
const noNetwork = () => {
  throw new Error('a check reached the network');
};

/* ------------------------------------------------------------------ the tutor's voice key */

test("the tutor's key is one per talk, from the scene; a second person's is another of the four by the server's rule", async () => {
  assert.ok(
    OTHER_NAMES.length > 30 && OTHER_NAMES.every((name) => typeof name === 'string' && name),
  );
  const free = core.sceneById('free');
  const two = core.sceneById('two-shelf');
  assert.equal(core.tutorVoiceKey(free), 'conv:tutor-open');
  assert.equal(core.tutorVoiceKey(two), 'conv:tutor-open');
  const context = `teacher-context:${'c'.repeat(64)}`;
  assert.equal(
    core.tutorVoiceKey({ kind: 'inquiry', contextRef: context }),
    `conv:tutor-${context}`,
  );
  const second = core.secondVoiceKey(two);
  assert.equal(core.secondVoiceKey(free), null);
  // the slot speak-core computes is the voice the route gives: VOICE_ROSTER[slot]
  for (const key of ['conv:tutor-open', second, `conv:tutor-${context}`]) {
    const slot =
      parseInt(createHash('sha256').update(voiceSeed(key)).digest('hex').slice(0, 8), 16) % 4;
    assert.equal(core.voiceSlot(key), slot, key);
    assert.equal(await voiceForSeed(voiceSeed(key)), VOICE_ROSTER[slot], key);
  }
  assert.notEqual(
    await voiceForSeed(voiceSeed(second)),
    await voiceForSeed(voiceSeed('conv:tutor-open')),
    'the second person never speaks in the tutor voice',
  );
});

test("the room's own files name no voice outside the four, and the tutor is 先生 with the seal 師", () => {
  const read = (path) =>
    readFileSync(new URL(`../prototypes/corridor/${path}`, import.meta.url), 'utf8');
  for (const path of ['speak.js', 'speak-core.mjs', 'rooms/speak.css'])
    assert.deepEqual(namesIn(read(path)), [], `${path} names another voice`);
  const row = read('modules/study-doors.mjs');
  const station = row.split('\n').find((line) => line.includes("['speak', '話す', 'Speak'"));
  assert.ok(station, 'the Speak station is in the row of rooms');
  assert.deepEqual(namesIn(station), [], 'the station label names another voice');
  assert.match(station, /先生と、今日のことばで/u);
  assert.match(station, /with the tutor, in your words/u);
  const room = read('speak.js');
  assert.match(room, /'師'\);/u, 'the tutor seal is 師');
  assert.ok(!/'相'/u.test(room), 'the old seal is gone');
  assert.ok(!/['"]kore['"]/iu.test(room), 'no line is kept as who "kore"');
});

test('What you read lists the four most recent finished catalog articles', () => {
  const S = { readDone: {} };
  const D = {
    passages: ['oldest', 'older', 'old', 'recent', 'newest', 'unread'].map((id) => ({
      id,
      title: id,
    })),
  };
  const { recentArticles } = runInNewContext(
    `${corridorDeclarations('corridor.js', ['speakHost'])}\nspeakHost();`,
    { S, D, bi: true, speakSentence: () => null },
  );
  const ids = () => Array.from(recentArticles(), (article) => article.id);
  assert.deepEqual(ids(), []);
  S.readDone = {
    'capture:1': 9,
    'publisher:1': 8,
    'capture:2': 7,
    'publisher:2': 6,
    older: 2,
    newest: 5,
    oldest: 1,
    recent: 4,
    old: 3,
  };
  assert.deepEqual(ids(), ['newest', 'recent', 'old', 'older']);
});

/* ------------------------------------------------------------------ in a muted browser, on the built site */

/** One canned turn as the ears and brain answer it (the shape speak-core parses). */
function turnAnswer({ heard = '', reply, speaker = 'main', corrections = [], model }) {
  const turn = {
    heard,
    heardKana: '',
    reply: { text: reply.text, tokens: reply.tokens, speaker },
    corrections,
    reached: [],
    used: [],
    remember: [],
  };
  return {
    candidates: [
      { content: { role: 'model', parts: [{ text: JSON.stringify(turn) }] }, finishReason: 'STOP' },
    ],
    usageMetadata: {
      promptTokenCount: 1200,
      candidatesTokenCount: 200,
      totalTokenCount: 1400,
      promptTokensDetails: [{ modality: 'TEXT', tokenCount: 1200 }],
    },
    modelVersion: model,
  };
}

/** The ears and brain, answered in the page: an opening, then a reply to what was typed. A two-person scene's reply
 * is its second person's line. */
function brain(request) {
  const body = request.postDataJSON();
  const model = /models\/([^/:]+):/u.exec(request.url())?.[1] || 'model';
  const system = body.systemInstruction?.parts?.map((part) => part.text).join('\n') || '';
  const last = body.contents?.at(-1)?.parts || [];
  const directive = last.map((part) => part.text || '').find((text) => text.startsWith('MODE: '));
  const mode = directive ? JSON.parse(directive.slice(6)).mode : 'talk';
  const typed = last.map((part) => part.text || '').find((text) => text.startsWith('TYPED'));
  const two = /speaker "second"/u.test(system);
  const { OPENINGS, TURNS } = MOCK_LINES;
  if (mode === 'open') return turnAnswer({ reply: two ? OPENINGS.two : OPENINGS.free, model });
  const heard = typed ? JSON.parse(typed.slice(typed.indexOf(':') + 1).trim()) : '';
  return two
    ? turnAnswer({ heard, reply: TURNS['001'].second, speaker: 'second', model })
    : turnAnswer({ heard, reply: TURNS['003'].reply, model });
}

/** What a learner sees in a room: its visible text and every accessible name in it. */
async function shownText(page, selector) {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return '';
    const labels = [...root.querySelectorAll('[aria-label],[title],[aria-description]')].flatMap(
      (node) =>
        ['aria-label', 'title', 'aria-description'].map((name) => node.getAttribute(name) || ''),
    );
    const hidden = [...root.querySelectorAll('.visually-hidden')].map(
      (node) => node.textContent || '',
    );
    return [root.innerText, ...labels, ...hidden].join('\n');
  }, selector);
}

/** A learner's fresh device in one UI language: no microphone, a stand-in key and limit, and the ears and brain
 * answered in the page by `respond`. */
async function freshDevice(browser, origin, ui, respond = brain) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: ui === 'ja' ? 'ja-JP' : 'en-US',
    timezoneId: 'Asia/Tokyo',
    serviceWorkers: 'block',
  });
  await silenceBrowserAudio(context);
  await context.addInitScript(
    ({ origin, key }) => {
      // no microphone on this device: the room offers typing, and nothing is captured
      try {
        delete MediaDevices.prototype.getUserMedia;
      } catch {
        /* none to remove */
      }
      window.__KAIRO_SPEAK_ENDPOINT__ = `${origin}/v1beta`;
      if (localStorage.getItem('kairo-speak-device-v1')) return;
      localStorage.setItem(
        'kairo-speak-device-v1',
        JSON.stringify({
          v: 1,
          configId: '2f6e1c2a-3b4d-4e5f-8a7b-9c0d1e2f3a4b',
          credential: { origin, key },
          models: { ears: 'gemini-3.5-flash-lite' },
        }),
      );
      const now = new Date();
      const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      localStorage.setItem(
        'kairo-speak-spend-v1',
        JSON.stringify({ v: 1, month, usd: 0, cap: 10 }),
      );
    },
    { origin, key: SPEAK_KEY },
  );
  // the ears and brain never leave the page
  await context.route(
    (url) => url.origin === origin && url.pathname.startsWith('/v1beta/'),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(respond(route.request())),
      }),
  );
  return context;
}

/** The typed line's field: offered once the room finds no microphone (after the opening, or on a tap of the ring). */
async function typeField(page) {
  const input = page.locator('.speak-type-input');
  if (!(await input.isVisible().catch(() => false))) {
    await input.waitFor({ timeout: 8000 }).catch(() => page.locator('#speak-enso').click());
    await input.waitFor();
  }
  return input;
}

/** One learner on a fresh device, in one UI language: the Speak station, the room, a talk of two tutor lines, then a
 * two-person scene. Returns what was shown and every speech request with its answer; verifyTalk() judges it. */
async function walkSpeak(browser, origin, ui) {
  const context = await freshDevice(browser, origin, ui);
  // the planted faults: served files changed, or one answer of the voice route changed
  const plant = (body, from, to, file) => {
    assert.equal(body.split(from).length, 2, `fault anchor occurs once in ${file}`);
    return body.replace(from, to);
  };
  if (FAULT === 'label' || FAULT === 'switch') {
    const file = FAULT === 'label' ? 'corridor.js' : 'speak.js';
    await context.route(
      (url) => url.origin === origin && url.pathname === `/${file}`,
      async (route) => {
        const body = await (await route.fetch()).text();
        const changed =
          FAULT === 'label'
            ? plant(
                body,
                "tx('先生と、今日のことばで', 'with the tutor, in your words')",
                "tx('Kore と、今日のことばで', 'with Kore, in your words')",
                file,
              )
            : plant(
                body,
                ': s.voices?.tutor || core.TUTOR_OPEN_KEY;',
                ': s.lines.length ? core.secondVoiceKey({ second: true }, s.voices.tutor) : s.voices.tutor;',
                file,
              );
        await route.fulfill({
          status: 200,
          body: changed,
          contentType: 'text/javascript; charset=utf-8',
        });
      },
    );
  }
  let answered = 0;
  if (FAULT === 'fifth') {
    await context.route(
      (url) => url.origin === origin && url.pathname === SPEAK_PATH,
      async (route) => {
        const response = await route.fetch();
        answered += 1;
        const headers = { ...response.headers() };
        if (answered === 2) headers['x-nsrs-audio-voice-id'] = FIFTH;
        await route.fulfill({ response, headers });
      },
    );
  }
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  const speaks = [];
  let phase = 'entry';
  page.on('pageerror', (error) => errors.push(String(error.message || error)));
  page.on('response', async (response) => {
    if (new URL(response.url()).pathname !== SPEAK_PATH) return;
    const request = response.request();
    let body;
    try {
      body = request.postDataJSON() || {};
    } catch {
      body = {};
    }
    speaks.push({
      phase,
      status: response.status(),
      voiceKey: body.voiceKey ?? null,
      text: (body.segments || []).map((segment) => segment.text).join(''),
      voice: response.headers()['x-nsrs-audio-voice-id'] || null,
    });
  });
  const evidence = { ui, errors, speaks, shown: {}, lines: {} };
  const speaksFor = async (name, count) => {
    const until = Date.now() + 20000;
    while (Date.now() < until && speaks.filter((row) => row.phase === name).length < count)
      await page.waitForTimeout(100);
  };
  const linesOf = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.speak-script > li.speak-line')].map((li) => ({
        who: li.dataset.who,
        voiceKey: li.dataset.voiceKey || null,
        seal: li.querySelector('.speak-seal')?.textContent || '',
        text: li.querySelector('.speak-text')?.textContent || '',
      })),
    );
  try {
    await page.goto(`${origin}/?ui=${ui}&room=dojo`, { waitUntil: 'load' });
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 45000 });
    const door = page.locator('[data-study-door="speak"]');
    await door.waitFor();
    evidence.shown.station = await door.innerText();
    await door.click();
    await page.locator('#speak-enso').waitFor();
    await page.waitForTimeout(500);
    evidence.shown.room = await shownText(page, 'main');

    // a talk: the ring asks for the opening (said, then the room listens, finds no microphone and offers typing);
    // a typed line gets the tutor's reply, said too
    phase = 'talk';
    await page.locator('#speak-enso').click();
    await page.locator('.speak-script > li.speak-line').first().waitFor();
    await speaksFor('talk', 1);
    await (await typeField(page)).fill('名付けました。');
    await page.locator('.speak-type button[type="submit"]').click();
    await page.waitForFunction(
      () => document.querySelectorAll('.speak-script > li.speak-line').length >= 3,
    );
    await speaksFor('talk', 3);
    await page.waitForTimeout(800);
    evidence.lines.talk = await linesOf();
    evidence.shown.talk = await shownText(page, 'main');

    // a two-person scene: the opening is the tutor's, the reply its second person's
    await page.locator('.speak-scene-door').click();
    await page.locator('.speak-scene').first().waitFor();
    evidence.shown.scenes = await shownText(page, 'main');
    await page
      .locator('.speak-scene')
      .filter({ hasText: ui === 'ja' ? '棚の高さを決める' : 'Deciding a shelf' })
      .first()
      .click();
    await page.waitForTimeout(600);
    phase = 'two';
    await page.locator('#speak-enso').click();
    await page.locator('.speak-script > li.speak-line').first().waitFor();
    await speaksFor('two', 2);
    await (await typeField(page)).fill('高めがいいです。');
    await page.locator('.speak-type button[type="submit"]').click();
    await page.waitForFunction(
      () => document.querySelectorAll('.speak-script > li.speak-line').length >= 3,
    );
    await speaksFor('two', 3);
    await page.waitForTimeout(800);
    evidence.lines.two = await linesOf();
    evidence.shown.two = await shownText(page, 'main');
  } catch (error) {
    evidence.walkError = String(error.message || error).split('\n')[0];
  } finally {
    await context.close();
  }
  return evidence;
}

/** What a learner must get in the Speak room. An empty list is a pass. */
function verifyTalk(evidence) {
  const problems = [];
  const ui = evidence.ui;
  if (evidence.walkError) problems.push(`${ui} walk: ${evidence.walkError}`);
  for (const [where, text] of Object.entries(evidence.shown)) {
    const named = namesIn(text);
    if (named.length) problems.push(`${ui} ${where}: names another voice (${named.join(', ')})`);
  }
  // this learner has read nothing yet: no article is offered to them, or named to the tutor, as one they read
  if (/what you read|読んだ記事|記事の話/iu.test(evidence.shown.scenes || ''))
    problems.push(`${ui} scenes: an article nobody read is listed as read`);
  if (!/先生|tutor/iu.test(evidence.shown.station || ''))
    problems.push(`${ui} station: does not name the tutor ("${evidence.shown.station}")`);
  const tutorKey = core.TUTOR_OPEN_KEY;
  const secondKey = core.secondVoiceKey(core.sceneById('two-shelf'));
  for (const name of ['talk', 'two']) {
    const rows = evidence.speaks.filter((row) => row.phase === name);
    const lines = evidence.lines[name] || [];
    const tutorLines = lines.filter((line) => line.who === 'tutor');
    if (tutorLines.length < (name === 'talk' ? 2 : 1))
      problems.push(`${ui} ${name}: ${tutorLines.length} tutor lines on the page`);
    for (const line of tutorLines)
      if (line.seal !== '師' && line.seal !== '橋')
        problems.push(`${ui} ${name}: a tutor line is sealed "${line.seal}"`);
    if (rows.length < 3)
      problems.push(`${ui} ${name}: ${rows.length} speech requests, wanted 3 or more`);
    for (const row of rows) {
      if (row.status !== 200) problems.push(`${ui} ${name}: the route answered ${row.status}`);
      if (typeof row.voiceKey !== 'string' || !row.voiceKey)
        problems.push(`${ui} ${name}: a line asked with no voice key`);
      if (!FOUR.has(row.voice))
        problems.push(`${ui} ${name}: a line answered in a voice outside the four (${row.voice})`);
    }
    const secondText = MOCK_LINES.TURNS['001'].second.text;
    const tutorRows = rows.filter((row) => !(name === 'two' && row.text === secondText));
    const keys = new Set(tutorRows.map((row) => row.voiceKey));
    const voices = new Set(tutorRows.map((row) => row.voice));
    if (keys.size !== 1 || !keys.has(tutorKey))
      problems.push(
        `${ui} ${name}: the tutor asked with ${[...keys].join(', ')}, not one key ${tutorKey}`,
      );
    if (voices.size !== 1)
      problems.push(
        `${ui} ${name}: one talk, ${voices.size} tutor voices (${[...voices].join(', ')})`,
      );
    if (name === 'two') {
      const second = rows.filter((row) => row.text === secondText);
      if (!second.length) problems.push(`${ui} two: the second person said nothing`);
      for (const row of second) {
        if (row.voiceKey !== secondKey)
          problems.push(
            `${ui} two: the second person asked with ${row.voiceKey}, not ${secondKey}`,
          );
        if (voices.has(row.voice))
          problems.push(`${ui} two: the second person spoke in the tutor's voice (${row.voice})`);
      }
      if (!lines.some((line) => line.who === 'second' && line.voiceKey === secondKey))
        problems.push(`${ui} two: no second person's line carries the second key`);
    }
  }
  if (evidence.errors.length) problems.push(`${ui} page errors: ${evidence.errors[0]}`);
  return problems;
}

test(
  'browser: the Speak station and room name only the tutor; every tutor line is one of the four voices, one voice per talk',
  { skip: !acceptance && !process.env.BUNKI_TEST_CHROME, timeout: 300000 },
  async () => {
    const { chromium } = createRequire(import.meta.url)('playwright-core');
    const stub = stubSynthesize();
    const voice = createNodeVoice({
      falKey: STAND_IN_KEY,
      synthesize: stub.synthesize,
      fetch: noNetwork,
      guard: createLoopGuard({ clips: 1000 }),
    });
    const host = await startStaticHost({ site: siteDir, port: 0, voice });
    let browser;
    try {
      browser = await chromium.launch({
        headless: true,
        args: ['--mute-audio'],
        executablePath:
          process.env.CHROMIUM_PATH ||
          (!acceptance && process.env.BUNKI_TEST_CHROME !== '1'
            ? process.env.BUNKI_TEST_CHROME
            : undefined),
      });
      const problems = [];
      const seen = [];
      for (const ui of ['en', 'ja']) {
        const evidence = await walkSpeak(browser, host.origin, ui);
        seen.push(evidence);
        problems.push(...verifyTalk(evidence));
      }
      if (process.env.SPEAK_FOUR_VOICES_EVIDENCE)
        process.stdout.write(
          `${JSON.stringify(seen.map(({ ui, speaks, lines }) => ({ ui, speaks, lines })))}\n`,
        );
      assert.deepEqual(
        problems,
        [],
        JSON.stringify(
          seen.map(({ ui, speaks, lines, walkError }) => ({
            ui,
            walkError,
            speaks: speaks.slice(0, 12),
            lines,
          })),
          null,
          1,
        ).slice(0, 4000),
      );
      // the provider was asked for Japanese only, with the server's key, never the page's
      assert.ok(stub.calls.length >= 3);
      assert.ok(stub.calls.every((call) => call.keyGiven && /[\u3040-\u9fff]/u.test(call.text)));
    } finally {
      await browser?.close();
      await host.close();
    }
  },
);

test(
  "browser: a typed line is the learner's own, an invented mistake is not recorded, and nothing too long is cut",
  { skip: !acceptance && !process.env.BUNKI_TEST_CHROME, timeout: 120000 },
  async () => {
    const { chromium } = createRequire(import.meta.url)('playwright-core');
    const WRITTEN = '　毎日、会社を勤めています。  ';
    const LONG = '駅まで歩きました。'.repeat(120).slice(0, 1000);
    const { OPENINGS, TURNS } = MOCK_LINES;
    const sent = [];
    // the tutor mends the line without a word, marks one thing that stands in it and one that nobody wrote
    const respond = (request) => {
      const parts = request
        .postDataJSON()
        .contents.at(-1)
        .parts.map((part) => part.text || '');
      const typed = parts.find((text) => text.startsWith('TYPED'));
      if (!typed) return turnAnswer({ reply: OPENINGS.free, model: 'model' });
      sent.push(JSON.parse(typed.slice(typed.indexOf(':') + 1).trim()));
      const mark = (wrong, right, code, subject) => ({
        wrong,
        right,
        code,
        subject,
        subjectType: 'word',
      });
      return turnAnswer({
        heard: '毎日、会社に勤めています。',
        reply: TURNS['003'].reply,
        corrections: [
          mark('名を付けった', '名付けた', 'form-miss', '名付ける'),
          mark('会社を', '会社に', 'particle-drop', '勤める'),
          mark('毎日', 'いつも', 'collocation', '太陽'),
        ],
        model: 'model',
      });
    };
    // the room opens its ring only where there is a voice
    const voice = createNodeVoice({
      falKey: STAND_IN_KEY,
      synthesize: stubSynthesize().synthesize,
      fetch: noNetwork,
      guard: createLoopGuard({ clips: 1000 }),
    });
    const host = await startStaticHost({ site: siteDir, port: 0, voice });
    let browser;
    try {
      browser = await chromium.launch({
        headless: true,
        args: ['--mute-audio'],
        executablePath:
          process.env.CHROMIUM_PATH ||
          (!acceptance && process.env.BUNKI_TEST_CHROME !== '1'
            ? process.env.BUNKI_TEST_CHROME
            : undefined),
      });
      const context = await freshDevice(browser, host.origin, 'en', respond);
      // the record is read from the app itself: what it kept as the learner's line, and what it says of the learner
      await context.route(
        (url) => url.origin === host.origin && url.pathname === '/corridor.js',
        async (route) => {
          const body = await (await route.fetch()).text();
          const hook =
            '\nwindow.__RECORD__ = async () => { const said = await aiLogAll("speak"); return JSON.parse(JSON.stringify({ seen: S.obslog, said })); };';
          await route.fulfill({
            status: 200,
            body: body + hook,
            contentType: 'text/javascript; charset=utf-8',
          });
        },
      );
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      await page.goto(`${host.origin}/?ui=en&room=dojo`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.body.dataset.ready === '1', null, {
        timeout: 45000,
      });
      await page.locator('[data-study-door="speak"]').click();
      await page.locator('#speak-enso').click();
      await page.locator('.speak-script > li.speak-line').first().waitFor();
      const send = page.locator('.speak-type button[type="submit"]');
      const lines = (count) =>
        page.waitForFunction(
          (n) => document.querySelectorAll('.speak-script > li.speak-line').length >= n,
          count,
        );

      await (await typeField(page)).fill(WRITTEN);
      await send.click();
      await lines(3);
      // the turn's lines and its marks are one write, which lands just after the line is drawn
      const marks = (kept) => kept.seen.filter((row) => row[1] === 'sensei').map((row) => row[2]);
      let record = await page.evaluate(() => window.__RECORD__());
      for (const until = Date.now() + 5000; !marks(record).length && Date.now() < until;) {
        await page.waitForTimeout(100);
        record = await page.evaluate(() => window.__RECORD__());
      }
      const own = record.said.filter((row) => row.role === 'user').map((row) => row.content);
      assert.deepEqual(own, [WRITTEN], 'the record keeps the line as it was written');
      assert.deepEqual(
        marks(record),
        ['word:勤める'],
        'only the mark that points at the line is recorded',
      );
      // 毎日 stands in the line but is labelled with a word that does not: shown, and not recorded (above). What the
      // learner never wrote is not shown at all
      assert.deepEqual(await page.locator('.speak-shu-wrong').allInnerTexts(), ['毎日', '会社を']);

      const tooLong = 'あ'.repeat(core.TYPED_LIMIT + 1);
      const field = await typeField(page);
      await field.fill(tooLong);
      await send.click();
      await page.locator('.speak-status[data-kind="too-long"]').waitFor();
      assert.equal(await field.inputValue(), tooLong, 'what was written stays in its field');
      await field.fill(LONG);
      await send.click();
      await lines(5);
      assert.deepEqual(sent, [WRITTEN, LONG], 'a long line is sent whole, a longer one not at all');

      // A local refusal must neither send nor clear the line. Returning online cannot submit it.
      await context.setOffline(true);
      await page.locator('.speak-status[data-kind="offline"]').waitFor();
      const draft = '　次の便は何時ですか。';
      await field.fill(draft);
      await send.click();
      assert.equal(await field.inputValue(), draft, 'offline submission leaves the draft intact');
      await context.setOffline(false);
      await page.locator('.speak-status[data-kind="typed"]').waitFor();
      assert.deepEqual(sent, [WRITTEN, LONG], 'no resend on reconnect');

      // A rejected request after the network check leaves the same draft for a deliberate retry.
      await context.route(
        (url) => url.origin === host.origin && url.pathname.startsWith('/v1beta/'),
        (route) => route.abort(),
        { times: 1 },
      );
      await send.click();
      await page.locator('.speak-status[data-kind="error"]').waitFor();
      assert.equal(await field.inputValue(), draft, 'network failure leaves the draft intact');

      await page.locator('.speak-scene-door').click();
      await page.locator('.speak-scene').first().click();
      await field.waitFor();
      assert.equal(
        await field.inputValue(),
        '',
        'a new conversation cannot inherit an unsent line',
      );
      await context.close();
    } finally {
      await browser?.close();
      await host.close();
    }
  },
);
