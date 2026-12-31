/** M1, M2, M7: a saved article, a pasted text and a tutor-written reading are heard whole; a particle's page and a lesson's
 * word speak; and what a press started goes on until it is stopped, whatever word opens over it. The authored voice layer
 * runs in Node on a small DOM (support/voice-layer-page.mjs); no browser, no sound. */
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { voicePage } from './support/voice-layer-page.mjs';
import { textBlocks } from '../prototypes/corridor/modules/voice-layer.mjs';

describe('every article can be heard (M1)', () => {
  const PASTED = '一つ目の文です。二つ目の文です。\n\n見出し\n最後の文だ。';
  const rooms = {
    'publisher-body': (page) =>
      page.html('div', { class: 'publisher-body', id: 'publisher-body' }, PASTED),
    'source-body': (page) =>
      page.html('div', { class: 'publisher-body', id: 'source-reader-body' }, PASTED),
  };
  it.each(Object.keys(rooms))(
    '%s: one control over the text reads all of it, in order',
    async (rule) => {
      const page = await voicePage();
      page.view = 'publisher';
      const body = rooms[rule](page);
      page.show(page.html('main', {}, page.html('h1', {}, '題'), body));
      expect(page.marks()).toEqual([rule]);
      expect(page.mark(rule).nextElementSibling).toBe(body);
      expect(page.mark(rule).getAttribute('aria-label')).toBe('Listen to the whole passage');
      expect(page.reads).toEqual([]);
      page.mark(rule).click();
      expect(page.now().texts).toEqual([
        '一つ目の文です。',
        '二つ目の文です。',
        '見出し',
        '最後の文だ。',
      ]);
      expect(page.now().voiceKey).toMatch(/^article:text\.[0-9a-f]{40}$/u);
      page.mark(rule).click();
      expect(page.now()).toBe(null);
    },
  );

  it('a tutor-written reading: its tappable words are part of it, their readings and English are not', async () => {
    const page = await voicePage();
    const { html } = page;
    const word = html(
      'button',
      { class: 'airead-hit' },
      html('ruby', {}, '図書館', html('rt', {}, 'としょかん')),
    );
    page.show(
      html(
        'main',
        {},
        html(
          'div',
          { class: 'airead-body' },
          html('p', {}, '昨日、', word, 'に行った'),
          html('p', {}, 'So you can say 本を借りた。'),
        ),
      ),
    );
    page.mark('airead-body').click();
    expect(page.now().texts).toEqual(['昨日、図書館に行った', '本を借りた。']);
  });

  it('the read goes on while a word’s page opens over the text and the room is drawn again; another room ends it', async () => {
    const page = await voicePage();
    page.view = 'source-reader';
    const room = () => page.html('main', {}, rooms['source-body'](page));
    page.show(room());
    page.mark('source-body').click();
    const read = page.now();
    // corridor.js, retireCardAudioOnFaceChange: the page is about to be drawn again
    page.api.stop({ keepReader: false, screenChanged: true, keepBody: true });
    page.show(
      room(),
      page.html(
        'div',
        { id: 'sheet', 'data-node': 'word:森' },
        page.html('h2', { class: 'headword' }, '森'),
      ),
    );
    expect(page.now()).toBe(read);
    expect(page.mark('source-body').classList.contains('is-speaking')).toBe(true);
    // the control drawn again is the read's own: its press stops it
    page.mark('source-body').click();
    expect(page.now()).toBe(null);
    page.mark('source-body').click();
    page.view = 'today';
    page.api.stop({ keepReader: false, screenChanged: true, keepBody: true });
    expect(page.now()).toBe(null);
  });

  it('lines cut by a page’s width run on; headings, indents and finished sentences stand apart', () => {
    const pdf =
      '第一章\n昨日は朝から雨が降っていたので家で本を\n読んでいた。夕方になって雨が上がり、外へ\n出た。\n　次の日は晴れた。';
    expect(textBlocks(pdf)).toEqual([
      '第一章',
      '昨日は朝から雨が降っていたので家で本を読んでいた。夕方になって雨が上がり、外へ出た。',
      '次の日は晴れた。',
    ]);
  });
});

