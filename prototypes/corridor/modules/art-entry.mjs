/* global document, fetch, requestAnimationFrame, requestIdleCallback, setTimeout */
/**
 * The art entry of a word, standing in the word's own page under the page's bar.
 *
 * The page stays the app's: its headword, reading and first meaning are drawn as ever (hidden from the eye, since the
 * entry shows them itself), and so is its bar with the one Save. The page's foot (the three marks, Make a card, Practice
 * once) stays back while the entry stands: Save already keeps the word, makes its card and offers the lists. The entry
 * only shows and speaks. It writes nothing to the study record.
 *
 * A word has an entry only when `word-entries/index.json` names its dictionary number and its reading. Anything missing
 * (no index, a file that will not load, another entry of the same spelling) leaves the page as it was.
 *
 *   sheet.dataset.art   opening  the entry is on its way: the page's own body stays back, so it never flashes
 *                       on       the entry stands
 *                       off      he asked for the old page
 *
 * A word touched on a study card brings the sentence it stood in. It stands in the entry's head, drawn by the app's own hand
 * (`print`, as on the old page), so its words answer as every sentence's do.
 */
const STYLE = `
#sheet .art-entry { display: none; }
#sheet:is([data-art='on'], [data-art='opening']) { overflow: hidden; border-block-end-width: 0 !important; }
#sheet:is([data-art='on'], [data-art='opening']) > .art-entry {
  display: block; position: absolute; grid-area: auto !important; inset: 0; z-index: 2;
  width: auto !important; max-width: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; background: none;
}
#sheet:is([data-art='on'], [data-art='opening']) > :not(.sheet-bar, .scale-thread, .art-entry, h2.headword, p.reading, p.word-lead) { display: none !important; }
#sheet[data-sheet-side]:is([data-art='on'], [data-art='opening']) > .scale-thread { display: none !important; }
#sheet:is([data-art='on'], [data-art='opening']) > :is(h2.headword, p.reading, p.word-lead) {
  position: absolute !important; width: 1px !important; height: 1px !important; margin: -1px !important; padding: 0 !important;
  overflow: hidden !important; clip-path: inset(50%); white-space: nowrap; border: 0 !important;
}
#sheet > .art-entry > .art-met .example-hit { color: var(--mark, inherit); font-weight: 800; white-space: nowrap; }
html:has(#sheet:is([data-art='on'], [data-art='opening'])) > body > .cut-word { display: none; } /* the app's travelling word has no headline to land on here */
/* From 768 px the entry brings one bar of its own under the app's. The app's stands to the window's edges like the entry
   under it, and the path of rooms stays back: Back and Home are in the bar, the word is on the page. */
@media (min-width: 768px) {
  #sheet:is([data-art='on'], [data-art='opening']) > .scale-thread { display: none !important; }
  html:not(#\\#):not(#\\#) #sheet:is([data-art='on'], [data-art='opening']) > .sheet-bar { padding-inline: 24px !important; }
}
.ws-actions-row > .sheet-art-toggle { margin-inline-start: auto; min-height: 44px; padding: 0 6px; border: 0; background: none; font: inherit; color: var(--color-muted, currentColor); text-decoration: underline; text-underline-offset: 4px; }
.ws-actions-row > .sheet-art-toggle:is(:hover, :focus-visible) { color: var(--color-ink, currentColor); }
`;

