/* global document, window */
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { expect, test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { openCorridorSourcePage } from './corridor-source-page.mjs';

// Run the authored installation, marks and click handlers with the real DOM, speech
// splitter and card keys. The page has fake playback, pairing and storage boundaries.
const prose = corridorDeclarations('corridor.js', ['enhanceJapaneseProse']);
const src = readFileSync(
  new URL('../prototypes/corridor/modules/voice-layer.mjs', import.meta.url),
  'utf8',
);
const doubles = {
  createVoiceClient: '() => window.client',
  createDeviceTokenStore: '() => ({})',
  createIndexedDbClipStorage: '() => ({})',
  createClipStore: '() => ({ready:async()=>{}})',
  createAudioPlayer: '() => ({})',
  createPocketPlayer: '() => ({player:{}, onOutsidePause(){}})',
  installEar: '() => { window.ears++; return {place(){}, mount(){}, refresh(){}, repaint(){}}; }',
  createVoiceSeam: `() => ({
    status:()=>({last:{source:'none'}}), active:()=>null, cannot:()=>null, stop(){}, warm(){},
    read({voiceKey,sentences,press,prefetch}){
      window.turns.push([voiceKey,sentences.map(s=>s.text).join(''),press,prefetch]);
      return {state:'done',ended:true,stop(){}};
    }
  })`,
};
const boundary =
  src.replace(/^import .*$/gm, (line) =>
    line.replace(/\b\w+\b/g, (name) =>
      Object.hasOwn(doubles, name) ? name + ' as original_' + name : name,
    ),
  ) +
  '\n' +
  Object.entries(doubles)
    .map(([name, value]) => 'const ' + name + ' = ' + value + ';')
    .join('\n');

async function inLayer(mode, run) {
  const { page, origin, close } = await openCorridorSourcePage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.route(origin + '/modules/voice-layer.mjs', (route) =>
      route.fulfill({ contentType: 'text/javascript', body: boundary }),
    );
    await page.evaluate(`(async () => {
      const mode = ${JSON.stringify(mode)};
      const {installVoiceLayer,cardVoiceKey} = await import('/modules/voice-layer.mjs');
      const {sha256} = await import('/modules/nihongo-speech/schema/event.mjs');
      const {VOICE_WORDS} = await import('/modules/voice-lines.mjs');
      const tx = (ja,en) => en;
      const el=(tag,cls='',text='')=>Object.assign(document.createElement(tag),{className:cls,textContent:text});
      window.ears=0;
      window.turns=[];
      window.client={manualPassage:mode!=='normal',ready:async()=>{},paired:()=>false};
      const inventory=[];
      const host={document,el,tx,uiIcon:()=>el('i'),view:()=>'practice',passage:()=>null,
        quiet(){},cardRevealed:()=>true,bySelf:()=>mode==='stored',
        previewVoiceClient:window.client,previewRecordings:mode==='manual'?undefined:inventory,
        deckWordReading:async()=>'もり',deckWordTerm:async()=>'森'};
      const api=installVoiceLayer(host);
      const S={view:'practice'},articleNarration={articles:{}};
      const cancelExcerptPlayback=()=>{},excerptListenLabel=()=>'Listen',playNarratedExcerpt=()=>window.nativePlays++;
      let voiceLayer=api;
      ${prose}
      window.nativePlays=0;
      window.fixture={api,host,inventory,articleNarration,cardVoiceKey,
        add(key,text){inventory.push({key,textHash:sha256(text),chars:[...text].length})},
        prose(late=false){voiceLayer=late?null:api;enhanceJapaneseProse(document);voiceLayer=api},
        mount:async()=>{api.mount(document);await Promise.resolve();await Promise.resolve();await Promise.resolve();await Promise.resolve()},
        at:s=>document.querySelector(s), has:s=>!!document.querySelector(s)};
    })()`);
    const result = await page.evaluate(run);
    expect(errors).toEqual([]);
    return result;
  } finally {
    await close();
  }
}