describe('every surface speaks (M2)', () => {
  it('a particle’s page says the particle as it sounds, without the label beside it', async () => {
    const page = await voicePage();
    const sheet = (...rest) =>
      page.html(
        'div',
        { id: 'sheet', 'data-node': rest.length ? 'particle:wa' : 'particle:ga' },
        page.html(
          'h2',
          { class: 'headword' },
          rest.length ? 'は' : 'が',
          page.html('span', { class: 'headword-alt' }, '　助詞'),
        ),
        ...rest,
      );
    page.show(sheet(page.html('p', { class: 'reading' }, 'わ')));
    page.mark('entry-headword').click();
    expect(page.now().texts).toEqual(['わ']);
    page.show(sheet());
    page.mark('entry-headword').click();
    expect(page.now().texts).toEqual(['が']);
  });

  const lessonFront = (page) =>
    vm.runInNewContext(corridorDeclarations('corridor.js', ['lessonFront']) + ';lessonFront', {
      el: page.el,
    });
  it.each([
    ['森', 'もり', ['森']],
    ['日', 'ニチ・ジツ・ひ', ['ニチ', 'ジツ', 'ひ']],
    ['食', 'ショク・た.べる', ['ショク', 'たべる']],
    ['すぐ', '', ['すぐ']],
  ])('a lesson’s %s says %s', async (word, reading, texts) => {
    const page = await voicePage();
    const face = page.html('div', { class: 'review-face' }, lessonFront(page)(word, reading));
    page.show(face);
    expect(page.reads).toEqual([]);
    page.mark('lesson-word').click();
    expect(page.now().texts).toEqual(texts);
  });
  it('a lesson’s kanji word with no reading to be had has no speaker, and no card front gains one by accident', async () => {
    const page = await voicePage();
    page.show(
      page.html('div', { class: 'review-face' }, lessonFront(page)('森', '')),
      page.html(
        'div',
        { class: 'review-face' },
        page.html('div', { class: 'review-front' }, 'もり'),
      ),
    );
    expect(page.marks()).toEqual([]);
  });
});

describe('a press while the sound is on its way', () => {
  it('leaves it on its way; once it sounds, a press stops it', async () => {
    const page = await voicePage();
    const box = page.html('button', { id: 'card-say' });
    page.show(
      page.html(
        'div',
        { class: 'chat-log' },
        page.html('p', { class: 'chat-turn tutor' }, '昨日は雨でした。'),
      ),
      box,
    );
    const press = {
      mark: () => page.mark('tutor-turn').click(),
      word: () => page.api.sayWord({ text: 'あめ', word: '飴', button: box }),
    };
    for (const name of ['mark', 'word']) {
      const before = page.reads.length;
      press[name]();
      const { session } = page.now();
      session.state = 'loading';
      press[name]();
      press[name]();
      expect(page.reads.length, name).toBe(before + 1);
      expect(session.ended, name).toBe(false);
      session.state = 'playing';
      press[name]();
      expect(session.ended, name).toBe(true);
    }
  });
});

describe('the silence that frees the audio element for a later clip', () => {
  it('is asked for inside the press on an article, and is not still sounding when the clip comes', async () => {
    const page = await voicePage();
    const { html } = page;
    page.view = 'reader';
    const word = html('span', { class: 'tok', 'data-index': '0' }, '雨が降った。');
    page.show(html('main', { id: 'reader' }, html('p', { class: 'reader-prose' }, word)));
    page.api.reader.toggle({ id: 'a1', title: '題', tokens: [{ s: '雨が降った。' }], paras: [] });
    expect(page.now().texts).toEqual(['雨が降った。']);
    expect(page.audio.asked).toEqual([expect.stringMatching(/^data:audio\/wav;base64,/u)]);
    expect(page.audio.paused).toBe(true);
  });
});