export function createArtEntries({
  home = new URL('word-entries/', document.baseURI).href,
  tx, provider = null, say, known = () => null, openWord, openKanji, touchWord = null, moved = () => {}, sign = () => null, keep, arrived = () => {},
}) {
  let entries = [];
  let shared = null;
  const words = new Map(); // slug -> Promise of its entry
  const here = new Map(); // slug -> the entry, once it has arrived
  let parts = null;

  const get = async (path, as) => {
    const r = await fetch(home + path);
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r[as]();
  };
  /** A recording is admitted by the lock's own rule: its provider's model, in a voice the lock lists. */
  const admitted = (sound) => !!provider && !!sound && sound.model === provider.model && Object.hasOwn(provider.voices, sound.voice);

  const common = () => (shared ??= Promise.all([import(`${home}shared/mount.mjs`), get('shared/entry.css', 'text')]).then(([m, css]) => {
    if (!document.querySelector('link[data-art-fonts]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `${home}shared/fonts.css`;
      link.dataset.artFonts = '';
      document.head.append(link);
    }
    parts = { mount: m.mount, css };
    return parts;
  }).catch((e) => { shared = null; throw e; }));
  const load = (hit) => {
    if (!words.has(hit.slug)) {
      words.set(hit.slug, Promise.all([common(), get(`${hit.slug}/entry.json`, 'json')]).then(([, word]) => {
        here.set(hit.slug, word);
        return word;
      }).catch((e) => { words.delete(hit.slug); throw e; }));
    }
    return words.get(hit.slug);
  };

  const admits = (src) => {
    if (!src.startsWith(home) || !src.endsWith('.mp3')) return false;
    const [slug, folder, file] = src.slice(home.length).split('/');
    const hit = entries.find((e) => e.slug === slug);
    return folder === 'voice' && admitted(hit?.sound) && Object.values(here.get(slug)?.voice ?? {}).includes(file.slice(0, -4));
  };

  const ready = get('index.json', 'json').then((index) => {
    if (index?.v !== 1 || !Array.isArray(index.entries)) return;
    entries = index.entries.filter((e) => e && e.word && e.reading && e.seq && /^[a-z0-9-]+$/u.test(e.slug));
    if (!entries.length) return;
    const style = document.createElement('style');
    style.dataset.artEntry = '';
    style.textContent = STYLE;
    document.head.append(style);
    (globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 1500)))(() => { common().catch(() => {}); });
    arrived();
  }).catch(() => { /* no entries here */ });

  const find = (word, reading) => entries.filter((e) => e.word === word && e.reading === reading);
  const states = new WeakMap(); // stack node -> { off, view }: outlives every redraw and a return by Back
  const stateOf = (node) => {
    if (!states.has(node)) states.set(node, { off: false, view: {} });
    return states.get(node);
  };

  const show = (sheet, node, value) => {
    const s = stateOf(node);
    sheet.dataset.art = s.off ? 'off' : value;
  };
  /** Between the entry and the page as it was: "Old page" is the entry's last line, "Art page" stands in the old page's
   * foot. Both pages stand in the document, so nothing is drawn again. */
  const turn = (at, node, off) => {
    if (!at) return;
    stateOf(node).off = off;
    show(at, node, at.querySelector(':scope > .art-entry')?.shadowRoot ? 'on' : 'opening');
    at.scrollTop = 0;
  };
  const toggle = (sheet, node) => {
    const row = sheet.querySelector('[data-word-sheet-footer] > .ws-actions-row');
    if (!row || row.querySelector('.sheet-art-toggle')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sheet-art-toggle';
    b.textContent = tx('絵のページ', 'Art page');
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      turn(b.closest('#sheet'), node, false);
    });
    row.append(b);
  };
  const leave = (sheet) => {
    delete sheet.dataset.art;
    sheet.querySelector('.ws-actions-row > .sheet-art-toggle')?.remove();
    sheet.querySelector(':scope > .art-entry')?.remove();
  };

  /** The sentence the word stood in on his study card, out of the card's whole passage. */
  const metSentence = (examples) => {
    const ex = examples?.find((one) => one.own && !one.passage && one.targetOffset >= 0);
    if (!ex) return null;
    const ends = (at) => /[。！？!?]/u.test(ex.tokens[at].s) || (/^[」』）)]+$/u.test(ex.tokens[at].s) && at > 0 && ends(at - 1));
    let from = ex.targetOffset;
    while (from > 0 && !ends(from - 1)) from -= 1;
    let to = ex.targetOffset + 1;
    while (to < ex.tokens.length && !(ends(to - 1) && !ends(to))) to += 1;
    return { ...ex, tokens: ex.tokens.slice(from, to), targetOffset: ex.targetOffset - from };
  };
  /** That sentence as the app itself prints one, in the place the entry's head keeps for it. A redraw prints it again when the
   * dictionary has brought more, never under a word he is on. */
  const met = (host, node, examples, print) => {
    const ex = node.roomWord === true && print && metSentence(examples);
    const old = host.querySelector(':scope > .art-met');
    if (!ex) {
      // A redraw reuses the mounted entry, including the caption and speaker in its shadow root.
      if (old) { old.remove(); host.shadowRoot?.querySelector('.met')?.remove(); }
      return;
    }
    if (old?.contains(document.activeElement)) return;
    const line = document.createElement('span');
    line.className = 'art-met';
    line.slot = 'met';
    line.lang = 'ja';
    line.dataset.sentence = ex.tokens.map((token) => token.s).join('');
    print(line, ex.tokens, { example: ex, targetId: node.id, matches: (token) => token === ex.tokens[ex.targetOffset], contextId: 'bank' });
    if (!old) host.append(line);
    else if (old.innerHTML !== line.innerHTML) old.replaceWith(line);
  };
  const HEAD_END = '<div class="study">'; // the entry's own foot of its head, hidden in the app
  const metPlace = () => `<div class="met" style="margin-top:18px"><p class="ja" data-words="1"><slot name="met"></slot><span class="end"></span></p><p class="from">${tx('カードの文', 'The sentence on your card')}</p></div>`;

  const draw = (host, hit, node, word) => {
    if (host.shadowRoot) return;
    const sentence = host.querySelector(':scope > .art-met')?.dataset.sentence;
    if (sentence) word = { ...word, html: word.html.replace(HEAD_END, () => metPlace() + HEAD_END) };
    const s = stateOf(node);
    const base = `${home}${hit.slug}/`;
    const voice = admitted(hit.sound) ? word.voice ?? {} : {};
    const clip = (text) => ({ text, src: `${base}voice/${voice[text]}.mp3` });
    parts.mount(host, word, {
      base,
      works: `${home}works/`,
      css: parts.css,
      state: s.view,
      openWide: true,
      keep,
      known,
      can: (reading) => Boolean(voice[reading]) || reading === hit.reading, // the word itself always sounds (say)
      say(reading, by) {
        const id = voice[reading];
        if (id) say({ lines: [clip(reading)], word: hit.word, button: by });
        if (id || reading !== hit.reading) return !!id;
        // no recording of its own: the word's sound is the one the app has for every word (voice-layer.mjs)
        const own = host.closest('#sheet')?.querySelector(':scope > .voice-say[data-voice-say="entry-headword"]');
        own?.click();
        return !!own;
      },
      // all of it: the same button pressed again is the app's own stop
      hearAll: Object.keys(voice).length ? (lines, by, onLine, onEnd) => {
        say({ lines: (lines ?? []).map(clip), word: hit.word, button: by, onLine, onEnd: onEnd && ((state) => onEnd(state === 'done')) });
      } : null,
      open: (w, r) => openWord(w, r, host),
      ...(touchWord ? { word: touchWord, moved, sign: (line) => sign(line, hit.word) } : {}),
      kanji: (c) => openKanji(c, host),
      old: () => turn(host.closest('#sheet'), node, true),
    });
    const speaker = sentence && sign(sentence, hit.word);
    if (speaker) {
      speaker.classList.add('sign');
      host.shadowRoot.querySelector('.met .end')?.append(speaker);
    }
    // a press inside the entry is the entry's own: the page under it takes none of them for a touch on empty paper
    host.addEventListener('click', (e) => e.stopPropagation());
  };

  /**
   * Called at the end of a word page's drawing. `owner` is the page on screen when this is a redraw, else the page itself.
   * `seq` is the dictionary number the page has settled on. Until it has one, only a word whose spelling and reading name a
   * single entry (`sole`) is drawn; any other waits for the number, and `settled` ends the wait.
   */
  const failed = new Map(); // slug -> when it did not load
  const RETRY = 15_000;
  function place(sheet, owner, node, { word, reading, seq = null, settled = false, examples, print }) {
    const hits = find(word, reading);
    const numbered = seq != null && seq !== '';
    const hit = numbered ? hits.find((e) => String(e.seq) === String(seq)) : hits.length === 1 && !settled ? hits[0] : null;
    // a page that has just come back because its entry did not load is not hidden again by the redraw that follows
    if (!hit || performance.now() - (failed.get(hit.slug) ?? -RETRY) < RETRY) {
      if (owner !== sheet && owner.dataset.art) leave(owner);
      return;
    }
    const sure = numbered || hit.sole === true;
    const host = document.createElement('section');
    host.className = 'art-entry';
    host.dataset.slug = hit.slug;
    host.setAttribute('aria-label', `${word} ${reading}`);
    sheet.append(host);
    const was = owner !== sheet ? owner.querySelector(':scope > .art-entry') : null;
    const at = was?.dataset.slug === hit.slug ? was : host;
    met(at, node, examples, print);
    const sheets = new Set([sheet, owner]);
    const now = (value) => { for (const s of sheets) show(s, node, value); };
    // an entry that arrives late stands only where its place still is: the page may have gone back to its own text since
    const stand = () => { for (const s of sheets) if (s.querySelector(':scope > .art-entry')?.shadowRoot) show(s, node, 'on'); };
    for (const s of sheets) toggle(s, node);
    if (at.shadowRoot) { now('on'); return; }
    now('opening');
    const word0 = here.get(hit.slug);
    if (sure && word0 && parts) {
      // the page's bar and paper first, the entry in the next frame: together they would hold one frame up
      requestAnimationFrame(() => { draw(at, hit, node, word0); stand(); });
      return;
    }
    load(hit).then((w) => {
      if (!sure) return; // the redraw that brings the number draws it
      draw(at, hit, node, w);
      stand();
    }).catch((e) => {
      console.warn('art entry', hit.slug, e);
      failed.set(hit.slug, performance.now());
      for (const s of sheets) leave(s);
    });
  }

  return { ready, place, has: (word, reading) => find(word, reading).length > 0, admits };
}

