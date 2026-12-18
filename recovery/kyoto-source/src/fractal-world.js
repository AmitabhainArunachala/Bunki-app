import { renderHeroKanjiCanvas } from './atlas.js';
import { wordFlight } from './word-flight.js';
import { createStrokeOrderPlayer } from './strokes-player.js';
import { getCachedStrokes, loadKanjiStrokes } from './corpus.js';
import { mountInkRelief } from './ink-relief.js';
import { setPhrases, phrasesHtml } from './ja-lines.js';
import { createLexicalRelationsEngine, IJI_DOKUN_ATTRIBUTION } from './lexical-relations.js';
import { wordPieces, sourceReading, readingContext } from './word-pieces.js';

const HAN = /[㐀-鿿豈-﫿]/;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const VARIANT = {
  '灬': '火', '氵': '水', '氺': '水', '忄': '心', '⺗': '心',
  '扌': '手', '亻': '人', '刂': '刀', '犭': '犬', '礻': '示',
  '衤': '衣', '飠': '食', '艹': '艸', '辶': '辵', '罒': '网',
  '⺮': '竹', '糹': '糸', '訁': '言', '釒': '金', '牜': '牛',
};

const REL_META = {
  syn: { ja: '類義', en: 'near in meaning', cls: 'is-syn' },
  ant: { ja: '対義', en: 'opposite', cls: 'is-ant' },
  reg: { ja: '語感', en: 'tone / register', cls: 'is-reg' },
  col: { ja: '共起', en: 'goes with', cls: 'is-col' },
  fam: { ja: '同族', en: 'same family', cls: 'is-fam' },
  thm: { ja: '主題', en: 'same theme', cls: 'is-thm' },
};

function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Reveal enough to read the comparison without scrolling the host or losing
// the source. The panel can be inside a scaled host. Oversize passages still pan.
function fitReading(panel, head, sheet) {
  const frame = panel.getBoundingClientRect();
  const scale = frame.height / panel.offsetHeight;
  const first = head.getBoundingClientRect(), last = sheet.getBoundingClientRect();
  if (!(scale > 0) || !Number.isFinite(scale) || !first.height || !last.height ||
      first.top >= frame.bottom || last.bottom <= frame.top) return null;
  const space = (first.top - frame.top) / scale - 6;
  const need = (last.bottom - frame.bottom) / scale + 8;
  const move = Math.min(space, need);
  if (!(move > 1)) return null;
  const from = panel.scrollTop;
  panel.scrollTop = from + Math.ceil(move);
  return { from, to: panel.scrollTop };
}

function highlightChar(word, ch) {
  return Array.from(word)
    .map((c) => (c === ch ? `<em class="fw-mark">${escHtml(c)}</em>` : escHtml(c)))
    .join('');
}

function cleanKunHtml(list, max = 2) {
  return (list || []).slice(0, max).map((k) => {
    const idx = k.indexOf('.');
    if (idx > 0) {
      return `${escHtml(k.slice(0, idx))}<small class="fw-okuri">${escHtml(k.slice(idx + 1))}</small>`;
    }
    return escHtml(k);
  }).join('・');
}
function cleanKun(list, max = 2) {
  return (list || []).slice(0, max).map((k) => k.replace(/\./g, '')).join('・');
}

