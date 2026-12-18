import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PALETTE, REALM_MINERAL_PALETTE } from './palette.js';
import { hearSafariPinch } from './safari-pinch.js';
import { createKyotoNightEnvMap, setKyotoAssetsBase } from './pbr-materials.js';
import {
  evalRisingWordPos,
  createCosmosBackdropMaterial,
  createNebulaCloudMaterial,
  createDeepParticlesMaterial,
  createConstellationStarsMaterial,
  createConstellationRibbonMaterial,
  createVolumetricKanjiMaterial,
  createVolumetricWordsMaterial,
  createRadicalSpiritMaterial,
  createFilamentMaterial,
  createSentenceBeamMaterial,
} from './shaders.js';
import {
  buildKanjiAtlas,
  buildWordAtlas,
  buildWatermarkAtlas,
} from './atlas.js';
import { loadBunkiCorpus } from './corpus.js';
import { createGalaxyFlightCamera } from './camera.js';
import { createFractalWorld } from './fractal-world.js';
import { setPhrases } from './ja-lines.js';
import { createKyotoTokyoCity, prepareStreetMaterials } from './city.js';
import { createNightSoundscape } from './audio.js';
import { createSkyVoice } from './sky-voice.js';
import { buildAmanogawaUniverse, layoutFractalGalaxy, zoneGlyphSize } from './sky-layout.js';
import { createSkyCurrent } from './sky-current.js';
import { createLiftPicker } from './lift-picker.js';
import { attachSignLift } from './sign-route.js';
import { createWorldDoor } from './world-door.js';
import { wordFlight } from './word-flight.js';
import { carriedWord, fitWord } from './word-optics.js';
import { showWordLight } from './word-light.js';

