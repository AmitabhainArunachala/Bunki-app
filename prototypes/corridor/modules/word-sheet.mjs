/**
 * Canonical Dependency-Injected WordSheet & Shared Words Inbox (PR-7).
 *
 * Strict invariants:
 *   - ZERO imports from `../corridor.js` or any cyclic seam, and ZERO imports
 *     escaping `modules/` (imports ONLY from zero-import sibling leaves:
 *     `./host.mjs`, `./lexical-relations.mjs`).
 *   - Shared PR-5b pure functions (`projectReadingEncounters`, `wordActionEligibility`,
 *     `projectHistoricalCapturePreview`, `orderNewCardQueue`, intent journal methods)
 *     are passed via dependency injection (`deps`).
 *   - Calm `DESIGN-LAW.md` layout:
 *       * Layer 1 — Headword, reading, core meaning, interactive kanji tiles (>= 18px)
 *       * Layer 2 — V14 `Near` (`sameNative`, `soundsSame`, `similarSound`, `synonyms`)
 *                   + visually separate Official 文化庁 fold
 *                   `「同じ訓読みの漢字の使い分け」` (CC BY 4.0 + URL + no-endorsement,
 *                   NEVER driving app synonyms!)
 *       * Layer 3 — Shared PR-5b Reading Encounters history (repeat taps in same passage
 *                   deduplicated into one context) + Persistent sticky familiarity &
 *                   contextual action footer (`Unknown / Not sure / Know it` epistemic
 *                   taps, synced Intent Journal `Study next` / `Skip` / `Make a card` /
 *                   draft confirm / guarded `Undo(cmdId)` with `pending`/`durable`,
 *                   and voluntary ungraded `Practice once` with 0 FSRS writes & exact
 *                   scroll restoration)
 *       * Layer 4 — ONE collapsed `Sources` disclosure at the foot
 *   - Shared `Words → Reading Encounters` & `Words → Drafts` inbox tabs (including
 *     one-time selectable Historical Captures Preview & non-blocking per-job draft confirmation).
 */

import {
  createLexicalRelationsResolver,
  lookupOfficialIjiDokun,
  normalizeReadingKey,
} from './lexical-relations.mjs';

const WS_IJI_DEFAULT_URL =
  'https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/ijidokun_140221.pdf';

const WS_SIGNAL_LABELS = Object.freeze({
  unknown: ['知らない', 'Unknown'],
  unsure: ['あやふや', 'Not sure'],
  known: ['知っている', 'Know it'],
  lookup: ['調べた', 'Looked up'],
});

const WS_STATUS_LABELS = Object.freeze({
  scheduled: ['復習中', 'In review'],
  pinned: ['次に学ぶ', 'Study next'],
  skipped: ['スキップ中', 'Skipped'],
  'draft-saved': ['保存済み', 'Saved'],
  'in-library-unseen': ['未習', 'Not studied yet'],
  'draft-ready': ['確認するカードあり', 'Card to check'],
  requested: ['カード依頼済み', 'Card requested'],
  'not-in-library': ['カードはまだない', 'No card yet'],
});

const WS_DURABILITY_LABELS = Object.freeze({
  pending: ['まだ同期していない', 'Not synced yet'],
  durable: ['同期済み', 'Synced'],
});

const WS_DRAFT_DISPOSITION_LABELS = Object.freeze({
  save: ['保存済み', 'Saved'],
  'add-to-study': ['学習に追加済み', 'Added to study'],
  'save-and-study-next': ['保存済み・次に学ぶ', 'Saved & studying next'],
  discard: ['破棄済み', 'Dismissed'],
});

function wsSavingLabel(deps, choice) {
  if (choice === 'discard') return wsTx(deps, '破棄しています…', 'Discarding…');
  if (choice === 'save-and-study-next') return wsTx(deps, '次のカードに設定しています…', 'Setting as next card…');
  if (choice === 'add-to-study') return wsTx(deps, '学習に追加しています…', 'Adding to study…');
  return wsTx(deps, '保存しています…', 'Saving…');
}

function wsIsFsrsAdmitted(taskKey, fsrsProjection) {
  if (!taskKey || !fsrsProjection || typeof fsrsProjection !== 'object') return false;
  if (fsrsProjection.tasks?.[taskKey]?.card != null) return true;
  if (fsrsProjection.introductions?.[taskKey] != null) return true;
  return false;
}

function wsResolveOfficialSiblingReading(formWord, other, officialIji, forms, idx) {
  const preferred = normalizeReadingKey(officialIji?.selectedReading || '');
  const attested = other?.readingsBySurface?.[formWord];
  if (preferred && Array.isArray(attested) && attested.includes(preferred)) return preferred;
  if (other?.readingBySurface?.[formWord]) return other.readingBySurface[formWord];
  if (Array.isArray(other?.readings) && other.readings[idx]) return other.readings[idx];
  const groupReads = String(
    officialIji?.reading || String(officialIji?.group || '').replace(/^\d+:/u, ''),
  )
    .split('・')
    .map((r) => normalizeReadingKey(r))
    .filter(Boolean);
  if (groupReads.length === 1) return groupReads[0];
  if (forms.length === groupReads.length && groupReads[idx]) return groupReads[idx];
  const scalars = Array.from(String(formWord || ''));
  let i = scalars.length;
  while (i > 0) {
    const cp = scalars[i - 1].codePointAt(0);
    if (cp >= 0x3041 && cp <= 0x3096) i -= 1;
    else break;
  }
  const trailing = normalizeReadingKey(scalars.slice(i).join(''));
  if (trailing) {
    const hits = groupReads.filter((r) => r.endsWith(trailing));
    if (preferred && hits.includes(preferred)) return preferred;
    if (hits.length) return hits[0];
  }
  return '';
}

function wsFallbackDraftTaskKey(draft) {
  const surf = String(draft?.surface || draft?.word || '').trim();
  if (!surf) return draft?.draftId ? `draft:${draft.draftId}` : null;
  const read = normalizeReadingKey(draft?.reading || '');
  return read ? `word:${surf}|${read}` : `word:${surf}`;
}

function wsExternalLink(doc, href, label) {
  const safe = /^https:\/\//u.test(String(href || '')) ? String(href) : '';
  if (!safe) return doc.createTextNode(label || '');
  const a = doc.createElement('a');
  a.href = safe;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = label || safe;
  return a;
}

function wsEl(doc, tag, cls = '', text = null) {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function wsProse(doc, tag, cls, text, deps, lang = null) {
  const node = wsEl(doc, tag, cls);
  if (lang) node.lang = lang;
  if (text != null) {
    if (typeof deps?.flowText === 'function' && typeof text === 'string') deps.flowText(node, text);
    else node.textContent = text;
  }
  return node;
}

function wsTx(deps, ja, en) {
  if (typeof deps?.tx === 'function') return deps.tx(ja, en);
  if (typeof deps?.bi === 'function') return deps.bi() ? en : ja;
  return en;
}

function wsDoc(target, deps) {
  return target?.ownerDocument || deps?.document || globalThis.document;
}

function wsFormatExamples(examples) {
  if (Array.isArray(examples)) {
    return examples
      .map((item) => String(item || '').trim())
      .filter(Boolean)
      .join('・');
  }
  if (typeof examples === 'string') return examples.trim();
  return '';
}

function wsSplitOfficialForms(other) {
  const forms = [];
  if (Array.isArray(other?.inTheSky) && other.inTheSky.length) {
    for (const s of other.inTheSky) {
      const clean = String(s || '').trim();
      if (clean && !forms.includes(clean)) forms.push(clean);
    }
  }
  const rawSurface = String(other?.surface || other?.written || '').trim();
  if (rawSurface) {
    for (const part of rawSurface.split(/[・、／/]/u)) {
      const clean = part.replace(/[（(][^）)]*[）)]/gu, '').trim();
      if (clean && !forms.includes(clean)) forms.push(clean);
    }
  }
  return forms;
}

/**
 * Compute the exact ordered `(surface, reading)` sibling links that WordSheet renders
 * for an official 文化庁 record (used both by WordSheet and the V14 CI judge).
 */
function extractRenderedOfficialSiblingLinks(officialIji) {
  const rendered = [];
  for (const other of officialIji?.others || []) {
    const forms = wsSplitOfficialForms(other);
    const links = forms.map((formWord, idx) => [
      formWord,
      wsResolveOfficialSiblingReading(formWord, other, officialIji, forms, idx),
    ]);
    rendered.push({
      surface: other?.surface || '',
      written: other?.written || '',
      inTheSky: Array.isArray(other?.inTheSky) ? [...other.inTheSky] : [],
      links,
    });
  }
  return rendered;
}

function wsResolveWordLexical(surface, reading, deps) {
  let resolver = deps?.lexicalResolver || null;
  if (!resolver && deps?.D?.sky && deps?.D?.near) {
    resolver = createLexicalRelationsResolver({
      sky: deps.D.sky,
      wordsOf: deps.D.skyStars?.wordsOf || null,
      nearData: deps.D.near,
      skySemData: deps.D.skySem || null,
      ijiDokunSky: deps.D.ijiDokunSky || null,
      ijiDokunEntries: deps.D.ijiDokunEntries || null,
      hideWordSet: deps.D.skyStars?.hide ? new Set(deps.D.skyStars.hide) : null,
    });
  }
  const wordRel = resolver?.getWordRelationsBySurface?.(surface, reading || '') || null;
  const normReading = normalizeReadingKey(reading || '');
  const ijiSky = deps?.ijiDokunSky || deps?.D?.ijiDokunSky || null;
  const ijiEntries = deps?.ijiDokunEntries || deps?.D?.ijiDokunEntries || null;

  // Strictly verify official 文化庁 record against the displayed (surface, reading) —
  // NEVER fall back across mismatched readings (e.g. 乗る／のせる must return null, NEVER のる!).
  let officialIji = null;
  if (ijiSky || ijiEntries) {
    officialIji =
      lookupOfficialIjiDokun({
        surface,
        reading: reading || '',
        ijiDokunSky: ijiSky,
        ijiDokunEntries: ijiEntries,
        fallbackUnfiltered: false,
      }) || null;
  } else if (wordRel?.officialIjiDokun) {
    const candidate = wordRel.officialIjiDokun;
    if (!normReading) {
      officialIji = candidate;
    } else {
      const validReadings = [
        candidate.reading,
        ...(Array.isArray(candidate.officialReadings) ? candidate.officialReadings : []),
      ]
        .map((r) => normalizeReadingKey(r || ''))
        .filter(Boolean);
      if (validReadings.includes(normReading)) {
        officialIji = candidate;
      }
    }
  }
  return { wordRel, officialIji };
}

/**
 * Render V14 in-memory joined `Near` section (`sameNative`, `soundsSame`,
 * `similarSound`, `synonyms`). Strictly separate from official 文化庁 fold.
 */