test('a revealed Practice Once sentence requires every exact recording and rechecks on a press', async () => {
  const row = await inLayer('stored', async () => {
    const { api, at, add, inventory, mount, has } = window.fixture;
    document.body.innerHTML =
      '<main data-practice-once-modal="true" data-practice-once-revealed="false">' +
      '<div data-practice-once-answer="true"><p class="ws-practice-once-sentence">朝です。森へ行きました。</p>' +
      '<div data-practice-once-audio="true"></div></div></main>';
    const sentence = at('p'),
      box = at('[data-practice-once-audio]');
    Object.defineProperty(sentence, 'practiceOnceVoiceSource', {
      value: Object.freeze({
        sourceKind: 'bundled-passage',
        passage: 'spring',
        word: '森',
        text: sentence.textContent,
      }),
    });
    await mount();
    const closed = !box.childNodes.length;
    at('main').dataset.practiceOnceRevealed = 'true';
    add('article:spring', '朝です。');
    add('article:other', '森へ行きました。');
    await mount();
    const note = box.firstElementChild;
    await mount();
    const partial =
      !has('button') &&
      note === box.firstElementChild &&
      box.textContent === 'No recording in this preview';
    add('article:spring', '森へ行きました。');
    await mount();
    const control = at('button');
    control.click();
    inventory.length = 0;
    control.click();
    const missing = !has('button');
    at('main').dataset.practiceOnceRevealed = 'false';
    await mount();
    return [
      api.isStoredPreview,
      window.ears,
      closed,
      partial,
      missing,
      !box.childNodes.length,
      window.turns,
    ];
  });
  expect(row).toEqual([
    true,
    0,
    true,
    true,
    true,
    true,
    [['article:spring', '朝です。森へ行きました。', true, 0]],
  ]);
}, 30000);

test('deck word and passage controls are independent, with no automatic or stale playback', async () => {
  const row = await inLayer('stored', async () => {
    const { at, add, inventory, mount, has, cardVoiceKey, host } = window.fixture;
    document.body.innerHTML =
      '<div class="kp"><section class="kp-card" data-kind="go" data-card="one">' +
      '<div class="kp-eyebrow"></div><div class="kp-sentence"><b class="kp-target">森</b>へ行きました。</div></section></div>';
    const card = at('.kp-card'),
      key = cardVoiceKey(card);
    const front = '#kp-listen-front',
      back = '#kp-listen-word',
      passage = '[data-voice-say="deck-passage"]';
    const q = [];
    await mount();
    q.push(!has(front) && !has(passage));
    add(key, 'もり');
    await mount();
    q.push(has(front) && !has(passage));
    at(front).click();
    add(key, '森へ行きました。');
    await mount();
    const old = at(front);
    at(passage).click();
    card.insertAdjacentHTML(
      'beforeend',
      '<div class="kp-answer"><span class="kp-word">' +
        '<span class="kp-term">森</span><span class="kp-reading">もり</span></span></div>',
    );
    await mount();
    old.click();
    q.push(!has(front) && has(back) && has(passage));
    at(back).click();
    at('.kp-reading').textContent = 'はやし';
    at(back).click();
    q.push(!has(back));
    inventory.length = 0;
    at(passage).click();
    await mount();
    q.push(!has(back) && !has(passage));
    let resolve;
    host.deckWordReading = () =>
      new Promise((done) => {
        resolve = done;
      });
    at('.kp-answer').remove();
    add(key, 'もり');
    await mount();
    card.dataset.card = 'two';
    resolve('もり');
    await Promise.resolve();
    await Promise.resolve();
    q.push(!has(front));
    return { q, key, turns: window.turns };
  });
  expect(row.q).toEqual([true, true, true, true, true, true]);
  expect(row.turns).toEqual([
    [row.key, 'もり', true, 0],
    [row.key, '森へ行きました。', true, 0],
    [row.key, 'もり', true, 0],
  ]);
}, 30000);

test('review and context controls require the exact card key and still reject withheld passages', async () => {
  const row = await inLayer('stored', async () => {
    const { at, add, inventory, mount, cardVoiceKey } = window.fixture;
    document.body.innerHTML =
      '<div class="review-face" data-voice-card="r" data-card-face="answer">' +
      '<p class="review-cloze">春です。</p><p class="review-example">春です。</p></div>' +
      '<div class="cd-sheet" data-voice-card="c" data-card-face="answer">' +
      '<p class="cd-backline">春です。</p><p class="cd-readings">はる</p></div>';
    const result = [];
    const see = () =>
      result.push(
        [...document.querySelectorAll('[data-voice-say]')].map((e) => e.dataset.voiceSay).sort(),
      );
    await mount();
    see();
    add(cardVoiceKey(at('.review-face')), '春です。');
    await mount();
    see();
    const key = cardVoiceKey(at('.cd-sheet'));
    add(key, '春です。');
    add(key, 'はる');
    await mount();
    see();
    at('.cd-backline').dataset.clozeWithheld = '1';
    at('.cd-sheet').dataset.cardFace = 'question';
    await mount();
    see();
    inventory.length = 0;
    await mount();
    see();
    return [result, window.turns];
  });
  const review = ['card-example', 'review-passage'];
  expect(row).toEqual([
    [[], review, ['card-example', 'context-passage', 'context-word', 'review-passage'], review, []],
    [],
  ]);
}, 30000);