/** The entries wired to the app (corridor.js): what a press on a line, a word or a kanji does there. */
export function wireArtEntries({ tx, go, provider, known, voice, hush, quiet, redraw, touchWord, moved }) {
  return createArtEntries({
    tx,
    provider,
    known,
    // his tap on a line of the entry: the word's own 音 lets go of the same lanes first (speakCardReading)
    say({ lines, word, button, onLine, onEnd }) {
      const layer = voice();
      // nothing to say is the entry's own stop, whether the line is loading or sounding
      if (!lines.length) { hush(); return; }
      if (layer?.tapLoading?.(button)) return;
      if (layer?.tapSpeaking?.(button)) { hush(); return; }
      hush();
      quiet();
      if (!layer?.sayStored({ lines, word, button, onLine, onEnd })) onEnd?.('stopped');
    },
    openWord: (word, reading, invoker) => go({ t: 'word', id: word, ...(reading ? { reading } : {}) }, { invoker }),
    openKanji: (char, invoker) => go({ t: 'kanji', id: char }, { invoker }),
    touchWord,
    moved,
    // the speaker every example in the app has, for a sentence of the entry
    sign: (line, word) => voice()?.lineMark?.(line, word) ?? null,
    // how he likes the page to stand (its width, the level of its sentences): this device's own, never his record
    keep: {
      get(key) { try { return localStorage.getItem(key); } catch { return null; } },
      set(key, value) { try { localStorage.setItem(key, value); } catch { /* it holds until the page closes */ } },
    },
    // a word's page already open when the list of entries arrives takes its entry now
    arrived: redraw,
  });
}