function renderWordNearSection(doc, wordRel, deps = {}) {
  if (!wordRel) return null;
  const groups = [];
  if (Array.isArray(wordRel.sameNative) && wordRel.sameNative.length) {
    groups.push({
      key: 'same-native',
      label: wsTx(deps, '同じ和語・訓読みの仲間', 'Same native word'),
      items: wordRel.sameNative,
    });
  }
  if (Array.isArray(wordRel.soundsSame) && wordRel.soundsSame.length) {
    groups.push({
      key: 'sounds-same',
      label: wsTx(deps, '同じ音の語（同音異義）', 'Sounds the same'),
      items: wordRel.soundsSame,
    });
  }
  if (Array.isArray(wordRel.similarSound) && wordRel.similarSound.length) {
    groups.push({
      key: 'similar-sound',
      label: wsTx(deps, '音が似ている語', 'Similar sound'),
      items: wordRel.similarSound,
    });
  }
  if (Array.isArray(wordRel.synonyms) && wordRel.synonyms.length) {
    groups.push({
      key: 'synonyms',
      label: wsTx(deps, '意味が近い語', 'Near in meaning'),
      items: wordRel.synonyms,
    });
  }
  if (!groups.length) return null;

  const sec = wsEl(doc, 'section', 'ws-sec ws-near');
  sec.dataset.wordNearSection = 'true';
  sec.append(wsEl(doc, 'h2', 'eyebrow ws-label', wsTx(deps, '近い言葉', 'Near')));

  for (const group of groups) {
    const block = wsEl(doc, 'div', 'ws-near-group');
    block.dataset.nearGroup = group.key;
    const subhead = wsEl(doc, 'h3', 'ws-near-subhead', group.label);
    // a label over its tiles (the tiles are the doors), outside the tap-to-look-up layer
    subhead.dataset.japaneseLookup = 'off';
    block.append(subhead);
    const grid = wsEl(doc, 'div', 'ws-near-grid');
    for (const item of group.items) {
      if (!item?.text) continue;
      const tile = wsEl(doc, 'button', 'ws-near-tile');
      tile.type = 'button';
      tile.dataset.nearWord = item.text;
      if (item.reading) tile.dataset.nearReading = item.reading;
      const head = wsEl(doc, 'span', 'ws-tile-word', item.text);
      head.lang = 'ja';
      const meta = wsEl(doc, 'span', 'ws-tile-meta');
      const top = [item.reading, item.gloss].filter(Boolean).join(' · ');
      if (top) meta.append(wsEl(doc, 'span', 'ws-tile-title', top));
      if (item.note && item.note !== item.gloss) {
        const sub = wsEl(doc, 'span', 'ws-tile-sub', item.note);
        // a definition written in Japanese is study text and takes the study size (DESIGN-LAW §4.5)
        if (/\p{Script=Han}/u.test(item.note)) sub.lang = 'ja';
        meta.append(sub);
      }
      tile.append(head, meta);
      tile.addEventListener('click', () => {
        deps.go?.(
          {
            t: 'word',
            id: item.text,
            ...(item.reading ? { reading: item.reading } : {}),
            from: deps.from || null,
          },
          { invoker: tile },
        );
      });
      grid.append(tile);
    }
    if (grid.childElementCount) {
      block.append(grid);
      sec.append(block);
    }
  }

  return sec.querySelector('.ws-near-tile') ? sec : null;
}

/**
 * Render the visually separate Official 文化庁 fold:
 * `「同じ訓読みの漢字の使い分け」` (strictly separated from app `Near` / `synonyms`).
 */
function renderWordOfficialIjiFold(doc, officialIji, deps = {}) {
  if (!officialIji) return null;

  const fold = wsEl(doc, 'details', 'official-iji-dokun-fold ws-official-iji-fold');
  fold.dataset.officialIjiDokun = 'word';
  fold.dataset.officialIjiGroup = officialIji.group || '';
  if (officialIji.source_page != null) {
    fold.dataset.officialIjiPage = String(officialIji.source_page);
  }
  fold.open = Boolean(deps.officialFoldOpen);

  const summary = wsEl(doc, 'summary', 'official-iji-summary');
  const titleSpan = wsEl(doc, 'span', 'official-iji-title', '「同じ訓読みの漢字の使い分け」');
  titleSpan.lang = 'ja';
  const subSpan = wsEl(
    doc,
    'span',
    'official-iji-sub',
    wsTx(deps, '文化庁「異字同訓」', 'Same reading, different kanji: which one to write'),
  );
  summary.append(titleSpan, subSpan);
  fold.append(summary);

  const body = wsEl(doc, 'div', 'official-iji-body');

  const metaRow = wsEl(doc, 'p', 'official-iji-meta');
  const bits = [];
  const cleanGroup = String(officialIji.group || '').replace(/^\d+:/u, '');
  if (cleanGroup) bits.push(cleanGroup);
  if (officialIji.source_page != null) bits.push(`p. ${officialIji.source_page}`);
  if (bits.length) {
    // which group and the report's page: a label line, outside the tap-to-look-up layer. A note stands in the
    // card of the form it belongs to, so its scope is never printed as a field.
    metaRow.dataset.japaneseLookup = 'off';
    metaRow.textContent = bits.join(' · ');
    body.append(metaRow);
  }

  // Primary entry card preserving exact surface, okurigana, examples (string or array), note
  const mainCard = wsEl(doc, 'div', 'official-iji-card official-iji-card-current');
  const surfaceLine = wsEl(doc, 'div', 'official-iji-surface-line');
  const surfSpan = wsEl(doc, 'span', 'official-iji-surface', officialIji.surface || '');
  surfSpan.lang = 'ja';
  surfaceLine.append(surfSpan);
  if (officialIji.okurigana && officialIji.okurigana !== officialIji.surface) {
    const oku = wsEl(doc, 'span', 'official-iji-okurigana', `（${officialIji.okurigana}）`);
    oku.lang = 'ja';
    surfaceLine.append(oku);
  }
  mainCard.append(surfaceLine);

  const primaryExamples = wsFormatExamples(officialIji.examples);
  if (primaryExamples) {
    const exList = wsEl(doc, 'p', 'official-iji-examples', primaryExamples);
    exList.lang = 'ja';
    mainCard.append(exList);
  }
  const primaryNote = officialIji.note || officialIji.means || '';
  if (primaryNote) {
    mainCard.append(wsProse(doc, 'p', 'official-iji-note', primaryNote, deps, 'ja'));
  }
  body.append(mainCard);

  // Sibling official entries in the same 文化庁 group — split grouped labels (e.g. 載せる・載る)
  // into individual clickable attested forms, each opening with its exact reading!
  if (Array.isArray(officialIji.others) && officialIji.others.length) {
    const siblingsWrap = wsEl(doc, 'div', 'official-iji-siblings');
    siblingsWrap.append(
      wsEl(doc, 'p', 'official-iji-siblings-head', wsTx(deps, '同じ読みのほかの書き方', 'Other ways to write this reading')),
    );
    const list = wsEl(doc, 'div', 'official-iji-siblings-list');
    const renderedSiblings = extractRenderedOfficialSiblingLinks(officialIji);
    for (let sIdx = 0; sIdx < renderedSiblings.length; sIdx += 1) {
      const other = officialIji.others[sIdx];
      const links = renderedSiblings[sIdx]?.links || [];
      if (!links.length) continue;
      const item = wsEl(doc, 'div', 'official-iji-card');
      const btnLine = wsEl(doc, 'div', 'official-iji-surface-line');
      for (const [formWord, formReading] of links) {
        const btn = wsEl(doc, 'button', 'official-iji-link-btn');
        btn.type = 'button';
        btn.dataset.ijiSibling = formWord;
        if (formReading) btn.dataset.ijiSiblingReading = formReading;
        const g = wsEl(doc, 'span', 'official-iji-surface', formWord);
        g.lang = 'ja';
        btn.append(g);
        if (links.length === 1 && other?.okurigana && other.okurigana !== formWord) {
          const oku = wsEl(doc, 'span', 'official-iji-okurigana', `（${other.okurigana}）`);
          oku.lang = 'ja';
          btn.append(oku);
        }
        btn.addEventListener('click', () => {
          deps.go?.(
            {
              t: 'word',
              id: formWord,
              ...(formReading ? { reading: formReading } : {}),
              from: deps.from || null,
            },
            { invoker: btn },
          );
        });
        btnLine.append(btn);
      }
      item.append(btnLine);
      const otherExamples = wsFormatExamples(other.examples);
      if (otherExamples) {
        const ex = wsEl(doc, 'p', 'official-iji-examples', otherExamples);
        ex.lang = 'ja';
        item.append(ex);
      }
      const otherNote = other.note || other.means || '';
      if (otherNote) {
        item.append(wsProse(doc, 'p', 'official-iji-note', otherNote, deps, 'ja'));
      }
      list.append(item);
    }
    siblingsWrap.append(list);
    body.append(siblingsWrap);
  }

  if (Array.isArray(officialIji.footnotes) && officialIji.footnotes.length) {
    const fnList = wsEl(doc, 'ul', 'official-iji-footnotes');
    for (const fn of officialIji.footnotes) {
      if (!fn) continue;
      fnList.append(wsProse(doc, 'li', 'official-iji-footnote', String(fn), deps, 'ja'));
    }
    if (fnList.childElementCount) body.append(fnList);
  }

  fold.append(body);
  return fold;
}

