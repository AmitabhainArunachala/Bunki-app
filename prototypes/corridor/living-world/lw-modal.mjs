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
import { carrySkyWord, inspectLetter, indexComparison, plainReadingPrompt, resolveLivingEntry, resolveSheetWord, acceptedReadings, cardIdentity, FLAGSHIP_KANJI, radicalMeta, familyStrokeCount, sharedFamilyOn } from './lw-data.mjs';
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
function renderIndexCheck(el, entry, exercise, tx, current) {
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
    title.textContent = entry.radical.char
      ? tx(`部首は「${entry.radical.char}」です。`, `Find it under ${entry.radical.char} in a kanji dictionary.`)
      : tx('この字の形を見てみましょう。', 'Look closely at the shape.');
    return;
  }

  title.textContent = tx('辞書で同じ部首を引くと、どの字が見つかりますか？', 'Which character is listed under the same radical?');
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
        line.textContent = tx(
          `「${char}」も「${option.char}」も、部首は「${exercise.radical}」です。`,
          `${char} and ${option.char} are both indexed under ${exercise.radical}.`,
        );
      } else {
        button.classList.add('is-wrong');
        button.lang = tx('ja', 'en');
        button.setAttribute('aria-label', tx(`${option.char}、部首は${option.radical}。`,
          `${option.char}, indexed under ${option.radical}.`));
        line.textContent = tx(
          `「${option.char}」の部首は「${option.radical}」。もう一度選んでみましょう。`,
          `${option.char} is indexed under ${option.radical}. Try another character.`,
        );
      }
    });
    buttons.push(button);
    choices.append(button);
  }
}

