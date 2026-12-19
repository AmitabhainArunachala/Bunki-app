// BUNKI Living World — Calm, Beginner-First Unified Modal Controller
// - Real history back-stack ("‹ Back to 感情" -> never strands you when clicking a kanji or sibling!)
// - Single plain-English progress bar ("1 · Story — 2 · Parts — 3 · Practice")
// - Real animated 3-beat "Watch it form" visual & spoken assembly stage
// - Position-aware zero-spoiler Step 1 (left / right / top / bottom) + beginner hints
// - Beginner-readable N5-N3 sentences with toggleable ruby furigana
// - Pure-hiragana recall with ZERO spoilers, ZERO fake FSRS writes, wired to Bunki's ONE FSRS-6 engine!

import { LwBackdropGL, LwReliefGL } from './lw-gl.mjs';
import { strokeReader, strokePaths, wordImpression } from './lw-strokes.mjs';
import { LwAudio } from './lw-foley.mjs';
import { LwTensionOverlay } from './lw-particles.mjs';
import { carrySkyWord, currentFamily, inspectLetter, indexComparison, plainReadingPrompt, practisedInWord, resolveLivingEntry, resolveSheetWord, acceptedReadings, cardIdentity, FLAGSHIP_KANJI, radicalMeta } from './lw-data.mjs';
import { romajiToHiragana, normalizeReadingAnswer } from '../modules/romaji-kana.mjs';

const HERE = new URL('.', import.meta.url);
const EFFECT_INDEX = { water: 0, sun: 1, heart: 2, grain: 3, still: 4 };
const NIGHT_THEMES = new Set(['yoru', 'rokusho', 'nami', 'hakuu']);

const SPK_SVG = `<svg class="lw-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9.5 9.5 0 0 1 0 14"/></svg>`;

function ensureCss() {
  const existing = document.querySelector('link[data-lw-css]');
  if (existing) {
    return existing.sheet ? Promise.resolve() : new Promise((ok) => { existing.addEventListener('load', ok, { once: true }); setTimeout(ok, 400); });
  }
  return new Promise((ok) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('lw.css', HERE).href;
    link.dataset.lwCss = '';
    link.addEventListener('load', () => ok(), { once: true });
    link.addEventListener('error', () => ok(), { once: true });
    document.head.append(link);
    setTimeout(ok, 600);
  });
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
}

function wrapJaHtml(s) {
  return escapeHtml(s).replace(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]+/g, (m) => `<span class="lw-ja" lang="ja">${m}</span>`);
}

// An unsegmented glyph stays intact. The numbered dictionary index is
// evidence for a comparison, never evidence for a split or an etymology.
function indexShapeHint(entry, host, tx) {
  const shape = host.describePart?.(entry.primaryKanji)?.form || host.getKanji?.(entry.primaryKanji)?.radChar || entry.radical.char;
  return shape ? tx(`「${shape}」の形を、三つの字の中でさがしましょう。`,
    `Look for the shape ${shape} inside the three kanji.`) : tx('同じ形を探しましょう。', 'Look for the same shape.');
}

function renderIndexCheck(el, entry, exercise, tx, current, partOf = null) {
  const char = entry.primaryKanji;
  const choices = el('s1-choices');
  const line = el('s1-fb');
  const next = el('btn-s1-next');
  const hint = el('btn-s1-hint');
  const title = el('s1-mean');
  el('s1-frame').textContent = char;
  choices.replaceChildren();
  next.classList.toggle('lw-hidden', !!exercise);
  hint.classList.toggle('lw-hidden', !exercise);
  line.textContent = '';
  if (!exercise) {
    const filed = partOf?.(char);
    title.textContent = filed
      ? tx(`「${char}」の部首は「${filed.form}」（${filed.name}）です。`, `A kanji dictionary lists ${char} under ${filed.form} (${filed.name}).`)
      : tx('この字の形を見てみましょう。', 'Look at its shape, then read it in a sentence.');
    return;
  }

  // a part is asked for by the name a learner will meet (つちへん), with its shape beside it
  const own = partOf?.(char);
  const called = (part) => `${part.form || part.glyph} ${part.name}`;
  title.textContent = own?.name
    ? tx(`「${char}」の部首は「${called(own)}」。同じ部首の字はどれですか？`, `${char} has ${called(own)} in it. Which of these has ${own.form} too?`)
    : tx('辞書で同じ部首を引くと、どの字が見つかりますか？', 'Which character is listed under the same radical?');
  let solved = false;
  const buttons = [];
  for (const option of exercise.choices) {
    const button = choices.ownerDocument.createElement('button');
    button.type = 'button';
    button.lang = 'ja';
    button.className = 'lw-cbtn lw-index-option';
    button.textContent = option.char;
    button.addEventListener('click', () => {
      if (solved || !current() || button.parentNode !== choices) return;
      if (option.char === exercise.answer) {
        solved = true;
        button.classList.add('is-correct');
        button.lang = tx('ja', 'en');
        button.setAttribute('aria-label', tx(`${option.char}、正解。部首は${exercise.radical}。`,
          `${option.char}, correct. Indexed under ${exercise.radical}.`));
        for (const item of buttons) item.setAttribute('aria-disabled', 'true');
        hint.classList.add('lw-hidden');
        next.classList.remove('lw-hidden');
        line.textContent = own?.name
          // 堂 has 土 as 場 does, but not つちへん: the name is shared only where the place is
          ? partOf?.(option.char)?.name === own.name
            ? tx(`そうです。「${char}」も「${option.char}」も${own.name}（${exercise.radical}）の字です。`,
              `Yes. ${char} and ${option.char} both have ${own.name} (${exercise.radical}, ${own.english.toLowerCase()}).`)
            : tx(`そうです。「${char}」も「${option.char}」も部首は「${exercise.radical}」です。`,
              `Yes. ${char} and ${option.char} both have ${exercise.radical} (${own.english.toLowerCase()}).`)
          : tx(
            `「${char}」も「${option.char}」も、部首は「${exercise.radical}」です。`,
            `${char} and ${option.char} are both indexed under ${exercise.radical}.`,
          );
      } else {
        button.classList.add('is-wrong');
        button.lang = tx('ja', 'en');
        button.setAttribute('aria-label', tx(`${option.char}、部首は${option.radical}。`,
          `${option.char}, indexed under ${option.radical}.`));
        const other = partOf?.(option.char);
        line.textContent = own?.name && other?.name
          ? tx(`「${option.char}」の部首は${other.name}（${option.radical}）。もう一度選んでみましょう。`,
            `${option.char} has ${other.name} (${option.radical}, ${other.english.toLowerCase()}) instead. Try another.`)
          : tx(
            `「${option.char}」の部首は「${option.radical}」。もう一度選んでみましょう。`,
            `${option.char} is indexed under ${option.radical}. Try another character.`,
          );
      }
    });
    buttons.push(button);
    choices.append(button);
  }
}

let activeModal = null;

// One app, one set of materials: the room is made of the paper, the bar and the inks of the page it was opened from,
// whichever of the looks that page wears. Read off the page itself, so there is no second table of colours to keep.
function wearThePage(dialog) {
  const sheet = document.querySelector('#sheet:not([hidden])');
  const strip = sheet?.querySelector('.sheet-bar') || document.querySelector('.chrome');
  if (!sheet || !strip) return false;
  const paper = getComputedStyle(sheet), bar = getComputedStyle(strip);
  const ink = paper.getPropertyValue('--ed-ink').trim(), ground = paper.getPropertyValue('--ed-paper').trim();
  if (!ink || !ground || paper.backgroundImage === 'none') return false;
  const material = ['backgroundImage', 'backgroundColor', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat', 'backgroundBlendMode'];
  for (const name of material) dialog.style[name] = paper[name];
  if (/rgba?\(0, 0, 0, 0\)|transparent/.test(paper.backgroundColor)) dialog.style.backgroundColor = getComputedStyle(document.body).backgroundColor;
  const own = dialog.querySelector('.lw-bar');
  for (const name of [...material, 'borderBottom', 'boxShadow', 'color']) own.style[name] = bar[name];
  const set = (name, value) => { if (value) dialog.style.setProperty(name, value); };
  set('--lw-page-ink', ink);
  set('--lw-page-card', ground);
  set('--lw-page-rule', paper.getPropertyValue('--ed-rule-light').trim());
  set('--lw-page-accent', paper.getPropertyValue('--accent').trim());
  set('--lw-page-serif', paper.getPropertyValue('--serif').trim());
  set('--lw-page-sans', getComputedStyle(document.body).fontFamily);
  // the page's own main button, asked for its two colours and taken away again
  const key = document.createElement('button');
  key.className = 'ws-act-btn ws-act-primary';
  key.hidden = true;
  sheet.append(key);
  const worn = getComputedStyle(key);
  const keyColour = worn.backgroundColor;
  set('--lw-page-key', keyColour);
  set('--lw-page-key-ink', worn.color);
  key.remove();
  // the strokes of the large kanji are cut in the page's own metal, its radical in the page's seal
  const mix = (value) => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number).map((x) => (/^color\(/.test(value) ? x : x / 255));
  const probe = document.createElement('i');
  sheet.append(probe);
  const read = (value) => { probe.style.color = value; return mix(getComputedStyle(probe).color); };
  const tone = read(ink);
  const colours = { dark: tone[0] * 0.3 + tone[1] * 0.59 + tone[2] * 0.11 > 0.5, key: mix(keyColour), radical: read('var(--lw-hit, var(--accent))') };
  probe.remove();
  return colours;
}

// Labels share a script. The dictionary spelling of each reading still goes to submitPlain.
function readingChoices(entry, pool) {
  const seen = new Set(acceptedReadings(entry).map(normalizeReadingAnswer));
  const chips = [entry.reading];
  for (const reading of Array.isArray(pool) ? pool : []) {
    if (typeof reading !== 'string' || !/^[ぁ-ゖァ-ヶー]+$/.test(reading)) continue;
    const key = normalizeReadingAnswer(reading);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    chips.push(reading);
    if (chips.length === 4) break;
  }
  // Never pad a short pool or offer the answer as a one-button quiz.
  if (chips.length !== 4) return [];
  let seed = 0x811c9dc5;
  for (const ch of `${entry.term}\u0000${entry.reading}`) {
    seed = Math.imul(seed ^ ch.codePointAt(0), 0x01000193);
    seed ^= seed >>> 15;
  }
  const mix = () => {
    seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
    seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
    seed ^= seed >>> 16;
    return seed >>> 0;
  };
  for (let i = chips.length - 1; i > 0; i -= 1) {
    const j = mix() % (i + 1);
    [chips[i], chips[j]] = [chips[j], chips[i]];
  }
  return chips.map(reading => ({ reading, label: normalizeReadingAnswer(reading) }));
}

// Match the 10% border around the 109-unit drawing in buildDynamicKanjiTexture.
// Keep both impressions aligned even as the real light moves underneath.
const PRINT_BOX = '-13.625 -13.625 136.25 136.25';

function lightStrokes(mount, paths, cursor, select) {
  const node = (tag, attrs) => {
    const el = mount.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    return el;
  };
  const field = node('svg', { viewBox: PRINT_BOX, focusable: 'false' });
  const near = node('g', { class: 'lw-near' });
  const ink = node('g', { class: 'lw-inlay' });
  // Stack all wide hit areas BELOW all the actual lines. A near miss can
  // select a neighbour, but it can never steal a hit on the actual mark.
  for (const [i, d] of paths.entries()) {
    const attrs = { d, 'data-stroke': i + 1 };
    near.append(node('path', attrs));
    ink.append(node('path', attrs));
  }
  field.append(near, ink);
  mount.replaceChildren(field);
  const progress = Math.max(0, Math.min(cursor || 0, paths.length));
  const n = Math.ceil(progress) || 1;
  const selected = ink.children[n - 1];
  selected.classList.add('is-lit');
  try {
    const at = progress ? selected.getTotalLength() * (progress - n + 1) : 0;
    const p = selected.getPointAtLength(at);
    field.append(node('circle', { class: 'lw-first-light', cx: p.x, cy: p.y, r: 2.5 }));
  } catch { /* A path without point metrics can still be selected. */ }
  // The native Stroke order button and range are the keyboard equivalent.
  field.addEventListener('click', event => {
    const line = Number(event.target.getAttribute('data-stroke'));
    if (field.parentNode === mount && line > 0 && line <= paths.length) select(line);
  });
}

// On some devices context creation succeeds and shader compilation fails.
// No optional surface should leave a modal with all of its panes hidden.
function makeSurface(Renderer, canvas) {
  try {
    const surface = new Renderer(canvas, HERE);
    if (surface.ok) return surface;
  } catch {
    try { canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); }
    catch { /* Context creation itself may be disabled. */ }
  }
  canvas.classList.add('lw-hidden');
  return { ok: false, resize() {}, render() {}, setPlate() {}, destroy() {} };
}