function wsEncounterDate(row) {
  const { timestamp } = row;
  if (!Number.isFinite(timestamp) || timestamp <= 0) return row.date || '';
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return row.date || '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Render shared PR-5b Reading Encounters history for the currently opened word.
 * Repeat taps inside the same passage are deduplicated into one context row.
 */
function renderWordEncountersSection(doc, encounters, deps = {}) {
  const rows = Array.isArray(encounters) ? encounters : [];
  if (!rows.length) return null;

  const sec = wsEl(doc, 'section', 'ws-sec ws-encounters');
  sec.dataset.wordEncountersSection = 'true';
  sec.append(
    wsEl(
      doc,
      'h2',
      'eyebrow ws-label',
      wsTx(deps, '読んでいて出会った文', 'Where you met it'),
    ),
  );

  const list = wsEl(doc, 'div', 'ws-encounters-list');
  for (const row of rows) {
    const card = wsEl(doc, 'div', 'ws-encounter-row');
    card.dataset.encounterId = row.id || '';
    card.dataset.encounterSignal = row.signal || 'lookup';
    card.dataset.encounterStatus = row.status || '';

    const meta = wsEl(doc, 'div', 'ws-encounter-meta');
    const sigPair = WS_SIGNAL_LABELS[row.signal] || WS_SIGNAL_LABELS.lookup;
    const statusPair = WS_STATUS_LABELS[row.status] || ['', row.status || ''];
    const parts = [
      wsEncounterDate(row),
      row.surface || '',
      wsTx(deps, sigPair[0], sigPair[1]),
      row.count > 1 ? `×${row.count}` : '',
      statusPair[0] || statusPair[1] ? wsTx(deps, statusPair[0], statusPair[1]) : '',
    ].filter(Boolean);
    meta.textContent = parts.join(' · ');
    card.append(meta);

    if (row.contextSentence) {
      card.append(wsProse(doc, 'p', 'ws-encounter-sentence', row.contextSentence, deps, 'ja'));
    }

    if (row.canPracticeOnce && typeof deps.onPracticeOnce === 'function') {
      const practiceBtn = wsEl(
        doc,
        'button',
        'ws-encounter-practice-btn',
        row.transferSentence
          ? wsTx(deps, '別の文で練習', 'Practice another sentence')
          : wsTx(deps, 'この文で練習', 'Practice this sentence'),
      );
      practiceBtn.type = 'button';
      practiceBtn.dataset.encounterPracticeOnce = row.id || 'true';
      practiceBtn.addEventListener('click', () => {
        deps.onPracticeOnce({
          surface: row.practiceHead?.surface || row.surface,
          printedSurface: row.surface,
          lemma: row.lemma,
          reading: row.practiceHead?.reading || row.reading,
          contextTaskKey: row.contextTaskKey || null,
          contextSentence: row.contextSentence,
          transferSentence: row.transferSentence || null,
          invoker: practiceBtn,
        });
      });
      card.append(practiceBtn);
    }

    list.append(card);
  }
  sec.append(list);
  return sec;
}

/**
 * Voluntary, ungraded `Practice once` overlay:
 *  - Runs Transfer Check when a different same-sense sentence is available,
 *    otherwise Rehearsal on the captured sentence (gloss hidden until reveal).
 *  - Writes ZERO FSRS or permit state and NEVER auto-injects into Today.
 *  - Restores exact scroll position (both sheet scrollTop and window.scrollY)
 *    and invoker focus on close.
 */
let activePracticeOnceClose = null;

function closeActivePracticeOnce() {
  const fn = activePracticeOnceClose;
  if (typeof fn === 'function') {
    activePracticeOnceClose = null;
    fn();
  }
}

// The tap belongs to one line. A stale offset, normalized match or repeated
// spelling without an exact location cannot choose an occurrence for the learner.
function practicePrintedSpan(text, head, source) {
  const form = source?.printedSurface ?? head;
  if (typeof text !== 'string' || typeof form !== 'string' || !form.trim()) return null;
  const span = source?.printedSpan;
  if (span != null) {
    const { start, end, unit } = span;
    if (unit !== 'utf16-code-unit' || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
        start < 0 || end > text.length || end <= start || text.slice(start, end) !== form) return null;
    return { start, end };
  }
  const start = text.indexOf(form);
  if (start < 0 || text.indexOf(form, start + 1) !== -1) return null;
  return { start, end: start + form.length };
}

function launchUngradedPracticeOnce(hostEl, ctx = {}, deps = {}) {
  const doc = wsDoc(hostEl, deps);
  const root = hostEl || doc.body;
  if (!root) return null;

  // Idempotently close any previously open Practice once dialog (tearing down its
  // document capture keydown listener & observer before mounting the replacement!).
  closeActivePracticeOnce();
  doc.querySelector('[data-practice-once-modal="true"]')?.remove();

  const scrollHost =
    ctx.scrollContainer ||
    deps.scrollContainer ||
    root.closest?.('#sheet') ||
    doc.getElementById('sheet') ||
    doc.scrollingElement ||
    null;
  const savedScrollTop = scrollHost ? scrollHost.scrollTop : 0;
  const savedWindowX = typeof globalThis.scrollX === 'number' ? globalThis.scrollX : 0;
  const savedWindowY = typeof globalThis.scrollY === 'number' ? globalThis.scrollY : 0;
  const invoker = ctx.invoker || doc.activeElement || null;
  const invokerCardEl =
    invoker && typeof invoker.closest === 'function'
      ? invoker.closest('[data-draft-id], [data-encounter-row]')
      : null;
  const invokerDraftId = invokerCardEl?.dataset?.draftId || invoker?.dataset?.draftId || null;
  const invokerEncounterRow = invokerCardEl?.dataset?.encounterRow || null;
  const invokerInboxAction = invoker?.dataset?.inboxAction || null;
  const invokerWordAction = invoker?.dataset?.wordAction || null;
  const invokerPracticeOnce = invoker?.dataset?.practiceOnce || null;
  const findReplacementInvoker = () => {
    if (invokerDraftId) {
      const cards = [...doc.querySelectorAll('[data-draft-id]')].filter(
        (el) => el.dataset?.draftId === invokerDraftId,
      );
      for (const c of cards) {
        if (invokerInboxAction) {
          const hit = [...c.querySelectorAll('[data-inbox-action]')].find(
            (el) => el.dataset?.inboxAction === invokerInboxAction,
          );
          if (hit) return hit;
        }
        if (invokerWordAction) {
          const hit = [...c.querySelectorAll('[data-word-action]')].find(
            (el) => el.dataset?.wordAction === invokerWordAction,
          );
          if (hit) return hit;
        }
        if (invokerInboxAction && c.dataset?.inboxAction === invokerInboxAction) return c;
        if (invokerWordAction && c.dataset?.wordAction === invokerWordAction) return c;
      }
    }
    if (invokerEncounterRow) {
      const card = [...doc.querySelectorAll('[data-encounter-row]')].find(
        (el) => el.dataset?.encounterRow === invokerEncounterRow,
      );
      if (card && invokerInboxAction) {
        const hit = [...card.querySelectorAll('[data-inbox-action]')].find(
          (el) => el.dataset?.inboxAction === invokerInboxAction,
        );
        if (hit) return hit;
      }
    }
    if (invokerInboxAction) {
      return (
        [...doc.querySelectorAll('[data-inbox-action]')].find(
          (el) => el.dataset?.inboxAction === invokerInboxAction,
        ) || null
      );
    }
    if (invokerWordAction) {
      return (
        [...doc.querySelectorAll('[data-word-action]')].find(
          (el) => el.dataset?.wordAction === invokerWordAction,
        ) || null
      );
    }
    if (invokerPracticeOnce) {
      return doc.querySelector('[data-practice-once="true"]');
    }
    return null;
  };

  const hasTransfer = Boolean(ctx.transferSentence?.ja);
  const articlePrompt = hasTransfer && ctx.articlePrompt === true;
  const mode = hasTransfer ? 'transfer' : 'rehearsal';
  const sentenceJa = hasTransfer
    ? ctx.transferSentence.ja
    : ctx.contextSentence || ctx.exampleSentence || ctx.printedSurface || ctx.surface || '';
  const sentenceEn = hasTransfer
    ? ctx.transferSentence.en || ''
    : ctx.contextSentenceEn || ctx.gloss || '';
  const targetSurface = ctx.surface || ctx.lemma || '';
  // Explicitly withheld readings stay withheld, including on a homograph.
  const targetReading = Object.hasOwn(ctx, 'reading') ? ctx.reading || ''
    : hasTransfer && ctx.transferSentence.term === targetSurface ? ctx.transferSentence.reading || '' : '';
  const targetSpan = practicePrintedSpan(sentenceJa, targetSurface, hasTransfer ? ctx.transferSentence : ctx);
  const targetGloss = ctx.gloss || '';

  const overlay = wsEl(doc, 'div', 'ws-practice-once-overlay');
  overlay.dataset.practiceOnceModal = 'true';
  overlay.dataset.practiceOnceMode = mode;
  overlay.dataset.practiceOnceRevealed = 'false';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute(
    'aria-label',
    mode === 'transfer'
      ? wsTx(deps, '1回だけ練習（別の文）', 'Practice once, in another sentence')
      : wsTx(deps, '1回だけ練習（この文）', 'Practice once, in this sentence'),
  );

  const card = wsEl(doc, 'div', 'ws-practice-once-card');
  const header = wsEl(doc, 'div', 'ws-practice-once-head');
  const badge = wsEl(
    doc,
    'span',
    'ws-practice-once-badge',
    articlePrompt ? wsTx(deps, '別の文で読んでみよう · 成績なし', 'Read it in another sentence · not graded')
      : mode === 'transfer'
        ? wsTx(deps, '別の文で確認 · 成績なし', 'In another sentence · not graded')
        : wsTx(deps, 'この文で練習 · 成績なし', 'In this sentence · not graded'),
  );
  const closeBtn = wsEl(doc, 'button', 'ws-practice-once-close', wsTx(deps, '閉じる', 'Done'));
  closeBtn.type = 'button';
  closeBtn.dataset.practiceOnceClose = 'true';
  header.append(badge, closeBtn);
  card.append(header);

  // Sentence display with target surface highlighted and gloss hidden until Reveal
  const sentEl = wsEl(doc, 'p', 'ws-practice-once-sentence');
  sentEl.lang = 'ja';
  // Q10 rule: hold all speech (speaker mark and Ear) until the learner deliberately reveals the answer
  sentEl.dataset.clozeWithheld = '1';
  const paintSentence = (showTarget) => {
    if (showTarget && targetSpan) {
      const { start, end } = targetSpan;
      if (start) sentEl.append(doc.createTextNode(sentenceJa.slice(0, start)));
      sentEl.append(wsEl(doc, 'mark', 'ws-practice-once-target', sentenceJa.slice(start, end)));
      if (end < sentenceJa.length) sentEl.append(doc.createTextNode(sentenceJa.slice(end)));
    } else {
      sentEl.textContent = sentenceJa || targetSurface;
    }
  };
  paintSentence(!articlePrompt);
  const declaredSource = (() => {
    if (hasTransfer) {
      const ts = ctx.transferSentence;
      const passage = typeof ts?.passage === 'string' && ts.passage
        ? ts.passage
        : typeof ts?.taskKey === 'string' && ts.taskKey && ts.taskKey !== 'bank'
          ? ts.taskKey
          : '';
      const sourceKind =
        ts?.sourceKind === 'bundled-passage' || ts?.sourceKind === 'bundled-example'
          ? ts.sourceKind
          : passage
            ? 'bundled-passage'
            : '';
      const word = typeof ts?.sourceWord === 'string' && ts.sourceWord ? ts.sourceWord : ctx.lemma || targetSurface || '';
      return sourceKind ? { sourceKind, passage, word, text: sentenceJa } : null;
    }
    const cs = ctx.contextVoiceSource || null;
    const passage = typeof cs?.passage === 'string' && cs.passage
      ? cs.passage
      : typeof ctx.contextPassage === 'string' && ctx.contextPassage
        ? ctx.contextPassage
        : typeof ctx.contextTaskKey === 'string' && ctx.contextTaskKey && ctx.contextTaskKey !== 'bank'
          ? ctx.contextTaskKey
          : '';
    const sourceKind =
      cs?.sourceKind === 'bundled-passage' || cs?.sourceKind === 'bundled-example'
        ? cs.sourceKind
        : passage
          ? 'bundled-passage'
          : '';
    const word = typeof cs?.word === 'string' && cs.word ? cs.word : ctx.lemma || targetSurface || '';
    return sourceKind ? { sourceKind, passage, word, text: sentenceJa } : null;
  })();
  if (declaredSource && sentenceJa) {
    Object.defineProperty(sentEl, 'practiceOnceVoiceSource', {
      value: Object.freeze(declaredSource),
      writable: false,
      enumerable: false,
      configurable: false,
    });
  }
  card.append(sentEl);

  const audioRow = wsEl(doc, 'div', 'ws-practice-once-audio');
  audioRow.dataset.practiceOnceAudio = 'true';
  audioRow.hidden = true;
  card.append(audioRow);

  const revealBox = wsEl(doc, 'div', 'ws-practice-once-answer');
  revealBox.dataset.practiceOnceAnswer = 'true';
  revealBox.hidden = true;
  const fillAnswer = () => {
    const wordLine = wsEl(
      doc,
      'p',
      'ws-practice-once-word',
      [targetSurface, targetReading ? `（${targetReading}）` : ''].filter(Boolean).join(' '),
    );
    wordLine.lang = 'ja';
    revealBox.append(wordLine);
    if (targetGloss) {
      revealBox.append(wsEl(doc, 'p', 'ws-practice-once-gloss', targetGloss));
    }
    if (sentenceEn && sentenceEn !== targetGloss) {
      revealBox.append(wsEl(doc, 'p', 'ws-practice-once-en', sentenceEn));
    }
    if (articlePrompt && typeof ctx.transferSentence.title === 'string' && ctx.transferSentence.title.trim() &&
        ctx.transferSentence.title !== ctx.transferSentence.passage) {
      const from = wsEl(doc, 'p', 'ws-practice-once-gloss');
      const title = wsEl(doc, 'span', 'ws-practice-once-source', ctx.transferSentence.title);
      title.lang = 'ja';
      from.append(doc.createTextNode(wsTx(deps, '『', 'From “')), title, doc.createTextNode(wsTx(deps, '』より', '”')));
      revealBox.append(from);
    }
  };
  card.append(revealBox);

  const actions = wsEl(doc, 'div', 'ws-practice-once-actions');
  const revealBtn = wsEl(doc, 'button', 'ws-btn ws-btn-primary', wsTx(deps, '答えを見る', 'Show answer'));
  revealBtn.type = 'button';
  revealBtn.dataset.practiceOnceReveal = 'true';
  revealBtn.addEventListener('click', () => {
    if (!revealBox.hidden) return;
    if (articlePrompt) {
      sentEl.replaceChildren();
      paintSentence(true);
    }
    fillAnswer();
    revealBox.hidden = false;
    revealBtn.hidden = true;
    overlay.dataset.practiceOnceRevealed = 'true';
    delete sentEl.dataset.clozeWithheld;
    audioRow.hidden = false;
    doneBtn.focus?.({ preventScroll: true });
  });

  const doneBtn = wsEl(doc, 'button', 'ws-btn', wsTx(deps, '元の場所に戻る', 'Return to passage'));
  doneBtn.type = 'button';
  doneBtn.dataset.practiceOnceReturn = 'true';

  let closed = false;
  let unmountObserver = null;
  const hiddenSiblings = [];
  const restoreSiblings = () => {
    for (const entry of hiddenSiblings) {
      try {
        if (entry.setInert) entry.el.inert = false;
        if (entry.setAriaHidden) {
          if (entry.prevAriaHidden === null) entry.el.removeAttribute('aria-hidden');
          else entry.el.setAttribute('aria-hidden', entry.prevAriaHidden);
        }
      } catch {
        /* ignore */
      }
    }
    hiddenSiblings.length = 0;
  };
  const restoreScrollExact = () => {
    if (scrollHost) scrollHost.scrollTop = savedScrollTop;
    if (typeof globalThis.scrollTo === 'function') {
      try {
        globalThis.scrollTo(savedWindowX, savedWindowY);
      } catch {
        /* ignore in jsdom */
      }
    }
  };
  // This modal enters and leaves without a route or card-face change.
  const endPreviousVoice = () => {
    const view = doc.defaultView;
    if (view?.CustomEvent) view.dispatchEvent(new view.CustomEvent('bunki-practice-once-boundary'));
  };
  const close = () => {
    if (closed) return;
    closed = true;
    endPreviousVoice();
    if (activePracticeOnceClose === close) activePracticeOnceClose = null;
    if (unmountObserver) {
      try {
        unmountObserver.disconnect();
      } catch {
        /* ignore */
      }
      unmountObserver = null;
    }
    doc.removeEventListener?.('keydown', onKey, true);
    overlay.remove();
    restoreSiblings();
    if (invoker?.isConnected && typeof invoker.focus === 'function') {
      invoker.focus({ preventScroll: true });
    } else {
      const replacement = findReplacementInvoker();
      if (replacement && typeof replacement.focus === 'function') {
        replacement.focus({ preventScroll: true });
      }
    }
    restoreScrollExact();
    if (typeof globalThis.requestAnimationFrame === 'function') {
      // A refresh, navigation or newer scroll wins after the synchronous return.
      const frame = scrollHost?.sheetFrame, restored = scrollHost?.scrollTop;
      const x = globalThis.scrollX, y = globalThis.scrollY;
      globalThis.requestAnimationFrame(() => {
        if (activePracticeOnceClose || scrollHost?.isConnected === false ||
            scrollHost?.sheetFrame !== frame || scrollHost?.scrollTop !== restored ||
            globalThis.scrollX !== x || globalThis.scrollY !== y) return;
        restoreScrollExact();
      });
    }
    deps.onClose?.({
      mode,
      restoredScrollTop: savedScrollTop,
      restoredWindowX: savedWindowX,
      restoredWindowY: savedWindowY,
    });
    try {
      if (typeof globalThis.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
        globalThis.dispatchEvent(
          new globalThis.CustomEvent('bunki-practice-once-closed', {
            detail: {
              mode,
              invokerFocus: {
                wordAction: invokerWordAction,
                practiceOnce: invokerPracticeOnce,
                familiarityTap: invoker?.dataset?.familiarityTap || null,
                draftId: invokerDraftId,
                draftDisposition: invoker?.dataset?.draftDisposition || null,
                draftUndo: invoker?.dataset?.draftUndo || null,
              },
            },
          }),
        );
      }
    } catch {
      /* best-effort observer notification */
    }
  };

  const getFocusable = () =>
    [
      ...card.querySelectorAll(
        'button:not([hidden]):not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((el) => !el.hidden && el.offsetParent !== null);

  const onKey = (ev) => {
    // Suppress review 1-4 rating keys while Practice once overlay is open
    if (['1', '2', '3', '4'].includes(ev.key)) {
      ev.stopPropagation();
      ev.preventDefault();
      return;
    }
    if (ev.key === 'Tab') {
      const focusable = getFocusable();
      if (!focusable.length) {
        ev.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = doc.activeElement;
      if (ev.shiftKey) {
        if (!card.contains(active) || active === first) {
          ev.preventDefault();
          last.focus?.({ preventScroll: true });
        }
      } else if (!card.contains(active) || active === last) {
        ev.preventDefault();
        first.focus?.({ preventScroll: true });
      }
      return;
    }
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      ev.preventDefault();
      close();
    }
  };
  doc.addEventListener?.('keydown', onKey, true);
  activePracticeOnceClose = close;

  closeBtn.addEventListener('click', close);
  doneBtn.addEventListener('click', close);
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) close();
  });

  actions.append(revealBtn, doneBtn);
  card.append(actions);

  const noteEl = wsEl(
    doc,
    'p',
    'ws-practice-once-note',
    wsTx(
      deps,
      '気楽な1回練習です。復習スケジュールには影響しません。',
      'Quick extra practice — does not change your review schedule.',
    ),
  );
  card.append(noteEl);
  overlay.append(card);
  endPreviousVoice();
  root.append(overlay);
  // Move focus into the modal before hiding background siblings from the accessibility tree.
  revealBtn.focus?.({ preventScroll: true });
  for (const child of root.children || []) {
    if (child === overlay) continue;
    const setInert = typeof child.inert === 'boolean' && !child.inert;
    const prevAriaHidden = typeof child.getAttribute === 'function' ? child.getAttribute('aria-hidden') : null;
    const setAriaHidden = typeof child.setAttribute === 'function' && prevAriaHidden !== 'true';
    if (!setInert && !setAriaHidden) continue;
    try {
      if (setInert) child.inert = true;
      if (setAriaHidden) child.setAttribute('aria-hidden', 'true');
      hiddenSiblings.push({ el: child, setInert, setAriaHidden, prevAriaHidden });
    } catch {
      /* ignore */
    }
  }
  if (typeof MutationObserver === 'function') {
    unmountObserver = new MutationObserver(() => {
      if (!overlay.isConnected) close();
    });
    try {
      unmountObserver.observe(root, { childList: true });
    } catch {
      unmountObserver = null;
    }
  }

  return {
    overlay,
    mode,
    close,
    reveal: () => revealBtn.click(),
    getSavedScroll: () => ({ scrollTop: savedScrollTop, windowX: savedWindowX, windowY: savedWindowY }),
  };
}