function dictionaryPanel(entry, host, tx) {
  const char = entry.primaryKanji;
  const base = host.getKanji?.(char);
  const indexed = Number.isInteger(base?.rad) && base.rad > 0 && base.radChar;
  if (!indexed) return null;
  const part = entry.kanjiSpec.radical;
  const curated = entry.hasBlender3D;
  const candidates = curated
    ? (host.findRadicalSiblings?.(indexed, char, 4) || []).map(item => item.char)
    : host.findIndexContrasts?.(char) || [];
  const seen = new Set([char]);
  const items = [];
  for (const glyph of candidates) {
    if (!glyph || seen.has(glyph)) continue;
    const rec = host.getKanji?.(glyph);
    if (!Number.isInteger(rec?.rad) || rec.rad < 1 || !rec.radChar) continue;
    if (curated ? (rec.rad !== base.rad || rec.radChar !== indexed)
      : (rec.rad === base.rad || rec.radChar === indexed)) continue;
    seen.add(glyph);
    const gloss = String((Array.isArray(rec.m) ? rec.m[0] : rec.m) || '').split(';')[0].trim();
    items.push({ char: glyph, caption: curated ? tx('', gloss) : tx(`部首　${rec.radChar}`, `Under ${rec.radChar}`) });
  }
  const name = base.radBase ? `（${base.radBase}）` : '';
  const title = tx(`部首　${indexed}${name}`, `Indexed under ${indexed}${name}`);
  const story = curated && indexed !== part
    ? tx(`「${char}」は「${indexed}」で引きます。形を分けると「${part}」も見えます。`,
      `Find ${char} under ${indexed}. The carving shows the shape ${part}.`)
    : !curated && items.length
      ? tx('こちらは別の部首で引く字です。', 'These characters sit under other radicals.')
      : items.length
        ? tx(`「${char}」と同じ部首の字です。`, `These share the dictionary radical of ${char}.`)
        : tx(`辞書で「${char}」を探すときの手がかりです。`, `Use this radical to find ${char} in a kanji dictionary.`);
  return { title, story, items };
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

let activeModal = null;

export async function openLivingWorld({ text, word = null, skyWord = null, opener = null, host = {}, valid, onClose } = {}) {
  if (skyWord && !word) return null;
  await ensureCss();
  if (valid && !valid()) return null;
  const base = word ? resolveSheetWord(text, word, host, { inspect: !skyWord }) : resolveLivingEntry(text, host);
  const entry = skyWord ? carrySkyWord(base, skyWord, host, word) : base;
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
  dialog.setAttribute('aria-label', tx(`${entry.term}の世界`, `${entry.term} · Living Kanji World`));

  dialog.innerHTML = `
    <canvas class="lw-bg-canvas" aria-hidden="true"></canvas>
    <canvas class="lw-fx-canvas" aria-hidden="true"></canvas>

    <header class="lw-bar">
      <button type="button" class="lw-back" data-act="back" data-el="back-btn">‹ Back<span class="lw-back-ext"> to page</span></button>

      <nav class="lw-tabs" aria-label="${tx('学ぶ順序', 'Lesson steps')}">
        <button type="button" class="lw-tab" data-view="scene"><span class="lw-tab-num">1 · </span><span>${tx('物語', 'Story')}</span></button>
        <span class="lw-sep" data-scene-sep></span>
        <button type="button" class="lw-tab" data-view="craft"><span class="lw-tab-num" data-el="tab-craft-num">2 · </span><span>${tx('形', 'Parts')}</span></button>
        <span class="lw-sep"></span>
        <button type="button" class="lw-tab" data-view="master"><span class="lw-tab-num" data-el="tab-master-num">3 · </span><span>${tx('練習', 'Practice')}</span></button>
      </nav>

      <div class="lw-tools">
        ${host.openHome ? `<button type="button" class="lw-tool lw-home" data-act="home" aria-label="${tx('空へ戻る', 'Home · return to the sky')}">${tx('空へ', 'Home')}</button>` : ''}
        <button type="button" class="lw-tool" data-act="voice" aria-label="${tx('音声を聞く', 'Listen')}" title="${tx('音声を聞く', 'Listen')}">${SPK_SVG}<span class="lw-listen-lbl">${tx('聞く', 'Listen')}</span></button>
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
              <div class="lw-eq-node" data-el="eq-left">
                <span class="lw-eq-k" data-el="eq-lk" lang="ja"></span>
                <span class="lw-eq-r" data-el="eq-lr"></span>
              </div>
              <div class="lw-eq-mid">
                <span class="lw-eq-word" data-el="eq-w" lang="ja"></span>
                <span class="lw-eq-read" data-el="eq-rd" lang="ja"></span>
                <span class="lw-eq-mean" data-el="eq-mn"></span>
              </div>
              <div class="lw-eq-node" data-el="eq-right">
                <span class="lw-eq-k" data-el="eq-rk" lang="ja"></span>
                <span class="lw-eq-r" data-el="eq-rr"></span>
              </div>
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
          <div class="lw-craft-top">
            <div class="lw-fam-wrap">
              <span class="lw-fam-label" data-el="fam-label">Same family:</span>
              <div class="lw-fam-rail" data-el="fam-rail"></div>
            </div>
            <button type="button" class="lw-pill" data-act="toggle-wood">
              <span data-el="wood-lbl"></span>
            </button>
          </div>
          <div class="lw-craft-grid">
            <div class="lw-vessel" data-el="vessel">
              <div class="lw-print">
                <canvas class="lw-craft-canvas" data-el="craft-canvas" aria-hidden="true"></canvas>
                <div class="lw-glaze" data-el="glaze" aria-hidden="true"></div>
                <div class="lw-ink-study lw-hidden" data-el="ink-study"></div>
              </div>
              <div class="lw-in-use" data-el="in-use"></div>
              <div class="lw-vessel-bar">
                <span class="lw-vessel-hint" data-el="vessel-hint"></span>
                <button type="button" class="lw-pill" data-act="hold-open" data-el="btn-hold">${tx('分ける', 'Pull Apart')}</button>
                <button type="button" class="lw-pill lw-hidden" data-el="ink-toggle">Stroke order</button>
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
                <button type="button" class="lw-pill" data-act="voice-kanji" aria-label="${tx('読みを聞く', 'Hear the reading')}">${SPK_SVG}</button>
              </div>
              <div class="lw-parts" data-el="parts-row">
                <button type="button" class="lw-part is-rad" aria-expanded="false" data-act="toggle-drawer">
                  <span class="lw-pk" data-el="rad-k" lang="ja"></span>
                  <span data-el="rad-lbl"></span>
                </button>
                <span data-el="spine-plus" style="opacity:.45">+</span>
                <span class="lw-part" data-el="spine-chip"><span class="lw-pk" data-el="spine-k" lang="ja"></span><span data-el="spine-lbl"></span></span>
              </div>
              <p class="lw-card-story" data-el="card-story"></p>
              <div class="lw-drawer lw-hidden" data-el="drawer">
                <div class="lw-drawer-head">
                  <strong data-el="drawer-title"></strong>
                  <button type="button" class="lw-drawer-close" data-act="close-drawer" aria-label="${tx('閉じる', 'Close')}">×</button>
                </div>
                <p class="lw-drawer-story" data-el="drawer-story"></p>
                <div class="lw-drawer-grid" data-el="drawer-grid"></div>
              </div>
              <div class="lw-card-acts">
                <button type="button" class="lw-cta" data-act="to-master"><span>${tx('練習する →', 'Practice what you learned →')}</span></button>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <!-- VIEW 3: PRACTICE (CLEAN 3-STEP FLOW -> REAL BUNKI FSRS-6 SYNC!) -->
      <div class="lw-pane lw-hidden" data-pane="master">
        <div class="lw-master">
          <div class="lw-step-rail" data-el="step-rail" role="group" aria-label="${tx('練習の順序', 'Practice steps')}">
            <button type="button" class="lw-sbtn is-active" data-step="1">${tx('1 · 組み立て', '1 · Build')}</button>
            <span style="opacity:.3">→</span>
            <button type="button" class="lw-sbtn" data-step="2">${tx('2 · 文', '2 · Read')}</button>
            <span style="opacity:.3">→</span>
            <button type="button" class="lw-sbtn" data-step="3">3 · Recall</button>
          </div>

          <!-- Step 1: Position-Aware Zero-Spoiler Build -->
          <div class="lw-spanel" data-spanel="1">
            <div class="lw-skicker" data-el="s1-kicker"></div>
            <div class="lw-bframe" data-el="s1-frame" lang="ja"></div>
            <div class="lw-bmean" data-el="s1-mean"></div>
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
            <div class="lw-skicker">${tx('文の中で読む', 'Step 2 of 3 · Read in a Sentence')}</div>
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
            <div class="lw-skicker" data-el="s3-kicker"></div>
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
            <p class="lw-fb" data-el="s3-fb" role="status" aria-live="polite"></p>
            <!-- A term with no attested reading is only looked at: nothing to answer, nothing recorded -->
            <div class="lw-s4-acts lw-hidden" data-el="s3-look-acts">
              <button type="button" class="lw-cta-ink" data-act="close"><span>${tx('戻る', 'Done')}</span></button>
              <button type="button" class="lw-pill" data-act="to-craft"><span>${tx('形をもう一度見る', 'See the parts again')}</span></button>
            </div>
          </div>

          <!-- Result after the learner's answer. -->
          <div class="lw-spanel lw-hidden" data-spanel="4">
            <div class="lw-skicker">${tx('読み方', 'Reading')}</div>
            <div data-el="s4-summary">
              <div style="font:600 44px/1.15 var(--lw-serif);margin:6px 0" data-el="s4-word" tabindex="-1" lang="ja" aria-describedby="lw-answer-reading"></div>
              <div style="font:500 22px/1.55 var(--lw-serif);overflow-wrap:anywhere" data-el="s4-reading" id="lw-answer-reading" lang="ja"></div>
              <div class="lw-fb" data-el="s4-meaning" lang="en"></div>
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
  audio.init();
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

  async function speakWithNotice(text, options = {}) {
    clearVoiceStatus();
    const req = voiceStatusReq;
    let ok = false;
    try { ok = await audio.speak(text, options); } catch { ok = false; }
    if (req !== voiceStatusReq) return;
    if (ok) { clearVoiceStatus(); return; }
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

  // Real back-stack so clicking 感 or a sibling NEVER traps or strands the learner!
  const historyStack = [];

  let s1Solved = false;
  let s1PreviewSlug = null;
  let s1PreviewTimer = null;
  let s1AutoNextTimer = null;
  let s1WrongFlash = 0;
  let s3StartTs = 0;
  let s3Solved = false;
  let matchedKana = '';
  let s3WrongCount = 0;
  let s3Help = [];
  let readingPrompt = null;
  let typedFirst = false;
  const shownCues = new Set();
  // Only a term with an attested reading of its own is judged (lw-data acceptedReadings); any other is looked at.
  const isJudged = () => acceptedReadings(cur).length > 0;
  // Reading help the learner asked for on the recall step, kept by entry for as long as this room is open: stepping
  // back into the step, or over to another entry and back, does not unsay that the answer was shown.
  const s3Given = new Map();
  const s3Key = () => JSON.stringify([cur.term, cur.reading]);
  // A reading already printed in the sky is not a cold first attempt.
  if (skyWord?.reading) shownCues.add(s3Key());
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

  function syncWoodLabel() {
    el('wood-lbl').textContent = woodblock ? tx('夜の漆', '☾ Night Lacquer') : tx('木版', '☀ Carved Wood');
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
      anim.targetNight = woodblock ? 0 : 1;
      anim.targetDioramaMix = 0;
      anim.targetWoodblockDay = woodblock && step <= 2 ? 1 : 0;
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
    // Printed dictionary readings do not select a pronunciation. Only an
    // attested example may speak for a character without a study answer.
    const lookOnly = cur.kind === 'kanji' && !isJudged();
    for (const action of ['voice', 'voice-kanji', 's3-ear', 's2-hear']) {
      const button = $('[data-act="' + action + '"]');
      const unavailable = lookOnly && !(action === 'voice-kanji' && cur.beginnerWord);
      button.disabled = unavailable || (!!cur.sheetWord && !cur.reading && action !== 's2-hear');
      button.classList.toggle('lw-hidden', unavailable);
    }
    clearVoiceStatus();
    audio.stopVoice();
    if (v === 'scene' && !cur.hasScene) v = 'craft';
    view = v;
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
    if (view === 'scene') { renderScene(); bindSceneParts(); }
    if (view === 'craft') renderCraft();
    if (view === 'master') enterStep(step >= 1 && step <= 3 ? step : 1);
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
    clearVoiceStatus();
    audio.stopVoice();
    const next = entry.sheetWord && newText === entry.primaryKanji ? entry : resolveLivingEntry(newText, host);
    if (!next) return;
    // A story's primary letter can be the same glyph and term. Its
    // inspection is still a new stop with a distinct return target.
    const part = view === 'scene' && keepView === 'craft' && anchor?.dataset.act;
    if (pushHistory && (part || cur.term !== next.term || cur.primaryKanji !== next.primaryKanji)) {
      const place = anchor && view === 'craft' ? {
        char: anchor.dataset.kin, grid: anchor.classList.contains('lw-uni-btn'),
        open: !el('drawer').classList.contains('lw-hidden'), scroll: $('.lw-body').scrollTop,
      } : part ? { part, scroll: $('.lw-body').scrollTop } : null;
      historyStack.push({ term: cur.kind === 'kanji' ? cur.primaryKanji : cur.term, view, step, place,
        marks: view === 'craft' ? saveMarks() : null, selected: (cur.sheetWord || cur.skyLetters) ? cur : null });
    }
    cur = next;
    s3Solved = false; // an answer belongs to the entry it was given for
    anim.pullLocked = false; anim.pullTarget = 0;
    el('btn-hold').textContent = tx('分ける', 'Pull Apart');
    el('drawer').classList.add('lw-hidden');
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
    el('drawer').classList.add('lw-hidden');
    syncPigment();
    step = prev.step || 1;
    if (prev.marks) restoreMarks(prev.marks);
    setView(prev.view || (cur.hasScene ? 'scene' : 'craft'));
    if (view === 'scene' && prev.place?.part) {
      $('.lw-body').scrollTop = prev.place.scroll;
      const target = el(prev.place.part);
      if (target?.dataset.act === prev.place.part) target.focus({ preventScroll: true });
    }
    if (view === 'craft' && prev.place) {
      const { grid, char, open, scroll } = prev.place;
      if (open) setDrawer(true, false);
      const parent = el(grid ? 'drawer-grid' : 'fam-rail');
      const target = [...parent.querySelectorAll('[data-kin]')].find(btn => btn.dataset.kin === char);
      $('.lw-body').scrollTop = scroll;
      (target || el('back-btn')).focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
    }
  }

  function setDrawer(open, reveal = true) {
    const trigger = $('[data-act="toggle-drawer"]');
    const show = !!open && !trigger.disabled;
    el('drawer').classList.toggle('lw-hidden', !show);
    trigger.setAttribute('aria-expanded', String(show));
    if (!reveal) return;
    if (show) {
      el('drawer').scrollIntoView({ block: 'nearest' });
      $('[data-act="close-drawer"]').focus({ preventScroll: true });
    } else trigger.focus();
  }

  // Keep the whole spelling in the story. Only an exact, inspectable
  // character owns a button. A kana ending has no substitute target.
  function sceneLetter(action) {
    const w = cur.wordSpec;
    if (!cur.hasScene || w?.parts?.length !== 2 || w.parts.map(p => p.char).join('') !== w.word) return '';
    const ch = w.parts[action === 'eq-left' ? 0 : 1].char;
    if (!/^\p{Script=Han}$/u.test(ch)) return '';
    if (FLAGSHIP_KANJI[ch]?.char === ch) return ch;
    const record = host.getKanji?.(ch) || host.getKanjiDisplay?.(ch);
    return record?.c === ch ? ch : '';
  }

  function bindSceneParts() {
    for (const side of ['eq-left', 'eq-right']) {
      const prior = el(side), ch = sceneLetter(side);
      const node = document.createElement(ch ? 'button' : 'div');
      node.className = 'lw-eq-node';
      node.dataset.el = side;
      node.append(...prior.children);
      const [glyph, gloss] = node.children;
      if (ch) {
        const term = cur.wordSpec.word;
        const label = tx(`「${term}」の「${ch}」を見る`, `Inspect ${ch} in ${term}`);
        node.type = 'button';
        node.dataset.act = side;
        node.setAttribute('title', label);
        node.setAttribute('aria-label', label + tx('', ' · ' + gloss.textContent));
      } else if (/^[\p{Script=Hiragana}\p{Script=Katakana}]+$/u.test(glyph.textContent)) {
        gloss.textContent = tx('かな', gloss.textContent);
      }
      prior.after(node);
      prior.remove();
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

  // Orientation belongs to the carving. The drawer separately names the
  // dictionary radical, which may be a different shape.
  function sideOf(k, spine = false) {
    return (k.radPos === 'right') !== spine ? tx('右', 'right') : tx('左', 'left');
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
        label: wrapJaHtml(tx('1 · 形', '1 · Part') + ` (${r.char})`),
        visual: `
          <div class="lw-tile is-rad">
            <span class="lw-tile-k" lang="ja">${r.char}</span>
            <span class="lw-tile-sub">${sideOf(k)}</span>
          </div>`,
        caption: tx(`「${k.char}」の${sideOf(k)}側に「${r.char}」があります。`, `Find ${r.char} on the ${sideOf(k)} of ${k.char}.`),
      },
      {
        label: wrapJaHtml(tx('2 · 漢字', '2 · Kanji') + ` (${k.char})`),
        visual: k.radPos === 'right'
          ? `
            <div class="lw-tile"><span class="lw-tile-k" lang="ja">${k.spine}</span><span class="lw-tile-sub">${sideOf(k, true)}</span></div>
            <span class="lw-tile-op">+</span>
            <div class="lw-tile is-rad"><span class="lw-tile-k" lang="ja">${r.char}</span><span class="lw-tile-sub">${sideOf(k)}</span></div>
            <span class="lw-tile-op">=</span>
            <div class="lw-tile is-fused"><span class="lw-tile-k" lang="ja">${k.char}</span><span class="lw-tile-sub">${escapeHtml(k.meaning)}</span></div>`
          : `
            <div class="lw-tile is-rad"><span class="lw-tile-k" lang="ja">${r.char}</span><span class="lw-tile-sub">${sideOf(k)}</span></div>
            <span class="lw-tile-op">+</span>
            <div class="lw-tile"><span class="lw-tile-k" lang="ja">${k.spine}</span><span class="lw-tile-sub">${sideOf(k, true)}</span></div>
            <span class="lw-tile-op">=</span>
            <div class="lw-tile is-fused"><span class="lw-tile-k" lang="ja">${k.char}</span><span class="lw-tile-sub">${escapeHtml(k.meaning)}</span></div>`,
        caption: tx(`「${r.char}」と「${k.spine}」を合わせると「${k.char}」になります。`, `${r.char} and ${k.spine} form ${k.char}.`),
      },
      {
        label: wrapJaHtml(tx('3 · 言葉', '3 · Word') + ` (${w.word})`),
        visual: `
          <div class="lw-tile"><span class="lw-tile-k" lang="ja">${w.parts[0].char}</span><span class="lw-tile-sub">${escapeHtml(w.parts[0].role)}</span></div>
          <span class="lw-tile-op">+</span>
          <div class="lw-tile"><span class="lw-tile-k" lang="ja">${w.parts[1].char}</span><span class="lw-tile-sub">${escapeHtml(w.parts[1].role)}</span></div>
          <span class="lw-tile-op">=</span>
          <div class="lw-tile is-fused"><span class="lw-tile-k" lang="ja">${w.word}</span><span class="lw-tile-sub">${wrapJaHtml(w.reading)} · ${escapeHtml(w.meaning)}</span></div>`,
        caption: tx(`「${w.word}」は「${w.reading}」と読みます。`, `Together they form ${w.word} (${w.reading}) — "${w.meaning}".`),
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

  // A deeper family can lead to the very same glyph. Save only the
  // departing spelling's marks so Back restores its place in each letter.
  function saveMarks() {
    return (cur.skyLetters || [cur.primaryKanji]).map(ch => ({
      ch, value: ch === shown && hands?.count ? hands.value() : inkPositions.get(ch),
      paper: paperChosen.has(ch),
    }));
  }
  function restoreMarks(marks) {
    // Retire the child reader before craftSurface can overwrite the parent.
    if (hands?.count && shown) inkPositions.set(shown, hands.value());
    hands = null;
    for (const { ch, value, paper } of marks) {
      if (value == null) inkPositions.delete(ch); else inkPositions.set(ch, value);
      if (paper) paperChosen.add(ch); else paperChosen.delete(ch);
    }
  }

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
          el('drawer').classList.add('lw-hidden');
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
    // Keep the sheet's word meaning next to its spelling. The card below
    // describes the selected character in isolation.
    if (!skyWord && tx('', here.meaning)) {
      const gloss = document.createElement('span');
      gloss.lang = 'en';
      gloss.textContent = here.meaning;
      block.append(gloss);
    }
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
      try { craftGL.setDynamicKanji(k.char, paths, null, k.radPos || 'left'); }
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

  // The dictionary title is a door. The compare button, carved shapes and
  // authored sound rail keep their own jobs. A partial index makes no claim.
  function groupTitle(holder, fallback, enabled) {
    holder.innerHTML = wrapJaHtml(fallback);
    const table = enabled && host.radicalIndex?.();
    const here = table?.complete && table.forKanji(cur.primaryKanji);
    const group = here && table.group(here.number);
    if (!group?.complete || typeof host.openRadical !== 'function') return false;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lw-group-link';
    button.dataset.radicalGroup = String(group.number);
    button.setAttribute('aria-haspopup','dialog');
    const form = here.display === group.glyph ? group.glyph : here.display + '〈' + group.glyph + '〉';
    const name = here.name ? ' ' + here.name : '';
    const label = tx('部首　' + form + name + '　全' + group.total + '字',
      'Under ' + form + name + ' · All ' + group.total);
    button.innerHTML = wrapJaHtml(label);
    button.addEventListener('click', e => {
      e.stopPropagation();
      if (!alive || parked || view !== 'craft' || here.char !== cur.primaryKanji) return;
      if (!host.openRadical(here.number, here.char, dialogOrigin(button))) {
        clearVoiceStatus();
        voiceStatus.textContent = tx('今は部首の一覧を開けません。','The radical list is unavailable.');
      }
    });
    holder.replaceChildren(button);
    return true;
  }

  function renderCraft() {
    const k = cur.kanjiSpec;
    const r = cur.radical;
    // Put the impression and the word above the fold. DOM and keyboard
    // order agree, including on return from a different dictionary family.
    const top = $('.lw-craft-top');
    if (cur.skyLetters) $('.lw-card-head').after(top);
    else if (top.parentNode !== $('.lw-craft')) $('.lw-craft').prepend(top);
    placeExample();
    craftSurface();

    const panel = dictionaryPanel(cur, host, tx);
    const carved = cur.hasBlender3D;
    const shared = sharedFamilyOn(cur, host);
    const label = !carved ? tx(`部首　${r.char}`, `Under ${r.char}`)
      : cur.familyChars.length === 1 ? tx(`部品　${k.spine}`, `Part · ${k.spine}`)
        : tx(`共通の形　${k.spine}`, `Shared part · ${k.spine}`) +
          (shared ? tx(`　音読み ${shared}`, ` · On ${shared}`) : '');
    const linked = groupTitle(el('fam-label'), label, !carved);
    const rail = el('fam-rail');
    rail.parentElement.classList.toggle('lw-hidden', !linked && !carved && cur.familyChars.length < 2);
    rail.classList.toggle('lw-hidden', !carved && cur.familyChars.length < 2);
    rail.replaceChildren();
    for (const ch of cur.familyChars) {
      const fMon = carved && FLAGSHIP_KANJI[ch];
      const fRad = fMon ? radicalMeta(fMon.radical) : r;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.kin = ch;
      const selected = ch === k.char;
      btn.className = `lw-fam-btn${selected ? ' is-active' : ''}`;
      if (selected) btn.setAttribute('aria-current', 'true');
      btn.style.setProperty('--m-pigment', fRad.color);
      const count = fMon ? 0 : familyStrokeCount(ch, host);
      const caption = fMon ? tx(`${sideOf(fMon)}に${fRad.char}`, `${fRad.char} on the ${sideOf(fMon)}`)
        : count ? tx(`${count}画`, `${count} ${count === 1 ? 'stroke' : 'strokes'}`) : '';
      btn.setAttribute('aria-label', caption ? tx(`${ch}、${caption}`, `${ch}, ${caption}`) : ch);
      const subHtml = fMon
        ? `<span class="lw-fam-rad" lang="ja">${escapeHtml(fRad.char)}</span><span>${sideOf(fMon)}</span>`
        : caption ? `<span>${caption}</span>` : '';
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
    el('card-mean').textContent = tx('', k.meaning);
    const partsRead = [];
    if (k.onyomi && k.onyomi !== '—') partsRead.push(`${tx('音読み', 'On')} <strong class="lw-ja" lang="ja">${escapeHtml(k.onyomi)}</strong>`);
    if (k.kunyomi && k.kunyomi !== '—') partsRead.push(`${tx('訓読み', 'Kun')} <strong class="lw-ja" lang="ja">${escapeHtml(k.kunyomi)}</strong>`);
    el('card-reads').innerHTML = partsRead.join(' · ');

    const trigger = $('[data-act="toggle-drawer"]');
    trigger.classList.toggle('lw-hidden', !panel && !carved);
    trigger.disabled = !panel;
    trigger.setAttribute('aria-expanded', String(!el('drawer').classList.contains('lw-hidden') && !!panel));
    el('rad-k').textContent = r.char;
    el('rad-lbl').textContent = carved
      ? tx(panel ? '形と部首' : '形', panel ? 'Shape and radical' : 'Part')
      : panel?.items.length ? tx('部首を比べる', 'Compare radicals') : tx('部首', 'Dictionary radical');
    const hasSpine = carved && Boolean(k.spine);
    el('spine-plus').classList.toggle('lw-hidden', !hasSpine);
    el('spine-chip').classList.toggle('lw-hidden', !hasSpine);
    if (hasSpine) {
      el('spine-k').textContent = k.spine;
      el('spine-lbl').textContent = sideOf(k, true);
    }
    const story = carved ? tx(`「${k.char}」の音読みは「${k.onyomi}」。`, k.story) : k.story;
    el('card-story').innerHTML = el('in-use').childElementCount ? '' : wrapJaHtml(story);
    groupTitle(el('drawer-title'), panel?.title || '', !!panel);
    el('drawer-story').innerHTML = wrapJaHtml(panel?.story || '');
    const grid = el('drawer-grid');
    grid.replaceChildren();
    for (const item of panel?.items || []) {
      const ub = document.createElement('button');
      ub.type = 'button';
      ub.className = 'lw-uni-btn';
      ub.dataset.kin = item.char;
      ub.innerHTML = `<span class="lw-uni-k" lang="ja">${escapeHtml(item.char)}</span><span class="lw-uni-m">${wrapJaHtml(item.caption)}</span>`;
      ub.addEventListener('click', () => {
        switchEntry(item.char, 'craft', { anchor: ub });
      });
      grid.append(ub);
    }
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
      ? tx('1 · 部首', '1 · Compare') : tx('1 · 組み立て', '1 · Build');
    dialog.querySelector('.lw-sbtn[data-step="3"]').textContent = isJudged() ? tx('3 · 読み', '3 · Recall') : tx('3 · 見る', '3 · Look');

    if (step === 1) {
      s1Solved = false; s1PreviewSlug = null; s1WrongFlash = 0;
      el('s1-box').classList.toggle('lw-hidden', indexStep || inkOnly);
      el('s1-frame').classList.toggle('lw-intact', indexStep);
      el('s1-kicker').textContent = indexStep
        ? tx('辞書で引く', 'In the dictionary') : tx('漢字を組み立てる', 'Build the kanji');
      if (indexStep) {
        const here = cur;
        renderIndexCheck(el, here, indexComparison(here, host), tx,
          () => alive && cur === here && view === 'master' && step === 1);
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
      // A character's dictionary reading cannot be injected into a compound.
      // The host gives us a word, not a verified reading of this occurrence.
      const single = cur.kind === 'kanji' && cur.term === cur.primaryKanji && !cur.hasBlender3D;
      const sample = single && cur.beginnerWord;
      const readings = single ? [k.onyomi, k.kunyomi].filter(x => x && x !== '—').join('・') : '';
      const canShow = single ? !!(sample || readings) : !!cur.reading;
      const show = showFurigana && canShow;
      if (show) shownCues.add(s3Key());
      const traced = show && !single ? `<ruby>${escapeHtml(cur.term)}<rt>${escapeHtml(cur.reading)}</rt></ruby>` : escapeHtml(cur.term);
      const targetHtml = `<span class="lw-trace" data-live-trace style="--trace-c:${r.color};--trace-a:0.95${single ? ';padding-inline:0' : ''}">${traced}</span>`;
      const pEl = el('s2-pass');
      pEl.innerHTML = renderPassageHtml(cur.term, w.warmRuby, w.warmPassage, targetHtml);
      pEl.classList.toggle('no-furi', !show);
      el('btn-furi').textContent = single
        ? show ? tx('読みを隠す', 'Hide reading') : tx('読みの例', 'Reading example')
        : show ? tx('ふりがなを隠す', 'Hide furigana') : tx('ふりがな', 'Show furigana');
      el('btn-furi').classList.toggle('lw-hidden', !canShow);
      el('btn-furi').setAttribute('aria-pressed', String(show));
      const note = el('s2-en');
      note.textContent = show ? tx('', w.warmEnglish || '') : '';
      if (show && single) {
        const example = document.createElement('span');
        example.className = 'lw-ja';
        example.lang = 'ja';
        example.textContent = sample
          ? `${sample.word}（${sample.reading}）`
          : `${cur.primaryKanji}（${readings}）`;
        const kind = sample ? tx('単語の例　', 'Word example · ') : tx('字の読み　', 'Kanji readings · ');
        // A generated fallback gloss may already spell out the entire example.
        const fallback = sample && `You see ${cur.primaryKanji} (${k.meaning || cur.meaning}) inside the everyday word ${sample.word} (${sample.reading} · ${sample.meaning}).`;
        if (sample && note.textContent === fallback) {
          note.textContent = tx('', sample.meaning);
        }
        if (note.textContent) note.prepend(document.createElement('br'));
        note.prepend(kind, example);
      }
      el('s2-next-lbl').textContent = isJudged() ? tx('読んでみる →', 'Try reading →') : tx('字を見る →', 'See in print →');
      setTimeout(() => {
        const sp = dialog.querySelector('[data-live-trace]');
        if (sp) sp.style.setProperty('--trace-a', '0.18');
      }, 650);
    } else if (step === 3) {
      s3Solved = false;
      matchedKana = '';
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
      el('s3-kicker').textContent = judged
        ? readingPrompt.proof ? tx('下線の言葉の読み方は？', 'Read the underlined word') : tx('どう読みますか？', 'How do you read this?')
        : tx('字形を見る', 'Look closely');

      // A term with no attested reading of its own is shown to be looked at: no field, no verdict, no schedule.
      const inp = el('s3-input');
      inp.value = ''; inp.disabled = !judged;
      el('s3-form').classList.toggle('lw-hidden', !judged);
      el('s3-help-row').classList.toggle('lw-hidden', !judged);
      el('s3-look-acts').classList.toggle('lw-hidden', judged);
      const printed = !judged && cur.kind === 'kanji'
        ? [k.onyomi, k.kunyomi, tx('', k.meaning)].filter(x => x && x !== '—').join(' · ') : '';
      el('s3-fb').textContent = judged ? '' : printed ||
        tx('読み方はまだ確認できません。', 'There’s no confirmed reading for this entry yet.');

      // The choices hold the answer, so uncued recall starts without them: they enter the page only when the
      // learner asks (showS3Choices), and asking is recorded as help. Once asked for, they stay for this entry.
      const chipsBox = el('s3-chips');
      chipsBox.innerHTML = '';
      chipsBox.classList.add('lw-hidden');
      if (judged && s3ChoicesGiven()) renderS3Choices();
    } else if (step === 4) {
      void renderSettledAndSyncFsrs();
    }

    syncTargets();
    resizeAll();
    landInPractice();
  }

  // Asking for the choices is help that shows the answer. The exposure is recorded first, in the scheduler's own
  // terms (srs-core decideReview: help revealing the tested facet before the answer grades Again), and only then
  // do the choices enter the page. What follows, typing what is now visible or pressing the right choice, is an
  // assisted answer and never a recall.
  function showS3Choices() {
    if (view !== 'master' || step !== 3 || s3Solved || s3ChoicesGiven() || !isJudged()) return;
    noteReadingHelp('multiple-choice-chips');
    renderS3Choices();
    try { el('s3-input').focus(); } catch { /* ignore */ }
  }

  function renderS3Choices() {
    const inp = el('s3-input');
    const chipsBox = el('s3-chips');
    chipsBox.innerHTML = '';
    const chips = [cur.reading, ...(cur.wordSpec.distractors || [])].filter(Boolean);
    const uniqueChips = [...new Set(chips)].sort(
      (a, b) => ((a.charCodeAt(0) + cur.term.charCodeAt(0)) % 7) - ((b.charCodeAt(0) + cur.term.charCodeAt(0)) % 7),
    );
    for (const rd of uniqueChips) {
      const cb = document.createElement('button');
      cb.type = 'button';
      cb.className = 'lw-chip';
      cb.textContent = rd;
      cb.addEventListener('click', () => { inp.value = rd; submitPlain(rd, cb); });
      chipsBox.append(cb);
    }
    chipsBox.classList.remove('lw-hidden');
    el('s3-help-row').classList.add('lw-hidden');
    el('s3-fb').textContent = tx('読み方を選んでください。', 'Choose a reading.');
  }

  function submitPlain(raw, clickedBtn = null) {
    if (!alive || view !== 'master' || step !== 3 || s3Solved || !isJudged()) return;
    const cleaned = normalizeReadingAnswer(raw);
    if (!cleaned) return;
    const candidates = readingPrompt?.proof ? [cur.reading] : acceptedReadings(cur);
    if (cur.skyOtherReadings?.includes(cleaned)) {
      // A different attested reading is neither a mistake nor evidence for
      // this card. Keep its answer hidden while the learner tries again.
      el('s3-fb').textContent = tx('その読み方もあります。宙で見た読み方を試しましょう。',
        'That’s another reading. Try the one you saw in the sky.');
      return;
    }
    const match = candidates.find(kana => normalizeReadingAnswer(kana) === cleaned);
    if (match) {
      matchedKana = match;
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
    } else {
      shownCues.add(s3Key());
      s3WrongCount += 1;
      s3Help.push({ what: 'wrong-attempt', reveals: [], at: Date.now() });
      if (clickedBtn) clickedBtn.classList.add('is-wrong');
      el('s3-fb').textContent = tx('別の読み方を試しましょう。', 'Try another reading.');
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
    el('s4-word').textContent = cur.term;
    // A bare character can accept several readings. Its English keyword
    // does not attest a sense for the particular reading just entered.
    const bare = cur.kind === 'kanji' && cur.term === cur.primaryKanji;
    const reading = bare ? matchedKana : cur.reading;
    el('s4-reading').textContent = reading === cur.term ? '' : reading || '';
    el('s4-meaning').textContent = bare ? '' : tx('', cur.meaning || '');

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
    else if (act === 'home') {
      if (alive && dialog.open && dialog.isConnected && activeModal?.dialog === dialog)
        host.openHome?.({ keyboard: e.detail === 0, dismiss: () => close(true, 'discard') });
    } else if (act === 'back') popHistory();
    else if (act === 'voice' || act === 'voice-kanji') {
      shownCues.add(s3Key());
      if (view === 'master' && step === 3 && !s3Solved) noteReadingHelp('audio-reading');
      const spoken = (view === 'master' && step === 2)
        ? cur.wordSpec.warmPassage
        : (act === 'voice' && view === 'master' && step === 3) ? readingPrompt?.text
        : (act === 'voice-kanji' ? (cur.beginnerWord?.word || cur.reading || cur.primaryKanji) : cur.term);
      const cue = cur.sheetWord && spoken === cur.term ? cur.reading : spoken;
      if (cue) speakWithNotice(cue, { press: true, cardKey: voiceKey() });
    } else if (act === 'watch') {
      if (vigRunning) stopVignette();
      else startWatchItForm();
    } else if (act === 'eq-left' || act === 'eq-right') {
      if (!alive || parked || view !== 'scene' || vigRunning || el(act) !== actEl) return;
      const ch = sceneLetter(act);
      if (!ch || actEl.children[0].textContent !== ch) {
        renderScene();
        bindSceneParts();
        dialog.querySelector('.lw-tab.is-active')?.focus({ preventScroll: true });
        return;
      }
      switchEntry(ch, 'craft', { anchor: actEl });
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
    } else if (act === 'toggle-drawer') {
      setDrawer(el('drawer').classList.contains('lw-hidden'));
    } else if (act === 'close-drawer') {
      setDrawer(false);
    } else if (act === 's1-hint') {
      el('s1-fb').innerHTML = wrapJaHtml(cur.hasBlender3D
        ? tx(`「${cur.radical.char}」に注目しましょう。`, cur.radical.hint || `Look for ${cur.radical.char}.`)
        : tx(`「${cur.primaryKanji}」の部首は「${cur.radical.char}」です。`,
          `Look up ${cur.primaryKanji} under ${cur.radical.char}.`));
    } else if (act === 's1-next') {
      enterStep(2);
    } else if (act === 'toggle-furi') {
      showFurigana = !showFurigana;
      if (showFurigana) shownCues.add(s3Key());
      enterStep(2);
      el('btn-furi').focus({ preventScroll: true });
    } else if (act === 's2-hear') {
      shownCues.add(s3Key());
      const sentence = cur.wordSpec.warmPassage;
      const spoken = cur.sheetWord && sentence === cur.term ? cur.reading : sentence;
      if (spoken) speakWithNotice(spoken, { press: true, cardKey: voiceKey() });
    } else if (act === 's2-next') {
      enterStep(3);
    } else if (act === 's3-choices') {
      showS3Choices();
    } else if (act === 's3-ear') {
      if (view === 'master' && step === 3 && !s3Solved) {
        noteReadingHelp('audio-reading');
      }
      if (!cur.sheetWord || cur.reading) speakWithNotice(cur.sheetWord ? cur.reading : cur.term, { press: true, cardKey: voiceKey() });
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

    bgGL.resize();
    bgGL.render({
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
        wrongFlash: 0, sealed: 0.25, pigment: cur.radical.rgb,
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
      const rL = el('eq-left').getBoundingClientRect();
      const rR = el('eq-right').getBoundingClientRect();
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

  syncPigment();
  setView(view);
  try { travelWord(); } catch { endTravel(); }
  raf = requestAnimationFrame(loop);

  const modal = { close, dialog, setView, enterStep, switchEntry, popHistory };
  activeModal = modal;
  window.__BUNKI_LIVING_WORLD__ = modal;
  return modal;
}
