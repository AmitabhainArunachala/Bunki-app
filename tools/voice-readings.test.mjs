/* global Response, URL */
/** A word is asked for as it is written, with its reading beside it, so that it keeps its pitch; in kana only where the
 * written word would be read as another (modules/voice-readings.mjs), on every surface. No provider: stand-ins only. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { speechText } from '../services/voice/speak.mjs';
import { createVoiceClient } from '../prototypes/corridor/modules/voice-client.mjs';
import { wordVoiceRequest } from '../prototypes/corridor/modules/voice-layer.mjs';
import {
  READ_OTHERWISE,
  spokenForm,
  spokenPhrase,
} from '../prototypes/corridor/modules/voice-readings.mjs';
import { voicePage } from './support/voice-layer-page.mjs';

describe('what is said for a word', () => {
  it('the written word, with its reading, where kana alone would lose the pitch', () => {
    for (const [word, reading] of [
      ['飴', 'あめ'],
      ['雨', 'あめ'],
      ['橋', 'はし'],
      ['箸', 'はし'],
      ['水', 'みず'],
      ['食べる', 'たべる'],
    ])
      expect(spokenForm(word, reading, reading)).toEqual({ text: word, reading });
  });

  it('the kana where nobody listened to the written word: a word outside the app’s own list, a form of one', () => {
    expect(spokenForm('検討', 'けんとう')).toEqual({ text: 'けんとう' });
    expect(spokenForm('食べた', 'たべた', '')).toEqual({ text: 'たべた' });
  });

  it('the kana where the written word is read as another, in every form of the word', () => {
    for (const [word, reading] of [
      ['辛い', 'からい'],
      ['辛かった', 'からかった'],
      ['訳', 'わけ'],
      ['市場', 'いちば'],
      ['経て', 'へて'],
      ['行った', 'おこなった'],
    ])
      expect(spokenForm(word, reading, reading)).toEqual({ text: reading });
    // the word the voice does say when it reads that writing
    expect(spokenForm('辛い', 'つらい', 'からい、つらい').text).toBe('辛い');
    expect(spokenForm('訳', 'やく', 'やく').text).toBe('訳');
  });

  it('the kana where the app’s own list reads the writing otherwise', () => {
    expect(spokenForm('人気', 'ひとけ', 'にんき')).toEqual({ text: 'ひとけ' });
    expect(spokenForm('人気', 'にんき', 'にんき').text).toBe('人気');
    expect(spokenForm('上手', 'うわて', 'じょうず')).toEqual({ text: 'うわて' });
  });

  it('a reading that is no single word stays as it is: several readings, a character’s sound, a kana word, a sentence', () => {
    expect(spokenForm('日', 'ニチ・ジツ・ひ')).toEqual({ text: 'ニチ・ジツ・ひ' });
    expect(spokenForm('駅', 'エキ')).toEqual({ text: 'エキ' });
    expect(spokenForm('コーヒー', 'コーヒー')).toEqual({ text: 'コーヒー' });
    expect(spokenForm('～流', 'りゅう')).toEqual({ text: 'りゅう' });
    expect(spokenForm('雨が降る。', '雨が降る。')).toEqual({ text: '雨が降る。' });
    // a loose radical is a sign: only its name can be said
    expect(spokenForm('⺮', 'たけかんむり', 'たけかんむり')).toEqual({ text: 'たけかんむり' });
  });

  it('a phrase is said as written, unless one of its words is read otherwise', () => {
    expect(spokenPhrase('橋を渡る', 'はしをわたる')).toEqual({
      text: '橋を渡る',
      reading: 'はしをわたる',
    });
    expect(spokenPhrase('辛いカレー', 'からいカレー')).toEqual({ text: 'からいカレー' });
    expect(spokenPhrase('お礼を言う', 'おれいをいう')).toEqual({ text: 'おれいをいう' });
    expect(spokenPhrase('辛抱する', 'しんぼうする').text).toBe('辛抱する');
    expect(spokenPhrase('先生に会う', 'せんせいにあう').text).toBe('先生に会う');
    expect(spokenPhrase('雨の日', '')).toEqual({ text: '雨の日' });
  });

  it('the list holds words of the app’s own public list and nothing else', () => {
    const { words } = JSON.parse(
      readFileSync(
        new URL('../prototypes/corridor/data/share_alike/words.json', import.meta.url),
        'utf8',
      ),
    );
    const parts = READ_OTHERWISE.split(' ');
    expect(parts.length % 2).toBe(0);
    for (let at = 0; at < parts.length; at += 2)
      expect(words[parts[at]]?.r.split(/[^\p{L}ー]+/u), parts[at]).toContain(parts[at + 1]);
  });
});

describe('the request', () => {
  it('carries the written word as its text and the reading in the contract’s own place, and the server takes it', async () => {
    const sent = [];
    const client = createVoiceClient({
      endpoint: { origin: 'https://bunki.test', available: async () => true, known: () => true },
      fetch: async (url, init) => {
        sent.push(JSON.parse(init.body));
        return new Response(Uint8Array.of(1), { headers: { 'content-type': 'audio/mpeg' } });
      },
    });
    const { text, reading, voiceKey } = wordVoiceRequest('あめ', '飴', null, 'あめ');
    await client.speak({ text, reading, voiceKey });
    expect(voiceKey).toBe('word:飴');
    expect(sent[0].segments).toEqual([
      {
        language: 'ja',
        text: '飴',
        pronunciationDirectives: [{ start: 0, end: 1, reading: 'あめ' }],
      },
    ]);
    expect(speechText(sent[0])).toEqual({ text: '飴' });
  });

  it('a word’s page, a phrase and a word box ask for the written word; 辛い and a rarer reading for their kana', async () => {
    const page = await voicePage();
    const sheet = (word, reading) =>
      page.html(
        'div',
        { id: 'sheet', 'data-node': `word:${word}` },
        page.html('h2', { class: 'headword', 'data-entry-reading': reading }, word),
        page.html(
          'div',
          { class: 'use-phrase' },
          page.html('p', { class: 'use-ja', 'data-kana': `${reading}がある` }, `${word}がある`),
        ),
      );
    for (const [word, reading, said] of [
      ['飴', 'あめ', '飴'],
      ['辛い', 'からい', 'からい'],
      ['人気', 'ひとけ', 'ひとけ'],
    ]) {
      const box = page.html('button', { id: 'mini-voice', class: 'mini-voice' });
      page.show(sheet(word, reading), box);
      page.mark('entry-headword').click();
      expect(page.now().texts, word).toEqual([said]);
      page.finish();
      page.api.sayWord({ text: reading, word, button: box });
      expect(page.now().texts, word).toEqual([said]);
      page.finish();
    }
    page.show(sheet('飴', 'あめ'));
    page.mark('phrase').click();
    expect(page.now().texts).toEqual(['飴がある']);
  });

  it('what is drawn beside the app finds the one voice of the page, and is told when it is there', async () => {
    const page = await voicePage();
    expect(page.window.__BUNKI_SAY).toBe(page.api);
    expect(page.told).toEqual(['bunki-say']);
  });
});