const TAU = Math.PI * 2;
const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Honest Known state (Mend #4): fresh standalone browsers start EMPTY — zero fabricated "known" kanji!
// Only kanji explicitly marked by the learner (or passed via mount.mjs opt.front/opt.study) glow as Known.
function loadPreviewKnownSet() {
  try {
    const raw = localStorage.getItem('bunki_v10_known_kanji');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch {}
  return new Set();
}
function savePreviewKnownSet(set) {
  try {
    localStorage.setItem('bunki_v10_known_kanji', JSON.stringify([...set]));
  } catch {}
}

// V10 Coordinated Mineral Realm Pigments (normalized perceived luminance)
const REALM_PALETTE = REALM_MINERAL_PALETTE;

// Six continuous Kyoto & Celestial vistas (Alley Shops -> Lantern Lane -> Crossing -> Shrine -> Rooftops -> Night Sky!)
const VIEW_STREET = {
  pivot: new THREE.Vector3(0, 2.25, -14),
  dist: 36,   // Human eye height framing authored Kyoto craft storefronts!
  yaw: 0.0,
  pitch: -0.015,
};
const VIEW_LANE = {
  pivot: new THREE.Vector3(0, 2.35, -30),
  dist: 22,   // Intimate mid-alley lantern lane framed by wooden andon & craft shops!
  yaw: 0.02,
  pitch: -0.02,
};
const VIEW_CROSSING = {
  pivot: new THREE.Vector3(0, 6.4, -74),
  dist: 42,   // Framed on crossing, crosswalk, concrete viaduct, gliding commuter train, side Torii & distant Pagoda!
  yaw: 0.02,
  pitch: -0.06,
};
const VIEW_SHRINE = {
  pivot: new THREE.Vector3(-6.4, 3.8, -96),
  dist: 14.5,   // Standing right on the open stone approach before the vermilion Shinto Torii & Yasaka Pagoda!
  yaw: 0.14,
  pitch: -0.04,
};
const VIEW_ROOFTOPS = {
  pivot: new THREE.Vector3(0, 38, -68),
  dist: 96,
  yaw: 0.08,
  pitch: -0.11,
};
const SKY_ORIGIN = new THREE.Vector3(0, 272, -75);
const VIEW_SKY = {
  pivot: new THREE.Vector3(0, 276, -75),
  dist: 305,
  yaw: 0.04,
  pitch: 0.05,
};

function seededHash(i) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function gojuonRow(reading) {
  if (!reading) return '他';
  const ch = reading[0];
  const code = ch.charCodeAt(0);
  const k = (code >= 0x3041 && code <= 0x3096) ? String.fromCharCode(code + 0x60) : ch;
  if ('アイウエオァィゥェォ'.includes(k)) return 'ア';
  if ('カキクケコガギグゲゴ'.includes(k)) return 'カ';
  if ('サシスセソザジズゼゾ'.includes(k)) return 'サ';
  if ('タチツテトダヂヅデド'.includes(k)) return 'タ';
  if ('ナニヌネノ'.includes(k)) return 'ナ';
  if ('ハヒフヘホバビブベボパピプペポ'.includes(k)) return 'ハ';
  if ('マミムメモ'.includes(k)) return 'マ';
  if ('ヤユヨャュョ'.includes(k)) return 'ヤ';
  if ('ラリルレロ'.includes(k)) return 'ラ';
  if ('ワヲン'.includes(k)) return 'ワ';
  return '他';
}
const GOJUON_ORDER = ['ア', 'カ', 'サ', 'タ', 'ナ', 'ハ', 'マ', 'ヤ', 'ラ', 'ワ', '他'];

/** What the eight realms are called in Japanese (their English names come with the data). */
const REALM_JA = { 人: '人と体', 言: '言葉と心', 手: '手のはたらき', 水: '水・火・土・空', 木: '草木と生き物', 糸: '糸・衣・食', 宀: '家・道具・道', 一: '数・形・印' };
const PLANE_JA = { Core: '中心', Common: 'よく使う', Extended: '広がり', Rare: 'まれ' };

const MOUNT_TEMPLATE = `
  <canvas id="gl-canvas"></canvas>
  <div class="cinema-vignette" aria-hidden="true"></div>
  <div id="world-overlay"></div>
  <div id="fractal-stage" class="is-hidden"><svg id="fractal-svg" xmlns="http://www.w3.org/2000/svg"></svg><div id="fractal-nodes"></div></div>
  <nav id="fractal-trail" class="fractal-trail is-hidden" aria-label="Exploration trail"></nav>
  <header class="hud-top">
    <nav class="hud-crumb" id="hud-crumb" aria-label="Location"></nav>
    <div class="hud-search-wrap" id="hud-search-wrap">
      <span class="search-ico" aria-hidden="true">⌕</span>
      <input id="search-input" type="text" placeholder="Search word, kanji, radical, or grammar…" autocomplete="off" spellcheck="false" />
      <kbd class="search-kbd">/</kbd>
      <div id="search-drop" class="search-drop is-hidden"></div>
    </div>
    <div class="hud-right">
      <div class="seg-pill" id="lens-seg"><button type="button" class="seg-btn is-active" data-lens="all">All</button><button type="button" class="seg-btn" data-lens="foundations">Foundations</button><button type="button" class="seg-btn" data-lens="mastery">Known</button></div>
      <div class="seg-pill" id="order-seg"><button type="button" class="seg-btn is-active" data-order="galaxy">Constellations</button><button type="button" class="seg-btn" data-order="sound">Sound</button><button type="button" class="seg-btn" data-order="depth">Depth</button></div>
      <button type="button" class="icon-pill" id="btn-readings">ふりがな</button>
      <button type="button" class="icon-pill" id="btn-audio" aria-pressed="false">♪ Sound</button>
      <button type="button" class="icon-pill is-gram-pill" id="btn-grammar">文 Grammar</button>
    </div>
  </header>
  <aside class="alt-rail" id="alt-rail" aria-label="Elevation">
    <button type="button" class="alt-btn" data-alt="sky"><span class="alt-lbl">Night Sky</span><span class="alt-kanji">宙</span></button>
    <div class="alt-line" aria-hidden="true"></div>
    <button type="button" class="alt-btn" data-alt="rooftops"><span class="alt-lbl">Rooftops</span><span class="alt-kanji">階</span></button>
    <div class="alt-line" aria-hidden="true"></div>
    <button type="button" class="alt-btn" data-alt="crossing"><span class="alt-lbl">Crossing</span><span class="alt-kanji">交</span></button>
    <div class="alt-line" aria-hidden="true"></div>
    <button type="button" class="alt-btn is-active" data-alt="street"><span class="alt-lbl">Alley</span><span class="alt-kanji">路</span></button>
  </aside>
  <aside class="depth-focus-rail is-hidden" id="depth-focus-rail" aria-label="Optical Depth Plane Focus"></aside>
  <div class="zone-bar is-hidden" id="zone-bar">
    <div class="zb-title" id="zb-title"></div>
    <div class="zb-seg" id="zb-order-seg">
      <button type="button" class="zb-btn is-active" data-zorder="fractal">✦ Fractal Galaxy</button>
      <button type="button" class="zb-btn" data-zorder="common">Depth Corridor</button>
      <button type="button" class="zb-btn" data-zorder="strokes">Stroke Planes</button>
      <button type="button" class="zb-btn" data-zorder="sound">読 Reading Scrolls</button>
    </div>
    <div class="zb-actions">
      <button type="button" class="zb-act" id="zb-part-btn">Radical</button>
      <button type="button" class="zb-act is-exit" id="zb-exit-btn">Return to Sky</button>
    </div>
  </div>
  <nav class="city-nav-dock" id="city-nav-dock" aria-label="Kyoto street exploration">
    <button type="button" class="city-nav-btn is-stroll" id="btn-city-stroll" aria-pressed="false">▶ Stroll</button>
    <button type="button" class="city-nav-btn" id="btn-sign-lift" hidden></button>
    <span class="city-nav-sep" aria-hidden="true"></span>
    <button type="button" class="city-nav-btn is-active" data-spot="street">路 Shops</button>
    <button type="button" class="city-nav-btn" data-spot="lane">灯 Lantern Lane</button>
    <button type="button" class="city-nav-btn" data-spot="crossing">交 Crossing</button>
    <button type="button" class="city-nav-btn" data-spot="shrine">⛩ Shrine</button>
    <button type="button" class="city-nav-btn" data-spot="rooftops">階 Roofs</button>
    <button type="button" class="city-nav-btn is-sky" data-spot="sky">宙 Sky</button>
  </nav>
  <button type="button" class="prox-cta is-hidden" id="prox-cta"></button>
  <div class="living-sentence-bar is-hidden" id="living-sentence-bar" role="status" aria-live="polite"></div>
  <div class="hud-whisper" id="hud-whisper"><span>Click the wet stone street to walk · Hover any sign to trace its kanji into the sky · Click any star to bloom its Fractal Galaxy</span></div>
`;

/** The panels' own words, English and Japanese. Each entry: where it stands, what it says. */
const PANEL_WORDS = [
  ['[data-alt="sky"] .alt-lbl', 'Night sky', '夜空'],
  ['[data-alt="rooftops"] .alt-lbl', 'Rooftops', '屋根の上'],
  ['[data-alt="crossing"] .alt-lbl', 'Crossing', '交差点'],
  ['[data-alt="street"] .alt-lbl', 'Street', '通り'],
  ['[data-spot="street"]', '路 Shops', '路 店の前'],
  ['[data-spot="lane"]', '灯 Lantern lane', '灯 提灯小路'],
  ['[data-spot="crossing"]', '交 Crossing', '交 交差点'],
  ['[data-spot="shrine"]', '⛩ Shrine', '⛩ 神社'],
  ['[data-spot="rooftops"]', '階 Roofs', '階 屋根の上'],
  ['[data-spot="sky"]', '宙 Sky', '宙 夜空'],
  ['[data-lens="all"]', 'All', 'すべて'],
  ['[data-lens="foundations"]', 'Basics', '基本'],
  ['[data-lens="mastery"]', 'Known', '覚えた字'],
  ['[data-order="galaxy"]', 'Families', '仲間'],
  ['[data-order="sound"]', 'By sound', '音'],
  ['[data-order="depth"]', 'By depth', '深さ'],
  ['#btn-readings', 'ふりがな', 'ふりがな'],
  ['#btn-grammar', '文 Grammar', '文 文法'],
  ['#btn-audio', '♪ Sound', '♪ 音'],              // (both may stand on or off: relabel writes them again by their state)
  ['#btn-city-stroll', '▶ Stroll', '▶ 散歩'],
  ['#zb-part-btn', 'Its part', '部首'],
  ['#zb-exit-btn', 'Back to the sky', '空へ戻る'],
  ['[data-zorder="fractal"]', 'Words around', '言葉'],
  ['[data-zorder="common"]', 'By depth', '深さ'],
  ['[data-zorder="strokes"]', 'By strokes', '画数'],
  ['[data-zorder="sound"]', 'By reading', '読み'],
  ['#hud-whisper span', 'Swipe up for the kanji sky · Touch a sign to open its word · Touch the stones to walk', '上へスワイプで漢字の空へ · 看板にふれると言葉が開く · 石畳にふれると歩く'],
];

/**
 * Synchronous Bunki mount.mjs-compatible entry point!
 * Self-constructs cleanly into an empty <div id="bunki-sky"> host OR hydrates standalone #sky-app.
 * Returns { ok, ready, destroy(), setLook(look), setFront(ownWords), setStudyState(rec), textAt(x,y), wrap, S }.
 */
export function mountKyoto(host, opt = {}) {
  const isStandalone = Boolean(opt.standalone);
  const ac = new AbortController();
  const sig = ac.signal;

  const baseHost = host || document.getElementById('sky-app');
  if (!baseHost) {
    const err = new Error('mountKyoto: missing host element');
    opt.onFail?.(err);
    return { ok: false, ready: Promise.resolve(false), destroy() {}, setLook() {}, setFront() {}, setStudyState() {}, textAt() { return null; }, wrap: null, S: { foot: 0, view: { over: null } } };
  }

  // Self-construct inside an empty mount.mjs host so mountKyoto(emptyDiv, opt) works with zero privileged HTML!
  let createdWrap = null;
  let wrap = baseHost;
  if (!baseHost.querySelector('#gl-canvas')) {
    createdWrap = document.createElement('div');
    createdWrap.className = 'bunki-kyoto-wrap';
    createdWrap.style.cssText = 'position:absolute;inset:0;overflow:hidden;';
    createdWrap.innerHTML = MOUNT_TEMPLATE;
    baseHost.appendChild(createdWrap);
    wrap = createdWrap;
  }
  wrap.style.setProperty('--sky-deep', '#04070f');
  setKyotoAssetsBase(opt.assetsBaseUrl);
  let lang = opt.lang === 'ja' ? 'ja' : 'en';
  const say = (en, ja) => (lang === 'ja' ? ja : en);
  const inJa = () => lang === 'ja';
  const noLatin = (s) => (inJa() && /[A-Za-z]{2,}/.test(String(s || '')) ? '' : String(s || ''));   // in Japanese, only what is written in Japanese
  let relabel = null;   // the panels whose words change as he goes; set once they exist
  function labelPanels() {
    wrap.dataset.lang = lang;
    if (isStandalone) return;
    for (const [where, en, ja] of PANEL_WORDS) for (const el of wrap.querySelectorAll(where)) el.textContent = say(en, ja);
    for (const [where, en, ja] of [
      ['#fractal-trail', 'The way you came', 'たどった道'], ['#hud-crumb', 'Where you are', '今いる所'], ['#alt-rail', 'How high you stand', '高さ'],
      ['#depth-focus-rail', 'Depth', '深さ'], ['#city-nav-dock', 'Places in the street', '町の場所'],
      ['#btn-audio', 'Sound of the street', '町の音'], ['#btn-city-stroll', 'Stroll along the street', '町を散歩する'],
    ]) wrap.querySelector(where)?.setAttribute('aria-label', say(en, ja));
    wrap.querySelector('#search-input')?.setAttribute('placeholder', say('Search word, kanji, radical, or grammar…', '言葉・漢字・部首・文法をさがす…'));
    relabel?.();
  }
  labelPanels();

  let destroyed = false;
  const skyVoice = createSkyVoice({
    wrap, say, paused: () => destroyed || opt.paused?.(), request: opt.playSkyRecording,
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) skyVoice.retire();
  }, { signal: sig });
  window.addEventListener('pagehide', skyVoice.retire, { signal: sig });
  let rafId = 0;
  let whisperTimer = 0;
  let contextLostTimer = 0;
  let resizeObs = null;
  let renderer = null;
  let composer = null;
  let composerTarget = null;
  let reflTarget = null;
  let envRt = null;
  let city = null;
  let skyCurrent = null;
  let signLift = null, skyTrip = null;
  let worldDoor = null;
  let camCtrl = null;
  let fractal = null;
  let soundscape = null;
  let studioPane = null;
  let pendingFront = Array.isArray(opt.front) ? opt.front : null;
  let applyFrontFn = null;
  let applyStudyStateFn = null;
  let textAtFn = null;
  let resolveReady = null;
  const ready = new Promise((res) => { resolveReady = res; });
  const gpuDisposables = { geos: new Set(), mats: new Set(), texs: new Set() };

  const S = { foot: 0, view: { over: null }, ready: false };

  const api = {
    ok: true,
    ready,
    wrap,
    S,
    setLook(look) {
      wrap.dataset.look = look || 'hokusai';
      wrap.style.setProperty('--sky-deep', look === 'sumi' ? '#07080b' : '#04070f');
    },
    setFront(ownWords) {
      pendingFront = Array.isArray(ownWords) ? ownWords : [];
      if (applyFrontFn) applyFrontFn(pendingFront);
    },
    setLang(next) {
      skyVoice.retire();
      lang = next === 'ja' ? 'ja' : 'en';
      labelPanels();
    },
    setStudyState(record) {
      if (applyStudyStateFn) applyStudyStateFn(record);
    },
    textAt(x, y) {
      return textAtFn ? textAtFn(x, y) : null;
    },
    openKanji(ch, onClose) {
      if (!worldDoor || !S.ready || destroyed || !api.ok) return false;
      return worldDoor.openKanji(ch, onClose);
    },
    openWord(word, reading, onClose) {
      if (!worldDoor || !S.ready || destroyed || !api.ok) return false;
      return worldDoor.openWord(word, reading, onClose);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      skyVoice.retire();
      skyTrip = null;
      api.ok = false;
      resolveReady?.(false);
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (whisperTimer) { clearTimeout(whisperTimer); whisperTimer = 0; }
      if (contextLostTimer) { clearTimeout(contextLostTimer); contextLostTimer = 0; }
      ac.abort();
      if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
      if (studioPane) { try { studioPane.dispose(); } catch {} studioPane = null; }
      if (fractal) { fractal.destroy(); fractal = null; }
      if (signLift) { signLift.destroy(); signLift = null; }
      worldDoor?.destroy();
      worldDoor = null;
      if (camCtrl) { camCtrl.destroy(); camCtrl = null; }
      if (soundscape) { soundscape.destroy(); soundscape = null; }
      if (city) { city.dispose(); city = null; }
      for (const g of gpuDisposables.geos) g.dispose();
      for (const m of gpuDisposables.mats) m.dispose();
      for (const t of gpuDisposables.texs) t.dispose();
      gpuDisposables.geos.clear();
      gpuDisposables.mats.clear();
      gpuDisposables.texs.clear();
      if (reflTarget) { reflTarget.dispose(); reflTarget = null; }
      if (envRt) { envRt.dispose(); envRt = null; }
      if (composerTarget) { composerTarget.dispose(); composerTarget = null; }
      if (composer) { try { composer.dispose(); } catch {} composer = null; }
      if (skyCurrent) {
        skyCurrent.root.removeFromParent();
        skyCurrent.dispose();
        skyCurrent = null;
      }
      if (renderer) {
        try { renderer.dispose(); renderer.forceContextLoss?.(); } catch {}
        renderer = null;
      }
      if (createdWrap && createdWrap.parentNode) createdWrap.remove();
      if (window.__SKY_LAB__ && window.__SKY_LAB__._api === api) {
        delete window.__SKY_LAB__;
      }
    },
  };

  const params = {
    order: 'galaxy',
    lens: 'all',
    panSpeed: 1.05,
    orbitSpeed: 1.0,
    zoomSpeed: 1.12,
    damping: 10.0,
    kanjiScale: 2.42,
    wordRange: 205,
    nebulaIntensity: 0.80,
    spiritOpacity: 0.78,
    threadOpacity: 0.90,
    goldGlow: 1.08,
    starfieldGlow: 0.92,
    bloomStrength: 0.18,
    bloomRadius: 0.40,
    bloomThreshold: 0.88,
    fogFar: 1420,
    ambientDrift: false,
  };

  function getHostRect() {
    const r = wrap.getBoundingClientRect();
    return {
      left: r.left,
      top: r.top,
      width: Math.max(1, r.width || window.innerWidth),
      height: Math.max(1, r.height || window.innerHeight),
    };
  }
  function getHostSize() {
    const r = getHostRect();
    return { w: r.width, h: r.height };
  }

  const $ = (sel) => wrap.querySelector(sel);

  async function initAsync() {
    // The signs are painted once, so their two typefaces must be here first (an app that sends its type in pieces sends a
    // piece only when a letter of it is asked for). At most 1.8 s: after that the Mac's own Mincho stands in.
    const letters = typeof __SIGN_LETTERS__ === 'string' ? __SIGN_LETTERS__ : '';
    const lettersReady = Promise.race([
      Promise.allSettled([
        document.fonts?.ready,
        ...(letters && document.fonts ? ['"Yuji Syuku"', '"Shippori Mincho B1"'].map((face) => document.fonts.load(`500 40px ${face}`, letters)) : []),
      ]),
      new Promise((res) => setTimeout(res, 1800)),
    ]);
    // The recipes do not need the signs or dictionaries. Make progress during
    // those reads, yielding between sets while the street is still reversible.
    let [corpus, prepared] = await Promise.all([
      loadBunkiCorpus(opt, sig),
      prepareStreetMaterials(sig, gpuDisposables.texs),
      lettersReady,
    ]);
    if (destroyed || !prepared) return;

    const {
      realms, constellations, stars, wordsOf, kanjiRows, wordRows,
      parts, soundSeries, soundByKanji, kanaWords, radMasks, radGrid,
      familyTitles, wordByText, kanjiByChar, semByWord, sentences,
      articles, sentByWord, grammarList, partToKanji, partIdxByChar,
      livingSentences, livingByKanji, nearData, ijiDokunData, hideWordSet,
    } = corpus;

    const knownKanjiSet = isStandalone ? loadPreviewKnownSet() : new Set();
    const fragileKanjiSet = new Set();
    soundscape = createNightSoundscape();

    // === 1 & 2. V12 AMANOGAWA FLUID CELESTIAL RIVER & CORPUS STARS/WORDS (MODULAR sky-layout.js!) ===
    const {
      realmRecords,
      constsByRealm,
      constRecords,
      constByKey,
      majorConstIndices,
      constWordScore,
      soundSeriesMeta,
      starRecords,
      starsByConst,
      floatingWords,
    } = buildAmanogawaUniverse({
      realms, constellations, stars, wordsOf, kanjiRows, wordRows,
      parts, soundSeries, soundByKanji, kanaWords, grammarList,
      familyTitles, wordByText, knownKanjiSet, fragileKanjiSet,
      skyOrigin: SKY_ORIGIN,
    });

    // === 3. WEBGL2 + 4x MSAA COMPOSER + LAYER-ISOLATED PLANAR MIRROR REFLECTION ===
    const canvas = $('#gl-canvas');
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const initDims = getHostSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(initDims.w, initDims.h, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    // WebGL context loss guard matching mount.mjs giveBack contract!
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (destroyed) return;
      contextLostTimer = window.setTimeout(() => {
        if (!destroyed) {
          api.ok = false;
          opt.onFail?.(new Error('Bunki Kyoto Cosmos: WebGL context lost'));
        }
      }, 1200);
    }, { signal: sig });
    canvas.addEventListener('webglcontextrestored', () => {
      if (contextLostTimer) { clearTimeout(contextLostTimer); contextLostTimer = 0; }
    }, { signal: sig });

    const scene = new THREE.Scene();
    skyCurrent = createSkyCurrent(realmRecords);
    scene.add(skyCurrent.root);
    // Blue-hour Kyoto PMREM Environment Map -> authentic wet reflections on PBR cedar, glass, brass & kawara!
    envRt = createKyotoNightEnvMap(renderer);
    scene.environment = envRt.texture;
    // Tighter 44° cinema prime lens -> looming Kyoto architecture, dramatic depth, zero fisheye distortion!
    const camera = new THREE.PerspectiveCamera(44, initDims.w / initDims.h, 0.35, 3600);

    // Layer-isolated half-res mirror target (renders ONLY layer 1: city + sky dome -> skips 28k stars & 2k kanji!)
    const reflScale = 0.42;
    reflTarget = new THREE.WebGLRenderTarget(
      Math.max(256, Math.floor(initDims.w * dpr * reflScale)),
      Math.max(256, Math.floor(initDims.h * dpr * reflScale)),
      { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }
    );
    const reflCamera = camera.clone();
    reflCamera.layers.set(1);
    const _camDir = new THREE.Vector3();
    const _mirrorLook = new THREE.Vector3();

    // True WebGL2 4x MSAA target for EffectComposer (crisp edges on wires, eaves, and signage!)
    composerTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(initDims.w * dpr)),
      Math.max(1, Math.floor(initDims.h * dpr)),
      { type: THREE.HalfFloatType, samples: 4 }
    );
    composer = new EffectComposer(renderer, composerTarget);
    composer.setPixelRatio(dpr);
    composer.setSize(initDims.w, initDims.h);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(initDims.w, initDims.h),
      params.bloomStrength,
      params.bloomRadius,
      params.bloomThreshold
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    let getZoneConstraintHook = null;
    let onZoneZoomOutHook = null;
    let getPinchAnchorHook = null;   // HAND MENDS
    let onPinchThroughHook = null;   // HAND MENDS
    let resolveWorldCollisionHook = null;
    let onStrollChangeHook = null;
    camCtrl = createGalaxyFlightCamera(canvas, camera, params, {
      getHostRect,
      stageEl: wrap,
      getZoneConstraint: () => (getZoneConstraintHook ? getZoneConstraintHook() : null),
      onZoneZoomOut: () => { if (onZoneZoomOutHook) onZoneZoomOutHook(); },
      resolveWorldCollision: (pt, r, floorY) => (resolveWorldCollisionHook ? resolveWorldCollisionHook(pt, r, floorY) : false),
      onStrollChange: (active) => { if (onStrollChangeHook) onStrollChangeHook(active); },
      getPinchAnchor: (x, y, target) => (getPinchAnchorHook ? getPinchAnchorHook(x, y, target) : null),
      onPinchThrough: (anchor) => { if (onPinchThroughHook) onPinchThroughHook(anchor); },
      skyHome: VIEW_SKY.pivot,
      isWorldOpen: () => !!(fractal && fractal.isOpen && fractal.isOpen()),
    });
    camCtrl.state.pivot.copy(VIEW_STREET.pivot);
    camCtrl.state.tPivot.copy(VIEW_STREET.pivot);
    camCtrl.state.dist = camCtrl.state.tDist = VIEW_STREET.dist;
    camCtrl.state.yaw = camCtrl.state.tYaw = VIEW_STREET.yaw;
    camCtrl.state.pitch = camCtrl.state.tPitch = VIEW_STREET.pitch;

    // Layer 0: Sky Dome (visible on layer 0 AND layer 1 mirror pass!)
    const skyMat = createCosmosBackdropMaterial();
    const skyGeo = new THREE.SphereGeometry(2000, 48, 32);
    gpuDisposables.geos.add(skyGeo);
    gpuDisposables.mats.add(skyMat);
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.layers.enable(1);
    scene.add(skyDome);

    // Layer 1: V12 Photorealistic Lit Kyoto/Tokyo Neighborhood + Physical 3D Building Colliders!
    city = createKyotoTokyoCity({ wordByText, wordRows, kanjiByChar, starRecords, prepared });
    // The fully constructed city now owns all of these maps and disposes them on teardown.
    for (const maps of Object.values(prepared)) {
      for (const texture of Object.values(maps)) gpuDisposables.texs.delete(texture);
    }
    prepared = null;
    resolveWorldCollisionHook = (pt, r, floorY) => city.colliders.resolvePoint(pt, r, floorY);
    city.streetMat.uniforms.uReflTex.value = reflTarget.texture;
    city.streetMat.uniforms.uHasRefl.value = 1.0;
    city.updateSignMastery(knownKanjiSet, fragileKanjiSet);
    scene.add(city.group);

    // Layer 2: 28,000 Optical Bokeh Stars + Street Embers
    const pCount = 28000;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(pCount * 3);
    const pSize = new Float32Array(pCount);
    const pPhase = new Float32Array(pCount);
    const pCol = new Float32Array(pCount * 3);
    const pMag = new Float32Array(pCount);
    const pKind = new Float32Array(pCount);

    const emberGold = new THREE.Color('#f2ba66');
    const emberRose = new THREE.Color('#e67a58');
    const warmIvory = new THREE.Color('#eee8db');
    const aizomeStar = new THREE.Color('#86a5d6');
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pCount; i++) {
      if (i < 1600) {
        pPos[i * 3 + 0] = (Math.random() - 0.5) * 145;
        pPos[i * 3 + 1] = Math.random() * 185;
        pPos[i * 3 + 2] = -68 + (Math.random() - 0.5) * 220;
        pSize[i] = 1.0 + Math.random() * 1.8;
        tmpCol.copy(Math.random() < 0.72 ? emberGold : emberRose).lerp(warmIvory, Math.random() * 0.25);
        pCol[i * 3 + 0] = tmpCol.r; pCol[i * 3 + 1] = tmpCol.g; pCol[i * 3 + 2] = tmpCol.b;
        pMag[i] = 0.28 + Math.random() * 0.50;
        pKind[i] = 1.0;
      } else if (i < 16500) {
        // V12 SWEEPING AMANOGAWA (Milky Way River of Heaven) continuous starlight ribbon weaving through all 8 Realms!
        const rIdx = i % realmRecords.length;
        const rmA = realmRecords[rIdx];
        const rmB = realmRecords[(rIdx + 1) % realmRecords.length];
        const segT = Math.random();
        const gaussX = (Math.random() - 0.5 + Math.random() - 0.5 + Math.random() - 0.5) * 86;
        const gaussY = (Math.random() - 0.5 + Math.random() - 0.5 + Math.random() - 0.5) * 64;
        const gaussZ = (Math.random() - 0.5 + Math.random() - 0.5) * 145;
        const rx = rmA.center.x + (rmB.center.x - rmA.center.x) * segT + gaussX;
        const ry = rmA.center.y + (rmB.center.y - rmA.center.y) * segT + gaussY;
        const rz = rmA.center.z + (rmB.center.z - rmA.center.z) * segT + gaussZ;
        pPos[i * 3 + 0] = rx;
        pPos[i * 3 + 1] = Math.max(136, ry);
        pPos[i * 3 + 2] = rz;
        const roll = Math.random();
        if (roll < 0.74) { pSize[i] = 0.72 + Math.random() * 0.68; pMag[i] = 0.24 + Math.random() * 0.28; }
        else if (roll < 0.94) { pSize[i] = 1.08 + Math.random() * 0.76; pMag[i] = 0.50 + Math.random() * 0.34; }
        else { pSize[i] = 1.55 + Math.random() * 0.85; pMag[i] = 0.82 + Math.random() * 0.24; }
        const coreNear = Math.exp(-(gaussX * gaussX + gaussY * gaussY) / 4200);
        tmpCol.copy(rmA.color).lerp(rmB.color, segT).lerp(warmIvory, 0.56).lerp(emberGold, coreNear * 0.36);
        pCol[i * 3 + 0] = tmpCol.r; pCol[i * 3 + 1] = tmpCol.g; pCol[i * 3 + 2] = tmpCol.b;
        pKind[i] = 0.0;
      } else if (i < 22000) {
        pPos[i * 3 + 0] = SKY_ORIGIN.x + (Math.random() - 0.5) * 1020;
        pPos[i * 3 + 1] = 130 + Math.random() * 440;
        pPos[i * 3 + 2] = SKY_ORIGIN.z + (Math.random() - 0.5) * 1020;
        pSize[i] = 1.0 + Math.random() * 1.5;
        tmpCol.copy(Math.random() < 0.36 ? emberGold : aizomeStar).lerp(warmIvory, 0.32);
        pCol[i * 3 + 0] = tmpCol.r; pCol[i * 3 + 1] = tmpCol.g; pCol[i * 3 + 2] = tmpCol.b;
        pMag[i] = 0.20 + Math.random() * 0.44;
        pKind[i] = 2.0;
      } else {
        const th = Math.random() * TAU;
        const elev = 0.08 + Math.pow(Math.random(), 0.72) * (Math.PI * 0.46);
        const r = 680 + Math.random() * 880;
        pPos[i * 3 + 0] = Math.cos(th) * Math.cos(elev) * r;
        pPos[i * 3 + 1] = Math.sin(elev) * r;
        pPos[i * 3 + 2] = Math.sin(th) * Math.cos(elev) * r - 60;
        const bright = Math.random() < 0.14;
        pSize[i] = bright ? (1.4 + Math.random() * 1.0) : (0.7 + Math.random() * 0.85);
        tmpCol.copy(bright ? warmIvory : aizomeStar).lerp(emberGold, Math.random() * 0.24);
        pCol[i * 3 + 0] = tmpCol.r; pCol[i * 3 + 1] = tmpCol.g; pCol[i * 3 + 2] = tmpCol.b;
        pMag[i] = bright ? (0.68 + Math.random() * 0.34) : (0.18 + Math.random() * 0.36);
        pKind[i] = 0.0;
      }
      pPhase[i] = Math.random();
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
    pGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));
    pGeo.setAttribute('aColor', new THREE.BufferAttribute(pCol, 3));
    pGeo.setAttribute('aMag', new THREE.BufferAttribute(pMag, 1));
    pGeo.setAttribute('aKind', new THREE.BufferAttribute(pKind, 1));
    const pMat = createDeepParticlesMaterial();
    gpuDisposables.geos.add(pGeo);
    gpuDisposables.mats.add(pMat);
    scene.add(new THREE.Points(pGeo, pMat));

    // Layer 3: Eight Coordinated Mineral Ink-Wash Realm Territories + Low-Altitude City Mist
    const cloudCount = 64;
    const cloudBase = new THREE.PlaneGeometry(1, 1);
    const cloudGeo = new THREE.InstancedBufferGeometry();
    cloudGeo.index = cloudBase.index;
    cloudGeo.attributes.position = cloudBase.attributes.position;
    cloudGeo.attributes.uv = cloudBase.attributes.uv;
    cloudBase.dispose();

    const cWorld = new Float32Array(cloudCount * 3);
    const cCol = new Float32Array(cloudCount * 3);
    const cSize = new Float32Array(cloudCount);
    const cSeed = new Float32Array(cloudCount);
    const cBoost = new Float32Array(cloudCount);
    for (let i = 0; i < cloudCount; i++) {
      if (i < 16) {
        // Low-altitude Kyoto valley indigo/amber evening mist above rooftops
        const ang = (i / 16) * TAU + seededHash(i * 7) * 0.3;
        const rad = 45 + seededHash(i * 11) * 235;
        cWorld[i * 3 + 0] = Math.cos(ang) * rad;
        cWorld[i * 3 + 1] = 48 + seededHash(i * 13) * 44;
        cWorld[i * 3 + 2] = -72 + Math.sin(ang) * rad;
        const warm = i % 3 === 0;
        cCol[i * 3 + 0] = warm ? 0.52 : 0.14;
        cCol[i * 3 + 1] = warm ? 0.34 : 0.25;
        cCol[i * 3 + 2] = warm ? 0.20 : 0.48;
        cSize[i] = 135 + seededHash(i * 17) * 90;
        cBoost[i] = 0.58;
      } else {
        // 6 organic painterly mineral ink-wash strokes per Realm Archipelago (8 * 6 = 48)!
        const rIdx = Math.floor((i - 16) / 6) % realmRecords.length;
        const lobe = (i - 16) % 6;
        const rm = realmRecords[rIdx];
        const lAng = (lobe / 6) * TAU + seededHash(i * 19) * 0.65;
        const lRad = lobe === 0 ? 12 : (38 + seededHash(i * 23) * 62);
        cWorld[i * 3 + 0] = rm.center.x + Math.cos(lAng) * lRad * 1.15;
        cWorld[i * 3 + 1] = rm.center.y + Math.sin(lAng) * lRad * 0.72;
        cWorld[i * 3 + 2] = rm.center.z - 28 - lobe * 10;
        tmpCol.copy(rm.color).lerp(new THREE.Color('#132c52'), 0.28);
        cCol[i * 3 + 0] = tmpCol.r; cCol[i * 3 + 1] = tmpCol.g; cCol[i * 3 + 2] = tmpCol.b;
        cSize[i] = lobe === 0 ? 225 : (140 + seededHash(i * 31) * 75);
        cBoost[i] = lobe === 0 ? 1.15 : 0.82;
      }
      cSeed[i] = seededHash(i * 37);
    }
    cloudGeo.setAttribute('aWorldPos', new THREE.InstancedBufferAttribute(cWorld, 3));
    cloudGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(cCol, 3));
    cloudGeo.setAttribute('aSize', new THREE.InstancedBufferAttribute(cSize, 1));
    cloudGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(cSeed, 1));
    cloudGeo.setAttribute('aBoost', new THREE.InstancedBufferAttribute(cBoost, 1));
    cloudGeo.instanceCount = cloudCount;
    const nebulaMat = createNebulaCloudMaterial();
    gpuDisposables.geos.add(cloudGeo);
    gpuDisposables.mats.add(nebulaMat);
    const nebulaMesh = new THREE.Mesh(cloudGeo, nebulaMat);
    nebulaMesh.frustumCulled = false;
    scene.add(nebulaMesh);

    // Layer 3B: DEDICATED MAGNITUDE-TIERED CONSTELLATION STARS LAYER (derived from starRecords!)
    const csPos = new Float32Array(starRecords.length * 3);
    const csTier = new Float32Array(starRecords.length);
    const csCoreCol = new Float32Array(starRecords.length * 3);
    const csRealmCol = new Float32Array(starRecords.length * 3);
    const csPhase = new Float32Array(starRecords.length);
    const csKnown = new Float32Array(starRecords.length);
    const csConst = new Float32Array(starRecords.length);

    const specBlueWhite = new THREE.Color('#d2e4fa');
    const specGofun     = new THREE.Color('#ece5d5');
    const specKinpaku   = new THREE.Color('#f2d084');
    const specKohaku    = new THREE.Color('#eca05e');

    for (let i = 0; i < starRecords.length; i++) {
      const sr = starRecords[i];
      const fam = constRecords[sr.constIdx];
      csPos[i * 3 + 0] = sr.posGalaxy.x;
      csPos[i * 3 + 1] = sr.posGalaxy.y;
      csPos[i * 3 + 2] = sr.posGalaxy.z;

      const isKeyStar = sr.ch === fam?.key || sr.ch === fam?.carryForm;
      const tier = (fam?.isMajor && (sr.role === 0 || isKeyStar)) ? 2.0
                 : (sr.role === 0 || fam?.isMajor) ? 1.0 : 0.0;
      csTier[i] = tier;

      const spRoll = seededHash(i * 29 + 13);
      const sc = isKeyStar ? specKinpaku
               : spRoll < 0.34 ? specBlueWhite
               : spRoll < 0.72 ? specGofun
               : spRoll < 0.92 ? specKinpaku : specKohaku;
      csCoreCol[i * 3 + 0] = sc.r; csCoreCol[i * 3 + 1] = sc.g; csCoreCol[i * 3 + 2] = sc.b;
      const rc = fam ? fam.realmColor : specBlueWhite;
      csRealmCol[i * 3 + 0] = rc.r; csRealmCol[i * 3 + 1] = rc.g; csRealmCol[i * 3 + 2] = rc.b;
      csPhase[i] = seededHash(i * 41);
      csKnown[i] = sr.isKnown;
      csConst[i] = sr.constIdx;
    }
    const csGeo = new THREE.BufferGeometry();
    const csPosAttr = new THREE.BufferAttribute(csPos, 3);
    const csKnownAttr = new THREE.BufferAttribute(csKnown, 1);
    csGeo.setAttribute('position', csPosAttr);
    csGeo.setAttribute('aTier', new THREE.BufferAttribute(csTier, 1));
    csGeo.setAttribute('aCoreCol', new THREE.BufferAttribute(csCoreCol, 3));
    csGeo.setAttribute('aRealmCol', new THREE.BufferAttribute(csRealmCol, 3));
    csGeo.setAttribute('aPhase', new THREE.BufferAttribute(csPhase, 1));
    csGeo.setAttribute('aKnown', csKnownAttr);
    csGeo.setAttribute('aConstIdx', new THREE.BufferAttribute(csConst, 1));
    const constStarsMat = createConstellationStarsMaterial();
    gpuDisposables.geos.add(csGeo);
    gpuDisposables.mats.add(constStarsMat);
    const constStarsPts = new THREE.Points(csGeo, constStarsMat);
    constStarsPts.frustumCulled = false;
    scene.add(constStarsPts);

    // Layer 4: CALLIGRAPHIC TAPERED CONSTELLATION RIBBONS (DRAWN FROM REAL c.figure RADICAL STROKES!)
    // Replaces hairline 1px grey spiderwebs with sculpted screen-space luminous brush strokes!
    const ribPos = [];
    const ribOther = [];
    const ribSide = [];
    const ribT = [];
    const ribMajor = [];
    const ribCol = [];
    const ribConst = [];
    const ribIdx = [];
    let ribVertCount = 0;

    function pushRibbonStroke(points3D, isMajor, colorObj, constIdx) {
      if (points3D.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(points3D);
      const subSteps = clamp((points3D.length - 1) * 4, 5, 24);
      const sampled = curve.getPoints(subSteps);
      const baseV = ribVertCount;
      for (let s = 0; s < sampled.length; s++) {
        const cur = sampled[s];
        const prev = sampled[Math.max(0, s - 1)];
        const next = sampled[Math.min(sampled.length - 1, s + 1)];
        const other = s < sampled.length - 1
          ? next
          : cur.clone().add(cur.clone().sub(prev));
        const tVal = s / Math.max(1, sampled.length - 1);
        for (const sideSgn of [-1.0, 1.0]) {
          ribPos.push(cur.x, cur.y, cur.z);
          ribOther.push(other.x, other.y, other.z);
          ribSide.push(sideSgn);
          ribT.push(tVal);
          ribMajor.push(isMajor ? 1.0 : 0.0);
          ribCol.push(colorObj.r, colorObj.g, colorObj.b);
          ribConst.push(constIdx);
          ribVertCount++;
        }
        if (s < sampled.length - 1) {
          const v0 = baseV + s * 2;
          ribIdx.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2);
        }
      }
    }

    for (const fam of constRecords) {
      const spread = fam.isMajor ? 8.0 : 5.8;
      const fig = fam.figure;
      if (Array.isArray(fig) && fig.length > 0) {
        for (const stroke of fig) {
          if (!Array.isArray(stroke) || stroke.length < 2) continue;
          const pts = [];
          for (const node of stroke) {
            const [su, sv, ski] = node;
            if (ski != null && ski >= 0 && starRecords[ski] && starRecords[ski].constIdx === fam.i) {
              pts.push(starRecords[ski].posGalaxy.clone());
            } else {
              const du = su - fam.at[0];
              const dv = sv - fam.at[1];
              pts.push(new THREE.Vector3(fam.center.x + du * spread, fam.center.y + dv * spread, fam.center.z));
            }
          }
          const fb = (fam.figBox ||= { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });   // what the figure takes up, so that names stand beside it
          for (const q of pts) { fb.x0 = Math.min(fb.x0, q.x); fb.x1 = Math.max(fb.x1, q.x); fb.y0 = Math.min(fb.y0, q.y); fb.y1 = Math.max(fb.y1, q.y); }
          let seg = [pts[0]];
          const maxSpan = fam.isMajor ? 52 : 36;
          for (let k = 1; k < pts.length; k++) {
            if (pts[k].distanceTo(pts[k - 1]) > maxSpan) {
              if (seg.length >= 2) pushRibbonStroke(seg, fam.isMajor, fam.realmColor, fam.i);
              seg = [pts[k]];
            } else {
              seg.push(pts[k]);
            }
          }
          if (seg.length >= 2) pushRibbonStroke(seg, fam.isMajor, fam.realmColor, fam.i);
        }
      } else {
        const grp = (starsByConst[fam.i] || []).slice(0, fam.isMajor ? 8 : 4);
        if (grp.length >= 2) {
          pushRibbonStroke(grp.map((s) => s.posGalaxy), fam.isMajor, fam.realmColor, fam.i);
        }
      }
    }

    const threadGeo = new THREE.BufferGeometry();
    threadGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribPos, 3));
    threadGeo.setAttribute('aOther', new THREE.Float32BufferAttribute(ribOther, 3));
    threadGeo.setAttribute('aSide', new THREE.Float32BufferAttribute(ribSide, 1));
    threadGeo.setAttribute('aT', new THREE.Float32BufferAttribute(ribT, 1));
    threadGeo.setAttribute('aMajor', new THREE.Float32BufferAttribute(ribMajor, 1));
    threadGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(ribCol, 3));
    threadGeo.setAttribute('aConstIdx', new THREE.Float32BufferAttribute(ribConst, 1));
    threadGeo.setIndex(ribIdx);
    const threadMat = createConstellationRibbonMaterial();
    threadMat.uniforms.uResolution.value.set(initDims.w * dpr, initDims.h * dpr);
    threadMat.uniforms.uPixelRatio.value = dpr;
    gpuDisposables.geos.add(threadGeo);
    gpuDisposables.mats.add(threadMat);
    const ribbonMesh = new THREE.Mesh(threadGeo, threadMat);
    ribbonMesh.frustumCulled = false;
    scene.add(ribbonMesh);

    // Layer 4B: Sign-to-Sky Golden Bézier Filaments (fixed ascending GLSL smoothstep!)
    const MAX_FIL_SEGS = 4 * 56;
    const filPosArr = new Float32Array(MAX_FIL_SEGS * 2 * 3);
    const filTArr   = new Float32Array(MAX_FIL_SEGS * 2);
    const filamentGeo = new THREE.BufferGeometry();
    filamentGeo.setAttribute('position', new THREE.BufferAttribute(filPosArr, 3));
    filamentGeo.setAttribute('aT', new THREE.BufferAttribute(filTArr, 1));
    filamentGeo.setDrawRange(0, 0);
    const filamentMat = createFilamentMaterial();
    gpuDisposables.geos.add(filamentGeo);
    gpuDisposables.mats.add(filamentMat);
    const filamentMesh = new THREE.LineSegments(filamentGeo, filamentMat);
    filamentMesh.frustumCulled = false;
    scene.add(filamentMesh);

    let activeFilamentKey = '';
    let filamentTargetOp = 0;
    let filamentProgress = 0;
    let filamentHoldUntil = 0;

    function triggerSignFilaments(sg, holdMs = 0) {
      if (!sg) {
        if (performance.now() > filamentHoldUntil) filamentTargetOp = 0;
        return;
      }
      const key = `${sg.text}:${sg.pos.x.toFixed(1)}:${sg.pos.z.toFixed(1)}`;
      if (holdMs > 0) filamentHoldUntil = performance.now() + holdMs;
      if (key === activeFilamentKey && filamentTargetOp > 0.5) return;
      activeFilamentKey = key;

      const chars = [...sg.text].filter((c) => kanjiByChar.has(c)).slice(0, 4);
      if (!chars.length) { filamentTargetOp = 0; return; }

      let vIdx = 0;
      const steps = 56;
      chars.forEach((ch, cIdx) => {
        const sr = starRecords[kanjiByChar.get(ch)];
        if (!sr) return;
        const p0 = sg.pos.clone();
        const p2 = sr.pos.clone();
        const p1 = new THREE.Vector3(
          p0.x * 0.35 + p2.x * 0.65 + (cIdx % 2 === 0 ? -18 : 18),
          Math.max(p0.y + 85, (p0.y + p2.y) * 0.56),
          p0.z * 0.55 + p2.z * 0.45
        );
        const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
        const pts = curve.getPoints(steps);
        for (let s = 0; s < steps; s++) {
          filPosArr[vIdx * 3 + 0] = pts[s].x;
          filPosArr[vIdx * 3 + 1] = pts[s].y;
          filPosArr[vIdx * 3 + 2] = pts[s].z;
          filTArr[vIdx] = s / steps;
          vIdx++;
          filPosArr[vIdx * 3 + 0] = pts[s + 1].x;
          filPosArr[vIdx * 3 + 1] = pts[s + 1].y;
          filPosArr[vIdx * 3 + 2] = pts[s + 1].z;
          filTArr[vIdx] = (s + 1) / steps;
          vIdx++;
        }
      });
      filamentGeo.attributes.position.needsUpdate = true;
      filamentGeo.attributes.aT.needsUpdate = true;
      filamentGeo.setDrawRange(0, vIdx);
      filamentProgress = 0.05;
      filamentTargetOp = 0.94;
    }

    // Layer 4C: LIVING READING SENTENCE SILK BEAM (passes star-to-star in written reading order!)
    const MAX_SENT_SEGS = 10 * 32;
    const sentPosArr = new Float32Array(MAX_SENT_SEGS * 2 * 3);
    const sentTArr   = new Float32Array(MAX_SENT_SEGS * 2);
    const sentBeamGeo = new THREE.BufferGeometry();
    sentBeamGeo.setAttribute('position', new THREE.BufferAttribute(sentPosArr, 3));
    sentBeamGeo.setAttribute('aT', new THREE.BufferAttribute(sentTArr, 1));
    sentBeamGeo.setDrawRange(0, 0);
    const sentBeamMat = createSentenceBeamMaterial();
    gpuDisposables.geos.add(sentBeamGeo);
    gpuDisposables.mats.add(sentBeamMat);
    const sentBeamMesh = new THREE.LineSegments(sentBeamGeo, sentBeamMat);
    sentBeamMesh.frustumCulled = false;
    scene.add(sentBeamMesh);

    const livingState = {
      active: null,      // { entry, startedAt, durMs, stepIdx }
      cooldownUntil: 0,
      lastPickIdx: -1,
    };
    const livingBarEl = $('#living-sentence-bar');
    const selectedStar = new THREE.Vector3();
    let roof;
    function projectLetter(pos, w, h) {
      roof ??= (city.skyline || []).reduce((y, box) => Math.max(y, box[2]), 24);
      if (Math.min(camera.position.y, pos.y) <= roof && behindTheTown(pos,0,0)) return null;
      selectedStar.copy(pos).applyMatrix4(camera.matrixWorldInverse);
      const depth = -selectedStar.z;
      if (depth < 8 || depth > camera.far) return null;
      selectedStar.applyMatrix4(camera.projectionMatrix);
      return { x:(selectedStar.x+1)*w/2, y:(1-selectedStar.y)*h/2, z:selectedStar.z, depth };
    }
    sig.addEventListener('abort', () => livingState.active?.ink?.destroy(), { once:true });

    function stopLivingSentence(cooldownMs = 20000) {
      if (livingState.active) {
        skyVoice.retire();
        if (livingState.active.ink) { livingState.active.ink.destroy(); edgesStale = true; }
        livingState.active = null;
        livingState.cooldownUntil = performance.now() + cooldownMs;
        sentBeamMat.uniforms.uOpacity.value = 0;
        sentBeamGeo.setDrawRange(0, 0);
        if (livingBarEl) livingBarEl.classList.add('is-hidden');
      }
    }

    function startLivingSentence(entry) {
      if (!entry || !entry.seq || entry.seq.length < 2) return false;
      const pts = entry.seq.map((s) => starRecords[s.ki]?.pos).filter(Boolean);
      if (pts.length < 2) return false;

      const segsPerHop = 32;
      const hops = Math.min(pts.length - 1, 9);
      let vIdx = 0;
      const totalSteps = hops * segsPerHop;

      for (let h = 0; h < hops; h++) {
        const p0 = pts[h];
        const p2 = pts[h + 1];
        const mid = p0.clone().lerp(p2, 0.5);
        mid.y += Math.min(28, p0.distanceTo(p2) * 0.16);
        const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
        const cPts = curve.getPoints(segsPerHop);
        for (let s = 0; s < segsPerHop; s++) {
          const g0 = (h * segsPerHop + s) / totalSteps;
          const g1 = (h * segsPerHop + s + 1) / totalSteps;
          sentPosArr[vIdx * 3 + 0] = cPts[s].x;
          sentPosArr[vIdx * 3 + 1] = cPts[s].y;
          sentPosArr[vIdx * 3 + 2] = cPts[s].z;
          sentTArr[vIdx] = g0;
          vIdx++;
          sentPosArr[vIdx * 3 + 0] = cPts[s + 1].x;
          sentPosArr[vIdx * 3 + 1] = cPts[s + 1].y;
          sentPosArr[vIdx * 3 + 2] = cPts[s + 1].z;
          sentTArr[vIdx] = g1;
          vIdx++;
        }
      }
      sentBeamGeo.attributes.position.needsUpdate = true;
      sentBeamGeo.attributes.aT.needsUpdate = true;
      sentBeamGeo.setDrawRange(0, vIdx);

      const durMs = Math.max(4800, entry.seq.length * 1450);
      livingState.active = {
        entry,
        startedAt: performance.now(),
        durMs,
        stepIdx: 0,
      };
      const word = skyTrip?.route?.sentence === entry ? skyTrip.word : null;
      renderLivingSentenceCaption(entry, word ? -1 : 0);
      if (word && livingBarEl) {
        edgesStale = true;
        const ls = livingState.active;
        ls.ink = showWordLight({ wrap, bar:livingBarEl, word, startedAt:ls.startedAt,
          project:projectLetter, dirty:()=>{ edgesStale = true; } });
        if (ls.ink) {
          ls.stepIdx = -1;
          sentBeamGeo.setDrawRange(0, 0);
        } else renderLivingSentenceCaption(entry, 0);
      }
      return true;
    }

    let captionEntry = null;
    function renderLivingSentenceCaption(entry, activeSeqIdx) {
      if (!livingBarEl) return;
      const litIndices = new Set(entry.seq.slice(0, activeSeqIdx + 1).map((s) => s.charIndex));
      const curCharIdx = entry.seq[activeSeqIdx]?.charIndex ?? -1;

      // Keep the same buttons under a finger while the beam passes each star.
      const focus = entry.focus;
      if (captionEntry === entry && activeSeqIdx > 0 && livingBarEl.querySelector('[data-sky-at]')) {
        for (const el of livingBarEl.querySelectorAll('[data-sky-at]')) {
          const i = Number(el.dataset.skyAt), end = i + el.textContent.length;
          el.classList.toggle('is-cur', i <= curCharIdx && curCharIdx < end);
          el.classList.toggle('is-lit', [...litIndices].some(at => i <= at && at < end));
        }
        return;
      }
      const pieces = [];
      const txt = entry.jaText;
      // Keep UTF-16 positions for the corpus, including supplementary characters.
      const letter = at => String.fromCodePoint(txt.codePointAt(at));
      const plain = (ch, at) => `<span data-sky-at="${at}" class="ls-kana${litIndices.has(at) ? ' is-lit' : ''}">${escHtml(ch)}</span>`;
      let i = 0;
      while (i < txt.length) {
        if (focus && i === focus.start) {
          let buttons = '';
          for (const ch of focus.text) {
            const ki = kanjiByChar.get(ch);
            if (ki != null && starRecords[ki]?.ch === ch) {
              const from = signLift?.heldKi === ki;
              const lit = litIndices.has(i), cur = i === curCharIdx;
              buttons += `<button type="button" data-sky-at="${i}" data-sky-letter data-ls-k="${ki}" class="ls-kanji${from ? ' is-carried' : ''}${lit ? ' is-lit' : ''}${cur ? ' is-cur' : ''}">${escHtml(ch)}</button>`;
            } else buttons += plain(ch, i);
            i += ch.length;
          }
          pieces.push({ t: focus.text, html: buttons });
          continue;
        }
        // Clickable 2-3 char corpus words right inside the drifting sky sentence!
        let matched = false;
        // Never cut through a code point or steal part of the selected occurrence.
        const end = focus && i < focus.start ? focus.start : txt.length;
        const edges = [];
        for (let j = i; j < end && edges.length < 3;) {
          j += letter(j).length;
          edges.push(j);
        }
        for (const next of edges.slice(1).reverse()) {
          const L = next - i;
          if (i + L <= end) {
            const sub = txt.slice(i, i + L);
            if (/\p{Script=Han}/u.test(sub) && wordByText.has(sub)) {
              const wi = wordByText.get(sub);
              if (hideWordSet?.has(wi) || wordRows[wi]?.[0] !== sub) continue;
              const anyLit = Array.from({ length: L }, (_, q) => litIndices.has(i + q)).some(Boolean);
              const isCur = Array.from({ length: L }, (_, q) => (i + q) === curCharIdx).some(Boolean);
              pieces.push({ t: sub, html: `<button type="button" data-sky-at="${i}" class="ls-word${anyLit ? ' is-lit' : ''}${isCur ? ' is-cur' : ''}" data-ls-w="${wi}">${escHtml(sub)}</button>` });
              i += L;
              matched = true;
              break;
            }
          }
        }
        if (!matched) {
          const ch = letter(i);
          const ki = kanjiByChar.get(ch);
          const isLit = litIndices.has(i);
          const isCur = i === curCharIdx;
          if (ki != null && starRecords[ki]?.ch === ch) {
            pieces.push({ t: ch, html: `<button type="button" data-sky-at="${i}" class="ls-kanji${isLit ? ' is-lit' : ''}${isCur ? ' is-cur' : ''}" data-ls-k="${ki}">${escHtml(ch)}</button>` });
          } else {
            pieces.push({ t: ch, html: plain(ch, i) });
          }
          i += ch.length;
        }
      }

      const art = entry.artId >= 0 ? articles.get(entry.artId) : null;
      const src = art ? (noLatin(art[2]) || noLatin(art[1])) : say('From the corpus', '例文');
      livingBarEl.innerHTML = `
        <div class="ls-ja">${setPhrases(pieces)}</div>
        <div class="ls-foot">
          ${entry.enText && !inJa() ? `<span class="ls-en">${escHtml(entry.enText)}</span>` : `<span class="ls-en">${escHtml(src)}</span>`}
          <button type="button" class="ls-btn" data-ls-speak data-ear-own aria-label="${say('Listen to the sentence', '文を聞く')}">♪</button>
          <button type="button" class="ls-btn" data-ls-close aria-label="${say('Close', '閉じる')}">×</button>
        </div>
      `;
      captionEntry = entry;
      livingBarEl.classList.remove('is-hidden');
    }

    livingBarEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target.closest('[data-ls-close]')) {
        if (!backToWord()) stopLivingSentence(24000);
        return;
      }
      const listen = e.target.closest('[data-ls-speak]');
      if (listen && livingState.active && captionEntry === livingState.active.entry) {
        skyVoice.listen(e, listen, { kind: 'sentence', text: captionEntry.jaText, word: 'sentence' });
        return;
      }
      const wb = e.target.closest('[data-ls-w]');
      if (wb) {
        const wi = Number(wb.dataset.lsW);
        if (skyTrip) { backToWord({ kind: 'w', id: wi }); return; }
        stopLivingSentence(14000);
        fractal.open('w', wi);
        return;
      }
      const kb = e.target.closest('[data-ls-k]');
      if (kb) {
        const ki = Number(kb.dataset.lsK);
        if (skyTrip) {
          const sentence = skyTrip.route.sentence;
          const source = sentence && livingState.active?.entry === sentence && captionEntry === sentence &&
            kb.hasAttribute('data-sky-letter') && kb.hasAttribute('data-sky-at') && livingBarEl.contains(kb)
            ? { sentence, at: Number(kb.dataset.skyAt), ch: kb.textContent, reading: wordRows[sentence.focus.wi][1] }
            : null;
          backToWord({ kind: 'k', id: ki, source });
          return;
        }
        stopLivingSentence(14000);
        fractal.open('k', ki);
      }
    }, { signal: sig });

    // Pick a nearby real sentence whose stars live near the current Night Sky vista
    function pickLivingSentenceForView(preferredWi = -1, selected = 0) {
      if (preferredWi >= 0) return wordFlight(preferredWi, selected, {
        wordRows, sentByWord, sentences, starRecords, kanjiByChar, hideWordSet,
      })?.sentence ?? null;
      if (!livingSentences.length) return null;
      livingState.lastPickIdx = (livingState.lastPickIdx + 1) % livingSentences.length;
      return livingSentences[livingState.lastPickIdx];
    }

    // Zone guide lines
    const zoneGuideGeo = new THREE.BufferGeometry();
    zoneGuideGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const zoneGuideMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#86a5d6'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    gpuDisposables.geos.add(zoneGuideGeo);
    gpuDisposables.mats.add(zoneGuideMat);
    const zoneGuideLines = new THREE.LineSegments(zoneGuideGeo, zoneGuideMat);
    zoneGuideLines.frustumCulled = false;
    scene.add(zoneGuideLines);

    // Layer 5: Spectral Ink Atmosphere
    const wmAtlas = buildWatermarkAtlas(constRecords);
    const wmBase = new THREE.PlaneGeometry(1, 1);
    const wmGeo = new THREE.InstancedBufferGeometry();
    wmGeo.index = wmBase.index;
    wmGeo.attributes.position = wmBase.attributes.position;
    wmGeo.attributes.uv = wmBase.attributes.uv;
    wmBase.dispose();

    const wmPos = new Float32Array(constRecords.length * 3);
    const wmCol = new Float32Array(constRecords.length * 3);
    const wmSize = new Float32Array(constRecords.length);
    const wmConst = new Float32Array(constRecords.length);
    const wmWeight = new Float32Array(constRecords.length);
    for (let i = 0; i < constRecords.length; i++) {
      const c = constRecords[i];
      wmPos[i * 3 + 0] = c.center.x;
      wmPos[i * 3 + 1] = c.center.y;
      wmPos[i * 3 + 2] = c.center.z - 14;
      wmCol[i * 3 + 0] = c.realmColor.r; wmCol[i * 3 + 1] = c.realmColor.g; wmCol[i * 3 + 2] = c.realmColor.b;
      wmSize[i] = c.isMajor ? c.radius3D * 2.2 : c.radius3D * 1.65;
      wmConst[i] = c.i;
      wmWeight[i] = c.isMajor ? 1.0 : clamp(Math.sqrt(c.n) / 10.5, 0.18, 0.62);
    }
    wmGeo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(wmAtlas.uvRects, 4));
    wmGeo.setAttribute('aWorldPos', new THREE.InstancedBufferAttribute(wmPos, 3));
    wmGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(wmCol, 3));
    wmGeo.setAttribute('aSize', new THREE.InstancedBufferAttribute(wmSize, 1));
    wmGeo.setAttribute('aConstIdx', new THREE.InstancedBufferAttribute(wmConst, 1));
    wmGeo.setAttribute('aWeight', new THREE.InstancedBufferAttribute(wmWeight, 1));
    wmGeo.instanceCount = constRecords.length;
    const wmMat = createRadicalSpiritMaterial(wmAtlas.texture);
    gpuDisposables.geos.add(wmGeo);
    gpuDisposables.mats.add(wmMat);
    gpuDisposables.texs.add(wmAtlas.texture);
    const wmMesh = new THREE.Mesh(wmGeo, wmMat);
    wmMesh.frustumCulled = false;
    scene.add(wmMesh);

    // Layer 6: ALL 2,035 KANJI IN VOLUMETRIC 3D SPACE WITH TRUE OPTICAL RACK-FOCUS!
    const kanjiAtlas = buildKanjiAtlas(kanjiRows);
    const kBase = new THREE.PlaneGeometry(1, 1);
    const kGeo = new THREE.InstancedBufferGeometry();
    kGeo.index = kBase.index;
    kGeo.attributes.position = kBase.attributes.position;
    kGeo.attributes.uv = kBase.attributes.uv;
    kBase.dispose();

    const kMeta = new Float32Array(starRecords.length * 4);
    const kWorldPos = new Float32Array(starRecords.length * 3);
    const kRoles = new Float32Array(starRecords.length * 2);
    for (let i = 0; i < starRecords.length; i++) {
      const r = starRecords[i];
      kMeta[i * 4 + 0] = i;
      kMeta[i * 4 + 1] = r.constIdx;
      kMeta[i * 4 + 2] = r.masteryStage;
      kMeta[i * 4 + 3] = r.baseScale;
      kWorldPos[i * 3 + 0] = r.pos.x;
      kWorldPos[i * 3 + 1] = r.pos.y;
      kWorldPos[i * 3 + 2] = r.pos.z;
      kRoles[i * 2 + 0] = r.role === 0 ? 0.0 : 1.0;
      kRoles[i * 2 + 1] = r.isFoundational;
    }
    const kPosAttr = new THREE.InstancedBufferAttribute(kWorldPos, 3);
    const kMetaAttr = new THREE.InstancedBufferAttribute(kMeta, 4);
    kGeo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(kanjiAtlas.uvRects, 4));
    kGeo.setAttribute('aMeta', kMetaAttr);
    kGeo.setAttribute('aWorldPos', kPosAttr);
    kGeo.setAttribute('aRoles', new THREE.InstancedBufferAttribute(kRoles, 2));
    kGeo.instanceCount = starRecords.length;

    const kanjiMat = createVolumetricKanjiMaterial(kanjiAtlas.texture);
    gpuDisposables.geos.add(kGeo);
    gpuDisposables.mats.add(kanjiMat);
    gpuDisposables.texs.add(kanjiAtlas.texture);
    const kanjiMesh = new THREE.Mesh(kGeo, kanjiMat);
    kanjiMesh.frustumCulled = false;
    scene.add(kanjiMesh);

    // Layer 7: Rising Rooftop Lantern Words + Compounds + Grammar + River of Kana
    const wordAtlas = buildWordAtlas(floatingWords);
    const wBase = new THREE.PlaneGeometry(1, 1);
    const wGeo = new THREE.InstancedBufferGeometry();
    wGeo.index = wBase.index;
    wGeo.attributes.position = wBase.attributes.position;
    wGeo.attributes.uv = wBase.attributes.uv;
    wBase.dispose();

    const wWorldPos = new Float32Array(wordAtlas.count * 3);
    const wMeta = new Float32Array(wordAtlas.count * 4);
    for (let i = 0; i < wordAtlas.count; i++) {
      const fw = floatingWords[i];
      wWorldPos[i * 3 + 0] = fw.pos.x;
      wWorldPos[i * 3 + 1] = fw.pos.y;
      wWorldPos[i * 3 + 2] = fw.pos.z;
      wMeta[i * 4 + 0] = fw.scaleH * wordAtlas.aspect;
      wMeta[i * 4 + 1] = fw.scaleH;
      wMeta[i * 4 + 2] = fw.kind;
      wMeta[i * 4 + 3] = fw.constIdx;
    }
    const wPosAttr = new THREE.InstancedBufferAttribute(wWorldPos, 3);
    wGeo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(wordAtlas.uvRects, 4));
    wGeo.setAttribute('aWorldPos', wPosAttr);
    wGeo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(wMeta, 4));
    const wShow = new Float32Array(wordAtlas.count).fill(1);
    const wShowAttr = new THREE.InstancedBufferAttribute(wShow, 1);
    wShowAttr.setUsage(THREE.DynamicDrawUsage);
    wGeo.setAttribute('aShow', wShowAttr);
    wGeo.instanceCount = wordAtlas.count;

    /** The words that rise over the roofs keep clear of each other and of what stands before them: of two that meet, the one
     *  already there stays and the other waits out of sight until it has quite gone, and a word is never shown half behind a wall. */
    const rising = floatingWords.map((fw, i) => ({ fw, i, on: false, sx: 0, sy: 0, hw: 0, hh: 0, d: 0, p: new THREE.Vector3() }))
      .filter((r) => r.i < wordAtlas.count && r.fw.constIdx === -2 && r.fw.basePos);
    for (const r of rising) wShow[r.i] = 0;   // (nothing before its place has been looked at)
    const _riseProj = new THREE.Vector3();
    function behindTheTown(p, halfW, halfH) {
      const c = camera.position;
      const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z;
      if (c.y < 11) {
        const wall = Math.sign(dx) * 3.9;
        const s = (wall - c.x) / (dx || 1e-6);
        if (Math.abs(p.x) > 3.9 && s > 0 && s < 1) {
          const z = c.z + dz * s;
          if (z > -42 && z < 27 && c.y + dy * s < 12.2) return true;
        }
        if (c.z > -78 && p.z < -78) { const y = c.y + dy * ((-78 - c.z) / dz); if (y > 9 && y < 20) return true; }   // the railway
      }
      for (const [px, pz] of city.poles) {   // nor half behind a pole
        const s = (pz - c.z) / (dz || 1e-6);
        if (s > 0 && s < 1 && c.y + (dy - halfH) * s < 11 && Math.abs(c.x + dx * s - px) < Math.max(0.35 + 0.02 * Math.abs(pz - c.z), 0.25 + halfW * s)) return true;
      }
      for (const [x0, x1, top, z0, z1] of city.skyline) {
        let a = 0, b = 1;
        const tx0 = (x0 - c.x) / (dx || 1e-6), tx1 = (x1 - c.x) / (dx || 1e-6);
        a = Math.max(a, Math.min(tx0, tx1)); b = Math.min(b, Math.max(tx0, tx1));
        const tz0 = (z0 - c.z) / (dz || 1e-6), tz1 = (z1 - c.z) / (dz || 1e-6);
        a = Math.max(a, Math.min(tz0, tz1)); b = Math.min(b, Math.max(tz0, tz1));
        if (a < b && Math.min(c.y + dy * a, c.y + dy * b) < top) return true;
      }
      return false;
    }
    function clearRisingWords(t, dt, W, H, still) {
      if (camera.position.y > 420 || appState.activeZone >= 0) return;
      const focal = (H * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const edges = glassEdges(W, H);
      const placed = edges.boxes.map((b) => ({ sx: b.x, sy: b.y, hw: b.hw, hh: b.hh }));   // the panels were there first
      for (const r of rising) {
        evalRisingWordPos(r.fw.basePos, t, r.p);
        _riseProj.copy(r.p).applyMatrix4(camera.matrixWorldInverse);
        r.d = -_riseProj.z;
        r.out = r.d < 4 || r.d > 340;
        if (r.out) continue;
        const px = (r.fw.scaleH * Math.min(1, (r.d * 0.048) / r.fw.scaleH) / r.d) * focal;
        _riseProj.applyMatrix4(camera.projectionMatrix);
        r.sx = (_riseProj.x * 0.5 + 0.5) * W;
        r.sy = (-_riseProj.y * 0.5 + 0.5) * H;
        r.hw = px * 0.5 * Math.max(1, [...r.fw.text].length) + 12;
        r.hh = px * 0.5 + 10;
        r.out = r.sx < -60 || r.sx > W + 60 || r.sy < -40 || r.sy > H + 40;
      }
      rising.sort((a, b) => (b.on - a.on) || (a.d - b.d));
      const comes = still ? 1 : 1 - Math.exp(-dt * 5), goes = still ? 1 : 1 - Math.exp(-dt * 14);
      const leaving = rising.filter((r) => !r.out && !r.on && wShow[r.i] > 0.06);
      let changed = false;
      for (const r of rising) {
        if (!r.out) {
          const clear = (q) => q === r || Math.abs(q.sx - r.sx) > q.hw + r.hw || Math.abs(q.sy - r.sy) > q.hh + r.hh;
          const world = r.d / focal;
          r.on = r.sy - r.hh > edges.top && r.sx - r.hw > -10 && r.sx + r.hw < W + 10 && !behindTheTown(r.p, (r.hw - 12) * world, (r.hh - 10) * world) && placed.every(clear) && (r.on || leaving.every(clear));
          if (r.on) placed.push(r);
        }
        const was = wShow[r.i];
        const next = r.out ? (r.on ? 1 : 0) : was + ((r.on ? 1 : 0) - was) * (r.on ? comes : goes);
        if (Math.abs(next - was) > 0.002) { wShow[r.i] = next; changed = true; }
      }
      if (changed) wShowAttr.needsUpdate = true;
    }

    const wordMat = createVolumetricWordsMaterial(wordAtlas.texture);
    gpuDisposables.geos.add(wGeo);
    gpuDisposables.mats.add(wordMat);
    gpuDisposables.texs.add(wordAtlas.texture);
    const wordMesh = new THREE.Mesh(wGeo, wordMat);
    wordMesh.frustumCulled = false;
    scene.add(wordMesh);

    function syncMasteryVisuals(persistDemo = isStandalone) {
      for (let i = 0; i < starRecords.length; i++) {
        const sr = starRecords[i];
        const stage = knownKanjiSet.has(sr.ch) ? 1.0 : fragileKanjiSet.has(sr.ch) ? 0.5 : 0.0;
        sr.masteryStage = stage;
        sr.isKnown = stage >= 0.75 ? 1 : 0;
        kMeta[i * 4 + 2] = stage;
        csKnown[i] = sr.isKnown;
      }
      kMetaAttr.needsUpdate = true;
      csKnownAttr.needsUpdate = true;
      city.updateSignMastery(knownKanjiSet, fragileKanjiSet);
      if (persistDemo) savePreviewKnownSet(knownKanjiSet);
    }

    // Real Bunki mount.mjs setFront([word, fragile]) adapter (ZERO localStorage writes!)
    applyFrontFn = (ownWords) => {
      if (isStandalone) return;
      knownKanjiSet.clear();
      fragileKanjiSet.clear();
      for (const item of (ownWords || [])) {
        const txt = Array.isArray(item) ? item[0] : String(item || '');
        const isFragile = Array.isArray(item) ? Boolean(item[1]) : false;
        for (const ch of txt) {
          if (!HAN.test(ch)) continue;
          if (isFragile) fragileKanjiSet.add(ch);
          else knownKanjiSet.add(ch);
        }
      }
      // Owned wins if a kanji appears in both owned and fragile words
      for (const ch of knownKanjiSet) fragileKanjiSet.delete(ch);
      syncMasteryVisuals(false);
    };
    if (pendingFront && !isStandalone) applyFrontFn(pendingFront);

    // === 4. V12 LIVING 3D FRACTAL GALAXY & OPTICAL DEPTH CORRIDORS ===
    const appState = {
      activeZone: -1,
      zoneOrder: 'fractal',
      zoneFocusKi: -1,
      zoneBlend: 0,
      focusBlend: 0,
      focusedKi: -1,
      hoveredKi: -1,
      hoveredConstIdx: -1,
      proxConstIdx: -1,
      morphing: false,
      hasInteracted: false,
      zoneLabels: [],
      zonePlanes: [],
      fractalSatellites: [],
      activePlaneIdx: 0,
      altitudeTier: 'street',
      showStreetReadings: false,
      focalDist: 84,
      targetFocalDist: 84,
      lastClickedSign: null,
      preZoneCam: null,
    };

    const dockCorpusEl = $('#dock-corpus');
    if (dockCorpusEl) {
      dockCorpusEl.textContent = `${starRecords.length.toLocaleString()} kanji · ${wordRows.length.toLocaleString()} words · ${constRecords.length} constellations · ${grammarList.length} particles · ${city.signTargets.length} street signs`;
    }

    const overlayEl = $('#world-overlay');
    const crumbEl = $('#hud-crumb');
    const zoneBarEl = $('#zone-bar');
    const zbTitleEl = $('#zb-title');
    const depthRailEl = $('#depth-focus-rail');
    const proxCtaEl = $('#prox-cta');
    const altRailEl = $('#alt-rail');
    const cityNavDockEl = $('#city-nav-dock');
    const btnStrollEl = $('#btn-city-stroll');
    const whisperEl = $('#hud-whisper');
    const dockScaleEl = $('#dock-scale');
    const dockFpsEl = $('#dock-fps');

    let tipNode = null;
    const starReticleEl = document.createElement('div');
    starReticleEl.className = 'star-reticle is-hidden';
    overlayEl.appendChild(starReticleEl);

    const realmNodes = new Map();
    const constNodes = new Map();
    const soundNodes = new Map();
    const streetReadingNodes = new Map();
    let zoneLabelEls = [];
    let satWordEls = [];

    function clearTip() {
      if (tipNode) { tipNode.remove(); tipNode = null; }
      starReticleEl.classList.add('is-hidden');
    }
    function clearZoneLabelEls() { for (const el of zoneLabelEls) el.remove(); zoneLabelEls = []; }
    function clearSatWordEls() { for (const item of satWordEls) item.el.remove(); satWordEls = []; }
    function clearStreetReadings() { for (const el of streetReadingNodes.values()) el.remove(); streetReadingNodes.clear(); }

    /** A label's real half-size, measured once (and again when the type it is set in has arrived). */
    function sizeOf(el) {
      if (el._size) return el._size;
      const shown = el.style.display;
      el.style.display = '';
      const w = el.offsetWidth, h = el.offsetHeight;
      el.style.display = shown;
      const size = { hw: w * 0.5 + 2, hh: h * 0.5 + 1 };
      if (w > 0) el._size = size;
      return w > 0 ? size : { hw: 60, hh: 20 };
    }
    document.fonts?.addEventListener?.('loadingdone', () => {
      for (const el of overlayEl.children) el._size = null;
    }, { signal: sig });

    /** The street's own rows and bars on the glass: how far down the top ones reach, and the boxes of the others. Read now and then, not on every picture. */
    let edgesStale = true;
    let edgesAt = 0;
    let edgesKept = { top: 74, boxes: [], foot: 0 };
    function glassEdges(W, H) {
      const now = performance.now();
      if (!edgesStale && now - edgesAt < 900 && edgesKept.W === W && edgesKept.H === H) return edgesKept;
      edgesStale = false;
      edgesAt = now;
      const host = wrap.getBoundingClientRect();
      let top = W <= 820 ? 108 : 64;
      const boxes = [];
      const boxOf = (el) => {
        if (!el || el.classList.contains('is-hidden')) return null;
        const r = el.getBoundingClientRect();
        return r.width > 2 && r.height > 2 ? { left: r.left - host.left, top: r.top - host.top, w: r.width, h: r.height } : null;
      };
      const bar = boxOf(zoneBarEl);
      if (W <= 820) {
        for (const q of [boxOf(crumbEl), boxOf(wrap.querySelector('.hud-right')), bar]) if (q) top = Math.max(top, q.top + q.h + 6);
      } else if (bar) boxes.push({ x: bar.left + bar.w * 0.5, y: bar.top + bar.h * 0.5, hw: bar.w * 0.5 + 4, hh: bar.h * 0.5 + 4 });
      for (const el of [livingBarEl, proxCtaEl, altRailEl, depthRailEl, cityNavDockEl, whisperEl.classList.contains('is-fade') ? null : whisperEl]) {
        const q = boxOf(el);
        if (q) boxes.push({ x: q.left + q.w * 0.5, y: q.top + q.h * 0.5, hw: q.w * 0.5 + 4, hh: q.h * 0.5 + 4 });
      }
      edgesKept = { top, boxes, bar, W, H, foot: S.foot || 0 };
      return edgesKept;
    }

    onStrollChangeHook = (active) => {
      if (!btnStrollEl) return;
      btnStrollEl.classList.toggle('is-active', active);
      btnStrollEl.textContent = strollWord(active);
      btnStrollEl.setAttribute('aria-pressed', String(Boolean(active)));
    };
    const strollWord = (active) => (active ? say('⏸ Walking', '⏸ 歩いています') : say('▶ Stroll', '▶ 散歩'));
    btnStrollEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      camCtrl.setStroll(!camCtrl.state.strolling);
    }, { signal: sig });
    cityNavDockEl?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-spot]');
      if (!btn) return;
      e.stopPropagation();
      flyAltitude(btn.dataset.spot);
    }, { signal: sig });

    function renderDepthFocusRail() {
      if (appState.activeZone < 0 || appState.zoneOrder !== 'common' || !appState.zonePlanes.length || fractal.isOpen()) {
        depthRailEl.classList.add('is-hidden');
        return;
      }
      depthRailEl.innerHTML = [
        `<div class="df-hdr">${say('Focus', 'ピント')}</div>`,
        ...appState.zonePlanes.map((pl, idx) =>
          `<button type="button" class="df-btn${idx === appState.activePlaneIdx ? ' is-active' : ''}" data-plane="${idx}">${inJa() ? pl.label.replace(/[A-Z][a-z]+/g, (w) => PLANE_JA[w] || '') : pl.label}<span class="df-cnt">${pl.count}</span></button>`
        ),
      ].join('');
      depthRailEl.classList.remove('is-hidden');
    }

    const _planeCenter = new THREE.Vector3();
    function computePlaneViewDepth(fam, pl) {
      _planeCenter.set(fam.center.x, fam.center.y, fam.center.z + pl.z);
      _planeCenter.applyMatrix4(camera.matrixWorldInverse);
      return Math.max(24, -_planeCenter.z);
    }

    // TRUE 35mm OPTICAL RACK FOCUS (Astra 6.2 + Kimi 3.1): camera stays gracefully composed while lens focus glides!
    function focusDepthPlane(pIdx) {
      const fam = constRecords[appState.activeZone];
      const pl = appState.zonePlanes[pIdx];
      if (!fam || !pl) return;
      appState.activePlaneIdx = pIdx;
      renderDepthFocusRail();
      soundscape.playChime(pIdx + 3, true);
      const targetPivot = new THREE.Vector3(fam.center.x, fam.center.y, fam.center.z + pl.z * 0.55);
      const gentleDist = 96 + pIdx * 10;
      camCtrl.flyTo(targetPivot, gentleDist, { yaw: 0.04, pitch: 0.02, durationMs: 520 });
      appState.targetFocalDist = computePlaneViewDepth(fam, pl);
    }

    depthRailEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-plane]');
      if (b) focusDepthPlane(Number(b.dataset.plane));
    }, { signal: sig });

    /** How far the eye stands from a family when he goes in. A phone is narrow: it stands a little further back, so that more than the middle is seen. */
    const zoneEye = (order, fam) => (order === 'common' ? 74
      : order === 'fractal' ? (fam.n > 55 ? 140 : fam.n > 20 ? 118 : 98)
      : (fam.n > 75 ? 132 : fam.n > 38 ? 110 : 86)) * (getHostSize().w <= 820 ? 1.18 : 1);
    const satWordHtml = (sat) => `
            <span class="sat-w-top">
              <span class="sat-w-ja">${escHtml(sat.text)}</span>
              ${sat.reading && sat.reading !== sat.text ? `<span class="sat-w-rd">${escHtml(sat.reading)}</span>` : ''}
            </span>
            ${inJa() ? '' : `<span class="sat-w-en">${escHtml(sat.meaning)}</span>`}
          `;

    function layoutActiveZone(constIdx, mode, focusKi = -1) {
      const fam = constRecords[constIdx];
      const group = starsByConst[constIdx] || [];
      if (!fam || !group.length) return;

      const c = fam.center;
      const guideVerts = [];
      appState.zoneLabels = [];
      appState.zonePlanes = [];
      appState.fractalSatellites = [];
      appState.activePlaneIdx = 0;
      clearSatWordEls();

      if (mode === 'fractal' || mode === 'constellation') {
        // V12 LIVING 3D FRACTAL GALAXY: golden-spiral constellation + real orbiting Japanese compound words!
        const res = layoutFractalGalaxy(fam, group, wordRows, focusKi, { eyeDist: zoneEye(mode, fam), glyph: params.kanjiScale });
        guideVerts.push(...res.guideVerts);
        appState.fractalSatellites = res.wordSatellites;
        zoneGuideMat.color.set('#e2be70');

        for (const sat of res.wordSatellites) {
          const el = document.createElement('button');
          el.type = 'button';
          el.className = `sat-word-chip${sat.isCore ? ' is-core' : ''}`;
          el.innerHTML = satWordHtml(sat);
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            fractal.open('w', sat.wi);
          });
          el.style.display = 'none';
          overlayEl.appendChild(el);
          satWordEls.push({ el, sat });
        }
      } else if (mode === 'common') {
        // HALF-CELL INTERLEAVED HARMONIC 3D OPTICAL DEPTH CORRIDOR (zero stroke collision between planes!)
        const sorted = [...group].sort((a, b) =>
          (b.ch === fam.key || b.ch === fam.carryForm ? 1 : 0) - (a.ch === fam.key || a.ch === fam.carryForm ? 1 : 0) ||
          (b.words.length - a.words.length) ||
          (b.masteryStage - a.masteryStage) ||
          (a.strokes - b.strokes)
        );

        const planes = [];
        const n = sorted.length;
        // Honest frequency-grounded plane labels (Mend #14: reflects real corpus word frequency!)
        if (n <= 12) {
          planes.push({ list: sorted, z: 26, cols: 4, sx: 20.5, sy: 17.5, yOff: -1.0, label: 'I · Core' });
        } else if (n <= 32) {
          planes.push({ list: sorted.slice(0, 8),  z: 28, cols: 4, sx: 20.5, sy: 17.8, yOff: -0.5, label: 'I · Core' });
          planes.push({ list: sorted.slice(8),     z: -24, cols: 5, sx: 19.5, sy: 16.5, yOff: -4.2, label: 'II · Common' });
        } else if (n <= 72) {
          planes.push({ list: sorted.slice(0, 8),  z: 30,  cols: 4, sx: 20.5, sy: 17.8, yOff: -0.5, label: 'I · Core' });
          planes.push({ list: sorted.slice(8, 26), z: -22, cols: 6, sx: 18.8, sy: 16.2, yOff: -4.2, label: 'II · Common' });
          planes.push({ list: sorted.slice(26),    z: -70, cols: 8, sx: 17.6, sy: 15.0, yOff: -1.0, label: 'III · Extended' });
        } else {
          planes.push({ list: sorted.slice(0, 8),  z: 32,  cols: 4, sx: 20.5, sy: 17.8, yOff: -0.5, label: 'I · Core' });
          planes.push({ list: sorted.slice(8, 28), z: -20, cols: 6, sx: 18.8, sy: 16.2, yOff: -4.2, label: 'II · Common' });
          planes.push({ list: sorted.slice(28, 64), z: -66, cols: 8, sx: 17.6, sy: 15.0, yOff: -1.0, label: 'III · Extended' });
          planes.push({ list: sorted.slice(64),    z: -114, cols: 10, sx: 16.5, sy: 14.2, yOff: -1.0, label: 'IV · Rare' });
        }

        planes.forEach((pl, pIdx) => {
          if (!pl.list.length) return;
          appState.zonePlanes.push({ label: pl.label, z: pl.z, count: pl.list.length });
          const rows = Math.ceil(pl.list.length / pl.cols);
          const spanW = (Math.min(pl.cols, pl.list.length) * pl.sx) * 0.56;
          const botY = c.y - ((rows - 1) * 0.5) * pl.sy + pl.yOff - 8.5;
          // Subtle horizontal depth-plane architectural horizon hairline tinted by realm mineral pigment!
          guideVerts.push(c.x - spanW, botY, c.z + pl.z, c.x + spanW, botY, c.z + pl.z);
          pl.list.forEach((sr, q) => {
            const row = Math.floor(q / pl.cols);
            const col = q % pl.cols;
            const rowCount = Math.min(pl.cols, pl.list.length - row * pl.cols);
            const halfW = ((rowCount - 1) * pl.sx) * 0.5;
            // Half-cell horizontal stagger on odd planes so Plane II shines cleanly in the negative space of Plane I!
            const xPhase = (pIdx % 2 === 1) ? pl.sx * 0.48 : 0;
            const px = c.x - halfW + col * pl.sx + xPhase;
            const py = c.y + ((rows - 1) * 0.5 - row) * pl.sy + pl.yOff;
            const curveZ = Math.abs(px - c.x) * 0.08;
            sr.posZone.set(px, py, c.z + pl.z + curveZ);
            sr.targetPos = sr.posZone;
          });
        });
        zoneGuideMat.color.copy(fam.realmColor);
      } else if (mode === 'strokes') {
        const sorted = [...group].sort((a, b) => (a.strokes - b.strokes) || (b.words.length - a.words.length));
        const maxPerRow = sorted.length > 70 ? 15 : sorted.length > 36 ? 12 : 9;
        const numRows = Math.max(1, Math.ceil(sorted.length / maxPerRow));
        // Clamp total vertical height cleanly so top row NEVER crosses the top HUD bar (Mend #7!)
        const rowStepY = clamp(62 / Math.max(1, numRows), 11.5, 15.5);
        const colStepX = sorted.length > 70 ? 11.2 : 13.0;

        for (let r = 0; r < numRows; r++) {
          const slice = sorted.slice(r * maxPerRow, (r + 1) * maxPerRow);
          if (!slice.length) continue;
          const y = c.y - 3.5 + ((numRows - 1) * 0.5 - r) * rowStepY;
          const z = c.z + 24 - r * 10.5;
          const halfW = ((slice.length - 1) * colStepX) * 0.5;
          const sMin = slice[0].strokes, sMax = slice[slice.length - 1].strokes;
          appState.zoneLabels.push({
            pos: new THREE.Vector3(c.x - halfW - 14, y, z),
            text: sMin === sMax ? `${sMin}画` : `${sMin}–${sMax}画`,
            cls: 'zone-tier-label is-stroke',
          });
          slice.forEach((sr, q) => {
            sr.posZone.set(c.x - halfW + q * colStepX, y, z);
            sr.targetPos = sr.posZone;
          });
        }
      } else if (mode === 'sound') {
        // Gojūon Reading Index (読 Reading Scrolls — clearly distinct from 音 Phonetics!)
        const buckets = new Map();
        for (const sr of group) {
          const row = gojuonRow(sr.on[0] || sr.kun[0] || '');
          let arr = buckets.get(row);
          if (!arr) { arr = []; buckets.set(row, arr); }
          arr.push(sr);
        }
        const maxPerSub = group.length > 75 ? 8 : 7;
        const subStepX = 11.8, colGap = 11.5, rowStepY = 11.2;
        const cols = GOJUON_ORDER.filter((k) => buckets.has(k)).map((k) => {
          const list = buckets.get(k).sort((a, b) => (b.words.length - a.words.length));
          const subCols = Math.max(1, Math.ceil(list.length / maxPerSub));
          return { key: k, list, subCols, width: (subCols - 1) * subStepX + 9.5 };
        });
        const totalW = cols.reduce((acc, col) => acc + col.width, 0) + Math.max(0, cols.length - 1) * colGap;
        let curX = c.x - totalW * 0.5;
        cols.forEach((col) => {
          const colCenterX = curX + col.width * 0.5;
          const normX = totalW > 0 ? (colCenterX - c.x) / (totalW * 0.5) : 0;
          const z = c.z + 24 - Math.abs(normX) * 24;
          const rowsUsed = Math.min(col.list.length, maxPerSub);
          const topY = c.y + ((maxPerSub - 1) * 0.5) * rowStepY - 3;
          const botY = topY - (rowsUsed - 1) * rowStepY;
          guideVerts.push(colCenterX, topY + 6.5, z - 1.5, colCenterX, botY - 5.5, z - 1.5);
          appState.zoneLabels.push({
            pos: new THREE.Vector3(colCenterX, topY + 10.2, z),
            text: `${col.key}行`,
            cls: 'zone-tier-label is-sound',
          });
          const subStart = colCenterX - ((col.subCols - 1) * subStepX) * 0.5;
          col.list.forEach((sr, q) => {
            sr.posZone.set(subStart + Math.floor(q / maxPerSub) * subStepX, topY - (q % maxPerSub) * rowStepY, z);
            sr.targetPos = sr.posZone;
          });
          curX += col.width + colGap;
        });
        zoneGuideMat.color.set('#6ca8a0');
      }

      zoneGuideGeo.setAttribute('position', new THREE.Float32BufferAttribute(guideVerts.length ? guideVerts : [0, 0, 0, 0, 0, 0], 3));
      zoneGuideGeo.computeBoundingSphere();

      clearZoneLabelEls();
      for (const zl of appState.zoneLabels) {
        const el = document.createElement('div');
        el.className = zl.cls;
        el.textContent = zl.text;
        overlayEl.appendChild(el);
        zoneLabelEls.push(el);
      }
      renderDepthFocusRail();
      appState.morphing = true;
    }

    function enterZone(constIdx, order = 'fractal', focusKi = -1) {
      const fam = constRecords[constIdx];
      if (!fam) return;
      dropSkyReturn();
      worldDoor?.supersede();
      if (signLift?.active || signLift?.inside) signLift.forget();
      fractal.close();
      stopLivingSentence(8000);
      clearTip();
      triggerSignFilaments(null);

      if (appState.activeZone < 0) {
        appState.preZoneCam = {
          pivot: camCtrl.state.pivot.clone(),
          dist: camCtrl.state.dist,
          yaw: camCtrl.state.yaw,
          pitch: camCtrl.state.pitch,
        };
      }
      if (appState.activeZone >= 0 && appState.activeZone !== constIdx) {
        for (const sr of (starsByConst[appState.activeZone] || [])) sr.targetPos = sr.posGalaxy;
      }

      params.order = 'galaxy';
      wrap.querySelectorAll('#order-seg .seg-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.order === 'galaxy');
      });

      appState.activeZone = constIdx;
      appState.zoneOrder = order;
      appState.zoneFocusKi = focusKi;
      appState.hoveredConstIdx = -1;
      layoutActiveZone(constIdx, order, focusKi);
      soundscape.playChime(constIdx, false);

      const wordCnt = appState.fractalSatellites.length;
      titleZone(fam, wordCnt);
      wrap.querySelectorAll('#zb-order-seg .zb-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.zorder === order);
      });
      zoneBarEl.classList.remove('is-hidden');
      proxCtaEl.classList.add('is-hidden');
      whisperEl.classList.add('is-fade');

      const firstPlaneZ = appState.zonePlanes[0]?.z ?? 28;
      const pivotTarget = order === 'common'
        ? new THREE.Vector3(fam.center.x, fam.center.y, fam.center.z + firstPlaneZ * 0.60)
        : new THREE.Vector3(fam.center.x, fam.center.y + 1.0, fam.center.z + 6.0);
      const zoneDist = zoneEye(order, fam);
      camCtrl.flyTo(pivotTarget, zoneDist, { yaw: 0.04, pitch: 0.02, durationMs: 780, lockMs: 680 });
      appState.targetFocalDist = order === 'common' ? 62 : zoneDist;
      renderCrumb();
    }

    function titleZone(fam, wordCnt) {
      zbTitleEl.innerHTML = `<span class="zb-seal">${escHtml(fam.displaySign)}</span>${inJa() ? '' : `<strong>${escHtml(fam.gloss)}</strong>`}<span>${escHtml(fam.nameJa || '')} · ${say(`${fam.n} kanji`, `漢字${fam.n}字`)}${wordCnt ? ` · ${say(`${wordCnt} words`, `言葉${wordCnt}`)}` : ''}</span>`;
    }

    function setZoneOrder(order) {
      if (appState.activeZone < 0) return;
      const fam = constRecords[appState.activeZone];
      appState.zoneOrder = order;
      layoutActiveZone(appState.activeZone, order, appState.zoneFocusKi);
      wrap.querySelectorAll('#zb-order-seg .zb-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.zorder === order);
      });
      if (fam) {
        const firstPlaneZ = appState.zonePlanes[0]?.z ?? 28;
        const pivotTarget = order === 'common'
          ? new THREE.Vector3(fam.center.x, fam.center.y, fam.center.z + firstPlaneZ * 0.60)
          : new THREE.Vector3(fam.center.x, fam.center.y + 1.0, fam.center.z + 6.0);
        const baseD = zoneEye(order, fam);
        const fitD = order === 'sound' ? Math.max(baseD * 1.24, 148) : baseD;
        camCtrl.flyTo(pivotTarget, fitD, { yaw: order === 'common' ? 0.03 : 0.04, pitch: 0.02, durationMs: 680, lockMs: 420 });
        appState.targetFocalDist = order === 'common' ? 62 : fitD;
      }
    }

    function exitZone(flyOut = true) {
      if (appState.activeZone >= 0) {
        for (const sr of (starsByConst[appState.activeZone] || [])) {
          sr.targetPos = params.order === 'sound' ? sr.posSound : params.order === 'depth' ? sr.posDepth : sr.posGalaxy;
        }
        appState.morphing = true;
      }
      appState.activeZone = -1;
      appState.zoneFocusKi = -1;
      appState.zoneLabels = [];
      appState.zonePlanes = [];
      appState.fractalSatellites = [];
      clearZoneLabelEls();
      clearSatWordEls();
      zoneBarEl.classList.add('is-hidden');
      depthRailEl.classList.add('is-hidden');
      if (flyOut) {
        if (appState.preZoneCam) {
          const prev = appState.preZoneCam;
          appState.preZoneCam = null;
          camCtrl.flyTo(prev.pivot, prev.dist, { yaw: prev.yaw, pitch: prev.pitch, durationMs: 920 });
        } else {
          flyAltitude('sky');
        }
      }
      renderCrumb();
    }

    // Bind Zone tether & auto-exit-on-zoom-out hooks now that appState & exitZone exist!
    getZoneConstraintHook = () => {
      if (appState.activeZone < 0) return null;
      const fam = constRecords[appState.activeZone];
      if (!fam) return null;
      return {
        center: fam.center,
        minDist: 28,
        maxDist: appState.zoneOrder === 'sound' ? 210 : 185,
        maxPan: 108,
      };
    };
    onZoneZoomOutHook = () => {
      if (appState.activeZone >= 0) exitZone(true);
    };

    function flyAltitude(tier) {
      dropSkyReturn();
      worldDoor?.supersede();
      if (signLift?.active || signLift?.inside) signLift.forget();
      fractal.close();
      stopLivingSentence(10000);
      if (appState.activeZone >= 0) exitZone(false);
      clearTip();
      const v = tier === 'street' ? VIEW_STREET
        : tier === 'lane' ? VIEW_LANE
        : tier === 'crossing' ? VIEW_CROSSING
        : tier === 'shrine' ? VIEW_SHRINE
        : tier === 'rooftops' ? VIEW_ROOFTOPS : VIEW_SKY;
      camCtrl.flyTo(v.pivot, v.dist, { yaw: v.yaw, pitch: v.pitch, durationMs: 1040 });
    }

    // The parked word owns the one lift that got us here. A camera gesture can
    // replace a flight, but the way back stays available until a different route wins.
    function dropSkyReturn() {
      if (!skyTrip) return;
      skyTrip = null;
      camCtrl.cancelFlight();
      stopLivingSentence(12000);
      signLift?.forget();
      renderCrumb();
    }

    function backToWord(next = null) {
      const trip = skyTrip;
      if (!trip || destroyed || opt.paused?.()) return false;
      const leg = ++trip.leg;
      stopLivingSentence(12000);
      camCtrl.flyTo(trip.eye.pivot, trip.eye.dist, {
        yaw: trip.eye.yaw, pitch: trip.eye.pitch, durationMs: 620,
        onArrive() {
          if (destroyed || skyTrip !== trip || leg !== trip.leg || opt.paused?.()) return;
          skyTrip = null;
          if (!trip.resume(next)) { signLift?.forget(); renderCrumb(); }
        },
      });
      return true;
    }

    function followWordIntoSky(wi, selected = 0) {
      if (destroyed || opt.paused?.() || skyTrip) return false;
      const route = wordFlight(wi, selected, { wordRows, sentByWord, sentences, starRecords, kanjiByChar, hideWordSet });
      if (!route) return false;
      const points = route.stars.map(k => starRecords[k]?.pos);
      if (points.some(p => !p?.isVector3)) return false;
      const centroid = points.reduce((p, v) => p.add(v), new THREE.Vector3()).divideScalar(points.length);
      // Bound only the verified word, so an incidental kanji at the far side
      // of the sentence cannot pull the camera away from the lifted letter.
      const angle = THREE.MathUtils.degToRad(camera.fov / 2);
      const half = Math.atan(Math.tan(angle) * Math.min(0.60, 0.80 * camera.aspect));
      const radius = Math.max(...points.map(p => p.distanceTo(centroid)));
      const fit = Math.min(1050, Math.max(168, radius / Math.sin(half)));

      if (signLift?.inside && appState.activeZone < 0) {
        const { pivot, dist, yaw, pitch } = camCtrl.state;
        const eye = { pivot: pivot.clone(), dist, yaw, pitch };
        const resume = fractal.parkWord(wi);
        if (!resume) return false;
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'crumb-btn is-root is-current';
        back.dataset.crumb = 'return-word';
        back.textContent = '↶ ' + route.text;
        skyTrip = { route, resume, eye, back, leg: 0 };
        renderCrumb();
        back.focus({ preventScroll: true });
      } else {
        // Existing non-lift entry points keep their normal close semantics.
        fractal.close();
        worldDoor?.supersede();
        if (appState.activeZone >= 0) exitZone(false);
      }
      // Only the exact sign that supplied the ink can light a route from the street.
      const source = skyTrip && signLift.source;
      if (source?.kind === 'w' && source.id === wi && source.text === route.text &&
          source.reading === wordRows[wi][1]) triggerSignFilaments(source, 4200);
      const trip = skyTrip, leg = trip?.leg;
      let pose = null;
      if (trip && route.sentence) {
        const word = carriedWord(route, {wordRows,starRecords,kanjiByChar,hideWordSet});
        if (word) {
          const {w,h} = getHostSize();
          pose = fitWord(word.points.map(p=>p.pos), {w,h,foot:S.foot || 0,fov:camera.fov});
          if (pose) trip.word = word;
        }
      }
      const end = pose ? new THREE.Vector3(pose.pivot.x,pose.pivot.y,pose.pivot.z) : centroid;
      soundscape.playChime(wi, true);
      camCtrl.flyTo(end, pose?.dist ?? fit, {
        yaw: pose?.yaw ?? 0.24, pitch: pose?.pitch ?? 0.12, durationMs: 1120,
        onArrive() {
          if (destroyed || opt.paused?.() || document.hidden || skyTrip !== trip || leg !== trip?.leg) return;
          if (route.sentence && !fractal.isOpen()) startLivingSentence(route.sentence);
        },
      });
      return true;
    }

    altRailEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-alt]');
      if (b) flyAltitude(b.dataset.alt);
    }, { signal: sig });

    $('#zb-order-seg').addEventListener('click', (e) => {
      const b = e.target.closest('[data-zorder]');
      if (b) setZoneOrder(b.dataset.zorder);
    }, { signal: sig });
    $('#zb-part-btn').addEventListener('click', () => {
      const fam = constRecords[appState.activeZone];
      if (!fam) return;
      const pi = partIdxByChar.get(fam.key);
      if (pi != null) fractal.open('p', pi);
    }, { signal: sig });
    $('#zb-exit-btn').addEventListener('click', () => exitZone(true), { signal: sig });
    proxCtaEl.addEventListener('click', () => {
      if (appState.proxConstIdx >= 0) enterZone(appState.proxConstIdx, 'fractal');
    }, { signal: sig });

    // === 5. RECURSIVE FRACTAL WORLD (KANJIVG STROKES + FOLLOW-TO-SKY + NATIVE BUNKI DOOR!) ===
    const placeName = (tier) => (tier === 'street' ? say('路 Kyoto street', '路 京都の通り')
      : tier === 'crossing' ? say('交 Crossing', '交 交差点')
      : tier === 'rooftops' ? say('階 Rooftops', '階 屋根の上') : say('宙 Night sky', '宙 夜空'));
    const famName = (f) => `${f.displaySign} ${inJa() ? (f.nameJa || '') : f.gloss}`.trim();
    function currentOriginLabel() {
      const home = signLift?.source;
      if (home?.text) return say('Street · ' + home.text, '路 ' + home.text);
      if (appState.activeZone >= 0) return famName(constRecords[appState.activeZone]);
      return placeName(appState.altitudeTier);
    }

    fractal = createFractalWorld({
      stageEl: $('#fractal-stage'),
      nodesEl: $('#fractal-nodes'),
      svgEl: $('#fractal-svg'),
      trailEl: $('#fractal-trail'),
      getHostSize,
      data: {
        starRecords, wordRows, wordsOf, parts, soundSeries, soundByKanji,
        readIn: corpus.readIn, staleReadings: corpus.staleReadings,
        partToKanji, radMasks, radGrid, semByWord, sentByWord, sentences,
        articles, grammarList, wordByText, kanjiByChar, nearData, ijiDokunData, hideWordSet,
      },
      callbacks: {
        say,
        isMounted: !isStandalone,
        receivingInk: ki => !prefersReducedMotion() && signLift?.inside && signLift.heldKi === ki,
        getOriginLabel: currentOriginLabel,
        isKanjiKnown: (ch) => knownKanjiSet.has(ch),
        canOpen: (t) => Boolean(opt.canOpen?.(t)),
        onOpenNative: (t) => openPage(t),
        onPhoneticPing: (seed) => soundscape.playChime(seed, true),
        onFollowToSky: (wi, selected) => followWordIntoSky(wi, selected),
        onToggleKnownChars(chars) {
          if (!isStandalone) return false;
          const allKnown = chars.every((c) => knownKanjiSet.has(c));
          for (const c of chars) {
            if (allKnown) knownKanjiSet.delete(c);
            else knownKanjiSet.add(c);
          }
          syncMasteryVisuals(true);
          soundscape.playChime(allKnown ? 1 : 6, !allKnown);
          return !allKnown;
        },
        onSpeak: (e, target) => skyVoice.listen(e, e.currentTarget, target),
        onFlyToKanjiStar(ki) {
          const sr = starRecords[ki];
          if (!sr) return;
          exitZone(false);
          appState.hoveredKi = ki;
          camCtrl.flyTo(sr.pos, 32, { yaw: 0.14, pitch: 0.04, durationMs: 1020 });
        },
        onFlyToKanji(ki) {
          const sr = starRecords[ki];
          if (sr) enterZone(sr.constIdx, appState.zoneOrder || 'fractal', ki);
        },
        onStateChange(cur) {
          skyVoice.retire();
          if (cur && skyTrip) dropSkyReturn();
          clearTip();
          if (cur) stopLivingSentence(12000);
          altRailEl.classList.toggle('is-dim', Boolean(cur));
          zoneBarEl.classList.toggle('is-hidden', Boolean(cur) || appState.activeZone < 0);
          depthRailEl.classList.toggle('is-hidden', Boolean(cur) || appState.activeZone < 0 || appState.zoneOrder !== 'common');
          proxCtaEl.classList.add('is-hidden');
          whisperEl.classList.toggle('is-fade', Boolean(cur) || appState.hasInteracted || appState.activeZone >= 0);
          if (cur) soundscape.playChime(cur.id, cur.kind === 'w');
          if (cur?.kind === 'k') appState.focusedKi = cur.id;
          else if (cur?.kind === 'w') {
            const k0 = wordRows[cur.id]?.[4]?.[0];
            appState.focusedKi = k0 != null ? k0 : -1;
          } else appState.focusedKi = -1;
          renderCrumb();
        },
        onBeforeClose(cur, row) {
          if (signLift?.inside) signLift.prepareHome(cur, row);
        },
        onClose() {
          appState.focusedKi = -1;
          altRailEl.classList.remove('is-dim');
          zoneBarEl.classList.toggle('is-hidden', appState.activeZone < 0);
          renderDepthFocusRail();
          renderCrumb();
          if (signLift?.inside) signLift.home();
          worldDoor?.close();
        },
      },
    });

    function setLens(lens) {
      params.lens = lens;
      wrap.querySelectorAll('#lens-seg .seg-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.lens === lens);
      });
    }
    $('#lens-seg')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lens]');
      if (b) setLens(b.dataset.lens);
    }, { signal: sig });

    const btnReadings = $('#btn-readings');
    function toggleReadings(force) {
      appState.showStreetReadings = typeof force === 'boolean' ? force : !appState.showStreetReadings;
      btnReadings?.classList.toggle('is-active', appState.showStreetReadings);
      if (!appState.showStreetReadings) clearStreetReadings();
    }
    btnReadings?.addEventListener('click', () => toggleReadings(), { signal: sig });

    const btnAudio = $('#btn-audio');
    btnAudio?.addEventListener('click', () => {
      const on = soundscape.toggle();
      btnAudio.classList.toggle('is-active', on);
      btnAudio.textContent = soundWord();
      btnAudio.setAttribute('aria-pressed', String(Boolean(on)));
    }, { signal: sig });
    const soundWord = () => (btnAudio.classList.contains('is-active') ? say('♪ Sound on', '♪ 音あり') : say('♪ Sound', '♪ 音'));

    // Unified dominant-family rule (Mend #5: top crumb, proximity prompt & window ALWAYS agree!)
    const _domProj = new THREE.Vector3();
    function findDominantViewFamily() {
      let best = null;
      let bestScore = -Infinity;
      for (const c of constRecords) {
        const d = camera.position.distanceTo(c.center);
        if (d < 12 || d > 980) continue;
        _domProj.copy(c.center).project(camera);
        if (_domProj.z < -1 || _domProj.z > 1) continue;
        if (Math.abs(_domProj.x) > 0.92 || Math.abs(_domProj.y) > 0.88) continue;
        const centerProx = Math.max(0.05, 1.0 - Math.hypot(_domProj.x, _domProj.y) * 0.85);
        const score = (centerProx * (1.0 + (c.isMajor ? 0.55 : 0) + Math.sqrt(c.n) * 0.08)) / Math.max(45, d);
        if (score > bestScore) { bestScore = score; best = c; }
      }
      return best;
    }

    function renderCrumb(overrideFam = undefined) {
      if (skyTrip) {
        const { back, route } = skyTrip;
        back.setAttribute('aria-label', say('Back to ' + route.text, route.text + 'に戻る'));
        if (crumbEl.firstChild !== back) crumbEl.replaceChildren(back);
        wrap.dataset.at = '';
        edgesStale = true;
        return;
      }
      const tier = appState.altitudeTier;
      const rootLabel = placeName(tier);
      const isTopVista = !fractal.isOpen() && appState.activeZone < 0;
      const partsHtml = [`<button type="button" class="crumb-btn is-root${isTopVista ? ' is-current' : ''}" data-crumb="root">${rootLabel}</button>`];

      if (tier === 'sky' && isTopVista) {
        const fam = overrideFam !== undefined ? overrideFam : findDominantViewFamily();
        if (fam && camCtrl.state.dist < 520) {
          partsHtml.push(`<span class="crumb-sep">›</span><button type="button" class="crumb-btn" data-crumb="family" data-id="${fam.i}">${escHtml(famName(fam))}</button>`);
        }
      } else if (appState.activeZone >= 0) {
        const fam = constRecords[appState.activeZone];
        partsHtml.push(`<span class="crumb-sep">›</span><button type="button" class="crumb-btn${!fractal.isOpen() ? ' is-current' : ''}" data-crumb="family" data-id="${fam.i}">${escHtml(famName(fam))}</button>`);
      }

      const cur = fractal.getCurrent();
      if (cur) {
        const lbl = cur.kind === 'w' ? wordRows[cur.id]?.[0]
          : cur.kind === 'k' ? `${starRecords[cur.id]?.ch} ${inJa() ? '' : starRecords[cur.id]?.meaning}`
          : cur.kind === 'p' ? `${parts[cur.id]?.[0]} ${inJa() ? noLatin(parts[cur.id]?.[1]) : (parts[cur.id]?.[2] || '')}`
          : grammarList[cur.id]?.p;
        partsHtml.push(`<span class="crumb-sep">›</span><span class="crumb-btn is-current">${escHtml(lbl)}</span>`);
      }
      crumbEl.innerHTML = partsHtml.join('');
      // where he is, for the styles: a family and a kanji's world have rows of their own on a phone
      wrap.dataset.at = cur ? 'world' : appState.activeZone >= 0 ? 'family' : '';
      edgesStale = true;
    }

    relabel = () => {
      renderCrumb();
      if (btnAudio) btnAudio.textContent = soundWord();
      if (btnStrollEl) btnStrollEl.textContent = strollWord(camCtrl.state.strolling);
      appState.proxConstIdx = -1;
      // what already stands on the glass is written again in the new language
      for (const set of [constNodes, realmNodes]) { for (const el of set.values()) el.remove(); set.clear(); }
      clearStreetReadings();
      for (const item of satWordEls) { item.el.innerHTML = satWordHtml(item.sat); item.el._size = null; }
      if (appState.activeZone >= 0) titleZone(constRecords[appState.activeZone], appState.fractalSatellites.length);
      renderDepthFocusRail();
      if (livingState.active) stopLivingSentence(6000);
      fractal.refresh();
    };

    crumbEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-crumb]');
      if (!b) return;
      if (b.dataset.crumb === 'return-word') {
        if (b === skyTrip?.back) {
          e.preventDefault();
          e.stopPropagation();
          backToWord();
        }
        return;
      }
      fractal.close();
      if (b.dataset.crumb === 'root') flyAltitude(appState.altitudeTier === 'street' ? 'sky' : 'street');
      else if (b.dataset.crumb === 'family') enterZone(Number(b.dataset.id), appState.zoneOrder);
    }, { signal: sig });

    // === 6. SKY ARRANGEMENT MORPHING ===
    function setOrder(order) {
      dropSkyReturn();
      params.order = order;
      fractal.close();
      stopLivingSentence(10000);
      exitZone(false);
      for (const r of starRecords) {
        r.targetPos = order === 'sound' ? r.posSound : order === 'depth' ? r.posDepth : r.posGalaxy;
      }
      appState.morphing = true;
      wrap.querySelectorAll('#order-seg .seg-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.order === order);
      });
      if (order === 'depth') {
        camCtrl.flyTo(new THREE.Vector3(SKY_ORIGIN.x, SKY_ORIGIN.y, SKY_ORIGIN.z - 25), 145, { yaw: 0, pitch: 0.04, durationMs: 950 });
      } else if (order === 'sound') {
        camCtrl.flyTo(SKY_ORIGIN, 230, { yaw: 0.18, pitch: 0.16, durationMs: 950 });
      } else {
        flyAltitude('sky');
      }
    }

    $('#order-seg')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-order]');
      if (b) setOrder(b.dataset.order);
    }, { signal: sig });
    $('#btn-grammar')?.addEventListener('click', () => {
      if (fractal.getCurrent()?.kind === 'g') { fractal.close(); return; }
      fractal.open('g', 0);
    }, { signal: sig });

    // === 7. UNIVERSAL 5-ENTITY SEARCH (with Truth-Round familyTitle aliases!) ===
    const searchInput = $('#search-input');
    const searchDrop = $('#search-drop');
    let searchHits = [];

    function runSearch(rawQ) {
      const q = rawQ.trim().toLowerCase();
      if (!q) { searchDrop.classList.add('is-hidden'); searchHits = []; return; }
      const out = [];

      for (const c of constRecords) {
        if (c.key === q || c.carryForm === q || c.displaySign.includes(q) ||
            c.gloss.toLowerCase().includes(q) || (c.nameJa && c.nameJa.includes(q))) {
          out.push({
            kind: 'zone', score: (c.key === q || c.carryForm === q || c.gloss.toLowerCase() === q) ? 0.1 : 1.2,
            id: c.i, title: c.displaySign, rd: c.nameJa || '', mean: `${c.gloss} (${c.n} kanji)`, badge: 'Depth Corridor',
          });
        }
        if (out.length >= 8) break;
      }
      for (let wi = 0; wi < wordRows.length; wi++) {
        const [w, rd, m, jlpt] = wordRows[wi];
        if (w === q || w.includes(q) || rd.includes(q) || String(m).toLowerCase().includes(q)) {
          out.push({
            kind: 'w', score: w === q ? 0 : (String(m).toLowerCase().startsWith(q) ? 1.5 : 3.5),
            id: wi, title: w, rd, mean: String(m).split(',')[0], badge: jlpt ? `Word · N${jlpt}` : 'Word',
          });
        }
        if (out.length >= 26) break;
      }
      for (const r of starRecords) {
        if (r.ch === q || r.meaning.toLowerCase().includes(q) ||
            r.on.some((x) => x.toLowerCase().includes(q)) ||
            r.kun.some((x) => x.replace(/\./g, '').toLowerCase().includes(q))) {
          out.push({
            kind: 'k', score: r.ch === q ? 0.2 : (r.meaning.toLowerCase().startsWith(q) ? 1.8 : 3.8),
            id: r.ki, title: r.ch, rd: r.on[0] || r.kun[0]?.replace(/\./g, '') || '', mean: r.meaning, badge: 'Kanji',
          });
        }
        if (out.length >= 42) break;
      }
      for (const g of grammarList) {
        if (g.p.includes(q) || g.mEn.toLowerCase().includes(q) || g.mJa.includes(q)) {
          out.push({
            kind: 'g', score: g.p.includes(q) ? 0.5 : 2.2,
            id: g.idx, title: g.p, rd: g.lv, mean: g.mEn, badge: 'Particle',
          });
        }
        if (out.length >= 52) break;
      }
      for (let pi = 0; pi < parts.length; pi++) {
        const p = parts[pi];
        if (p[0] === q || (p[2] && p[2].toLowerCase().includes(q)) || (p[1] && p[1].includes(q))) {
          out.push({
            kind: 'p', score: p[0] === q ? 0.4 : 2.8,
            id: pi, title: p[0], rd: p[1] || '', mean: p[2] || 'radical', badge: `Radical · ${(partToKanji[pi] || []).length}`,
          });
        }
        if (out.length >= 60) break;
      }

      out.sort((a, b) => a.score - b.score);
      searchHits = out.slice(0, 14);
      const glyphCls = { w: ' is-word', k: '', p: ' is-part', zone: ' is-part', g: ' is-gram' };
      searchDrop.innerHTML = searchHits.length
        ? searchHits.map((h, i) => `
            <button type="button" class="search-row" data-hit="${i}">
              <div class="search-row-l">
                <span class="search-glyph${glyphCls[h.kind] || ''}">${escHtml(h.title)}</span>
                <span class="search-rd">${escHtml(h.rd)}</span>
                <span class="search-mean">${escHtml(h.mean)}</span>
              </div>
              <span class="search-badge">${escHtml(h.badge)}</span>
            </button>
          `).join('')
        : `<div style="padding:10px;font-size:12px;color:rgba(246,242,232,0.5)">No matches for “${escHtml(rawQ)}”</div>`;
      searchDrop.classList.remove('is-hidden');
    }

    function applySearchHit(h) {
      if (!h) return;
      searchDrop.classList.add('is-hidden');
      searchInput.blur();
      if (h.kind === 'zone') enterZone(h.id, 'fractal');
      else fractal.open(h.kind, h.id);
    }
    searchInput?.addEventListener('input', () => runSearch(searchInput.value), { signal: sig });
    searchInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && searchHits.length) { e.preventDefault(); applySearchHit(searchHits[0]); }
      else if (e.key === 'Escape') { searchDrop.classList.add('is-hidden'); searchInput.blur(); }
    }, { signal: sig });
    searchDrop?.addEventListener('click', (e) => {
      const row = e.target.closest('[data-hit]');
      if (row) applySearchHit(searchHits[Number(row.dataset.hit)]);
    }, { signal: sig });

    // === 8. ATMOSPHERE & OPTICS STUDIO (standalone only -> zero Tweakpane weight when mounted in Bunki!) ===
    const paneHost = $('#tweakpane-host');
    const btnTune = $('#btn-tune');
    let toggleTune = () => {};
    if (isStandalone && paneHost && opt.Pane) {
      studioPane = new opt.Pane({ container: paneHost, title: 'Atmosphere & Optics' });
      const fCam = studioPane.addFolder({ title: 'Flight & Camera' });
      fCam.addBinding(params, 'panSpeed', { min: 0.3, max: 2.5, step: 0.05, label: 'Glide Speed' });
      fCam.addBinding(params, 'orbitSpeed', { min: 0.3, max: 2.2, step: 0.05, label: 'Look Speed' });
      fCam.addBinding(params, 'zoomSpeed', { min: 0.4, max: 2.4, step: 0.05, label: 'Flight Speed' });
      fCam.addBinding(params, 'ambientDrift', { label: 'Gentle Drift' }).on('change', (ev) => {
        camCtrl.state.ambientDrift = ev.value;
      });
      const fOpt = studioPane.addFolder({ title: 'Optics & Mist' });
      fOpt.addBinding(params, 'bloomStrength', { min: 0.0, max: 0.8, step: 0.02, label: 'Neon & Star Bloom' });
      fOpt.addBinding(params, 'nebulaIntensity', { min: 0.0, max: 1.5, step: 0.05, label: 'Night Mist' });
      fOpt.addBinding(params, 'kanjiScale', { min: 1.2, max: 3.6, step: 0.05, label: 'Kanji Scale' });
      fOpt.addBinding(params, 'threadOpacity', { min: 0.0, max: 0.65, step: 0.02, label: 'Starlight Threads' });
      fOpt.addBinding(params, 'goldGlow', { min: 0.6, max: 2.0, step: 0.05, label: 'Warmth' });

      toggleTune = (force) => {
        const show = typeof force === 'boolean' ? force : paneHost.classList.contains('is-hidden');
        paneHost.classList.toggle('is-hidden', !show);
        btnTune?.classList.toggle('is-active', show);
      };
      btnTune?.addEventListener('click', () => toggleTune(), { signal: sig });
      if (new URLSearchParams(location.search).has('tune')) toggleTune(true);
    } else if (btnTune) {
      btnTune.style.display = 'none';
    }

    // === 9. TRUE 3D RAYCAST SIGN PICKING + FOCAL-GATED KANJI PICKING + ANIMATED RISING-WORD PICKING! ===
    const projVec = new THREE.Vector3();
    const _risingTmp = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const ndcPtr = new THREE.Vector2();
    const rayTargets = [...city.signMeshes, ...city.occluderMeshes];
    let currentTimeSec = 0;

    const liftPicker = createLiftPicker({camera, targets: rayTargets, signs: city.signTargets, stars: starRecords, kanjiByChar, rect: getHostRect});
    signLift = attachSignLift({
      canvas,
      stage: wrap,
      camera,
      scene,
      neighbors: [kanjiMesh, wordMesh, wmMesh],
      control: camCtrl,
      button: $('#btn-sign-lift'),
      rect: getHostRect,
      pick: liftPicker.pick,
      choose: liftPicker.choose,
      reduced: prefersReducedMotion,
      say,
      ready: () => !destroyed && S.ready && !opt.paused?.() && !fractal.isOpen() && appState.activeZone < 0 && camera.position.y < 28 && params.order === 'galaxy',
      open(ki) {
        if (destroyed || opt.paused?.() || !starRecords[ki]) return false;
        clearTip();
        stopLivingSentence(12000);
        fractal.open('k', ki);
        const cur = fractal.getCurrent();
        return Boolean(cur && cur.kind === 'k' && cur.id === ki);
      },
    });

    worldDoor = createWorldDoor({
      ready: () => S.ready && !destroyed && Boolean(api.ok),
      wordRows,
      starRecords,
      kanjiByChar,
      hideWordSet,
      open(kind, id) {
        if (destroyed) return false;
        dropSkyReturn();
        camCtrl.holdHere();
        signLift?.forget();
        clearTip();
        stopLivingSentence(12000);
        fractal.open(kind, id);
        const cur = fractal.getCurrent();
        return Boolean(cur && cur.kind === kind && cur.id === id);
      },
    });

    function pickTargetAt(clientX, clientY, noItems = false) {   // HAND MENDS: noItems asks what would be lit here if no word or grammar item were (the pinch's own question)
      const rect = getHostRect();
      const W = rect.width;
      const H = rect.height;
      const lx = clientX - rect.left;
      const ly = clientY - rect.top;
      const inZone = appState.activeZone >= 0;

      // 1) 3D Raycast against street sign meshes, building occluders & wet ishidatami street (Click-to-Walk!)
      if (!inZone && camera.position.y < 145) {
        ndcPtr.set((lx / W) * 2 - 1, -(ly / H) * 2 + 1);
        raycaster.setFromCamera(ndcPtr, camera);
        const hits = raycaster.intersectObjects(rayTargets, false);
        if (hits.length > 0) {
          const first = hits[0];
          const sg = first.object.userData?.signTarget;
          if (sg && first.distance < 210) {
            projVec.copy(sg.pos).project(camera);
            return {
              kind: sg.kind, id: sg.id, sign: sg,
              sx: (projVec.x * 0.5 + 0.5) * W,
              sy: (-projVec.y * 0.5 + 0.5) * H,
              camD: first.distance,
            };
          }
          if (!sg && first.distance < 95) return null;
        }
        // Click-to-Walk on wet Kyoto ishidatami flagstones & crossing!
        if (camera.position.y < 24 && city.streetMesh) {
          const stHits = raycaster.intersectObject(city.streetMesh, false);
          if (stHits.length > 0) {
            const sh = stHits[0];
            const p = sh.point;
            const inAlleyCorridor = Math.abs(p.x) < 3.4 && p.z < 26 && p.z > -106;
            const inCrossing = Math.abs(p.x) < 28 && p.z <= -40 && p.z >= -68;
            if (sh.distance > 4.0 && sh.distance < 72 && (inAlleyCorridor || inCrossing)) {
              return { kind: 'street', point: p.clone(), sx: lx, sy: ly, camD: sh.distance };
            }
          }
        }
      }

      // 2) Focal-plane-gated kanji picking (dissolved foreground ghosts in Plane I NEVER intercept Plane II clicks!)
      let best = null;
      let bestScore = Infinity;
      const focalPx = (H * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const starList = inZone ? (starsByConst[appState.activeZone] || []) : starRecords;

      if (inZone || camera.position.y > 55 || camCtrl.state.dist < 320) {
        for (const r of starList) {
          const camD = camera.position.distanceTo(r.pos);
          if (camD < 6 || camD > 460) continue;
          // Inside a Depth Corridor, ignore dissolved ghosts sitting in front of the active focal plane!
          if (inZone && appState.zoneOrder === 'common' && (appState.focalDist - camD) > 15) continue;
          projVec.copy(r.pos).project(camera);
          if (projVec.z < -1 || projVec.z > 1) continue;
          const sx = (projVec.x * 0.5 + 0.5) * W;
          const sy = (-projVec.y * 0.5 + 0.5) * H;
          if (inZone && (sy < edgesKept.top || (W <= 820 && sy > H - edgesKept.foot - 40))) continue;   // faded out under the rows
          const visR = clamp(((r.baseScale * params.kanjiScale) / camD) * focalPx * 0.68, 18, 56);
          const d2 = (sx - lx) ** 2 + (sy - ly) ** 2;
          if (d2 <= visR * visR) {
            const focusPen = inZone ? Math.abs(camD - appState.focalDist) / 90 : (camD / 460);
            const score = (d2 / (visR * visR)) * 0.42 + focusPen;
            if (score < bestScore) {
              bestScore = score;
              best = { kind: 'k', id: r.ki, sx, sy, camD };
            }
          }
        }
      }

      // 3) Animated Rising Rooftop Words + Constellation Words + Grammar
      if (!best && !noItems && !(inZone && (appState.zoneOrder === 'fractal' || appState.zoneOrder === 'constellation'))) {
        let bestWScore = 34 * 34;
        for (let i = 0; i < wordAtlas.count; i++) {
          const fw = floatingWords[i];
          if (fw.kind === 2 || wShow[i] < 0.3) continue;   // (a word that stands back cannot be touched)
          if (inZone && fw.constIdx !== appState.activeZone) continue;

          const worldP = (fw.constIdx === -2 && fw.basePos)
            ? evalRisingWordPos(fw.basePos, currentTimeSec, _risingTmp)
            : fw.pos;

          const camD = camera.position.distanceTo(worldP);
          const maxD = fw.kind === 3 ? 620 : params.wordRange * 1.25;
          if (camD < 5 || camD > maxD) continue;
          if (inZone && appState.zoneOrder === 'common' && (appState.focalDist - camD) > 14) continue;
          projVec.copy(worldP).applyMatrix4(camera.matrixWorldInverse);
          const deep = -projVec.z;
          const half = fw.scaleH * wordAtlas.aspect * 0.5 * (fw.constIdx === -2 ? Math.min(1, (deep * 0.048) / fw.scaleH) : 1);
          if (!inZone && deep > 0 && camera.projectionMatrix.elements[0] * (projVec.x - half) / deep < -0.98) continue;   // (cut by the left edge: it is not shown)
          projVec.applyMatrix4(camera.projectionMatrix);
          if (projVec.z < -1 || projVec.z > 1) continue;
          const sx = (projVec.x * 0.5 + 0.5) * W;
          const sy = (-projVec.y * 0.5 + 0.5) * H;
          const d2 = (sx - lx) ** 2 + (sy - ly) ** 2;
          if (d2 < bestWScore) {
            bestWScore = d2;
            best = fw.kind === 3
              ? { kind: 'g', id: fw.gi, fw, sx, sy, camD }
              : { kind: 'w', id: fw.wi, fw, sx, sy, camD };
          }
        }
      }

      // 4) V12 UNIVERSAL SKY-PARTICLE MAGNETIC SNAPPING (works at ANY sky distance — d = 150..1650!)
      //    Click on or near ANY star particle or constellation -> zoom straight into its Fractal Galaxy + related words!
      if (!best && !inZone && camera.position.y > 48 && params.order === 'galaxy') {
        const snapR = 88;
        let bestConstIdx = -1;
        let bestKi = -1;
        let bestMetric = snapR;
        let bestSx = lx;
        let bestSy = ly;
        let bestCamD = 800;

        // First scan actual star particles so clicking near ANY glowing star snaps accurately to THAT star's constellation!
        for (let i = 0; i < starRecords.length; i++) {
          const r = starRecords[i];
          const camD = camera.position.distanceTo(r.pos);
          if (camD < 14 || camD > 1850) continue;
          projVec.copy(r.pos).project(camera);
          if (projVec.z < -1 || projVec.z > 1) continue;
          const sx = (projVec.x * 0.5 + 0.5) * W;
          const sy = (-projVec.y * 0.5 + 0.5) * H;
          if (sx < -24 || sx > W + 24 || sy < -24 || sy > H + 24) continue;
          const dPx = Math.hypot(sx - lx, sy - ly);
          if (dPx > snapR) continue;
          const cRec = constRecords[r.constIdx];
          const weight = cRec?.isMajor ? 0.86 : 1.0;
          const metric = dPx * weight + (camD * 0.008);
          if (metric < bestMetric) {
            bestMetric = metric;
            bestConstIdx = r.constIdx;
            bestKi = r.ki;
            bestSx = sx;
            bestSy = sy;
            bestCamD = camD;
          }
        }

        // Also check constellation hearts (in case pointer rests cleanly inside the luminous figure)
        for (let ci = 0; ci < constRecords.length; ci++) {
          const c = constRecords[ci];
          const camD = camera.position.distanceTo(c.center);
          if (camD < 20 || camD > 1850) continue;
          projVec.copy(c.center).project(camera);
          if (projVec.z < -1 || projVec.z > 1) continue;
          const sx = (projVec.x * 0.5 + 0.5) * W;
          const sy = (-projVec.y * 0.5 + 0.5) * H;
          const dPx = Math.hypot(sx - lx, sy - ly);
          if (dPx > snapR * 1.05) continue;
          const metric = dPx * (c.isMajor ? 0.80 : 0.96);
          if (metric < bestMetric) {
            bestMetric = metric;
            bestConstIdx = c.i;
            bestKi = -1;
            bestSx = sx;
            bestSy = sy;
            bestCamD = camD;
          }
        }

        if (bestConstIdx >= 0) {
          best = { kind: 'const', id: bestConstIdx, nearKi: bestKi, sx: bestSx, sy: bestSy, camD: bestCamD };
        }
      }

      return best;
    }

    let pendingPtr = null;
    wrap.addEventListener('pointermove', (e) => {
      if (camCtrl.state.dragging || fractal.isOpen()) return;
      if (e.target?.closest?.('.hud-top, .alt-rail, .zone-bar, .city-nav-dock, .depth-focus-rail, .hud-dock, .tp-host, .living-sentence-bar')) {
        return;
      }
      pendingPtr = { x: e.clientX, y: e.clientY };
    }, { signal: sig });
    wrap.addEventListener('pointerleave', () => {
      pendingPtr = null;
      appState.hoveredKi = -1;
      appState.hoveredConstIdx = -1;
      canvas.classList.remove('is-pointer');
      clearTip();
    }, { signal: sig });

    function processHoverPick() {
      if (!pendingPtr || camCtrl.state.dragging || fractal.isOpen()) return;
      const { x, y } = pendingPtr;
      pendingPtr = null;

      const hit = pickTargetAt(x, y);
      const inZone = appState.activeZone >= 0;
      appState.hoveredKi = hit?.kind === 'k' ? hit.id : (hit?.kind === 'const' && hit.nearKi >= 0 ? hit.nearKi : -1);
      appState.hoveredConstIdx = hit?.kind === 'const'
        ? hit.id
        : (hit?.kind === 'k' && !inZone ? starRecords[hit.id].constIdx : -1);
      canvas.classList.toggle('is-pointer', Boolean(hit));

      if (hit?.sign) triggerSignFilaments(hit.sign, 0);
      else triggerSignFilaments(null);

      // Magnetic golden reticle for sky particles & kanji stars!
      if (hit && (hit.kind === 'const' || hit.kind === 'k')) {
        starReticleEl.style.left = `${hit.sx.toFixed(1)}px`;
        starReticleEl.style.top = `${hit.sy.toFixed(1)}px`;
        starReticleEl.classList.remove('is-hidden');
      } else {
        starReticleEl.classList.add('is-hidden');
      }

      if (hit && hit.kind !== 'street') {
        if (!tipNode) {
          tipNode = document.createElement('div');
          tipNode.className = 'star-tip';
          overlayEl.appendChild(tipNode);
        }
        if (hit.sign) {
          const sg = hit.sign;
          tipNode.innerHTML = `
            <div class="star-tip-top">
              <span class="star-tip-ch" style="color:var(--gold-bright)">${escHtml(sg.text)}</span>
              <span class="star-tip-m">${escHtml(sg.reading)}</span>
            </div>
            ${inJa() ? '' : `<div class="star-tip-sub">${escHtml(sg.meaning)}</div>`}
          `;
        } else if (hit.kind === 'const') {
          const fam = constRecords[hit.id];
          const nearSr = hit.nearKi >= 0 ? starRecords[hit.nearKi] : null;
          const samples = (starsByConst[hit.id] || []).slice(0, 4).map((s) => s.ch).join('・');
          const headCh = nearSr ? `${nearSr.ch}` : fam.displaySign;
          const headMean = inJa() ? (nearSr ? famName(fam) : (fam.nameJa || ''))
            : nearSr ? `${nearSr.meaning} · ${fam.displaySign} ${fam.gloss}` : `${fam.gloss}${fam.nameJa ? ` (${fam.nameJa})` : ''}`;
          tipNode.innerHTML = `
            <div class="star-tip-top">
              <span class="star-tip-ch" style="color:var(--gold-bright)">${escHtml(headCh)}</span>
              <span class="star-tip-m">${escHtml(headMean)}</span>
            </div>
            <div class="star-tip-sub">${escHtml(samples)} · ${say(`${fam.n} kanji · click to go in`, `漢字${fam.n}字 · クリックで中へ`)}</div>
          `;
        } else if (hit.kind === 'k') {
          const sr = starRecords[hit.id];
          const fam = constRecords[sr.constIdx];
          const willZoomGalaxy = !inZone && camCtrl.state.dist > 150;
          tipNode.innerHTML = `
            <div class="star-tip-top">
              <span class="star-tip-ch">${escHtml(sr.ch)}</span>
              <span class="star-tip-m">${escHtml(inJa() ? (sr.kun[0]?.replace(/\./g, '') || '') : sr.meaning)}</span>
            </div>
            <div class="star-tip-sub">${escHtml(sr.on[0] || sr.kun[0]?.replace(/\./g, '') || '')} · ${sr.strokes}画 · ${say(`${sr.words.length} words`, `言葉${sr.words.length}`)}${willZoomGalaxy && fam ? say(` · click for ${escHtml(fam.displaySign)}`, ` · クリックで${escHtml(fam.displaySign)}の仲間へ`) : ''}</div>
          `;
        } else if (hit.kind === 'w') {
          const fw = hit.fw;
          tipNode.innerHTML = `
            <div class="star-tip-top">
              <span class="star-tip-ch" style="color:var(--gold-bright)">${escHtml(fw.text)}</span>
              <span class="star-tip-m">${escHtml(fw.reading)}</span>
            </div>
            ${inJa() ? '' : `<div class="star-tip-sub">${escHtml(String(fw.meaning).split(',')[0])}</div>`}
          `;
        } else if (hit.kind === 'g') {
          const fw = hit.fw;
          tipNode.innerHTML = `
            <div class="star-tip-top">
              <span class="star-tip-ch" style="color:var(--opal)">${escHtml(fw.text)}</span>
              <span class="star-tip-m">${escHtml(fw.reading)}</span>
            </div>
            ${inJa() ? '' : `<div class="star-tip-sub">${escHtml(fw.meaning)}</div>`}
          `;
        }
        tipNode.style.left = `${hit.sx}px`;
        tipNode.style.top = `${hit.sy}px`;
      } else {
        if (tipNode) { tipNode.remove(); tipNode = null; }
      }
    }

    // === HAND MENDS: what a pinch holds, and where a pinch that goes on leads ===
    const _anchorProj = new THREE.Vector3();
    const _anchorRay = new THREE.Raycaster();
    const _anchorNdc = new THREE.Vector2();
    const _anchorGround = new THREE.Plane(new THREE.Vector3(0, 1, 0), -VIEW_STREET.pivot.y);
    const _anchorHit = new THREE.Vector3();
    getPinchAnchorHook = (clientX, clientY, target) => {
      if (fractal.isOpen() || livingState.active) return null;
      const rect = getHostRect();
      const W = rect.width;
      const H = rect.height;
      const lx = clientX - rect.left;
      const ly = clientY - rect.top;
      const inZone = appState.activeZone >= 0;
      const kanjiUnderPointer = () => {
        const hit = pickTargetAt(clientX, clientY);
        if (!hit || hit.kind !== 'k' || hit.sign) return null;
        const sr = starRecords[hit.id];
        return sr ? { kind: 'kanji', id: hit.id, zone: appState.activeZone, point: sr.pos.clone(), minDist: inZone ? 28 : 9 } : null;
      };
      // A word or a grammar item lit under the pointer with nothing to go to: the pointer's own point is held at the item's depth,
      // so the item stays under the pointer and the eye does not fly past it; nothing is entered (a click forks it, as before).
      // Without a held point the pinch fell to the street's own pan under 252 and the word slid 200 px, or, held at the pivot's
      // depth, the eye flew past it (third review of 1 Dec, case Y11; inside a family, fourth review, case Y25).
      const litItemHeld = () => {
        const lit = pickTargetAt(clientX, clientY);
        if (!lit || !(lit.kind === 'g' || lit.kind === 'w') || lit.sign) return null;
        _anchorNdc.set((lx / W) * 2 - 1, -(ly / H) * 2 + 1);
        _anchorRay.setFromCamera(_anchorNdc, camera);
        return { kind: lit.kind === 'g' ? 'grammar' : 'word', id: lit.id, zone: appState.activeZone, point: camera.position.clone().addScaledVector(_anchorRay.ray.direction, Math.max(1, lit.camD || 1)) };
      };
      // Inside a family the only thing to go to is a kanji of it. Not through a word's button, though: the kanji that stands behind
      // a button is not what the pointer is on (fifth review of 1 Dec, case Y27: a pinch on the button of 流す opened 済). The
      // button's word is held under the pointer at its own depth, so the eye does not pass it, and nothing is entered (the
      // narrow reading of 1 Dec: with no held point the eye came 6 units past the word).
      if (inZone) {
        const chip = target && target.closest ? target.closest('.sat-word-chip') : null;
        if (chip) {
          const shown = satWordEls.find((q) => q.el === chip);
          if (!shown || !shown.sat || !shown.sat.pos) return null;
          _anchorNdc.set((lx / W) * 2 - 1, -(ly / H) * 2 + 1);
          _anchorRay.setFromCamera(_anchorNdc, camera);
          const along = Math.max(1, _anchorProj.copy(shown.sat.pos).sub(camera.position).dot(_anchorRay.ray.direction));
          return { kind: 'word', id: shown.sat.wi, zone: appState.activeZone, point: camera.position.clone().addScaledVector(_anchorRay.ray.direction, along) };
        }
        return kanjiUnderPointer() || litItemHeld();
      }
      const townAnchor = () => ({ kind: 'town', id: -1, point: VIEW_STREET.pivot.clone(), minDist: VIEW_STREET.dist, arriveAtMin: true, pitch: VIEW_STREET.pitch, yaw: VIEW_STREET.yaw });
      if (camera.position.y < 60) {
        // Below the roofs the street keeps its own rules, except for a hand that is still on its way down to the alley:
        // a pinch on the town under three seconds ago, not yet arrived, and the pointer still where that pinch was.
        const cs = camCtrl.state;
        const stillComingDown = cs.townPinchAt > 0 && performance.now() - cs.townPinchAt < 2500
          && cs.tDist > VIEW_STREET.dist + 1
          && Math.hypot(clientX - cs.townPinchX, clientY - cs.townPinchY) < 14;
        return stillComingDown ? townAnchor() : null;
      }
      // Families are a thing to go to only where they are drawn as families: in the order of constellations.
      // In the orders of sound and of depth their figures and names are hidden, and a pinch must not enter what cannot be seen.
      const familiesShown = params.order === 'galaxy';
      if (familiesShown) {
        // 1) a name under the pointer names its family
        const badge = target && target.closest ? target.closest('.const-badge') : null;
        if (badge) {
          for (const [i, el] of constNodes.entries()) {
            if (el === badge) {
              // the name stays under the pointer: scale about the pointer's own point at that family's depth, not about its centre (which is elsewhere)
              _anchorNdc.set((lx / W) * 2 - 1, -(ly / H) * 2 + 1);
              _anchorRay.setFromCamera(_anchorNdc, camera);
              const along = Math.max(1, _anchorProj.copy(constRecords[i].center).sub(camera.position).dot(_anchorRay.ray.direction));
              return { kind: 'family', id: i, zone: -1, point: camera.position.clone().addScaledVector(_anchorRay.ray.direction, along), minDist: 62 };
            }
          }
        }
        // 1b) VERSION 14: the lab's own pick comes first. From version 12 on the page lights up the family the pointer is at (a star or a
        // family's heart within 88 px) and a click enters that one. A pinch must go into the same one, or the hand is told one thing
        // and taken to another: found by the even-step ladder, where the pointer on 水 from the far view was taken into 石.
        let snap = pickTargetAt(clientX, clientY);
        // A word or a grammar item lit by the page is not a rung of the ladder: a click forks it, and a pinch goes where it would go
        // if the item were not there. So the page is asked again without its words: the family it would light at this same place
        // (a star or a heart within 88 px) is the one, and a hand a few pixels off the item goes into the same family as a hand
        // on it. What the item changes is the depth of the held point: never deeper than the item, so the lit item stays under
        // the pointer and the eye does not fly past it.
        // (Second review of 1 Dec, case Y7: the family's centre was held and the item slid away. Wrong three times since: a lit
        // item first gave no held point at all, and a pinch aimed at 衣 fell to the street's pan and went into 糸; then it was to
        // be held and nothing entered, which would never have opened 衣; then the family was taken from the figure round the
        // pointer, and a grammar item changed which family opened or let none open: fourth review, case Y17.)
        const item = snap && (snap.kind === 'g' || snap.kind === 'w') && !snap.sign ? snap : null;
        const itemAlong = item ? Math.max(1, item.camD || 1) : 0;
        if (item) snap = pickTargetAt(clientX, clientY, true);
        // The family is held at the pointer's own point at its depth, so that the star under the pointer stays under it. Held at the
        // family's centre, the star slid away and the next pinch found another family there (review of 1 Dec).
        // Its depth is the picked star's own when the pick names one (second review of 1 Dec, cases Y5 and Y6): at the depth of the
        // family's middle a pinch on a near star flew past the star, and a family whose middle lay behind the eye gave a point one
        // unit in front of the eye. Whatever the depth, the point lies on the pointer's ray, so what is under the pointer stays there.
        // A lit word or grammar item in front of the family limits the depth: the eye must not fly past what the page has lit.
        const famAtPointer = (fam, star = null, noDeeperThan = 0) => {
          _anchorNdc.set((lx / W) * 2 - 1, -(ly / H) * 2 + 1);
          _anchorRay.setFromCamera(_anchorNdc, camera);
          const deep = Math.max(1, _anchorProj.copy(star ? star.pos : fam.center).sub(camera.position).dot(_anchorRay.ray.direction));
          const along = noDeeperThan > 0 ? Math.min(deep, noDeeperThan) : deep;
          return { kind: 'family', id: fam.i, zone: -1, point: camera.position.clone().addScaledVector(_anchorRay.ray.direction, along), minDist: 62 };
        };
        if (snap && snap.kind === 'const' && constRecords[snap.id]) return famAtPointer(constRecords[snap.id], snap.nearKi >= 0 ? (starRecords[snap.nearKi] || null) : null, itemAlong);
        if (snap && snap.kind === 'k' && !snap.sign && starRecords[snap.id]) {
          // A lit kanji names its own family, at every distance: in the open sky the ladder is one, the family first and its kanji
          // inside it. (The review of 1 Dec found that nearer than 150 a family scored beside the lit kanji was taken; my first cure
          // went to the kanji itself, and then a pinch into a large family such as 水 opened a kanji's world and skipped the family.)
          const fam = constRecords[starRecords[snap.id].constIdx];
          if (fam) return famAtPointer(fam, starRecords[snap.id], itemAlong);
        }
        // 2) the figure of a family under the pointer
        const focalPx = (H * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
        let best = null;
        let bestScore = Infinity;
        for (const c of constRecords) {
          const camD = camera.position.distanceTo(c.center);
          if (camD < 30 || camD > 1500) continue;
          _anchorProj.copy(c.center).project(camera);
          if (_anchorProj.z < -1 || _anchorProj.z > 1) continue;
          const sx = (_anchorProj.x * 0.5 + 0.5) * W;
          const sy = (-_anchorProj.y * 0.5 + 0.5) * H;
          const reach = clamp((c.radius3D / camD) * focalPx * 1.1, 30, 240);
          const d = Math.hypot(sx - lx, sy - ly);
          if (d > reach) continue;
          const nameEl = constNodes.get(c.i);
          const named = !!nameEl && nameEl.style.display !== 'none';
          const score = d / reach + (named ? 0 : 0.5) + camD / 5000;   // nearest the pointer; a named family before an unnamed one; the nearer before the farther
          if (score < bestScore) { bestScore = score; best = c; }
        }
        // In the open sky the ladder is one: the family first (to its nearest, then into it), its kanji inside it. So a family
        // under the pointer is always the thing, for every family alike, and a stray near star never takes the aim.
        if (best) return famAtPointer(best, null, itemAlong);   // at the pointer's own point, as everywhere else, and no deeper than a lit item (second review of 1 Dec)
      }
      // A kanji that stands under the pointer with no family around it is gone to for itself.
      if (camCtrl.state.dist < 240) {
        const kj = kanjiUnderPointer();
        if (kj) return kj;
      }
      // 3) the town under the pointer, seen from above: the way back down to the alley
      _anchorNdc.set((lx / W) * 2 - 1, -(ly / H) * 2 + 1);
      _anchorRay.setFromCamera(_anchorNdc, camera);
      if (_anchorRay.ray.intersectPlane(_anchorGround, _anchorHit)
        && Math.abs(_anchorHit.x) < 150 && _anchorHit.z > -200 && _anchorHit.z < 120) {
        return townAnchor();
      }
      // 4) a word or a grammar item lit under the pointer, with nothing of the above to go to
      return litItemHeld();
    };
    onPinchThroughHook = (anchor) => {
      if (!anchor || fractal.isOpen()) return;
      if (anchor.kind === 'family' && appState.activeZone < 0 && params.order === 'galaxy') {
        enterZone(anchor.id, 'fractal');   // version 14 enters a family as its own galaxy
      } else if (anchor.kind === 'kanji' && anchor.zone === appState.activeZone) {   // only in the view it was taken in
        searchDrop?.classList.add('is-hidden');
        fractal.open('k', anchor.id);
      }
    };
    // In a kanji's world a pinch out steps back one level, as Escape does: anywhere on the scene (the world's own stage, its
    // trail, the bar above), so the camera under the world never takes that pinch; but not over the world's own lists and
    // boxes that the camera also leaves alone. Small pinches add up for three seconds each; one gesture is one step; a twitch
    // the other way is not a turn; and when a world opens or closes, by whatever means, every count starts again.
    {
      hearSafariPinch(wrap, { signal: sig });
      let worldPinch = 0;
      let worldPinchAt = 0;
      let worldPinchFor = '';
      let worldStepped = null;   // { x, y } while the gesture that stepped back goes on
      let worldBack = 0;
      let worldIn = 0;
      wrap.addEventListener('wheel', (e) => {
        if (!(e.ctrlKey || e.metaKey) || !fractal.isOpen()) return;
        if (e.target && e.target.closest && e.target.closest('.search-drop, .tp-rotv, .fw-sent-box, .fw-g-ex-list')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const tNow = performance.now();
        const gap = tNow - worldPinchAt;
        worldPinchAt = tNow;
        if (worldStepped) {
          const near = Math.hypot(e.clientX - worldStepped.x, e.clientY - worldStepped.y) < 14;
          if (gap < 260 && near) {
            if (e.deltaY >= 0) { worldBack = 0; return; }
            worldBack += -e.deltaY;
            if (worldBack < 4) return;
          }
          worldStepped = null;
          worldBack = 0;
        }
        let nowFor = '';
        try { nowFor = JSON.stringify(fractal.getCurrent ? fractal.getCurrent() : null); } catch { nowFor = ''; }
        if (nowFor !== worldPinchFor || gap > 3000) { worldPinch = 0; worldIn = 0; }
        worldPinchFor = nowFor;
        if (e.deltaY < 0) {
          // A twitch the other way is not a turn; a real turn (4 in all) starts the outward count again.
          worldIn += -e.deltaY;
          if (worldIn >= 4) { worldPinch = 0; worldIn = 0; }
          return;
        }
        worldIn = 0;
        worldPinch += e.deltaY;
        if (worldPinch > 40) {
          worldPinch = 0;
          worldStepped = { x: e.clientX, y: e.clientY };
          // The rest of this gesture is spent for the camera too: it must not also carry the eye out of the family.
          camCtrl.spendPinch(-1, e);
          camCtrl.state.lastPinchAt = tNow;
          fractal.stepBack();
        }
      }, { passive: false, capture: true, signal: sig });
      const worldStage = $('#fractal-stage');
      if (worldStage && typeof MutationObserver !== 'undefined') {
        // A world opened or closed (a click, a key, a pinch, the trail): the counts of the world and of the camera start again.
        const worldWatch = new MutationObserver(() => { worldPinch = 0; worldBack = 0; worldIn = 0; worldPinchFor = ''; worldStepped = null; camCtrl.resetHand(); });
        worldWatch.observe(worldStage, { attributes: true, attributeFilter: ['class'] });
        sig.addEventListener('abort', () => worldWatch.disconnect());
      }
    }

    canvas.addEventListener('click', (e) => {
      if (!camCtrl.wasClick() || fractal.isOpen()) return;
      searchDrop?.classList.add('is-hidden');
      const hit = pickTargetAt(e.clientX, e.clientY);
      if (!hit) return;

      const inZone = appState.activeZone >= 0;
      if (skyTrip && hit.kind === 'k' && !hit.sign && skyTrip.route.stars.includes(hit.id)) {
        backToWord({ kind: 'k', id: hit.id });
        return;
      }
      if (skyTrip) dropSkyReturn();
      if (hit.kind === 'street') {
        camCtrl.walkToStreetPoint(hit.point);
        return;
      }
      if (hit.kind === 'const') {
        enterZone(hit.id, 'fractal', hit.nearKi ?? -1);
        return;
      }
      if (hit.kind === 'k' && !inZone && camCtrl.state.dist > 150) {
        enterZone(starRecords[hit.id].constIdx, 'fractal', hit.id);
        return;
      }
      if (hit.sign) {
        appState.lastClickedSign = hit.sign;
        // In the app a shop sign is a word like any other: a touch opens its own page (John, ledger row 1). A sign whose word
        // has no page there opens the word's fork here, as in the lab.
        const page = signPage(hit.sign);
        if (page) { openPage(page); return; }
        triggerSignFilaments(hit.sign, 2600);
      }
      fractal.open(hit.kind, hit.id);
    }, { signal: sig });

    function signPage(sg) {
      if (isStandalone || !opt.onOpen || !opt.canOpen) return null;
      const t = sg.kind === 'k'
        ? { kind: 'kanji', char: starRecords[sg.id]?.ch || sg.text }
        : { kind: 'word', word: wordRows[sg.id]?.[0] || sg.text, reading: sg.reading };
      return opt.canOpen(t) ? t : null;
    }

    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || opt.paused?.()) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.composedPath?.()[0] || e.target;
      if (target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      // Native controls already have their own Enter action. The host's menu and
      // tab bar must never enter a nearby family behind the learner's back.
      if (!isStandalone && target !== document.body && target !== document.documentElement &&
          target?.nodeType === 1 && !wrap.contains(target)) return;
      if (e.key === 'Enter' && target?.closest?.('button, a, summary, [role="button"]')) return;
      if (e.key === '/' && isStandalone) { e.preventDefault(); searchInput?.focus(); searchInput?.select(); }
      else if (e.key === 'Escape') {
        if (fractal.isOpen()) fractal.stepBack();
        else if (skyTrip) { e.preventDefault(); backToWord(); }
        else if (livingState.active) stopLivingSentence(20000);
        else if (appState.activeZone >= 0) exitZone(true);
      } else if (e.key === 'Enter' && appState.activeZone < 0 && !fractal.isOpen() && appState.proxConstIdx >= 0) {
        enterZone(appState.proxConstIdx, 'fractal');
      } else if (e.key === '1') flyAltitude('street');
      else if (e.key === '2') flyAltitude('crossing');
      else if (e.key === '3') flyAltitude('rooftops');
      else if (e.key === '4') flyAltitude('sky');
      else if (e.key.toLowerCase() === 'r') toggleReadings();
      else if (e.key.toLowerCase() === 'm') btnAudio?.click();
      else if (e.key.toLowerCase() === 'g') fractal.open('g', 0);
      else if (e.key.toLowerCase() === 't' && isStandalone) toggleTune();
    }, { signal: sig });

    // Ear bridge (api.textAt) + canonical 4-stage study-state adapter (api.setStudyState)!
    textAtFn = (clientX, clientY) => {
      const hit = pickTargetAt(clientX, clientY);
      if (!hit) return null;
      if (hit.sign) return { kind: hit.sign.kind === 'k' ? 'kanji' : 'word', text: hit.sign.text, word: hit.sign.text, reading: hit.sign.reading };
      if (hit.kind === 'k') {
        const sr = starRecords[hit.id];
        return sr ? { kind: 'kanji', text: sr.ch, char: sr.ch, reading: sr.on[0] || sr.kun[0]?.replace(/\./g, '') || '' } : null;
      }
      if (hit.kind === 'w' && hit.fw) return { kind: 'word', text: hit.fw.text, word: hit.fw.text, reading: hit.fw.reading };
      return null;
    };
    applyStudyStateFn = (record) => {
      if (!record || typeof record !== 'object') return;
      knownKanjiSet.clear();
      fragileKanjiSet.clear();
      for (const ch of (record.owned || record.mastered || [])) if (HAN.test(ch)) knownKanjiSet.add(ch);
      for (const ch of (record.fragile || record.due || record.relearning || [])) if (HAN.test(ch) && !knownKanjiSet.has(ch)) fragileKanjiSet.add(ch);
      syncMasteryVisuals(false);
    };

    camCtrl.state.onInteract = () => {
      if (skyTrip) skyTrip.leg++;
      if (livingState.active) stopLivingSentence(22000);
      if (!appState.hasInteracted) {
        appState.hasInteracted = true;
        whisperTimer = window.setTimeout(() => whisperEl?.classList.add('is-fade'), 3200);
      }
    };

    // === 10. PAUSE-AWARE 60 FPS CINEMA RENDER LOOP (WITH LAYER-1 MIRROR PASS & LIVING SKY SENTENCE!) ===
    let lastNow = performance.now();
    let lastTier = '';
    let fpsFrames = 0;
    let fpsTimer = performance.now();
    let wasPaused = false;
    const renderStats = { calls: 0, triangles: 0, points: 0, lines: 0 };

    function animate(now) {
      if (destroyed) return;
      rafId = requestAnimationFrame(animate);

      const isPaused = Boolean(document.hidden || opt.paused?.());
      soundscape.setPaused(isPaused);
      if (isPaused) {
        if (!wasPaused) skyVoice.retire();
        if (!wasPaused && signLift?.active) signLift.interrupted();
        if (!wasPaused && skyTrip) {
          skyTrip.leg++;
          camCtrl.holdHere();
          stopLivingSentence(12000);
        }
        wasPaused = true;
        return;
      }
      if (wasPaused) {
        wasPaused = false;
        lastNow = now;
        camCtrl.clearHeldInputs();
      }

      const dt = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      const t = now * 0.001;
      currentTimeSec = t;
      const reduced = prefersReducedMotion();

      camCtrl.update(dt);
      signLift.tick(now);
      if (!signLift?.active) processHoverPick();

      const camY = camera.position.y;
      const camZ = camera.position.z;
      const isFractalOpen = fractal.isOpen();
      const inZone = appState.activeZone >= 0;
      const skyReveal = clamp((camY - 22) / 96, 0, 1);

      skyDome.position.copy(camera.position);

      const curTier = camY < 26
        ? (camZ < -26 ? 'crossing' : 'street')
        : camY < 125 ? 'rooftops' : 'sky';
      if (curTier !== lastTier) {
        lastTier = curTier;
        appState.altitudeTier = curTier;
        wrap.dataset.tier = curTier;
        altRailEl?.querySelectorAll('.alt-btn').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.alt === curTier);
        });
        if (curTier !== 'street') whisperEl?.classList.add('is-fade');
        renderCrumb();
      }
      if (altRailEl && !isFractalOpen) {
        altRailEl.classList.toggle('is-dim', inZone);
      }

      if (appState.morphing) {
        let maxDelta = 0;
        const mAlpha = reduced ? 1.0 : (1 - Math.exp(-dt * 6.2));
        for (let i = 0; i < starRecords.length; i++) {
          const r = starRecords[i];
          const dSq = r.pos.distanceToSquared(r.targetPos);
          if (dSq > 0.0005) {
            r.pos.lerp(r.targetPos, mAlpha);
            if (dSq > maxDelta) maxDelta = dSq;
            kWorldPos[i * 3 + 0] = r.pos.x;
            kWorldPos[i * 3 + 1] = r.pos.y;
            kWorldPos[i * 3 + 2] = r.pos.z;
            csPos[i * 3 + 0] = r.pos.x;
            csPos[i * 3 + 1] = r.pos.y;
            csPos[i * 3 + 2] = r.pos.z;
          }
        }
        kPosAttr.needsUpdate = true;
        csPosAttr.needsUpdate = true;
        for (let i = 0; i < wordAtlas.count; i++) {
          const fw = floatingWords[i];
          if (fw.ki >= 0 && fw.offset) {
            fw.pos.copy(starRecords[fw.ki].pos).add(fw.offset);
            wWorldPos[i * 3 + 0] = fw.pos.x;
            wWorldPos[i * 3 + 1] = fw.pos.y;
            wWorldPos[i * 3 + 2] = fw.pos.z;
          }
        }
        wPosAttr.needsUpdate = true;
        if (maxDelta < 0.015) appState.morphing = false;
      }

      const targetFocus = isFractalOpen ? 1.0 : 0.0;
      appState.focusBlend += (targetFocus - appState.focusBlend) * Math.min(1, dt * 8.5);
      const targetZone = inZone ? 1.0 : 0.0;
      appState.zoneBlend += (targetZone - appState.zoneBlend) * Math.min(1, dt * 5.8);

      const domFam = (!inZone && !isFractalOpen && curTier === 'sky') ? findDominantViewFamily() : null;
      const activeFam = inZone
        ? constRecords[appState.activeZone]
        : appState.focusedKi >= 0
          ? constRecords[starRecords[appState.focusedKi].constIdx]
          : domFam;

      // Update independent 35mm optical focal distance!
      if (inZone && appState.zoneOrder === 'common' && activeFam && appState.zonePlanes[appState.activePlaneIdx]) {
        appState.targetFocalDist = computePlaneViewDepth(activeFam, appState.zonePlanes[appState.activePlaneIdx]);
      } else {
        appState.targetFocalDist = inZone ? Math.max(42, camCtrl.state.dist) : clamp(camCtrl.state.dist * 0.92, 55, 225);
      }
      appState.focalDist += (appState.targetFocalDist - appState.focalDist) * (reduced ? 1.0 : Math.min(1, dt * 8.5));

      city.update(t, dt, camera.position, appState.zoneBlend, appState.focusBlend, reduced);
      soundscape.update(camY, appState.zoneBlend, city.isTrainCrossing());

      // Update Sign-to-Sky Golden Filaments
      if (filamentTargetOp > 0.01 && now > filamentHoldUntil && !canvas.classList.contains('is-pointer')) {
        filamentTargetOp = 0;
      }
      filamentProgress = Math.min(1.0, filamentProgress + dt * 1.35);
      filamentMat.uniforms.uTime.value = t;
      filamentMat.uniforms.uProgress.value = filamentProgress;
      filamentMat.uniforms.uOpacity.value += (filamentTargetOp * (1 - appState.zoneBlend) - filamentMat.uniforms.uOpacity.value) * Math.min(1, dt * 6.5);

      // === LIVING READING SENTENCE CHOREOGRAPHY (mid-sky stillness; pauses in d>460 wide panorama!) ===
      let litSentKi = -1;
      if (!isFractalOpen && !inZone && camY > 155 && camCtrl.state.dist < 460 && params.order === 'galaxy') {
        if (!skyTrip && !livingState.active && !camCtrl.state.flight && now > livingState.cooldownUntil && (now - camCtrl.state.lastInputAt) > 5200) {
          const nextSent = pickLivingSentenceForView(-1);
          if (nextSent) startLivingSentence(nextSent);
        }
      } else if (livingState.active && (inZone || isFractalOpen || camY < 110)) {
        stopLivingSentence(12000);
      }

      if (livingState.active) {
        const ls = livingState.active;
        const elapsed = now - ls.startedAt;
        const p = reduced ? 1.0 : clamp(elapsed / ls.durMs, 0, 1);
        const holdEnd = ls.durMs + 3400;
        const fadeOut = elapsed > ls.durMs ? (1.0 - clamp((elapsed - ls.durMs) / 3400, 0, 1)) : 1.0;

        sentBeamMat.uniforms.uTime.value = t;
        sentBeamMat.uniforms.uProgress.value = p;
        sentBeamMat.uniforms.uOpacity.value = ls.ink ? 0 : 0.88 * fadeOut * (1.0 - appState.focusBlend);

        const stepIdx = ls.ink ? -1 : Math.min(ls.entry.seq.length - 1, Math.floor(p * ls.entry.seq.length));
        litSentKi = ls.entry.seq[stepIdx]?.ki ?? -1;
        if (stepIdx !== ls.stepIdx) {
          ls.stepIdx = stepIdx;
          renderLivingSentenceCaption(ls.entry, stepIdx);
        }
        if (elapsed >= holdEnd && !skyVoice.holding(livingBarEl)) {
          stopLivingSentence(18000);
        }
      } else {
        sentBeamMat.uniforms.uOpacity.value = 0;
      }

      // Explicit V10 wide-sky visual blend: smoothstep(280, 700, cameraDistance)
      const camSkyDist = camera.position.distanceTo(SKY_ORIGIN);
      const rawWide = clamp((Math.max(camCtrl.state.dist, camSkyDist) - 280) / 420, 0, 1);
      const wideSkyBlend = rawWide * rawWide * (3 - 2 * rawWide);

      const streetBoost = clamp(1.0 - (camY - 18) / 96, 0, 1);
      bloomPass.strength = params.bloomStrength
        * (0.48 + 0.44 * streetBoost + 0.16 * wideSkyBlend)
        * (1 - appState.zoneBlend * 0.58)
        * (1 - appState.focusBlend * 0.78);
      bloomPass.radius = params.bloomRadius;
      bloomPass.threshold = params.bloomThreshold;

      const isGal = params.order === 'galaxy';
      skyCurrent.update({time:t, sky:skyReveal, zone:appState.zoneBlend, focus:appState.focusBlend, galaxy:isGal && params.lens==='all', reduced, light: ['hokusai','iwa','akafuji','shu','keyblock','rokusho'].includes(wrap.dataset.look || 'hokusai')});
      const lensDustDim = params.lens === 'all' ? 1.0 : 0.42;
      const keepOpenSky = (inZone && (appState.zoneOrder === 'fractal' || appState.zoneOrder === 'constellation')) ? 1.0 : 0.0;

      // V12: In Fractal Galaxy mode, keep the surrounding Amanogawa cosmos softly breathing instead of blacking out!
      const skyZoneDim = keepOpenSky > 0.5 ? 0.34 : 0.85;
      const nebZoneDim = keepOpenSky > 0.5 ? 0.36 : 0.72;
      const dustZoneDim = keepOpenSky > 0.5 ? 0.42 : 0.92;

      skyMat.uniforms.uTime.value = reduced ? 0 : t;
      skyMat.uniforms.uNebulaStrength.value = params.nebulaIntensity;
      skyMat.uniforms.uCityGlow.value = (1.0 - appState.zoneBlend * skyZoneDim) * (0.36 + 0.64 * streetBoost);
      skyMat.uniforms.uSkyReveal.value = skyReveal;
      skyMat.uniforms.uWideSkyBlend.value = wideSkyBlend;

      nebulaMat.uniforms.uTime.value = reduced ? 0 : t;
      nebulaMat.uniforms.uWideSkyBlend.value = wideSkyBlend;
      nebulaMat.uniforms.uIntensity.value = params.nebulaIntensity
        * (isGal ? 1.0 : 0.35)
        * lensDustDim
        * (0.28 + 0.72 * Math.max(skyReveal, wideSkyBlend))
        * (1 - appState.zoneBlend * nebZoneDim)
        * (1 - appState.focusBlend * 0.65)
        * (1 - (skyCurrent.root.visible ? 0.35 * skyReveal * (1 - appState.zoneBlend) * (1 - appState.focusBlend) : 0));

      pMat.uniforms.uTime.value = reduced ? 0 : t;
      pMat.uniforms.uGlow.value = params.starfieldGlow;
      pMat.uniforms.uFocalDist.value = appState.focalDist;
      pMat.uniforms.uSkyReveal.value = skyReveal;
      pMat.uniforms.uWideSkyBlend.value = wideSkyBlend;
      pMat.uniforms.uZoneDim.value = lensDustDim * (1 - appState.zoneBlend * dustZoneDim) * (1 - appState.focusBlend * 0.72);

      constStarsMat.uniforms.uTime.value = t;
      constStarsMat.uniforms.uWideSkyBlend.value = wideSkyBlend;
      constStarsMat.uniforms.uSkyReveal.value = skyReveal;
      constStarsMat.uniforms.uZoneBlend.value = appState.zoneBlend;
      constStarsMat.uniforms.uFocusBlend.value = appState.focusBlend;
      constStarsMat.uniforms.uHoverConst.value = appState.hoveredConstIdx;
      constStarsMat.uniforms.uActiveZone.value = appState.activeZone;
      constStarsMat.uniforms.uKeepOpenSky.value = keepOpenSky;

      threadMat.uniforms.uWideSkyBlend.value = wideSkyBlend;
      threadMat.uniforms.uSkyReveal.value = skyReveal;
      threadMat.uniforms.uZoneBlend.value = appState.zoneBlend;
      threadMat.uniforms.uFocusBlend.value = appState.focusBlend;
      threadMat.uniforms.uHoverConst.value = appState.hoveredConstIdx;
      threadMat.uniforms.uKeepOpenSky.value = keepOpenSky;
      threadMat.uniforms.uOpacity.value = isGal ? params.threadOpacity * clamp((camY - 24) / 84, 0.08, 1.0) : 0;

      const showZoneGuides = appState.zoneOrder === 'fractal' || appState.zoneOrder === 'common' || appState.zoneOrder === 'constellation' || appState.zoneOrder === 'sound';
      zoneGuideMat.opacity = showZoneGuides
        ? appState.zoneBlend * (1 - appState.focusBlend) * (appState.zoneOrder === 'fractal' ? 0.36 : appState.zoneOrder === 'common' ? 0.22 : 0.30)
        : 0;

      wmMat.uniforms.uTime.value = t;
      wmMat.uniforms.uOpacity.value = isGal ? params.spiritOpacity * clamp((camY - 62) / 95, 0, 1) : 0;
      wmMat.uniforms.uWideSkyBlend.value = wideSkyBlend;
      wmMat.uniforms.uSkyReveal.value = skyReveal;
      wmMat.uniforms.uFocusBlend.value = appState.focusBlend;
      wmMat.uniforms.uActiveZone.value = appState.activeZone;
      wmMat.uniforms.uZoneBlend.value = appState.zoneBlend;
      wmMat.uniforms.uHoverConst.value = appState.hoveredConstIdx;

      kanjiMat.uniforms.uTime.value = t;
      kanjiMat.uniforms.uFocusIdx.value = appState.focusedKi;
      kanjiMat.uniforms.uHoverIdx.value = appState.hoveredKi;
      kanjiMat.uniforms.uFocusFamily.value = activeFam ? activeFam.i : -1;
      kanjiMat.uniforms.uFocusBlend.value = appState.focusBlend;
      kanjiMat.uniforms.uActiveZone.value = appState.activeZone;
      kanjiMat.uniforms.uZoneBlend.value = appState.zoneBlend;
      kanjiMat.uniforms.uLensMode.value = params.lens === 'foundations' ? 1.0 : params.lens === 'mastery' ? 2.0 : 0.0;
      kanjiMat.uniforms.uGlobalScale.value = params.kanjiScale;
      kanjiMat.uniforms.uGoldGlow.value = params.goldGlow;
      kanjiMat.uniforms.uFocalDist.value = appState.focalDist;
      kanjiMat.uniforms.uFogFar.value = params.fogFar;
      kanjiMat.uniforms.uSkyReveal.value = skyReveal;
      kanjiMat.uniforms.uWideSkyBlend.value = wideSkyBlend;
      kanjiMat.uniforms.uSentenceKi.value = litSentKi;
      kanjiMat.uniforms.uKeepOpenSky.value = keepOpenSky;

      wordMat.uniforms.uTime.value = t;
      wordMat.uniforms.uFocusBlend.value = Math.max(appState.focusBlend, keepOpenSky * 0.96);
      wordMat.uniforms.uActiveZone.value = appState.activeZone;
      wordMat.uniforms.uZoneBlend.value = appState.zoneBlend;
      wordMat.uniforms.uWordRange.value = params.wordRange;
      wordMat.uniforms.uGoldGlow.value = params.goldGlow;
      wordMat.uniforms.uFocalDist.value = appState.focalDist;
      wordMat.uniforms.uWideSkyBlend.value = wideSkyBlend;

      { const { w, h } = getHostSize(); clearRisingWords(t, dt, w, h, reduced); }

      // V12: Quiet Kyoto City Explorer dock (visible only in Kyoto street/crossing/rooftops, auto-hides in Sky!)
      if (cityNavDockEl) {
        const hideCityDock = camY >= (isStandalone ? 72 : 125) || inZone || isFractalOpen;
        cityNavDockEl.classList.toggle('is-hidden', hideCityDock);
        if (!hideCityDock) {
          const pivZ = camCtrl.state.pivot.z;
          const activeSpot = camY >= 24 ? 'rooftops'
            : pivZ < -84 ? 'shrine'
            : pivZ < -48 ? 'crossing'
            : pivZ < -20 ? 'lane' : 'street';
          cityNavDockEl.querySelectorAll('[data-spot]').forEach((b) => {
            b.classList.toggle('is-active', b.dataset.spot === activeSpot);
          });
        }
      }

      // === LAYER-1 ISOLATED HALF-RES PLANAR MIRROR PASS + CUMULATIVE GPU TELEMETRY ===
      renderer.info.autoReset = false;
      renderer.info.reset();
      const doMirrorPass = camY < 96 && appState.zoneBlend < 0.88 && appState.focusBlend < 0.90;
      city.streetMat.uniforms.uHasRefl.value = doMirrorPass ? 1.0 : 0.0;
      if (doMirrorPass) {
        reflCamera.aspect = camera.aspect;
        reflCamera.fov = camera.fov;
        reflCamera.updateProjectionMatrix();
        reflCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
        camera.getWorldDirection(_camDir);
        _mirrorLook.copy(camera.position).addScaledVector(_camDir, 60);
        _mirrorLook.y = -_mirrorLook.y;
        reflCamera.up.set(0, 1, 0);
        reflCamera.lookAt(_mirrorLook);
        reflCamera.updateMatrixWorld();

        renderer.setRenderTarget(reflTarget);
        renderer.clear();
        renderer.render(scene, reflCamera);
        renderer.setRenderTarget(null);
      }

      composer.render();
      renderStats.calls = renderer.info.render.calls;
      renderStats.triangles = renderer.info.render.triangles;
      renderStats.points = renderer.info.render.points;
      renderStats.lines = renderer.info.render.lines;
      if (isFractalOpen) fractal.update(dt);

      // === V10 PRE-POOLED, ZERO-JITTER DETERMINISTIC COLLISION-FREE WORLD TYPOGRAPHY ===
      const { w: W, h: H } = getHostSize();
      const footPx = Math.max(0, Number(opt.foot?.() || 0));
      if (footPx !== S.foot) wrap.style.setProperty('--foot', `${footPx}px`);
      S.foot = footPx;
      const focalPxNow = (H * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const placedBoxes = [];
      for (const box of (opt.clear?.() || [])) {
        placedBoxes.push({ x: box[0] + box[2] * 0.5, y: box[1] + box[3] * 0.5, hw: box[2] * 0.5 + 10, hh: box[3] * 0.5 + 8 });
      }

      const phone = W <= 820;
      const edges = glassEdges(W, H);
      for (const box of edges.boxes) placedBoxes.push(box);
      kanjiMat.uniforms.uClear.value.set(1 - (2 * edges.top) / H, phone ? (2 * (footPx + 56)) / H - 1 : -9);
      if (edges.bar && !phone) kanjiMat.uniforms.uBar.value.set((2 * edges.bar.left) / W - 1, (2 * (edges.bar.left + edges.bar.w)) / W - 1, 1 - (2 * (edges.bar.top + edges.bar.h)) / H);
      else kanjiMat.uniforms.uBar.value.set(9, 9, 9);
      const marginLeft = phone ? 26 : 72;      // on a phone the learner's level stands at the left edge, the rail of heights at the right
      const marginRight = phone ? W - 8 : W - 138;
      const marginTop = edges.top;
      const marginBot = H - (phone ? 16 : 72) - footPx;
      const wordOnGlass = livingState.active?.ink?.paint({
        w:W, h:H, left:phone ? Math.max(56,marginLeft) : marginLeft, right:phone ? Math.min(W-48,marginRight) : marginRight,
        top:marginTop, bottom:marginBot, boxes:placedBoxes,
      }, now, reduced);

      function fitsBox(x, y, hw, hh) {
        if (x - hw < marginLeft || x + hw > marginRight || y - hh < marginTop || y + hh > marginBot) return false;
        for (let i = 0; i < placedBoxes.length; i++) {
          const b = placedBoxes[i];
          if (Math.abs(x - b.x) < hw + b.hw + 6 && Math.abs(y - b.y) < hh + b.hh + 4) return false;
        }
        return true;
      }

      // 1. Street Sign Furigana Mode (R)
      const showReadings = new Set();
      if (appState.showStreetReadings && !isFractalOpen && !inZone && camY < 64) {
        const nearSigns = city.signTargets
          .map((sg, idx) => ({ sg, idx, d: camera.position.distanceTo(sg.pos) }))
          .filter((x) => x.d > 3 && x.d < 64)
          .sort((a, b) => a.d - b.d);
        for (const item of nearSigns) {
          if (showReadings.size >= 12) break;
          projVec.copy(item.sg.pos).project(camera);
          if (projVec.z < -1 || projVec.z > 1) continue;
          const sx = (projVec.x * 0.5 + 0.5) * W;
          const sy = (-projVec.y * 0.5 + 0.5) * H - 16;
          let el = streetReadingNodes.get(item.idx);
          if (!el) {
            el = document.createElement('div');
            el.className = 'street-reading-tag';
            el.innerHTML = `${escHtml(item.sg.reading || item.sg.text)}${inJa() ? '' : ` <em>${escHtml(item.sg.meaning)}</em>`}`;
            overlayEl.appendChild(el);
            streetReadingNodes.set(item.idx, el);
          }
          const { hw, hh } = sizeOf(el);   // (the tag hangs above its point)
          if (!fitsBox(sx, sy - hh, hw, hh)) continue;
          placedBoxes.push({ x: sx, y: sy - hh, hw, hh });
          showReadings.add(item.idx);
          el.style.display = '';
          el.style.left = `${sx.toFixed(1)}px`;
          el.style.top = `${sy.toFixed(1)}px`;
          el.style.opacity = `${clamp(1.15 - item.d / 72, 0.40, 0.96).toFixed(2)}`;
        }
      }
      for (const [id, el] of streetReadingNodes.entries()) {
        if (!showReadings.has(id)) el.style.display = 'none';
      }

      // 2A. EIGHT CORPUS REALM TERRITORY EMBLEMS (cleanly visible in wide atlas d > 350!)
      const skyLabelVis = wordOnGlass ? 0 : clamp((camY - 58) / 90, 0, 1);
      const effDist = Math.max(camCtrl.state.dist, camSkyDist);
      const showRealmEmblems = isGal && !isFractalOpen && !inZone && skyLabelVis > 0.08 && effDist > 345;
      const realmAlpha = showRealmEmblems ? clamp((effDist - 345) / 145, 0.45, 0.96) * skyLabelVis : 0;

      const RADIAL_CANDIDATES = [
        [0, 0], [0, 26], [0, -26], [56, 0], [-56, 0], [56, 22], [-56, 22], [56, -22], [-56, -22],
        [0, 50], [0, -50], [92, 0], [-92, 0], [88, 34], [-88, 34], [88, -34], [-88, -34],
      ];

      for (let ri = 0; ri < realmRecords.length; ri++) {
        const rm = realmRecords[ri];
        const shortName = String(rm.name || '').split(',')[0];
        let el = realmNodes.get(ri);
        if (!el) {
          el = document.createElement('button');
          el.type = 'button';
          el.className = 'realm-arm-badge';
          const hexCol = `#${rm.color.getHexString()}`;
          el.style.setProperty('--realm-accent', hexCol);
          el.innerHTML = `
            <span class="realm-arm-ch">${escHtml(rm.mark || '')}</span>
            <span class="realm-arm-txt">
              <span class="realm-arm-en">${escHtml(inJa() ? (REALM_JA[rm.mark] || '') : shortName)}</span>
            </span>
          `;
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            camCtrl.flyTo(rm.center, 225, { yaw: 0.03, pitch: 0.04, durationMs: 920 });
          });
          overlayEl.appendChild(el);
          realmNodes.set(ri, el);
        }
        if (!showRealmEmblems) {
          el.style.display = 'none';
          continue;
        }
        projVec.set(rm.center.x, rm.center.y + 68, rm.center.z).project(camera);
        if (projVec.z < -1 || projVec.z > 1) { el.style.display = 'none'; continue; }
        const rawX = (projVec.x * 0.5 + 0.5) * W;
        const rawY = (-projVec.y * 0.5 + 0.5) * H;
        const { hw, hh } = sizeOf(el);
        let placed = null;
        for (const [ox, oy] of RADIAL_CANDIDATES) {
          const cx = clamp(rawX + ox, marginLeft + hw, marginRight - hw);
          const cy = clamp(rawY + oy, marginTop + hh, marginBot - hh);
          if (fitsBox(cx, cy, hw, hh)) { placed = { x: cx, y: cy }; break; }
        }
        if (!placed) { el.style.display = 'none'; continue; }
        placedBoxes.push({ x: placed.x, y: placed.y, hw, hh });
        el.style.display = '';
        el.style.left = `${placed.x.toFixed(1)}px`;
        el.style.top = `${placed.y.toFixed(1)}px`;
        el.style.opacity = `${(realmAlpha * 0.72).toFixed(2)}`;
      }

      // 2B. ALL 24 MAJOR BILINGUAL CONSTELLATION TITLES + CLOSE-RANGE MINOR FAMILIES (ZERO DOUBLE-GLYPH, ZERO OVERLAP!)
      const showConsts = new Set();
      if (isGal && !isFractalOpen && !inZone && skyLabelVis > 0.05) {
        const isWideMode = wideSkyBlend > 0.30;
        const closeZoom = camCtrl.state.dist < 220;
        const minSize = closeZoom ? 1 : (camY < 145 ? 20 : 12);
        const maxMinor = isWideMode ? 0 : (closeZoom ? 14 : 8);

        const majorCands = [];
        const minorCands = [];
        const near = [];
        for (const c of constRecords) {
          const d = camera.position.distanceTo(c.center);
          if (d < 22 || d > 1350) continue;
          if (d < 330 || c.isMajor) near.push(c);
          if (!c.isMajor && (c.n < minSize || d > 440)) continue;
          // Anchor bilingual title cleanly BELOW the glowing star-figure calligraphy (ZERO double-vision overlap!)
          const yOff = c.isMajor ? -24 : -13;
          projVec.set(c.center.x, c.center.y + yOff, c.center.z).project(camera);
          if (projVec.z < -1 || projVec.z > 1) continue;
          const sx = (projVec.x * 0.5 + 0.5) * W;
          const sy = (-projVec.y * 0.5 + 0.5) * H;
          if (sx < marginLeft - 36 || sx > marginRight + 36 || sy < marginTop - 24 || sy > marginBot + 24) continue;
          const prio = (c.n * 22 + constWordScore[c.i] * 0.6) / Math.max(80, d);
          if (c.isMajor) majorCands.push({ c, d, sx, sy, prio });
          else minorCands.push({ c, d, sx, sy, prio });
        }
        majorCands.sort((a, b) => b.prio - a.prio);
        minorCands.sort((a, b) => b.prio - a.prio);
        // the family he is looking at has its name before any other
        const middle = [...majorCands, ...minorCands].reduce((m, q) => { const far = Math.hypot(q.sx - W * 0.5, q.sy - (marginTop + marginBot) * 0.5); return !m || far < m.far ? { q, far } : m; }, null)?.q;

        // a name keeps off the great star figures of the others as well: 車 does not stand written across 刀
        const figures = [...majorCands, ...minorCands].map(({ c, d }) => {
          const b = c.figBox || { x0: c.center.x - c.radius3D * 0.6, x1: c.center.x + c.radius3D * 0.6, y0: c.center.y - c.radius3D * 0.6, y1: c.center.y + c.radius3D * 0.6 };
          projVec.set((b.x0 + b.x1) * 0.5, (b.y0 + b.y1) * 0.5, c.center.z).project(camera);
          const k = focalPxNow / Math.max(1, d) * 0.5;
          return { i: c.i, major: c.isMajor, x: (projVec.x * 0.5 + 0.5) * W, y: (-projVec.y * 0.5 + 0.5) * H, hw: (b.x1 - b.x0) * k + 3, hh: (b.y1 - b.y0) * k + 3 };
        });
        // and off the kanji themselves, where a family stands so near that they are seen
        const glyphs = [];
        for (const c of near) for (const r of starsByConst[c.i] || []) {
          projVec.copy(r.posGalaxy).applyMatrix4(camera.matrixWorldInverse);
          const gd = -projVec.z;
          if (gd < 6 || gd > 330) continue;
          projVec.applyMatrix4(camera.projectionMatrix);
          const half = (Math.min(r.baseScale * params.kanjiScale * 1.12, gd * 0.135) / gd) * focalPxNow * 0.42;
          if (half > 7) glyphs.push({ x: (projVec.x * 0.5 + 0.5) * W, y: (-projVec.y * 0.5 + 0.5) * H, hw: half, hh: half });
        }
        const offGlyphs = (x, y, hw, hh) => glyphs.every((b) => Math.abs(x - b.x) > hw + b.hw || Math.abs(y - b.y) > hh + b.hh);
        const figureOf = new Map(figures.map((f) => [f.i, f]));
        const offFigures = (x, y, hw, hh, all) => figures.every((f) => (!all && !f.major) || Math.abs(x - f.x) > hw + f.hw || Math.abs(y - f.y) > hh + f.hh);

        const placeBadge = (item, isMaj) => {
          const shortGloss = item.c.gloss.split(',')[0].split('/')[0].trim();
          let el = constNodes.get(item.c.i);
          if (!el) {
            el = document.createElement('button');
            el.type = 'button';
            el.className = `const-badge${isMaj ? ' is-major' : ''}`;
            const hexCol = `#${item.c.realmColor.getHexString()}`;
            el.style.setProperty('--const-accent', hexCol);
            const jaPart = item.c.nameJa ? `<span class="const-badge-ja">${escHtml(item.c.nameJa)}</span>` : '';
            el.innerHTML = `
              <span class="const-badge-row">
                <span class="const-badge-ch">${escHtml(item.c.displaySign)}</span>
                ${inJa() ? '' : `<span class="const-badge-en">${escHtml(shortGloss)}</span>`}
                ${jaPart}
                <span class="const-badge-cnt">${item.c.n}</span>
              </span>
            `;
            el.addEventListener('pointerenter', () => {
              appState.hoveredConstIdx = item.c.i;
            });
            el.addEventListener('pointerleave', () => {
              if (appState.hoveredConstIdx === item.c.i) appState.hoveredConstIdx = -1;
            });
            el.addEventListener('click', (e) => {
              e.stopPropagation();
              enterZone(item.c.i, 'fractal');
            });
            overlayEl.appendChild(el);
            constNodes.set(item.c.i, el);
          }
          const { hw, hh } = sizeOf(el);
          let placed = null;
          // under its own figure if there is room, or else above or beside it: never written through its stars
          const own = figureOf.get(item.c.i);
          const below = own.y + own.hh + hh * 0.72, above = own.y - own.hh - hh * 0.72;
          const spots = [[own.x, below], [own.x - own.hw, below], [own.x + own.hw, below], [own.x, above], [own.x - own.hw, above], [own.x + own.hw, above],
            [own.x + own.hw + hw + 2, own.y], [own.x - own.hw - hw - 2, own.y], [own.x, below + hh], [own.x, above - hh]];
          for (const all of [true, false]) {
            for (let n = -1; n < spots.length; n++) {   // (the spot it has comes first, so that a name does not hop while the view moves)
              if (n < 0 && el._spot == null) continue;
              const at = n < 0 ? el._spot : n;
              const [px, py] = spots[at];
              const cx = clamp(px, marginLeft + hw, marginRight - hw);
              const cy = clamp(py, marginTop + hh, marginBot - hh);
              const clearOwn = Math.abs(cx - own.x) > hw + own.hw - 8 || Math.abs(cy - own.y) > hh * 0.7 + own.hh;
              if (clearOwn && fitsBox(cx, cy, hw, hh) && offGlyphs(cx, cy, hw, hh * 0.64) && offFigures(cx, cy, hw * 0.94, hh * 0.64, all)) { placed = { x: cx, y: cy }; el._spot = at; break; }
            }
            if (placed) break;
          }
          if (!placed) return false;
          placedBoxes.push({ x: placed.x, y: placed.y, hw, hh });
          showConsts.add(item.c.i);
          const isHovBadge = appState.hoveredConstIdx === item.c.i;
          el.classList.toggle('is-wide-caption', isWideMode);
          el.classList.toggle('is-hovered', isHovBadge);
          el.style.display = '';
          el.style.left = `${placed.x.toFixed(1)}px`;
          el.style.top = `${placed.y.toFixed(1)}px`;
          const distAlpha = isHovBadge ? 1.0
            : isMaj ? clamp(0.84 - item.d / 3400, 0.66, 0.80)
            : clamp(0.98 - item.d / 900, 0.66, 0.86);
          el.style.opacity = `${(distAlpha * skyLabelVis).toFixed(2)}`;
          return true;
        };

        if (middle) placeBadge(middle, middle.c.isMajor);
        for (const item of majorCands) if (item !== middle) placeBadge(item, true);
        let placedMinors = 0;
        for (const item of minorCands) {
          if (placedMinors >= maxMinor) break;
          if (item === middle) continue;
          if (placeBadge(item, false)) placedMinors++;
        }
      }
      for (const [id, el] of constNodes.entries()) {
        if (!showConsts.has(id)) el.style.display = 'none';
      }

      // 2C. SOUND MODE PHONETIC CLUSTER HEADERS (Mend #9: makes Sound order unmistakably readable!)
      const showSounds = new Set();
      if (params.order === 'sound' && !isFractalOpen && !inZone && skyLabelVis > 0.1) {
        const sCands = [];
        for (const sm of soundSeriesMeta) {
          if (!sm.ch && !sm.reading) continue;
          const d = camera.position.distanceTo(sm.pos);
          if (d < 28 || d > 760) continue;
          projVec.set(sm.pos.x, sm.pos.y + 12, sm.pos.z).project(camera);
          if (projVec.z < -1 || projVec.z > 1) continue;
          const sx = (projVec.x * 0.5 + 0.5) * W;
          const sy = (-projVec.y * 0.5 + 0.5) * H;
          if (!fitsBox(sx, sy, 46, 18)) continue;
          sCands.push({ sm, d, sx, sy, prio: sm.count / Math.max(60, d) });
        }
        sCands.sort((a, b) => b.prio - a.prio);
        for (const item of sCands.slice(0, 18)) {
          if (!fitsBox(item.sx, item.sy, 46, 18)) continue;
          placedBoxes.push({ x: item.sx, y: item.sy, hw: 46, hh: 18 });
          showSounds.add(item.sm.idx);
          let el = soundNodes.get(item.sm.idx);
          if (!el) {
            el = document.createElement('div');
            el.className = 'sound-cluster-badge';
            el.innerHTML = `<b>${escHtml(item.sm.ch)}</b><span>${escHtml(item.sm.reading)}</span><em>${item.sm.count}</em>`;
            overlayEl.appendChild(el);
            soundNodes.set(item.sm.idx, el);
          }
          el.style.display = '';
          el.style.left = `${item.sx.toFixed(1)}px`;
          el.style.top = `${item.sy.toFixed(1)}px`;
          el.style.opacity = `${clamp(1.1 - item.d / 740, 0.42, 0.94).toFixed(2)}`;
        }
      }
      for (const [id, el] of soundNodes.entries()) {
        if (!showSounds.has(id)) el.style.display = 'none';
      }

      // 3. Proximity Fractal Galaxy Dive Prompt (unified with top crumb!)
      if (isGal && !isFractalOpen && !inZone && camY > 125 && domFam && !livingState.active && wideSkyBlend < 0.35) {
        const camD = camera.position.distanceTo(domFam.center);
        if (camD < 145) {
          if (appState.proxConstIdx !== domFam.i) {
            appState.proxConstIdx = domFam.i;
            proxCtaEl.innerHTML = say(`Go into <b>${escHtml(domFam.displaySign)}</b> ${escHtml(domFam.gloss)}, ${domFam.n} kanji →`, `<b>${escHtml(domFam.displaySign)}</b> の仲間へ（漢字${domFam.n}字）→`);
            renderCrumb(domFam);
          }
          proxCtaEl.classList.remove('is-hidden');
        } else {
          appState.proxConstIdx = -1;
          proxCtaEl.classList.add('is-hidden');
        }
      } else {
        appState.proxConstIdx = -1;
        proxCtaEl.classList.add('is-hidden');
      }

      // 4. Stroke / Reading Zone Labels
      for (let i = 0; i < zoneLabelEls.length; i++) {
        const el = zoneLabelEls[i];
        const zl = appState.zoneLabels[i];
        if (!zl || !inZone || isFractalOpen) { el.style.opacity = '0'; continue; }
        projVec.copy(zl.pos).project(camera);
        if (projVec.z < -1 || projVec.z > 1) { el.style.opacity = '0'; continue; }
        const sx = (projVec.x * 0.5 + 0.5) * W;
        const sy = (-projVec.y * 0.5 + 0.5) * H;
        if (sx < 36 || sx > W - (phone ? 60 : 120) || sy < Math.max(94, marginTop + 12) || sy > H - 56 - footPx) { el.style.opacity = '0'; continue; }
        el.style.left = `${sx.toFixed(1)}px`;
        el.style.top = `${sy.toFixed(1)}px`;
        el.style.opacity = `${(appState.zoneBlend * 0.85).toFixed(2)}`;
      }

      // 5. V12 LIVING 3D FRACTAL GALAXY ORBITING RELATED JAPANESE WORD SATELLITES!
      const showSatWords = inZone && (appState.zoneOrder === 'fractal' || appState.zoneOrder === 'constellation') && !isFractalOpen && appState.zoneBlend > 0.20;
      if (showSatWords && satWordEls.length) {
        const SAT_OFFSETS = [
          [0, 0], [0, -18], [0, 18], [32, 0], [-32, 0],
          [32, -18], [-32, -18], [32, 18], [-32, 18],
          [0, -36], [0, 36], [56, 0], [-56, 0], [56, -24], [-56, -24],
          [0, -58], [0, 58], [84, 0], [-84, 0], [72, 44], [-72, 44], [72, -44], [-72, -44],
        ];
        const kanjiBoxes = [];
        // the family's own kanji stand in the way too: a word's card keeps off them
        for (const r of (starsByConst[appState.activeZone] || [])) {
          const camD = camera.position.distanceTo(r.pos);
          if (camD < 6 || camD > 260) continue;
          projVec.copy(r.pos).project(camera);
          if (projVec.z < -1 || projVec.z > 1 || Math.abs(projVec.x) > 1.1 || Math.abs(projVec.y) > 1.1) continue;
          const half = (zoneGlyphSize(r.baseScale, camD, params.kanjiScale) / camD) * focalPxNow * 0.42;
          kanjiBoxes.push({ x: (projVec.x * 0.5 + 0.5) * W, y: (-projVec.y * 0.5 + 0.5) * H, hw: half, hh: half });
        }
        const offKanji = (x, y, hw, hh) => kanjiBoxes.every((b) => Math.abs(x - b.x) > hw + b.hw || Math.abs(y - b.y) > hh + b.hh);
        for (let i = 0; i < satWordEls.length; i++) {
          const { el, sat } = satWordEls[i];
          const bob = reduced ? 0 : Math.sin(t * 0.52 + sat.wi * 0.71) * 0.42;
          projVec.set(sat.pos.x, sat.pos.y + bob, sat.pos.z).project(camera);
          if (projVec.z < -1 || projVec.z > 1) { el.style.display = 'none'; continue; }
          const camD = camera.position.distanceTo(sat.pos);
          if (camD < 12 || camD > 310) { el.style.display = 'none'; continue; }
          const rawX = (projVec.x * 0.5 + 0.5) * W;
          const rawY = (-projVec.y * 0.5 + 0.5) * H;
          if (rawX < marginLeft - 24 || rawX > marginRight + 24 || rawY < marginTop + 26 || rawY > marginBot + 16) {
            el.style.display = 'none';
            continue;
          }
          const { hw, hh } = sizeOf(el);
          let placed = null;
          for (let n = -1; n < SAT_OFFSETS.length; n++) {
            if (n < 0 && el._spot == null) continue;
            const at = n < 0 ? el._spot : n;
            const [ox, oy] = SAT_OFFSETS[at];
            const cx = rawX + ox;
            const cy = rawY + oy;
            if (fitsBox(cx, cy, hw, hh) && offKanji(cx, cy, hw, hh)) { placed = { x: cx, y: cy }; el._spot = at; break; }
          }
          if (!placed) { el.style.display = 'none'; continue; }
          placedBoxes.push({ x: placed.x, y: placed.y, hw, hh });
          el.style.display = '';
          el.style.left = `${placed.x.toFixed(1)}px`;
          el.style.top = `${placed.y.toFixed(1)}px`;
          const distAlpha = clamp(1.12 - camD / 285, 0.80, 0.96);
          el.style.opacity = `${(distAlpha * clamp(appState.zoneBlend * 1.15, 0, 1)).toFixed(2)}`;
        }
      } else {
        for (let i = 0; i < satWordEls.length; i++) satWordEls[i].el.style.display = 'none';
      }

      // Bottom Telemetry
      const cur = fractal.getCurrent();
      const zLabel = appState.zoneOrder === 'fractal' ? 'Fractal Galaxy & Words'
        : appState.zoneOrder === 'common' ? 'Depth Corridor'
        : appState.zoneOrder === 'strokes' ? 'Stroke Planes'
        : appState.zoneOrder === 'sound' ? 'Reading Scrolls (読)' : 'Fractal Galaxy';
      if (dockScaleEl) {
        dockScaleEl.textContent = cur
          ? `${cur.kind === 'w' ? 'Word Fork' : cur.kind === 'k' ? 'Kanji World' : cur.kind === 'p' ? 'Radical World' : 'Particle World'}`
          : inZone ? `${activeFam?.displaySign || ''} ${activeFam?.gloss || ''} · ${zLabel}`
          : curTier === 'street' ? 'Kyoto / Tokyo Night Alley'
          : curTier === 'crossing' ? 'Kyoto Crossing · Viaduct & Train'
          : curTier === 'rooftops' ? 'Rooftops & Higashiyama Mist'
          : wideSkyBlend > 0.45 ? 'Amanogawa River of Heaven · 8 Realms' : 'Volumetric Night Cosmos';
      }

      fpsFrames++;
      if (now - fpsTimer >= 600) {
        const fps = Math.round((fpsFrames * 1000) / (now - fpsTimer));
        if (dockFpsEl) dockFpsEl.textContent = `${fps} fps`;
        fpsFrames = 0;
        fpsTimer = now;
      }
    }

    // Host-relative ResizeObserver (mount.mjs safe — zero assumption of fullscreen window!)
    function handleResize() {
      if (destroyed || !renderer || !composer) return;
      const { w: W, h: H } = getHostSize();
      const pr = Math.min(window.devicePixelRatio || 1, 2);
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pr);
      renderer.setSize(W, H, false);
      composer.setPixelRatio(pr);
      composer.setSize(W, H);
      reflTarget.setSize(Math.max(256, Math.floor(W * pr * reflScale)), Math.max(256, Math.floor(H * pr * reflScale)));
      pMat.uniforms.uPixelRatio.value = pr;
      constStarsMat.uniforms.uPixelRatio.value = pr;
      threadMat.uniforms.uResolution.value.set(W * pr, H * pr);
      threadMat.uniforms.uPixelRatio.value = pr;
      city.cityBokehMat.uniforms.uPixelRatio.value = pr;
    }

    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(handleResize);
      resizeObs.observe(wrap);
    }
    window.addEventListener('resize', handleResize, { signal: sig });

    // A page opens over the scene and the scene rests under it: the eye is stopped where it is drawn now, so that Back gives
    // back the very view the page was opened from, and no glide or flight is finished unseen.
    function openPage(t) {
      camCtrl.holdHere();
      clearTip();
      opt.onOpen?.(t);
    }

    // Precompile all V10 PBR & celestial shaders cleanly where supported (zero mid-flight stutter!)
    try {
      if (typeof renderer.compileAsync === 'function') {
        await renderer.compileAsync(scene, camera);
      }
    } catch {}
    if (destroyed) return;

    S.ready = true;
    resolveReady?.(true);
    window.__SKY_LAB__ = {
      _api: api,
      _renderer: renderer,
      _renderStats: renderStats,
      camera, appState, pickTargetAt,
      camCtrl, params, setOrder, setLens, enterZone, setZoneOrder, exitZone,
      flyAltitude, focusDepthPlane, toggleReadings, triggerSignFilaments,
      followWordIntoSky, startLivingSentence, stopLivingSentence, pickLivingSentenceForView,
      soundscape, knownKanjiSet, fractal, starRecords, constRecords, constByKey,
      realmRecords, city, wordRows, wordByText, kanjiByChar, partIdxByChar, grammarList,
      livingSentences,
      risingNow: () => rising.filter((r) => !r.out).map((r) => ({ text: r.fw.text, x: r.sx, y: r.sy, hw: r.hw - 12, hh: r.hh - 10, shown: wShow[r.i] > 0.5, light: wShow[r.i] })),
    };
    renderCrumb();
    rafId = requestAnimationFrame(animate);
  }

  initAsync().catch((err) => {
    if (destroyed) return;
    api.ok = false;
    resolveReady?.(false);
    console.error('Bunki Living Universe V9 mount failed:', err);
    if (opt.onFail) {
      opt.onFail(err);
    } else if (isStandalone) {
      wrap.innerHTML = `<pre style="color:#f68;padding:24px">${escHtml(err.stack || err)}</pre>`;
    }
  });

  return api;
}