// Only the sticky controls have an explicit live binding. All other
// refreshed content gets the newly composed handlers, just as on first open.
export function refreshWordFooter(current, next) {
  if (!current || !next) return false;
  const update = (to, from) => {
    for (const attr of [...to.attributes]) if (!from.hasAttribute(attr.name)) to.removeAttribute(attr.name);
    for (const attr of from.attributes) if (to.getAttribute(attr.name) !== attr.value) to.setAttribute(attr.name, attr.value);
  };
  const bindings = [];
  for (const name of ['ws-familiarity-row', 'ws-actions-row']) {
    const a = current.querySelector(':scope > .' + name), b = next.querySelector(':scope > .' + name);
    if (!a || !b) continue;
    for (const button of b.querySelectorAll(':scope > button')) {
      const key = button.dataset.familiarityTap ? 'familiarityTap' : 'wordAction';
      const value = button.dataset[key];
      const old = [...a.querySelectorAll(':scope > button')].filter(el => el.dataset[key] === value);
      if (value && old.length === 1 && typeof old[0].wordFooterPress === 'function' && typeof button.wordFooterPress === 'function')
        bindings.push([old[0], button]);
    }
  }
  const kept = new Map(bindings.map(([old, button]) => [button, old]));
  const rows = new Map([...current.children].map(row => [row.className, row]));
  for (const row of [...next.children]) {
    const old = rows.get(row.className);
    if (!old) { current.append(row); continue; }
    rows.delete(row.className);
    update(old, row);
    // Remove obsolete children first. A retained button stays attached
    // when its neighbours change. New actions see the current context.
    const fresh = [...row.children], desired = fresh.map(child => kept.get(child) || child);
    for (const child of [...old.children]) if (!desired.includes(child)) {
      delete child.wordFooterPress;
      child.remove();
    }
    for (const [i, child] of desired.entries()) {
      if (kept.has(fresh[i])) {
        update(child, fresh[i]);
        if (child.textContent !== fresh[i].textContent) child.textContent = fresh[i].textContent;
        child.wordFooterPress = fresh[i].wordFooterPress;
      }
      if (old.children[i] !== child) old.insertBefore(child, old.children[i] || null);
    }
  }
  for (const row of rows.values()) {
    for (const child of row.children) delete child.wordFooterPress;
    row.remove();
  }
  update(current, next);
  return true;
}

// When a draft becomes a library task, its confirmation can look like a
// task pin. Ask the shared engine about the original line separately.
// A later pin or skip made explicitly on the task keeps its own Undo.
function wsWordEligibility(check, query, projected = null) {
  const actions = projected || check(query);
  const task = query.intentProjection?.taskStates?.[query.targetTaskKey];
  if (!actions.inLibrary || task?.source !== 'draft-confirm') return actions;
  const line = check?.({ ...query, targetTaskKey: null });
  const canUndo = !actions.fsrsAdmitted && !!line?.canUndo && line.undoTargetCmdId === task.cmdId;
  return { ...actions, canUndo, undoTargetCmdId: canUndo ? line.undoTargetCmdId : null };
}

function wsCurrentDraft(draft, state) {
  if (!draft?.draftId || !Array.isArray(state?.drafts)) return false;
  const matches = state.drafts.filter(item => item?.draftId === draft.draftId);
  return matches.length === 1 && ['requestCmdId', 'taskKey', 'status', 'contentHash', 'word', 'surface', 'reading',
    'meaning', 'example', 'sentenceJa', 'note', 'contextTaskKey', 'contextSentence', 'sentenceHash']
    .every(key => matches[0][key] === draft[key]);
}

/**
 * Render the persistent sticky familiarity + contextual action footer
 * The mounted frame reserves its measured height. The study region remains sticky.
 * Epistemic familiarity taps NEVER mutate FSRS state; synced Intent Journal actions
 * run through the injected shared PR-5b bridge.
 */