describe('only pause stops what a press started (M7)', () => {
  it.each(['reading', 'gloss'])(
    'keeps the inline %s in place while speech advances, then follows again',
    async (rung) => {
      const page = await voicePage();
      page.view = 'reader';
      page.window.innerHeight = 659;
      const { html } = page;
      const texts = ['機械です。', '雨が降った。', '晴れました。'];
      const words = texts.map((text, i) =>
        html('span', { class: 'tok', 'data-index': String(i) }, text),
      );
      const follows = [];
      for (const [i, word] of words.entries()) {
        word.getBoundingClientRect = () => ({ top: 600, bottom: 640 });
        word.scrollIntoView = () => follows.push(i);
      }
      page.show(html('main', { id: 'reader' }, html('p', { class: 'reader-prose' }, ...words)));
      page.api.reader.toggle({
        id: 'a1',
        title: '題',
        tokens: texts.map((s) => ({ s })),
        paras: [],
      });
      const { session } = page.now();
      session.request.onSentence(0);
      words[0].dataset.ladderRung = rung;
      session.request.onSentence(1);
      expect(words[1].hasAttribute('data-speaking')).toBe(true);
      expect(follows).toEqual([0]);
      delete words[0].dataset.ladderRung;
      session.request.onSentence(2);
      expect(follows).toEqual([0, 2]);
      expect(page.now().session).toBe(session);
    },
  );

  const chat = (page) =>
    page.html(
      'div',
      { class: 'chat-log' },
      page.html('p', { class: 'chat-turn tutor' }, '昨日は雨でした。'),
    );
  const slip = (page) => page.html('button', { id: 'mini-voice', class: 'mini-voice' });

  it('a word opened while a reply is said waits its turn: nothing says itself over it', async () => {
    const page = await voicePage();
    const word = slip(page);
    page.show(chat(page), word);
    page.mark('tutor-turn').click();
    const reply = page.now();
    expect(page.api.canSay('もり', '森')).toBe(false);
    page.api.sayWord({ text: 'もり', word: '森', button: word, automatic: true });
    expect(page.now()).toBe(reply);
    // his own press on the word's 音 is a press: it is said
    page.api.sayWord({ text: 'もり', word: '森', button: word });
    expect(page.now().texts).toEqual(['森']);
  });

  it('with nothing said, or only a word that said itself, an opened word speaks as before', async () => {
    const page = await voicePage();
    const [first, second] = [slip(page), slip(page)];
    page.show(chat(page), first, second);
    page.api.sayWord({ text: 'もり', word: '森', button: first, automatic: true });
    expect(page.now().texts).toEqual(['森']);
    expect(page.api.canSay('かわ', '川')).toBe(true);
    page.api.sayWord({ text: 'かわ', word: '川', button: second, automatic: true });
    expect(page.now().texts).toEqual(['川']);
    page.finish();
    page.mark('tutor-turn').click();
    page.finish();
    expect(page.api.canSay('もり', '森')).toBe(true);
  });

  it('a read whose own screen has gone holds nothing back', async () => {
    const page = await voicePage();
    const word = slip(page);
    page.show(chat(page), word);
    page.mark('tutor-turn').click();
    page.doc.querySelector('.chat-log').remove();
    expect(page.api.canSay('もり', '森')).toBe(true);
  });

  it('the word’s page says its word by itself only when nothing he pressed is being said', async () => {
    const page = await voicePage();
    const sheet = () =>
      page.html(
        'div',
        { id: 'sheet', 'data-node': 'word:森' },
        page.html('h2', { class: 'headword' }, '森'),
      );
    page.show(chat(page));
    page.mark('tutor-turn').click();
    const reply = page.now();
    page.api.opened({ t: 'word', id: '森' });
    page.body.append(sheet());
    page.api.mount(page.doc);
    expect(page.now()).toBe(reply);
    page.finish();
    page.doc.getElementById('sheet').remove();
    page.api.opened({ t: 'word', id: '森' });
    page.body.append(sheet());
    page.api.mount(page.doc);
    expect(page.now().texts).toEqual(['森']);
  });

  it('a slip that said nothing stops nothing when it closes', () => {
    const calls = [];
    let may = false;
    const node = { isConnected: true, parentElement: { querySelector: () => ({}) } };
    const stage = vm.runInNewContext(
      corridorDeclarations('corridor.js', ['stageVoiceSpoke', 'retireStage', 'sayStageWord']) +
        ';({ sayStageWord, retireStage })',
      {
        stageInk: null,
        S: { view: 'ai' },
        readAloud: { on: false },
        nonEmptyString: (value) => typeof value === 'string' && value !== '',
        wordVoice: () => 'on',
        voiceLayer: { canSay: () => may, articleOn: () => false },
        speakCardReading: (text) => calls.push(`say ${text}`),
        retireCardSpeech: () => calls.push('stop'),
        stopRecAudio: () => calls.push('stop recording'),
      },
    );
    const word = { surface: '森', reading: 'もり' };
    stage.sayStageWord(node, word, { automatic: true });
    stage.retireStage();
    expect(calls).toEqual([]);
    may = true;
    stage.sayStageWord(node, word, { automatic: true });
    stage.retireStage();
    expect(calls).toEqual(['say もり', 'stop', 'stop recording']);
  });

  const scales = (S, on) => {
    const calls = [];
    const note = (name) => () => calls.push(name);
    const { retireScaleTransients } = vm.runInNewContext(
      [
        corridorDeclarations('modules/return.mjs', ['retireScaleTransients']),
        corridorDeclarations('modules/voice.mjs', ['stopReadAloud']),
        corridorDeclarations('corridor.js', ['articleReadOn']),
        '({ retireScaleTransients })',
      ].join('\n'),
      {
        S,
        readAloud: { on: false },
        voiceLayer: { articleOn: () => on },
        stopPassageRead: note('stop'),
        cancelExcerptPlayback: note('excerpt'),
        retireScaleReturn() {},
        finishPageTransition() {},
        removeMini() {},
        clearWordLadder() {},
        clearReaderReadings() {},
        clearReaderSummons() {},
        stopSentenceListening() {},
      },
    );
    retireScaleTransients();
    return calls;
  };
  it('word to kanji to sentence inside the open article leaves its read going; elsewhere it stops as before', () => {
    expect(scales({ view: 'reader' }, true)).toEqual([]);
    expect(scales({ view: 'reader' }, false)).toEqual(['excerpt', 'stop']);
    expect(scales({ view: 'drift' }, true)).toEqual(['excerpt', 'stop']);
  });
  it('leaving the article ends its read where it is left: another passage, another room', () => {
    expect(corridorDeclarations('corridor.js', ['openPassage'])).toMatch(
      /if \(S\.passageId !== id\) \{\s*stopReadAloud\(\);/u,
    );
    expect(corridorDeclarations('corridor.js', ['render'])).toMatch(
      /if \(S\.view !== 'reader'\) stopReadAloud\(\);/u,
    );
  });
});
