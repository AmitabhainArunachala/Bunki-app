/* global document, window, localStorage, Audio, parent, addEventListener, removeEventListener, setTimeout, console */
/** The entry on a page of its own: it plays the recordings, keeps the reader's cards in this browser, and passes both on. */
import { mount } from './mount.mjs';
import { KEY, createStudy } from './study.mjs';

export function start(host, word, css) {
  const framed = parent !== window;
  const post = (m) => framed && parent.postMessage(m, '*');
  const memory = new Map();
  let around = false;
  const storage = {
    getItem(k) {
      try {
        return localStorage.getItem(k) ?? memory.get(k) ?? null;
      } catch {
        return memory.get(k) ?? null;
      }
    },
    setItem(k, v) {
      memory.set(k, v);
      let ok = around;
      try {
        localStorage.setItem(k, v);
        ok = true;
      } catch {
        /* a private window, or a frame with no storage */
      }
      post({ bunki: 'keep', key: k, value: v });
      if (!ok) throw new Error('nothing here keeps a record');
    },
  };
  const keep = {
    get: (k) => storage.getItem(k),
    set(k, v) {
      try {
        storage.setItem(k, v);
      } catch {
        /* it holds until the page closes */
      }
    },
  };
  /* Only recordings in the word's own approved voice. A line without one stays silent; no machine voice stands in. */
  const player = new Audio();
  const say = (t) => {
    const id = word.voice?.[t];
    player.pause();
    player.dataset.say = id ? t : '';
    if (!id) {
      console.warn(`no recording: ${t}`);
      return false;
    }
    player.src = `voice/${id}.mp3`;
    player.play().catch(() => {
      /* the next tap plays it */
    });
    return true;
  };
  let over = null; // what to tell the reader of all of it when it ends
  const hearAll = (lines, _, onLine, onEnd) => {
    if (over) over(false);
    if (!lines) return;
    let i = -1;
    const next = () => {
      i += 1;
      if (i >= lines.length) {
        over(true);
        return;
      }
      onLine(i);
      if (!say(lines[i])) next();
    };
    const lost = () => over?.(false);
    over = (finished) => {
      over = null;
      player.removeEventListener('ended', next);
      player.removeEventListener('error', lost);
      player.pause();
      onEnd(finished);
    };
    player.addEventListener('ended', next);
    player.addEventListener('error', lost);
    next();
  };
  const study = createStudy({ storage, tell: (row) => post({ bunki: 'save', word: word.data.word, ...row }) });
  const ask = (prompt) =>
    new Promise((ok, no) => {
      const here = async () => {
        try {
          const s = await window.claude?.use?.('sample');
          if (!s) throw new Error('off');
          ok((await s(prompt)).text);
        } catch (e) {
          no(e);
        }
      };
      if (!framed) {
        here();
        return;
      }
      const id = `q${Date.now()}`;
      let heard = false;
      const on = (e) => {
        if (e.source !== parent || e.data?.id !== id) return;
        if (e.data.bunki === 'heard') heard = true;
        if (e.data.bunki === 'answer') {
          removeEventListener('message', on);
          if (e.data.text) ok(e.data.text);
          else no(Object.assign(new Error('off'), { code: e.data.error }));
        }
      };
      addEventListener('message', on);
      post({ bunki: 'ask', id, prompt });
      setTimeout(() => {
        if (heard) return;
        removeEventListener('message', on);
        here();
      }, 1200);
    });
  const view = mount(host, word, { base: '', works: '../works/', css, say, hearAll, keep, study, ask, player });
  /* the copy kept by the page around this one: practice and cards are joined, nothing of either is dropped */
  addEventListener('message', (e) => {
    if (e.source !== parent || e.data?.bunki !== 'state' || typeof e.data.items !== 'object') return;
    around = Boolean(e.data.keeps);
    for (const [k, v] of Object.entries(e.data.items ?? {})) {
      if (typeof v !== 'string') continue;
      if (k === KEY) study.join(v);
      else if (storage.getItem(k) == null) keep.set(k, v);
    }
    view.refresh();
  });
  post({ bunki: 'hello' });
  document.title = word.data.word;
  return { ...view, player };
}