// Register the 109-unit kanji inside its 10% print border with the actual
// projected letter in CSS pixels. Reject clipped, repeated or stale geometry.
function skyRegistration(frame, ch, sky, plate, clip) {
  if (!frame || !sky || !plate || !clip || !Array.isArray(frame.glyphs)) return null;
  const matches = frame.glyphs.filter(g => g?.ch === ch);
  if (matches.length !== 1) return null;
  for (const key of ['left', 'top', 'width', 'height'])
    if (!Number.isFinite(sky[key]) || !Number.isFinite(frame[key]) || Math.abs(sky[key] - frame[key]) > 1) return null;
  const { x } = matches[0], { y, size } = frame;
  const { left, top, width, height } = plate;
  if (![x,y,size,left,top,width,height,clip.left,clip.top,clip.right,clip.bottom].every(Number.isFinite) ||
      size < 18 || width < 1 || Math.abs(width-height) > 1 || size >= width * .8) return null;
  const cx = frame.left + x, cy = frame.top + y, radius = size / 2;
  if (x < radius || y < radius || x + radius > frame.width || y + radius > frame.height ||
      cx - radius < clip.left || cy - radius < clip.top || cx + radius > clip.right || cy + radius > clip.bottom ||
      left < clip.left || top < clip.top || left + width > clip.right || top + height > clip.bottom) return null;
  return { x: cx - left - width / 2, y: cy - top - height / 2, scale: size / (.8 * width) };
}