export function createFractalWorld({ stageEl, nodesEl, svgEl, trailEl, data, callbacks, getHostSize = null }) {
  const ac = new AbortController();
  const sig = ac.signal;

  // The learner's language. In Japanese nothing here speaks English: a meaning in English stays on the word's own page (Open page).
  const say = callbacks.say || ((en) => en);
  const inJa = () => say('en', 'ja') === 'ja';
  const mean = (s) => (inJa() ? '' : String(s || ''));
  const note = (s) => (inJa() && /[A-Za-z]{2,}/.test(String(s || '')) ? '' : String(s || ''));
  const tip = (en, ja = '') => { const t = say(en, ja); return t ? ` title="${escHtml(t).replace(/"/g, '&quot;')}"` : ''; };
  // On a phone a world is a page that the thumb scrolls: the kanji first, then its words, its parts and its neighbours, at their full size.
  const isFlow = () => hostDims().w <= 820;

  const {
    starRecords,
    wordRows,
    wordsOf,
    parts,
    soundSeries,
    soundByKanji,
    partToKanji,
    radMasks,
    radGrid,
    semByWord,
    sentByWord,
    sentences,
    articles,
    grammarList,
    wordByText,
    kanjiByChar,
  } = data;

  const wordsByReading = new Map();
  for (let wi = 0; wi < wordRows.length; wi++) {
    const rd = wordRows[wi]?.[1];
    if (!rd) continue;
    let arr = wordsByReading.get(rd);
    if (!arr) { arr = []; wordsByReading.set(rd, arr); }
    arr.push(wi);
  }

  const partIdxByChar = new Map();
  for (let pi = 0; pi < parts.length; pi++) {
    const ch = parts[pi][0];
    if (!partIdxByChar.has(ch)) partIdxByChar.set(ch, pi);
  }

  // V14 Data-Grounded Lexical Neighbours & Official 異字同訓 Delineation Engine (near.json + iji-dokun/in-the-sky.json ONLY!)
  const lexEngine = createLexicalRelationsEngine({
    starRecords, wordRows, wordsOf, parts, wordByText, kanjiByChar,
    nearData: data.nearData || null,
    ijiDokunData: data.ijiDokunData || null,
    hideWordSet: data.hideWordSet || null,
  });

  const state = {
    cur: null,
    trail: [],
    nodes: [],
    edges: [],
    svgRefs: [],
    activeStrokePlayer: null,
    activeInkRelief: null,
    activeTrace: null,
    yaw: 0,
    pitch: 0,
    tYaw: 0,
    tPitch: 0,
    hoverX: 0,
    hoverY: 0,
    dragging: false,
    dragX: 0,
    dragY: 0,
    dragMoved: 0,
    openAt: 0,
    lastRenderSig: '',
    flow: false,
  };

  function hostDims() {
    if (getHostSize) return getHostSize();
    return { w: window.innerWidth, h: window.innerHeight };
  }

  stageEl.addEventListener('pointerdown', (e) => {
    if (state.flow || e.target.closest('button, a, [data-fw-click]')) return;
    state.dragging = true;
    state.dragX = e.clientX;
    state.dragY = e.clientY;
    state.dragMoved = 0;
    stageEl.classList.add('is-tilting');
  }, { signal: sig });

  window.addEventListener('pointermove', (e) => {
    if (!state.cur) return;
    const { w, h } = hostDims();
    state.hoverX = (e.clientX / Math.max(1, w) - 0.5) * 2;
    state.hoverY = (e.clientY / Math.max(1, h) - 0.5) * 2;
    if (state.dragging) {
      const dx = e.clientX - state.dragX;
      const dy = e.clientY - state.dragY;
      state.dragX = e.clientX;
      state.dragY = e.clientY;
      state.dragMoved += Math.hypot(dx, dy);
      state.tYaw = clamp(state.tYaw + dx * 0.0022, -0.42, 0.42);
      state.tPitch = clamp(state.tPitch - dy * 0.0020, -0.26, 0.26);
    }
  }, { signal: sig });

  window.addEventListener('pointerup', () => {
    if (!state.dragging) return;
    state.dragging = false;
    stageEl.classList.remove('is-tilting');
  }, { signal: sig });

  stageEl.addEventListener('click', (e) => {
    if (!state.cur) return;
    if (state.dragMoved > 7) { state.dragMoved = 0; return; }
    if (e.target === stageEl || (e.target === nodesEl && !state.flow)) close();   // on a phone the gaps between words are not a way out
  }, { signal: sig });

  function labelFor(kind, id) {
    if (kind === 'w') return wordRows[id]?.[0] || '?';
    if (kind === 'k') return starRecords[id]?.ch || '?';
    if (kind === 'p') return parts[id]?.[0] || '?';
    if (kind === 'g') return grammarList[id]?.p || '?';
    return '?';
  }

  function renderTrail() {
    if (!state.cur || !state.trail.length) {
      trailEl.innerHTML = '';
      trailEl.classList.add('is-hidden');
      return;
    }
    const originLbl = callbacks.getOriginLabel?.() || say('宙 Night sky', '宙 夜空');
    const kindGlyph = { w: '詞', k: '字', p: '部', g: '文' };
    // Keep one unambiguous exit, even when the trail is many screens long.
    // Only the scrollport starts on the right. Reading and tab order stay chronological.
    const attr = s => escHtml(s).replace(/"/g, '&quot;');
    const back = say(`Close · ${originLbl}`, `閉じる　${originLbl}`);
    const compact = state.trail.length > 1 || Array.from(state.trail.at(-1).label || '').length > 2;
    const steps = state.trail.map((step, i) => {
      const here = i === state.trail.length - 1;
      const tag = kindGlyph[step.kind] || '';
      return `${i ? '<span class="ft-sep" aria-hidden="true"></span>' : ''}
        <button type="button" class="ft-step${here ? ' is-current' : ''}" data-ft-idx="${i}"${here ? ' aria-current="location"' : ''}
          aria-label="${attr(tag + ' ' + step.label)}"><span class="ft-tag" lang="ja">${tag}</span><span class="ft-word" lang="ja">${escHtml(step.label)}</span></button>`;
    }).join('');
    trailEl.innerHTML = `<button type="button" class="ft-home${compact ? ' is-compact' : ''}" data-ft-close
        aria-label="${attr(back)}" title="${attr(back)}"><span class="ft-knot" aria-hidden="true">×</span><span class="ft-origin">${escHtml(originLbl)}</span></button>
      <span class="ft-scroll" dir="rtl"><span class="ft-path" dir="ltr">${steps}</span></span>`;
    trailEl.classList.remove('is-hidden');
  }

  trailEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target.closest('[data-ft-close]')) { close(); return; }
    const btn = e.target.closest('[data-ft-idx]');
    if (!btn) return;
    const idx = Number(btn.dataset.ftIdx);
    const step = state.trail[idx];
    if (step) {
      // The same glyph can occur twice on a return through the sky. Use the
      // actual selected step instead of searching by the glyph alone.
      const earlierVisit = idx < state.trail.length - 1;
      state.trail.length = idx + 1;
      open(step.kind, step.id, { page: step.page || 0, sentIdx: step.sentIdx || 0, keepTrail: true, earlierVisit });
    }
  }, { signal: sig });

  // The centre and all of its controls belong to the crossing frame. The
  // following rows have their own entrance delays. Build in phone reading
  // order, after the centre has had a rendering opportunity.
  let rowFrame = null, rowElapsed = 0;
  function spreadRows(rows) {
    const owner = state.cur;
    const current = () => !sig.aborted && state.flow && state.cur === owner;
    const draw = () => {
      if (!current()) return;
      rowFrame = null;
      rowElapsed = Math.max(0, performance.now() - state.openAt);
      const row = rows.shift();
      try { row(); } finally { rowElapsed = 0; }
      if (rows.length && current()) rowFrame = requestAnimationFrame(draw);
    };
    rowFrame = requestAnimationFrame(draw);
  }

  function clearDom() {
    if (rowFrame !== null) cancelAnimationFrame(rowFrame);
    rowFrame = null;
    state.activeTrace = null;
    if (state.activeStrokePlayer) {
      state.activeStrokePlayer.destroy();
      state.activeStrokePlayer = null;
    }
    if (state.activeInkRelief) {
      state.activeInkRelief.destroy();
      state.activeInkRelief = null;
    }
    nodesEl.innerHTML = '';
    svgEl.innerHTML = '';
    state.nodes = [];
    state.edges = [];
    state.svgRefs = [];
    state.lastRenderSig = '';
  }

  const glossLine = (m) => (mean(m) ? `<span class="fw-sw-gloss">${escHtml(String(m).split(',')[0])}</span>` : '');
  const kinLine = (k) => {
    const t = mean(k.meaning) || (inJa() ? (cleanKun(k.kun, 1) || k.on[0] || '') : '');
    return t ? `<span class="fw-kin-m">${escHtml(t)}</span>` : '';
  };

  /** What can be done with the thing in the middle. On a phone the first three stand in sight and the rest wait behind one button. */
  function actionsHtml(first, rest, about = '') {
    const a = first.filter(Boolean), b = rest.filter(Boolean);
    if (!state.flow) return `<div class="fw-centre-actions">${[...a, ...b].join('')}</div>`;
    const more = about ? say(`About ${about} and more actions`, `「${about}」の字とほかの操作`) : say('More', 'ほかの操作');
    return `<div class="fw-centre-actions is-first">${a.join('')}${b.length ? `<button type="button" class="fw-pill-btn fw-rest-btn" data-fw-rest aria-expanded="false" aria-label="${escHtml(more)}">${about ? escHtml(about) + ' ' : ''}⋯</button>` : ''}</div>
      ${b.length ? `<div class="fw-centre-actions is-rest is-hidden">${b.join('')}</div>` : ''}`;
  }
  nodesEl.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-fw-rest]');
    if (!b) return;
    e.stopPropagation();
    const box = b.closest('.fw-node')?.querySelector('.is-rest');
    if (!box) return;
    const shut = box.classList.toggle('is-hidden');
    b.setAttribute('aria-expanded', String(!shut));
    b.classList.toggle('is-open', !shut);
  }, { signal: sig });

  function addNode({ key, bx, by, z = 0, cls = '', html = '', role = 'item', onClick = null, delay = 0 }) {
    const el = document.createElement('div');
    el.className = `fw-node ${cls}`;
    el.style.setProperty('--fw-delay', `${Math.max(0, delay - rowElapsed)}ms`);
    el.innerHTML = html;
    if (onClick) {
      el.setAttribute('data-fw-click', '1');
      el.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        e.stopPropagation();
        onClick(e);
      });
    }
    nodesEl.appendChild(el);
    const node = { key, el, bx, by, z, role, halfW: 54, halfH: 34, sx: 0, sy: 0 };
    state.nodes.push(node);
    return node;
  }

  function measureNodes() {
    for (const n of state.nodes) {
      const r = n.el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        n.halfW = r.width * 0.5;
        n.halfH = r.height * 0.5;
      }
    }
  }

  /** A stretch of a sentence as pieces for setPhrases: the words that can be touched, and the text between them. */
  function linkifyJapaneseSegment(seg, excludeWord) {
    const out = [];
    let i = 0;
    while (i < seg.length) {
      let matched = false;
      for (const L of [3, 2]) {
        if (i + L <= seg.length) {
          const sub = seg.slice(i, i + L);
          if (sub !== excludeWord && HAN.test(sub) && wordByText.has(sub)) {
            const subWi = wordByText.get(sub);
            out.push({ t: sub, html: `<button type="button" class="fw-sent-word-btn" data-open-w="${subWi}">${escHtml(sub)}</button>` });
            i += L;
            matched = true;
            break;
          }
        }
      }
      if (!matched) {
        if (out.at(-1)?.cut) out.at(-1).t += seg[i];
        else out.push({ t: seg[i], cut: escHtml });
        i++;
      }
    }
    return out;
  }

  function buildSentenceHtml(wi, sentIdx) {
    const list = sentByWord.get(wi);
    if (!list || !list.length) return '';
    const idx = ((sentIdx % list.length) + list.length) % list.length;
    const link = list[idx];
    const row = sentences.get(link.sid);
    if (!row) return '';
    const [, artId, jaText, enText] = row;
    const wText = wordRows[wi]?.[0] || '';
    const k = link.pos >= 0 ? link.pos : jaText.indexOf(wText);
    const len = link.len > 0 ? link.len : wText.length;

    let markedJa;
    if (k >= 0 && k < jaText.length) {
      const own = jaText.slice(k, k + len);
      markedJa = setPhrases([...linkifyJapaneseSegment(jaText.slice(0, k), wText), { t: own, html: `<b class="fw-sent-hi">${escHtml(own)}</b>` }, ...linkifyJapaneseSegment(jaText.slice(k + len), wText)]);
    } else {
      markedJa = setPhrases(linkifyJapaneseSegment(jaText, wText));
    }

    const art = artId >= 0 ? articles.get(artId) : null;
    const srcLabel = art ? (note(art[2]) || note(art[1])) : (artId === -2 ? say('Tanaka Corpus', '田中コーパス') : artId === -3 ? say('ja.wikinews', 'ウィキニュース') : say('Bunki', '文机'));
    const showEn = Boolean(enText && String(enText).trim());

    return `
      <div class="fw-sent-box">
        <div class="fw-sent-ja">${markedJa}</div>
        ${showEn && !inJa() ? `<div class="fw-sent-en">${escHtml(enText)}</div>` : ''}
        <div class="fw-sent-foot">
          <span class="fw-sent-src">${escHtml(srcLabel)}</span>
          ${list.length > 1 ? `<button type="button" class="fw-mini-btn" data-fw-next-sent>${say('Sentence', '例文')} ${idx + 1} / ${list.length} →</button>` : ''}
        </div>
      </div>
    `;
  }

  // Helper: multi-membership verified phonetic series HTML (distinguishing verified 音 series vs shared-part hint!)
  function buildPhoneticRowHtml(ki, sr) {
    if (!sr) return '';
    const seriesIdxs = soundByKanji.get(ki);
    if (Array.isArray(seriesIdxs) && seriesIdxs.length) {
      const ser = soundSeries[seriesIdxs[0]];
      const sibs = (ser?.[2] || []).filter((x) => x !== ki).slice(0, 5);
      if (sibs.length) {
        const partCh = ser[0] >= 0 ? parts[ser[0]]?.[0] || '' : '';
        return `
          <div class="fw-sound-row">
            <span class="fw-sound-tag">音 ${escHtml(ser[1])}${partCh ? ` · ${escHtml(partCh)}` : ''}</span>
            ${sibs.map((ski) => `<button type="button" class="fw-kin-chip" data-open-k="${ski}" data-snd-seed="${seriesIdxs[0]}"${tip(`${starRecords[ski]?.meaning || ''} (${starRecords[ski]?.on?.[0] || ''})`, starRecords[ski]?.on?.[0] || '')}>${escHtml(starRecords[ski]?.ch || '')}</button>`).join('')}
          </div>
        `;
      }
    }
    if (sr.on[0] && sr.parts.length) {
      const on0 = sr.on[0];
      for (const pi of sr.parts) {
        if (pi === sr.radPart) continue;
        const matches = (partToKanji[pi] || []).filter((x) => x !== ki && starRecords[x]?.on?.includes(on0)).slice(0, 4);
        if (matches.length) {
          return `
            <div class="fw-sound-row">
              <span class="fw-sound-tag is-hint">${say('Same part, same sound', '共通部品・同じ音読み')} ${escHtml(on0)}</span>
              ${matches.map((ski) => `<button type="button" class="fw-kin-chip" data-open-k="${ski}" data-snd-seed="${pi}"${tip(starRecords[ski]?.meaning || '')}>${escHtml(starRecords[ski]?.ch || '')}</button>`).join('')}
            </div>
          `;
        }
      }
    }
    return '';
  }

  // =========================================================================
  // V14 DATA-GROUNDED LEXICAL DELINEATION SANCTUARY (near.json + iji-dokun ONLY!)
  //   Every tie has a verifiable reason in near.json written directly on the tie.
  //   Every same-reading distinction comes verbatim from the Agency for Cultural Affairs
  //   2014 「異字同訓」の漢字の使い分け例（報告）(iji-dokun/in-the-sky.json), never memory.
  // =========================================================================
  const jaReason = (s) => {
    const t = String(s || '').replace(/\bvs\b/g, 'と').replace(/^small っ$/, '小さい「っ」').replace(/^long \/ short vowel$/, '長音・短音');
    return t.split(' · ').filter((x) => !/[A-Za-z]{2,}/.test(x)).join(' · ');
  };
  function addLexicalDelineationShelf({ centreKey, selfText, mode, rels, by, z = 10, delay = 210 }) {
    if (!rels) return;
    const cols = [];

    if (mode === 'word') {
      // 1. Same native reading in another kanji (one word in two kanji stands nearest!)
      const hasNative = Boolean(rels.sameNative?.length);
      const hasOnlyOfficialRef = !hasNative && Boolean(rels.selfOfficial?.means && rels.selfOfficial?.others?.length);
      if (hasNative || hasOnlyOfficialRef) {
        const rdBadge = rels.sameNative?.[0]?.reading || rels.selfOfficial?.reading || '';
        cols.push({
          cls: 'is-same',
          ja: `同訓・別漢字${rdBadge ? `「${rdBadge}」` : ''}`,
          en: 'Same Reading · Other Kanji',
          selfOfficial: rels.selfOfficial,
          selfCompounds: rels.selfCompounds || [],
          items: rels.sameNative || [],
          refOthers: hasOnlyOfficialRef ? (rels.selfOfficial?.others || []) : [],
          maxShow: 6,
        });
      }
      // 2. Other words that sound the same
      if (rels.soundsSame?.length) {
        const rdBadge = rels.soundsSame[0]?.reading || '';
        cols.push({
          cls: 'is-hom',
          ja: `同音異義${rdBadge ? `「${rdBadge}」` : ''}`,
          en: 'Sounds the Same',
          items: rels.soundsSame,
          maxShow: 5,
        });
      }
      // 3. One sound apart (reason written on every tie: き/ぎ, small っ, long vowel, ± ん)
      if (rels.similarSound?.length) {
        cols.push({
          cls: 'is-snd',
          ja: '1音違い',
          en: 'One Sound Apart',
          items: rels.similarSound,
          showReasonPill: true,
          maxShow: 5,
        });
      }
      // 4. Hand-written meaning links of the app (sky-sem.json)
      if (rels.synonyms?.length) {
        cols.push({
          cls: 'is-syn',
          ja: '意味のつながり',
          en: 'Meaning Links',
          items: rels.synonyms,
          showReasonPill: true,
          maxShow: 5,
        });
      }
    } else {
      // KANJI MODE — exact 3 verified kinds of near.json:
      // 1. Same native kun reading (sameKun + official 異字同訓 definitions)
      if (rels.sameReading?.length) {
        cols.push({
          cls: 'is-same',
          ja: `同訓異字${rels.sameKunReading ? `「${rels.sameKunReading}」` : ''}`,
          en: 'Same Native Reading',
          selfOfficial: rels.selfOfficial,
          selfCompounds: rels.selfCompounds || [],
          items: rels.sameReading,
          maxShow: 6,
        });
      }
      // 2. Look-alikes that differ in the radical only (differsInTheRadicalOnly)
      if (rels.confused?.length) {
        cols.push({
          cls: 'is-conf',
          ja: `部首だけ違う${rels.sharedLookalikePart ? ` · 共通「${rels.sharedLookalikePart}」` : ''}`,
          en: 'Look-Alikes · Radical Differs',
          items: rels.confused,
          maxShow: 5,
        });
      }
      // 3. Same sound part & reading (sameSoundPart)
      if (rels.similarSound?.length) {
        const sp = rels.soundPartMeta;
        const spTag = sp?.part ? ` · ${sp.part} ${sp.reading}` : '';
        cols.push({
          cls: 'is-snd',
          ja: `音符の仲間${spTag}`,
          en: 'Same Sound Part',
          items: rels.similarSound,
          maxShow: 5,
        });
      }
    }

    if (!cols.length) return;

    const colHtml = cols.map((col) => {
      let selfBar = '';
      if (col.selfOfficial?.means) {
        const compTxt = col.selfCompounds?.length ? `<span class="fw-lex-comps">語例: ${escHtml(col.selfCompounds.join('・'))}</span>` : '';
        selfBar = `
          <div class="fw-lex-self">
            <div class="fw-lex-self-top">
              <b>${escHtml(col.selfOfficial.word || selfText)}</b>
              <span class="fw-lex-means">${phrasesHtml(col.selfOfficial.means, escHtml)}</span>
            </div>
            ${compTxt}
          </div>
        `;
      } else if (col.cls === 'is-same' && col.selfCompounds?.length) {
        selfBar = `
          <div class="fw-lex-self">
            <div class="fw-lex-self-top">
              <b>${escHtml(selfText)}</b>
              <span class="fw-lex-comps">語例: ${escHtml(col.selfCompounds.join('・'))}</span>
            </div>
          </div>
        `;
      }

      const rows = (col.items || []).slice(0, col.maxShow || 5).map((item) => {
        const pillHtml = item.sameWord
          ? '<span class="fw-lex-pill is-sameword">同語・異字</span>'
          : item.isAnt
            ? '<span class="fw-lex-pill is-ant">対義</span>'
            : (col.showReasonPill && item.reason)
              ? `<span class="fw-lex-pill">${escHtml(inJa() ? jaReason(item.reason) : item.reason)}</span>`
              : '';
        const compHtml = item.compounds?.length
          ? `<span class="fw-lex-comps">${escHtml(item.compounds.join('・'))}</span>`
          : '';
        const noteText = item.officialMeans || note(inJa() ? jaReason(String(item.note || '').split(' · ')[0]) : item.note) || note(item.gloss);
        const tipParts = [item.text, item.reading, item.officialMeans || note(item.gloss), item.officialEx].filter(Boolean);
        return `
          <button type="button" class="fw-lex-item${item.sameWord ? ' is-sameword' : ''}${item.isAnt ? ' is-ant' : ''}" data-lex-kind="${item.kind}" data-lex-id="${item.id}" title="${escHtml(tipParts.join(' · '))}">
            <span class="fw-lex-glyph">${escHtml(item.text)}</span>
            <span class="fw-lex-meta">
              <span class="fw-lex-top">
                <span class="fw-lex-rd">${escHtml(item.reading)}</span>
                ${pillHtml}
              </span>
              ${noteText ? (/[\u3040-\u30ff]/.test(noteText) ? `<span class="fw-lex-note is-ja">${phrasesHtml(noteText, escHtml)}</span>` : `<span class="fw-lex-note">${escHtml(noteText)}</span>`) : ''}
              ${compHtml}
            </span>
          </button>
        `;
      }).join('');

      const refRows = (col.refOthers || []).slice(0, 3).map((ref) => `
        <div class="fw-lex-ref" title="${escHtml(ref.examples || '')}">
          <span class="fw-lex-glyph is-ref">${escHtml(ref.written)}</span>
          <span class="fw-lex-meta">
            <span class="fw-lex-note is-ja">${phrasesHtml(ref.means, escHtml)}</span>
          </span>
        </div>
      `).join('');

      return `
        <section class="fw-lex-col ${col.cls}">
          <header class="fw-lex-hdr">
            <span class="fw-lex-ja">${escHtml(col.ja)}</span>
            ${inJa() ? '' : `<span class="fw-lex-en">${escHtml(col.en)}</span>`}
          </header>
          ${selfBar}
          <div class="fw-lex-list">${rows}${refRows}</div>
        </section>
      `;
    }).join('');

    const attrHtml = rels.hasOfficialIji
      ? `<footer class="fw-lex-attr">${escHtml(IJI_DOKUN_ATTRIBUTION)}</footer>`
      : '';

    const isWideSingle = cols.length === 1 && ((cols[0].items?.length || 0) >= 3);
    const shelf = addNode({
      key: `lex:${centreKey}`,
      bx: 0,
      by: isWideSingle ? Math.min(by, 268) : by,
      z,
      role: 'lex-shelf',
      cls: `fw-lex-shelf cols-${cols.length}${isWideSingle ? ' is-wide-single' : ''}`,
      delay,
      html: `<div class="fw-lex-grid">${colHtml}</div>${attrHtml}`,
    });

    shelf.el.querySelectorAll('[data-lex-kind]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const k = btn.dataset.lexKind;
        const id = Number(btn.dataset.lexId);
        if (k && Number.isFinite(id)) open(k, id);
      });
    });

    state.edges.push({ aKey: centreKey, bKey: shelf.key, kind: 'lex', bow: 0 });
  }

  // =========================================================================
  // ARCHITECTURE 1: WORD FRACTAL WORLD — FORKING KANJI + SIGNATURE FOLLOW-TO-SKY!
  // =========================================================================
  function buildWordWorld(wi, sentIdx = 0) {
    const wRow = wordRows[wi];
    if (!wRow) return;
    const [wText, wRead, wMean, wJlpt] = wRow;
    const chars = Array.from(wText);
    const uniqKanji = [];
    for (const c of chars) {
      if (HAN.test(c) && !uniqKanji.includes(c)) uniqKanji.push(c);
    }
    const nHubs = clamp(uniqKanji.length, 0, 4);
    const usedWords = new Set([wi]);

    let titleOffset = 0;
    const wordLettersHtml = chars.map((c) => {
      const at = titleOffset;
      titleOffset += c.length;
      const cki = kanjiByChar.get(c);
      if (cki != null) {
        return `<button type="button" class="fw-word-char" data-title-at="${at}" data-open-k="${cki}">${escHtml(c)}</button>`;
      }
      return `<span class="fw-word-kana">${escHtml(c)}</span>`;
    }).join('');

    const sentHtml = buildSentenceHtml(wi, sentIdx);
    const firstKi = uniqKanji.length ? kanjiByChar.get(uniqKanji[0]) : null;
    const isAllKnown = uniqKanji.length > 0 && uniqKanji.every((ch) => callbacks.isKanjiKnown?.(ch));
    const originReturn = callbacks.getOriginLabel?.() || say('Night sky', '夜空');
    const canOpenNative = Boolean(callbacks.canOpen?.({ kind: 'word', word: wText, reading: wRead }));
    const isMounted = Boolean(callbacks.isMounted);

    const centre = addNode({
      key: `w:${wi}`,
      bx: 0,
      by: nHubs === 3 ? -14 : (sentHtml ? -88 : -58),
      z: 18,
      role: 'centre',
      cls: 'fw-centre-word',
      delay: 0,
      html: `
        <div class="fw-badge-row">
          <span class="fw-kind-tag">${say('WORD', '言葉')}</span>
          ${wJlpt ? `<span class="fw-jlpt-tag">N${wJlpt}</span>` : ''}
          ${isMounted && isAllKnown ? `<span class="fw-jlpt-tag is-owned">${say('In your study', '学習中')}</span>` : ''}
        </div>
        <div class="fw-furi">${escHtml(wRead)}</div>
        <div class="fw-big-word${chars.length >= 4 ? ' is-long' : ''}">${wordLettersHtml}</div>
        ${mean(wMean) ? `<div class="fw-gloss">${escHtml(wMean)}</div>` : ''}
        ${sentHtml}
        ${actionsHtml([
          `<button type="button" class="fw-pill-btn" data-ear-own data-fw-speak="${escHtml(wText)}">${say('♪ Listen', '♪ 聞く')}</button>`,
          uniqKanji.length ? `<button type="button" class="fw-pill-btn is-accent" data-follow-sky="${wi}">${say('✦ Follow into the sky', '✦ 空へ追う')}</button>` : '',
          canOpenNative ? `<button type="button" class="fw-pill-btn is-native" data-open-native>${say('Open page ↗', '開く ↗')}</button>` : '',
        ], [
          firstKi != null ? `<button type="button" class="fw-pill-btn" data-fly-corridor="${firstKi}">${say('Its family', '仲間を見る')}</button>` : '',
          (!isMounted && uniqKanji.length) ? `<button type="button" class="fw-pill-btn${isAllKnown ? ' is-known' : ''}" data-fw-known>${isAllKnown ? say('✓ Known', '✓ 覚えた') : say('Mark known', '覚えた')}</button>` : '',
          `<button type="button" class="fw-pill-btn" data-fw-exit>← ${escHtml(originReturn)}</button>`,
        ])}
      `,
    });

    // The title has an exact tapped occurrence. A character chip in a
    // neighbouring family or an unrelated word in the line does not.
    const owner = state.cur, origin = state.trail.at(-1);
    const displayed = state.flow && sentHtml
      ? wordFlight(wi, sentIdx, data)?.sentence : null;
    centre.el.querySelectorAll('[data-open-k]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (sig.aborted || !b.isConnected || owner !== state.cur || origin !== state.trail.at(-1)) return;
        const id = Number(b.dataset.openK), titleAt = Number(b.dataset.titleAt);
        if (displayed && Number.isInteger(titleAt) && titleAt >= 0) {
          const next = { kind: 'k', id, page: 0, sentIdx: 0, label: labelFor('k', id),
            source: { sentence: displayed, at: displayed.focus.start + titleAt,
              ch: b.textContent, reading: wRead, titleAt } };
          if (sourceReading(origin, next, data)) {
            origin.wordTop = nodesEl.scrollTop;
            state.trail.push(next);
            if (state.trail.length > 10) state.trail.shift();
            open('k', id, { keepTrail: true });
            if (e.detail === 0) nodesEl.querySelector('[data-fw-source]')?.focus({ preventScroll: true });
            return;
          }
        }
        open('k', id);
      });
    });
    centre.el.querySelectorAll('[data-open-w]').forEach((b) => {
      b.addEventListener('click', (e) => { e.stopPropagation(); open('w', Number(b.dataset.openW)); });
    });
    centre.el.querySelector('[data-fw-speak]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const checked = wordPieces(wi, data);
      callbacks.onSpeak?.(e, checked?.text === wText && checked.reading === wRead
        ? { kind: 'word', word: wText, text: wRead } : null);
    });
    centre.el.querySelector('[data-follow-sky]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      // Decide the route while the selected occurrence and lift still exist.
      if (state.cur?.kind !== 'w' || state.cur.id !== wi || !e.currentTarget.isConnected) return;
      callbacks.onFollowToSky?.(wi, sentIdx);
    });
    centre.el.querySelector('[data-open-native]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenNative?.({ kind: 'word', word: wText, reading: wRead });
    });
    centre.el.querySelector('[data-fw-known]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const nowKnown = callbacks.onToggleKnownChars?.(uniqKanji);
      e.currentTarget.classList.toggle('is-known', Boolean(nowKnown));
      e.currentTarget.textContent = nowKnown ? say('✓ Known', '✓ 覚えた') : say('Mark known', '覚えた');
    });
    centre.el.querySelector('[data-fw-next-sent]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      open('w', wi, { sentIdx: sentIdx + 1, keepTrail: true });
    });
    centre.el.querySelector('[data-fly-corridor]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const ki = Number(e.currentTarget.dataset.flyCorridor);
      close();
      callbacks.onFlyToKanji?.(ki);
    });
    centre.el.querySelector('[data-fw-exit]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      close();
    });

    // 2. FORKING CONSTITUENT KANJI HUBS
    const HUB_POS = {
      1: [[-395, -66, 'left']],
      2: [[-415, -66, 'left'], [415, -66, 'right']],
      3: [[-435, -16, 'left'], [0, -288, 'top'], [435, -16, 'right']],
      4: [[-430, -168, 'left'], [-430, 56, 'left'], [430, -168, 'right'], [430, 56, 'right']],
    };

    const hubNodes = [];
    uniqKanji.slice(0, 4).forEach((ch, hIdx) => {
      const ki = kanjiByChar.get(ch);
      const [hx, hy, side] = HUB_POS[nHubs][hIdx];
      const sr = ki != null ? starRecords[ki] : null;
      const hubKey = ki != null ? `k:${ki}` : `x:${ch}`;

      let partsHtml = '';
      if (sr && sr.parts.length) {
        const chips = sr.parts.slice(0, 4).map((pi) => {
          const p = parts[pi];
          if (!p) return '';
          const isRad = pi === sr.radPart;
          const isSnd = pi === sr.soundPart;
          const roleCls = isRad ? ' is-rad' : isSnd ? ' is-snd' : '';
          // Truth-round clarity: label verified sound component cleanly as 音!
          const tag = isRad ? '部' : isSnd ? `音${sr.soundReading}` : '';
          const glossTxt = isSnd && sr.soundReading ? say(`sound ${sr.soundReading}`, '') : (mean(p[2]) || note(p[1]));
          return `<button type="button" class="fw-part-chip${roleCls}" data-open-part="${pi}"><b>${escHtml(p[0])}</b>${glossTxt ? `<span>${escHtml(glossTxt)}</span>` : ''}${tag ? `<em>${escHtml(tag)}</em>` : ''}</button>`;
        }).filter(Boolean).join('<span class="fw-plus">+</span>');
        partsHtml = `<div class="fw-parts-row">${chips}</div>`;
      }

      const soundHtml = buildPhoneticRowHtml(ki, sr);
      const readingHtml = sr ? [escHtml(sr.on.slice(0, 2).join('・')), cleanKunHtml(sr.kun, 1)].filter(Boolean).join(' / ') : '';

      const hub = addNode({
        key: hubKey,
        bx: hx,
        by: hy,
        z: 44,
        role: 'hub',
        cls: `fw-fork-hub is-side-${side}`,
        delay: 70 + hIdx * 65,
        onClick: ki != null ? () => open('k', ki) : null,
        html: `
          <div class="fw-hub-glyph-wrap">
            <canvas class="fw-hub-canvas"></canvas>
          </div>
          <div class="fw-hub-body">
            ${inJa() ? '' : `<div class="fw-hub-mean">${escHtml(sr?.meaning || 'kanji')}</div>`}
            ${readingHtml ? `<div class="fw-hub-rd">${readingHtml}</div>` : ''}
            ${partsHtml}
            ${soundHtml}
          </div>
        `,
      });

      const cv = hub.el.querySelector('canvas');
      renderHeroKanjiCanvas(cv, ch, nHubs >= 3 ? 78 : 92);

      hub.el.querySelectorAll('[data-open-part]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const pi = Number(b.dataset.openPart);
          const asK = parts[pi]?.[3];
          if (asK != null && asK >= 0) open('k', asK);
          else open('p', pi);
        });
      });
      hub.el.querySelectorAll('[data-open-k]').forEach((b) => {
        b.addEventListener('mouseenter', () => callbacks.onPhoneticPing?.(Number(b.dataset.sndSeed || 0)));
        b.addEventListener('click', (e) => { e.stopPropagation(); open('k', Number(b.dataset.openK)); });
      });

      hubNodes.push({ node: hub, ki, ch, side });
      state.edges.push({ aKey: centre.key, bKey: hubKey, kind: 'cord', bow: side === 'top' ? 0 : (hy < 0 ? -14 : 14) });

      if (ki != null) {
        const famWords = (wordsOf[ki] || []).filter((id) => !usedWords.has(id));
        const maxFan = nHubs <= 2 ? 6 : nHubs === 3 ? (side === 'top' ? 4 : 5) : 4;
        const shown = famWords.slice(0, maxFan);

        const LEFT_FAN = [
          [-225, -186], [-268, -112], [-286, -36],
          [-284,   40], [-262,  114], [-222, 182],
        ];
        const TOP_FAN = [
          [-250, -96], [-95, -124], [95, -124], [250, -96],
        ];
        const QUAD_FAN = [
          [-248, -76], [-282, -18], [-278, 38], [-234, 92],
        ];

        shown.forEach((swi, q) => {
          usedWords.add(swi);
          const sw = wordRows[swi];
          if (!sw) return;
          let ox, oy;
          if (side === 'top') {
            [ox, oy] = TOP_FAN[q] || [0, -120];
          } else if (nHubs === 4) {
            const [qx, qy] = QUAD_FAN[q] || [-260, 0];
            ox = side === 'right' ? -qx : qx;
            oy = qy;
          } else {
            const [lx, ly] = LEFT_FAN[q] || [-280, 0];
            ox = side === 'right' ? -lx : lx;
            oy = ly;
          }

          const subKey = `sw:${hIdx}:${swi}`;
          addNode({
            key: subKey,
            bx: hx + ox,
            by: hy + oy,
            z: -34,
            role: 'subword',
            cls: `fw-subword is-align-${side === 'top' ? 'center' : side}`,
            delay: 160 + hIdx * 40 + q * 30,
            onClick: () => open('w', swi),
            html: `
              <span class="fw-sw-furi">${escHtml(sw[1])}</span>
              <span class="fw-sw-text">${highlightChar(sw[0], ch)}</span>
              ${glossLine(sw[2])}
            `,
          });
          state.edges.push({ aKey: hubKey, bKey: subKey, kind: 'fam', bow: oy > 0 ? 12 : -12 });
        });

        if (famWords.length > shown.length) {
          const moreKey = `more:${hIdx}`;
          const mx = side === 'top' ? hx + 335 : hx + (side === 'right' ? 235 : -235);
          const my = side === 'top' ? hy - 64 : hy + (nHubs === 4 ? 124 : 234);
          addNode({
            key: moreKey,
            bx: mx,
            by: my,
            z: -30,
            role: 'more',
            cls: 'fw-more-node',
            delay: 360,
            onClick: () => open('k', ki),
            html: `<span class="fw-more-pill">${say(`+ ${famWords.length - shown.length} more words with ${escHtml(ch)} →`, `${escHtml(ch)} の言葉 あと${famWords.length - shown.length} →`)}</span>`,
          });
        }
      }
    });

    // 4. SHARED RADICAL ARCH BOND
    if (hubNodes.length >= 2) {
      for (let a = 0; a < hubNodes.length; a++) {
        for (let b = a + 1; b < hubNodes.length; b++) {
          const A = hubNodes[a], B = hubNodes[b];
          if (A.ki == null || B.ki == null) continue;
          const pa = starRecords[A.ki].radPart;
          const pb = starRecords[B.ki].radPart;
          if (pa < 0 || pb < 0) continue;
          const ca = parts[pa]?.[0], cb = parts[pb]?.[0];
          if (!ca || !cb || (VARIANT[ca] || ca) !== (VARIANT[cb] || cb)) continue;
          const gloss = parts[pa]?.[2] || parts[pb]?.[2] || '';
          state.edges.push({ aKey: A.node.key, bKey: B.node.key, kind: 'bond', bow: -145 });
          addNode({
            key: `bond:${a}:${b}`,
            bx: 0,
            by: -215,
            z: 24,
            role: 'bond',
            cls: 'fw-bond-badge',
            delay: 240,
            onClick: () => open('p', pa),
            html: say(`✦ Both carry <b>${escHtml(ca === cb ? ca : `${ca}·${cb}`)}</b> ${gloss ? `(${escHtml(gloss)})` : ''}`, `✦ どちらにも <b>${escHtml(ca === cb ? ca : `${ca}・${cb}`)}</b>`),
          });
          break;
        }
      }
    }

    // 5. V14 LOWER LEXICAL DELINEATION SANCTUARY (near.json + official 異字同訓 ONLY!)
    const wordRels = lexEngine.getWordRelations(wi);
    addLexicalDelineationShelf({
      centreKey: centre.key,
      selfText: wText,
      mode: 'word',
      rels: wordRels,
      by: sentHtml ? 286 : 262,
      z: 10,
      delay: 210,
    });
  }

  // =========================================================================
  // ARCHITECTURE 2: KANJI FRACTAL WORLD — WITH LIVE KANJIVG BRUSH-STROKE CEREMONY!
  // =========================================================================
  function buildKanjiWorld(ki, page = 0, arrival = false) {
    const sr = starRecords[ki];
    if (!sr) return;
    const allWords = sr.words || [];
    const flow = state.flow;
    const perPage = flow ? 6 : 5;
    const totalPages = Math.max(1, Math.ceil(allWords.length / perPage));
    const safePage = ((page % totalPages) + totalPages) % totalPages;
    const pageWords = allWords.slice(safePage * perPage, safePage * perPage + perPage);

    const onStr = sr.on.slice(0, 3).join('・');
    const kunHtml = cleanKunHtml(sr.kun, 2);
    const rdHtml = [escHtml(onStr), kunHtml].filter(Boolean).join(' / ');
    const visit = state.trail.at(-1), parent = state.trail.at(-2);
    const context = flow && visit?.id === ki ? readingContext(parent, visit, pageWords, data) : null;
    const source = flow ? context?.left : (visit?.id === ki ? sourceReading(parent, visit, data) : null);
    const marked = (s, i, count) => escHtml(s.slice(0, i)) +
      `<u class="fw-heard">${escHtml(s.slice(i, i + count))}</u>` + escHtml(s.slice(i + count));
    const markedKana = (s, p) => p ? marked(s, p.at, p.kana.length) : escHtml(s);
    function sourceLine() {
      if (!source) return '';
      const { text, reading, part, ch, offset } = source;
      const target = say(`Back to the sentence with ${text}, ${reading}. `, `「${text}（${reading}）」の例文に戻る。`);
      const relation = part ? say(`${ch} reads ${part.kana} in this word.`, `この言葉では「${ch}」は「${part.kana}」。`)
        : say('Whole word reading.', '言葉全体の読み。');
      const back = escHtml(target + relation).replace(/"/g, '&quot;');
      if (context) return `<button type="button" data-fw-source aria-label="${back}">
        <span class="fw-carried-word" lang="ja"><span aria-hidden="true">↶ </span>${marked(text, offset, ch.length)}</span>
        <span class="fw-carried-reading" lang="ja">${markedKana(reading, part)}</span>
      </button>`;
      return `<button type="button" data-fw-source aria-label="${back}">↶ <span lang="ja">${marked(text, offset, ch.length)}　${markedKana(reading, part)}</span></button>`;
    }
    function returnToLine(e) {
      e.stopPropagation();
      if (!e.currentTarget.isConnected || state.trail.at(-1) !== visit || !source ||
          state.trail.at(-2) !== parent || !sourceReading(parent, visit, data)) return;
      stepBack();
      if (state.trail.at(-1) === parent && !Number.isInteger(visit.source?.titleAt))
        nodesEl.querySelector('[data-follow-sky]')?.focus({ preventScroll: true });
    }
    function nearbyReading(wi, w) {
      if (!source?.part) return escHtml(w[1]);
      const same = wordPieces(wi, data)?.parts.filter(p => p.ch === sr.ch);
      return markedKana(w[1], same?.length === 1 ? same[0] : null);
    }
    const radChar = sr.radPart >= 0 ? parts[sr.radPart]?.[0] : '';
    const radGloss = sr.radPart >= 0 ? (parts[sr.radPart]?.[2] || parts[sr.radPart]?.[1] || '') : '';
    const isKnown = callbacks.isKanjiKnown?.(sr.ch);
    const isMounted = Boolean(callbacks.isMounted);
    const canOpenNative = Boolean(callbacks.canOpen?.({ kind: 'kanji', char: sr.ch }));

    const ordinary = sr.kun[0]?.replace(/\./g, '') || sr.on[0] || '';
    const own = /^[ぁ-ゖァ-ヶー]+$/u.test(ordinary) ? { kind: 'kanji', word: sr.ch, text: ordinary } : null;
    const listen = (s) => say(`Listen to ${s}`, `${s}を聞く`);
    const strokeMeta = getCachedStrokes()?.meta?.[sr.ch];
    const metaTags = [];
    if (strokeMeta?.jlpt) metaTags.push(strokeMeta.jlpt);
    if (strokeMeta?.g) metaTags.push(strokeMeta.g <= 6 ? say(`Grade ${strokeMeta.g}`, `小${strokeMeta.g}`) : say('Jōyō', '常用'));
    const soundRowHtml = buildPhoneticRowHtml(ki, sr);
    const wordsPager = `<button type="button" class="fw-pill-btn" data-k-next>${say('Words', '言葉')} ${safePage + 1} / ${totalPages} →</button>`;

    // Keep the visible gloss attached to its whole word. A kanji lookup is
    // still one deliberate action away, alongside the isolated reading.
    const headword = item => `<span class="fw-in-word">${marked(item.text, item.offset, item.ch.length)}</span>　` +
      `<span class="fw-in-reading">${markedKana(item.reading, item.part)}</span>`;
    const pairedLines = () => {
      if (!context) return '';
      const { left, right } = context;
      const titles = new Set();
      const line = (item) => {
        if (!item.line) return '';
        const { artId, jaText, start } = item.line;
        const art = artId >= 0 ? articles?.get(artId) : null;
        const title = art && art[0] === artId ? note(art[2])
          : artId === -2 ? say('Tanaka Corpus', '田中コーパス')
          : artId === -3 ? say('ja.wikinews', 'ウィキニュース')
          : artId === -1 ? say('Bunki', '文机') : '';
        if (!title) return '';
        titles.add(title);
        const at = marked(item.text, item.offset, item.ch.length);
        const words = setPhrases([
          { t: jaText.slice(0, start), cut: escHtml },
          { t: item.text, html: `<b>${at}</b>` },
          { t: jaText.slice(start + item.text.length), cut: escHtml },
        ]);
        return `<p lang="ja" class="fw-paired-line">${words}</p>`;
      };
      const first = line(left);
      const second = first && right ? line(right) : '';
      if (!right && !first) return '';
      const label = right ? say('Compare', '読み比べ') : say('Read the sentence', '例文を読む');
      const name = right ? say(
        `Compare ${left.text} and ${right.text}. ${left.ch} reads ${left.part.kana} in ${left.text} and ${right.part.kana} in ${right.text}.`,
        `「${left.ch}」の読み比べ。「${left.text}」では「${left.part.kana}」、「${right.text}」では「${right.part.kana}」。`) : label;
      const mark = right ? `<span class="fw-pair-preview" lang="ja">${headword(right)}</span>` : '';
      // These are two written portions in witnessed words. Do not imply
      // a sound change when the words differ but the kana are identical.
      const different = right && left.part.kana !== right.part.kana;
      const result = !right ? label : different
        ? say(`Different kana for ${left.ch}`, `「${left.ch}」のかなが違う`) : say(`Same kana for ${left.ch}`, `「${left.ch}」のかなは同じ`);
      const src = titles.size ? `<details class="fw-pair-sources"><summary>${say('Sources', '出典')}</summary>${[...titles].map(escHtml).join(' · ')}</details>` : '';
      // The selected full word, exact sound and gloss already head the page.
      // A second heading belongs only to the second entry, once it opens.
      const other = right ? `<div class="fw-paired-entry is-other">
          <b lang="ja">${headword(right)}</b>
          ${mean(right.gloss) ? `<span lang="en">${escHtml(right.gloss)}</span>` : ''}
          ${second}
        </div>` : '';
      return `<details class="fw-pair${right ? (different ? ' has-change' : ' has-match') : ''}">
        <summary aria-label="${escHtml(name).replace(/"/g, '&quot;')}"><span class="fw-closed-label">${label}</span> ${mark}<span class="fw-open-label">${escHtml(result)}</span></summary>
        ${first ? `<div class="fw-paired-entry">${first}</div>` : ''}
        ${other}
        ${src}
      </details>`;
    };
    const dictionary = `
          <div class="fw-k-rd">${context ? `<b lang="ja">${escHtml(sr.ch)}</b>　` : sourceLine()}${rdHtml || '—'}</div>
          ${mean(sr.meaning) ? `<div class="fw-k-mean">${escHtml(sr.meaning)}</div>` : ''}
          <div class="fw-k-sub">
            ${radChar ? `${say('Radical', '部首')} <button type="button" class="fw-inline-link" data-open-part="${sr.radPart}"><b>${escHtml(radChar)}</b>${mean(radGloss) ? ` (${escHtml(radGloss)})` : ''}</button>${state.flow ? '' : ' · '}` : ''}
            ${sr.strokes}画 · ${say(`${allWords.length} words`, `言葉${allWords.length}`)}${metaTags.length ? ` · ${escHtml(metaTags.join(' · '))}` : ''}
          </div>
          ${soundRowHtml}`;
    const plate = !context ? dictionary : `
          <div class="fw-k-rd">${sourceLine()}${source.part ? '' : say('Whole word reading', '言葉全体の読み')}</div>
          ${mean(context.left.gloss) ? `<div class="fw-k-mean fw-word-gloss" lang="en" role="group" aria-label="Word">${escHtml(context.left.gloss)}</div>` : ''}
          ${pairedLines()}`;

    const centre = addNode({
      key: `k:${ki}`,
      bx: 0,
      by: -52,
      z: 20,
      role: 'centre',
      cls: context ? 'fw-centre-kanji is-word-child' : 'fw-centre-kanji',
      delay: 0,
      html: `
        <div class="fw-kanji-halo" data-stroke-stage>
          <canvas class="fw-hero-cv"></canvas>
          <span class="fw-stroke-counter is-hidden" data-stroke-cnt></span>
        </div>
        <div class="fw-kanji-plate">
          ${plate}
          ${actionsHtml([
            `<button type="button" class="fw-pill-btn is-accent" data-fw-trace>${say('筆 Stroke order', '筆 書き順')}</button>`,
            source
              ? `<button type="button" class="fw-pill-btn" data-ear-own data-fw-speak aria-label="${escHtml(listen(source.text))}">♪ <span lang="ja" class="sky-voice-text">${escHtml(source.text)}</span></button>`
              : `<button type="button" class="fw-pill-btn" data-ear-own data-fw-speak>${say('♪ Listen', '♪ 聞く')}</button>`,
            canOpenNative ? `<button type="button" class="fw-pill-btn is-native" data-open-native>${say('Open page ↗', '開く ↗')}</button>` : '',
          ], [
            context ? `<div class="fw-dictionary">${dictionary}</div>` : '',
            `<button type="button" class="fw-pill-btn" data-fw-step>${say('One stroke →', '一画ずつ →')}</button>`,
            source && own ? `<button type="button" class="fw-pill-btn" data-ear-own data-fw-isolated aria-label="${escHtml(listen(ordinary))}">♪ <span lang="ja" class="sky-voice-text">${escHtml(ordinary)}</span></button>` : '',
            (!isMounted) ? `<button type="button" class="fw-pill-btn${isKnown ? ' is-known' : ''}" data-fw-known>${isKnown ? say('✓ Known', '✓ 覚えた') : say('Mark known', '覚えた')}</button>` : '',
            (totalPages > 1 && !flow) ? wordsPager : '',
            `<button type="button" class="fw-pill-btn" data-fly-corridor="${ki}">${say('Its family', '仲間を見る')}</button>`,
          ], context ? sr.ch : '')}
        </div>
      `,
    });

    const sourceDoor = centre.el.querySelector('[data-fw-source]');
    sourceDoor?.addEventListener('click', returnToLine);
    const sheet = centre.el.querySelector('.fw-pair');
    if (sourceDoor && sheet) {
      let reveal = null;
      sheet.addEventListener('toggle', e => {
        if (e.target !== sheet || !sheet.isConnected || sig.aborted ||
            state.trail.at(-1) !== visit || state.trail.at(-2) !== parent) return;
        if (sheet.open) {
          reveal = fitReading(nodesEl, sourceDoor, sheet);
        } else {
          // Respect a hand which moved the page after opening it.
          if (reveal && Math.abs(nodesEl.scrollTop - reveal.to) < 1) nodesEl.scrollTop = reveal.from;
          reveal = null;
        }
      });
    }
    const stageBox = centre.el.querySelector('[data-stroke-stage]');
    const cntEl = centre.el.querySelector('[data-stroke-cnt]');
    const hero = centre.el.querySelector('canvas');
    let painted = false;
    const paintHero = () => {
      if (painted) return;
      renderHeroKanjiCanvas(hero, sr.ch, 158);
      painted = true;
    };

    const player = createStrokeOrderPlayer({
      beforeTrace: paintHero,
      containerEl: stageBox,
      ch: sr.ch,
      onProgress(done, total) {
        if (state.activeStrokePlayer !== player || !cntEl) return;
        cntEl.textContent = `${done} / ${total}画`;
        cntEl.classList.remove('is-hidden');
      },
      onComplete(ok) {
        if (state.activeStrokePlayer !== player) return;
        const traceBtn = centre.el.querySelector('[data-fw-trace]');
        if (traceBtn) traceBtn.textContent = ok ? say('筆 Again', '筆 もう一度') : say('筆 No strokes yet', '筆 なし');
      },
    });
    state.activeStrokePlayer = player;

    const closeTrace = () => {
      if (state.activeStrokePlayer !== player || !stageBox.classList.contains('is-tracing')) return false;
      if (!stageBox.classList.contains('has-ink-relief')) return false;
      player.closeTrace();
      cntEl?.classList.add('is-hidden');
      const traceBtn = centre.el.querySelector('[data-fw-trace]');
      if (traceBtn) traceBtn.textContent = say('筆 Stroke order', '筆 書き順');
      return true;
    };
    state.activeTrace = { player, close: closeTrace };

    const mountRelief = (strokesData) => {
      if (state.activeStrokePlayer !== player) return;
      const mounted = mountInkRelief(stageBox, {
        ch: sr.ch,
        paths: strokesData?.strokes?.[sr.ch],
        radical: radChar,
        components: (sr.parts || []).map((i) => parts[i]?.[0]),
        say,
      });
      if (mounted) state.activeInkRelief = mounted;
    };
    const cachedStrokes = getCachedStrokes();
    if (cachedStrokes) mountRelief(cachedStrokes);
    else loadKanjiStrokes().then(mountRelief).catch(() => {});
    // The relief hides its canvas until stroke order begins. Keep the
    // exact box for an immediate reversal. A cold or invalid relief needs
    // a visible character in this frame, just like a normal open.
    if (arrival && state.activeInkRelief) {
      hero.style.width = hero.style.height = '158px';
    } else paintHero();

    const runTrace = (e) => {
      e.stopPropagation();
      if (e.currentTarget === stageBox && closeTrace()) return;
      if (state.activeStrokePlayer !== player) return;
      const traceBtn = centre.el.querySelector('[data-fw-trace]');
      if (traceBtn) traceBtn.textContent = say('筆 Writing…', '筆 書いています');
      callbacks.onPhoneticPing?.(ki);
      player.play();
    };
    stageBox.addEventListener('click', runTrace);
    centre.el.querySelector('[data-fw-trace]')?.addEventListener('click', runTrace);
    centre.el.querySelector('[data-fw-step]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.activeStrokePlayer !== player) return;
      player.step();
    });

    centre.el.querySelector('[data-open-part]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      open('p', Number(e.currentTarget.dataset.openPart));
    });
    centre.el.querySelectorAll('[data-open-k]').forEach((b) => {
      b.addEventListener('mouseenter', () => callbacks.onPhoneticPing?.(Number(b.dataset.sndSeed || 0)));
      b.addEventListener('click', (e) => { e.stopPropagation(); open('k', Number(b.dataset.openK)); });
    });
    centre.el.querySelector('[data-fw-speak]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const current = source && state.trail.at(-1) === visit && state.trail.at(-2) === parent
        ? sourceReading(parent, visit, data) : null;
      const exact = current && current.text === source.text && current.reading === source.reading;
      callbacks.onSpeak?.(e, source ? (exact ? { kind: 'word', word: source.text, text: source.reading } : null) : own);
    });
    centre.el.querySelector('[data-fw-isolated]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onSpeak?.(e, own);
    });
    centre.el.querySelector('[data-open-native]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onOpenNative?.({ kind: 'kanji', char: sr.ch });
    });
    centre.el.querySelector('[data-fw-known]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const nowKnown = callbacks.onToggleKnownChars?.([sr.ch]);
      e.currentTarget.classList.toggle('is-known', Boolean(nowKnown));
      e.currentTarget.textContent = nowKnown ? say('✓ Known', '✓ 覚えた') : say('Mark known', '覚えた');
    });
    const nextWords = (e) => {
      e.stopPropagation();
      open('k', ki, { page: safePage + 1, keepTrail: true });
    };
    centre.el.querySelector('[data-k-next]')?.addEventListener('click', nextWords);
    centre.el.querySelector('[data-fly-corridor]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      close();
      callbacks.onFlyToKanji?.(ki);
    });

    // 2. LEFT & RIGHT STRUCTURAL WINGS: COMPONENT PARTS (部品) + KIN KANJI
    const wings = [];
    const wing = draw => { if (arrival) wings.push(draw); else draw(); };
    const compParts = (sr.parts || []).slice(0, 4);
    if (compParts.length > 0) {
      const WING_POS = {
        1: [[-380, -56, 'left']],
        2: [[-385, -56, 'left'], [385, -56, 'right']],
        3: [[-405, -142, 'left'], [405, -56, 'right'], [-405, 58, 'left']],
        4: [[-405, -148, 'left'], [405, -148, 'right'], [-405, 54, 'left'], [405, 54, 'right']],
      };
      const usedKin = new Set([ki]);

      compParts.forEach((pi, pIdx) => wing(() => {
        const p = parts[pi];
        if (!p) return;
        const [px, py, side] = WING_POS[compParts.length][pIdx];
        const isRad = pi === sr.radPart;
        const isSnd = pi === sr.soundPart;
        const asK = p[3];
        const pKey = `p:${pi}:${pIdx}`;

        const roleTag = isRad ? `<span class="fw-role-tag is-rad">${say('RADICAL 部首', '部首')}</span>`
          : isSnd ? `<span class="fw-role-tag is-snd">${say('SOUND 音', '音')} ${escHtml(sr.soundReading)}</span>`
          : `<span class="fw-role-tag">${say('PART 部品', '部品')}</span>`;

        addNode({
          key: pKey,
          bx: px,
          by: py,
          z: 38,
          role: 'part-hub',
          cls: `fw-part-hub${isRad ? ' is-rad' : isSnd ? ' is-snd' : ''}`,
          delay: 75 + pIdx * 55,
          onClick: () => (asK >= 0 && asK !== ki ? open('k', asK) : open('p', pi)),
          html: `
            ${roleTag}
            <div class="fw-part-glyph">${escHtml(p[0])}</div>
            <div class="fw-part-gloss">${escHtml(isSnd && sr.soundReading ? say(`sound ${sr.soundReading}`, note(p[1])) : (mean(p[2]) || note(p[1]) || say('component', '')))}</div>
            <div class="fw-part-cnt">${say(`${(partToKanji[pi] || []).length} kanji`, `漢字${(partToKanji[pi] || []).length}字`)}</div>
          `,
        });
        state.edges.push({ aKey: centre.key, bKey: pKey, kind: 'cord', bow: py < 0 ? -14 : 14 });

        const kinList = (partToKanji[pi] || []).filter((x) => !usedKin.has(x)).slice(0, compParts.length >= 3 ? 3 : 4);
        const KIN_ARC = compParts.length >= 3
          ? [[-205, -62], [-232, 0], [-205, 62]]
          : [[-200, -132], [-240, -46], [-240, 44], [-200, 128]];

        kinList.forEach((kki, q) => {
          usedKin.add(kki);
          const ks = starRecords[kki];
          if (!ks) return;
          const [kx, ky] = KIN_ARC[q];
          const kKey = `kin:${pIdx}:${kki}`;
          addNode({
            key: kKey,
            bx: px + (side === 'right' ? -kx : kx),
            by: py + ky,
            z: -36,
            role: 'kin',
            cls: 'fw-kin-kanji',
            delay: 165 + pIdx * 45 + q * 35,
            onClick: () => open('k', kki),
            html: `
              <span class="fw-kin-ch">${escHtml(ks.ch)}</span>
              ${kinLine(ks)}
            `,
          });
          state.edges.push({ aKey: pKey, bKey: kKey, kind: 'fam', bow: ky > 0 ? 12 : -12 });
        });
      }));
    } else {
      const selfPartIdx = sr.radPart >= 0 ? sr.radPart : partIdxByChar.get(sr.ch);
      const builtFrom = (selfPartIdx != null ? (partToKanji[selfPartIdx] || []) : [])
        .filter((x) => x !== ki)
        .slice(0, 8);
      const LEFT_ARC = [[-360, -162], [-420, -82], [-420, 2], [-360, 82]];
      const RIGHT_ARC = [[360, -162], [420, -82], [420, 2], [360, 82]];

      if (builtFrom.length) wing(() => builtFrom.slice(0, 4).forEach((dki, q) => {
        const ds = starRecords[dki];
        const [dx, dy] = LEFT_ARC[q];
        const key = `derL:${dki}`;
        addNode({
          key, bx: dx, by: dy, z: -28, role: 'kin', cls: 'fw-kin-kanji',
          delay: 110 + q * 35,
          onClick: () => open('k', dki),
          html: `<span class="fw-kin-ch">${escHtml(ds.ch)}</span>${kinLine(ds)}`,
        });
        state.edges.push({ aKey: centre.key, bKey: key, kind: 'cord', bow: dy > 0 ? 14 : -14 });
      }));
      if (builtFrom.length > 4) wing(() => builtFrom.slice(4, 8).forEach((dki, q) => {
        const ds = starRecords[dki];
        const [dx, dy] = RIGHT_ARC[q];
        const key = `derR:${dki}`;
        addNode({
          key, bx: dx, by: dy, z: -28, role: 'kin', cls: 'fw-kin-kanji',
          delay: 140 + q * 35,
          onClick: () => open('k', dki),
          html: `<span class="fw-kin-ch">${escHtml(ds.ch)}</span>${kinLine(ds)}`,
        });
        state.edges.push({ aKey: centre.key, bKey: key, kind: 'cord', bow: dy > 0 ? -14 : 14 });
      }));
    }

    const words = () => {
      // 3. UPPER LIVING WORD CRESCENT (compounds built with this kanji!)
      const NORTH_SLOTS = [
        [0, -326], [-192, -304], [192, -304], [-375, -258], [375, -258],
      ];

      pageWords.forEach((wi, q) => {
        const w = wordRows[wi];
        if (!w) return;
        const [wx, wy] = NORTH_SLOTS[q] || [0, -320];
        const wKey = `kw:${wi}`;
        addNode({
          key: wKey,
          bx: wx,
          by: wy,
          z: -32,
          role: 'ownword',
          cls: `fw-arc-word${w[3] >= 4 ? ' is-gold' : ''}`,
          delay: 120 + q * 28,
          onClick: (e) => {
            if (source && wi === parent.id) return returnToLine(e);
            const step = state.trail[state.trail.length - 1];
            if (state.flow && step?.kind === 'k' && step.id === ki) {
              const text = e.currentTarget.querySelector('.fw-sw-text').getBoundingClientRect();
              const area = nodesEl.getBoundingClientRect();
              step.chosenRow = { wi, page: step.page, top: nodesEl.scrollTop,
                mid: text.top + text.height / 2 - area.top };
            }
            open('w', wi);
          },
          html: `
            <span class="fw-sw-furi">${nearbyReading(wi, w)}</span>
            <span class="fw-sw-text">${highlightChar(w[0], sr.ch)}</span>
            ${glossLine(w[2])}
          `,
        });
        state.edges.push({ aKey: centre.key, bKey: wKey, kind: 'fam', bow: wx > 0 ? -12 : 12 });
      });
      if (flow && totalPages > 1) {
        const more = addNode({ key: 'kwmore', bx: 0, by: 0, role: 'more', cls: 'fw-more-node is-words', delay: 260, html: wordsPager });
        more.el.querySelector('[data-k-next]').addEventListener('click', nextWords);
      }
    };

    const shelf = () => {
      // 4. V14 LOWER LEXICAL DELINEATION SANCTUARY (near.json + official 異字同訓 ONLY!)
      const kanjiRels = lexEngine.getKanjiRelations(ki);
      addLexicalDelineationShelf({
        centreKey: centre.key,
        selfText: sr.ch,
        mode: 'kanji',
        rels: kanjiRels,
        by: 274,
        z: 10,
        delay: 200,
      });
    };

    if (arrival) spreadRows([words, ...wings, shelf]);
    else { words(); shelf(); }
  }

  // =========================================================================
  // ARCHITECTURE 3: PART / RADICAL FRACTAL WORLD
  // =========================================================================
  function buildPartWorld(pi, page = 0) {
    const p = parts[pi];
    if (!p) return;
    const [pChar, pRead, pGloss, asKanji] = p;
    const allKanji = partToKanji[pi] || [];
    const perPage = 16;
    const totalPages = Math.max(1, Math.ceil(allKanji.length / perPage));
    const safePage = ((page % totalPages) + totalPages) % totalPages;
    const slice = allKanji.slice(safePage * perPage, safePage * perPage + perPage);

    const centre = addNode({
      key: `p:${pi}`,
      bx: 0,
      by: 0,
      z: 22,
      role: 'centre',
      cls: 'fw-centre-part',
      delay: 0,
      html: `
        <div class="fw-part-seal">${escHtml(pChar)}</div>
        <div class="fw-part-meta">
          <div class="fw-k-rd">${escHtml(note(pRead) || say('component', '部品'))}</div>
          ${inJa() ? '' : `<div class="fw-k-mean">${escHtml(pGloss || 'visual part')}</div>`}
          <div class="fw-k-sub">${say(`${allKanji.length} kanji built with ${escHtml(pChar)}`, `${escHtml(pChar)} のある漢字 ${allKanji.length}字`)}</div>
          <div class="fw-centre-actions">
            ${asKanji >= 0 ? `<button type="button" class="fw-pill-btn" data-open-k="${asKanji}">${say(`Open ${escHtml(pChar)} as a kanji →`, `漢字の ${escHtml(pChar)} へ →`)}</button>` : ''}
            ${totalPages > 1 ? `<button type="button" class="fw-pill-btn" data-p-next>${say('Page', 'ページ')} ${safePage + 1} / ${totalPages} →</button>` : ''}
          </div>
        </div>
      `,
    });
    centre.el.querySelector('[data-open-k]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      open('k', Number(e.currentTarget.dataset.openK));
    });
    centre.el.querySelector('[data-p-next]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      open('p', pi, { page: safePage + 1, keepTrail: true });
    });

    const inner = slice.slice(0, 6);
    inner.forEach((kki, q) => {
      const ks = starRecords[kki];
      if (!ks) return;
      const ang = -Math.PI / 2 + (q / Math.max(1, inner.length)) * Math.PI * 2;
      const ix = Math.cos(ang) * 295;
      const iy = Math.sin(ang) * 205;
      const key = `pkI:${kki}`;
      addNode({
        key, bx: ix, by: iy, z: 16, role: 'kin', cls: 'fw-kin-kanji is-gold-ring',
        delay: 75 + q * 35,
        onClick: () => open('k', kki),
        html: `
          <span class="fw-kin-rd">${escHtml(ks.on[0] || cleanKun(ks.kun, 1))}</span>
          <span class="fw-kin-ch">${escHtml(ks.ch)}</span>
          ${kinLine(ks)}
        `,
      });
      state.edges.push({ aKey: centre.key, bKey: key, kind: 'cord', bow: 0 });
    });

    const outer = slice.slice(6, 16);
    outer.forEach((kki, q) => {
      const ks = starRecords[kki];
      if (!ks) return;
      const ang = -Math.PI / 2 + ((q + 0.5) / Math.max(1, outer.length)) * Math.PI * 2;
      const ox = Math.cos(ang) * 535;
      const oy = Math.sin(ang) * 320;
      const key = `pkO:${kki}`;
      addNode({
        key, bx: ox, by: oy, z: -38, role: 'kin', cls: 'fw-kin-kanji',
        delay: 165 + q * 28,
        onClick: () => open('k', kki),
        html: `
          <span class="fw-kin-ch">${escHtml(ks.ch)}</span>
          ${kinLine(ks)}
        `,
      });
      state.edges.push({ aKey: centre.key, bKey: key, kind: 'fam', bow: 10 });
    });
  }

  // =========================================================================
  // ARCHITECTURE 4: GRAMMAR / PARTICLE FRACTAL WORLD
  // =========================================================================
  function buildGrammarWorld(gi) {
    const g = grammarList[gi];
    if (!g) return;

    const linkedWIs = [];
    const seenW = new Set();
    for (const wt of (g.words || [])) {
      const wi = wordByText.get(wt);
      if (wi != null && !seenW.has(wi)) { seenW.add(wi); linkedWIs.push(wi); }
    }

    const linkedTexts = linkedWIs.map((wi) => ({ wi, text: wordRows[wi][0] })).sort((a, b) => b.text.length - a.text.length);
    const exHtml = (g.ex || []).slice(0, 2).map(([ja, en]) => {
      let rest = ja || '';
      const out = [];
      while (rest.length) {
        let bestAt = -1, bestHit = null;
        for (const item of linkedTexts) {
          const at = rest.indexOf(item.text);
          if (at >= 0 && (bestAt < 0 || at < bestAt)) { bestAt = at; bestHit = item; }
        }
        if (!bestHit) { out.push({ t: rest, cut: escHtml }); break; }
        if (bestAt > 0) out.push({ t: rest.slice(0, bestAt), cut: escHtml });
        out.push({ t: bestHit.text, html: `<button type="button" class="fw-sent-word-btn" data-open-w="${bestHit.wi}">${escHtml(bestHit.text)}</button>` });
        rest = rest.slice(bestAt + bestHit.text.length);
      }
      return `
        <div class="fw-g-ex">
          <div class="fw-sent-ja">${setPhrases(out)}</div>
          ${en && !inJa() ? `<div class="fw-sent-en">${escHtml(en)}</div>` : ''}
        </div>
      `;
    }).join('');

    const centre = addNode({
      key: `g:${gi}`,
      bx: 0,
      by: 26,   // (clear of the five grammar points above it)
      z: 22,
      role: 'centre',
      cls: 'fw-centre-grammar',
      delay: 0,
      html: `
        <div class="fw-badge-row">
          <span class="fw-kind-tag is-gram">${say('GRAMMAR', '文法')}</span>
          <span class="fw-jlpt-tag is-gram">${escHtml(g.lv || 'JLPT')}</span>
        </div>
        <div class="fw-gram-title">${escHtml(g.p)}</div>
        ${mean(g.mEn) ? `<div class="fw-gloss">${escHtml(g.mEn)}</div>` : ''}
        ${g.mJa ? `<div class="fw-gram-ja">${phrasesHtml(g.mJa, escHtml)}</div>` : ''}
        ${g.form ? `<div class="fw-gram-form"><span class="fw-form-tag">${say('Form', '形')}</span> <span class="fw-form-ja">${phrasesHtml(g.form, escHtml)}</span></div>` : ''}
        ${exHtml ? `<div class="fw-g-ex-list">${exHtml}</div>` : ''}
        <div class="fw-centre-actions">
          <button type="button" class="fw-pill-btn" data-fw-exit>← ${escHtml(callbacks.getOriginLabel?.() || say('Night sky', '夜空'))}</button>
        </div>
      `,
    });

    centre.el.querySelectorAll('[data-open-w]').forEach((b) => {
      b.addEventListener('click', (e) => { e.stopPropagation(); open('w', Number(b.dataset.openW)); });
    });
    centre.el.querySelector('[data-fw-exit]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      close();
    });

    const WING_WORDS = [
      [-430, -135], [430, -135],
      [-465, -25],  [465, -25],
      [-450, 88],   [450, 88],
      [-395, 198],  [395, 198],
    ];
    linkedWIs.slice(0, 8).forEach((wi, q) => {
      const w = wordRows[wi];
      if (!w) return;
      const [wx, wy] = WING_WORDS[q];
      const side = wx < 0 ? 'left' : 'right';
      const wKey = `gw:${wi}`;
      addNode({
        key: wKey,
        bx: wx,
        by: wy,
        z: 10,
        role: 'subword',
        cls: `fw-subword is-gram-word is-align-${side}`,
        delay: 110 + q * 40,
        onClick: () => open('w', wi),
        html: `
          <span class="fw-sw-furi">${escHtml(w[1])}</span>
          <span class="fw-sw-text">${escHtml(w[0])}</span>
          ${glossLine(w[2])}
        `,
      });
      state.edges.push({ aKey: centre.key, bKey: wKey, kind: 'gram', bow: wy > 0 ? 14 : -14 });
    });

    const sibs = [];
    for (let i = 0; i < grammarList.length && sibs.length < 5; i++) {
      if (i === gi) continue;
      if (grammarList[i].lv === g.lv) sibs.push(i);
    }
    const SIB_X = [-380, -195, 0, 195, 380];
    sibs.forEach((sgi, q) => {
      const sg = grammarList[sgi];
      const sx = SIB_X[q];
      const sy = -295 + Math.abs(sx) * 0.14;
      const key = `gsib:${sgi}`;
      addNode({
        key, bx: sx, by: sy, z: -42, role: 'sem', cls: 'fw-gram-sib',
        delay: 170 + q * 40,
        onClick: () => open('g', sgi),
        html: `
          <span class="fw-sem-tag">${escHtml(sg.lv)}</span>
          <span class="fw-sem-word">${escHtml(sg.p)}</span>
          ${mean(sg.mEn) ? `<span class="fw-sem-note">${escHtml(sg.mEn)}</span>` : ''}
        `,
      });
      state.edges.push({ aKey: centre.key, bKey: key, kind: 'sem', bow: sx > 0 ? -16 : 16 });
    });
  }

  function chosenRow() {
    const step = state.trail[state.trail.length - 1];
    const saved = step?.chosenRow;
    if (!state.flow || !saved || state.cur?.kind !== 'k' || step.kind !== 'k' ||
        step.id !== state.cur.id || saved.page !== state.cur.page) return null;
    const el = state.nodes.find(n => n.key === 'kw:' + saved.wi)?.el;
    return el ? { el, saved } : null;
  }

  function restoreRow() {
    const row = chosenRow();
    if (!row) return;
    const { el, saved } = row;
    // The tapped row already belongs to this visit. No delayed second entrance.
    el.classList.add('is-return-row');
    if (saved.top <= 0) return;
    nodesEl.scrollTop = saved.top;
    const area = nodesEl.getBoundingClientRect();
    const text = el.querySelector('.fw-sw-text').getBoundingClientRect();
    const ruby = el.querySelector('.fw-sw-furi').getBoundingClientRect();
    const scale = area.height / nodesEl.offsetHeight;
    if (!(scale > 0) || !Number.isFinite(scale) || !text.height) return;
    // Preserve the text's centre in the scrollport across a reflow. Allow for
    // both ends of the existing scroll mask and keep its reading with it.
    const here = text.top + text.height / 2 - area.top;
    const low = text.top + text.height / 2 - ruby.top + 14 * scale;
    const high = area.height - 20 * scale - text.height / 2;
    if (low <= high) nodesEl.scrollTop += (here - clamp(saved.mid, low, high)) / scale;
  }

  function open(kind, id, { page = 0, sentIdx = 0, keepTrail = false, earlierVisit = false } = {}) {
    const entering = kind === 'k' && !state.cur && !state.trail.length && !keepTrail && !earlierVisit && page === 0;
    const returning = kind === 'k' && (earlierVisit || state.cur?.kind !== 'k' || state.cur.id !== id);
    const tail = state.trail[state.trail.length - 1];
    if (state.flow && state.cur?.kind === 'w' && tail?.kind === 'w' && state.cur.id === tail.id)
      tail.wordTop = nodesEl.scrollTop;
    const remembered = kind === 'w' ? state.trail.find(s => s.kind === kind && s.id === id)?.wordTop : 0;
    const heldAt = keepTrail && !earlierVisit && state.flow && state.cur?.kind === kind && state.cur.id === id
      ? nodesEl.scrollTop : remembered || 0;
    clearDom();
    state.flow = isFlow();
    stageEl.classList.toggle('is-flow', state.flow);
    state.cur = { kind, id, page, sentIdx };
    state.openAt = performance.now();
    state.tYaw = 0;
    state.tPitch = 0;

    if (!keepTrail) {
      const lbl = labelFor(kind, id);
      const existing = state.trail.findIndex((t) => t.kind === kind && t.id === id);
      if (existing >= 0) {
        state.trail.length = existing + 1;
        state.trail[existing].page = page;
        state.trail[existing].sentIdx = sentIdx;
      } else {
        state.trail.push({ kind, id, label: lbl, page, sentIdx });
        if (state.trail.length > 10) state.trail.shift();
      }
    } else if (state.trail.length) {
      const last = state.trail[state.trail.length - 1];
      last.page = page;
      last.sentIdx = sentIdx;
    }

    const arrival = entering && state.flow && callbacks.receivingInk?.(id) === true;
    if (kind === 'w') buildWordWorld(id, sentIdx);
    else if (kind === 'k') buildKanjiWorld(id, page, arrival);
    else if (kind === 'p') buildPartWorld(id, page);
    else if (kind === 'g') buildGrammarWorld(id);

    const SVG_NS = 'http://www.w3.org/2000/svg';
    state.svgRefs = state.flow ? [] : state.edges.map((e) => {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('class', `fw-edge is-${e.kind}`);
      svgEl.appendChild(path);
      let c0 = null, c1 = null;
      if (e.kind === 'cord' || e.kind === 'gram') {
        c0 = document.createElementNS(SVG_NS, 'circle');
        c0.setAttribute('r', '2.4');
        c0.setAttribute('class', `fw-dot is-${e.kind}`);
        c1 = document.createElementNS(SVG_NS, 'circle');
        c1.setAttribute('r', '2.4');
        c1.setAttribute('class', `fw-dot is-${e.kind}`);
        svgEl.appendChild(c0);
        svgEl.appendChild(c1);
      }
      return { path, c0, c1 };
    });

    stageEl.classList.remove('is-hidden');
    if (arrival) {
      // Batch the host and trail writes before scrollTop flushes layout.
      // startInkArrival reads the actual halo box right after open returns.
      const owner = state.cur;
      renderTrail();
      callbacks.onStateChange?.(owner);
      if (state.cur === owner && !sig.aborted) nodesEl.scrollTop = heldAt;
      return;
    }
    nodesEl.scrollTop = heldAt;
    if (returning) restoreRow();
    renderTrail();

    const owner = state.cur;
    if (!state.flow) requestAnimationFrame(() => {
      if (sig.aborted || state.cur !== owner) return;
      measureNodes();
      state.lastRenderSig = '';
      update(0.016);
    });

    callbacks.onStateChange?.(state.cur);
  }

  // Park one lifted word before close() can release the original sign. The
  // trail stays in this instance. Returning to a component keeps its word parent.
  function parkWord(wi) {
    const saved = state.cur;
    if (saved?.kind !== 'w' || saved.id !== wi || sig.aborted) return null;
    const trail = state.trail;
    const step = trail[trail.length - 1];
    if (!step || step.kind !== 'w' || step.id !== wi) return null;
    step.wordTop = state.flow ? nodesEl.scrollTop : 0;
    state.cur = null;
    state.trail = [];
    clearDom();
    stageEl.classList.add('is-hidden');
    renderTrail();
    callbacks.onStateChange?.(null);
    let used = false;
    return (next = null) => {
      if (used || sig.aborted || state.cur) return false;
      used = true;
      state.trail = trail;
      if (next?.kind === 'k' && starRecords[next.id]) {
        // Even the originally lifted glyph keeps the selected word as parent.
        const id = next.id;
        state.trail.push({ kind: 'k', id, label: labelFor('k', id), page: 0, sentIdx: 0, source: next.source });
        if (state.trail.length > 10) state.trail.shift();
        open('k', id, { keepTrail: true });
      } else if (next?.kind === 'w' && next.id !== wi && wordRows[next.id]) {
        open('w', next.id);
      } else {
        open('w', wi, { page: saved.page, sentIdx: saved.sentIdx, keepTrail: true });
        nodesEl.querySelector('[data-follow-sky]')?.focus({ preventScroll: true });
      }
      return true;
    };
  }

  function close() {
    if (!state.cur) return;
    callbacks.onBeforeClose?.(state.cur, chosenRow()?.el);
    state.cur = null;
    state.trail = [];
    clearDom();
    stageEl.classList.add('is-hidden');
    renderTrail();
    callbacks.onStateChange?.(null);
    callbacks.onClose?.();
  }

  function stepBack() {
    if (!state.cur) return false;
    if (state.activeTrace?.close()) return true;
    if (state.activeInkRelief?.cancelGrip?.()) return true;
    if (state.trail.length > 1) {
      const leaving = state.trail.pop();
      const prev = state.trail[state.trail.length - 1];
      open(prev.kind, prev.id, { page: prev.page || 0, sentIdx: prev.sentIdx || 0, keepTrail: true });
      const at = leaving.source?.titleAt;
      if (prev.kind === 'w' && Number.isInteger(at) && sourceReading(prev, leaving, data)) {
        nodesEl.querySelector(`.fw-word-char[data-title-at="${at}"]`)?.focus({ preventScroll: true });
      }
      return true;
    }
    close();
    return true;
  }

  function clipEdge(node, tx, ty, pad = 10) {
    const dx = tx - node.sx;
    const dy = ty - node.sy;
    const hw = Math.max(24, node.halfW + pad);
    const hh = Math.max(18, node.halfH + pad);
    const k = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh, 1e-6);
    if (k >= 1) return [node.sx, node.sy];
    return [node.sx + dx * k, node.sy + dy * k];
  }

  /** The same world again: its language or the width of the glass has changed. */
  function refresh() {
    if (state.cur) open(state.cur.kind, state.cur.id, { page: state.cur.page || 0, sentIdx: state.cur.sentIdx || 0, keepTrail: true });
  }

  function update(dt) {
    if (!state.cur) return;
    if (state.flow !== isFlow()) { refresh(); return; }
    if (state.flow) return;

    const { w: W, h: H } = hostDims();
    const scale = clamp(Math.min(W / 1600, H / 920), 0.62, 1.08);
    const cx = W * 0.5;
    const cy = H * 0.51;

    const targetYaw = state.tYaw + state.hoverX * 0.055;
    const targetPitch = state.tPitch - state.hoverY * 0.038;
    const alpha = 1 - Math.exp(-Math.min(dt, 0.05) * 9.0);
    state.yaw += (targetYaw - state.yaw) * alpha;
    state.pitch += (targetPitch - state.pitch) * alpha;

    const sig = `${W}x${H}:${state.yaw.toFixed(4)}:${state.pitch.toFixed(4)}:${state.nodes.length}`;
    if (sig === state.lastRenderSig) return;
    state.lastRenderSig = sig;

    const cyw = Math.cos(state.yaw), syw = Math.sin(state.yaw);
    const cpt = Math.cos(state.pitch), spt = Math.sin(state.pitch);
    const D0 = 1450;

    const nodeMap = new Map();
    for (const n of state.nodes) {
      const rx = n.bx * cyw + n.z * syw;
      const rz1 = -n.bx * syw + n.z * cyw;
      const ry = n.by * cpt - rz1 * spt;
      const rz2 = n.by * spt + rz1 * cpt;
      const persp = D0 / (D0 + rz2);

      n.sx = cx + rx * scale * persp;
      n.sy = cy + ry * scale * persp;
      const s = scale * persp;

      n.el.style.transform = `translate3d(${n.sx.toFixed(1)}px, ${n.sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${s.toFixed(4)})`;
      n.el.style.zIndex = `${Math.round(500 - rz2)}`;
      nodeMap.set(n.key, n);
    }

    for (let i = 0; i < state.edges.length; i++) {
      const e = state.edges[i];
      const ref = state.svgRefs?.[i];
      if (!ref) continue;
      const A = nodeMap.get(e.aKey);
      const B = nodeMap.get(e.bKey);
      if (!A || !B) { ref.path.setAttribute('d', ''); continue; }

      if (e.kind === 'bond') {
        const ax = A.sx, ay = A.sy - A.halfH - 8;
        const bx = B.sx, by = B.sy - B.halfH - 8;
        const mx = (ax + bx) * 0.5;
        const my = Math.min(ay, by) + (e.bow || -130) * scale;
        ref.path.setAttribute('d', `M ${ax.toFixed(1)} ${ay.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`);
        continue;
      }

      const padA = e.kind === 'cord' ? 12 : 8;
      const padB = e.kind === 'cord' ? 12 : 8;
      const [x0, y0] = clipEdge(A, B.sx, B.sy, padA);
      const [x1, y1] = clipEdge(B, A.sx, A.sy, padB);
      const dx = x1 - x0, dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      if (len < 12) { ref.path.setAttribute('d', ''); continue; }

      const nx = -dy / len, ny = dx / len;
      const bow = (e.bow || 0) * scale;
      const mx = (x0 + x1) * 0.5 + nx * bow;
      const my = (y0 + y1) * 0.5 + ny * bow;

      ref.path.setAttribute('d', `M ${x0.toFixed(1)} ${y0.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`);
      if (ref.c0 && ref.c1) {
        ref.c0.setAttribute('cx', x0.toFixed(1));
        ref.c0.setAttribute('cy', y0.toFixed(1));
        ref.c1.setAttribute('cx', x1.toFixed(1));
        ref.c1.setAttribute('cy', y1.toFixed(1));
      }
    }
  }

  function triggerStrokePlay() {
    return state.activeStrokePlayer ? state.activeStrokePlayer.play() : Promise.resolve(false);
  }

  function destroy() {
    clearDom();
    ac.abort();
  }

  return {
    open,
    parkWord,
    close,
    stepBack,
    refresh,
    update,
    destroy,
    triggerStrokePlay,
    isOpen: () => Boolean(state.cur),
    getCurrent: () => state.cur,
    getTrail: () => state.trail,
  };
}