function renderStickyWordFooter(doc, ctx = {}, deps = {}) {
  const bind = (button, press) => {
    button.wordFooterPress = press;
    button.addEventListener('click', () => button.wordFooterPress?.(button));
  };
  const footer = wsEl(doc, 'div', 'ws-sticky-footer');
  footer.dataset.wordSheetFooter = 'true';
  footer.setAttribute('role', 'region');
  footer.setAttribute('aria-label', wsTx(deps, 'この語の学習', 'Study this word'));

  // Never combine the task, text and hash from different encounters.
  const source = ctx.requestContext ?? ctx;
  const requestContext = {
    contextTaskKey: source.contextTaskKey ?? null,
    sentenceHash: source.sentenceHash ?? null,
    contextSentence: source.contextSentence ?? '',
  };
  const held = source.requestHeld === true ||
    (requestContext.contextTaskKey != null && typeof requestContext.contextTaskKey !== 'string');
  const query = {
    targetTaskKey: ctx.targetTaskKey || null,
    surface: held ? '' : ctx.surface || '',
    lemma: held ? '' : ctx.lemma || ctx.surface || '',
    reading: ctx.reading || '',
    ...requestContext,
  };
  const eligibility = typeof deps.wordActionEligibility === 'function'
      ? wsWordEligibility(deps.wordActionEligibility, {
          ...query,
          intentProjection: ctx.intentProjection || deps.getIntentProjection?.() || null,
          fsrsProjection: ctx.fsrsProjection || deps.getFsrsProjection?.() || null,
          drafts: ctx.drafts || deps.getDrafts?.() || null,
          catalog: ctx.catalog || deps.getCatalog?.() || null,
        })
      : ctx.eligibility || {
          inLibrary: Boolean(ctx.targetTaskKey),
          fsrsAdmitted: false,
          status: ctx.targetTaskKey ? 'in-library-unseen' : 'not-in-library',
          canStudyNext: Boolean(ctx.targetTaskKey),
          canUnpin: false,
          canSkip: Boolean(ctx.targetTaskKey),
          canUnskip: false,
          canPracticeOnce: Boolean(ctx.surface || ctx.targetTaskKey),
          canMakeCard: Boolean(!held && !ctx.targetTaskKey && ctx.surface),
          canUndo: false,
          undoTargetCmdId: null,
          durability: null,
          existingDraftId: null,
        };

  footer.dataset.wordStatus = eligibility.status || 'not-in-library';
  if (eligibility.durability) {
    footer.dataset.intentDurability = eligibility.durability;
  }

  // Row 1 — Epistemic familiarity taps (Unknown / Not sure / Know it)
  const famRow = wsEl(doc, 'div', 'ws-footer-row ws-familiarity-row');
  famRow.setAttribute('role', 'group');
  const printed = ctx.printedQuestion;
  const changed = printed && printed.surface !== printed.lemma;
  const subject = changed ? printed.surface + '（' + printed.reading + '）' : '';
  const title = subject ? wsTx(deps, '文中の形　' + subject, 'In this line · ' + subject) : '';
  famRow.setAttribute('aria-label', title || wsTx(deps, 'この語をどのくらい知っていますか', 'How well do you know this word?'));
  if (title) {
    const caption = wsEl(doc, 'span', 'ws-reader-form', title);
    caption.dataset.japaneseLookup = 'off';
    famRow.append(caption);
  }
  const currentSignal = printed ? printed.signal : ctx.currentSignal || null;

  for (const kind of ['unknown', 'unsure', 'known']) {
    const [ja, en] = WS_SIGNAL_LABELS[kind];
    const active = currentSignal === kind;
    const btn = wsEl(doc, 'button', `ws-fam-btn ws-fam-${kind}${active ? ' is-active' : ''}`, wsTx(deps, ja, en));
    btn.type = 'button';
    btn.dataset.familiarityTap = kind;
    btn.setAttribute('aria-pressed', String(active));
    if (subject) btn.setAttribute('aria-label', btn.textContent + ' · ' + subject);
    const press = button => {
      if (!button || button.wordFooterPress !== press || (title &&
        button.parentElement?.querySelector(':scope > .ws-reader-form')?.textContent !== title)) return;
      deps.onFamiliarityTap?.({
        kind,
        surface: ctx.surface || '',
        lemma: ctx.lemma || ctx.surface || '',
        reading: ctx.reading || '',
        targetTaskKey: ctx.targetTaskKey || null,
        contextTaskKey: ctx.contextTaskKey || null,
        contextSentence: ctx.contextSentence || '',
      }, button);
    };
    bind(btn, press);
    famRow.append(btn);
  }

  // Status + durability pill on right of Row 1
  const statusPill = wsEl(doc, 'span', 'ws-footer-status');
  const statusPair = WS_STATUS_LABELS[eligibility.status];
  const durPair = eligibility.durability ? WS_DURABILITY_LABELS[eligibility.durability] : null;
  const statusBits = [];
  if (statusPair) statusBits.push(wsTx(deps, statusPair[0], statusPair[1]));
  if (durPair) statusBits.push(wsTx(deps, durPair[0], durPair[1]));
  if (statusBits.length) {
    statusPill.textContent = statusBits.join(' · ');
    statusPill.dataset.statusCue = eligibility.status;
    if (eligibility.durability) statusPill.dataset.durabilityCue = eligibility.durability;
    famRow.append(statusPill);
  }
  footer.append(famRow);

  // Row 2 — Contextual synced Intent Journal actions + voluntary Practice once
  const actRow = wsEl(doc, 'div', 'ws-footer-row ws-actions-row');
  const studyPinned = !eligibility.canStudyNext && eligibility.canUnpin && ctx.targetTaskKey && typeof deps.onStudyPinned === 'function';
  const addAction = (cls, actionId, ja, en, handler, extraAttrs = {}) => {
    const btn = wsEl(doc, 'button', `ws-act-btn ${cls}`, wsTx(deps, ja, en));
    btn.type = 'button';
    btn.dataset.wordAction = actionId;
    if (studyPinned) {
      const size = btn.textContent === ja ? 'font-size:max(18px,1em)' : '';
      btn.setAttribute('style', `flex:none;min-width:44px;min-height:44px;white-space:nowrap;${size}`);
    }
    for (const [k, v] of Object.entries(extraAttrs)) {
      if (v != null) btn.setAttribute(k, String(v));
    }
    // A retained control may outlive its request, its confirmation,
    // a new pin, or the task's first scored answer.
    bind(btn, button => {
      if (deps.readWordActions && (actionId === 'make-card' || actionId === 'undo' || actionId.startsWith('draft-'))) {
        const state = deps.readWordActions(button);
        if (!state) return;
        const live = wsWordEligibility(deps.wordActionEligibility, { ...query, ...state });
        if (actionId === 'make-card' && !live.canMakeCard) return;
        if (actionId === 'undo' && (!live.canUndo || live.undoTargetCmdId !== undoCmdId ||
            wsIsFsrsAdmitted(draftCanonicalTaskKey, state.fsrsProjection))) return;
        if (actionId.startsWith('draft-') && (live.existingDraftId !== matchedDraft.draftId ||
            state.intentProjection?.drafts?.[matchedDraft.draftId]?.disposition ||
            !wsCurrentDraft(matchedDraft, state))) return;
      }
      handler(button);
    });
    actRow.append(btn);
    return btn;
  };

  if (eligibility.canStudyNext && ctx.targetTaskKey) {
    addAction('ws-act-primary', 'study-next', '次に学ぶ', 'Study next', () => {
      deps.onIntentAction?.({
        type: 'queue-pin',
        taskKey: ctx.targetTaskKey,
        surface: ctx.surface,
        reading: ctx.reading || '',
        entrySeq: ctx.entrySeq ?? null,
      });
    });
  } else if (eligibility.canUnpin && ctx.targetTaskKey) {
    if (studyPinned) {
      const study = addAction('ws-act-primary', 'study-pinned', '学習する', 'Study', (btn) => {
        deps.onStudyPinned({ taskKey: ctx.targetTaskKey, invoker: btn });
      });
      study.id = 'word-study-pinned';
      study.dataset.returnFocus = study.id;
    }
    addAction('ws-act-secondary', 'unpin', '優先を戻す', 'Unpin', () => {
      deps.onIntentAction?.({
        type: 'queue-unpin',
        taskKey: ctx.targetTaskKey,
        surface: ctx.surface,
        reading: ctx.reading || '',
        entrySeq: ctx.entrySeq ?? null,
      });
    });
  }

  if (eligibility.canSkip && ctx.targetTaskKey) {
    addAction('ws-act-secondary', 'skip', 'スキップ', 'Skip', () => {
      deps.onIntentAction?.({
        type: 'new-skip',
        taskKey: ctx.targetTaskKey,
        surface: ctx.surface,
        reading: ctx.reading || '',
        entrySeq: ctx.entrySeq ?? null,
      });
    });
  } else if (eligibility.canUnskip && ctx.targetTaskKey) {
    addAction('ws-act-secondary', 'unskip', 'スキップ解除', 'Unskip', () => {
      deps.onIntentAction?.({
        type: 'new-unskip',
        taskKey: ctx.targetTaskKey,
        surface: ctx.surface,
        reading: ctx.reading || '',
        entrySeq: ctx.entrySeq ?? null,
      });
    });
  }

  if (!held && eligibility.canMakeCard) {
    addAction('ws-act-primary', 'make-card', 'カードを作る', 'Make a card', () => {
      deps.onIntentAction?.({
        type: 'card-request',
        surface: ctx.surface || '',
        reading: ctx.reading || '',
        ...requestContext,
      });
    });
  }

  const draftList = Array.isArray(ctx.drafts)
    ? ctx.drafts
    : ctx.drafts && typeof ctx.drafts === 'object'
      ? Object.values(ctx.drafts)
      : [];
  const matchedDraft = eligibility.existingDraftId
    ? draftList.find((d) => d && d.draftId === eligibility.existingDraftId) || null
    : null;
  const projectedDraft = matchedDraft?.draftId
    ? ctx.intentProjection?.drafts?.[matchedDraft.draftId] || null
    : null;
  const draftGenerationStatus = matchedDraft
    ? matchedDraft.status === 'confirmed'
      ? 'ready'
      : matchedDraft.status || 'ready'
    : null;
  const draftReadyAndUndisposed = Boolean(
    matchedDraft && draftGenerationStatus === 'ready' && !projectedDraft?.disposition,
  );
  const draftCanonicalTaskKey =
    projectedDraft?.taskKey ||
    matchedDraft?.taskKey ||
    ctx.targetTaskKey ||
    wsFallbackDraftTaskKey(matchedDraft);

  const saving = matchedDraft && deps.savingDraftChoice?.(matchedDraft);
  if (saving) {
    const status = wsEl(doc, 'span', 'ws-inbox-meta', wsSavingLabel(deps, saving));
    status.setAttribute('role', 'status');
    actRow.append(status);
  }
  if (draftReadyAndUndisposed && saving !== 'discard') {
    addAction('ws-act-primary', 'draft-save', '保存', 'Save', () => {
      deps.onIntentAction?.({
        type: 'draft-confirm',
        draftId: matchedDraft.draftId,
        disposition: 'save',
        taskKey: draftCanonicalTaskKey,
      });
    });
    addAction('ws-act-secondary', 'draft-add-to-study', '学習に追加', 'Add to study', () => {
      deps.onIntentAction?.({
        type: 'draft-confirm',
        draftId: matchedDraft.draftId,
        disposition: 'add-to-study',
        taskKey: draftCanonicalTaskKey,
      });
    });
    addAction('ws-act-secondary', 'draft-save-study-next', '保存して次に学ぶ', 'Save & study next', () => {
      deps.onIntentAction?.({
        type: 'draft-confirm',
        draftId: matchedDraft.draftId,
        disposition: 'save-and-study-next',
        taskKey: draftCanonicalTaskKey,
      });
    });
  }

  if (eligibility.canPracticeOnce) {
    addAction(
      'ws-act-practice',
      'practice-once',
      '1回だけ練習',
      'Practice once',
      (btn) => {
        // The practice prompt stays on this sentence. The dictionary
        // heading and its reading belong to the answer.
        const printedSurface = printed?.contextTaskKey && printed.contextTaskKey === ctx.contextTaskKey &&
          printed.contextSentence && printed.contextSentence === ctx.contextSentence &&
          printed.lemma === ctx.lemma && printed.lemma === ctx.surface ? printed.surface : undefined;
        if (typeof deps.onPracticeOnce === 'function') {
          deps.onPracticeOnce({
            surface: ctx.surface || '',
            printedSurface,
            lemma: ctx.lemma || ctx.surface || '',
            reading: ctx.reading || '',
            gloss: ctx.gloss || '',
            contextTaskKey: ctx.contextTaskKey || null,
            contextSentence: ctx.contextSentence || '',
            contextSentenceEn: ctx.contextSentenceEn || '',
            contextVoiceSource: ctx.contextVoiceSource || null,
            transferSentence: ctx.transferSentence || null,
            invoker: btn,
          });
        } else {
          launchUngradedPracticeOnce(doc.body, { ...ctx, printedSurface, invoker: btn }, deps);
        }
      },
      { 'data-practice-once': 'true' },
    );
  }

  const fsrsProjForUndo = ctx.fsrsProjection || deps.getFsrsProjection?.() || null;
  const draftFsrsAdmitted = Boolean(
    eligibility.fsrsAdmitted || wsIsFsrsAdmitted(projectedDraft?.taskKey || draftCanonicalTaskKey, fsrsProjForUndo),
  );
  // Only the shared journal projection identifies the command. Local
  // draft arrival may veto a stale Undo but cannot manufacture one.
  const undoCmdId = eligibility.canUndo && !draftFsrsAdmitted && projectedDraft?.disposition !== 'discard'
    ? eligibility.undoTargetCmdId : null;
  if (undoCmdId) {
    addAction(
      'ws-act-undo',
      'undo',
      '取り消す',
      'Undo',
      () => {
        deps.onIntentAction?.({
          type: 'undo',
          targetCmdId: undoCmdId,
          taskKey: draftCanonicalTaskKey || ctx.targetTaskKey || null,
        });
      },
      { 'data-undo-cmd-id': undoCmdId },
    );
  }

  if (actRow.childElementCount) footer.append(actRow);
  return footer;
}

/**
 * Append the canonical PR-7 layers (V14 Near, visually separate Official 文化庁 fold,
 * shared PR-5b Reading Encounters, persistent sticky familiarity & action footer,
 * and collapsed Sources citation) to a mounted WordSheet element.
 */