export async function openLivingWorld({ text, word = null, skyWord = null, opener = null, host = {}, resume = null, valid, onClose } = {}) {
  await ensureCss();
  if (valid && !valid()) return null;
  const base = word ? resolveSheetWord(text, word, host) : resolveLivingEntry(text, host);
  const entry = skyWord && !word ? carrySkyWord(base, skyWord, host) : base;
  if (!entry) return null;
  if (activeModal) activeModal.close(true, 'discard');

  // Match Bunki's current Day vs Night theme naturally on open
  const outerTheme = document.documentElement.getAttribute('data-theme') || '';
  let woodblock = !NIGHT_THEMES.has(outerTheme);

  const tx = host.tx || ((ja, en) => en);
  const dialog = document.createElement('dialog');
  dialog.className = 'lw-dialog';
  if (entry.skyLetters && skyWord?.frame) dialog.classList.add('lw-sky-origin');
  dialog.lang = tx('ja', 'en');
  dialog.dataset.theme = entry.hasScene ? 'night' : (woodblock ? 'day' : 'night');

  dialog.innerHTML = `
    <canvas class="lw-bg-canvas" aria-hidden="true"></canvas>
    <canvas class="lw-fx-canvas" aria-hidden="true"></canvas>

    <header class="lw-bar">
      <div class="lw-way">
        <button type="button" class="lw-back" data-act="back" data-el="back-btn">‹ Back<span class="lw-back-ext"> to page</span></button>
        <button type="button" class="lw-back lw-home" data-act="home" aria-label="${tx('宙にもどる', 'Home, the universe')}"><span class="lw-home-mark" lang="ja">宙</span><span class="lw-back-ext">${tx('ホーム', 'Home')}</span></button>
      </div>

      <nav class="lw-tabs" aria-label="${tx('学ぶ順序', 'Lesson steps')}">
        <button type="button" class="lw-tab" data-view="scene"><span class="lw-tab-num">1 · </span><span>${tx('物語', 'Story')}</span></button>
        <span class="lw-sep" data-scene-sep></span>
        <button type="button" class="lw-tab" data-view="craft"><span class="lw-tab-num" data-el="tab-craft-num">2 · </span><span>${tx('しくみ', 'How it’s built')}</span></button>
        <span class="lw-sep"></span>
        <button type="button" class="lw-tab" data-view="master"><span class="lw-tab-num" data-el="tab-master-num">3 · </span><span>${tx('練習', 'Practice')}</span></button>
      </nav>

      <div class="lw-tools">
        <button type="button" class="lw-tool lw-bar-voice" data-act="voice" aria-label="${tx('音声を聞く', 'Listen')}" title="${tx('音声を聞く', 'Listen')}">${SPK_SVG}<span class="lw-listen-lbl">${tx('聞く', 'Listen')}</span></button>
        <button type="button" class="lw-tool is-icon" data-act="close" aria-label="${tx('閉じて戻る', 'Close and return to Bunki')}">×</button>
      </div>
    </header>

    <p class="lw-voice-status" data-el="voice-status" role="status" aria-live="polite"></p>

    <div class="lw-body">
      <!-- VIEW 1: STORY (TIER 2 FLAGSHIP LIVING SCENE) -->
      <div class="lw-pane lw-hidden" data-pane="scene">
        <div class="lw-scene">
          <div class="lw-scene-top">
            <span class="lw-tier-tag" data-el="scene-tag">Living Scene</span>
            <button type="button" class="lw-pill is-warm" data-act="watch">
              <span data-el="watch-ico">▶</span><span data-el="watch-lbl">Watch it form</span>
            </button>
          </div>

          <div class="lw-stage-wrap">
            <div class="lw-eq" data-el="eq">
              <button type="button" class="lw-eq-node" data-act="eq-left" title="Inspect this kanji">
                <span class="lw-eq-k" data-el="eq-lk" lang="ja"></span>
                <span class="lw-eq-r" data-el="eq-lr"></span>
              </button>
              <div class="lw-eq-mid">
                <span class="lw-eq-word" data-el="eq-w" lang="ja"></span>
                <span class="lw-eq-read" data-el="eq-rd" lang="ja"></span>
                <span class="lw-eq-mean" data-el="eq-mn"></span>
              </div>
              <button type="button" class="lw-eq-node" data-act="eq-right" title="Inspect this kanji">
                <span class="lw-eq-k" data-el="eq-rk" lang="ja"></span>
                <span class="lw-eq-r" data-el="eq-rr"></span>
              </button>
            </div>

            <!-- Real choreographed 3-beat visual formation stage -->
            <div class="lw-form-stage lw-hidden" data-el="form-stage">
              <div class="lw-form-steps" data-el="form-steps"></div>
              <div class="lw-form-visual" data-el="form-visual"></div>
              <p class="lw-form-cap" data-el="form-cap"></p>
            </div>
          </div>

          <div class="lw-still-note lw-hidden" data-el="still-note">Hold still to let the ripples settle into a mirror…</div>

          <div class="lw-scene-dock">
            <div class="lw-scene-story">
              <h2 data-el="scene-head"></h2>
              <p data-el="scene-copy"></p>
            </div>
            <div class="lw-scene-acts">
              <button type="button" class="lw-cta" data-act="to-craft"><span>${tx('字の形を見る →', 'Explore the parts →')}</span></button>
              <button type="button" class="lw-pill" data-act="to-master"><span>${tx('練習へ', 'Skip to practice')}</span></button>
            </div>
          </div>
        </div>
      </div>

      <!-- VIEW 2: PARTS (3D WOODBLOCK / LACQUER CRAFT TABLE) -->
      <div class="lw-pane lw-hidden" data-pane="craft">
        <div class="lw-craft">
          <div class="lw-craft-grid">
            <div class="lw-vessel" data-el="vessel">
              <div class="lw-print">
                <canvas class="lw-craft-canvas" data-el="craft-canvas" aria-hidden="true"></canvas>
                <div class="lw-glaze" data-el="glaze" aria-hidden="true"></div>
                <div class="lw-ink-study lw-hidden" data-el="ink-study"></div>
              </div>
              <div class="lw-in-use" data-el="in-use"></div>
              <div class="lw-vessel-bar">
                <button type="button" class="lw-pill" data-act="hold-open" data-el="btn-hold">${tx('分ける', 'Pull Apart')}</button>
                <button type="button" class="lw-pill lw-hidden" data-el="ink-toggle">Stroke order</button>
                <button type="button" class="lw-pill" data-act="toggle-wood"><span data-el="wood-lbl"></span></button>
                <span class="lw-vessel-hint" data-el="vessel-hint">Move light across the grain</span>
              </div>
            </div>
            <aside class="lw-card">
              <div class="lw-card-head">
                <div class="lw-card-title">
                  <span class="lw-card-char" data-el="card-char" lang="ja"></span>
                  <div>
                    <div class="lw-card-mean" data-el="card-mean"></div>
                    <div class="lw-card-reads" data-el="card-reads"></div>
                  </div>
                </div>
                <button type="button" class="lw-pill lw-say" data-act="voice-kanji" aria-label="${tx('読みを聞く', 'Hear the reading')}">${SPK_SVG}</button>
              </div>
              <section class="lw-sec">
                <h2 class="lw-sec-head">${tx('部品', 'Its parts')}</h2>
                <div class="lw-rows" data-el="parts-row"></div>
              </section>
              <section class="lw-sec" data-el="words-sec">
                <h2 class="lw-sec-head" data-el="words-head"></h2>
                <div class="lw-rows" data-el="words-row"></div>
              </section>
              <p class="lw-card-story" data-el="card-story"></p>
              <div class="lw-card-acts">
                <button type="button" class="lw-cta" data-act="to-master"><span data-el="to-master-lbl">${tx('練習する →', 'Practice this kanji →')}</span></button>
                <span class="lw-cta-note">${tx('短い問題が三つ', 'Three short questions')}</span>
              </div>
            </aside>
          </div>
          <div class="lw-craft-top">
            <span class="lw-fam-label" data-el="fam-label"></span>
            <button type="button" class="lw-link-btn lw-hidden" data-act="part-all" data-el="fam-all"></button>
            <div class="lw-fam-rail" data-el="fam-rail"></div>
          </div>
        </div>
      </div>

      <!-- VIEW 3: PRACTICE (CLEAN 3-STEP FLOW -> REAL BUNKI FSRS-6 SYNC!) -->
      <div class="lw-pane lw-hidden" data-pane="master">
        <div class="lw-master">
          <div class="lw-step-rail" data-el="step-rail" role="group" aria-label="${tx('練習の順序', 'Practice steps')}">
            <button type="button" class="lw-sbtn is-active" data-step="1">${tx('1 · 組み立て', '1 · Build')}</button>
            <span style="opacity:.3">→</span>
            <button type="button" class="lw-sbtn" data-step="2">${tx('2 · 文', '2 · In a sentence')}</button>
            <span style="opacity:.3">→</span>
            <button type="button" class="lw-sbtn" data-step="3">3 · Recall</button>
          </div>

          <!-- Step 1: Position-Aware Zero-Spoiler Build -->
          <div class="lw-spanel" data-spanel="1">
            <div class="lw-bframe" data-el="s1-frame" lang="ja"></div>
            <h2 class="lw-ask lw-bmean" data-el="s1-mean"></h2>
            <div class="lw-bbox" data-el="s1-box">
              <canvas class="lw-bcanvas" data-el="build-canvas"></canvas>
              <div class="lw-mq" data-el="mortise-q" aria-hidden="true">？</div>
            </div>
            <div class="lw-choices" data-el="s1-choices"></div>
            <p class="lw-fb" data-el="s1-fb" role="status" aria-live="polite"></p>
            <div class="lw-hint-row">
              <button type="button" class="lw-link-btn" data-act="s1-hint" data-el="btn-s1-hint">${tx('ヒント', 'Need a hint?')}</button>
              <button type="button" class="lw-cta lw-hidden" data-act="s1-next" data-el="btn-s1-next">${tx('文を読む →', 'Continue to sentence →')}</button>
            </div>
          </div>

          <!-- Step 2: Beginner Sentence With Toggleable Furigana -->
          <div class="lw-spanel lw-hidden" data-spanel="2">
            <h2 class="lw-ask" data-el="s2-ask"></h2>
            <p class="lw-passage" data-el="s2-pass" lang="ja"></p>
            <p class="lw-en" data-el="s2-en"></p>
            <div class="lw-s4-acts">
              <button type="button" class="lw-pill" data-act="s2-hear">${SPK_SVG}<span>${tx('聞く', 'Listen')}</span></button>
              <button type="button" class="lw-pill" data-act="toggle-furi" data-el="btn-furi"></button>
              <button type="button" class="lw-cta" data-act="s2-next"><span data-el="s2-next-lbl"></span></button>
            </div>
          </div>

          <!-- Step 3: Uncued Plain Print Recall (Zero Spoilers, Pure Hiragana!) -->
          <div class="lw-spanel lw-hidden" data-spanel="3">
            <h2 class="lw-ask" data-el="s3-ask"></h2>
            <p class="lw-passage" data-el="s3-pass" lang="ja"></p>
            <form class="lw-form" data-el="s3-form" autocomplete="off">
              <input type="text" class="lw-input" data-el="s3-input" aria-label="${tx('読み方', 'Reading')}" placeholder="${tx('かな・ローマ字', 'Kana or romaji')}" autocapitalize="off" autocorrect="off" spellcheck="false">
              <button type="submit" class="lw-cta-ink">${tx('確かめる', 'Check')}</button>
            </form>
            <!-- The choices hold the answer: they stay out of the page until the learner asks, and asking is help -->
            <div class="lw-hint-row" data-el="s3-help-row">
              <button type="button" class="lw-ear" data-act="s3-ear" aria-label="${tx('読みを聞く', 'Hear the reading')}">${SPK_SVG}</button>
              <button type="button" class="lw-link-btn" data-act="s3-choices">${tx('選択肢を見る', 'Show choices')}</button>
            </div>
            <div class="lw-chips lw-hidden" data-el="s3-chips" lang="ja"></div>
            <div class="lw-fb" data-el="s3-fb"><span data-el="s3-status" role="status" aria-live="polite"></span></div>
            <!-- A term with no attested reading is only looked at: nothing to answer, nothing recorded -->
            <div class="lw-s4-acts lw-hidden" data-el="s3-look-acts">
              <button type="button" class="lw-cta-ink" data-act="close"><span>${tx('戻る', 'Done')}</span></button>
              <button type="button" class="lw-pill" data-act="to-craft"><span>${tx('形をもう一度見る', 'See the parts again')}</span></button>
            </div>
          </div>

          <!-- Result after the learner's answer. -->
          <div class="lw-spanel lw-hidden" data-spanel="4">
            <h2 class="lw-ask" data-el="s4-heading"></h2>
            <div data-el="s4-summary">
              <div style="font:600 44px/1.15 var(--lw-serif);margin:6px 0" data-el="s4-word" tabindex="-1" lang="ja" aria-describedby="lw-answer-reading"></div>
              <div style="font:500 22px/1.55 var(--lw-serif);overflow-wrap:anywhere" data-el="s4-reading" id="lw-answer-reading" lang="ja"></div>
              <div class="lw-fb" data-el="s4-meaning"></div>
            </div>
            <div class="lw-hidden" data-el="s4-example">
              <p data-el="s4-ja" lang="ja"></p>
              <p class="lw-en" data-el="s4-en" lang="en"></p>
            </div>
            <div class="lw-fsrs-card" role="status" aria-live="polite">
              <span class="lw-fsrs-badge" data-el="s4-fsrs-badge"></span>
              <p class="lw-fsrs-line" data-el="s4-fsrs-line"></p>
              <button type="button" class="lw-cta-ink lw-hidden" data-act="enroll-srs" data-el="btn-enroll"></button>
            </div>
            <div class="lw-s4-acts">
              <button type="button" class="lw-cta-ink" data-act="close"><span>${tx('戻る', 'Done')}</span></button>
              <button type="button" class="lw-pill" data-act="to-craft"><span>${tx('形をもう一度見る', 'See the parts again')}</span></button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  // the painted scenes have a world of their own; every other kanji stands on the page it came from
  const onPage = entry.hasScene ? null : wearThePage(dialog);
  if (onPage) woodblock = !onPage.dark;
  document.body.append(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  document.documentElement.setAttribute('data-lens-open', '');

  const $ = (sel) => dialog.querySelector(sel);
  const el = (name) => dialog.querySelector(`[data-el="${name}"]`);

  const bgCanvas = $('.lw-bg-canvas');
  const fxCanvas = $('.lw-fx-canvas');
  let fxCtx = null;
  try { fxCtx = fxCanvas.getContext('2d'); } catch { /* Optional ornament. */ }
  const craftCanvas = el('craft-canvas');
  const buildCanvas = el('build-canvas');

  const bgGL = makeSurface(LwBackdropGL, bgCanvas);
  bgCanvas.addEventListener('webglcontextlost', () => bgCanvas.classList.add('lw-hidden'));
  const craftGL = makeSurface(LwReliefGL, craftCanvas);
  let buildGL = null; // Lazy WebGL2 context: allocated ONLY when entering Practice!
  function ensureBuildGL() {
    if (!buildGL) buildGL = makeSurface(LwReliefGL, buildCanvas);
    return buildGL.ok ? buildGL : null;
  }

  const audio = new LwAudio();
  const fx = new LwTensionOverlay();

  // One shared place for voice results: a failed recording gets a short plain-English notice, never a retry.
  const voiceStatus = el('voice-status');
  let voiceStatusTimer = 0;
  let voiceStatusReq = 0;

  function clearVoiceStatus() {
    voiceStatusReq += 1;
    if (voiceStatusTimer) clearTimeout(voiceStatusTimer);
    voiceStatusTimer = 0;
    voiceStatus.textContent = '';
  }

  function canSpeak(text) {
    if (!alive || !text || (cur.sheetWord && !cur.reading)) return false;
    if (audio.manual) return host.canPlayLivingVoice?.(text, voiceKey()) === true;
    return audio.paired === true;
  }

  function voicePlan(action) {
    const word = cur.sheetWord ? cur.reading : cur.term;
    if (action === 'voice-kanji') {
      const spoken = cur.beginnerWord?.word || cur.reading || cur.primaryKanji;
      return cur.sheetWord && spoken === cur.term ? cur.reading : spoken;
    }
    if (action === 's2-hear') {
      const sentence = cur.wordSpec?.warmPassage;
      return cur.sheetWord && sentence === cur.term ? cur.reading : sentence;
    }
    if (action === 's3-ear') return word;
    if (action === 'voice') {
      const spoken = (view === 'master' && step === 2)
        ? cur.wordSpec?.warmPassage
        : (view === 'master' && step === 3) ? readingPrompt?.text
        : cur.term;
      return cur.sheetWord && spoken === cur.term ? cur.reading : spoken;
    }
    return '';
  }

  function syncVoiceButtons() {
    for (const action of ['voice', 'voice-kanji', 's2-hear', 's3-ear']) {
      const button = $('[data-act="' + action + '"]');
      if (!button) continue;
      button.disabled = !canSpeak(voicePlan(action));
      button.classList.toggle('lw-hidden', button.disabled);
    }
  }

  async function speakWithNotice(text, options = {}) {
    if (!canSpeak(text)) return;
    clearVoiceStatus();
    const req = voiceStatusReq, visit = lessonVisit, here = cur, key = s3Key();
    const recall = view === 'master' && step === 3;
    let ok = false;
    try { ok = await audio.speak(text, options); } catch { ok = false; }
    if (!alive || req !== voiceStatusReq || visit !== lessonVisit || cur !== here || key !== s3Key()) return;
    if (recall && (view !== 'master' || step !== 3 || s3Solved)) return;
    if (ok === true) {
      shownCues.add(key);
      if (recall && isJudged() && !s3Help.some(row => row.what === 'audio-reading')) noteReadingHelp('audio-reading');
      clearVoiceStatus();
      return;
    }
    voiceStatus.textContent = tx('今はこの音声を再生できません。', 'No recording available.');
    voiceStatusTimer = setTimeout(() => {
      voiceStatusTimer = 0;
      if (req === voiceStatusReq) clearVoiceStatus();
    }, 4000);
  }

  let cur = entry;
  let view = cur.hasScene ? 'scene' : 'craft';
  let step = 1;
  let showFurigana = false;
  let alive = true, parked = false, removed = false, closingTimer = 0;
  // Neither a completed report nor a delayed Add can settle a later answer.
  let lessonVisit = 0;
  const stillSettling = visit => alive && visit === lessonVisit && view === 'master' && step === 4 && s3Solved;
  let raf = 0;
  let offVoiceReady = null;

  // Real back-stack so clicking 感 or a sibling NEVER traps or strands the learner!
  const historyStack = [];

  let s1Solved = false;
  let s1PreviewSlug = null;
  let s1PreviewTimer = null;
  let s1AutoNextTimer = null;
  let s1WrongFlash = 0;
  let s3StartTs = 0;
  let s3Solved = false;
  let s3WrongCount = 0;
  let s3Help = [];
  let readingPrompt = null;
  let typedFirst = false;
  const shownCues = new Set(resume?.shownCues);
  // Only a term with an attested reading of its own is judged (lw-data acceptedReadings); any other is looked at.
  const isJudged = () => acceptedReadings(cur).length > 0;
  // Reading help the learner asked for on the recall step, kept by entry for as long as this room is open: stepping
  // back into the step, or over to another entry and back, does not unsay that the answer was shown.
  const s3Given = new Map(resume?.s3Given);
  const s3Key = () => JSON.stringify([cur.term, cur.reading]);
  // the entry the learner opened; the practice may be asking it as a word (practisedInWord)
  const rootEntry = () => cur.fromKanji || cur;
  // A reading already printed in the sky is not a cold first attempt.
  if (!word && skyWord?.reading) shownCues.add(s3Key());
  const s3ChoicesGiven = () => (s3Given.get(s3Key()) || []).some((row) => row.what === 'multiple-choice-chips');
  function noteReadingHelp(what) {
    const row = { what, reveals: ['reading'], at: Date.now() };
    s3Given.set(s3Key(), [...(s3Given.get(s3Key()) || []), row]);
    s3Help.push({ ...row });
  }
  let lastRating = 3;
  let lastElapsed = 0;
  let lastAnsweredAt = 0;
  let vigTimer = null;
  let vigRunning = false;

  const anim = {
    night: cur.hasScene ? 1 : (woodblock ? 0 : 1),
    targetNight: cur.hasScene ? 1 : (woodblock ? 0 : 1),
    dioramaMix: cur.hasScene ? 1 : 0,
    targetDioramaMix: cur.hasScene ? 1 : 0,
    woodblockDay: (!cur.hasScene && woodblock) ? 1 : 0,
    targetWoodblockDay: (!cur.hasScene && woodblock) ? 1 : 0,
    px: 0.5, py: 0.45, spx: 0.5, spy: 0.45,
    motion: 0, vigBeat: 0,
    pull: 0, pullVel: 0, pullTarget: 0, pullLocked: false,
  };

  function syncPigment() {
    dialog.style.setProperty('--lw-pigment', cur.radical.color);
    dialog.style.setProperty('--lw-pigment-soft', cur.radical.soft);
  }

  function syncBackButton() {
    const top = historyStack[historyStack.length - 1];
    el('back-btn').innerHTML = top
      ? tx(`‹ ${wrapJaHtml(top.term)}<span class="lw-back-ext">へ</span>`, `‹ <span class="lw-back-ext">Back to </span>${wrapJaHtml(top.term)}`)
      : tx('‹ 戻る', '‹ Back<span class="lw-back-ext"> to page</span>');
  }

  const furiganaLabel = () => (showFurigana ? tx('ふりがなを隠す', 'Hide readings') : tx('ふりがなを出す', 'Show readings'));

  function syncWoodLabel() {
    el('wood-lbl').textContent = woodblock ? tx('☾ 夜の漆', '☾ Night') : tx('☀ 昼の木', '☀ Day');
  }

  // Transform only the live impression. A press on its ink freezes that
  // exact pen line through pointerup. No clone, synthetic click or extra RAF loop.
  let travel = null;
  function endTravel() {
    const current = travel;
    travel = null;
    if (current) {
      current.events.abort();
      current.motion.cancel();
    }
  }
  function travelWord(back = false) {
    if (back && travel) {
      const a = travel.motion;
      const elapsed = Number(a.currentTime || 0);
      if (elapsed <= 0) { a.pause(); return; }
      a.playbackRate = -Math.max(1, elapsed / 154);
      a.play();
      return;
    }
    endTravel();
    if (!cur.skyLetters || !skyWord?.frame || view !== 'craft' || !opener?.isConnected || opener.disabled ||
        reduceMotion?.matches || !strokePaths(cur.kanjiSpec.strokes).length) return;
    const sky = opener.closest('.sky.hand-seals');
    const plate = inInk ? $('.lw-ink-body') : $('.lw-print');
    if (!sky || !plate?.animate || typeof AbortController !== 'function') return;
    const body = $('.lw-body');
    const p = skyRegistration(skyWord.frame, cur.primaryKanji, sky.getBoundingClientRect(),
      plate.getBoundingClientRect(), body.getBoundingClientRect());
    if (!p) return;
    const small = 'translate(' + p.x + 'px,' + p.y + 'px) scale(' + p.scale + ')';
    const big = 'translate(0px,0px) scale(1)';
    const events = new AbortController(), { signal } = events;
    const motion = plate.animate({ transform: back ? [big,small] : [small,big] }, {
      duration: back ? 158 : 285, easing: back ? 'cubic-bezier(.46,0,.8,.55)' : 'cubic-bezier(.31,.23,.23,1)',
      fill: 'both',
    });
    const own = travel = { motion, events };
    const stop = () => { if (travel === own) endTravel(); };
    motion.onfinish = () => { if (alive) stop(); };
    body.addEventListener('scroll', stop, { signal, passive: true });
    reduceMotion?.addEventListener?.('change', stop, { signal });
    if (back) return;
    dialog.addEventListener('pointerdown', e => {
      if (!alive || e.target.closest('[data-act="back"], [data-act="close"]')) return;
      if (!plate.contains(e.target) || !e.isPrimary) { stop(); return; }
      motion.pause();
      window.addEventListener('pointercancel', stop, { signal, capture: true });
      window.addEventListener('pointerup', () => requestAnimationFrame(stop), { signal, capture: true, once: true });
      window.addEventListener('blur', stop, { signal, once: true });
    }, { signal, capture: true });
  }

  function resizeAll() {
    endTravel();
    bgGL.resize(); craftGL.resize();
    if (buildGL) buildGL.resize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (fxCanvas.width !== w || fxCanvas.height !== h) {
      fxCanvas.width = w; fxCanvas.height = h;
      fxCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function syncTargets() {
    if (view === 'scene') {
      anim.targetNight = 1; anim.targetDioramaMix = 1; anim.targetWoodblockDay = 0;
      dialog.dataset.theme = 'night';
    } else if (view === 'craft') {
      anim.targetNight = woodblock ? 0 : 1;
      anim.targetDioramaMix = 0;
      anim.targetWoodblockDay = woodblock ? 1 : 0;
      dialog.dataset.theme = woodblock ? 'day' : 'night';
    } else {
      // the questions keep the light the learner chose: the room used to go grey, then white, between them
      anim.targetNight = woodblock ? 0 : 1;
      anim.targetDioramaMix = cur.hasScene && step < 3 && !woodblock ? 0.15 : 0;
      anim.targetWoodblockDay = woodblock ? 1 : 0;
      dialog.dataset.theme = woodblock ? 'day' : 'night';
    }
  }

  function stopVignette() {
    if (vigTimer) clearTimeout(vigTimer);
    vigTimer = null; vigRunning = false; anim.vigBeat = 0;
    el('watch-ico').textContent = '▶'; el('watch-lbl').textContent = 'Watch it form';
    el('form-stage').classList.add('lw-hidden');
    el('eq').classList.remove('is-dim');
  }

  const voiceKey = () => cur.sheetWord ? JSON.stringify([cur.term, cur.reading]) : cur.term;
  function setView(v) {
    lessonVisit += 1;
    if (v !== 'master') cur = rootEntry();
    clearVoiceStatus();
    audio.stopVoice();
    if (v === 'scene' && !cur.hasScene) v = 'craft';
    view = v;
    dialog.dataset.view = v;
    dialog.toggleAttribute('data-on-page', Boolean(onPage) && !cur.hasScene);
    if (v === 'craft') bringSentences();
    if (view !== 'scene') stopVignette();

    // Update plain-English step numbers cleanly based on whether Story exists!
    el('tab-craft-num').textContent = cur.hasScene ? '2 · ' : '1 · ';
    el('tab-master-num').textContent = cur.hasScene ? '3 · ' : '2 · ';

    dialog.querySelectorAll('[data-pane]').forEach((p) => {
      const show = p.dataset.pane === view;
      p.classList.toggle('lw-hidden', !show);
      if (show) {
        p.classList.remove('lw-pane-enter');
        void p.offsetWidth;
        p.classList.add('lw-pane-enter');
      }
    });
    dialog.querySelectorAll('.lw-tab').forEach((t) => {
      if (t.dataset.view === 'scene') t.classList.toggle('lw-hidden', !cur.hasScene);
      t.classList.toggle('is-active', t.dataset.view === view);
      t.setAttribute('aria-pressed', String(t.dataset.view === view));
    });
    $('[data-scene-sep]').classList.toggle('lw-hidden', !cur.hasScene);

    // Preload Tier 2 3D pack while viewing Scene so Parts opens with ZERO blank canvas flash!
    if (!inkOnly && cur.hasBlender3D && cur.kanjiSpec.slug) craftGL.preloadPack(cur.kanjiSpec.slug);

    if (view === 'scene' || (view === 'craft' && (cur.sheetWord || cur.kind === 'kanji'))) shownCues.add(s3Key());
    // the room is named for what it shows now, not for what it was opened with
    dialog.setAttribute('aria-label', tx(`「${cur.term}」を探る`, `${cur.term}, explored`));
    if (view === 'scene') renderScene();
    if (view === 'craft') renderCraft();
    if (view === 'master') enterStep(step >= 1 && step <= 3 ? step : 1);
    else syncVoiceButtons();
    syncTargets();
    syncBackButton();
    syncWoodLabel();
    resizeAll();
    $('.lw-body').scrollTop = 0;
    if (view !== 'master' && dialog.open) {
      dialog.querySelector('.lw-tab.is-active')?.focus({ preventScroll: true });
    }
  }

  function switchEntry(newText, keepView = null, { pushHistory = true, anchor = null } = {}) {
    cur = rootEntry();
    clearVoiceStatus();
    audio.stopVoice();
    const next = entry.sheetWord && newText === entry.primaryKanji ? entry : resolveLivingEntry(newText, host);
    if (!next) return;
    if (pushHistory && (cur.term !== next.term || cur.primaryKanji !== next.primaryKanji)) {
      const place = anchor && view === 'craft' ? {
        char: anchor.dataset.kin, scroll: $('.lw-body').scrollTop,
      } : null;
      historyStack.push({ term: cur.kind === 'kanji' ? cur.primaryKanji : cur.term, view, step, place, selected: (cur.sheetWord || cur.skyLetters) ? cur : null });
    }
    cur = next;
    s3Solved = false; // an answer belongs to the entry it was given for
    anim.pullLocked = false; anim.pullTarget = 0;
    el('btn-hold').textContent = tx('分ける', 'Pull Apart');
    syncPigment();
    step = 1;
    setView(keepView || (cur.hasScene ? 'scene' : 'craft'));
    if (anchor) el('back-btn').focus({ preventScroll: true });
  }

  function popHistory() {
    const prev = historyStack.pop();
    if (!prev) { close(); return; }
    const restored = prev.selected || resolveLivingEntry(prev.term, host);
    if (!restored) { close(); return; }
    cur = restored;
    s3Solved = false;
    anim.pullLocked = false; anim.pullTarget = 0;
    el('btn-hold').textContent = tx('分ける', 'Pull Apart');
    syncPigment();
    step = prev.step || 1;
    setView(prev.view || (cur.hasScene ? 'scene' : 'craft'));
    if (view === 'craft' && prev.place) {
      const { char, scroll } = prev.place;
      const parent = el('fam-rail');
      const target = [...parent.querySelectorAll('[data-kin]')].find(btn => btn.dataset.kin === char);
      $('.lw-body').scrollTop = scroll;
      (target || el('back-btn')).focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
    }
  }

  function renderScene() {
    const w = cur.wordSpec;
    if (!w || !cur.hasScene) return;
    bgGL.setPlate(w.artPlate, w.depthPlate, w.normalPlate);
    // The scene shows the whole word. Only its focused character owns a sound rail.
    const k = cur.kanjiSpec;
    const common = w.parts.length === 2 && k.radical &&
      w.parts.every(part => FLAGSHIP_KANJI[part.char]?.radical === k.radical);
    const detail = common
      ? tx('どちらにも' + k.radical, k.radical + ' in both kanji')
      : tx(k.char + 'の中の' + k.spine, k.spine + ' in ' + k.char);
    el('scene-tag').innerHTML = wrapJaHtml(detail);
    el('eq-lk').textContent = w.parts[0].char;
    el('eq-lr').textContent = w.parts[0].role;
    el('eq-rk').textContent = w.parts[1].char;
    el('eq-rr').textContent = w.parts[1].role;
    el('eq-w').textContent = w.word;
    el('eq-rd').textContent = w.reading;
    el('eq-mn').textContent = w.meaning;
    el('scene-head').textContent = w.headline;
    el('scene-copy').innerHTML = wrapJaHtml(w.story);
    el('still-note').classList.toggle('lw-hidden', w.effect !== 'still');
  }

  // REAL 3-BEAT VISUAL & SPOKEN "WATCH IT FORM" ANIMATION!
  function startWatchItForm() {
    const w = cur.wordSpec;
    const k = cur.kanjiSpec;
    const r = cur.radical;
    if (!w) return;
    vigRunning = true;
    el('watch-ico').textContent = '■';
    el('watch-lbl').textContent = 'Stop';
    el('eq').classList.add('is-dim');
    el('form-stage').classList.remove('lw-hidden');

    const beats = [
      {
        label: wrapJaHtml(`1 · Meaning (${r.char})`),
        visual: `
          <div class="lw-tile is-rad">
            <span class="lw-tile-k" lang="ja">${r.char}</span>
            <span class="lw-tile-sub">${escapeHtml(r.name)} (meaning part)</span>
          </div>`,
        caption: `First comes the meaning seed: ${r.char} means "${r.name.toLowerCase()}".`,
      },
      {
        label: wrapJaHtml(`2 · Kanji (${k.char})`),
        visual: k.radPos === 'right'
          ? `
            <div class="lw-tile"><span class="lw-tile-k" lang="ja">${k.spine}</span><span class="lw-tile-sub">${escapeHtml(k.spineHint || 'sound core')}</span></div>
            <span class="lw-tile-op">+</span>
            <div class="lw-tile is-rad"><span class="lw-tile-k" lang="ja">${r.char}</span><span class="lw-tile-sub">${escapeHtml(r.name)}</span></div>
            <span class="lw-tile-op">=</span>
            <div class="lw-tile is-fused"><span class="lw-tile-k" lang="ja">${k.char}</span><span class="lw-tile-sub">${escapeHtml(k.meaning)}</span></div>`
          : `
            <div class="lw-tile is-rad"><span class="lw-tile-k" lang="ja">${r.char}</span><span class="lw-tile-sub">${escapeHtml(r.name)}</span></div>
            <span class="lw-tile-op">+</span>
            <div class="lw-tile"><span class="lw-tile-k" lang="ja">${k.spine}</span><span class="lw-tile-sub">${escapeHtml(k.spineHint || 'sound core')}</span></div>
            <span class="lw-tile-op">=</span>
            <div class="lw-tile is-fused"><span class="lw-tile-k" lang="ja">${k.char}</span><span class="lw-tile-sub">${escapeHtml(k.meaning)}</span></div>`,
        caption: `${r.char} (${r.name}) locks onto ${k.spine} to build ${k.char} — "${k.meaning}".`,
      },
      {
        label: wrapJaHtml(`3 · Word (${w.word})`),
        visual: `
          <div class="lw-tile"><span class="lw-tile-k" lang="ja">${w.parts[0].char}</span><span class="lw-tile-sub">${escapeHtml(w.parts[0].role)}</span></div>
          <span class="lw-tile-op">+</span>
          <div class="lw-tile"><span class="lw-tile-k" lang="ja">${w.parts[1].char}</span><span class="lw-tile-sub">${escapeHtml(w.parts[1].role)}</span></div>
          <span class="lw-tile-op">=</span>
          <div class="lw-tile is-fused"><span class="lw-tile-k" lang="ja">${w.word}</span><span class="lw-tile-sub">${wrapJaHtml(w.reading)} · ${escapeHtml(w.meaning)}</span></div>`,
        caption: `Together they form ${w.word} (${w.reading}) — "${w.meaning}".`,
      },
    ];

    const runBeat = (idx) => {
      if (!vigRunning || !alive) return;
      if (idx >= beats.length) { stopVignette(); return; }
      anim.vigBeat = 1.0;
      el('form-steps').innerHTML = beats.map((b, i) => `<span class="lw-form-step${i === idx ? ' is-active' : ''}">${b.label}</span>`).join('');
      el('form-visual').innerHTML = beats[idx].visual;
      el('form-cap').innerHTML = wrapJaHtml(beats[idx].caption);
      fx.pluckAll(15);

      vigTimer = setTimeout(() => runBeat(idx + 1), 2800);
    };
    runBeat(0);
  }

  // A private, per-visit mark. The stroke playhead never touches a review or the learner record.
  const inkPositions = new Map();
  const inkMount = el('ink-study');
  const changeInk = el('ink-toggle');
  let hands = null, shown = '', inkOnly = !craftGL.ok;
  let inInk = inkOnly;
  const paperChosen = new Set();

  // One whole reading over the word. A letter changes the lens in place,
  // never the word or the Back stack. Repeated instances light together.
  let paintLetter = null;
  function placeWord(line, speaker) {
    const here = cur;
    const block = document.createElement('div');
    block.className = 'lw-source-word';
    block.lang = 'ja';
    const reading = document.createElement('span');
    reading.textContent = here.reading;
    const row = document.createElement('div');
    row.className = 'lw-letters';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', here.term);
    const marks = [];
    for (const [index, ch] of [...here.term].entries()) {
      const supported = here.skyLetters.includes(ch);
      const active = ch === here.primaryKanji;
      const tile = document.createElement(supported ? 'button' : 'span');
      tile.textContent = ch;
      row.append(tile);
      if (!supported) continue;
      tile.type = 'button';
      tile.lang = dialog.lang;
      tile.setAttribute('aria-pressed', String(active));
      tile.setAttribute('aria-label', tx('「' + here.term + '」の「' + ch + '」を見る', 'Inspect ' + ch + ' in ' + here.term));
      const glyph = document.createElement('span');
      glyph.lang = 'ja';
      glyph.textContent = ch;
      tile.replaceChildren(glyph);
      const mark = active && wordImpression(here.kanjiSpec.strokes);
      if (mark) {
        marks.push(mark);
        glyph.className = 'lw-aligned';
        tile.append(mark.field);
      }
      tile.addEventListener('click', () => {
        if (!alive || parked || view !== 'craft' || cur !== here || !line.contains(tile)) return;
        const next = inspectLetter(here, ch, host);
        if (next !== here) {
          clearVoiceStatus();
          audio.stopVoice();
          cur = next;
          syncPigment();
          renderCraft();
          resizeAll();
          line.querySelector('.lw-letters')?.children[index]?.focus({ preventScroll: true });
        }
        el('vessel').scrollIntoView({ block: 'nearest' });
      });
    }
    paintLetter = amount => marks.forEach(mark => mark.paint(amount));
    block.append(reading, row);
    speaker.setAttribute('aria-label', tx(here.term + 'の読みを聞く', 'Hear ' + here.term));
    line.append(block, speaker);
  }

  // Use the host's chosen example and its WHOLE reading exactly once.
  // Move the one speaker to the word it actually says.
  function placeExample() {
    const example = !cur.hasBlender3D && cur.kind === 'kanji' && cur.beginnerWord;
    const line = el('in-use');
    const speaker = $('[data-act="voice-kanji"]');
    line.replaceChildren();
    paintLetter = null;
    if (cur.skyLetters) {
      shownCues.add(s3Key());
      placeWord(line, speaker);
      return;
    }
    if (!example) {
      $('.lw-card-head').append(speaker);
      speaker.setAttribute('aria-label', tx('読みを聞く', 'Hear the reading'));
      return;
    }
    const ruby = document.createElement('ruby');
    ruby.lang = 'ja';
    for (const ch of example.word) {
      if (ch !== cur.primaryKanji) { ruby.append(ch); continue; }
      const mark = document.createElement('mark');
      mark.textContent = ch;
      ruby.append(mark);
    }
    const rt = document.createElement('rt');
    rt.textContent = example.reading;
    ruby.append(rt);
    const gloss = document.createElement('span');
    gloss.textContent = tx('', example.meaning);
    speaker.setAttribute('aria-label', tx(`${example.word}の読みを聞く`, `Hear ${example.word}`));
    line.append(ruby, gloss, speaker);
  }

  function craftSurface() {
    endTravel();
    if (hands?.count && shown) inkPositions.set(shown, hands.value());
    const k = cur.kanjiSpec;
    const r = cur.radical;
    shown = k.char;
    const paths = strokePaths(k.strokes?.length ? k.strokes : host.getStrokes?.(k.char));
    const ordinary = !cur.hasBlender3D;
    const glaze = el('glaze');
    glaze.replaceChildren();
    el('vessel').classList.toggle('is-intact', ordinary);
    inInk = inkOnly || (paperChosen.has(shown) && !!paths.length) || (ordinary && !paths.length);
    changeInk.classList.toggle('lw-hidden', inkOnly || !paths.length);
    changeInk.textContent = inInk ? tx('立体に戻す', 'Relief') : tx('書き順', 'Stroke order');
    changeInk.setAttribute('aria-label', inInk
      ? tx(`${shown}を立体に戻す`, `Relief · ${shown}`)
      : tx(`${shown}の書き順`, `Stroke order · ${shown}`));
    el('vessel').classList.toggle('is-paper', inInk);
    craftCanvas.classList.toggle('lw-hidden', inInk);
    inkMount.classList.toggle('lw-hidden', !inInk);
    el('btn-hold').classList.toggle('lw-hidden', inInk || !cur.hasBlender3D || !k.slug);
    const hint = el('vessel-hint');
    if (inInk) {
      anim.pullLocked = false;
      anim.pull = anim.pullTarget = anim.pullVel = 0;
      el('btn-hold').textContent = tx('分ける', 'Pull Apart');
      hands = strokeReader(inkMount, shown, paths, tx, inkPositions.get(shown), paintLetter);
      if (ordinary) inkMount.querySelector('svg')?.setAttribute('viewBox', PRINT_BOX);
      hint.textContent = hands.count ? tx('線に触れるか、つまみを動かして、書き順をたどれます。',
        'Touch a stroke or slide to follow the brush.') : '';
      return;
    }
    hands = null;
    inkMount.replaceChildren();
    if (cur.hasBlender3D && k.slug) {
      craftGL.setBlenderPair(k.slug, k.slug);
      hint.innerHTML = wrapJaHtml(k.radPos === 'right'
        ? tx(`${r.char}を右に動かして分ける`, `Drag ${r.char} right to pull the parts apart · move pointer to relight`)
        : tx(`${r.char}を左に動かして分ける`, `Drag ${r.char} left to pull the parts apart · move pointer to relight`));
    } else {
      // An ordinary glyph has real strokes but no authored part mask.
      // Where the kanji's own strokes say its radical is the part on the left, those strokes are lit as that part.
      const lit = onPage && host.describePart?.(k.char);
      try { craftGL.setDynamicKanji(k.char, paths, lit?.left ? lit.strokes : null, k.radPos || 'left'); }
      catch {
        inkOnly = inInk = true;
        craftSurface();
        return;
      }
      const last = inkPositions.get(shown) || 0;
      paintLetter?.(last || 1);
      lightStrokes(glaze, paths, last, n => {
        if (!alive || view !== 'craft' || shown !== k.char || inInk) return;
        inkPositions.set(shown, n);
        paperChosen.add(shown);
        craftSurface();
        const slider = inkMount.querySelector('input[type="range"]');
        slider?.focus({ preventScroll: true });
        slider?.scrollIntoView({ block: 'nearest' });
      });
      hint.textContent = last
        ? tx(`${Math.ceil(last)}画目。別の線にも触れてみましょう。`,
          `Stroke ${Math.ceil(last)} of ${paths.length}. Touch another line.`)
        : tx('光る線が一画目です。好きな線に触れてみましょう。',
          'The first stroke is lit. Touch any line.');
    }
  }
  changeInk.addEventListener('click', () => {
    if (inkOnly || view !== 'craft') return;
    if (inInk) paperChosen.delete(shown);
    else paperChosen.add(shown);
    craftSurface();
  });
  craftCanvas.addEventListener('webglcontextlost', () => {
    if (!alive) return;
    inkOnly = inInk = true;
    if (view === 'craft') craftSurface();
  });

  function renderCraft(refreshParts = false) {
    const k = cur.kanjiSpec;
    const r = cur.radical;
    // Put the impression and the word above the fold. DOM and keyboard
    // order agree, including on return from a different dictionary family.
    const top = $('.lw-craft-top');
    if (cur.skyLetters) $('.lw-card-head').after(top);
    else if (top.parentNode !== $('.lw-craft')) $('.lw-craft').append(top);
    placeExample();
    const family = currentFamily(cur, host);
    if (!refreshParts || (!inInk && !cur.hasBlender3D)) craftSurface();
    const focused = refreshParts ? document.activeElement : null;
    const kin = focused?.dataset?.kin;
    const partGlyph = el('parts-row').contains(focused) ? focused.querySelector('.lw-row-k')?.textContent : '';

    const own = host.describePart?.(k.char) || null;
    const count = own?.count || 0;
    const listed = !!host.openPart && count > 0;
    // one control, not a label beside a link that says the same
    el('fam-label').classList.toggle('lw-hidden', listed && !cur.hasBlender3D);
    el('fam-label').innerHTML = cur.hasBlender3D
      ? (family.length > 1 ? wrapJaHtml(tx('同じ音の仲間', 'Kanji that share its sound')) : wrapJaHtml(`${k.familyLabel}:`))
      : wrapJaHtml(own?.name
        ? tx(`「${own.form}」の字`, `More kanji with ${own.form}`)
        : r.char ? tx(`「${r.char}」の字`, `More kanji with ${r.char}`) : '');
    const all = el('fam-all');
    all.classList.toggle('lw-hidden', !listed);
    const familyGlyph = own?.glyph || own?.form || r.char;
    all.innerHTML = `<span>${wrapJaHtml(tx(`部首「${familyGlyph}」の${count}字を見る ›`, `See ${count} kanji under ${familyGlyph} ›`))}</span>`;
    const rail = el('fam-rail');
    rail.parentElement.classList.toggle('lw-hidden', !cur.hasBlender3D && !listed && family.length < 2);
    rail.replaceChildren();
    for (const ch of family) {
      const fMon = cur.hasBlender3D && FLAGSHIP_KANJI[ch];
      const fRad = fMon ? radicalMeta(fMon.radical) : r;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.kin = ch;
      const selected = ch === k.char;
      btn.className = `lw-fam-btn${selected ? ' is-active' : ''}`;
      if (selected) btn.setAttribute('aria-current', 'true');
      btn.style.setProperty('--m-pigment', fRad.color);
      const meaning = host.getKanji?.(ch)?.m;
      const gloss = String((Array.isArray(meaning) ? meaning[0] : meaning) || '').split(/[;,]/)[0].trim();
      const subHtml = fMon
        ? `<span class="lw-fam-rad" lang="ja">${escapeHtml(fRad.char)}</span><span>${escapeHtml(tx('', fRad.name))}</span>`
        : tx('', gloss ? `<span>${escapeHtml(gloss)}</span>` : '');
      btn.innerHTML = `<span class="lw-fam-k" lang="ja">${escapeHtml(ch)}</span>${subHtml}`;
      btn.addEventListener('click', () => {
        if (selected) {
          el('vessel').scrollIntoView({ block: 'nearest' });
          return;
        }
        switchEntry(ch, 'craft', { anchor: btn });
      });
      rail.append(btn);
    }

    el('card-char').textContent = k.char;
    el('card-mean').textContent = k.meaning;
    const reads = [];
    if (k.onyomi && k.onyomi !== '—') reads.push(`<span class="lw-read-kind">${tx('音', 'On')}</span> <strong class="lw-ja" lang="ja">${escapeHtml(k.onyomi)}</strong>${k.romajiOn ? ` (${escapeHtml(k.romajiOn)})` : ''}`);
    if (k.kunyomi && k.kunyomi !== '—') reads.push(`<span class="lw-read-kind">${tx('訓', 'Kun')}</span> <strong class="lw-ja" lang="ja">${escapeHtml(k.kunyomi)}</strong>`);
    el('card-reads').innerHTML = reads.map((x) => `<span class="lw-read">${x}</span>`).join('') || '—';

    // Every part is named the way a learner will meet it, and opens the same page the kanji's own page opens.
    const row = (glyph, title, sub, go, isRadical = false) => {
      const b = document.createElement(go ? 'button' : 'div');
      if (go) { b.type = 'button'; b.addEventListener('click', go); }
      b.className = `lw-row${isRadical ? ' is-rad' : ''}`;
      b.innerHTML = `<span class="lw-row-k" lang="ja">${escapeHtml(glyph)}</span><span class="lw-row-said"><span class="lw-row-t">${wrapJaHtml(title)}</span>${sub ? `<span class="lw-row-s">${wrapJaHtml(sub)}</span>` : ''}</span>${go ? '<span class="lw-row-go" aria-hidden="true">›</span>' : ''}`;
      return b;
    };
    const parts = host.findParts?.(k.char) || [];
    const partsRow = el('parts-row');
    partsRow.replaceChildren(...(parts.length ? parts.map((part) => row(part.glyph, part.title, part.sub,
      host.openPart ? () => { const at = place(); close(true); host.openPart(k.char, part, at); } : null, part.radical))
      : [[r.char, r.name, ''], [k.spine, k.spineHint || '', '']].filter(([glyph]) => glyph)
        .map(([glyph, title, sub], i) => row(glyph, title, sub, null, i === 0))));
    partsRow.parentElement.classList.toggle('lw-hidden', !partsRow.childElementCount);

    if (refreshParts) {
      const next = kin ? [...rail.children].find(b => b.dataset.kin === kin)
        : partGlyph && [...partsRow.children].find(b => b.querySelector('.lw-row-k')?.textContent === partGlyph);
      if (kin || partGlyph) (next || dialog.querySelector('.lw-tab.is-active'))?.focus({ preventScroll: true });
      return;
    }

    const words = host.findWords?.(k.char, 3) || [];
    el('words-head').innerHTML = wrapJaHtml(tx(`「${k.char}」のことば`, `Words with ${k.char}`));
    el('words-row').replaceChildren(...words.map((w) => row(w.word, w.reading, w.meaning,
      host.openWord ? () => { const at = place(); close(true); host.openWord(w.word, at); } : null)));
    el('words-sec').classList.toggle('lw-hidden', !words.length);
    // the line about one word says again what the words above say
    el('card-story').innerHTML = words.length && cur.tier === 1 ? '' : wrapJaHtml(k.story);
    el('to-master-lbl').innerHTML = wrapJaHtml(tx(`「${cur.term}」を練習する →`, `Practice ${cur.term} →`));
  }

  // Where the app keeps its sentences in files, they are fetched for this entry and it is read again with them.
  function bringSentences() {
    const here = cur;
    const word = here.beginnerWord?.word || here.term;
    void Promise.resolve(host.bringExamples?.(word, here.beginnerWord ? here.primaryKanji : '')).then((came) => {
      // step 2 opened before its sentence came shows the word alone: it takes the sentence when it arrives. A step the
      // learner is answering is never changed under them.
      const waiting = view === 'master' && step === 2 && [here.beginnerWord?.word, here.term].includes(here.wordSpec.warmPassage);
      if (!came || !alive || rootEntry() !== here || (view === 'master' && step > 1 && !waiting)) return;
      const again = resolveLivingEntry(here.kind === 'kanji' ? here.primaryKanji : here.term, host);
      if (!again || again.term !== here.term) return;
      cur = again;
      if (waiting) enterStep(2);
      else syncVoiceButtons();
    }).catch(() => {});
  }

  // The word a passage shows: the entry itself, or, for a lone kanji, the everyday word it stands in. A kanji's own
  // reading is never printed over it inside a word, where it is usually read another way (場 is じょう in 会場).
  function shownWord(passage) {
    const inside = cur.beginnerWord;
    if (inside && String(passage || '').includes(inside.word)) return { word: inside.word, reading: inside.reading };
    return { word: cur.term, reading: cur.reading };
  }

  function renderPassageHtml(targetTerm, rubyTpl, plainText, targetHtml) {
    if (rubyTpl) return rubyTpl.replace('{TARGET}', targetHtml);
    const plain = String(plainText || '');
    const index = plain.indexOf(targetTerm);
    return index < 0 ? escapeHtml(plain) : escapeHtml(plain.slice(0, index)) + targetHtml +
      escapeHtml(plain.slice(index + targetTerm.length));
  }

  // The old pane can disappear under a tap, leaving the page behind the
  // dialog focused. Land synchronously, without a timer stealing focus later.
  function landInPractice() {
    if (!alive || view !== 'master') return;
    const target = step === 4 ? el('s4-word')
      : step === 3 && isJudged() ? el('s3-input')
        : dialog.querySelector('.lw-sbtn.is-active');
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
  }

  function enterStep(s) {
    lessonVisit += 1;
    clearVoiceStatus();
    audio.stopVoice();
    // NEVER allow jumping to Step 4 (Settled/FSRS write) without genuinely answering Step 3!
    if (s === 4 && !s3Solved) s = 3;
    step = Math.max(1, Math.min(4, s));
    cur = step === 1 ? rootEntry() : practisedInWord(cur, host);
    if (step !== 4) {
      readingPrompt = null;
      el('s4-example').classList.add('lw-hidden');
      for (const name of ['s4-heading', 's4-word', 's4-reading', 's4-meaning', 's4-ja', 's4-en']) el(name).replaceChildren();
    }
    if (s1PreviewTimer) { clearTimeout(s1PreviewTimer); s1PreviewTimer = null; }
    if (s1AutoNextTimer) { clearTimeout(s1AutoNextTimer); s1AutoNextTimer = null; }

    el('step-rail').classList.toggle('lw-hidden', step === 4);
    dialog.querySelectorAll('.lw-sbtn').forEach((b) => {
      const selected = Number(b.dataset.step) === step;
      b.classList.toggle('is-active', selected);
      b.setAttribute('aria-pressed', String(selected));
    });
    dialog.querySelectorAll('[data-spanel]').forEach((p) => p.classList.toggle('lw-hidden', Number(p.dataset.spanel) !== step));

    const k = cur.kanjiSpec;
    const w = cur.wordSpec;
    const r = cur.radical;
    const radPos = k.radPos || 'left';
    const indexStep = !cur.hasBlender3D;
    dialog.querySelector('.lw-sbtn[data-step="1"]').textContent = indexStep
      ? tx('1 · 部首', '1 · Its part') : tx('1 · 組み立て', '1 · Build it');
    dialog.querySelector('.lw-sbtn[data-step="3"]').textContent = isJudged() ? tx('3 · 読み', '3 · Your turn') : tx('3 · 見る', '3 · Look');

    if (step === 1) {
      s1Solved = false; s1PreviewSlug = null; s1WrongFlash = 0;
      el('s1-box').classList.toggle('lw-hidden', indexStep || inkOnly);
      el('s1-frame').classList.toggle('lw-intact', indexStep);
      if (indexStep) {
        const here = cur;
        renderIndexCheck(el, here, indexComparison(here, host), tx,
          () => alive && cur === here && view === 'master' && step === 1, host.describePart);
        syncTargets(); resizeAll(); landInPractice();
        return;
      }
      const bgl = inkOnly ? null : ensureBuildGL();
      el('s1-box').classList.toggle('lw-hidden', !bgl);
      if (k.slug) bgl?.setBlenderPair(k.slug, k.slug);

      // Position-aware frame equation (left, right, top, bottom — NEVER fake "形"!)
      let slotHtml;
      if (radPos === 'bottom') {
        slotHtml = k.spine
          ? `<span class="lw-fslot is-stack"><span>${k.spine}</span><span class="lw-fq">？</span></span>`
          : `<span class="lw-fslot"><span class="lw-fq">？</span></span>`;
      } else if (radPos === 'top') {
        slotHtml = k.spine
          ? `<span class="lw-fslot is-stack"><span class="lw-fq">？</span><span>${k.spine}</span></span>`
          : `<span class="lw-fslot"><span class="lw-fq">？</span></span>`;
      } else if (radPos === 'right') {
        slotHtml = k.spine
          ? `<span class="lw-fslot"><span>${k.spine}</span><span style="opacity:.3">|</span><span class="lw-fq">？</span></span>`
          : `<span class="lw-fslot"><span class="lw-fq">？</span></span>`;
      } else {
        slotHtml = k.spine
          ? `<span class="lw-fslot"><span class="lw-fq">？</span><span style="opacity:.3">|</span><span>${k.spine}</span></span>`
          : `<span class="lw-fslot"><span class="lw-fq">？</span></span>`;
      }
      el('s1-frame').innerHTML = `${escapeHtml(w.slotBefore)}${slotHtml}${escapeHtml(w.slotAfter)}`;
      el('s1-mean').textContent = `"${cur.meaning}"`;

      const mq = el('mortise-q');
      mq.classList.remove('is-right', 'is-top', 'is-bottom', 'is-off');
      if (radPos === 'right') mq.classList.add('is-right');
      else if (radPos === 'top') mq.classList.add('is-top');
      else if (radPos === 'bottom') mq.classList.add('is-bottom');

      el('s1-fb').innerHTML = wrapJaHtml(tx(
        `「${k.spine}」と合わせて「${cur.term}」を作る部分は？`,
        `Which part joins ${k.spine} to form ${cur.term}?`,
      ));
      el('btn-s1-hint').classList.remove('lw-hidden');
      el('btn-s1-next').classList.add('lw-hidden');

      const chBox = el('s1-choices');
      chBox.innerHTML = '';

      const rawOptions = cur.hasBlender3D && cur.familyChars.length > 1
        ? cur.familyChars.map((ch) => ({ sibling: FLAGSHIP_KANJI[ch], rad: radicalMeta(FLAGSHIP_KANJI[ch].radical), isRight: ch === k.char }))
        : [r.char, ...(k.distractorRads || ['氵', '日', '木', '口', '言', '耳']).filter((x) => x !== r.char).slice(0, 3)]
            .sort((a, b) => ((a.charCodeAt(0) + k.char.charCodeAt(0)) % 7) - ((b.charCodeAt(0) + k.char.charCodeAt(0)) % 7))
            .map((rc) => ({ sibling: null, rad: radicalMeta(rc), isRight: rc === r.char }));
      const byRad = new Map();
      for (const opt of rawOptions) {
        if (!byRad.has(opt.rad.char) || opt.isRight) byRad.set(opt.rad.char, opt);
      }
      for (const opt of byRad.values()) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lw-cbtn';
        b.style.setProperty('--c-pigment', opt.rad.color);
        b.innerHTML = `<span class="lw-ck" lang="ja">${opt.rad.char}</span><span>${opt.rad.name}</span>`;
        b.addEventListener('click', () => {
          if (s1Solved) return;
          if (opt.isRight) {
            if (s1PreviewTimer) clearTimeout(s1PreviewTimer);
            s1Solved = true; s1PreviewSlug = null; s1WrongFlash = 0;
            if (cur.hasBlender3D && k.slug) bgl?.setBlenderPair(k.slug, k.slug);
            mq.classList.add('is-off');
            b.classList.add('is-correct');
            el('s1-frame').textContent = cur.term;
            el('s1-fb').innerHTML = wrapJaHtml(tx(`「${opt.rad.char}」で「${k.char}」が完成。`, `${opt.rad.char} completes ${k.char}.`));
            el('btn-s1-hint').classList.add('lw-hidden');
            el('btn-s1-next').classList.remove('lw-hidden');
            s1AutoNextTimer = setTimeout(() => { if (alive && view === 'master' && step === 1) enterStep(2); }, 1500);
          } else {
            b.classList.add('is-wrong');
            if (opt.sibling && cur.hasBlender3D) {
              s1PreviewSlug = opt.sibling.slug; s1WrongFlash = 1.0;
              bgl?.setBlenderPair(opt.sibling.slug, opt.sibling.slug);
              mq.classList.add('is-off');
              el('s1-fb').innerHTML = wrapJaHtml(tx(`それは「${opt.sibling.char}」。「${cur.term}」になる方を選んでください。`,
                `That gives ${opt.sibling.char}. Which one makes ${cur.term}?`));
              if (s1PreviewTimer) clearTimeout(s1PreviewTimer);
              s1PreviewTimer = setTimeout(() => {
                if (s1Solved || !alive) return;
                s1PreviewSlug = null; s1WrongFlash = 0;
                bgl?.setBlenderPair(k.slug, k.slug);
                mq.classList.remove('is-off');
              }, 1700);
            } else {
              el('s1-fb').innerHTML = wrapJaHtml(tx('別の部分を合わせてみましょう。', 'Try another part.'));
            }
          }
        });
        chBox.append(b);
      }
    } else if (step === 2) {
      // no attested reading: the term stands bare, with no reading borrowed for it
      if (showFurigana) shownCues.add(s3Key());
      const shown = shownWord(w.warmPassage);
      const traced = showFurigana && shown.reading ? `<ruby>${escapeHtml(shown.word)}<rt>${escapeHtml(shown.reading)}</rt></ruby>` : escapeHtml(shown.word);
      const targetHtml = `<span class="lw-trace" data-live-trace style="--trace-c:${r.color};--trace-a:0.95">${traced}</span>`;
      const pEl = el('s2-pass');
      pEl.innerHTML = renderPassageHtml(shown.word, w.warmRuby, w.warmPassage, targetHtml);
      const alone = w.warmPassage === shown.word;
      dialog.querySelector('.lw-sbtn[data-step="2"]').textContent = alone ? tx('2 · 語', '2 · In a word') : tx('2 · 文', '2 · In a sentence');
      el('s2-ask').innerHTML = wrapJaHtml(alone && shown.word === cur.term
        ? tx(`「${shown.word}」の読みと意味です。`, `${shown.word}, its reading and its meaning.`)
        : cur.fromKanji
        ? tx(`「${cur.primaryKanji}」を「${shown.word}」の中で読みましょう。`, `Read ${cur.primaryKanji} in the word ${shown.word}.`)
        : tx(`「${shown.word}」を文の中で読みましょう。`, `Read ${shown.word} in a sentence.`));
      pEl.classList.toggle('no-furi', !showFurigana);
      el('btn-furi').textContent = furiganaLabel();
      el('btn-furi').classList.toggle('lw-hidden', !shown.reading);
      el('btn-furi').setAttribute('aria-pressed', String(showFurigana));
      el('s2-en').textContent = w.warmEnglish || '';
      el('s2-next-lbl').textContent = isJudged() ? tx('読みを答える →', 'Now you try →') : tx('そのまま見る →', 'See it plain →');
      setTimeout(() => {
        const sp = dialog.querySelector('[data-live-trace]');
        if (sp) sp.style.setProperty('--trace-a', '0.18');
      }, 650);
    } else if (step === 3) {
      s3Solved = false;
      s3StartTs = performance.now();
      s3WrongCount = 0;
      s3Help = (s3Given.get(s3Key()) || []).map((row) => ({ ...row }));
      lastAnsweredAt = 0;
      const judged = isJudged();
      readingPrompt = plainReadingPrompt(cur, host);
      typedFirst = false;
      const targetHtml = `<span class="lw-plain-target" data-el="s3-word" lang="ja">${escapeHtml(cur.term)}</span>`;
      const pEl = el('s3-pass');
      pEl.innerHTML = renderPassageHtml(cur.term, null, readingPrompt.text, targetHtml);
      el('s2-pass').replaceChildren();
      el('s2-en').textContent = '';
      el('s3-ask').innerHTML = wrapJaHtml(!judged ? tx(`「${cur.term}」をそのまま見てみましょう。`, `Look at ${cur.term} in plain print.`)
        : cur.term === cur.primaryKanji && !readingPrompt.proof
          ? tx(`「${cur.term}」の読みを一つ書いてください。`, `Type one way to read ${cur.term}.`)
          : tx(`「${cur.term}」はどう読みますか？`, `How do you read ${cur.term}?`));

      // A term with no attested reading of its own is shown to be looked at: no field, no verdict, no schedule.
      const inp = el('s3-input');
      inp.value = ''; inp.disabled = !judged;
      el('s3-form').classList.toggle('lw-hidden', !judged);
      el('s3-help-row').classList.toggle('lw-hidden', !judged);
      el('s3-look-acts').classList.toggle('lw-hidden', judged);
      el('s3-fb').querySelector('button')?.remove();
      el('s3-status').innerHTML = judged
        ? (cur.term === cur.primaryKanji && !readingPrompt.proof ? tx('音でも訓でも、どの読みでも正解です。', 'Any of its readings is right, on or kun.') : '')
        : wrapJaHtml(tx(`「${cur.term}」の読みは確かめられていないので、問題はありません。`, `Bunki has no confirmed reading for ${cur.term}, so there is nothing to answer. Your reviews stay as they are.`));

      // The choices hold the answer, so uncued recall starts without them: they enter the page only when the
      // learner asks (showS3Choices), and asking is recorded as help. Once asked for, they stay for this entry.
      const chipsBox = el('s3-chips');
      chipsBox.innerHTML = '';
      chipsBox.classList.add('lw-hidden');
      chipsBox.removeAttribute('aria-busy');
      if (judged && s3ChoicesGiven()) void renderS3Choices();
    } else if (step === 4) {
      void renderSettledAndSyncFsrs();
    }

    syncVoiceButtons();
    syncTargets();
    resizeAll();
    landInPractice();
  }

  // Asking for the choices is help that shows the answer. The exposure is recorded first, in the scheduler's own
  // terms (srs-core decideReview: help revealing the tested facet before the answer grades Again), and only then
  // do the choices enter the page. What follows, typing what is now visible or pressing the right choice, is an
  // assisted answer and never a recall.
  function showS3Choices() {
    if (!alive || view !== 'master' || step !== 3 || s3Solved || s3ChoicesGiven() || !isJudged()) return;
    noteReadingHelp('multiple-choice-chips');
    el('s3-input').value = '';
    void renderS3Choices();
  }

  async function renderS3Choices() {
    const entry = cur, visit = lessonVisit;
    const current = () => alive && lessonVisit === visit && cur === entry && view === 'master' && step === 3 && !s3Solved;
    const chipsBox = el('s3-chips');
    if (!current() || chipsBox.hasAttribute('aria-busy')) return;
    const inp = el('s3-input'), feedback = el('s3-status');
    const requester = document.activeElement;
    el('s3-fb').querySelector('button')?.remove();
    chipsBox.setAttribute('aria-busy', 'true');
    chipsBox.replaceChildren();
    chipsBox.classList.add('lw-hidden');
    el('s3-help-row').classList.add('lw-hidden');
    feedback.textContent = tx('選択肢を準備中です。入力もできます。', 'Loading choices… You can still type.');

    // Re-entry uses this path too. A late reply must not clear a newer request or take focus.
    let pool, picker;
    try {
      picker = host.findReadingDistractors;
      const single = entry.kind === 'kanji' && entry.term === entry.primaryKanji;
      pool = await picker?.call(host, entry.reading, 3, single, entry);
    } catch { pool = []; }
    if (!current()) return;
    chipsBox.removeAttribute('aria-busy');
    const focusHere = !inp.value && [requester, document.body, dialog, inp].includes(document.activeElement);
    const choices = readingChoices(entry, pool);
    chipsBox.classList.remove('lw-hidden');
    if (!choices.length) {
      // A hint is not an answer button. Only the usual form submission can finish this turn.
      const label = document.createElement('span');
      label.lang = dialog.lang;
      label.textContent = tx('読みのヒント', 'Reading hint');
      const hint = document.createElement('strong');
      hint.textContent = normalizeReadingAnswer(entry.reading);
      chipsBox.append(label, hint);
      feedback.textContent = tx('選択肢が足りません。上の読みを入力してください。この回はヒントありです。', 'Choices unavailable. Type the reading to finish this assisted turn.');
      if (typeof picker === 'function') {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'lw-link-btn';
        retry.textContent = tx('選択肢を再試行', 'Retry choices');
        retry.addEventListener('click', () => {
          if (current() && retry.isConnected) void renderS3Choices();
        });
        el('s3-fb').append(retry);
      }
      if (focusHere) inp.focus();
      return;
    }

    for (const { reading, label } of choices) {
      const cb = document.createElement('button');
      cb.type = 'button';
      cb.className = 'lw-chip';
      cb.textContent = label;
      cb.addEventListener('click', () => {
        if (!current() || !cb.isConnected) return;
        inp.value = reading;
        submitPlain(reading, cb);
      });
      chipsBox.append(cb);
    }
    feedback.textContent = tx('読みを選ぶか入力してください。この回はヒントありとして記録されます。', 'Choose a reading or type it. This turn counts as assisted.');
    if (focusHere) chipsBox.firstElementChild.focus();
  }

  function submitPlain(raw, clickedBtn = null) {
    if (!alive || view !== 'master' || step !== 3 || s3Solved || !isJudged()) return;
    const cleaned = normalizeReadingAnswer(raw);
    if (!cleaned) return;
    const accepted = readingPrompt?.proof
      ? [normalizeReadingAnswer(cur.reading)] : acceptedReadings(cur).map(normalizeReadingAnswer);
    if (accepted.includes(cleaned)) {
      typedFirst = !clickedBtn && s3WrongCount === 0 && !s3Help.length && !shownCues.has(s3Key());
      shownCues.add(s3Key());
      s3Solved = true;
      el('s3-input').disabled = true;
      const now = Date.now();
      // no row is added for a pressed choice: the choices were recorded as reading help when they were shown
      lastAnsweredAt = now;
      lastElapsed = Math.max(300, performance.now() - s3StartTs);
      lastRating = s3WrongCount > 0 ? 1 : (lastElapsed < 2200 ? 4 : lastElapsed < 4800 ? 3 : 2);
      enterStep(4);
    } else if (cur.beginnerWord && cur.term === cur.primaryKanji && cleaned === normalizeReadingAnswer(cur.beginnerWord.reading)) {
      // the word it stands in, read whole: right about the word, not yet an answer about the kanji
      el('s3-status').innerHTML = wrapJaHtml(tx(`それは「${cur.beginnerWord.word}」の読みです。「${cur.term}」だけだと？`,
        `That reads the whole word ${cur.beginnerWord.word}. And ${cur.term} on its own?`));
    } else {
      shownCues.add(s3Key());
      s3WrongCount += 1;
      s3Help.push({ what: 'wrong-attempt', reveals: [], at: Date.now() });
      if (clickedBtn) clickedBtn.classList.add('is-wrong');
      if (s3ChoicesGiven()) {
        el('s3-input').value = '';
        el('s3-status').innerHTML = wrapJaHtml(tx('別の読みを試してください。', 'Try another reading.'));
      } else {
        el('s3-status').innerHTML = wrapJaHtml(tx('ちがいます。もう一度どうぞ。', 'Not that one. Try again.'));
      }
    }
  }

  async function reportToRealBunkiFsrs() {
    // only an answer that was judged, for the entry it was given for, is ever reported
    if (!s3Solved || !isJudged()) {
      return { write: false, reason: 'not-judged', line: 'Nothing was checked, so your review schedule is unchanged.' };
    }
    if (!window.__KAIRO_HOOKS__?.report) {
      return { write: false, reason: 'unavailable' };
    }
    // the card is the term the prompt showed (cardIdentity): 清 shows 清水, so the word is what was answered
    const card = cardIdentity(cur);
    const item = card.kind === 'word'
      ? { kind: 'word', term: card.id, reading: cur.reading, ...(cur.sheetWord?.seq ? { seq: cur.sheetWord.seq } : {}) }
      : { kind: 'kanji', literal: card.id };
    return window.__KAIRO_HOOKS__.report({
      kind: 'attempt',
      surface: 'world:living-world',
      item,
      tests: 'reading',
      answer: { rating: lastRating },
      revealed: true,
      answeredAt: lastAnsweredAt || Date.now(),
      help: s3Help.slice(),
      // Keep only a memory reference beside an attempt. No sentence, hint or input goes into the record.
    }, {
      plainLine: readingPrompt?.proof || null, typedFirst,
      ...(cur.sheetWord ? { epoch: cur.sheetWord.epoch, livingWord: cur.sheetWord } : {}),
    });
  }

  async function renderSettledAndSyncFsrs() {
    el('s4-heading').textContent = s3Given.get(s3Key())?.length
      ? tx('ヒントで読めました', 'You read it with help') : tx('読めました', 'You read it');
    el('s4-word').textContent = cur.term;
    el('s4-reading').textContent = cur.reading === cur.term ? '' : cur.reading || '';
    const sound = cur.fromKanji ? host.soundInWord?.(cur.primaryKanji, cur.term, cur.reading) : '';
    el('s4-meaning').innerHTML = [tx('', cur.meaning || ''),
      sound ? tx(`ここでは「${cur.primaryKanji}」を「${sound}」と読みます。`, `Here ${cur.primaryKanji} is read ${sound}.`) : '']
      .filter(Boolean).map(wrapJaHtml).join('<br>');

    // A bare word has no sentence. Never borrow a line or translation from the preceding step.
    const question = readingPrompt?.proof && readingPrompt.text !== cur.term &&
      typeof readingPrompt.english === 'string' && readingPrompt.english.trim() ? readingPrompt : null;
    if (question) {
      const target = `<strong>${escapeHtml(cur.term)}</strong>`;
      el('s4-ja').innerHTML = renderPassageHtml(cur.term, null, question.text, target);
      el('s4-en').textContent = question.english;
    }
    el('s4-example').classList.toggle('lw-hidden', !question);

    const badge = el('s4-fsrs-badge');
    const line = el('s4-fsrs-line');
    const enrollBtn = el('btn-enroll');
    enrollBtn.classList.add('lw-hidden');

    const visit = lessonVisit;
    badge.textContent = line.textContent = '';
    const res = await reportToRealBunkiFsrs().catch(() => ({ write: false, reason: 'unavailable' }));
    if (!stillSettling(visit)) {
      if (res?.write) host.onScheduleChanged?.();
      return;
    }
    if (res?.write) {
      const card = cardIdentity(cur); // the card the report above named
      const info = host.getSrsSummary?.(card.kind, card.id);
      badge.textContent = tx('復習を記録しました', 'Review recorded');
      line.textContent = tx('復習リストで次の予定を確認できます。', info || 'See your next date in Review.');
      host.onScheduleChanged?.();
    } else if (res?.reason === 'no-schedule') {
      badge.textContent = tx('練習できました', 'Practice complete');
      line.textContent = tx('あとでもう一度読むなら、復習リストへ。', 'Save this for another day.');
      if (host.enrollItem) {
        enrollBtn.textContent = tx(`「${cur.term}」を復習に追加`, `Add ${cur.term} to Review`);
        enrollBtn.disabled = false;
        enrollBtn.classList.remove('lw-hidden');
      }
    } else {
      badge.textContent = tx('練習できました', 'Practice complete');
      line.textContent = res?.reason === 'target-mismatch'
        ? tx('保存した言葉の読みを復習リストで確認できます。', 'Check the saved reading in Review.')
        : res?.reason === 'unavailable'
          ? tx('保存を確認できません。復習リストを開いてください。', 'Couldn’t confirm the save. Check Review.')
          : tx('次の復習日は変わりません。', 'Your review schedule is unchanged.');
    }
  }

  // Events
  const onMove = (e) => {
    const w = Math.max(window.innerWidth, 1); const h = Math.max(window.innerHeight, 1);
    const nx = Math.max(0, Math.min(1, e.clientX / w)); const ny = Math.max(0, Math.min(1, e.clientY / h));
    anim.motion = Math.min(1.0, anim.motion + Math.hypot(nx - anim.px, ny - anim.py) * 5.0);
    anim.px = nx; anim.py = ny;
    fx.setPointer(e.clientX, e.clientY, true);
  };
  dialog.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('resize', resizeAll);

  // Drag-to-pull-apart on Tier 2 Craft Table
  let dragging = false; let dragX = 0; let dragPull = 0;
  const vessel = el('vessel');
  vessel.addEventListener('pointerdown', (e) => {
    if (inInk || !cur.hasBlender3D || e.target.closest('button')) return;
    dragging = true; dragX = e.clientX; dragPull = anim.pull;
    vessel.classList.add('is-dragging');
    vessel.setPointerCapture?.(e.pointerId);
  });
  vessel.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dir = cur.kanjiSpec.radPos === 'right' ? 1 : -1;
    anim.pullTarget = Math.max(0, Math.min(1.1, dragPull + ((e.clientX - dragX) * dir) / 130));
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false; vessel.classList.remove('is-dragging');
    anim.pullTarget = anim.pullLocked ? 0.94 : 0;
  };
  vessel.addEventListener('pointerup', endDrag);
  vessel.addEventListener('pointercancel', endDrag);

  dialog.addEventListener('click', async (e) => {
    const tab = e.target.closest('.lw-tab');
    if (tab) { setView(tab.dataset.view); return; }
    const sbtn = e.target.closest('.lw-sbtn');
    if (sbtn) { enterStep(Number(sbtn.dataset.step)); return; }
    const actEl = e.target.closest('[data-act]');
    if (!actEl) return;
    const act = actEl.dataset.act;

    if (act === 'close') close();
    else if (act === 'back') popHistory();
    else if (act === 'home') {
      if (host.openHome) {
        if (alive && dialog.open && dialog.isConnected && activeModal?.dialog === dialog)
          host.openHome({ keyboard: e.detail === 0, dismiss: () => close(true, 'discard') });
      } else { close(true); host.goHome?.(); }
    }
    else if (act === 'part-all') {
      // The radical's full list. Where the canonical index is complete, the room parks under it and comes back
      // exactly as it was; otherwise it closes, keeping its place for Back.
      const char = cur.primaryKanji;
      const table = host.radicalIndex?.();
      const here = table?.complete && table.forKanji(char);
      if (here && typeof host.openRadical === 'function' && host.openRadical(here.number, here.char, dialogOrigin(actEl))) return;
      const at = place(); close(true); host.openPart?.(char, null, at);
    }
    else if (act === 'voice' || act === 'voice-kanji') {
      if (actEl.disabled) return;
      const cue = voicePlan(act);
      if (cue) speakWithNotice(cue, { press: true, cardKey: voiceKey() });
    } else if (act === 'watch') {
      if (vigRunning) stopVignette();
      else startWatchItForm();
    } else if (act === 'eq-left' || act === 'eq-right') {
      const partCh = cur.wordSpec?.parts?.[act === 'eq-left' ? 0 : 1]?.char;
      switchEntry(partCh && host.getKanji?.(partCh) ? partCh : cur.primaryKanji, 'craft', { pushHistory: true });
    } else if (act === 'to-craft') {
      setView('craft');
    } else if (act === 'to-master') {
      step = 1; setView('master');
    } else if (act === 'toggle-wood') {
      woodblock = !woodblock;
      syncWoodLabel();
      syncTargets();
    } else if (act === 'hold-open') {
      anim.pullLocked = !anim.pullLocked;
      anim.pullTarget = anim.pullLocked ? 0.94 : 0;
      el('btn-hold').textContent = anim.pullLocked ? tx('戻す', 'Snap Together') : tx('分ける', 'Pull Apart');
    } else if (act === 's1-hint') {
      el('s1-fb').innerHTML = wrapJaHtml(cur.hasBlender3D
        ? tx(`「${cur.radical.char}」に注目しましょう。`, cur.radical.hint || `Look for ${cur.radical.char}.`)
        : indexShapeHint(cur, host, tx));
    } else if (act === 's1-next') {
      enterStep(2);
    } else if (act === 'toggle-furi') {
      showFurigana = !showFurigana;
      if (showFurigana) shownCues.add(s3Key());
      enterStep(2);
      el('btn-furi').focus({ preventScroll: true });
    } else if (act === 's2-hear') {
      if (actEl.disabled || view !== 'master' || step !== 2) return;
      const spoken = voicePlan('s2-hear');
      if (spoken) speakWithNotice(spoken, { press: true, cardKey: voiceKey() });
    } else if (act === 's2-next') {
      enterStep(3);
    } else if (act === 's3-choices') {
      showS3Choices();
    } else if (act === 's3-ear') {
      if (actEl.disabled || view !== 'master' || step !== 3 || s3Solved || !isJudged() || s3ChoicesGiven()) return;
      const spoken = voicePlan('s3-ear');
      if (spoken) speakWithNotice(spoken, { press: true, cardKey: voiceKey() });
    } else if (act === 'enroll-srs') {
      const visit = lessonVisit;
      if (!stillSettling(visit) || actEl.disabled || actEl.classList.contains('lw-hidden')) return;
      actEl.disabled = true;
      actEl.textContent = tx('追加中…', 'Adding…');
      // one card for the enrollment, the report that follows it and the summary: the one the first report named
      const card = cardIdentity(cur);
      let ok = false;
      try {
        ok = await host.enrollItem?.(card.kind, card.id, cur.term, cur.reading, ...(cur.sheetWord ? [cur.sheetWord] : []));
      } catch { /* Keep can be retried while this entry is open. */ }
      if (!stillSettling(visit)) {
        if (ok) host.onScheduleChanged?.();
        return;
      }
      if (ok) {
        const res2 = await reportToRealBunkiFsrs().catch(() => ({ write: false, reason: 'unavailable' }));
        if (!stillSettling(visit)) { host.onScheduleChanged?.(); return; }
        const info = host.getSrsSummary?.(card.kind, card.id);
        el('s4-fsrs-badge').textContent = res2?.write
          ? tx('復習に追加し、解答を記録しました', 'Added to Review · Answer recorded')
          : tx('復習に追加しました', 'Added to Review');
        el('s4-fsrs-line').textContent = res2?.reason === 'unavailable'
          ? tx('記録を確認するには復習リストを開いてください。', 'Check Review for the next date.')
          : res2?.write
            ? tx('復習リストで次の予定を確認できます。', info || 'See your next date in Review.')
            : tx('今回は練習です。復習リストでまた会いましょう。', 'This answer was practice. Find the card in Review.');
        actEl.classList.add('lw-hidden');
        host.onScheduleChanged?.();
      } else {
        actEl.disabled = false;
        actEl.textContent = tx('追加できませんでした。もう一度', 'Couldn’t add. Try again');
      }
    }
  });

  el('s3-input').addEventListener('input', (e) => {
    const raw = e.target.value;
    const conv = romajiToHiragana(raw);
    if (conv !== raw) e.target.value = conv;
  });
  el('s3-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitPlain(el('s3-input').value);
  });

  function detach() {
    endTravel();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    window.removeEventListener('resize', resizeAll);
    if (activeModal === modal) {
      activeModal = null;
      if (window.__BUNKI_LIVING_WORLD__ === modal) delete window.__BUNKI_LIVING_WORLD__;
      document.documentElement.removeAttribute('data-lens-open');
    }
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    dialog.remove();
  }

  // Only available in Craft. Do not call setView or renderCraft on return.
  // The identical DOM holds the lesson, drawer, selected glyph and innermost scroll.
  function dialogOrigin(invoker) {
    const scroll = [dialog, ...dialog.querySelectorAll('*')]
      .filter(node => node.scrollLeft || node.scrollTop)
      .map(node => [node,node.scrollLeft,node.scrollTop]);
    return {
      invoker, opener,
      park() {
        parked = true;
        clearVoiceStatus(); audio.stopVoice(); stopVignette(); endDrag();
        detach();
      },
      resume() {
        if (!alive || !parked || activeModal || !dialog.contains(invoker)) return false;
        document.body.append(dialog);
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open','');
        parked = false;
        activeModal = modal;
        window.__BUNKI_LIVING_WORLD__ = modal;
        document.documentElement.setAttribute('data-lens-open','');
        window.addEventListener('resize', resizeAll);
        resizeAll();
        for (const [node,x,y] of scroll) { node.scrollLeft = x; node.scrollTop = y; }
        invoker.focus({preventScroll:true});
        lastTs = performance.now();
        raf = requestAnimationFrame(loop);
        return true;
      },
      discard() { close(true, 'discard'); },
    };
  }

  function teardown(reason) {
    if (removed) return;
    removed = true;
    clearTimeout(closingTimer);
    detach();
    bgGL.destroy(); craftGL.destroy();
    if (buildGL) buildGL.destroy();
    audio.destroy();
    if (reason === 'back' && opener?.isConnected) opener.focus({preventScroll:true});
    onClose?.(reason);
  }

  function close(immediate = false, reason = 'back') {
    if (!alive) { if (immediate) teardown(reason); return; }
    alive = false;
    if (offVoiceReady) { offVoiceReady(); offVoiceReady = null; }
    clearVoiceStatus();
    audio.stopVoice();
    stopVignette();
    if (s1PreviewTimer) clearTimeout(s1PreviewTimer);
    if (s1AutoNextTimer) clearTimeout(s1AutoNextTimer);
    if (immediate || parked) { teardown(reason); return; }
    if (dialog.classList.contains('lw-sky-origin')) {
      dialog.style.setProperty('--lw-leaving-alpha', getComputedStyle(dialog).opacity);
      if (reason === 'back') try { travelWord(true); } catch { endTravel(); }
    }
    dialog.classList.add('is-closing');
    closingTimer = setTimeout(() => teardown(reason), 180);
  }

  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let lastTs = performance.now();
  function loop(ts) {
    if (!alive || parked) return;
    const dt = Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000));
    lastTs = ts;
    const quiet = !!reduceMotion?.matches;
    const t = quiet ? 0 : ts * 0.001;
    const lerp = 1 - Math.exp(-dt * 7.5);
    const nLerp = anim.targetNight < anim.night ? 1 - Math.exp(-dt * 11.0) : lerp;

    anim.night += (anim.targetNight - anim.night) * nLerp;
    anim.dioramaMix += (anim.targetDioramaMix - anim.dioramaMix) * lerp;
    anim.woodblockDay += (anim.targetWoodblockDay - anim.woodblockDay) * lerp;
    anim.spx += (anim.px - anim.spx) * (1 - Math.exp(-dt * 8));
    anim.spy += (anim.py - anim.spy) * (1 - Math.exp(-dt * 8));
    anim.motion *= Math.exp(-dt * 1.45);
    anim.vigBeat *= Math.exp(-dt * 1.2);

    const f = (anim.pullTarget - anim.pull) * 0.16;
    anim.pullVel = (anim.pullVel + f) * 0.72;
    anim.pull = Math.max(0, anim.pull + anim.pullVel);

    if (quiet) {
      anim.night = anim.targetNight;
      anim.dioramaMix = anim.targetDioramaMix;
      anim.woodblockDay = anim.targetWoodblockDay;
      anim.spx = anim.spy = 0.5;
      anim.motion = anim.vigBeat = anim.pullVel = 0;
      anim.pull = anim.pullTarget;
    }

    if (view === 'scene' && cur.wordSpec?.effect === 'still') {
      el('still-note').innerHTML = anim.motion < 0.06
        ? wrapJaHtml('Stillness settled — 静か (shizuka)')
        : 'Hold still to let the ripples settle into a mirror…';
    }

    if (!(onPage && !cur.hasScene)) bgGL.resize();
    if (!(onPage && !cur.hasScene)) bgGL.render({
      time: t, pointerX: anim.spx, pointerY: anim.spy,
      night: anim.night, dioramaMix: anim.dioramaMix, woodblockDay: anim.woodblockDay,
      effectIdx: EFFECT_INDEX[cur.kanjiSpec.effect] ?? 4,
      motion: anim.motion, vignetteBeat: anim.vigBeat, pigment: cur.radical.rgb,
    });

    if (view === 'craft' && !inInk) {
      craftGL.resize();
      const r = craftCanvas.getBoundingClientRect();
      const lx = !quiet && r.width > 0 ? Math.max(0, Math.min(1, (anim.spx * window.innerWidth - r.left) / r.width)) : 0.5;
      const ly = !quiet && r.height > 0 ? Math.max(0, Math.min(1, (anim.spy * window.innerHeight - r.top) / r.height)) : 0.5;
      const radPos = cur.kanjiSpec.radPos || 'left';
      const sideSign = radPos === 'right' ? 1.0 : -1.0;
      craftGL.render({
        time: t, pointerX: lx, pointerY: ly,
        radOffsetX: cur.hasBlender3D ? sideSign * anim.pull * 0.115 : 0,
        radOffsetY: 0, pull: cur.hasBlender3D ? anim.pull : 0,
        radPos, woodblock: anim.woodblockDay, probeEmpty: false,
        wrongFlash: 0, sealed: 0.25, pigment: onPage && !cur.hasScene ? onPage.radical : cur.radical.rgb,
        ink: onPage && !cur.hasScene ? onPage.key : null,
      });
    } else if (view === 'master' && step === 1 && cur.hasBlender3D && !inkOnly && buildGL) {
      buildGL.resize();
      const prevMon = s1PreviewSlug
        ? Object.values(FLAGSHIP_KANJI).find((m) => m.slug === s1PreviewSlug) || cur.kanjiSpec
        : cur.kanjiSpec;
      const pRad = radicalMeta(prevMon.radical);
      buildGL.render({
        time: t, pointerX: anim.spx, pointerY: anim.spy,
        radOffsetX: 0, radOffsetY: 0, pull: 0,
        radPos: prevMon.radPos || 'left',
        woodblock: 0, probeEmpty: !s1Solved && !s1PreviewSlug,
        wrongFlash: s1WrongFlash, sealed: s1Solved ? 0.9 : 0.1, pigment: pRad.rgb,
      });
    }

    // Subtle tension strands on Scene (when not running Watch it form) or Craft unravel
    fxCtx?.clearRect(0, 0, window.innerWidth, window.innerHeight);
    let alpha = 0;
    if (view === 'scene' && !vigRunning) {
      const rL = $('[data-act="eq-left"]').getBoundingClientRect();
      const rR = $('[data-act="eq-right"]').getBoundingClientRect();
      if (rL.width > 0 && rR.width > 0) {
        const cy = (rL.top + rL.bottom) * 0.5;
        fx.setAnchors([-10, -3, 4, 11].map((off, i) => ({
          ax: rL.right - 2, ay: cy + off * 0.7, bx: rR.left + 2, by: cy + off * 0.7,
          color: cur.radical.color, soft: cur.radical.soft, width: i === 1 || i === 2 ? 2.0 : 1.2, sag: 10 + i * 3,
        })));
        alpha = 0.85;
      }
    } else if (view === 'craft' && !inInk && cur.hasBlender3D && anim.pull > 0.04) {
      const r = craftCanvas.getBoundingClientRect();
      if (r.width > 0) {
        const isRight = cur.kanjiSpec.radPos === 'right';
        const dir = isRight ? 1 : -1;
        const seam = isRight ? 0.62 : 0.36;
        const ys = cur.kanjiSpec.anchorYs || [0.28, 0.50, 0.72];
        fx.setAnchors(ys.map((ny, i) => ({
          ax: r.left + seam * r.width + anim.pull * 0.115 * r.width * dir,
          ay: r.top + ny * r.height,
          bx: r.left + seam * r.width - anim.pull * 0.070 * r.width * dir,
          by: r.top + ny * r.height,
          color: cur.radical.color, soft: cur.radical.soft, width: i % 2 === 0 ? 2.0 : 1.25, sag: 6 + i * 2,
        })));
        alpha = Math.min(1, anim.pull * 2.5);
      }
    }
    if (!quiet) fx.step(dt * 60, t);
    if (fxCtx && !quiet) fx.render(fxCtx, alpha);
    raf = requestAnimationFrame(loop);
  }

  // a page opened from here comes back to here: the same kanji, the same view, the same way back through the family
  function place() {
    return { text, word, cur: rootEntry(), view, step: Math.min(step, 3), shownCues: [...shownCues], s3Given: [...s3Given], history: historyStack.slice(), scroll: $('.lw-body').scrollTop };
  }
  if (resume?.cur) {
    cur = resume.cur;
    historyStack.push(...(resume.history || []));
    step = resume.step || 1;
    view = resume.view || view;
  }

  syncPigment();
  setView(view);
  // A slow dictionary must not hold up the sheet, or replace a question in flight.
  void host.pendingParts?.()?.then(loaded => {
    if (loaded && alive && view === 'craft') renderCraft(true);
  });
  offVoiceReady = host.onVoiceReady?.(() => { if (alive) syncVoiceButtons(); }) || null;
  void audio.init().then(() => { if (alive) syncVoiceButtons(); });
  if (resume) $('.lw-body').scrollTop = resume.scroll || 0;
  try { travelWord(); } catch { endTravel(); }
  raf = requestAnimationFrame(loop);

  const modal = { close, dialog, setView, enterStep, switchEntry, popHistory };
  activeModal = modal;
  window.__BUNKI_LIVING_WORLD__ = modal;
  return modal;
}