test('the quote chip, its fallback and a late voice layer agree on source and recording', async () => {
  const row = await inLayer('stored', async () => {
    const { api, articleNarration, at, add, has, inventory, mount, prose } = window.fixture;
    const quote =
      '<main><blockquote class="sentence-original" data-japanese-lookup="off" data-source-id="spring">朝です。</blockquote></main>';
    document.body.innerHTML = quote;
    const q = [];
    prose(true);
    q.push(has('.excerpt-listen'));
    await mount();
    q.push(!has('button'));
    prose();
    await mount();
    q.push(!has('button'));
    add('article:spring', '朝です。');
    prose();
    await mount();
    const chip = at('.excerpt-listen');
    q.push(!!chip && !has('.voice-say'));
    chip.click();
    inventory.length = 0;
    chip.click();
    q.push(!has('.excerpt-listen'));
    add('article:spring', '朝です。');
    await mount();
    const fallback = at('[data-voice-say="quoted-sentence"]');
    fallback.click();
    at('blockquote').dataset.sourceId = 'other';
    fallback.click();
    q.push(!has('.voice-say'));
    document.body.innerHTML = quote;
    inventory.length = 0;
    const clips = [
      { text: '朝', src: 'first.m4a' },
      { text: 'です。', src: 'second.m4a' },
    ];
    articleNarration.articles.spring = { clips };
    prose();
    at('.excerpt-listen').click();
    q.push(window.nativePlays === 1);
    const native = { text: '朝です。', narration: articleNarration };
    q.push(api.canSayExcerpt(native) && !api.canSayExcerpt({ ...native, sourceId: 'elsewhere' }));
    articleNarration.articles.other = { clips };
    q.push(!api.canSayExcerpt(native) && api.canSayExcerpt({ ...native, sourceId: 'spring' }));
    return [q, window.turns];
  });
  expect(row).toEqual([
    Array(9).fill(true),
    [
      ['article:spring', '朝です。', true, 0],
      ['article:spring', '朝です。', true, 0],
    ],
  ]);
}, 30000);

test.each(['manual', 'normal'])(
  'a %s voice layer without the stored-only contract keeps its controls',
  async (mode) => {
    const row = await inLayer(mode, async () => {
      const { api, has, mount, prose } = window.fixture;
      document.body.innerHTML =
        '<main><blockquote class="sentence-original" data-japanese-lookup="off" data-source-id="spring">春です。</blockquote>' +
        '<div class="kp"><div class="kp-card" data-card="one" data-kind="go"><div class="kp-eyebrow"></div>' +
        '<div class="kp-sentence"><b class="kp-target">森</b>へ行きました。</div></div></div></main>';
      prose();
      await mount();
      return [
        api.isStoredPreview,
        window.ears,
        has('.excerpt-listen'),
        has('#kp-listen-front'),
        has('[data-voice-say="deck-passage"]'),
      ];
    });
    expect(row).toEqual([false, 1, true, true, mode === 'manual']);
  },
  30000,
);

test('unrecorded mini sentences and conversation lines get no speakers in a stored guest', async () => {
  const row = await inLayer('stored', async () => {
    const { api, mount, add, inventory } = window.fixture;
    document.body.innerHTML =
      '<div id="mini-sentence-pane"><p class="mini-sentence-full">朝です。</p></div>' +
      '<div class="chat-log"><p class="chat-turn tutor">夜です。</p></div>';
    const marks = () =>
      [...document.querySelectorAll('[data-voice-say]')].map((e) => e.dataset.voiceSay);
    await mount();
    const absent = marks();
    add('word:sentence', '朝です。');
    await mount();
    const matching = marks();
    inventory.length = 0;
    await mount();
    return [absent, matching, marks(), api.settingsBlock().dataset.voiceMode, window.turns.length];
  });
  expect(row).toEqual([[], ['box-sentence'], [], 'manual', 0]);
});