function appendCanonicalWordSheetLayers(sheet, node, wordInfo = {}, deps = {}) {
  const doc = wsDoc(sheet, deps);
  const surface = wordInfo.surface || node?.id || '';
  const reading = wordInfo.reading || node?.reading || '';
  const gloss = wordInfo.gloss || '';

  // Trigger lazy canonical dataset load if not loaded yet
  if (typeof deps.ensureEnrichmentData === 'function') {
    deps.ensureEnrichmentData(sheet, node);
  }

  // Layer 2: V14 Near + visually separate Official 文化庁 fold
  const { wordRel, officialIji } = wsResolveWordLexical(surface, reading, deps);
  const nearSec = renderWordNearSection(doc, wordRel, { ...deps, from: node?.from || null });
  if (nearSec) sheet.append(nearSec);

  const officialFold = renderWordOfficialIjiFold(doc, officialIji, {
    ...deps,
    from: node?.from || null,
    officialFoldOpen: Boolean(node?.officialIjiOpen),
  });
  if (officialFold) {
    officialFold.addEventListener('toggle', () => {
      if (node && officialFold.isConnected) node.officialIjiOpen = officialFold.open;
    });
    sheet.append(officialFold);
  }

  // Layer 3: Shared PR-5b Reading Encounters for this word
  const allEncounters = Array.isArray(deps.encounters)
    ? deps.encounters
    : typeof deps.getEncountersForWord === 'function'
      ? deps.getEncountersForWord({ surface, reading, targetTaskKey: wordInfo.targetTaskKey || null })
      : [];
  const normSurf = String(surface || '').normalize('NFKC').trim();
  const normRead = normalizeReadingKey(reading || '');
  const matchingEncounters = allEncounters.filter((row) => {
    if (!row) return false;
    if (wordInfo.targetTaskKey && row.targetTaskKey === wordInfo.targetTaskKey) return true;
    const sMatch = String(row.surface || '').normalize('NFKC').trim() === normSurf ||
      String(row.lemma || '').normalize('NFKC').trim() === normSurf;
    if (!sMatch) return false;
    if (!normRead || !row.reading) return true;
    return normalizeReadingKey(row.reading) === normRead;
  });

  const practiceHandler = (practiceCtx) => {
    if (typeof deps.onPracticeOnce === 'function') {
      return deps.onPracticeOnce(practiceCtx);
    }
    return launchUngradedPracticeOnce(doc.body, { ...practiceCtx, scrollContainer: sheet }, deps);
  };

  const encountersSec = renderWordEncountersSection(doc, matchingEncounters, {
    ...deps,
    onPracticeOnce: practiceHandler,
  });
  if (encountersSec) sheet.append(encountersSec);

  // Layer 4: Fold attribution lines into the ONE collapsed Sources disclosure
  // (placed BEFORE the sticky footer in DOM order so Sources is always reachable above the footer!)
  const sourceNotes = [];
  if (wordRel) {
    sourceNotes.push(
      wsEl(
        doc,
        'p',
        'fine',
        wsTx(
          deps,
          '近い言葉 — JMdict / EDRDG (CC BY-SA 4.0)。意味の近い語はこのアプリの編集による',
          'Near words — JMdict / EDRDG (CC BY-SA 4.0). Words near in meaning were chosen for this app',
        ),
      ),
    );
  }
  if (officialIji) {
    const licLabel = officialIji.licence || 'CC BY 4.0';
    const licUrl = officialIji.licenceUrl || 'https://creativecommons.org/licenses/by/4.0/legalcode';
    const pdfUrl = officialIji.source?.url || WS_IJI_DEFAULT_URL;
    const termsUrl = officialIji.source?.termsUrl || 'https://www.mext.go.jp/b_menu/1351168.htm';
    const termsTitle = officialIji.source?.termsTitle || '文部科学省ウェブサイト利用規約';
    const attrP = wsEl(doc, 'p', 'fine');
    attrP.append(
      doc.createTextNode(`${officialIji.attribution || '文化庁「異字同訓」の漢字の使い分け例'} (`),
      wsExternalLink(doc, licUrl, licLabel),
      doc.createTextNode(') · '),
      wsExternalLink(doc, pdfUrl, pdfUrl),
    );
    sourceNotes.push(attrP);
    const termsP = wsEl(doc, 'p', 'fine');
    termsP.append(doc.createTextNode(`${termsTitle}: `), wsExternalLink(doc, termsUrl, termsUrl));
    sourceNotes.push(termsP);
    if (officialIji.noEndorsement) {
      sourceNotes.push(wsEl(doc, 'p', 'fine', officialIji.noEndorsement));
    }
  }
  if (sourceNotes.length) {
    if (typeof deps.toSources === 'function') {
      deps.toSources(sheet, ...sourceNotes);
    } else {
      let box = sheet.querySelector('details.entry-sources');
      if (!box) {
        box = wsEl(doc, 'details', 'entry-sources');
        box.id = 'entry-sources';
        box.append(wsEl(doc, 'summary', '', wsTx(deps, '出典', 'Sources')));
        sheet.append(box);
      }
      box.append(...sourceNotes);
    }
  }
  // Attributions and licences are fine print, not text to study (DESIGN-LAW §4.2): the whole disclosure, whoever
  // wrote its lines, stays outside the tap-to-look-up layer, so none of its words becomes a small control.
  const sourcesBox = sheet.querySelector(':scope > details.entry-sources');
  if (sourcesBox) sourcesBox.dataset.japaneseLookup = 'off';

  // the sentence the word was met in stands once: where it is already the first example, the Save and Practice row
  // under it keeps its own copy for what it saves and does not print it again
  const metIn = sheet.querySelector(':scope > .example[data-own] > .example-ja');
  const again = sheet.querySelector(':scope > .teacher-door > .teacher-source-quote');
  if (metIn && again) {
    const bare = metIn.cloneNode(true);
    for (const n of bare.querySelectorAll('rt, rp, button')) n.remove();
    const line = (n) => (n.textContent || '').replace(/\s+/gu, '');
    if (line(again) && line(bare).includes(line(again))) again.dataset.shownAbove = '';
  }

  // Persistent sticky familiarity & contextual action footer — ALWAYS last child of #sheet
  const latestEncounter = matchingEncounters[0] || null;
  // the footer is the page's one question about the word; an answer he gave before it asked ("I know this" / "Not yet",
  // on the line under the reading) stands in it too
  const said = sheet.querySelector(':scope > #depth-basis')?.dataset.said;
  const stickyFooter = renderStickyWordFooter(
    doc,
    {
      surface,
      lemma: wordInfo.lemma || surface,
      reading,
      entrySeq: wordInfo.entrySeq ?? node?.seq ?? null,
      gloss,
      targetTaskKey: wordInfo.targetTaskKey || node?.targetTaskKey || null,
      requestContext: wordInfo.requestContext ?? (node &&
        ['contextTaskKey', 'sentenceHash', 'contextSentence', 'requestHeld'].some(key => Object.hasOwn(node, key)) ? node : wordInfo),
      contextTaskKey: wordInfo.contextTaskKey || latestEncounter?.contextTaskKey || null,
      sentenceHash: wordInfo.sentenceHash || latestEncounter?.sentenceHash || null,
      contextSentence: wordInfo.contextSentence || latestEncounter?.contextSentence || '',
      contextSentenceEn: wordInfo.contextSentenceEn || '',
      contextVoiceSource: wordInfo.contextVoiceSource || null,
      transferSentence: wordInfo.transferSentence || latestEncounter?.transferSentence || null,
      printedQuestion: wordInfo.printedQuestion,
      currentSignal:
        wordInfo.currentSignal ||
        (latestEncounter?.signal !== 'lookup' ? latestEncounter?.signal : null) ||
        (said === 'known' ? 'known' : said === 'not-yet' ? 'unknown' : null),
      eligibility: wordInfo.eligibility || null,
      intentProjection: wordInfo.intentProjection || null,
      fsrsProjection: wordInfo.fsrsProjection || null,
      drafts: wordInfo.drafts || null,
      catalog: wordInfo.catalog || null,
    },
    {
      ...deps,
      onPracticeOnce: practiceHandler,
    },
  );
  // Keep the ONE collapsed Sources disclosure cleanly at the foot of the sheet, right above stickyFooter
  const footSources = sheet.querySelector(':scope > details.entry-sources');
  if (footSources) sheet.append(footSources);

  sheet.append(stickyFooter);

  return { nearSec, officialFold, encountersSec, stickyFooter };
}

/**
 * Full standalone canonical WordSheet renderer (Layer 1–4) for direct controller
 * invocations and isolated verification tests.
 */
function renderCanonicalWordSheet(sheet, node, deps = {}) {
  const doc = wsDoc(sheet, deps);
  const surface = node?.id || '';
  const retained = !!node && Object.hasOwn(node, 'keptAnswer');
  const snapshot = node?.keptAnswer;
  const historical = retained || !!node?.record?.saved;
  // A retained answer belongs to its own edition. Neither a current lookup
  // nor a same-spelling card can fill missing pieces of that answer.
  const rec = retained
    ? { head: snapshot?.head, r: snapshot?.reading, saved: true,
        m: snapshot?.status === 'available' && Array.isArray(snapshot.meanings) &&
          snapshot.meanings.every(line => typeof line === 'string' && line.trim()) ? snapshot.meanings : [] }
    : historical ? node.record : deps.lookup?.(surface, node?.seq, node?.reading) || node?.record || null;
  const printed = typeof rec?.head === 'string' && rec.head.trim() ? rec.head : surface;
  const kept = historical || !!rec?.saved;
  const reading = kept ? (typeof rec?.r === 'string' && rec.r.trim() ? rec.r : printed === surface ? node?.reading || '' : '')
    : node?.reading || rec?.r || '';
  const list = Array.isArray(rec?.m) ? rec.m : rec?.m ? [rec.m] : [];
  const meanings = list.every(line => typeof line === 'string' && line.trim()) ? list : [];

  const wrap = wsEl(doc, 'div', 'ws-canonical-sheet');
  wrap.dataset.canonicalWordSheet = surface;

  // Layer 1: Headword, Reading, Meaning, Kanji breakdown (>= 18px)
  const head = wsEl(doc, 'h2', 'headword', printed);
  head.lang = 'ja';
  wrap.append(head);
  if (reading) {
    const readEl = wsEl(doc, 'p', 'reading', reading);
    readEl.lang = 'ja';
    wrap.append(readEl);
  }

  const live = !kept && !!rec?.r && !node?.sensePending && !node?.dictionaryError && !!meanings.length &&
    !(node?.readerChoice && !node.seq) && (!node?.matchedHead || node.matchedHead === printed);
  const context = live ? deps.wordKanjiContext?.(printed, reading, {
    seq: node?.seq, sense: node?.sense, recordSeq: rec?.seq, requested: rec?.r, gloss: meanings[0],
  }) : undefined;
  // Only an actual isolated live glyph can retain the old isolated label.
  const isolated = live && !!reading && !!rec?.r && (context === null ||
    (typeof deps.wordKanjiContext !== 'function' && reading === rec.r &&
      (node?.seq == null || String(node.seq) === String(rec.seq))));
  const occurrences = context?.rows || (printed.match(/\p{Unified_Ideograph}\p{Variation_Selector}*/gu) || []).map(char => ({ char }));
  if (occurrences.length) {
    const kRow = wsEl(doc, 'div', 'ws-kanji-breakdown');
    kRow.dataset.wordKanjiBreakdown = 'true';
    for (const { char: ch, sound, keyword } of occurrences) {
      const active = typeof deps.go === 'function' && !/\p{Variation_Selector}/u.test(ch) &&
        (typeof deps.canOpenKanji === 'function' ? deps.canOpenKanji(ch) === true
          : !!(deps.D?.kanji?.[ch] || deps.D?.wallChars?.has?.(ch) || deps.D?.wall?.info?.[ch]));
      const tile = wsEl(doc, active ? 'button' : 'span', 'ws-kanji-tile');
      if (active) { tile.type = 'button'; tile.dataset.kanjiTile = ch; }
      const g = wsEl(doc, 'span', 'ws-tile-kanji', ch);
      g.lang = 'ja';
      tile.append(g);
      if (sound) {
        const yomi = wsEl(doc, 'span', 'ws-tile-sub word-kanji-sound', sound.label);
        yomi.lang = 'ja'; tile.append(yomi);
      }
      if (keyword && wsTx(deps, '', 'en')) {
        const key = wsEl(doc, 'span', 'ws-tile-sub word-kanji-key');
        key.lang = 'en';
        key.append(wsEl(doc, 'span', 'word-kanji-label', 'Dictionary keyword '), wsEl(doc, 'strong', '', keyword.text));
        tile.append(key);
      } else if (isolated && printed === ch && wsTx(deps, '', 'en')) {
        const km = deps.D?.kanji?.[ch]?.m || deps.D?.wall?.info?.[ch]?.[2] || '';
        if (km) tile.append(wsEl(doc, 'span', 'ws-tile-sub', km.split(/[;,]/u)[0].trim()));
      }
      if (active) tile.addEventListener('click', () => deps.go({ t: 'kanji', id: ch, from: node?.from || null }, { invoker: tile }));
      kRow.append(tile);
    }
    wrap.append(kRow);
  }

  if (meanings.length) {
    const box = wsEl(doc, 'div', 'senses');
    if (meanings.length === 1) {
      box.append(wsEl(doc, 'p', 'gloss', meanings[0]));
    } else {
      const ol = wsEl(doc, 'ol', 'sense-list');
      for (const m of meanings) ol.append(wsEl(doc, 'li', '', m));
      box.append(ol);
    }
    wrap.append(box);
  }

  if (kept && !meanings.length) wrap.append(wsEl(doc, 'p', 'gloss absent',
    wsTx(deps, '残した語釈を確認できません。言葉は残っています。', 'The saved answer is unavailable. Your word is still kept.')));
  sheet.append(wrap);
  if (kept) return { wrap, nearSec: null, officialFold: null, encountersSec: null, stickyFooter: null };

  const layers = appendCanonicalWordSheetLayers(
    sheet,
    node,
    {
      surface: rec?.head || surface,
      lemma: surface,
      reading,
      entrySeq: node?.seq ?? rec?.seq ?? null,
      gloss: meanings[0] || '',
      targetTaskKey:
        node?.targetTaskKey ||
        deps.resolveTargetTaskKey?.(surface, reading, node?.seq ?? rec?.seq ?? null) ||
        null,
      contextTaskKey: node?.contextTaskKey || null,
      contextSentence: node?.contextSentence || '',
      contextSentenceEn: node?.contextSentenceEn || '',
      transferSentence: node?.transferSentence || null,
    },
    deps,
  );

  // Ensure ONE collapsed Sources disclosure sits before the sticky footer
  const sources = sheet.querySelector(':scope > .entry-sources');
  if (sources) sheet.append(sources);
  if (layers.stickyFooter) sheet.append(layers.stickyFooter);

  return { wrap, ...layers };
}

