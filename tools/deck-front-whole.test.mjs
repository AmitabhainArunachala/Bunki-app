/* global fetch, window */
/** The deck card's question side reads the whole front (the owner, 2026-11-15: "listen to the entire card, from the front";
 * 2026-12-16: "it is just the once sentence and not the whole passage"), and a refusal for money is kept by nothing
 * after the press it answered (M18: no voice spending ceiling).
 *
 * Part 1 runs the authored voice layer in a silent Chromium page with the real DOM, speech splitter and card keys; the
 * seam is a double that records what each press asks to have read. Part 2 runs the real seam and the real voice client
 * against the repository's stand-in voice server (fake-voice-server.mjs): no sound and no paid call. */
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { describe, expect, it, test } from 'vitest';
import { openCorridorSourcePage } from './corridor-source-page.mjs';
import { deckFrontReads } from '../prototypes/corridor/modules/card-audio.mjs';
import {
  createMemoryTokenStore,
  createVoiceClient,
} from '../prototypes/corridor/modules/voice-client.mjs';
import { createVoiceSeam, spokenSentences } from '../prototypes/corridor/modules/voice-seam.mjs';
import { startFakeVoiceServer } from '../prototypes/corridor/tools/fake-voice-server.mjs';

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
  installReadSelection: '() => ({stop(){}})',
  createVoiceSeam: `() => ({
    status:()=>({last:{source:'none'}}), active:()=>null, cannot:()=>null, warm(){},
    stop(){ window.stops++; if (window.reading) Object.assign(window.reading,{state:'stopped',ended:true}); },
    read({voiceKey,sentences,press,prefetch,gapMs}){
      window.turns.push({voiceKey,texts:sentences.map(s=>s.text),press,prefetch,gapMs});
      return (window.reading = {state:'playing',ended:false,stop(){}});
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

/** The app's voice layer (no private preview), on a page whose body is `html`; `run` drives it in the page. `whole` is the
 * card's passage as the deck has it, where the page may ask for it. */
async function inApp(html, run, whole = null) {
  const { page, origin, close } = await openCorridorSourcePage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.route(origin + '/modules/voice-layer.mjs', (route) =>
      route.fulfill({ contentType: 'text/javascript', body: boundary }),
    );
    await page.evaluate(`(async () => {
      const {installVoiceLayer} = await import('/modules/voice-layer.mjs');
      const el=(tag,cls='',text='')=>Object.assign(document.createElement(tag),{className:cls,textContent:text});
      window.turns=[]; window.stops=0;
      window.client={ready:async()=>{},paired:()=>true,configured:()=>true};
      const host={document,el,tx:(ja,en)=>en,uiIcon:()=>el('i'),view:()=>'practice',passage:()=>null,
        quiet(){},cardRevealed:()=>false,bySelf:()=>false,
        deckWordReading:async()=>'もり',deckWordTerm:async()=>'森',deckCardPassage:async()=>${JSON.stringify(whole)}};
      document.body.innerHTML=${JSON.stringify(html)};
      const api=installVoiceLayer(host);
      window.fixture={api,
        mount:async()=>{api.mount(document);for(let i=0;i<6;i++)await Promise.resolve();},
        at:s=>document.querySelector(s), has:s=>!!document.querySelector(s)};
    })()`);
    const result = await page.evaluate(run);
    expect(errors).toEqual([]);
    return result;
  } finally {
    await close();
  }
}
const card = (kind, sentence, extra = '') =>
  `<div class="kp"><article class="kp-card" id="kp-card" data-kind="${kind}" data-card="w1:c1">` +
  `<div class="kp-chips"><span class="kp-eyebrow"><span class="kp-eyebrow-t">Recall</span></span></div>` +
  `<p class="kp-sentence" lang="ja">${sentence}</p>${extra}</article></div>`;
const press = async () => {
  const { mount, at, has } = window.fixture;
  await mount();
  if (!has('#kp-listen-front')) return { control: false, turns: window.turns };
  at('#kp-listen-front').click();
  return { control: true, turns: window.turns };
};

describe('the deck card front: the one control reads the whole front as printed', () => {
  test('read mode (the word printed and marked): every sentence of the passage, in order, by one press', async () => {
    const got = await inApp(
      card(
        'go',
        '朝は晴れていた。<span class="kp-s">私は<span class="kp-target">森</span>へ行きました。</span>帰りに雨が降った。',
      ),
      press,
    );
    expect(got.control).toBe(true);
    expect(got.turns).toHaveLength(1);
    expect(got.turns[0]).toMatchObject({
      texts: ['朝は晴れていた。', '私は森へ行きました。', '帰りに雨が降った。'],
      press: true,
      prefetch: 2,
      gapMs: 260,
      voiceKey: 'word:森',
    });
  }, 30000);

  test('穴埋め (a gap): the gap is a pause, and neither the hidden word nor the gap’s cue is asked for', async () => {
    const got = await inApp(
      card('go', '朝は晴れていた。私は<span class="kp-blank">〔もり〕</span>へ行きました。'),
      press,
    );
    expect(got.control).toBe(true);
    expect(got.turns[0].texts).toEqual(['朝は晴れていた。', '私は', 'へ行きました。']);
    expect(got.turns[0].texts.join('')).not.toMatch(/森|もり|〔|〕/u);
    expect(got.turns[0].gapMs).toBeGreaterThan(0);
  }, 30000);

  test('4択 (choices): the passage with its pause, never the choices', async () => {
    const got = await inApp(
      card(
        'go',
        '私は<span class="kp-blank">　　</span>へ行きました。',
        '<div class="kp-choices"><button class="kp-choice">森</button><button class="kp-choice">山</button></div>',
      ),
      press,
    );
    expect(got.turns[0].texts).toEqual(['私は', 'へ行きました。']);
  }, 30000);

  test('a character card (字: it prints how the missing kanji is read): the whole passage, as the back says it', async () => {
    const got = await inApp(
      card('ji', '彼は<span class="kp-blank">〔ざい〕</span>産を持つ。とても広い。'),
      press,
      '彼は財産を持つ。とても広い。',
    );
    expect(got.control).toBe(true);
    expect(got.turns[0].texts).toEqual(['彼は財産を持つ。', 'とても広い。']);
    expect(got.turns[0].voiceKey).toBe('word:森');
  }, 30000);

  test('a character card whose passage is not at hand keeps no control: the rest of the word alone would be read wrongly', async () => {
    const got = await inApp(
      card('ji', '彼は<span class="kp-blank">〔ざい〕</span>産を持つ。'),
      press,
    );
    expect(got).toEqual({ control: false, turns: [] });
  }, 30000);

  test('a second press stops the read, a third starts it again; the answer shown takes the control away', async () => {
    const got = await inApp(
      card('go', '朝です。<span class="kp-target">森</span>へ行きました。'),
      async () => {
        const { mount, at, has } = window.fixture;
        await mount();
        const control = at('#kp-listen-front');
        control.click();
        control.click();
        const afterSecond = { turns: window.turns.length, stops: window.stops };
        control.click();
        const afterThird = { turns: window.turns.length, stops: window.stops };
        at('#kp-card').insertAdjacentHTML(
          'beforeend',
          '<div class="kp-answer"><span class="kp-word"><span class="kp-term">森</span><span class="kp-reading">もり</span></span></div>',
        );
        await mount();
        return {
          afterSecond,
          afterThird,
          front: has('#kp-listen-front'),
          back: has('#kp-listen-word'),
        };
      },
    );
    expect(got).toEqual({
      afterSecond: { turns: 1, stops: 1 },
      afterThird: { turns: 2, stops: 1 },
      front: false,
      back: true,
    });
  }, 30000);
});

describe('deckFrontReads: the rule on its own', () => {
  it('reads each printed run as its sentences and skips nothing printed', () => {
    expect(
      deckFrontReads({ kind: 'go', pieces: ['一つ目。二つ目。', 'の後。'] }, spokenSentences),
    ).toEqual([{ text: '一つ目。' }, { text: '二つ目。' }, { text: 'の後。' }]);
    expect(deckFrontReads({ kind: 'bun', pieces: ['文法の文です。'] }, spokenSentences)).toEqual([
      { text: '文法の文です。' },
    ]);
  });
  it('a character card and an empty front have no control', () => {
    expect(deckFrontReads({ kind: 'ji', pieces: ['財産を持つ。'] }, spokenSentences)).toBe(null);
    expect(deckFrontReads({ kind: 'go', pieces: ['  ', 'ABC'] }, spokenSentences)).toBe(null);
  });
});

describe('a refusal for money is the press’s own (M18): the same word pressed again asks again', () => {
  const PAGE = 'http://127.0.0.1:18841';
  const run = (seam, options) =>
    new Promise((done) => {
      const states = [];
      seam.read({
        ...options,
        press: true,
        onState: (state, code) => {
          states.push(code ? `${state}:${code}` : state);
          if (['done', 'stopped', 'error'].includes(state)) done(states);
        },
      });
    });
  it.each([
    [429, 'day-budget'],
    [402, 'budget-exhausted'],
  ])(
    'a %s %s refusal, then three presses of the same word: the first asks the server again, and each is heard',
    async (status, error) => {
      const fake = await startFakeVoiceServer({ origins: [PAGE] });
      try {
        const asked = [];
        const client = createVoiceClient({
          store: createMemoryTokenStore(),
          fetch: (input, init = {}) => {
            if (String(input).endsWith('/v1/audio/speak'))
              asked.push(JSON.parse(init.body).segments[0].text);
            return fetch(input, { ...init, headers: { ...(init.headers || {}), Origin: PAGE } });
          },
        });
        const line = `Bunki voice code: ${fake.issue({ learner: 'test-learner' })} (10 minutes) · learner: test-learner · server: ${fake.origin}`;
        expect((await client.pair({ learner: line, code: '' })).ok).toBe(true);
        const heard = [];
        const player = {
          play: () => (heard.push(1), Promise.resolve('ended')),
          pause() {},
          resume() {},
          stop() {},
          setRate() {},
        };
        const seam = createVoiceSeam({ client, player, sleep: async () => {}, online: () => true });
        const word = { voiceKey: 'word:機械', sentences: [{ text: 'きかい' }], prefetch: 0 };
        fake.failNext({ status, error });
        expect((await run(seam, word)).at(-1)).toBe(`error:${error}`);
        expect(asked).toHaveLength(1);
        expect(seam.status().blocked).toBe(null);
        for (let i = 0; i < 3; i += 1) expect((await run(seam, word)).at(-1)).toBe('done');
        // the first answered press keeps its clip on this page; the presses after it play that clip with no new request
        expect(asked).toEqual(['きかい', 'きかい']);
        expect(heard).toHaveLength(3);
        // another word after the refusal is asked for too
        expect(
          (
            await run(seam, { voiceKey: 'word:時計', sentences: [{ text: 'とけい' }], prefetch: 0 })
          ).at(-1),
        ).toBe('done');
        expect(asked).toEqual(['きかい', 'きかい', 'とけい']);
      } finally {
        await fake.close();
      }
    },
  );
});