/**
 * Shared `Words → Reading Encounters` and `Words → Drafts` inbox tabs mounted inside
 * Corridor's Words surface, matching Mac & iPhone shared projections identically.
 */
function renderWordsInboxTabs(container, opts = {}, deps = {}) {
  const doc = wsDoc(container, deps);
  const activeTab = opts.activeTab === 'drafts' ? 'drafts' : 'encounters';

  const encounters = Array.isArray(opts.encounters) ? opts.encounters : [];
  const current = button => deps.readInboxActions ? deps.readInboxActions(button) : opts;
  const rowActions = (row, state) => wsWordEligibility(deps.wordActionEligibility, {
    targetTaskKey: row.targetTaskKey, surface: row.requestHeld ? '' : row.dictionaryHead?.surface || row.surface,
    reading: row.reading, contextTaskKey: row.contextTaskKey, contextSentence: row.contextSentence,
    sentenceHash: row.sentenceHash, intentProjection: state.intentProjection, fsrsProjection: state.fsrsProjection, drafts: state.drafts,
  }, row.eligibility || {});
  const liveRow = (row, button) => {
    const state = current(button);
    const known = state?.encounters?.find(item => item.id === row.id && item.surface === row.surface &&
      item.lemma === row.lemma && item.reading === row.reading && item.contextTaskKey === row.contextTaskKey &&
      item.contextSentence === row.contextSentence && item.sentenceHash === row.sentenceHash &&
      item.targetTaskKey === row.targetTaskKey && item.requestHeld === row.requestHeld &&
      item.dictionaryHead?.surface === row.dictionaryHead?.surface);
    return known ? rowActions(known, state) : null;
  };
  const drafts = Array.isArray(opts.drafts) ? opts.drafts : [];
  const historicalPreview = opts.historicalPreview || null;
  const queuedNewOrder = Array.isArray(opts.queuedNewOrder) ? opts.queuedNewOrder : [];

  const section = wsEl(doc, 'section', 'words-sec ws-inbox');
  section.dataset.wordsInbox = 'true';
  section.dataset.activeInboxTab = activeTab;

  // Tab bar
  const tabBar = wsEl(doc, 'div', 'ws-inbox-tabs');
  tabBar.setAttribute('role', 'tablist');
  tabBar.setAttribute('aria-label', wsTx(deps, '単語とカード', 'Words and cards'));

  const makeTab = (id, ja, en, count) => {
    const selected = activeTab === id;
    const btn = wsEl(doc, 'button', `ws-inbox-tab${selected ? ' is-active' : ''}`);
    btn.type = 'button';
    btn.id = `words-tab-${id}`;
    btn.tabIndex = selected ? 0 : -1;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(selected));
    btn.dataset.wordsInboxTab = id;
    btn.append(wsProse(doc, 'span', 'ws-tab-label', wsTx(deps, ja, en), deps));
    if (count > 0) btn.append(wsEl(doc, 'span', 'ws-tab-count', String(count)));
    btn.addEventListener('click', () => {
      if (selected) return;
      deps.onSelectTab?.(id);
    });
    return btn;
  };

  const projectedDraftsMap = opts.intentProjection?.drafts || {};
  const resolveDraftProjection = (d) => {
    if (!d?.draftId) return null;
    return projectedDraftsMap[d.draftId] || (d.projectedDisposition ? {
      disposition: d.projectedDisposition,
      cmdId: d.projectedCmdId || null,
      durability: d.projectedDurability || null,
      taskKey: d.projectedTaskKey || d.taskKey || null,
    } : null);
  };
  const draftGenStatus = (d) => (!d?.status || d.status === 'confirmed' ? 'ready' : d.status);

  const activeDraftCount = drafts.filter((d) => {
    if (!d) return false;
    const proj = resolveDraftProjection(d);
    return !proj?.disposition;
  }).length;
  const wordsTab = makeTab('encounters', 'タップした語', 'Words you tapped', encounters.length);
  const cardsTab = makeTab('drafts', '確認するカード', 'Cards to check', activeDraftCount + (historicalPreview?.items?.length || 0));
  tabBar.append(wordsTab, cardsTab);
  section.append(tabBar);

  const panel = wsEl(doc, 'div', 'ws-inbox-panel');
  panel.id = 'words-inbox-panel';
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', activeTab === 'drafts' ? cardsTab.id : wordsTab.id);
  panel.dataset.wordsInboxPanel = activeTab;

  for (const tab of [wordsTab, cardsTab]) {
    tab.setAttribute('aria-controls', panel.id);
    tab.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      let next;
      if (event.key === 'Home') next = wordsTab;
      else if (event.key === 'End') next = cardsTab;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') next = tab === wordsTab ? cardsTab : wordsTab;
      else return;
      event.preventDefault();
      next.focus(); // The host restores focus by ID when selection remounts the tabs.
      next.click();
    });
  }

  if (activeTab === 'encounters') {
    const labelledQueue = queuedNewOrder
      .map((item) => ({
        ...item,
        displayLabel: String(item?.term || item?.surface || '').trim(),
      }))
      .filter((item) => item.displayLabel.length > 0);
    if (labelledQueue.length) {
      const qBar = wsEl(doc, 'div', 'ws-queue-strip');
      qBar.dataset.intentQueueStrip = 'true';
      qBar.append(wsEl(doc, 'span', 'ws-queue-label', wsTx(deps, '次の学習順:', 'Next up:')));
      for (const item of labelledQueue.slice(0, 6)) {
        const chip = wsEl(doc, 'span', `ws-queue-chip${item.pinned ? ' is-pinned' : ''}`, item.displayLabel);
        chip.lang = 'ja';
        chip.dataset.queueTaskKey = item.taskKey || '';
        if (item.pinned) chip.dataset.queuePinned = 'true';
        qBar.append(chip);
      }
      panel.append(qBar);
    }

    if (!encounters.length) {
      panel.append(
        wsProse(
          doc,
          'p',
          'ws-inbox-empty',
          wsTx(
            deps,
            '読書中に開いた語がここに表示されます。',
            'Words you open while reading appear here.',
          ),
          deps,
        ),
      );
    } else {
      const list = wsEl(doc, 'div', 'ws-inbox-list');
      for (const row of encounters) {
        const card = wsEl(doc, 'article', 'ws-inbox-card');
        card.dataset.encounterRow = row.id || '';
        card.dataset.encounterStatus = row.status || '';

        const top = wsEl(doc, 'div', 'ws-inbox-card-top');
        const wordBtn = wsEl(doc, 'button', 'ws-inbox-word-btn');
        wordBtn.type = 'button';
        const surf = wsEl(doc, 'span', 'ws-inbox-word', row.surface || row.lemma || '');
        surf.lang = 'ja';
        wordBtn.append(surf);
        if (row.reading) {
          const rd = wsEl(doc, 'span', 'ws-inbox-reading', row.dictionaryHead
            ? '→ ' + row.dictionaryHead.surface + '（' + row.dictionaryHead.reading + '）' : row.reading);
          rd.lang = 'ja';
          wordBtn.append(rd);
        }
        wordBtn.addEventListener('click', () => {
          if (!liveRow(row, wordBtn)) return;
          deps.go?.(
            {
              t: 'word',
              id: row.lemma || row.surface,
              ...(row.reading ? { reading: row.reading } : {}),
              targetTaskKey: row.targetTaskKey || null,
              contextTaskKey: row.contextTaskKey || null,
              contextSentence: row.contextSentence || '',
              ...(row.sentenceHash ? { sentenceHash: row.sentenceHash } : {}),
              ...(row.requestHeld || row.readingHeld ? { requestHeld: true } : {}),
              transferSentence: row.transferSentence || null,
            },
            { invoker: wordBtn },
          );
        });
        top.append(wordBtn);

        const sigPair = WS_SIGNAL_LABELS[row.signal] || WS_SIGNAL_LABELS.lookup;
        const stPair = WS_STATUS_LABELS[row.status] || ['', row.status || ''];
        const metaLine = wsEl(
          doc,
          'span',
          'ws-inbox-meta',
          [
            wsEncounterDate(row),
            wsTx(deps, sigPair[0], sigPair[1]),
            row.count > 1 ? `×${row.count}` : '',
            stPair[0] || stPair[1] ? wsTx(deps, stPair[0], stPair[1]) : '',
          ]
            .filter(Boolean)
            .join(' · '),
        );
        top.append(metaLine);
        card.append(top);

        if (row.contextSentence) {
          card.append(wsProse(doc, 'p', 'ws-inbox-sentence', row.contextSentence, deps, 'ja'));
        }

        const actRow = wsEl(doc, 'div', 'ws-inbox-actions');
        const elg = rowActions(row, opts);
        if (elg.canStudyNext && row.targetTaskKey) {
          const b = wsEl(doc, 'button', 'ws-act-btn ws-act-primary', wsTx(deps, '次に学ぶ', 'Study next'));
          b.type = 'button';
          b.dataset.inboxAction = 'study-next';
          b.addEventListener('click', () => deps.onIntentAction?.({ type: 'queue-pin', taskKey: row.targetTaskKey, surface: row.surface }));
          actRow.append(b);
        }
        if (elg.canSkip && row.targetTaskKey) {
          const b = wsEl(doc, 'button', 'ws-act-btn ws-act-secondary', wsTx(deps, 'スキップ', 'Skip'));
          b.type = 'button';
          b.dataset.inboxAction = 'skip';
          b.addEventListener('click', () => deps.onIntentAction?.({ type: 'new-skip', taskKey: row.targetTaskKey, surface: row.surface }));
          actRow.append(b);
        }
        if (!row.requestHeld && elg.canMakeCard) {
          const b = wsEl(doc, 'button', 'ws-act-btn ws-act-primary', wsTx(deps, 'カードを作る', 'Make a card'));
          b.type = 'button';
          b.dataset.inboxAction = 'make-card';
          b.addEventListener('click', () =>
            liveRow(row, b)?.canMakeCard && deps.onIntentAction?.({
              type: 'card-request',
              ...(row.sentenceHash ? { sentenceHash: row.sentenceHash } : {}),
              surface: row.dictionaryHead?.surface || row.surface,
              reading: row.reading,
              contextTaskKey: row.contextTaskKey,
              contextSentence: row.contextSentence,
            }),
          );
          actRow.append(b);
        }
        if (elg.canPracticeOnce && row.canPracticeOnce !== false) {
          const b = wsEl(doc, 'button', 'ws-act-btn ws-act-practice', wsTx(deps, '1回だけ練習', 'Practice once'));
          b.type = 'button';
          b.dataset.inboxAction = 'practice-once';
          b.addEventListener('click', () =>
            deps.onPracticeOnce?.({
              surface: row.practiceHead?.surface || row.surface,
              printedSurface: row.surface,
              lemma: row.lemma,
              reading: row.practiceHead?.reading || row.reading,
              contextTaskKey: row.contextTaskKey || null,
              contextSentence: row.contextSentence,
              transferSentence: row.transferSentence || null,
              invoker: b,
            }),
          );
          actRow.append(b);
        }
        if (elg.canUndo && elg.undoTargetCmdId && (!row.requestHeld || elg.inLibrary)) {
          const b = wsEl(doc, 'button', 'ws-act-btn ws-act-undo', wsTx(deps, '取り消す', 'Undo'));
          b.type = 'button';
          b.dataset.inboxAction = 'undo';
          b.dataset.undoCmdId = elg.undoTargetCmdId;
          b.addEventListener('click', () => {
            const live = liveRow(row, b);
            if (live?.canUndo && live.undoTargetCmdId === elg.undoTargetCmdId)
              deps.onIntentAction?.({ type: 'undo', targetCmdId: elg.undoTargetCmdId, taskKey: row.targetTaskKey || null });
          });
          actRow.append(b);
        }
        if (actRow.childElementCount) card.append(actRow);
        list.append(card);
      }
      panel.append(list);
    }
  } else {
    // Drafts tab: per-job non-blocking draft confirmation + Historical Out-of-Library Preview.
    // Disposition ALWAYS derives strictly from `intentProjection.drafts[draftId]` (never a stale shadow flag!).
    const liveDrafts = drafts.filter((d) => {
      if (!d) return false;
      const proj = resolveDraftProjection(d);
      return proj?.disposition !== 'discard';
    });
    if (liveDrafts.length) {
      const draftList = wsEl(doc, 'div', 'ws-drafts-list');
      draftList.dataset.wordsDraftsList = 'true';
      for (const draft of liveDrafts) {
        const proj = resolveDraftProjection(draft);
        const genStatus = draftGenStatus(draft);
        const effectiveDisposition = proj?.disposition || null;
        const canonicalTaskKey =
          proj?.taskKey ||
          draft.taskKey ||
          wsFallbackDraftTaskKey(draft);
        const card = wsEl(doc, 'article', 'ws-inbox-card ws-draft-card');
        card.dataset.draftId = draft.draftId || '';
        card.dataset.draftStatus = effectiveDisposition ? 'confirmed' : genStatus;
        if (effectiveDisposition) card.dataset.draftDispositionState = effectiveDisposition;

        const top = wsEl(doc, 'div', 'ws-inbox-card-top');
        const head = wsEl(doc, 'span', 'ws-inbox-word', draft.word || draft.term || draft.surface || '');
        head.lang = 'ja';
        top.append(head);
        if (draft.reading) {
          const rd = wsEl(doc, 'span', 'ws-inbox-reading', draft.reading);
          rd.lang = 'ja';
          top.append(rd);
        }
        const dispLabels = effectiveDisposition ? WS_DRAFT_DISPOSITION_LABELS[effectiveDisposition] : null;
        const badgeText =
          genStatus === 'pending' && !draft.retryable
            ? wsTx(deps, '生成中', 'Generating')
            : genStatus === 'failed' || genStatus === 'interrupted' || draft.retryable === true
              ? wsTx(deps, '生成エラー', 'Failed')
              : effectiveDisposition
                ? dispLabels
                  ? wsTx(deps, dispLabels[0], dispLabels[1])
                  : wsTx(deps, '確定済み', 'Saved')
                : wsTx(deps, '確認待ち', 'Ready to confirm');
        const saving = deps.savingDraftChoice?.(draft);
        const badge = wsEl(doc, 'span', 'ws-inbox-meta', saving ? wsSavingLabel(deps, saving) : badgeText);
        if (saving) badge.setAttribute('role', 'status');
        top.append(badge);
        card.append(top);

        if (draft.sentenceJa) {
          card.append(wsProse(doc, 'p', 'ws-inbox-sentence', draft.sentenceJa, deps, 'ja'));
        }
        if (draft.meaning) {
          card.append(wsEl(doc, 'p', 'ws-inbox-gloss', draft.meaning));
        }

        const draftAdmittedInFsrs = wsIsFsrsAdmitted(
          canonicalTaskKey,
          opts.fsrsProjection || deps.getFsrsProjection?.() || null,
        );
        const laterChoice = state => {
          const task = state?.taskStates?.[canonicalTaskKey];
          return task?.cmdId && task.cmdId !== proj?.cmdId && ['pinned', 'skipped'].includes(task.state);
        };
        // Per-job non-blocking confirmation actions ONLY for ready, undisposed drafts
        if (!effectiveDisposition && genStatus === 'ready' && saving !== 'discard') {
          const actRow = wsEl(doc, 'div', 'ws-inbox-actions');
          const choices = [
            ['save', 'ws-act-secondary', '保存', 'Save'],
            ['add-to-study', 'ws-act-primary', '学習に追加', 'Add to study'],
            ['save-and-study-next', 'ws-act-primary', '保存して次に学ぶ', 'Save & study next'],
            ['discard', 'ws-act-undo', '破棄', 'Discard'],
          ];
          for (const [disp, cls, ja, en] of choices) {
            const btn = wsEl(doc, 'button', `ws-act-btn ${cls}`, wsTx(deps, ja, en));
            btn.type = 'button';
            btn.dataset.draftDisposition = disp;
            btn.addEventListener('click', () => {
              if (deps.readInboxActions) {
                const state = current(btn);
                if (!wsCurrentDraft(draft, state) || state.intentProjection?.drafts?.[draft.draftId]?.disposition) return;
              }
              deps.onIntentAction?.({
                type: 'draft-confirm',
                draftId: draft.draftId,
                disposition: disp,
                taskKey: canonicalTaskKey,
              });
            });
            actRow.append(btn);
          }
          card.append(actRow);
        } else if (
          effectiveDisposition && !saving &&
          effectiveDisposition !== 'discard' &&
          proj?.cmdId &&
          !draftAdmittedInFsrs && !laterChoice(opts.intentProjection)
        ) {
          const actRow = wsEl(doc, 'div', 'ws-inbox-actions');
          const undoBtn = wsEl(doc, 'button', 'ws-act-btn ws-act-undo', wsTx(deps, '取り消す', 'Undo'));
          undoBtn.type = 'button';
          undoBtn.dataset.draftUndo = 'true';
          undoBtn.dataset.undoCmdId = proj.cmdId;
          undoBtn.addEventListener('click', () => {
            if (deps.readInboxActions) {
              const state = current(undoBtn);
              const live = state?.intentProjection?.drafts?.[draft.draftId];
              if (!live || live.cmdId !== proj.cmdId || live.disposition === 'discard' ||
                  laterChoice(state.intentProjection) || wsIsFsrsAdmitted(live.taskKey || canonicalTaskKey, state.fsrsProjection)) return;
            }
            deps.onIntentAction?.({
              type: 'undo',
              targetCmdId: proj.cmdId,
              taskKey: canonicalTaskKey,
            });
          });
          actRow.append(undoBtn);
          card.append(actRow);
        } else if (!effectiveDisposition && (genStatus === 'failed' || genStatus === 'interrupted' || draft.retryable === true) && typeof deps.onRetryDraftJob === 'function') {
          card.append(
            wsProse(
              doc,
              'p',
              'ws-inbox-gloss',
              wsTx(
                deps,
                'このカードを保存できませんでした。',
                'Could not save this card.',
              ),
              deps,
            ),
          );
          const actRow = wsEl(doc, 'div', 'ws-inbox-actions');
          const retryBtn = wsEl(doc, 'button', 'ws-act-btn ws-act-secondary', wsTx(deps, 'もう一度試す', 'Retry'));
          retryBtn.type = 'button';
          retryBtn.dataset.draftRetry = 'true';
          retryBtn.dataset.draftId = draft.draftId || '';
          retryBtn.addEventListener('click', () => {
            deps.onRetryDraftJob(draft.draftId);
          });
          actRow.append(retryBtn);
          card.append(actRow);
        }
        draftList.append(card);
      }
      panel.append(draftList);
    }

    // One-time selectable Historical Out-of-Library Captures Preview
    if (historicalPreview && !historicalPreview.dismissed && historicalPreview.items?.length) {
      const previewBox = wsEl(doc, 'div', 'ws-historical-preview');
      previewBox.dataset.historicalPreview = 'true';
      previewBox.append(
        wsProse(
          doc,
          'h3',
          'ws-near-subhead',
          wsTx(
            deps,
            `以前タップした語（${historicalPreview.distinctSurfaces}語）`,
            `Words you tapped earlier (${historicalPreview.distinctSurfaces})`,
          ),
          deps,
        ),
      );
      const selectedSet = new Set();
      const reqBtn = wsEl(doc, 'button', 'ws-act-btn ws-act-primary', wsTx(deps, '選んだ語のカードを依頼', 'Request selected cards'));
      reqBtn.type = 'button';
      reqBtn.disabled = true;
      reqBtn.dataset.historicalRequestSelected = 'true';
      reqBtn.addEventListener('click', () => {
        if (!selectedSet.size) return;
        // A new observation can invalidate a checked row without changing
        // its spelling. A replacement must earn its own checkmark.
        const live = current(reqBtn)?.historicalPreview;
        if (!live || live.dismissed) return;
        const selected = [...selectedSet].filter(item => !item.readingHeld && live.items.some(now =>
          !now.readingHeld && now.surface === item.surface && now.lemma === item.lemma && now.reading === item.reading &&
          now.contextSentence === item.contextSentence && now.contextTaskKey === item.contextTaskKey &&
          now.latestTimestamp === item.latestTimestamp && now.latestSignal === item.latestSignal &&
          now.dictionaryHead?.surface === item.dictionaryHead?.surface));
        if (selected.length) deps.onHistoricalRequest?.(selected.map(item => item.dictionaryHead
          ? { ...item, ...item.dictionaryHead } : item));
      });
      const checkList = wsEl(doc, 'div', 'ws-historical-list');
      for (const item of historicalPreview.items.slice(0, 30)) {
        const label = wsEl(doc, 'label', 'ws-historical-item');
        const cb = wsEl(doc, 'input', 'ws-historical-check');
        cb.type = 'checkbox';
        cb.value = item.surface;
        cb.disabled = item.readingHeld === true;
        cb.addEventListener('change', () => {
          if (cb.checked && !item.readingHeld) selectedSet.add(item);
          else selectedSet.delete(item);
          reqBtn.disabled = selectedSet.size === 0;
        });
        const surf = wsEl(doc, 'span', 'ws-historical-word', item.surface);
        surf.lang = 'ja';
        label.append(cb, surf);
        if (item.readingHeld) label.append(wsEl(doc, 'span', 'ws-inbox-meta', wsTx(deps, '読みは未確認です', 'Reading unconfirmed')));
        else if (item.reading) label.append(wsEl(doc, 'span', 'ws-inbox-reading', item.dictionaryHead
          ? '→ ' + item.dictionaryHead.surface + '（' + item.reading + '）' : item.reading));
        if (item.count > 1) label.append(wsEl(doc, 'span', 'ws-inbox-meta', `×${item.count}`));
        checkList.append(label);
      }
      previewBox.append(checkList);

      const previewActions = wsEl(doc, 'div', 'ws-inbox-actions');
      const dismissBtn = wsEl(doc, 'button', 'ws-act-btn ws-act-secondary', wsTx(deps, '今回は閉じる', 'Dismiss preview'));
      dismissBtn.type = 'button';
      dismissBtn.dataset.historicalDismiss = 'true';
      dismissBtn.addEventListener('click', () => {
        deps.onHistoricalDismiss?.(historicalPreview.items.map((it) => it.surface));
      });
      previewActions.append(reqBtn, dismissBtn);
      previewBox.append(previewActions);
      panel.append(previewBox);
    }

    if (!liveDrafts.length && (!historicalPreview || historicalPreview.dismissed || !historicalPreview.items?.length)) {
      panel.append(
        wsProse(
          doc,
          'p',
          'ws-inbox-empty',
          wsTx(
            deps,
            '確認するカードはまだありません。',
            'No cards to check yet.',
          ),
          deps,
        ),
      );
    }
  }

  section.append(panel);
  container.append(section);
  return section;
}

/**
 * Dependency-injected WordSheet controller factory.
 */
function createWordSheetController(deps = {}) {
  return {
    appendLayers(sheet, node, wordInfo, extraDeps = {}) {
      return appendCanonicalWordSheetLayers(sheet, node, wordInfo, { ...deps, ...extraDeps });
    },
    render(sheet, node, extraDeps = {}) {
      return renderCanonicalWordSheet(sheet, node, { ...deps, ...extraDeps });
    },
    renderInbox(container, opts, extraDeps = {}) {
      return renderWordsInboxTabs(container, opts, { ...deps, ...extraDeps });
    },
    practiceOnce(hostEl, ctx, extraDeps = {}) {
      return launchUngradedPracticeOnce(hostEl, ctx, { ...deps, ...extraDeps });
    },
  };
}

export {
  WS_IJI_DEFAULT_URL,
  WS_SIGNAL_LABELS,
  WS_STATUS_LABELS,
  closeActivePracticeOnce,
  extractRenderedOfficialSiblingLinks,
  renderWordNearSection,
  renderWordOfficialIjiFold,
  renderWordEncountersSection,
  renderStickyWordFooter,
  launchUngradedPracticeOnce,
  appendCanonicalWordSheetLayers,
  renderCanonicalWordSheet,
  renderWordsInboxTabs,
  createWordSheetController,
};
