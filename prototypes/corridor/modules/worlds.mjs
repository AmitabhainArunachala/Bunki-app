import { shapeLabelsFor, shapeHeading } from './shape-labels.mjs';
import { shapeIndexFor } from './shape-families.mjs';
import { shapeTails } from '../data/share_alike/shape-tails.mjs';
import { wordKanjiContext } from '../corridor.js';
import { articleVocabulary } from './article-vocabulary-host.mjs';
import { owns } from './host.mjs';
/** worlds seam: split out of corridor.js (G3); now edited here directly. */
import { BEYOND_JOYO, D, GLUE_STROKE, GRAMMAR, INK_TEMPO, JOYO_JUDGEABLE, KANJI_QUEST_FAILED, KANJI_QUEST_STRUCTURAL, M4_COPY, MONTHS_EN, PARTICLES, PART_STROKES, PART_WRITTEN, ROMAJI, ROOM_NAMES, S, STROKE_SPEED_DEFAULT, STROKE_VIEWBOX, SVG_NS, THEME_UI, TOPIC_BLOCKS, TOPIC_KICKERS, TOPIC_ORDER, WW_CX, WW_CY, WW_KANJI_ANGLES, WW_REL, WW_RING2_ORDER, WW_RING2_SLOTS, WW_TRAIL_MAX, WW_WALK_KEY, _KDX_NPTS, _compsCache, _kdxDist, _kdxTemplates, animcjkApproved, animcjkShards, bi, biLabel, chipsFor, closeWorldPicker, confusablesFor, el, ensureArchiveIndex, ensureArticle, go, inkGroundFor, interaction, kanjiCourseApplyHelp, kanjiCourseRememberHelp, kanjiDisplayRecord, kanjiFamilyExposures, kanjiFamilyMounts, kanjiFamilyResolveExample, kanjiFamilyStamp, kanjiFamilyStampCurrent, kanjiFamilyTicket, kanjiFamilyTicketCurrent, kanjiFamilyViews, kanjiQuestFor, kanjiQuestLoading, kanjiQuestOwner, kanjiReadingsState, kanjiReferenceRows, kanjiStructureMounts, kanjiWorldEligible, kankenGradeLabel, kataToHira, keepNavigationReturn, loadReferenceExtra, motionEase, motionMs, openKanjiCourseUnit, openKanjiWorldEncounter, openPassage, openStrokePage, recordReady, recordWritable, refreshStrokeReadings, removeMini, render, renderFamilyExampleNode, renderKanjiCourseDoor, renderKanjiFamily, renderKanjiStructure, renderKdxGrid, renderSentenceTokens, renderSourceKanjiDoor, renderStudyFold, renderWordWeb, retainedKanjiRecord, scaleOut, sentenceDraftBindings, sentenceDraftInputErrors, sentenceDraftWindowEdits, shelfDay, skipState, srsKey, strokePathsFor, strokeReduced, strokeSpeed, syncStrokeNumbers, tx, withEn, wordBrush, wordWeb, writtenFormNote, wwP, wwReduced, wwShort, wwSpread, wwTokenIndex, wwTrail, lensDoor } from '../corridor.js';
import { radicalIndexFor, radicalDestination } from './radical-room.mjs';
import { articleEnglish, creditSources, readerTokenLead, completeExampleEnglish, ensureCanonicalSheetData, entryRow, exampleCredits, kanjiMasteryLabel, pageLightDoor, toSources } from '../corridor.js';
import { openWall } from './kanji-doors.mjs';
import { kankenList } from './kanji-levels.mjs';
import { buildWallKanjiRecord, renderCanonicalKanjiSheet } from './kanji-sheet.mjs';
import { directKureRequest, guidePhrasePattern, learnerGlosses, sentenceExpression, sentencePartNote, sentenceParticleUse, sharedWordRegister, wordCaption, wordSenseRef } from './word-guide.mjs';
import { encounterTrail, setTouchReadingShown } from './capture.mjs';
import { calendarExcerpt } from './calendar-context.mjs';
import { bankExamplesFor, displayKunReading, displayPairs, ensureDictionaryRowsForForm, ensureSense, lookup, nameReaderToken, partGloss, partMeaning, readerGlossLine, readingToken, readingTokenEntry, readyTokenReading, senseChoice, tokenReading, phoneticAnnotationIndices, sentenceReaderCut } from './dictionary.mjs';
import { aboveLearnerLevel, learnerLevel, listedLevelNumber, levelDistance, nearLevelFirst, themeIx, wordLevelNumber } from './learner.mjs';
import { catalogChip, levelChip, radicalInKanji, radicalDictionaryEntries, readerChoiceMatch, readerEntryNode, renderRadicalPage, shelfDateLabel } from './library.mjs';
import { scaleNodeBelongs } from './return.mjs';
import { endOfStudyDay } from './study-day.mjs';
import { learnerSourceLabel, shownAttribution } from './article-source.mjs';
import { teacherSentence } from './teacher.mjs';
import { openSlip, wordRow } from './word-entry.mjs';

function GRAMMARS() {
  return D.grammar || GRAMMAR;
}

function sentenceDraftInputMatches(input, view) {
  const binding = sentenceDraftBindings.get(input);
  return binding?.revision === (view.draft?.revision || null) &&
    binding.consumed === !!view.draft?.consumed && binding.displayText === input.value;
}

function sentenceDraftStatus(view, input) {
  if (sentenceDraftWindowEdits.has(input)) return tx('下書きはこの窓に残る。保存を利用できないため、閉じる前にコピーする。',
    'This draft stays in this window. Saving is unavailable; copy it before closing.');
  if (sentenceDraftInputErrors.has(input)) return tx('この編集を保存できない。下書きをコピーしてから確認する。',
    'This edit could not be kept. Copy the draft before checking it.');
  if (view.state === 'conflict') return tx('保存済みの文と復旧した下書きが異なる。下で続きを選ぶ。',
    'The saved text differs from the recovered draft. Choose which one to continue below.');
  if (view.error || view.state === 'unavailable') return tx('下書きの保存を確認できない。未保存の文をコピーしてから再読み込みする。',
    'Draft saving is unconfirmed. Copy any unsaved text before reloading.');
  if (view.state === 'pending' || view.state === 'saving') return tx('下書きを保存中…', 'Saving your draft…');
  if (!view.draft || view.state !== 'saved') return '';
  return view.draft.consumed ? tx('回答を保存した。次の文を書ける。', 'Response saved. You can write the next one.')
    : !view.draft.text && !view.draft.transcriptOpened ? tx('下書きを空にして、この端末に保存した。', 'Draft cleared on this device.')
    : tx('下書きをこの端末に保存した。閉じても続きを書ける。', 'Draft saved on this device. You can close the app and continue later.');
}

function sentenceDraftCopyButton(getText, note) {
  const button = biLabel('button', 'chip', '下書きをコピー', 'copy draft'); button.type = 'button';
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(getText()); note.textContent = tx('下書きをコピーした。', 'Draft copied.'); }
    catch { note.textContent = tx('文を選択してコピーする。', 'Select the draft text and copy it.'); }
  });
  return button;
}

function beyondJoyo(ch) {
  // kana, numerals and marks are never "beyond" anything on their own — the dial replaces
  // KANJI a learner at this level would not have met
  if (!JOYO_JUDGEABLE.test(ch)) return false;
  const k = D.kanken[ch];
  // …and a kanji the 漢検 table does not carry is not 常用. The table holds
  // 2,453 characters and every common one is in it; 硯, 蟹, 學, 國, 纂, 鐵 are
  // not. Reading "unknown" as jōyō made the dial inert for precisely the
  // characters it exists to replace (PR #77 b4d6b825, E3 round-D, reader lens).
  return !k || BEYOND_JOYO.has(k.kk);
}

function storySeries(p) {
  const cut = /^aozora:(\d+)(?:-(\d+))?$/u.exec(String(p?.id || ''));
  const author = /^青空文庫\s+([^\s「『]+)[「『]/u.exec(String(p?.attribution || ''))?.[1];
  return cut && author ? { key: author, work: cut[1], cut: Number(cut[2] || 1) } : null;
}

function storyLevel(p) {
  const authored = /^N[1-5]\+?$/u.test(p?.authorLevel || '') ? p.authorLevel : '';
  const level = authored || p?.readingFacets?.jlpt || '';
  return { level, authored, step: level.replace(/\+$/u, '') };
}

function storyTopicKey(p) {
  if (p.source === 'isa-yasashii-glossary') return 'glossary';
  if (TOPIC_KICKERS[p.topic]) return p.topic;
  const topics = p.readingFacets?.topics || [];
  for (const topic of TOPIC_ORDER) if (topics.includes(topic)) return topic;
  return ['essay', 'graded', 'primary'].includes(p.lane) ? p.lane : 'reading';
}

function storyTopic(p) {
  const key = storyTopicKey(p);
  if (key === 'glossary') return ['用語集', 'Glossary'];
  if (TOPIC_KICKERS[key]) return TOPIC_KICKERS[key];
  return { essay: ['随筆', 'Essay'], graded: ['読み物', 'Graded reading'], primary: ['資料', 'Source'] }[key] || ['読み物', 'Reading'];
}

function storyBlock(p) {
  return `var(--kicker-${TOPIC_BLOCKS[storyTopicKey(p)] || 'ai'})`;
}

function storyAccent(p) {
  return /^#[0-9a-f]{6}$/iu.test(p.accent || '') ? p.accent : storyBlock(p);
}

function storyPictureSource(p) {
  const pic = p.picture;
  if (!pic || typeof pic.src !== 'string' || !/^(?:articles|\.\.\/api\/day-articles\/\d{4}-\d\d-\d\d)\/pictures\/[\w.-]+\.(webp|jpe?g|png|avif)$/u.test(pic.src)) return null;
  if (window.__CORRIDOR_STANDALONE__ === true) return null;
  return pic;
}

function storyHeroKanji(p) {
  return typeof p?.heroKanji === 'string' && /^[\p{Script=Han}々]{1,2}$/u.test(p.heroKanji) ? p.heroKanji : '';
}

function storyPicture(p, { eager = false, cls = 'story-picture' } = {}) {
  const frame = el('span', cls);
  const kanjiSheet = () => {
    const kanji = storyHeroKanji(p);
    if (!kanji) return false;
    frame.classList.add('is-kanji');
    frame.querySelector('.story-img')?.remove();
    const glyph = el('span', 'story-hero-kanji', kanji);
    glyph.lang = 'ja';
    glyph.dataset.uiContent = 'learning';
    glyph.setAttribute('aria-hidden', 'true');
    frame.prepend(glyph);
    return true;
  };
  const pic = storyPictureSource(p);
  if (!pic) return kanjiSheet() ? frame : null;
  const img = el('img', 'story-img');
  img.src = `data/${pic.src}`;
  if (pic.srcSmall && /^articles\/pictures\/[\w.-]+$/u.test(pic.srcSmall) && pic.wSmall && pic.w) {
    img.srcset = `data/${pic.srcSmall} ${pic.wSmall}w, data/${pic.src} ${pic.w}w`;
    img.sizes = '(max-width: 520px) 100vw, 50vw';
  }
  // inside a card the headline already names the story, so the picture is quiet to a screen reader
  img.alt = '';
  if (pic.w && pic.h) { img.width = pic.w; img.height = pic.h; }
  img.loading = eager ? 'eager' : 'lazy';
  img.decoding = 'async';
  // a picture that cannot load gives way to the key kanji, or takes its band with it
  img.addEventListener('error', () => { if (!kanjiSheet()) frame.remove(); }, { once: true });
  frame.append(img);
  return frame;
}

function storyKicker(p) {
  const [ja, en] = storyTopic(p);
  const kicker = el('span', 'story-kicker');
  kicker.append(el('span', 'l-ja', tx(ja, en)));
  return kicker;
}

function storyVersions(p) {
  const originalId = p.adaptation?.basedOn;
  if (originalId) {
    const original = D.passages.find((x) => x.id === originalId && D.libraryDiscoverable?.(x) !== false);
    return original ? { original, easy: p } : null;
  }
  const easy = D.passages.find((x) => x.adaptation?.basedOn === p.id && D.libraryDiscoverable?.(x) !== false);
  return easy ? { original: p, easy } : null;
}

/** The Living World's words under a kanji: the easiest first, and with a level chosen (M10) the nearest to it first. */
function livingWords(ch, limit = 3) {
  const step = ({ rec }) => Number(/^N([1-5])$/u.exec(rec.jlpt || '')?.[1]) || 0;
  const words = (D.kanjiWords?.[ch] || []).map((word) => ({ word, rec: D.dict?.[word] }))
    .filter(({ word, rec }) => rec?.r && rec.m && word.length > 1 && word.length <= 4 && word.includes(ch))
    .sort((a, b) => step(b) - step(a) || a.word.length - b.word.length);
  return nearLevelFirst(words, ({ word }) => listedLevelNumber(word)).slice(0, limit).map(({ word, rec }) => ({ word, reading: rec.r,
    meaning: String(Array.isArray(rec.m) ? learnerGlosses(word, rec, D.dict)[0] : rec.m).split(';')[0].trim() }));
}

/** The version of a story that stands nearer the learner's level (M10): the easier one where that is nearer, else the story. */
function nearerVersion(p, level) {
  const away = (one) => levelDistance(Number(storyLevel(one).step.slice(1)) || null, level);
  const easy = level && storyVersions(p)?.easy;
  return easy && away(easy) < away(p) ? easy : p;
}

/** The shelf's stories, nearest the learner's level first; a story counts at its nearer version. No level, no change. */
function nearStories(stories, level) {
  return nearLevelFirst(stories, (p) => Number(storyLevel(nearerVersion(p, level)).step.slice(1)) || null, level);
}

/** The version a story's shelf card stands for: the nearer one, until the learner has opened the original itself. */
function cardVersion(p, level) {
  return owns(S.readerPos, p.id) || owns(S.readDone, p.id) ? p : nearerVersion(p, level);
}

function storyYourWords(p) {
  const forms = articleVocabulary(p).forms;
  if (!Array.isArray(forms) || !forms.length) return 0;
  const inText = new Set(forms), seen = new Set();
  for (const t of S.taken) if (t.t === 'word' && inText.has(t.id)) seen.add(t.id);
  return seen.size;
}

function storyInstrument(p, full = false) {
  const line = el('div', 'story-instrument');
  line.append(levelChip(p), storyKicker(p));
  const fact = (text, cls = '') => {
    const span = el('span', `story-fact${cls ? ` ${cls}` : ''}`, text);
    line.append(span);
    return span;
  };
  if (full && p.chars) fact(tx(`${p.chars.toLocaleString('ja-JP')}字`, `${p.chars.toLocaleString('en-GB')} chars`), 'story-chars');
  const mine = full ? storyYourWords(p) : 0;
  if (mine) fact(tx(`保存した語 ${mine}`, `${mine} of your words`), 'story-mine');
  return line;
}

function storyLede(p) {
  const text = String(p.snippet || '').replace(/\s+/gu, ' ').trim();
  if (!text) return '';
  const end = text.search(/[。！？]/u);
  return end >= 0 ? text.slice(0, end + 1) : `${text}…`;
}

function storyDate(p, short = false) {
  const day = shelfDay(p);
  if (!day) return null;
  const stamp = el('time', 'story-date');
  stamp.dateTime = day;
  if (!short) stamp.textContent = shelfDateLabel(day);
  else {
    const [y, m, d] = day.split('-').map(Number);
    const thisYear = new Date().getFullYear() === y;
    stamp.textContent = bi() ? `${d} ${MONTHS_EN[m - 1]}${thisYear ? '' : ` ${y}`}` : `${thisYear ? '' : `${y}年`}${m}月${d}日`;
  }
  return stamp;
}

function paintTok(span, token, index) {
  // Ladder · ふりがな なし: a touched word shows its own reading too (the tap's first rung)
  const hasReading = S.dials.furigana === 2 || !!S.revealed?.has(index) ||
    (S.dials.furigana === 1 && aboveLearnerLevel(token.b)); // M10 · a word above his level keeps its reading on touch
  const hasEn = S.glossed?.has(index);
  if (S.dials.furigana === 1) {
    for (const rt of span.querySelectorAll('rt')) setTouchReadingShown(rt, hasReading);
  } else if (S.dials.furigana === 0) {
    // Off never borrows the reveal rung. Replacing only the word row keeps
    // an explicitly requested English gloss in its original position.
    const built = span.querySelector('ruby');
    if (hasReading !== !!built) {
      const next = wordRow(displayPairs(token), {
        furigana: hasReading ? 1 : 0,
        revealed: hasReading,
      });
      const row = span.querySelector('.tok-word');
      if (row) {
        row.replaceWith(next);
      } else {
        span.querySelector('.tok-en')?.remove();
        span.textContent = '';
        span.append(next);
      }
    }
  }
  span.classList.toggle('lit', !!(S.revealed?.has(index) || hasEn));
  const existingEn = span.querySelector('.tok-en');
  if (hasEn && !existingEn) {
    span.classList.add('has-en');
    span.append(readerGlossLine(token));
  } else if (!hasEn && existingEn) {
    span.classList.remove('has-en');
    existingEn.remove();
  }
  // Ladder · while its English shows, this occurrence's depth dot steps aside (the DOTS slice's hook)
  if (hasEn) span.dataset.depthAside = 'meaning';
  else delete span.dataset.depthAside;
  nameReaderToken(span, token, index, 'word');
}

function kanjiSlipReading(k) {
  if (!k) return '';
  return kataToHira(String(k.on?.[0] || '')) || String(k.kun?.[0] || '').split('.')[0];
}

function kanjiCourseEvidencePatch(latest, evidence) {
  const seen = new Set((latest.obslog || []).map((row) => JSON.stringify(row)));
  const rows = evidence.obslog.filter((row) => !seen.has(JSON.stringify(row)));
  const lessonsDone = { ...latest.lessonsDone };
  for (const [id, result] of Object.entries(evidence.lessonsDone)) {
    if (!lessonsDone[id] || lessonsDone[id].ts <= result.ts) lessonsDone[id] = result;
  }
  return { lessonsDone, obslog: [...(latest.obslog || []), ...rows] };
}

function kanjiCourseNodeUnit(node) {
  const course = window.BunkiKanjiCourse;
  if (node?.t === 'kanji') return course?.unitForCharacter(node.id) || null;
  if (node?.t !== 'word' || typeof node.reading !== 'string') return null;
  return course?.unitForTask?.({ type: 'word', id: node.id, reading: node.reading }) || null;
}

function kanjiCourseTeachingHelp(visit, target) {
  if (visit?.unitId !== 'shiki-shoku' || !recordReady(visit.epoch)) return;
  const at = Date.now();
  return kanjiCourseRememberHelp(visit, [
    { what: 'teaching-card', about: { kind: 'kanji', literal: target.kanji }, reveals: ['meaning', 'form'], at },
    { what: 'teaching-card', about: { kind: 'word', term: target.wordKey, reading: target.readings[0] },
      reveals: ['reading', 'meaning', 'form'], at },
  ]);
}

function kanjiCourseReferenceHelp(visit, node) {
  if (visit?.unitId !== 'shiki-shoku' || !recordReady(visit.epoch) ||
      !['kanji', 'word'].includes(node?.t)) return;
  const about = node.t === 'kanji' ? { kind: 'kanji', literal: node.id }
    : typeof node.reading === 'string' && node.reading.trim()
      ? { kind: 'word', term: node.id, reading: node.reading } : null;
  const help = { what: 'dictionary-entry', ...(about ? { about } : {}),
    reveals: node.t === 'word' ? ['reading', 'meaning', 'form'] : ['meaning', 'form'], at: Date.now() };
  const kept = kanjiCourseRememberHelp(visit, [help]);
  visit.supportedPractice = true;
  if (kept?.then) return kept.then(() => kanjiCourseApplyHelp(visit));
  kanjiCourseApplyHelp(visit);
}

function kanjiCourseReturnFrame() {
  const frame = S.navigationReturns.at(-1);
  return frame?.destination === 'lessons' && frame.kanjiCourseReturn?.visit === S.kanjiCourse ? frame : null;
}

function kanjiCourseEntryNode(visit, target, type) {
  // A finder/Atlas detour can put generic frames above this course's caller.
  // Keep the nearest live capsule for this visit without rewriting older ones.
  // A visit's creation-time origin is not evidence of the current source.
  const live = visit && visit === S.kanjiCourse && recordReady(visit.epoch) &&
    !S.navigationReturns.some((frame) => frame.kanjiCourseReturn &&
      (!recordReady(frame.kanjiCourseReturn.epoch) ||
        (frame.view === 'review' && S.review !== frame.kanjiCourseReturn.review)));
  const frame = live ? [...S.navigationReturns].reverse().find((candidate) =>
    candidate.destination === 'lessons' && candidate.kanjiCourseReturn?.visit === visit) : null;
  const origin = frame?.kanjiCourseReturn.originNode;
  if (type === 'kanji' && origin?.t === 'kanji' && origin.id === target.kanji) return { ...origin };
  if (type === 'word' && origin?.t === 'word' && origin.id === target.wordKey &&
      target.readings?.includes(origin.reading)) return { ...origin };
  return { t: type, id: type === 'kanji' ? target.kanji : target.wordKey,
    ...(type === 'word' && target.readings?.length === 1 ? { reading: target.readings[0] } : {}) };
}

function kanjiCourseRunKind(run) {
  if (!run || run.complete || run.schemaVersion !== 2) return null;
  return run.targets.length === 1 ? run.targets[0] : 'mixed';
}

function kanjiRoomEntry(visit, entry) {
  const occupying = kanjiCourseRunKind(visit?.run);
  if (!occupying) return 'start';
  return occupying === entry ? 'resume' : `blocked-${occupying}`;
}

function kanjiChooseRoom(visit, room) {
  const entry = kanjiRoomEntry(visit, room);
  visit.chooser = false;
  visit.blocked = entry.startsWith('blocked-') ? entry.slice('blocked-'.length) : null;
  if (entry === 'start') Object.assign(visit, { room, stage: 'intro', index: 0, feedback: null });
}

function kanjiEnterCourseDoor(node, invoker) {
  if (!openKanjiCourseUnit(node, invoker)) return false;
  const visit = S.kanjiCourse, entry = kanjiRoomEntry(visit, 'mixed');
  visit.chooser = false;
  visit.blocked = entry.startsWith('blocked-') ? entry.slice('blocked-'.length) : null;
  if (entry === 'start' && visit.room) Object.assign(visit, { room: null, stage: 'intro', index: 0, feedback: null });
  render();
  return true;
}

function openKanjiRooms(node, invoker) {
  if (!openKanjiCourseUnit(node, invoker)) return false;
  Object.assign(S.kanjiCourse, { chooser: true, blocked: null, carried: node.t === 'word' ? node.id : null });
  render(); document.getElementById('kanji-course-title')?.focus();
  return true;
}

function renderKanjiRoomChooser(main, visit, redraw) {
  main.append(el('h2', 'list-head', tx(...M4_COPY['R-02'])));
  for (const [room, scope] of [['reading', 'R-04'], ['meaning', 'R-06']]) {
    const door = el('button', 'study-door');
    door.type = 'button'; door.id = `kanji-room-${room}`; door.dataset.studyDoor = `room-${room}`;
    door.append(el('span', 'study-door-t', tx(...ROOM_NAMES.rooms[`room-${room}`])), el('span', 'study-door-sub', tx(...M4_COPY[scope])));
    door.disabled = !!visit.pending;
    door.addEventListener('click', () => {
      if (S.kanjiCourse !== visit || visit.pending) return;
      kanjiChooseRoom(visit, room); redraw();
    });
    main.append(door);
  }
}

function kanjiQuestStructural(journey) {
  const view = journey.lifecycle.inspect();
  return !view.root || KANJI_QUEST_STRUCTURAL.includes(view.phase);
}

function kanjiQuestSeed(node, module) {
  // an imported source's context beside a passage index is conflicting provenance (W5 2000): no quest, never a passage seed
  if (node?.t !== 'word' || node.id !== '職業' || node.sourceContext != null) return null;
  const sentence = teacherSentence(node);
  const token = sentence?.p.tokens[sentence.index];
  if (!sentence || token?.b !== node.id) return null;
  const nth = kanjiQuestSentences(sentence.p).filter((s) => s.end <= sentence.start && s.quote === sentence.quote).length;
  return module.questSeed({ source: 'passage', passage: sentence.p.id, quote: sentence.quote, nth,
    offset: sentence.p.tokens.slice(sentence.start, sentence.index).map((t) => t.s).join('').length, surface: token.s, word: node.id });
}

function kanjiQuestSentences(p) {
  const sentences = [];
  for (let index = 0; index < p.tokens.length;) {
    const sentence = teacherSentence({ from: { passage: p.id, index } });
    if (!sentence || sentence.end <= index) break;
    sentences.push({ start: sentence.start, end: sentence.end, quote: sentence.quote });
    index = sentence.end;
  }
  return sentences;
}

function kanjiQuestQuote(seed) {
  const quote = seed?.sourceOccurrence?.quote;
  return typeof quote === 'string' ? quote : null;
}

function kanjiQuestStale(seed, redraw = null) {
  const at = seed?.sourceOccurrence;
  if (at?.source !== 'passage' || typeof at.quote !== 'string' || !Number.isInteger(at.nth) || !Number.isInteger(at.offset) ||
      typeof at.surface !== 'string' || at.quote.slice(at.offset, at.offset + at.surface.length) !== at.surface) return 'unverifiable';
  const load = (key, start) => {
    let entry = kanjiQuestLoading.get(key);
    if (!entry) {
      const loading = { state: 'pending', waiters: new Set() };
      kanjiQuestLoading.set(key, entry = loading);
      start().then(() => kanjiQuestLoading.delete(key), () => { loading.state = 'failed'; }).finally(() => {
        // each waiter is its own page's redraw, which draws nothing once that page is no longer current
        const waiters = [...loading.waiters];
        loading.waiters.clear();
        for (const wake of waiters) wake();
      });
    }
    if (entry.state === 'pending' && redraw) entry.waiters.add(redraw);
    return entry.state === 'failed' ? 'unverifiable' : null;
  };
  const p = D.passages?.find((entry) => entry.id === at.passage);
  // the main index boots first; an archive passage is known only once the archive index has loaded (the standalone build has none)
  if (!p) return D.archive || window.__CORRIDOR_STANDALONE__ === true || typeof ensureArchiveIndex !== 'function' ? 'unverifiable'
    : load('archive-index', () => ensureArchiveIndex());
  if (!p.tokens) return typeof ensureArticle === 'function' ? load(`passage:${p.id}`, () => ensureArticle(p)) : 'unverifiable';
  const sentence = kanjiQuestSentences(p).filter((s) => s.quote === at.quote)[at.nth];
  if (!sentence) return 'changed';
  // the selected word, recomputed in the current tokens: a token starting at the stored offset with the stored surface and base
  let offset = 0;
  for (let index = sentence.start; index < sentence.end; index += 1) {
    if (offset === at.offset) return p.tokens[index].s === at.surface && p.tokens[index].b === at.word ? false : 'unverifiable';
    offset += p.tokens[index].s.length;
  }
  return 'unverifiable';
}

function kanjiQuestLine(id, n = 0) {
  if (id === 'K-26') return tx('記録が切り替わったため、この練習は保存できません。', 'The learner record changed. This session cannot be saved.');
  return tx(...M4_COPY[id].map((text) => text.replace('${n}', n)));
}

function kanjiQuestLines(journey, action, out) {
  if (['published', 'already-completed', 'exists', 'absent', 'pool-full'].includes(out.kind)) return [];
  if (out.kind === 'owner-changed' || out.kind === 'structural') return action === 'retire' ? [] : [out.kind === 'structural' ? 'Q-17' : 'K-26'];
  const own = out.kind === 'uncertain' ? 'Q-21' : KANJI_QUEST_FAILED[action];
  const lines = own && action !== 'retire' ? [own] : [];
  const view = journey.lifecycle.inspect();
  if (view.phase === 'publication-hold' && Date.now() < view.holdUntil && !journey.quest.toldHold) {
    journey.quest.toldHold = true; lines.push('Q-25');
  }
  return lines;
}

function kanjiQuestBinding(journey, run) {
  const binding = journey.quest.state.sessions.get(run?.sessionId)?.binding;
  return binding?.goals.length ? binding : null;
}

function kanjiQuestBound(visit) {
  const journey = kanjiQuestFor(visit);
  return !!(journey && visit.run && kanjiQuestBinding(journey, visit.run));
}

function kanjiQuestWordsDone(run) {
  return run.attempts.filter((attempt, index) => run.responses[index]?.action === 'answer' && attempt.feedbackAt !== null &&
    attempt.selfCheck !== null).length;
}

function kanjiQuestRunStarted(visit) {
  const journey = kanjiQuestFor(visit);
  if (!journey) return;
  visit.questSettle = null;
  journey.quest.module.bindRun(journey.quest.state, journey.lifecycle, visit.run, { eligible: (goal) => kanjiQuestStale(goal.seed) === false });
}

function kanjiQuestSettle(visit) {
  const journey = kanjiQuestFor(visit), course = window.BunkiKanjiCourse, run = visit.run;
  const binding = journey && run ? kanjiQuestBinding(journey, run) : null;
  if (!binding || !journey.quest.module.runQualifies(run, binding, course)) return null;
  const settle = { sessionId: run.sessionId, pending: true, lines: [] };
  visit.questSettle = settle;
  const owned = kanjiQuestOwner(journey);
  return journey.quest.module.settleRun(journey.lifecycle, journey.quest.state, run, { course, owned }).then((results) => {
    // a binding made under another activation, journey or generation wrote nothing here, and the quest's state now is unknown
    // to this page (W12 2000 L3): Q-21, never "still in progress"
    if (!results.length) { settle.lines = owned() ? ['Q-21'] : ['K-26']; return; }
    for (const { goalId, complete, retire } of results) {
      const done = ['published', 'already-completed'].includes(complete.kind);
      if (done && visit.quest?.goalId === goalId) visit.quest.done = true;
      for (const id of done ? ['Q-12', ...(retire ? kanjiQuestLines(journey, 'retire', retire) : [])] : kanjiQuestLines(journey, 'complete', complete))
        if (!settle.lines.includes(id)) settle.lines.push(id);
    }
  }, () => { settle.lines = kanjiQuestLines(journey, 'complete', { kind: 'uncertain' }); }).finally(() => {
    settle.pending = false;
    kanjiQuestRedraw(visit);
  });
}

function kanjiQuestSelfCheck(visit, attemptId, choice) {
  if (!kanjiQuestBound(visit)) return false;
  visit.run = window.BunkiKanjiCourse.selfCheck(visit.run, attemptId, choice, Date.now());
  visit.hookOutcomes[attemptId] = { write: false, reason: 'hook-unavailable' };
  kanjiQuestSettle(visit);
  render();
  return true;
}

function kanjiQuestRedraw(visit) {
  if (S.kanjiCourse !== visit || S.view !== 'lessons' || !recordReady(visit.epoch)) return;
  render(); document.getElementById('kanji-course-title')?.focus({ preventScroll: true });
}

async function kanjiQuestAct(visit, act) {
  const journey = kanjiQuestFor(visit), quest = visit.quest;
  if (!journey || !quest || visit.pending) return null;
  visit.pending = true; quest.lines = []; render();
  let out;
  try { out = await act(journey.quest.module, journey.lifecycle, journey.quest.state, { owned: kanjiQuestOwner(journey) }); }
  catch { out = { kind: 'uncertain' }; }
  visit.pending = false;
  return visit.quest === quest ? { journey, quest, out } : null;
}

async function kanjiQuestCreate(visit) {
  const acted = await kanjiQuestAct(visit, (module, lc, state, opts) => module.createQuest(lc, state, visit.quest.seed, opts));
  if (acted) {
    const { journey, quest, out } = acted;
    if ((out.kind === 'published' && out.goalId != null) || (out.kind === 'exists' && out.status === 'unfinished'))
      Object.assign(quest, { goalId: out.goalId, view: 'page' });
    else if (out.kind === 'pool-full') quest.view = 'pool';
    // an End still pending for this occurrence, or a create already in flight that has not resolved, is not known either way
    else quest.lines = kanjiQuestLines(journey, 'create', out.kind === 'published' || out.kind === 'pending-end' ||
      out.reason === 'create-unresolved' ? { kind: 'uncertain' } : out);
  }
  kanjiQuestRedraw(visit);
}

async function kanjiQuestEnd(visit) {
  const acted = await kanjiQuestAct(visit, (module, lc, state, opts) => module.endQuest(lc, state, visit.quest.goalId, opts));
  if (acted) {
    const { journey, quest, out } = acted;
    quest.confirmEnd = false;
    if (out.kind === 'published' || out.kind === 'absent') Object.assign(quest, { view: 'ended', lines: out.kind === 'published' ? ['Q-24'] : [] });
    else quest.lines = kanjiQuestLines(journey, 'end', out);
  }
  kanjiQuestRedraw(visit);
}

async function kanjiQuestClear(visit, goalId) {
  const acted = await kanjiQuestAct(visit, (module, lc, state, opts) => module.clearCompleted(lc, state, goalId, opts));
  if (acted) acted.quest.lines = kanjiQuestLines(acted.journey, 'retire', acted.out);
  kanjiQuestRedraw(visit);
}

function kanjiQuestOpen(node, invoker, seed, goalId) {
  if (!openKanjiCourseUnit(node, invoker)) return false;
  Object.assign(S.kanjiCourse, { chooser: false, blocked: null,
    quest: { seed, goalId, view: goalId === null ? 'objective' : 'page', lines: [], confirmEnd: false, done: false } });
  render(); document.getElementById('kanji-course-title')?.focus();
  return true;
}

function kanjiQuestStage(visit) {
  const quest = visit.quest, journey = quest ? kanjiQuestFor(visit) : null;
  if (!journey) { if (quest) visit.quest = null; return null; }
  if (quest.view === 'page' && !quest.done &&
      !journey.quest.module.quests(journey.lifecycle.inspect().root).some((goal) => goal.id === quest.goalId)) quest.view = 'ended';
  return quest.view;
}

function kanjiQuestPool(main, visit, journey, button, redraw) {
  main.append(el('p', 'gloss', kanjiQuestLine('Q-13r')));
  const go = (goal, confirmEnd) => {
    visit.quest = { seed: goal.seed, goalId: goal.id, view: 'page', lines: [], confirmEnd, done: false }; redraw();
  };
  for (const goal of journey.quest.module.quests(journey.lifecycle.inspect().root)) {
    if (goal.status === 'unfinished') {
      main.append(el('p', 'fine', kanjiQuestLine('Q-08')));
      const sentence = kanjiQuestQuote(goal.seed);
      if (sentence) main.append(el('p', 'fine', sentence));
      main.append(button(`kanji-quest-resume-${goal.id}`, ...M4_COPY['Q-08b'], () => go(goal, false)),
        button(`kanji-quest-end-${goal.id}`, ...M4_COPY['Q-10'], () => go(goal, true)));
    } else if (goal.status === 'completed') {
      main.append(button(`kanji-quest-clear-${goal.id}`, ...M4_COPY['Q-26'], () => kanjiQuestClear(visit, goal.id)));
    }
  }
}

function kanjiQuestRender(main, visit, redraw, button) {
  const quest = visit.quest, journey = kanjiQuestFor(visit);
  if (!quest || !journey) return false;
  const { module } = journey.quest;
  const lines = (ids) => {
    for (const id of ids) { const line = el('p', 'gloss', kanjiQuestLine(id)); line.setAttribute('role', 'status'); main.append(line); }
  };
  if (journey.quest.restarted && quest.view === 'page') { journey.quest.restarted = false; lines(['Q-15r']); }
  lines(quest.lines);
  if (quest.view === 'room' || quest.view === 'ended') return false;
  main.append(el('h2', 'list-head kanji-quest-head', kanjiQuestLine('Q-02'))); // everything-on prototype: the class carries the 新 mark
  if (kanjiQuestStructural(journey)) { lines(['Q-17']); return true; }
  const root = journey.lifecycle.inspect().root;
  if (quest.view === 'pool') { kanjiQuestPool(main, visit, journey, button, redraw); return true; }
  if (quest.view === 'objective') {
    // no reading: the next thing asked is the reading (§2.1)
    main.append(el('p', 'gloss', kanjiQuestLine('Q-03')));
    const sentence = kanjiQuestQuote(quest.seed);
    if (sentence) main.append(el('p', 'fine', kanjiQuestLine('Q-04')), el('p', 'gloss', sentence));
    main.append(el('p', 'fine', kanjiQuestLine('Q-14')), el('p', 'fine', kanjiQuestLine('Q-06')));
    const goal = module.questFor(root, quest.seed);
    if (goal?.status === 'completed') {
      lines(['Q-12']);
      main.append(button('kanji-quest-clear', ...M4_COPY['Q-26'], () => kanjiQuestClear(visit, goal.id)));
    } else if (module.quests(root).length >= journey.module.LIMITS.goals) kanjiQuestPool(main, visit, journey, button, redraw);
    else main.append(button('kanji-quest-start', ...M4_COPY['Q-05'], () => kanjiQuestCreate(visit), 'take'));
    return true;
  }
  // the quest page: no score, only words done (§4)
  const goal = module.quests(root).find((g) => g.id === quest.goalId);
  if (quest.done || goal?.status === 'completed') {
    lines(['Q-12']);
    return true;
  }
  const occupying = kanjiCourseRunKind(visit.run);
  const bound = !!kanjiQuestBinding(journey, visit.run)?.goals.some((g) => g.id === quest.goalId);
  const toRoom = () => { quest.view = 'room'; quest.lines = []; quest.confirmEnd = false; Object.assign(visit, { chooser: false, blocked: null }); };
  const stale = goal ? kanjiQuestStale(goal.seed, redraw) : false;
  if (stale !== false) {
    // lead 2005: a changed sentence refuses to resume, with its line and End only (W12 2008); an unloaded passage can't be checked yet
    lines([{ changed: 'Q-27', unverifiable: 'Q-27u' }[stale] ?? 'Q-17']);
  } else if (occupying && !(occupying === 'reading' && bound)) {
    // §3.3: a pre-goal, Meaning or mixed run is never answered, bound or reset from here; R-11 goes back to it as it is
    lines(['Q-19']);
    main.append(button('kanji-room-return', ...M4_COPY['R-11'], () => { toRoom(); redraw(); }));
  } else {
    const door = el('button', 'study-door');
    door.type = 'button'; door.id = 'kanji-quest-reading'; door.dataset.studyDoor = 'room-reading';
    door.append(el('span', 'study-door-t', tx(...ROOM_NAMES.rooms['room-reading'])),
      el('span', 'study-door-sub', kanjiQuestLine('Q-09', occupying ? kanjiQuestWordsDone(visit.run) : 0)));
    door.disabled = !!visit.pending;
    door.addEventListener('click', () => {
      if (S.kanjiCourse !== visit || visit.pending) return;
      toRoom(); kanjiChooseRoom(visit, 'reading'); redraw();
    });
    main.append(door, button('kanji-quest-rooms', ...M4_COPY['R-01'], () => { toRoom(); visit.chooser = true; redraw(); }));
  }
  if (quest.confirmEnd) {
    main.append(el('p', 'fine', kanjiQuestLine('Q-11')));
    const [endJa, keepJa] = M4_COPY['Q-11b'][0].split(' · '), [endEn, keepEn] = M4_COPY['Q-11b'][1].split(' · ');
    main.append(button('kanji-quest-end-confirm', endJa, endEn, () => kanjiQuestEnd(visit)),
      button('kanji-quest-end-keep', keepJa, keepEn, () => { quest.confirmEnd = false; redraw(); }));
  } else main.append(button('kanji-quest-end', ...M4_COPY['Q-10'], () => { quest.confirmEnd = true; quest.lines = []; redraw(); }));
  return true;
}

function kanjiQuestSummary(main, visit, button, start) {
  if (!kanjiQuestBound(visit)) return;
  const settle = visit.questSettle?.sessionId === visit.run.sessionId ? visit.questSettle : null;
  const line = (id) => { const p = el('p', 'gloss', kanjiQuestLine(id)); p.setAttribute('role', 'status'); main.append(p); };
  if (!settle) { line('Q-18'); main.append(button('kanji-quest-again', ...M4_COPY['Q-18b'], () => start('check'), 'take')); return; }
  for (const id of settle.pending ? [] : settle.lines) line(id);
}

function sentenceKept(node) {
  const quote = node?.sourceContext?.quote || teacherSentence(node)?.quote || '';
  return !!quote && (S.teacherContexts?.entries || []).some((entry) => entry.quote === quote);
}

function kanjiFactsState() {
  if (!D.referenceExtra) return kanjiReadingsState();
  return window.BunkiReferenceCore?.validateKanjiFacts(D.referenceExtra) ? 'complete' : 'failed';
}

function kanjiFacts(id) {
  return kanjiFactsState() === 'complete' ? window.BunkiReferenceCore.kanjiReferenceFacts(D.referenceExtra, id) : null;
}

function kanjiReferenceView(id, fallback = null) {
  const facts = kanjiFacts(id);
  const state = kanjiFactsState();
  const meanings = facts?.completeMeanings || (fallback?.meanings?.length ? fallback.meanings : fallback?.m ? [fallback.m] : []);
  return { ...facts, meanings: [...meanings], state: facts ? 'complete' : state === 'complete' ? 'absent' : state };
}

function kanjiFactsStatus(host, state, retryId, refresh) {
  if (state !== 'pending' && state !== 'failed') return;
  const line = el('p', 'fine reading-source-note', state === 'failed'
    ? tx('辞書の意味・部首分類を読み込めませんでした。', 'Dictionary meanings and radical classifications could not load.')
    : tx('辞書の意味・部首分類を読み込み中…', 'Loading dictionary meanings and radical classifications…'));
  line.dataset.kanjiFactsState = state;
  line.setAttribute('role', 'status');
  host.append(line);
  if (state !== 'failed') return;
  const retry = biLabel('button', 'chip', '再試行', 'Try again');
  retry.type = 'button';
  retry.id = retryId;
  retry.addEventListener('click', () => {
    const task = loadReferenceExtra();
    refresh();
    void task.then(() => { if (host.isConnected) refresh(); });
  });
  host.append(retry);
}

function kanjiReference(id) {
  const rows = kanjiReferenceRows();
  const row = rows?.readings.get(id);
  const added = rows?.official.get(id) || [];
  const helpers = window.BunkiReferenceCore;
  const core = D.kanji?.[id];
  // Outside the lesson and Jōyō inventories take the exact dictionary pair.
  // Names, unofficial readings and script heuristics must not fill gaps.
  if (!core && !rows?.records.has(id)) {
    return rows ? helpers?.dictionaryKanjiRecord?.(D.referenceExtra, id, D.kanjiIndexes) || null : null;
  }
  if (!helpers?.mergeReadings || !helpers?.joyoKunDisplay || !helpers?.joyoOnDisplay) {
    return core ? { ...core, lessonOn: [...(core.on || [])], lessonKun: [...(core.kun || [])], officialReadings: [], readingsState: 'failed' } : null;
  }
  const isOn = (reading) => helpers.readingKey(reading).startsWith('on:');
  const completeKun = helpers.mergeReadings(core?.kun, row?.[2], added.filter((reading) => !isOn(reading)));
  const kunView = helpers.joyoKunDisplay(core?.kun, rows?.joyoKun.get(id), row?.[2], id);
  const completeOn = helpers.mergeReadings(core?.on, row?.[1], added.filter(isOn));
  const onView = helpers.joyoOnDisplay(core?.on, rows?.joyoOn.get(id), completeOn);
  if (core) {
    return {
      ...core,
      ...onView,
      completeOn,
      ...kunView,
      completeKun,
      lessonOn: [...(core.on || [])],
      lessonKun: [...(core.kun || [])],
      officialReadings: added,
      readingsState: row ? 'complete' : rows ? 'listed' : kanjiReadingsState(),
    };
  }
  const record = rows?.records.get(id);
  if (!record) return null;
  return {
    c: id, ...onView, completeOn, ...kunView, completeKun, m: record[1].join('; '), meanings: [...record[1]],
    st: record[2], rad: record[3], parts: [], officialReadings: added, readingsState: 'complete', joyoOutsideCore: true,
  };
}

/** Current official reference is separate from a learner's preserved saved answer. */
function currentJoyoKunNote(id, tag = 'p', className = 'fine') {
  if (!retainedKanjiRecord(id)) return null;
  const readings = kanjiReference(id)?.joyoKun;
  if (!readings) return null;
  const note = el(tag, className, tx('常用漢字表（2010年）の訓読み', 'Jōyō kun readings (2010 table)') +
    ' — ' + (readings.join('・') || '—'));
  note.dataset.currentJoyoKun = id;
  return note;
}

function joyoOnNote(id, shown, tag = 'p', className = 'fine') {
  const current = kanjiReference(id);
  if (!current?.joyoOn) return null;
  const parts = [];
  if (retainedKanjiRecord(id)) parts.push(tx('常用漢字表（2010年）の音読み', 'Jōyō on readings (2010 table)') +
    ' — ' + (current.joyoOn.join('・') || '—'));
  const outside = (shown || []).filter(reading => !current.joyoOn.includes(reading));
  if (outside.length) parts.push(tx('常用漢字表外の音読み', 'On readings outside the jōyō table') + ' — ' + outside.join('・'));
  if (!parts.length) return null;
  const note = el(tag, className, parts.join(' / '));
  note.dataset.joyoOnStatus = id;
  return note;
}

function kanjiFinderUniverse() {
  const rows = kanjiReferenceRows();
  const keys = Object.keys(D.kanji || {});
  return rows ? [...keys, ...[...rows.records.keys()].filter((glyph) => !D.kanji[glyph])] : keys;
}

function kanjiEntryRecord(id, reference = null) {
  return (
    retainedKanjiRecord(id) ||
    kanjiDisplayRecord(id, reference) ||
    D.kanji[id] ||
    window.BunkiSkipUI?.getKanji(S.skipUi, id) ||
    buildWallKanjiRecord(id, {
      wallData: D.wall || null,
      kanjiIndexes: D.kanjiIndexes || null,
    }) ||
    null
  );
}

function strokeRoomRecord(id) {
  return kanjiEntryRecord(id, S.stack.findLast((node) => node.t === 'kanji' && node.id === id)?.referenceEntry);
}

function kdxGridShown(chars, cap, open) {
  return open ? chars : chars.slice(0, cap);
}

function kdxGlyphName(c, reading = '') {
  const gloss = kanjiReferenceView(c, D.kanji[c] || kanjiReference(c)).meanings.join('; ').toLowerCase();
  const head = reading ? `${c} ${reading}` : c;
  return gloss ? `${head} — ${gloss}` : head;
}

function kdxPartHits() {
  const { parts, st } = S.kdx;
  const result = shapeIndexFor(D, shapeTails)(parts, st);
  if (result && !parts.length && st != null) {
    // Until a shape is chosen, use the same universe as the Strokes lens.
    result.hits = kanjiFinderUniverse()
      .filter(c => (D.kanji[c] || kanjiReference(c))?.st === st)
      .sort((a,b) => a < b ? -1 : a > b ? 1 : 0);
  }
  return result;
}

function classicalRadicalHits(radical) {
  if (kanjiFactsState() !== 'complete') return [];
  const group = radicalIndexFor(D).group(radical);
  // The full, validated facts arrive before the stroke index on some devices.
  // Both cover the same dictionary edition. The lesson list is only a subset.
  const letters = group?.complete ? group.chars
    : D.referenceExtra.kanjiFacts.filter(row => row[2] === radical).map(row => row[0]);
  return letters.filter((c) => kanjiFacts(c)?.radicalSchemes.classical === radical);
}

function kdxRadicalResults() {
  const wrap = el('div');
  wrap.id = 'kdx-radical-results';
  const state = kanjiFactsState();
  kanjiFactsStatus(wrap, state, 'kdx-radical-retry', () => {
    document.getElementById('kdx-radical-results')?.replaceWith(kdxRadicalResults());
  });
  if (state !== 'complete' || !S.kdx.rad) return wrap;
  const number = S.kdx.rad;
  const count = radicalDictionaryEntries(number).length;
  if (count) {
    const browse = el('button', 'kdx-dictionary');
    browse.id = 'kdx-dictionary-' + number;
    browse.textContent = tx(`字典で全${count}字を見る ›`, `Full dictionary · ${count} kanji ›`);
    browse.type = 'button';
    browse.addEventListener('click', () => go({
      t: 'catalog', id: 'classical-radical:' + number, by: 'classical-radical', value: number, dictionary: true,
    }, { invoker: browse }));
    wrap.append(browse);
  }
  const hits = classicalRadicalHits(number);
  if (count && !hits.length) {
    wrap.append(el('p', 'fine', tx('この部首の漢字は字典で見られます。', 'These kanji are in the full dictionary only.')));
  } else {
    renderKdxGrid(wrap, hits, 300, `classical:${number}`, {
      mark: (b) => { b.dataset.rad = String(number); },
    });
  }
  return wrap;
}

function kdxFrequencyHits(lo, hi) {
  return kanjiFinderUniverse()
    .filter((c) => D.kanjiFreq?.[c] >= lo && D.kanjiFreq[c] <= hi)
    .sort((a, b) => D.kanjiFreq[a] - D.kanjiFreq[b]);
}

function kdxLoadFailed(host, id, ja, en, retry) {
  const line = el('p', 'sem-empty', tx(ja, en));
  line.dataset.kdxLoad = 'failed';
  line.setAttribute('role', 'status');
  const button = biLabel('button', 'chip', '再試行', 'Try again');
  button.type = 'button';
  button.id = id;
  button.addEventListener('click', () => {
    const pending = retry();
    render();
    pending.then(() => {
      if (S.view === 'search' || S.view === 'kanjidex') render();
    });
  });
  host.append(line, button);
}

function kankenLevels() {
  const seen = new Set();
  for (const c of Object.keys(D.kanji)) if (D.kanji[c].kk) seen.add(D.kanji[c].kk);
  const order = (s) => {
    const m = String(s).match(/(準)?(\d+)級/);
    if (!m) return 0;
    return Number(m[2]) * 2 + (m[1] ? 1 : 0);
  };
  return [...seen].sort((a, b) => order(b) - order(a));
}

/** The kanji that the lessons' table names outside the twelve levels, or between two of them. */
const KDX_OUTSIDE = '配当外';
/* 漢検 — by Kanji Kentei level, the graded ladder the data already carries
 * (operator, 2026-09-17: "by grade search"). 10級 is the first school year;
 * 1級 the summit. */
function renderKdxLevel(main, opening = null) {
  main.append(withEn(el('p', 'eyebrow', '漢検'), 'by Kanji Kentei level — grade 10 first, grade 1 last', 'en-inline'));
  // opening: the learner's level's grade, shown until he presses a grade himself (which also keeps this lens)
  const shown = opening || S.kdx.kk;
  const row = el('div', 'kdx-row');
  // the exam's twelve levels, then one button that is no level: the kanji which that list does not know
  const levels = kankenList(D.wall)?.levels ?? kankenLevels().filter((name) => /^準?\d+級$/u.test(name));
  for (const lv of [...levels, KDX_OUTSIDE]) {
    const on = shown === lv;
    const b = el('button', on ? 'kdx-chip on-list' : 'kdx-chip', tx(lv, kankenGradeLabel(lv)));
    b.type = 'button';
    b.dataset.kdxKk = lv;
    b.setAttribute('aria-pressed', String(on));
    b.addEventListener('click', () => {
      S.kdx.mode = 'level';
      S.kdx.kk = on ? null : lv;
      render();
      window.scrollTo(0, 0);
    });
    row.append(b);
  }
  main.append(row);
  if (!shown) return;
  const hits = el('div');
  hits.id = 'kdx-level-hits';
  main.append(hits);
  kdxLevelHits(hits, shown);
}

/** The level under each kanji that was found, by the same list. When it is not there yet it is asked for once, and the
 * levels are written under the kanji that stand; a list that cannot be had is not asked for again by the next grid. */
let kdxListMissing = false;
function kdxLevelsUnder(grid) {
  const list = kankenList(D.wall);
  if (list) {
    for (const b of grid.children) {
      const level = list.levelOf(b.dataset.kdxHit);
      if (level) b.dataset.level = level;
    }
  } else if (!kdxListMissing) void ensureCanonicalSheetData().catch(() => null).then(() => {
    kdxListMissing = !kankenList(D.wall);
    if (grid.isConnected && !kdxListMissing) kdxLevelsUnder(grid);
  });
}

/** The kanji of one level that have a page here, by the Wall's list of the levels (kanji-levels.mjs). The list comes in a
 * file of its own; until it is there no number is given, and when it cannot be had (`missing`) nothing asks by itself. */
function kdxLevelHits(hits, shown, missing = false) {
  const list = kankenList(D.wall);
  if (list) {
    const outside = shown === KDX_OUTSIDE;
    const chars = (outside ? Object.keys(D.kanji).filter((c) => D.kanji[c].kk && !list.has(c))
      : list.kanjiOf(shown).filter((c) => D.kanji[c]))
      .sort((a, b) => D.kanji[a].st - D.kanji[b].st || (a < b ? -1 : 1));
    hits.replaceChildren();
    renderKdxGrid(hits, chars, 400, `kk:${shown}`, { paged: !outside, mark: (b) => { b.dataset.kk = shown; } });
    return;
  }
  const line = el('p', 'sem-empty', missing ? tx('級の一覧を読み込めなかった。', 'The list of levels could not be loaded.')
    : tx('級の一覧を読み込み中。', 'Loading the list of levels.'));
  line.setAttribute('role', 'status');
  hits.replaceChildren(line);
  if (missing) {
    const retry = biLabel('button', 'chip', '再試行', 'Try again');
    retry.type = 'button';
    retry.id = 'kdx-level-retry';
    retry.addEventListener('click', () => kdxLevelHits(hits, shown));
    hits.append(retry);
    return;
  }
  void ensureCanonicalSheetData().catch(() => null).then(() => {
    if (hits.isConnected) kdxLevelHits(hits, shown, !kankenList(D.wall));
  });
}

function kkldNumberGlyphs(ed, number) {
  const table = ed === 'ed1999' ? D.kkld?.byNumber1999 : D.kkld?.byNumber2013;
  return [...(table?.[String(Number(number))] || [])];
}

/** The kanji before and after number `n` in one edition's order, each as [number, kanji]; a number the edition lacks
 * is stepped over (2013 has no #89), and the first and last have no neighbour on their open side. */
function kkldNeighbours(ed, n) {
  const table = ed === 'ed1999' ? D.kkld?.byNumber1999 : D.kkld?.byNumber2013;
  const last = Math.max(0, ...Object.keys(table || {}).map(Number));
  const step = (dir) => {
    for (let i = n + dir; i >= 1 && i <= last; i += dir) {
      const c = table[String(i)]?.[0];
      if (c) return [i, c];
    }
    return null;
  };
  return { prev: step(-1), next: step(1) };
}

function kkldOf(c) {
  return D.kkld?.entries?.[c] || null;
}

function kkldLine(c) {
  const k = kkldOf(c);
  if (!k) return '';
  const parts = [];
  if (k.ed2013) parts.push(tx(`2013年版 #${k.ed2013}`, `2013 ed. #${k.ed2013}`));
  if (k.ed1999) parts.push(tx(`1999年版 #${k.ed1999}`, `1999 ed. #${k.ed1999}`));
  return parts.join(' · ');
}

function kdxTextResults(kind) {
  const wrap = el('div');
  wrap.id = 'kdx-results';
  const q = ((kind === 'reading' ? S.kdx.reading : S.kdx.meaning) || '').trim();
  if (!q) return wrap;
  const strokesOf = (c) => (D.kanji[c] || kanjiReference(c))?.st ?? 99;
  if (kind === 'reading') {
    // K03 · the whole reading or its stem, one reading at a time (never concatenated — else 介 + い.う would read
    // かいう ⊇ かい), over every reading the kanji has (K01): たべる, taberu, タベル, ﾀﾍﾞﾙ and an IME's たべr all find
    // 食, and た still does; a reading that IS the query (whole or stem) comes before one that only begins with it.
    const helpers = window.BunkiReferenceCore;
    const qh = helpers.normalizeReadingQuery(q, ROMAJI);
    const rank = new Map();
    if (qh) {
      for (const c of kanjiFinderUniverse()) {
        const k = kanjiReference(c) || D.kanji[c];
        const level = helpers.readingMatch([...(k?.on || []), ...(k?.kun || [])], qh);
        if (level) rank.set(c, level);
      }
    }
    const chars = [...rank.keys()].sort((a, b) => rank.get(b) - rank.get(a) || strokesOf(a) - strokesOf(b) || (a < b ? -1 : 1));
    // until every reading has arrived the search runs over the lessons' readings only, and says so: a miss
    // then is not a "no match" (K06)
    const state = kanjiReadingsState();
    if (state !== 'complete') {
      const line = el('p', 'sem-empty', state === 'failed'
        ? tx('すべての読みを読み込めなかった。いまはレッスン用に選んだ読みだけで探している。', 'Every reading could not be loaded — searching only the readings chosen for lessons.')
        : tx('すべての読みを読み込み中。いまはレッスン用に選んだ読みだけで探している。', 'Loading every reading — searching only the readings chosen for lessons for now.'));
      line.dataset.kdxReadings = state;
      line.setAttribute('role', 'status');
      wrap.append(line);
      if (state === 'failed') {
        const retry = biLabel('button', 'chip', '再試行', 'Try again');
        retry.type = 'button';
        retry.id = 'kdx-readings-retry';
        retry.addEventListener('click', () => {
          const pending = loadReferenceExtra();
          document.getElementById('kdx-results')?.replaceWith(kdxTextResults(kind));
          pending.then(() => document.getElementById('kdx-results')?.replaceWith(kdxTextResults(kind)));
        });
        wrap.append(retry);
      }
    }
    // Hfix-2e (KT-3) · each glyph's name carries the reading it was found by (た.べる is said たべる)
    const readingOf = (c) => {
      const k = kanjiReference(c) || D.kanji[c];
      const hit = [...(k?.on || []), ...(k?.kun || [])].find((r) => helpers.readingMatch([r], qh) === rank.get(c));
      return hit ? String(hit).replace(/[.-]/gu, '') : '';
    };
    renderKdxGrid(wrap, chars, 200, `reading:${qh}`, { empty: state === 'complete', readingOf });
    return wrap;
  }
  const ql = q.toLowerCase();
  const chars = kanjiFinderUniverse()
    .filter((c) => kanjiReferenceView(c, D.kanji[c] || kanjiReference(c)).meanings.some((meaning) => meaning.toLowerCase().includes(ql)))
    .sort((a, b) => strokesOf(a) - strokesOf(b) || (a < b ? -1 : 1));
  const state = kanjiFactsState();
  kanjiFactsStatus(wrap, state, 'kdx-meanings-retry', () => {
    document.getElementById('kdx-results')?.replaceWith(kdxTextResults(kind));
  });
  if (state !== 'complete') wrap.append(el('p', 'fine', tx('いまはレッスン用の語義だけで検索しています。', 'Searching the lesson keywords only for now.')));
  renderKdxGrid(wrap, chars, 200, `meaning:${ql}`, { empty: state === 'complete' });
  return wrap;
}

function renderKdxDraw(main) {
  main.append(withEn(el('p', 'eyebrow', '手書き'), 'draw it — stroke order need not be perfect', 'en-inline'));
  const stage = el('div', 'kdx-draw');
  const canvas = el('canvas', 'kdx-canvas');
  stage.append(canvas);
  main.append(stage);
  const ctrl = el('div', 'kdx-draw-ctrl');
  const undo = el('button', 'kdx-clear', tx('一画消す', 'undo stroke'));
  const clear = el('button', 'kdx-clear', tx('消す', 'clear'));
  undo.type = clear.type = 'button';
  ctrl.append(undo, clear);
  main.append(ctrl);
  const results = el('div');
  results.id = 'kdx-results';
  main.append(results);

  const SIZE = 300;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = SIZE * dpr;
  canvas.height = SIZE * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const strokes = [];
  let cur = null;
  const inkColor = () => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#14181c';
  const redraw = () => {
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.strokeStyle = inkColor();
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const draw = (s) => {
      ctx.beginPath();
      s.forEach((p, i) => (i ? ctx.lineTo(p.x * SIZE, p.y * SIZE) : ctx.moveTo(p.x * SIZE, p.y * SIZE)));
      ctx.stroke();
    };
    strokes.forEach(draw);
    if (cur) draw(cur);
  };
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const recognize = () => {
    document.getElementById('kdx-results')?.replaceWith(kdxDrawResults(recognizeKanji(strokes)));
  };
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    cur = [at(e)];
    redraw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!cur) return;
    e.preventDefault();
    cur.push(at(e));
    redraw();
  });
  const finish = () => {
    if (!cur) return;
    if (cur.length > 1) strokes.push(cur);
    cur = null;
    redraw();
    recognize();
  };
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  undo.addEventListener('click', () => {
    strokes.pop();
    redraw();
    if (strokes.length) recognize();
    else document.getElementById('kdx-results')?.replaceWith(Object.assign(el('div'), { id: 'kdx-results' }));
  });
  clear.addEventListener('click', () => {
    strokes.length = 0;
    cur = null;
    redraw();
    document.getElementById('kdx-results')?.replaceWith(Object.assign(el('div'), { id: 'kdx-results' }));
  });
}

function kdxDrawResults(chars) {
  const wrap = el('div');
  wrap.id = 'kdx-results';
  if (!chars.length) return wrap;
  wrap.append(withEn(el('p', 'eyebrow', 'にた字'), 'closest matches — tap to open', 'en-inline'));
  const grid = el('div', 'kdx-grid');
  for (const c of chars) {
    const b = el('button', 'kdx-glyph', c);
    b.type = 'button';
    b.setAttribute('aria-label', kdxGlyphName(c));
    b.addEventListener('click', () => go({ t: 'kanji', id: c }));
    grid.append(b);
  }
  wrap.append(grid);
  return wrap;
}

/* The handwriting recogniser's arithmetic: strokes at a fixed number of points, and a character in a unit box. */
function _kdxResample(points, n) {
  if (!points.length) return [];
  if (points.length === 1) return Array.from({ length: n }, () => ({ ...points[0] }));
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  const step = total / (n - 1);
  const out = [{ ...points[0] }];
  let prev = points[0];
  let i = 1;
  let acc = 0;
  for (let k = 1; k < n; k++) {
    const target = k * step;
    while (i < points.length) {
      const d = Math.hypot(points[i].x - prev.x, points[i].y - prev.y);
      if (acc + d >= target || i === points.length - 1) break;
      acc += d;
      prev = points[i];
      i++;
    }
    const seg = Math.hypot(points[i].x - prev.x, points[i].y - prev.y) || 1e-6;
    const t = Math.min(1, Math.max(0, (target - acc) / seg));
    out.push({ x: prev.x + (points[i].x - prev.x) * t, y: prev.y + (points[i].y - prev.y) * t });
  }
  return out;
}
function _kdxNorm(strokes) {
  let minx = 1e9,
    miny = 1e9,
    maxx = -1e9,
    maxy = -1e9;
  for (const s of strokes)
    for (const p of s) {
      if (p.x < minx) minx = p.x;
      if (p.y < miny) miny = p.y;
      if (p.x > maxx) maxx = p.x;
      if (p.y > maxy) maxy = p.y;
    }
  const w = Math.max(maxx - minx, 1e-6);
  const h = Math.max(maxy - miny, 1e-6);
  const sc = 1 / Math.max(w, h);
  const ox = (1 - w * sc) / 2;
  const oy = (1 - h * sc) / 2;
  return strokes.map((s) => s.map((p) => ({ x: (p.x - minx) * sc + ox, y: (p.y - miny) * sc + oy })));
}
function recognizeKanji(strokes) {
  if (!strokes.length) return [];
  const user = _kdxNorm(strokes).map((s) => _kdxResample(s, _KDX_NPTS));
  const n = user.length;
  const cands = [];
  for (const dn of [n, n - 1, n + 1, n - 2, n + 2]) {
    if (dn < 1) continue;
    for (const t of _kdxTemplates(dn)) cands.push({ c: t.c, d: _kdxDist(user, t.strokes) });
  }
  cands.sort((a, b) => a.d - b.d);
  const seen = new Set();
  const out = [];
  for (const x of cands) {
    if (seen.has(x.c)) continue;
    seen.add(x.c);
    out.push(x.c);
    if (out.length >= 24) break;
  }
  return out;
}

function wwSaveTrail() {
  try { sessionStorage.setItem(WW_WALK_KEY, JSON.stringify(wordWeb.trail || [])); } catch { /* per-viewer convenience only */ }
}

/** Walk to a node: a node already on the walk cuts the walk back to it. */
function wwPush(node) {
  const trail = wwTrail();
  const at = trail.findIndex((n) => n.type === node.type && n.key === node.key);
  if (at >= 0) trail.splice(at + 1);
  else trail.push({ type: node.type, key: node.key, why: node.why || null });
  if (trail.length > WW_TRAIL_MAX) trail.splice(0, trail.length - WW_TRAIL_MAX);
  wwSaveTrail();
}

function wwKanjiOf(w) {
  const k = D.words[w]?.k?.length ? D.words[w].k : D.dict[w]?.k?.length ? D.dict[w].k : [...w];
  // in reading order, left to right: words.json lists a word's kanji in its own order (業 before 職 for 職業, 2,564
  // words), and the web hangs the first kanji on the left branch (John, 2026-11-10: 職業 was drawn backwards)
  const word = [...w];
  return [...new Set(k)].filter((c) => D.kanji[c])
    .sort((a, b) => (word.indexOf(a) + 1 || Infinity) - (word.indexOf(b) + 1 || Infinity));
}

let wwPartIndex = null;

/** part → every kanji whose own parts list names it (the full family in the bundle). */
function wwPartMembers(p) {
  if (!wwPartIndex) {
    wwPartIndex = new Map();
    for (const [c, k] of Object.entries(D.kanji)) {
      for (const part of k.parts || []) {
        let set = wwPartIndex.get(part);
        if (!set) wwPartIndex.set(part, (set = new Set()));
        set.add(c);
      }
    }
  }
  return wwPartIndex.get(p) || new Set();
}
function wwParts(c) {
  const parts = [...new Set(D.kanji[c]?.parts || [])].filter((p) => p !== c);
  const sets = parts.map(wwPartMembers);
  const kept = parts.filter((p, i) => !parts.some((q, j) => {
    if (j === i) return false;
    const a = sets[j];
    const b = sets[i];
    if (!a.size || a.size > b.size || (a.size === b.size && j > i)) return false;
    for (const x of a) if (!b.has(x)) return false;
    return true;
  }));
  // the most telling parts first: a part few kanji share (隹, 40) says more than 亻 (185)
  const size = new Map(parts.map((p, i) => [p, sets[i].size]));
  return kept.sort((a, b) => size.get(a) - size.get(b));
}

function wwWord(w) {
  let rec;
  try { rec = lookup(w); } catch { rec = null; }
  const graded = D.words[w];
  const senses = rec?.m?.length ? learnerGlosses(w, rec, D.dict) : graded?.g ? [graded.g] : [];
  return { reading: rec?.r || graded?.r || '', senses, jlpt: graded?.jlpt || null,
    recordSeq: rec?.seq, unverified: !rec?.r || !rec?.m?.length || !!rec.saved ||
      (!D.dict?.[w] && !rec?.seq) || !!(rec?.head && rec.head !== w) };
}

function wwMine() {
  const words = new Set();
  const kanji = new Set();
  for (const row of S.taken) {
    if (row.t === 'word') {
      words.add(row.id);
      for (const c of wwKanjiOf(row.id)) kanji.add(c);
    } else if (row.t === 'kanji') kanji.add(row.id);
  }
  return { words, kanji };
}

function wwDueToday(w) {
  if (!S.taken.some((row) => row.t === 'word' && row.id === w)) return false;
  const rec = S.srs[srsKey('word', w)];
  if (!rec) return true;
  return Date.parse(rec.due) <= endOfStudyDay();
}

function wwDefault() {
  const trail = wwTrail();
  if (trail.length) return trail.at(-1);
  const ok = (w) => w && (D.dict[w] || D.words[w]) && wwKanjiOf(w).length && !wwDueToday(w);
  const log = S.obslog || [];
  for (let i = log.length - 1; i >= 0 && i >= log.length - 400; i -= 1) {
    const row = log[i];
    if (row[1] === 'tap' && row[3] >= 2 && typeof row[2] === 'string' && row[2].startsWith('word:') && ok(row[2].slice(5))) {
      return { type: 'word', key: row[2].slice(5), why: 'looked' };
    }
  }
  for (let i = S.taken.length - 1; i >= 0; i -= 1) {
    const row = S.taken[i];
    if (row.t === 'word' && ok(row.id)) return { type: 'word', key: row.id, why: 'saved' };
  }
  const held = new Set(S.taken.filter((row) => row.t === 'word').map((row) => row.id));
  const all = Object.keys(D.sem || {}).filter((w) => !held.has(w) && wwKanjiOf(w).length >= 2 && (D.dict[w] || D.words[w])).sort();
  // M10 · the day's word is one at the learner's level, or as near it as the web's heads come (none is N2)
  const level = Number(String(learnerLevel() || '').slice(1));
  const away = (w) => { const n = wordLevelNumber(w); return n == null ? Infinity : Math.abs(n - level); };
  const nearest = level ? Math.min(...all.map(away)) : Infinity;
  const heads = Number.isFinite(nearest) ? all.filter((w) => away(w) === nearest) : all;
  if (heads.length) {
    const now = new Date();
    const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
    return { type: 'word', key: heads[day % heads.length], why: 'day' };
  }
  return null;
}

function wwPassageIndex(p) {
  let ix = wwTokenIndex.get(p.tokens);
  if (!ix) {
    const bases = new Set();
    let text = '';
    for (const t of p.tokens) {
      if (!t.c) continue;
      bases.add(t.b);
      text += t.s;
    }
    ix = { bases, text };
    wwTokenIndex.set(p.tokens, ix);
  }
  return ix;
}

function wwSentences(p, test, cap, out) {
  if (D.discoveryArticle?.(p) === false) return;
  let sentence = [];
  let start = 0;
  let hit = -1;
  for (const [index, t] of p.tokens.entries()) {
    sentence.push(t);
    if (hit < 0 && t.c && test(t)) hit = sentence.length - 1;
    if (['。', '！', '？'].includes(t.s)) {
      if (hit >= 0 && sentence.length <= 80 && D.automaticExample?.({ tokens: sentence, targetOffset: hit }) !== false) {
        out.push({ tokens: sentence, source: learnerSourceLabel(p), passage: p.id, start, target: sentence[hit].b });
        if (out.length >= cap) return;
      }
      sentence = [];
      start = index + 1;
      hit = -1;
    }
  }
}

function wwPassages(w, cap = 2) {
  if (D.exampleDesk) return D.exampleDesk.find(w, cap);
  const out = [];
  for (const p of D.passages || []) {
    if (D.libraryDiscoverable?.(p) === false || !p.tokens || !wwPassageIndex(p).bases.has(w)) continue;
    wwSentences(p, (t) => t.b === w, cap, out);
    if (out.length >= cap) return out;
  }
  // KT-6 · only the word's own bank lines: a kana key's homophones are not its passages
  for (const ex of bankExamplesFor(w)) {
    if (out.length >= cap) break;
    if (D.automaticExample?.(ex) !== false) out.push({ ...ex, target: w });
  }
  return out;
}

function wwKanjiPassage(c) {
  const out = [];
  for (const p of D.passages || []) {
    if (D.libraryDiscoverable?.(p) === false || !p.tokens || !wwPassageIndex(p).text.includes(c)) continue;
    wwSentences(p, (t) => String(t.s).includes(c), 1, out);
    if (out.length) return out[0];
  }
  return null;
}

function wwGrammarFor(w) {
  if ([...w].length < 2) return null;
  const norm = (p) => String(p).replace(/[〜～\s（）()]/g, '');
  const all = GRAMMARS();
  return all.find((g) => norm(g.p).split('／').includes(w)) || all.find((g) => (g.ex || []).some((e) => String(e.ja || '').includes(w))) || null;
}

function wwExcerpt(ex, target) {
  const text = ex.tokens.map((t) => t.s).join('');
  const ti = ex.tokens.findIndex((t) => t.b === target || String(t.s).includes(target));
  if (ti < 0) return { before: '', word: text.slice(0, 8), after: '' };
  const before = ex.tokens.slice(0, ti).map((t) => t.s).join('');
  const after = ex.tokens.slice(ti + 1).map((t) => t.s).join('');
  return { before: before.slice(-3), word: ex.tokens[ti].s, after: after.slice(0, 2), full: text, ti };
}

function wwOpenPassage(ex, target, invoker) {
  const home = ex.passage && D.passages.some((p) => p.id === ex.passage) ? ex.passage : null;
  if (home) {
    keepNavigationReturn('reader', invoker);
    const from = sentenceSource(ex.tokens, home, ex.start);
    const ti = ex.tokens.findIndex((t) => t.b === target);
    openPassage(home, from ? { index: from.index + Math.max(0, ti) } : null);
    return;
  }
  go({ t: 'sent', tokens: ex.tokens, en: ex.en || '', source: ex.source || '', passage: null, start: ex.start, target }, { invoker });
}

function wwKanjiCap(c) {
  const k = D.kanji[c];
  if (!k) return { en: '', ja: '' };
  // Q · a caption is a name: the plain meaning a part's row gives (partMeaning); the whole meaning is the slip's, a hold away
  return { en: partMeaning(kanjiReferenceView(c, k).meanings.join('; ')), ja: String((k.kun || [])[0] || (k.on || [])[0] || '').replace(/\..*$/, '') };
}

function wwPartName(p) {
  const part = shapeLabelsFor(D).get(p);
  // No position for a bare 阝. Keep alternatives in the detailed marks.
  return part && !part.ambiguous ? part.name : '';
}

function wwPartCap(p, mine) {
  const members = wwPartMembers(p);
  const count = D.radicals?.[p]?.kanjiCount || members.size;
  return {
    en: partGloss(null, p) || `${count} kanji`,
    ja: wwPartName(p),
    count,
    mine: [...members].filter((c) => mine.kanji.has(c)).length,
  };
}

function wwModel(centre, mine) {
  const nodes = [];
  const trail = wwTrail();
  const prev = trail.length > 1 ? trail.at(-2) : null;
  // ring 2 sits in fixed slots under the centre, so captions never collide
  const ring2 = (list, from) => {
    const use = WW_RING2_ORDER[Math.min(list.length, 5)] || [];
    use.forEach((slot, i) => {
      const [x, y] = WW_RING2_SLOTS[slot];
      nodes.push({ ...list[i], x, y, from: [from] });
    });
  };
  if (centre.type === 'word') {
    const w = centre.key;
    const info = wwWord(w);
    const context = wordKanjiContext(w, info.reading, {
      unresolved: !info.senses.length || info.unverified, gloss: info.senses[0], recordSeq: info.recordSeq,
    });
    const ks = context
      ? [...new Set(context.rows.map(row => row.char).filter(ch => D.kanji[ch]))].slice(0, 4)
      : wwKanjiOf(w).slice(0, 4);
    const angles = WW_KANJI_ANGLES[ks.length] || [];
    const kpos = ks.map((c, i) => wwP(angles[i], 102, 92));
    ks.forEach((c, i) => {
      const matches = context?.rows.filter(row => row.char === c);
      const label = matches?.[0]?.sound?.label;
      // A ring node has one short caption. Use only a sound shared by
      // every printed occurrence. A hold still opens the full kanji.
      const sound = label && [...label].length <= 4 && matches.every(row => row.sound?.label === label) ? label : '';
      const cap = context ? { en: sound, ja: sound } : wwKanjiCap(c);
      nodes.push({ type: 'kanji', key: c, x: kpos[i][0], y: kpos[i][1], from: [[WW_CX, WW_CY]],
        cap: cap.en, capJa: cap.ja, wordSound: !!sound, mine: mine.kanji.has(c) });
    });
    // parts: one or two per kanji, a part two kanji share hung between them
    const owners = new Map();
    ks.forEach((c, i) => wwParts(c).slice(0, ks.length > 2 ? 1 : 2).forEach((p) => owners.set(p, [...(owners.get(p) || []), i])));
    const shared = [...owners.entries()].filter(([, o]) => o.length > 1).map(([p]) => p);
    let placed = 0;
    for (const [p, o] of owners) {
      if (placed >= 5) break;
      let x;
      let y;
      if (o.length > 1) {
        x = o.reduce((s, i) => s + kpos[i][0], 0) / o.length;
        y = Math.min(...o.map((i) => kpos[i][1])) - 76;
      } else {
        const i = o[0];
        const own = [...owners.entries()].filter(([, oo]) => oo.length === 1 && oo[0] === i).map(([q]) => q);
        const hasShared = shared.some((q) => owners.get(q).includes(i));
        const a = angles[i];
        const side = a < -90 ? -1 : a > -90 ? 1 : 0;
        let off = 0;
        if (own.length > 1) off = (own.indexOf(p) ? 1 : -1) * 22;
        else if (hasShared) off = side * 26;
        [x, y] = wwP(a + off, ks.length > 2 ? 158 : 164, ks.length > 2 ? 150 : 168);
      }
      const cap = wwPartCap(p, mine);
      nodes.push({ type: 'part', key: p, x, y, from: o.map((i) => kpos[i]), cap: cap.en, capJa: cap.ja, live: o.length > 1 });
      placed += 1;
    }
    // ring 2: hand-written neighbours first, then words that share a kanji
    const seen = new Set([w]);
    const below = [];
    for (const edge of D.sem[w] || []) {
      if (below.length >= 2) break;
      if (seen.has(edge.w) || [...edge.w].length > 4) continue;
      seen.add(edge.w);
      below.push({ type: 'word', key: edge.w, cap: tx(...(WW_REL[edge.rel] || ['関連', 'related'])), capJa: tx(...(WW_REL[edge.rel] || ['関連', 'related'])), rel: true, hi: ks, mine: mine.words.has(edge.w) });
    }
    const lists = ks.map((c) => (D.kanjiWords[c] || []).filter((x) => [...x].length <= 4));
    const siblings = new Set();
    for (const list of lists) for (const x of list) if (x !== w) siblings.add(x);
    for (let round = 0; below.length < 5 && round < 12; round += 1) {
      for (const list of lists) {
        const x = list.find((cand) => !seen.has(cand));
        if (!x || below.length >= 5) continue;
        seen.add(x);
        const wi = wwWord(x);
        below.push({ type: 'word', key: x, cap: wwShort(wi.senses[0]), capJa: wi.reading, hi: ks, mine: mine.words.has(x) });
      }
    }
    ring2(below, [WW_CX, WW_CY]);
    // side cards: a real passage (left) and a linked grammar point or a second passage (right)
    const ex = wwPassages(w, 2);
    const side = [];
    if (ex[0]) side.push({ type: 'passage', key: `${ex[0].passage || 'bank'}:${ex[0].start}`, ex: ex[0], target: w });
    const g = wwGrammarFor(w);
    if (g) side.push({ type: 'grammar', key: g.id, label: g.p, cap: wwShort(g.mEn), capJa: g.lv || '' });
    else if (ex[1]) side.push({ type: 'passage', key: `${ex[1].passage || 'bank'}:${ex[1].start}`, ex: ex[1], target: w });
    side.forEach((s, i) => {
      const [x, y] = wwP(i ? 0 : 180, 136, 0);
      nodes.push({ ...s, x, y: y - 4, from: [[WW_CX, WW_CY]], card: true });
    });
    const strokes = ks.reduce((s, c) => s + (D.kanji[c]?.st || 0), 0);
    const kk = ks.map((c) => D.kanji[c]?.kk).filter(Boolean);
    const kkOrder = (v) => { const n = parseFloat(String(v).replace('準', '')); return (Number.isFinite(n) ? n : 99) + (String(v).startsWith('準') ? 0.5 : 0); };
    const hardest = kk.sort((a, b) => kkOrder(a) - kkOrder(b))[0];
    const met = encounterTrail(srsKey('word', w));
    const saved = S.taken.find((row) => row.t === 'word' && row.id === w);
    const marks = [];
    if (info.reading) marks.push([tx('読み', 'Reading'), info.reading, true]);
    if (info.jlpt) marks.push(['JLPT', `N${info.jlpt}`]);
    if (ks.length) marks.push([tx('漢字', 'Kanji'), String(ks.length)]);
    if (strokes) marks.push([tx('画数', 'Strokes'), String(strokes)]);
    if (hardest) marks.push([tx('漢検', 'Kanken'), bi() ? kankenGradeLabel(hardest) : hardest]);
    if (shared.length) marks.push([tx('共通部品', 'Shared part'), shared[0], true]);
    if (siblings.size) marks.push([tx('仲間の語', 'Siblings'), String(siblings.size)]);
    if (met) marks.push([tx('初めて', 'First met'), new Date(met.first).toLocaleDateString()]);
    if (saved?.ts) marks.push([tx('覚え始め', 'Saved'), new Date(saved.ts).toLocaleDateString()]);
    const follow = shared.length ? { part: shared[0], kanji: owners.get(shared[0]).map((i) => ks[i]), ...wwPartCap(shared[0], mine) } : null;
    return { centre: { ...centre, glyph: w, reading: info.reading, gloss: bi() ? wwShort(info.senses[0]) : '', strokes }, nodes, marks, senses: info.senses, examples: ex, follow };
  }
  if (centre.type === 'kanji') {
    const c = centre.key;
    const k = D.kanji[c] || {};
    const parts = wwParts(c).slice(0, 4);
    const prevParts = prev?.type === 'word' ? new Set(wwKanjiOf(prev.key).filter((x) => x !== c).flatMap((x) => wwParts(x))) : new Set();
    const angles = WW_KANJI_ANGLES[parts.length] || [];
    parts.forEach((p, i) => {
      const [x, y] = wwP(angles[i], 124, parts.length > 2 ? 128 : 136);
      const cap = wwPartCap(p, mine);
      nodes.push({ type: 'part', key: p, x, y, from: [[WW_CX, WW_CY]], cap: cap.en, capJa: cap.ja, live: prevParts.has(p) || (prev?.type === 'part' && prev.key === p) });
    });
    const words = (D.kanjiWords[c] || []).filter((x) => [...x].length <= 4 && x !== c);
    const pick = [];
    if (prev?.type === 'word' && words.includes(prev.key)) pick.push(prev.key);
    for (const x of words) if (pick.length < 5 && !pick.includes(x)) pick.push(x);
    ring2(pick.map((x) => { const wi = wwWord(x); return { type: 'word', key: x, cap: wwShort(wi.senses[0]), capJa: wi.reading, hi: [c], mine: mine.words.has(x) }; }), [WW_CX, WW_CY]);
    const ex = wwKanjiPassage(c);
    if (ex) {
      const [x, y] = wwP(180, 136, 0);
      nodes.push({ type: 'passage', key: `${ex.passage}:${ex.start}`, ex, target: ex.target, x, y: y - 4, from: [[WW_CX, WW_CY]], card: true });
    }
    const facts = kanjiFacts(c);
    const rad = facts && D.radInfo?.[facts.radicalSchemes.classical];
    const inMine = [...mine.words].filter((x) => wwKanjiOf(x).includes(c)).length;
    const met = encounterTrail(srsKey('kanji', c));
    const marks = [];
    if (k.st) marks.push([tx('画数', 'Strokes'), String(k.st)]);
    if (k.kk) marks.push([tx('漢検', 'Kanken'), bi() ? kankenGradeLabel(k.kk) : k.kk]);
    if (k.on?.length) marks.push([tx('音読み', 'On'), k.on.slice(0, 2).join('・'), true]);
    if (k.kun?.length) marks.push([tx('訓読み', 'Kun'), k.kun.slice(0, 2).map((r) => r.replace(/\.(.+)$/, '($1)')).join('・'), true]);
    if (rad) marks.push([tx('伝統部首（KANJIDIC2）', 'Classical radical (KANJIDIC2)'), `${rad.c} ${rad.n}`, true]);
    if (D.kanjiWords[c]?.length) marks.push([tx('この字の語', 'Words with it'), String(D.kanjiWords[c].length)]);
    marks.push([tx('あなたの語', 'In your words'), String(inMine)]);
    if (D.kanjiFreq?.[c]) marks.push([tx('頻度順位', 'Frequency rank'), String(D.kanjiFreq[c])]);
    if (met) marks.push([tx('初めて', 'First met'), new Date(met.first).toLocaleDateString()]);
    const cap = wwKanjiCap(c);
    return { centre: { ...centre, glyph: c, reading: (k.on || [])[0] || '', gloss: bi() ? cap.en : cap.ja, strokes: k.st || 0 }, nodes, marks, senses: kanjiReferenceView(c, k).meanings, examples: ex ? [ex] : [] };
  }
  // a part: its family on one ring — your kanji first, the kanji you came from among them
  const p = centre.key;
  const members = [...wwPartMembers(p)];
  const words = (c) => D.kanjiWords[c]?.length || 0;
  members.sort((a, b) => (mine.kanji.has(b) - mine.kanji.has(a)) || (words(b) - words(a)) || (a < b ? -1 : 1));
  if (prev?.type === 'kanji' && members.includes(prev.key)) {
    members.splice(members.indexOf(prev.key), 1);
    members.unshift(prev.key);
  }
  const ring = members.slice(0, 10);
  const big = ring.length > 6;
  wwSpread(ring.length, -90, 270 - 360 / Math.max(ring.length, 1)).forEach((ang, i) => {
    const [x, y] = wwP(ang, big ? 136 : 112, big ? 142 : 116);
    const cap = wwKanjiCap(ring[i]);
    nodes.push({ type: 'kanji', key: ring[i], x, y, from: [[WW_CX, WW_CY]], cap: cap.en, capJa: cap.ja, mine: mine.kanji.has(ring[i]), live: prev?.key === ring[i] });
  });
  const cap = wwPartCap(p, mine);
  const part = shapeLabelsFor(D).get(p);
  const rad = !part?.ambiguous && D.radByGlyph?.[p];
  const marks = [];
  if (part?.name) marks.push([tx('名前', 'Name'), part.name, true]);
  if (part?.st) {
    const title = part.kind === 'form' ? tx('この形', 'This form')
      : part.kind === 'entry' ? tx('単字の索引', 'Entry') : tx('部品索引', 'Part index');
    marks.push([title, tx(part.st + '画', part.st + (part.st === 1 ? ' stroke' : ' strokes'))]);
  }
  // the family line above the marks already carries the count and how many are yours; the
  // marks hold only what it does not say
  if (rad) marks.push([tx('部首番号', 'Radical no.'), String(rad.n)]);
  if (D.kanji[p]?.m && bi()) marks.push(['Meaning', String(D.kanji[p].m).toLowerCase()]);
  if (D.kanji[p]?.kk) marks.push([tx('漢検', 'Kanken'), bi() ? kankenGradeLabel(D.kanji[p].kk) : D.kanji[p].kk]);
  if (D.kanjiFreq?.[p]) marks.push([tx('頻度順位', 'Frequency rank'), String(D.kanjiFreq[p])]);
  return {
    centre: { ...centre, glyph: p, reading: cap.ja, gloss: bi() ? partGloss(null, p) : '', strokes: part?.ticks || 0 },
    nodes, marks, senses: [], examples: [], family: members, familyCount: cap.count, familyMine: cap.mine,
  };
}

function wwLearn(tag, cls, text) {
  const n = el(tag, cls, text);
  n.lang = 'ja';
  n.dataset.uiContent = 'learning';
  return n;
}

function wwInkLabel(text, hi) {
  const n = wwLearn('span', 'ww-g');
  for (const ch of [...text]) {
    if (hi?.includes(ch)) n.append(el('b', null, ch));
    else n.append(document.createTextNode(ch));
  }
  return n;
}

function wwReadingChoices(c) {
  const choices = el('div', 'ww-reading-choices');
  choices.dataset.japaneseLookup = 'off';
  const state = wordWeb.readingChoices;
  if (!state || c.type !== 'word' || state.key !== c.key || state.reading !== c.reading) return choices;
  if (state.rows === null && !state.error) {
    state.loading ||= ensureDictionaryRowsForForm(c.reading).then((rows) => {
      state.rows = readerChoiceMatch({ b: c.reading, s: c.reading, r: c.reading }, rows).rows;
    }).catch(() => { state.error = true; });
    state.loading.then(() => {
      if (choices.isConnected && wordWeb.readingChoices === state) choices.replaceWith(wwReadingChoices(c));
    });
    return choices;
  }
  if (state.error) {
    choices.append(el('p', 'note', tx('同じ読みのほかの語を読み込めなかった。読みをもう一度押すと再試行する。',
      'Other words with this reading could not load. Tap the reading again to retry.')));
    return choices;
  }
  if (state.rows.length < 2) return choices;
  choices.setAttribute('role', 'group');
  choices.setAttribute('aria-label', tx(`「${c.reading}」と読む語`, `Words read ${c.reading}`));
  choices.append(el('p', 'note', tx(`「${c.reading}」と読む語`, `Words read ${c.reading}`)));
  for (const match of state.rows) {
    const choice = wwLearn('button', 'chip ww-reading-choice', `${match.head} · ${match.reading}`);
    choice.type = 'button'; choice.dataset.seq = match.seq;
    choice.append(el('span', null, ` — ${match.gloss}`));
    choice.addEventListener('click', (click) => openSlip({ t: 'word', id: match.head, seq: match.seq, reading: match.reading }, {
      anchor: choice, from: 'lookup', focus: click.detail === 0, readingVisible: () => true,
    }));
    choices.append(choice);
  }
  return choices;
}

function wwSlipNode(n) {
  if (n.type === 'word') return { t: 'word', id: n.key };
  if (n.type === 'kanji' || (n.type === 'part' && D.kanji?.[n.key])) return { t: 'kanji', id: n.key };
  return null;
}

function wwValid(n) {
  if (n.type === 'word') return !!(D.dict[n.key] || D.words[n.key]);
  if (n.type === 'kanji') return !!D.kanji[n.key];
  return n.type === 'part' && (wwPartMembers(n.key).size > 0 || !!D.radicals?.[n.key]);
}

function wwRecentre(node, section, invoker) {
  if (!section?.isConnected) return;
  removeMini(); // the web moves under a slip: the slip goes with the plate it stood on
  const swap = () => {
    wwPush(node);
    const next = renderWordWeb();
    if (!next) return;
    const hadFocus = section.contains(document.activeElement);
    // read before writing: the new section lands exactly where the old one stood
    const top = section.getBoundingClientRect().top;
    section.replaceWith(next);
    if (top < 0) window.scrollBy(0, top - 64);
    const glyph = next.querySelector('.ww-c-glyph');
    if (glyph?.animate) glyph.animate(wwReduced()
      ? [{ opacity: 0.35 }, { opacity: 1 }]
      : [{ opacity: 0.55, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }],
      { duration: motionMs('--motion-ma', 120), easing: motionEase('--ease-enter') });
    if (hadFocus) next.querySelector('.ww-centre')?.focus({ preventScroll: true });
  };
  const from = invoker?.querySelector('.ww-g') || invoker?.querySelector('span');
  const to = section.querySelector('.ww-c-glyph');
  if (wwReduced() || !from || !to || !from.animate) {
    swap();
    return;
  }
  const r0 = from.getBoundingClientRect();
  const r1 = to.getBoundingClientRect();
  section.classList.add('ww-leaving');
  if (invoker.closest('.ww-detail')) section.classList.add('ww-leaving-detail');
  invoker.classList.add('ww-chosen');
  const scale = Math.min(3.2, r1.height / Math.max(r0.height, 1));
  from.animate(
    [{ transform: 'none' }, { transform: `translate(${(r1.left + r1.width / 2 - (r0.left + r0.width / 2)).toFixed(1)}px, ${(r1.top + r1.height / 2 - (r0.top + r0.height / 2)).toFixed(1)}px) scale(${scale.toFixed(2)})` }],
    { duration: motionMs('--motion-standard', 200), easing: motionEase('--ease-enter'), fill: 'forwards' },
  );
  setTimeout(swap, motionMs('--motion-standard', 200));
}

// Grammar and particle pages: the pairs of lines (encounter-pairs.mjs) that show this one at work, by the two forms set
// side by side. The pair itself loads with its room, when the button is pressed.
const PAGE_PAIRS = Object.freeze({
  ga: [['reader-opens', '画面が開く', '『古事記』を開く']],
  wo: [['room-exit', '部屋で', '部屋を'], ['search-place', '場所で', '場所を']],
  ni: [['offer', '参拝者の', '参拝者に'], ['going-home', '家へ', '家に']],
  de: [['quiet-greeting', '声を', '声で'], ['room-exit', '部屋で', '部屋を']],
  to: [['ask', '話し言葉で聞く', 'と生徒が聞いた']],
  no: [['water-sound', '水の音', '水を飲んで']],
  e: [['going-home', '家へ', '家に']],
  'to-joken': [['reading-result', '読むこと', '読むと'], ['clock-photo', '見ると', '見ながら']],
  nagara: [['listen-while', '聞く', '聞きながら'], ['clock-photo', '見ると', '見ながら']],
  rareru: [['asked', '聞く', '聞かれた']],
  tai: [['want-to-go', '行く', '行きたい']],
  mashou: [['spring-invitation', '会うと', '会いましょう']],
  'age-kure-morau': [['teach-tell', '教える', '教えてくれる']],
  kigasuru: [['kigasuru', '気がしました', '気になる']],
});

function comparisonDoors(sheet, id) {
  const rows = el('div', 'entry-rows');
  for (const [pair, ...forms] of PAGE_PAIRS[id] || []) {
    const row = pageLightDoor({ pair }, 'compare');
    if (!row) return;
    const shown = el('span', 'row-word', forms.join(' · '));
    shown.lang = 'ja';
    const stack = el('span', 'row-stack');
    stack.append(shown);
    row.className = 'entry-row compound';
    row.setAttribute('aria-label', `${row.textContent}: ${shown.textContent}`);
    row.replaceChildren(stack, el('span', 'row-go', '›'));
    rows.append(row);
  }
  if (rows.children.length) sheet.append(secEyebrow(withEn(el('p', 'eyebrow', '読み比べる'), 'compare passages', 'en-inline'), 'g-pair'), rows);
}

function renderParticleNode(sheet, node) {
  const pt = PARTICLES.find((x) => x.id === node.id);
  if (!pt) {
    sheet.append(el('div', 'sem-empty', tx('この助詞はまだない。', 'This particle page does not exist yet.')));
    return;
  }
  const head = el('h2', 'headword', pt.p);
  head.append(el('span', 'headword-alt', tx('　助詞', '　particle')));
  sheet.append(head);
  if (pt.r !== pt.p) sheet.append(el('p', 'reading', pt.r));
  sheet.append(el('p', 'sense-pos', bi() ? pt.role : pt.roleJa));
  const explanation = el('p', 'gloss', bi() ? pt.exp : pt.expJa || pt.exp);
  explanation.dataset.uiContentValue = (explanation.textContent.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu) || []).join('|');
  sheet.append(explanation);
  sheet.append(withEn(el('p', 'eyebrow', '用例'), 'examples', 'en-inline'));
  // Put the use just seen first, leaving the dictionary order intact.
  const seen = node.particleUse && pt.ex.find(ex => ex.context === node.particleUse);
  const examples = seen ? [seen, ...pt.ex.filter(ex => ex !== seen)] : pt.ex;
  for (const ex of examples) {
    const line = el('div', 'example');
    const ja = el('p', 'example-ja');
    ja.lang = 'ja';
    if (ex.use) {
      line.append(el('p', 'sense-pos', tx(...ex.use)));
      const at = ex.ja.indexOf(pt.p);
      if (at < 0) ja.textContent = ex.ja;
      else ja.append(ex.ja.slice(0, at), el('strong', 'example-hit', pt.p), ex.ja.slice(at + pt.p.length));
    } else ja.textContent = ex.ja;
    line.append(ja);
    if (bi()) line.append(el('p', 'example-en', ex.en));
    sheet.append(line);
  }
  comparisonDoors(sheet, pt.id);
  if (pt.see && GRAMMARS().some((g) => g.id === pt.see)) {
    sheet.append(withEn(el('p', 'eyebrow', '文法へ'), 'related grammar', 'en-inline'));
    const g = GRAMMARS().find((x) => x.id === pt.see);
    const row = el('button', 'entry-row');
    row.type = 'button';
    row.append(el('span', 'row-glyph', '文'));
    row.append(el('span', 'row-main grammar-related-content', `${g.p} — ${bi() ? g.mEn : g.mJa}`));
    row.append(el('span', 'row-go', '›'));
    row.addEventListener('click', () => go({ t: 'grammar', id: g.id }));
    sheet.append(row);
  }
}

const secEyebrow = (node, sec) => { node.dataset.sec = sec; return node; };
function renderGrammarNode(sheet, node) {
  const g = GRAMMARS().find((x) => x.id === node.id);
  if (!g) {
    sheet.append(el('div', 'sem-empty', tx('この項目はまだない。', 'This entry does not exist yet.')));
    return;
  }
  sheet.append(el('h2', 'headword', g.p));
  sheet.append(el('p', 'sense-pos', g.lv));
  const meaning = bi() ? (g.mJa ? `${g.mEn} — ${g.mJa}` : g.mEn) : g.mJa || g.mEn;
  sheet.append(el('p', 'gloss grammar-meaning', meaning));
  sheet.append(secEyebrow(withEn(el('p', 'eyebrow', '接続'), 'formation', 'en-inline'), 'g-form'));
  sheet.append(el('p', 'formation', g.form));
  sheet.append(secEyebrow(withEn(el('p', 'eyebrow', '用例'), 'examples', 'en-inline'), 'examples'));
  for (const ex of g.ex) {
    const line = el('div', 'example');
    line.append(el('p', 'example-ja', ex.ja));
    if (bi()) line.append(el('p', 'example-en', ex.en));
    sheet.append(line);
  }
  if (g.note) {
    sheet.append(secEyebrow(withEn(el('p', 'eyebrow', '使い分け'), 'usage', 'en-inline'), 'g-use'));
    sheet.append(el('p', 'sem-note grammar-note', g.note));
  }
  comparisonDoors(sheet, g.id);
  // related patterns: the neighbours at the same level, each a door to its own page
  const all = GRAMMARS();
  const here = all.findIndex((x) => x.id === g.id);
  const near = all.filter((x, i) => x.lv === g.lv && i !== here).sort((a, b) => Math.abs(all.indexOf(a) - here) - Math.abs(all.indexOf(b) - here)).slice(0, 3);
  if (near.length) {
    sheet.append(secEyebrow(withEn(el('p', 'eyebrow', '関連'), 'related patterns', 'en-inline'), 'g-rel'));
    const rows = el('div', 'entry-rows');
    for (const r of near) {
      const row = el('button', 'entry-row compound');
      row.type = 'button';
      row.dataset.grammar = r.id;
      const stack = el('span', 'row-stack');
      stack.append(el('span', 'row-word', r.p), el('span', 'row-gloss', bi() ? r.mEn : r.mJa || r.mEn));
      row.append(stack, el('span', 'row-go', '›'));
      row.addEventListener('click', () => go({ t: 'grammar', id: r.id }, { invoker: row }));
      rows.append(row);
    }
    sheet.append(rows);
  }
}

// Explain the construction on the opened sentence only. Offsets count tokens back
// from the end, skipping final punctuation. A substring alone is not evidence:
// つないでください contains the letters ないで but asks for a connection.
function sentenceEnding(tokens, barePhrase = false, allowContext = true) {
  if (!Array.isArray(tokens)) return null;
  // The guide supplies the whole phrase, often without a full stop. A
  // sentence taken from an article or the bank still needs a real ending.
  const punctuated = /^[。！？!?]$/u.test(tokens.at(-1)?.s);
  if (!punctuated && !barePhrase) return null;
  const end = tokens.length - (punctuated ? 1 : 0);
  if (end < 2 || tokens.slice(0, end).some(t => !t?.s || /[。！？!?]/u.test(t.s))) return null;
  const at = n => tokens[end - n];
  const is = (n, pos, surface, lemma = surface) => {
    const t = at(n);
    return t?.p === pos && t.s === surface && t.b === lemma;
  };
  const noun = (n, s) => is(n, '名詞', s);
  const part = (n, s) => is(n, '助詞', s);
  const aux = (n, s, b) => is(n, '助動詞', s, b);
  const verb = (n, s, b) => is(n, '動詞', s, b);
  const action = n => at(n)?.p === '動詞' && !!at(n).b;
  const te = n => part(n, 'て') || part(n, 'で');
  const teVerb = n => te(n) && action(n + 1);
  const past = n => aux(n, 'た') || aux(n, 'だ', 'た');
  // Expand the displayed example only after the ending itself has been proved.
  // Keep the action intact in 冷え切る, 持ってくる, and お詫びする.
  const actionStart = n => {
    if (!action(n)) return n;
    while (action(n)) {
      if (action(n + 1)) { n++; continue; }
      if (teVerb(n + 1) && ['いる', 'いく', '行く', 'くる', '来る', 'もらう', 'くれる',
        'おく', 'しまう', 'あげる', 'みる', 'やる', 'いただく', 'くださる'].includes(at(n).b)) {
        n += 2;
        continue;
      }
      break;
    }
    if (['する', 'いたす', '致す', 'できる'].includes(at(n).b) && at(n + 1)?.p === '名詞') {
      n++;
      // Two nouns before する need not be a compound (毎朝ジョギングする).
      // Include a split loanword, a quantity with 等分, or a known lexical pair.
      const first = at(n + 1), lastNoun = at(n).s;
      if (first?.p === '名詞' &&
          ((/^[ァ-ヶー]+$/u.test(first.s) && /^[ァ-ヶー]+$/u.test(lastNoun)) ||
           (lastNoun === '等分' && /^[0-9０-９一二三四五六七八九十百]+$/u.test(first.s)) ||
           ['煮沸消毒', '署名押印', '定期購読', '確定申告'].includes(first.s + lastNoun))) n++;
    } else if (verb(1, 'くれ', 'くれる') && at(n).b === 'する' &&
        ((part(n + 1, 'に') && noun(n + 2, '置き去り')) ||
         (aux(n + 1, 'に', 'だ') && at(n + 2)?.p === '形状詞'))) {
      n += 2;
    } else if (verb(n, 'き', 'くる') && is(n + 1, '副詞', 'ほっと')) n++;
    if (at(n + 1)?.p === '接頭辞' && ['お', 'ご', '御', '相'].includes(at(n + 1).s)) n++;
    return n;
  };
  const note = (n, ja, en, grammar) => ({
    phrase: tokens.slice(end - actionStart(n), end).map(t => t.s).join(''), ja, en, grammar,
  });
  const ask = part(1, 'か');
  if (!ask && /[？?]/u.test(tokens.at(-1).s)) return null;
  const last = ask ? 2 : 1;
  const masu = aux(last, 'ます');
  const masen = aux(last, 'ん', 'ぬ') && aux(last + 1, 'ませ', 'ます');
  const mashita = aux(1, 'た') && aux(2, 'まし', 'ます');

  if (ask && masu && verb(3, 'でき', 'できる') && noun(4, '拝見') && part(5, 'を')) {
    return note(4, '「拝見する」は、自分が「見る」ことをへりくだって言う形。「できますか」で、見てもいいかを丁寧に尋ねている。',
      '拝見する is the humble way to say “see.” Adding できますか asks permission to look, as in “May I see …?”');
  }
  if (mashita && verb(3, 'し', 'する') && (noun(4, '拝見') || noun(4, '拝読'))) {
    const see = noun(4, '拝見');
    return note(4, see ? '「拝見する」は「見る」の謙譲語。「しました」で、もう見たことを伝えている。' :
      '「拝読する」は「読む」の謙譲語。「しました」で、もう読んだことを伝えている。',
    see ? '拝見する is the humble form of “see.” しました puts it in the past, so the speaker has already seen it.' :
      '拝読する is the humble form of “read.” しました tells you the speaker has already read it.');
  }
  if (aux(1, 'ます') && (verb(2, 'し', 'する') || verb(2, 'いたし', 'いたす')) && noun(3, '拝見')) {
    return note(3, '自分が見ることをへりくだって伝える言い方。係の人が切符などを見せてほしいときにも使う。',
      '拝見 is humble language for looking at something. Staff can use it to ask to see a ticket or pass.');
  }

  // された can also express respect. Require an event or other non-human
  // subject, an attested action and the full する + れる + た chain.
  if (allowContext && punctuated && verb(3, 'さ', 'する') && aux(2, 'れ', 'れる') && aux(1, 'た') &&
      at(3).c && !at(2).c && !at(1).c && [1, 2, 3].every(n => at(n).r === at(n).s) &&
      at(4)?.c && noun(4, at(4).s) && !tokens.some(t => t.seq || t.sense || t.senseName)) {
    const marker = part(5, 'まで') && noun(6, '明日') ? 7 :
      ['一時', '先月', '昨日', 'しばらく', '直ちに'].includes(at(5)?.s) && ['名詞', '副詞'].includes(at(5).p) ? 6 : 5;
    const subject = at(marker + 1);
    const event = subject && ((subject.p === '名詞' && /^(決定|式|大会|計画|試合|会談|法律|対策|調査|探索|結果|政策|会議|日程|授業|公演|場所|発表会|行事|試験|収録|会合)$/u.test(subject.s)) ||
      (subject.p === '接尾辞' && ((subject.s === '祭' && noun(marker + 2, '文化')) ||
        (subject.s === '戦' && noun(marker + 2, '決勝')))));
    if (event && (part(marker, 'は') || part(marker, 'が'))) {
      const action = at(4).s;
      const forms = {
        延期: ['えんき', 'postpone', 'postponed'], 中止: ['ちゅうし', 'call off', 'called off'],
        開催: ['かいさい', 'hold', 'held'], 中断: ['ちゅうだん', 'interrupt', 'interrupted'],
        実施: ['じっし', 'carry out', 'carried out'], 変更: ['へんこう', 'change', 'changed'],
        発表: ['はっぴょう', 'announce', 'announced'], 改正: ['かいせい', 'revise', 'revised'],
      };
      const [sound, active, passive] = Object.hasOwn(forms, action) ? forms[action] : [];
      if (sound && sound === at(4).r) {
        return { ...note(4, '「' + action + 'する」の受け身は「' + action + 'される」。最後に「た」を付けて、すでに起きたことを伝えている。',
          action + 'する means “to ' + active + '.” The passive ' + action + 'される becomes ' + action +
          'された in the past, “was ' + passive + '.”', 'rareru'), passiveAt: end - 3 };
      }
    }
  }

  if (allowContext && verb(1, 'くれ', 'くれる')) {
    const request = directKureRequest(at(1), offset => at(1 - offset));
    if (request) {
      const start = 1 + request.distance;
      if (request.negative) return note(start,
        '「ないでくれ」は、相手にその動作をしないよう強く頼む言い方。丁寧に頼むなら「ないでください」。',
        'ないでくれ means “please don’t …”. This direct request can sound blunt. ないでください is more polite.');
      return note(start,
        '「てくれ」「でくれ」は、相手に何かをしてほしいと強く頼む言い方。丁寧に頼むなら「てください」「でください」。',
        'With てくれ or でくれ, the speaker directly asks someone to do something. It can sound blunt. てください or でください is more polite.');
    }
  }
  const kudasai = n => verb(n, 'ください', 'くださる') || verb(n, '下さい', '下さる') ||
    verb(n, 'ください') || verb(n, '下さい');
  if (kudasai(1)) {
    if (part(2, 'で') && aux(3, 'ない') && action(4)) {
      return note(4, '「ない形」に「でください」をつけると、その動作をしないように頼む言い方になる。',
        'The verb ends in ない. Adding でください turns the negative into a request to avoid the action, “please don’t …”');
    }
    if (part(2, 'て') && verb(3, 'み', 'みる') && teVerb(4)) {
      return note(5, '「てみる」は試しにすること。「ください」を添えて、試すように勧めている。',
        'てみる means to try something and see how it goes. ください invites the listener to give it a try.', 'temiru');
    }
    if (teVerb(2)) {
      if (part(2, 'で')) {
        return note(3, 'この動詞のて形は「で」で終わる。「ください」を添えて、相手にその動作を頼んでいる。',
          'This verb’s て form ends in で. Add ください to ask someone to do the action politely.', 'tekudasai');
      }
      return note(3, '動詞をて形にして「ください」をつけると、相手に動作を頼む言い方になる。',
        'The verb gives the action in its て form. Adding ください turns it into a polite request.', 'tekudasai');
    }
  }
  if (ask && (masu || masen)) {
    const n = masu ? 3 : 4;
    if (teVerb(n + 1) && (verb(n, 'くれ', 'くれる') || verb(n, 'いただけ', 'いただける') ||
        verb(n, 'もらえ', 'もらえる') || kudasai(n))) {
      if (verb(n, 'もらえ', 'もらえる') && is(end, '代名詞', 'どこ') &&
          (part(end - 1, 'へ') || part(end - 1, 'に') || part(end - 1, 'で'))) {
        return note(n + 2, '「てもらえる」は、人にその動作をしてもらえるということ。「どこ」で、それを頼める場所を尋ねている。',
          'てもらえる means you can get someone to do something for you. どこ asks where you can get it done.');
      }
      return note(n + 2,
        masen ? '「ませんか」はここでは相手に動作を頼む表現。否定の疑問形にして、控えめに頼んでいる。' :
          '相手にしてほしい動作をて形で示し、疑問の形で丁寧に頼んでいる。',
        masen ? 'This is a request. The negative question softens it, much like “Would you mind …?”' :
          'The て form names the action. The question asks the listener to do it as a favor, “Could you …?”');
    }
  }
  if (aux(1, 'ます') && verb(2, 'し', 'する') && verb(3, '願い', '願う') && is(4, '接頭辞', 'お') && part(5, 'を')) {
    return note(5, '「を」の前に、ほしいものや頼みたいことを置く。「お願いします」で丁寧に頼める。',
      'Name what you want before を. お願いします makes the request polite, like “I’d like …, please.”');
  }
  if (ask && aux(2, 'です') && is(3, '形容詞', 'いい') && part(4, 'も') && teVerb(5)) {
    return note(6, '「てもいい」は、その動作をしてもかまわないということ。「ですか」をつけて、してもいいかを尋ねている。',
      'てもいい means “it’s okay to.” With ですか, the speaker checks whether doing this is okay.', 'temoii');
  }
  const must = aux(1, 'ない') && verb(2, 'なら', 'なる') ? 2 :
    !ask && masen && verb(3, 'なり', 'なる') ? 3 : 0;
  if (must && part(must + 1, 'ば') && aux(must + 2, 'なけれ', 'ない') && action(must + 3)) {
    return note(must + 3, '「しなければ、だめだ」という二つの否定が重なって、その動作が必要だと伝えている。',
      'The two negatives work together. “It won’t do if you don’t” means “must” or “have to.”', 'nakerebanaranai');
  }
  const ikenai = aux(1, 'ない') && verb(2, 'いけ', 'いける') ? 2 :
    !ask && masen && verb(3, 'いけ', 'いける') ? 3 : 0;
  if (ikenai) {
    if ((part(ikenai + 1, 'と') && aux(ikenai + 2, 'ない') && action(ikenai + 3)) ||
        (part(ikenai + 1, 'は') && part(ikenai + 2, 'て') && aux(ikenai + 3, 'なく', 'ない') && action(ikenai + 4))) {
      return note(ikenai + (part(ikenai + 1, 'と') ? 3 : 4), 'しないと困る、つまり、する必要があるという言い方。',
        'Skipping the action would be a problem. Together the two negatives mean “have to.”');
    }
    if (part(ikenai + 1, 'は') && teVerb(ikenai + 2)) {
      return note(ikenai + 3, '「てはいけない」は、その動作を禁止したり、しないように注意したりする言い方。',
        'The て form names the action. はいけない tells you to avoid it, “you mustn’t …”', 'tewaikenai');
    }
  }
  if (aux(last, 'ましょう', 'ます') && action(last + 1)) {
    return note(last + 1, ask ? '「ましょうか」で、一緒にするかを尋ねたり、自分がしようかと申し出たりしている。' :
      '「ましょう」で、一緒にすることを提案したり、自分からすると申し出たりする。',
    ask ? 'ましょうか invites a response. “Shall we?” proposes a shared action. “Shall I?” offers to help.' :
      'ましょう proposes an action, often “let’s …” It can also be an offer to do something.', 'mashou');
  }
  if (verb(1, 'なさい', 'なさる') && action(2) && !is(3, '接頭辞', 'お') && !is(3, '接頭辞', 'ご')) {
    return note(2, '動詞のます形から「ます」を取って「なさい」をつける。親や先生などが相手に指示するときの形。',
      'なさい replaces ます to give a firm instruction, often from a parent or teacher.', 'nasai');
  }
  const tai = aux(1, 'たい') ? 1 : aux(1, 'です') && aux(2, 'たい') ? 2 : 0;
  if (tai && action(tai + 1)) {
    return note(tai + 1, '動詞のます形から「ます」を取って「たい」をつけると、自分の希望を伝えられる。',
      'Put たい in place of ます to say what you want to do.', 'tai');
  }
  if ((aux(1, 'です') || aux(1, 'だ')) && noun(2, 'つもり') && action(3)) {
    return note(3, '「つもり」の前に置いた動詞が、これからしようと考えていることを表す。',
      'The verb before つもり names what someone intends to do.', 'tsumori');
  }
  const possible = aux(1, 'ない') || aux(1, 'た') || aux(1, 'ます') ? 2 : !ask && masen ? 3 : 1;
  if (((possible === 1 && verb(1, 'できる')) || (possible > 1 && verb(possible, 'でき', 'できる'))) &&
      part(possible + 1, 'が') && noun(possible + 2, 'こと') && action(possible + 3)) {
    return note(possible + 3, '「こと」で前の動作を名詞のようにまとめる。「できる」で、それが可能かどうかを表す。',
      'こと turns the action into a noun. できる tells you whether that action is possible.', 'kotogadekiru');
  }
  const experience = verb(1, 'ある') || is(1, '形容詞', 'ない') ? 1 :
    masu && verb(last + 1, 'あり', 'ある') ? last + 1 : 0;
  if (experience && part(experience + 1, 'が') && noun(experience + 2, 'こと') && past(experience + 3) && action(experience + 4)) {
    const negative = is(1, '形容詞', 'ない');
    return note(experience + 4,
      ask ? 'た形に「ことがありますか」をつけて、今までに経験があるかを尋ねている。' :
        negative ? 'た形に「ことがない」をつけると、まだ一度も経験がないという意味になる。' :
          'た形の後ろに「ことがある」をつけて、これまでの経験を伝えている。',
      ask ? 'A past verb followed by ことがありますか asks “Have you ever …?”' :
        negative ? 'ことがない after a past verb means “have never done this.”' :
          'A past verb followed by ことがある means someone has done this before.', 'takotogaaru');
  }
  if (is(1, '形容詞', 'いい') && part(2, 'が') && (noun(3, '方') || noun(3, 'ほう')) && past(4) && action(5)) {
    return note(5, '動詞はた形でも、ここでは「そうするのがおすすめだ」という助言になる。',
      'The past form pairs with ほうがいい to give advice, “it would be better to …”', 'hougaii');
  }
  const maybe = aux(1, 'ない') ? 2 : !ask && masen ? 3 : 0;
  if (maybe && verb(maybe, 'しれ', 'しれる') && part(maybe + 1, 'も') && part(maybe + 2, 'か')) {
    return note(maybe + 2, '話し手は、そうなる可能性を示している。まだ確かだとは言い切っていない。',
      'The speaker leaves room for doubt. Read the ending as “might” or “may.”', 'kamoshirenai');
  }
  if (aux(1, 'た') && part(3, 'に') && noun(4, 'こと') && action(5)) {
    if (verb(2, 'し', 'する')) {
      return note(5, '「ことにした」は自分で決めたことを表す。決まった経緯に目を向けるときは「ことになった」を使う。',
        'ことにした presents a choice someone made. Compare ことになった, which puts the emphasis on the outcome.', 'kotonisuru');
    }
    if (verb(2, 'なっ', 'なる')) {
      return note(5, '「ことになった」は、誰が決めたかより、どう決まったか、どんな結果になったかを伝える。',
        'ことになった focuses on how things turned out or what was decided. The person who decided can stay unnamed.', 'kotoninaru');
    }
  }
  if ((aux(1, 'た') && verb(2, 'しまっ', 'しまう') && teVerb(3)) ||
      (mashita && verb(3, 'しまい', 'しまう') && teVerb(4))) {
    return note(mashita ? 5 : 4, '「しまう」は動作がすっかり終わったことを表す。残念な気持ちや、意図しなかったという気持ちを添えることもある。',
      'しまう marks completion. It can also add a sense of regret or surprise, like “ended up …”', 'teshimau');
  }
  if ((aux(1, 'た') || aux(1, 'ます')) && verb(2, 'み', 'みる') && teVerb(3)) {
    return note(4, 'て形に「みる」をつけると、どんな結果になるか、実際に試すという意味になる。',
      'みる after the て form means to try the action and see what happens.', 'temiru');
  }
  if (is(1, '形容詞', 'ほしい') && teVerb(2)) {
    return note(3, '「てほしい」は、誰かにしてもらいたいことや、そうなってほしいことを表す。',
      'ほしい after the て form expresses what someone wants another person to do or wants to happen.', 'tehoshii');
  }
  if (aux(1, 'た') && teVerb(3)) {
    if (verb(2, 'くれ', 'くれる')) {
      return note(4, '「くれた」は、誰かが自分や自分に近い人のためにしてくれたことを表す。',
        'くれた puts the giver in focus. Someone did this for the speaker or someone close to them.', 'age-kure-morau');
    }
    if (verb(2, 'もらっ', 'もらう')) {
      return note(4, '「もらった」は、相手に何かをしてもらった側から、その動作を伝える形。',
        'もらった puts the recipient in focus. They got the benefit of someone else doing this.', 'age-kure-morau');
    }
  }
  if ((part(2, 'と') && verb(1, '思う')) ||
      (part(3, 'と') && ((verb(2, '思い', '思う') && aux(1, 'ます')) || (verb(2, '思っ', '思う') && aux(1, 'た'))))) {
    return note(part(2, 'と') ? 2 : 3, '「と」の前が、思っている内容。長い文でも「と」を目印にして区切れる。',
      'Look just before と for the thought or opinion. 思う introduces it the way English uses “think.”');
  }
  if (ask && aux(2, 'です') && is(3, '代名詞', 'どこ') && part(4, 'は')) {
    return note(4, '「は」の前に探しているものを置き、「どこですか」でその場所を尋ねている。',
      'は marks the topic. どこ asks for the place or position. To answer, replace どこ and drop か.');
  }
  if (ask && aux(2, 'です') && noun(3, 'いくら') && part(4, 'は')) {
    return note(4, '「は」の前に話題を置き、「いくらですか」で金額や温度などの数値を尋ねている。',
      'は marks the topic. いくらですか asks for a number, often a price or a measurement.');
  }
  return null;
}

function renderSentenceEnding(sheet, tokens, guide = false, fromArticle = false) {
  const bare = guide === true && Array.isArray(tokens) &&
    tokens.every(t => t?.s && t.b && t.p && !t.seq && !t.sense && !t.senseName);
  const tip = sentenceEnding(tokens, false, !fromArticle) || (bare && (guidePhrasePattern(tokens) || sentenceEnding(tokens, true, !fromArticle)));
  if (!tip) return;
  const grammar = tip.grammar && GRAMMARS().find(row => row.id === tip.grammar);
  const strip = el('div', 'sent-pattern');
  strip.dataset.japaneseLookup = 'off';
  const particle = tip.particle && PARTICLES.find(pt => pt.id === tip.particle && pt.ex.some(ex => ex.context === tip.context));
  const title = el(grammar || particle ? 'button' : 'strong', 'sent-pattern-phrase');
  const phrase = el('span', '', tip.phrase);
  phrase.lang = 'ja';
  title.append(phrase);
  if (grammar || particle) {
    title.id = 'sent-pattern-open';
    title.dataset.uiContentValue = tip.phrase;
    title.type = 'button';
    title.lang = tx('ja', 'en');
    title.setAttribute('aria-label', tx(tip.phrase + 'の文法を開く', 'Grammar in ' + tip.phrase));
    title.addEventListener('click', () => {
      if (particle) go({ t: 'particle', id: particle.id, particleUse: tip.context }, { invoker: title, inheritSourceContext: false });
      else go({ t: 'grammar', id: grammar.id }, { invoker: title });
    });
  }
  const explanation = el('p', 'sent-pattern-use', tx(tip.ja, tip.en));
  explanation.lang = tx('ja', 'en');
  strip.append(title, explanation);
  sheet.append(strip);
  return tip;
}

function renderSentenceNode(sheet, node) {
  if (node.familyExample) { renderFamilyExampleNode(sheet, node); return; }
  // The title reuses the marked occurrence's lookup, never a separate surface search.
  const focus = el('h2', 'sent-focus');
  focus.hidden = true;
  sheet.append(focus);
  const line = el('p', 'sent-reader');
  line.lang = 'ja';
  const partDoors = new Map();
  // on its own page the sentence is ALL reader: the highlighted word keeps
  // its mark but joins the ladder like every neighbour
  renderSentenceTokens(line, node.tokens, {
    partDoors,
    example: node.bank || Number.isInteger(node.start) ? node : null,
    targetId: node.target || null,
    ...(Number.isInteger(node.targetOffset) ? { matches: token => token === node.tokens[node.targetOffset] } : {}),
    targetLive: true,
    contextId: node.guidePhrase ? 'guide' : node.passage || 'bank',
    readerGroups: node.readerView?.groups,
    start: node.start,
  });
  // The renderer already keeps punctuation with its last token. Keep a short final
  // predicate intact too: a row of atomic tappable words cannot always balance around the speaker.
  const end = line.lastChild;
  if (end?.classList?.contains('kinsoku-glue') && /^[。！？?!]$/u.test(node.tokens.at(-1)?.s)) {
    const last = node.tokens.length - 2;
    let start = last;
    while (start > 0 && ['助動詞', '助詞'].includes(node.tokens[start].p)) start--;
    const tail = node.tokens.slice(start, last + 1);
    if (start < last && ['動詞', '形容詞'].includes(tail[0].p) && tail.every((part) => part.s) &&
        [...tail.map((part) => part.s).join('')].length <= 7 && end.firstChild?.dataset?.proseLabel === tail.at(-1).s) {
      let item = end;
      const preceding = [];
      for (let j = tail.length - 2; j >= 0; j--) {
        item = item.previousSibling;
        if (item?.dataset?.proseLabel !== tail[j].s) break;
        preceding.unshift(item);
      }
      if (preceding.length === tail.length - 1) end.prepend(...preceding);
    }
  }
  sheet.append(line);
  // its English, always: the bank's own, or the article's (its file may still be on the way)
  const home0 = node.passage ? D.passages.find((p) => p.id === node.passage) : null;
  const english = el('p', 'sent-reader-en', node.en || articleEnglish(home0, node.start, node.tokens.length));
  english.lang = 'en';
  english.hidden = !english.textContent;
  sheet.append(english);
  if (!english.textContent && home0) completeExampleEnglish(english, node);
  const pattern = renderSentenceEnding(sheet, node.tokens, node.guidePhrase === true, !!node.passage);
  // where the sentence comes from stands in the page's Sources, complete, never as a dataset's name under it
  creditSources(sheet, exampleCredits(node));
  // tighten pass (2026-11-10): the sentence's keep (Save, Practice it) stands under it; buildPage draws it here, unquoted
  sheet.append(el('div', 'sent-keep'));
  // …and on to the whole article. The rubric asks a review answer to return
  // the learner to the source sentence AND its article (§9.5); the C1
  // demonstration found the sentence half present and this half missing.
  // The door appears only when the sentence really came from a shelf
  // article — a bank example has no article to walk into, and an honest
  // absence beats a door onto nothing.
  const home = node.passage && D.passages.some((p) => p.id === node.passage) ? node.passage : null;
  if (home) {
    const doorRow = el('div', 'sent-home-row');
    const door = node.readerView
      ? biLabel('button', 'chip sent-home', '本文に戻る', 'Back to the article')
      : biLabel('button', 'chip sent-home', 'この記事を読む', 'Read the source article');
    door.type = 'button';
    door.id = 'sent-home';
    door.addEventListener('click', () => {
      if (scaleNodeBelongs(node) && scaleOut()) return;
      keepNavigationReturn('reader', door);
      const from = sentenceSource(node.tokens, home, node.start);
      const targetIndex = Number.isInteger(node.targetOffset) ? node.targetOffset : node.tokens.findIndex((token) => token.b === node.target);
      openPassage(home, from ? { index: from.index + Math.max(0, targetIndex) } : null);
    });
    doorRow.append(door);
    sheet.append(doorRow);
  }
  const hint = el('p', 'sent-hint', tx('タップで読みと意味。長押しで保存。', 'Tap for reading and meaning. Hold to save.'));
  hint.dataset.japaneseLookup = 'off';
  sheet.append(hint);
  renderSentenceWords(sheet, node, focus, pattern, partDoors);
}

/** The surface and its pronunciation stay in sentence order. Only a verified entry gets a link. */
function renderSentenceWords(sheet, node, focus = null, pattern = null, partDoors = null) {
  const tokens = node.tokens || [];
  const source = sentenceSource(tokens, node.passage, node.start);
  const p = source && D.passages.find((entry) => entry.id === source.passage);
  const rows = el('div', 'entry-rows sent-words');
  const lexical = (t) => /[\p{L}\p{N}]/u.test(t?.s || '');
  const selected = (t) => Number.isInteger(node.targetOffset)
    ? t === tokens[node.targetOffset] : Boolean(node.target && t.b === node.target);
  const featured = focus && tokens.find(selected);
  // The list names the words the line draws: the reader's own groups where the sentence came from the reader, and
  // elsewhere the same cut of the article's sentence the line asks for (sentenceReaderCut).
  const held = node.bank || Number.isInteger(node.start) ? node : { tokens, passage: source?.passage, start: source?.index };
  const groups = node.readerView?.groups || (p && !node.bank && !node.guidePhrase
    ? sentenceReaderCut(held, source, node.target || null, phoneticAnnotationIndices(tokens), calendarExcerpt(held, p),
      (at) => selected(tokens[at])).groups : null);
  const unmarked = (t) => !t.seq && !t.sense && !t.senseName && !selected(t);
  const free = (t) => !p && !node.passage && unmarked(t) && t.s !== node.target;
  const expression = (at) => {
    if (!tokens[at]?.r) return null;
    const match = sentenceExpression(tokens, at);
    if (!match) return null;
    const end = at + match.length - 1;
    // A marked occurrence may have an identical neighbour. Protect only
    // the selected one when the sentence names its exact position.
    const available = Number.isInteger(node.targetOffset) ? unmarked : free;
    if (!tokens.slice(at, end + 1).every((part, i) => available(part) && !part.te && !part.readerChoice &&
        !groups?.has(at + i))) return null;
    if (match.lemma) {
      const core = D.dict?.[match.lemma];
      return core?.r === match.lemma && core.p?.startsWith(match.lemma === 'である' ? 'cop' : 'expression') ?
        { end, lemma: match.lemma, lead: tx(...match.note) } : null;
    }
    const grammar = GRAMMARS().find(g => g.id === match.id);
    return grammar ? { end, grammar, lead: tx(grammar.mJa, grammar.mEn) } : null;
  };
  // Only show a register supported by every sense of one matching dictionary entry.
  // JMdict row 12 is the per-sense tag table, with usage codes at offset 2.
  const register = (records, door) => {
    const matches = records?.filter((row) => row[1] === door.b && row[2] === tokenReading(door) &&
      (!door.seq || String(row[0]) === String(door.seq)));
    if (matches?.length !== 1 || !matches[0][12]?.length) return '';
    const name = sharedWordRegister(matches[0][12].map((sense) => sense[2]));
    return name ? tx(...name) : '';
  };
  // A noun in 〜でいっぱいだ means full of something. The adverb in 中でいっぱい虫に… is different.
  const filled = (at) => {
    const left = tokens[at - 1], noun = tokens[at], right = tokens[at + 1];
    return left?.p === '助詞' && left.s === 'で' && noun?.p === '名詞' && noun.s === 'いっぱい' &&
      noun.r === 'いっぱい' && right?.p === '助動詞' && (right.b === 'だ' || right.b === 'です');
  };
  // After a predicate, と can introduce a finding or report someone's words.
  // A following noun alone isn't proof: 明日は雨が降ると父は言った is reported speech.
  const afterPredicate = (prev, at) => {
    const rest = tokens.slice(at + 1);
    if (rest[0]?.s === '、') rest.shift();
    const quoted = (t) => t?.p === '動詞' && /^(言う|いう|話す|思う|考える|答える|述べる|伝える|聞く|書く|語る|信じる|発表する)$/u.test(t.b);
    const linked = () => tx('文をつなぐ', 'links clauses');
    if (quoted(rest[0]) && ['名詞', '接頭辞', '形容詞', '形状詞'].includes(rest[1]?.p)) return linked();
    if (quoted(rest[0])) return tx('引用・考え', 'quotation or thought');
    if (prev.b === prev.s && (prev.p === '動詞' || prev.p === '形容詞')) {
      const prior = tokens.slice(Math.max(0, at - 5), at).map((t) => t.s).join('');
      if (/(?:ひょっと|もしか)する$/u.test(prior)) return tx('推量', 'possibly');
      if (/比べる$|比べてみる$|比較する$/u.test(prior)) return tx('比較', 'compared with');
      if (/言う$|言いかえる$|からする$|察する$|から見る$|考える$/u.test(prior)) return linked();
      // Only narrow the meaning with a new subject and a result, or a clear
      // condition in the translation. Leave longer reports and asides open.
      const topic = rest.findIndex((part) => part.p === '助詞' && (part.s === 'が' || part.s === 'は'));
      const clause = rest.slice(topic + 1);
      if (topic > 0 && topic <= 4 && rest.slice(0, topic).every((part) =>
        ['名詞', '代名詞', '連体詞'].includes(part.p) || part.s === 'の')) {
        if (quoted(clause[0])) return tx('引用・考え', 'quotation or thought');
        const result = clause.some((part) => (part.p === '動詞' &&
          /^(なる|変わる|開く|閉まる|出る|見える|始まる|上がる|下がる|伸びる|増える|減る|咲く|動く|引き締まる)$/u.test(part.b)) ||
          part.p === '形容詞' || (part.p === '助動詞' && ['だ', 'です'].includes(part.b)));
        if (!clause.some(quoted) && !clause.some((part) => /^[、。！？「」]$/u.test(part.s) && part !== rest.at(-1)) &&
            (result || /\b(if|when|whenever|as soon as)\b/iu.test(node.en || ''))) {
          return tx('条件・きっかけ', 'when / if');
        }
      }
    }
    return linked();
  };
  // A te-form takes its て or で with it. Never send the voiced ending of 読んで to
  // the place/means particle. A marked word and its source always retain their own door.
  const teLink = (at) => {
    const t = tokens[at], stem = tokens[at - 1], next = tokens[at + 1];
    if (t.p !== '助詞' || t.c || !['て', 'で'].includes(t.s) || !stem) return null;
    if (stem.p === '助動詞' && stem.s === 'ない' && t.s === 'で') {
      return { lead: tx('否定をつなぐ', 'links a negative verb') };
    }
    const verb = (stem.p === '動詞' && stem.s !== stem.b) ||
      (stem.p === '助動詞' && ['れ', 'られ', 'せ', 'させ'].includes(stem.s));
    const adjective = t.s === 'て' && ['形容詞', '助動詞'].includes(stem.p) && /く$/u.test(stem.s);
    if ((!verb && !adjective) || (t.s === 'で' && !/[んい]$/u.test(stem.s))) return null;
    const separate = { lead: tx('テ形・次につなぐ', 'te-form · links what follows') };
    if (!verb || next?.p !== '動詞' || !free(t) || !free(next) || !next.r ||
        (next.s !== '下さい' && next.r !== next.s) || (next.s === '下さい' && next.r !== 'ください')) return separate;
    let id, lead;
    if (next.b === 'いる' && /^(いる|い|いれ|いよう)$/u.test(next.s)) {
      id = 'teiru';
      lead = tx('進行・結果の状態', 'ongoing action or state');
    } else if (/^(ください|下さい)$/u.test(next.s) && /^(くださる|下さる|ください|下さい)$/u.test(next.b)) {
      // ください is also the stem in the honorific statement くださいました.
      if (tokens[at + 2]?.p === '助動詞') return separate;
      id = 'tekudasai';
      lead = tx('丁寧なお願い', 'please do …');
    }
    if (!id) return separate;
    const grammar = GRAMMARS().find((g) => g.id === id);
    if (!grammar) return separate;
    let end = at + 1;
    // Leave a following copula intact (ている + であろう).
    while (id === 'teiru' && tokens[end + 1]?.p === '助動詞' && !tokens[end + 1].c &&
        ['ます', 'ぬ', 'ない', 'た', 'です'].includes(tokens[end + 1].b) && lexical(tokens[end + 1])) {
      if (!free(tokens[++end])) return separate;
    }
    return { lead, grammar, end };
  };
  const endingLabel = (ending) => {
    switch (ending) {
      case 'た': case 'だ': return tx('過去形', 'past form');
      case 'ない': return tx('否定形', 'negative');
      case 'なかった': return tx('否定の過去形', 'negative past');
      case 'ます': return tx('丁寧形', 'polite');
      case 'ました': return tx('丁寧な過去形', 'polite past');
      case 'ません': return tx('丁寧な否定形', 'polite negative');
      case 'ませんでした': return tx('丁寧な否定の過去形', 'polite negative past');
      case 'たい': return tx('希望', 'want to …');
      default: return '';
    }
  };
  const role = (pt, at) => {
    const prev = tokens[at - 1], next = tokens[at + 1];
    if (pt.p === 'か' && (!next || /^[。？！?!]$/u.test(next.s))) return tx('疑問', 'question');
    if (pt.p === 'で' && filled(at + 1)) return tx('何で満ちているか', 'with');
    if (pt.p === 'で' && next?.b === 'できる' && next.s === 'でき' && tokens[at + 2]?.s === 'て') {
      const use = readingToken(next)?.sense;
      if (use?.seq === '1340450' && use.k === 3 && use.why?.includes('phrase')) return tx('材料', 'of (material)');
    }
    if (pt.p === 'に' || pt.p === 'で') {
      // 家 can be the suffix か in 政治家, and ではない can negate a noun.
      const place = ['名詞', '代名詞'].includes(prev?.p) && (prev.s !== '家' || ['いえ', 'うち'].includes(prev.r)) &&
        /^(ここ|そこ|あそこ|家|部屋|学校|大学|教室|図書館|駅|駅前|港|ハーバー|海岸|公園|空港|庭|店|喫茶店|博物館|工場|病院|会場|会社|職場|台所)$/u.test(prev?.s);
      if (place && pt.p === 'で') {
        const copula = next?.s === 'は' && ['ない', 'ある', 'ござる', 'あり'].includes(tokens[at + 2]?.b);
        if (!copula) return tx('動作の場所', 'at / in');
      }
      if (place && pt.p === 'に') {
        const nearby = tokens.slice(at + 1, at + 9).find((part) =>
          ['動詞', '形容詞', '形状詞'].includes(part.p) || /^[、。！？に]$/u.test(part.s));
        if (['ある', 'いる', '並ぶ', '立つ', '住む', '棲む'].includes(nearby?.b)) return tx('場所', 'at / in');
        if (['行く', '来る', '帰る', '向かう', '着く'].includes(next?.b)) return tx('行き先', 'to');
        if (['ここ', 'そこ', 'あそこ'].includes(prev.s) && !['よる', '対する', 'つく', 'とる'].includes(next?.b)) return tx('場所・行き先', 'location or destination');
      }
    }
    if (pt.p === 'と' && ['」', '』'].includes(prev?.s)) return tx('引用', 'quotation');
    if (pt.p === 'と' && prev?.s === 'よる' && tokens[at - 2]?.s === 'に') return tx('情報の出どころ', 'according to');
    if (['動詞', '形容詞', '助動詞'].includes(prev?.p)) {
      if (pt.p === 'と') return afterPredicate(prev, at);
      if (pt.p === 'が') return tx('文をつなぐ', 'links clauses');
      if (pt.p === 'の' && next?.p === '助詞' && /^(が|を|は)$/u.test(next.s)) {
        return tx('名詞にする', 'turns a phrase into a noun');
      }
    }
    if (pt.p === 'と') return tx('共同・並列・引用', 'with · and · quotation');
    return tx(pt.roleJa, pt.role);
  };
  // Without an entry, show only grammar supported by the token and its neighbours.
  const help = (t, at, surface) => {
    if (node.guidePhrase && t.guideNote) return tx(...t.guideNote);
    if (filled(at)) return tx('満ちている', 'full');
    const part = t.r && surface === t.s && sentencePartNote(tokens, at, D.dict);
    if (part) return tx(...part);
    if (t.p === '助動詞') {
      if (t.b === 'だ' && surface === 'だった') return tx('過去', 'was / were · past');
      if (t.b === 'です' && surface === 'でした') return tx('丁寧な過去', 'was / were · polite past');
      if (t.b === 'だ' && surface === 'だ') return tx('普通形', 'is / are · plain');
      if (t.b === 'です' && surface === 'です') return tx('丁寧形', 'is / are · polite');
      if (t.b === 'だ' && surface === 'な' && tokens[at + 1]?.p === '名詞') return tx('名詞につなぐ', 'links to a noun');
      return tx('助動詞', 'auxiliary');
    }
    if (t.p === '助詞') return tx('助詞', 'particle');
    if (t.p === '接頭辞') return tx('接頭辞', 'prefix');
    if (t.p === '接尾辞') return tx('接尾辞', 'suffix');
    if (/^\p{N}+$/u.test(surface)) return tx('数', 'number');
    if (t.p === '名詞') return tx('名詞', 'noun');
    if (t.p === '動詞') return tx('動詞', 'verb');
    if (t.p === '形容詞') return tx('形容詞', 'adjective');
    if (t.p === '副詞') return tx('副詞', 'adverb');
    if (t.p === '形状詞') return tx('形容動詞', 'na-adjective');
    if (t.p === '代名詞') return tx('代名詞', 'pronoun');
    if (t.p === '連体詞') return tx('連体詞', 'modifies a noun');
    if (t.p === '接続詞') return tx('接続詞', 'conjunction');
    if (t.p === '感動詞') return tx('感動詞', 'interjection');
    if (t.p === '表現') return tx('表現', 'expression');
    return '';
  };
  for (let i = 0; i < tokens.length; i++) {
    const index = i;
    const joined = p && groups?.get(index);
    const t = joined || tokens[i];
    if (!lexical(t)) continue;
    const next = tokens[i + 1];
    const phrase = expression(index);
    const link = phrase || teLink(index);
    // Identify the role independently of the dictionary cache. A cold lookup
    // must not briefly teach the main verb “give” or open that entry.
    const request = !p && !node.passage && t.s === 'くれ' && directKureRequest(t, offset => tokens[index + offset]);
    const requestLabel = request && tx('強い頼み方', 'direct request');
    const passive = !p && !node.passage && pattern?.passiveAt === index && t.b === 'する';
    const particle = !link && t.p === '助詞' && PARTICLES.find((pt) => pt.p === t.s);
    let identity = t;
    let polite = false;
    if (joined) {
      i = joined.readerSourceEnd - source.index;
    } else if (link?.grammar || link?.lemma) {
      i = link.end;
    } else if (t.p === '助動詞' && !t.c && (t.b === 'だ' || t.b === 'です') &&
        (t.s === 'だっ' || t.s === 'でし') && next?.p === '助動詞' && !next.c && next.s === 'た' && next.b === 'た') {
      i++;
    } else if (t.p === '動詞' || t.p === '形容詞') {
      while (tokens[i + 1]?.p === '助動詞' && !tokens[i + 1].c && lexical(tokens[i + 1]) && !expression(i + 1)) {
        const ending = tokens[++i];
        if (ending.b === 'ます') polite = true;
      }
      // Some adverbial forms have an entry of their own. The adjective alone need not mean the same thing.
      const own = D.dict?.[t.s];
      if (i === index && free(t) && t.s !== t.b && t.r && own?.r === t.r) {
        const continues = ['ない', 'なる'].includes(next?.b) || next?.s === '、' ||
          (next?.p === '助詞' && ['て', 'とも'].includes(next.s));
        // A noun can share the written form of an adjective (遠くない). A mixed-role
        // adverb needs its own leading meaning in this translation (early, not nearly).
        const supportedAdverb = () => {
          const roles = String(own.p || '').split(/\s*·\s*/u);
          if (roles[0] !== 'adverb') return false;
          if (roles.length === 1) return true;
          const first = String(own.m?.[0] || '').trim().toLowerCase();
          const words = String(node.en || '').toLowerCase().match(/[a-z]+(?:[-'’][a-z]+)*/gu) || [];
          return words.includes(first) && tokens.filter((part) => part.s === t.s).length === 1;
        };
        if ((t.p === '形容詞' && /く$/u.test(t.s) && !continues && supportedAdverb()) ||
            (t.p === '動詞' && own.p === 'expression' && t.s.length >= 3)) {
          identity = { ...t, b: t.s };
        }
      }
    } else if (t.c && t.p === '名詞' && (next?.p === '名詞' || next?.p === '接尾辞') &&
        t.s === t.b && next.s === next.b && t.r && next.r && free(t) && free(next)) {
      // An unsplit bank compound needs the complete spelling AND pronunciation in the dictionary.
      const word = t.s + next.s, reading = t.r + next.r;
      if (D.dict?.[word]?.r === reading) {
        identity = { s: word, b: word, r: reading, p: '名詞', c: true };
        i++;
      }
    } else if (!t.c && t.p === '接尾辞' && free(t) && t.r && D.dict?.[t.s]?.r === t.r && D.dict[t.s].p === 'counter') {
      identity = { ...t, b: t.s, c: true };
    }
    const group = tokens.slice(index, i + 1);
    const surface = group.map((part) => part.s).join('');
    const reading = particle ? particle.r : group.every((part) => part.r) ? group.map((part) => part.r).join('') : '';
    const suffix = link?.grammar ? group.slice(2) : group.slice(1);
    const inflection = (link?.grammar || t.p === '動詞' || t.p === '形容詞')
      ? endingLabel(suffix.map((part) => part.s).join('')) || (polite ? tx('丁寧形', 'polite') : '') : '';
    const showFocus = (lead, lemma, open) => {
      const entry = el(open ? 'button' : 'span', 'sent-focus-entry');
      if ([...surface].length > 3) entry.dataset.wide = '';
      const word = el('span', 'sent-focus-word', surface);
      word.lang = 'ja';
      const notes = el('span', 'sent-focus-notes');
      if (reading && reading !== surface) {
        const sound = el('span', 'sent-focus-reading', reading);
        sound.lang = 'ja';
        notes.append(sound);
      }
      const meaning = el('span', 'sent-focus-meaning', lead);
      meaning.lang = open && !particle && !link && !request && !passive ? 'en' : bi() ? 'en' : 'ja';
      notes.append(meaning);
      entry.append(word, notes);
      if (open) {
        entry.type = 'button';
        entry.addEventListener('click', () => open(entry));
        const arrow = el('span', 'sent-focus-go', '›');
        arrow.setAttribute('aria-hidden', 'true');
        entry.append(arrow);
        if (!particle && !link) {
          const door = readingToken(identity);
          const showRegister = (records) => {
            const note = register(records, door);
            if (note) {
              const usage = el('span', 'sent-focus-use', note);
              usage.lang = bi() ? 'en' : 'ja';
              notes.append(usage);
            }
          };
          const cached = D.dictionaryByForm?.get(lemma);
          if (cached) showRegister(cached);
          else if (D.dictionaryIndex) {
            void ensureDictionaryRowsForForm(lemma).then((records) => {
              if (entry.isConnected) showRegister(records);
            }).catch(() => {});
          }
        }
      }
      focus.replaceChildren(entry);
      focus.hidden = false;
    };
    const makeRow = (lead, lemma, open) => {
      if (passive) lead = tx('受け身の過去形', 'past passive');
      if (featured && group.includes(featured)) showFocus(lead, lemma, open);
      const row = el(open ? 'button' : 'div', open ? 'entry-row sent-word' : 'entry-row sent-word-info');
      const word = el('span', 'sent-word-ja', surface);
      if (group.some(selected)) word.dataset.sentenceTarget = '';
      const read = el('span', 'sent-word-read', reading && reading !== surface ? reading : '');
      word.lang = read.lang = 'ja';
      const gloss = el('span', 'sent-word-en', lead);
      if (!open || particle || link || request || passive) gloss.lang = bi() ? 'en' : 'ja';
      if (open && lemma !== surface) {
        const form = el('span', 'sent-word-lemma', lemma + (inflection ? ' · ' + inflection : ''));
        gloss.append(form);
      }
      row.append(word, read, gloss);
      if (open) {
        row.type = 'button';
        if (link?.grammar) row.dataset.grammar = link.grammar.id;
        else row.dataset.word = lemma;
        row.id = 'sent-part-' + index;
        row.append(el('span', 'row-go', '›'));
        row.addEventListener('click', () => open(row));
      }
      return row;
    };
    if (link) {
      // When a phrase takes the row, the printed particle still opens its
      // own page. Keep one action for taps and the keyboard at this occurrence.
      if (phrase && partDoors) group.forEach((part, offset) => {
        const printed = partDoors.get(index + offset);
        if (!printed || (part.p !== '助詞' && !(part.s === 'に' && link.grammar?.id === 'nitaishite'))) return;
        const pt = PARTICLES.find(item => item.p === part.s && item.r === part.r);
        if (!pt) return;
        const { span, menu } = printed;
        const page = { t: 'particle', id: pt.id };
        Object.assign(menu, {
          target: { kind: 'particle', id: pt.id }, entryAvailable: true, save: null,
          quickLook: mode => openSlip(page, {
            anchor: span, focus: mode === 'keyboard',
            look: { label: part.s, reading: part.r, gloss: surface + ' · ' + link.lead },
          }),
          openEntry: mode => go(page, { invoker: span, instant: mode === 'keyboard' }),
        });
      });
      const openPattern = link.grammar ? (invoker) => go({ t: 'grammar', id: link.grammar.id }, { invoker })
        : link.lemma ? (invoker) => go({ t: 'word', id: link.lemma, reading: link.lemma }, { invoker }) : null;
      rows.append(makeRow(link.lead, link.grammar?.p || link.lemma, openPattern));
      continue;
    }
    if (particle) {
      const context = !p && !node.passage && ['に', 'から'].includes(particle.p) && sentenceParticleUse(tokens, index);
      const meaning = context && {
        purpose: ['目的', 'purpose'], before: ['前に', 'before'], after: ['順序・起点', 'after / since'],
        while: ['間に', 'while'], within: ['期間内に', 'within'], soon: ['もうすぐ', 'soon'],
      }[context];
      const lead = node.guidePhrase && t.guideNote ? tx(...t.guideNote) : meaning ? tx(...meaning) : role(particle, index);
      rows.append(makeRow(lead, surface, (invoker) => {
        const page = { t: 'particle', id: particle.id };
        if (meaning) page.particleUse = context;
        go(page, { invoker });
      }));
      continue;
    }
    if (!identity.c || !identity.b) {
      rows.append(makeRow(help(t, index, surface)));
      continue;
    }
    const open = (invoker) => {
      if (p) return go(readerEntryNode(t, source.index + index, p), { invoker });
      const door = readingToken(identity);
      if (door.kanjiOnly) return go({ t: 'kanji', id: door.b }, { invoker });
      const own = tokenReading(door);
      go({ t: 'word', id: door.b, ...(own ? { reading: own } : {}), ...(door.seq ? { seq: door.seq } : {}),
        ...(door.sense?.seq ? { sense: wordSenseRef(door.sense) } : {}) }, { invoker });
    };
    const entry = () => {
      const lead = readerTokenLead(identity);
      const door = readingToken(identity);
      if (request) {
        const verified = door.sense?.seq === '1269130' && door.sense.k === 2 && door.sense.why?.includes('phrase');
        return verified ? makeRow(requestLabel, door.b, open) : makeRow(requestLabel);
      }
      return lead && door.b && !door.senseName && !(door.unfit && !door.seq)
        ? makeRow(lead, door.b, open) : null;
    };
    // A kana noun can have a particle as its first quick result (辛いもの). Show its role
    // until the reading and sense agree. Back may restore this exact row from a kept page.
    if (node.guidePhrase || request) {
      const readingReady = readyTokenReading(identity);
      const checkSense = () => senseChoice(identity, readingTokenEntry(identity))?.need;
      const kana = !!identity.guideSense || /^[ぁ-ゖー]+$/u.test(identity.b);
      if (readingReady || (kana && checkSense())) {
        const pending = makeRow(requestLabel || help(t, index, surface));
        const at = rows.children.length;
        rows.append(pending);
        void Promise.resolve(readingReady).then(() => {
          if (kana && checkSense()) return ensureSense(identity, readingTokenEntry(identity));
        }).then(() => {
          if (rows.children[at] !== pending || (kana && checkSense())) return;
          const resolved = entry();
          if (resolved) pending.replaceWith(resolved);
        }).catch(() => {});
        continue;
      }
    }
    const known = entry();
    const row = known || makeRow(help(t, index, surface));
    rows.append(row);
    if (!known) {
      // Leave text alone while the shard arrives. Late results never touch another sentence or manufacture a link.
      void ensureDictionaryRowsForForm(readingToken(identity).b || identity.b).then(() => {
        if (!row.isConnected) return;
        const resolved = entry();
        if (resolved) row.replaceWith(resolved);
      }).catch(() => {});
    }
  }
  if (!rows.children.length) return;
  const head = el('h3', 'sent-columns');
  head.append(el('span', 'sent-col-word', tx('ことば', 'Word')),
    el('span', 'sent-col-read', tx('読み', 'Reading')),
    el('span', 'sent-col-meaning', tx('意味・働き', 'Meaning & use')));
  head.dataset.sec = 'sentence-words';
  head.dataset.japaneseLookup = 'off';
  sheet.append(head, rows);
}

/** `word` is the word the sentence is opened for: its spelling, or the word itself (a page's node, a saved card). Its
 * entry and reading then travel along, so that Save on the sentence's page keeps that word and never the quick
 * dictionary's word of the same spelling (居る from 済んでいます, not 要る "to be needed"). */
function sentenceDoor(ex, word, targetOffset = ex?.targetOffset ?? null) {
  const target = (typeof word === 'string' ? word : word?.id) || null;
  const seq = word?.seq ?? word?.entrySeq, reading = word?.reading ?? word?.cueReading;
  const door = el('button', 'sent-door', '▷');
  door.type = 'button';
  door.setAttribute('aria-label', tx('この文だけをひらく', 'open this sentence on its own page'));
  door.addEventListener('click', (ev) => {
    ev.stopPropagation();
    go({
      t: 'sent',
      tokens: ex.tokens,
      en: ex.en || '',
      source: ex.source || '',
      ...(ex.bank && Number.isSafeInteger(ex.sid) ? { bank: true, sid: ex.sid } : {}),
      ...(ex.credit ? { credit: ex.credit } : {}),
      passage: ex.passage || null,
      start: ex.start,
      target,
      ...(seq || reading ? { targetWord: { ...(seq ? { seq: String(seq) } : {}), ...(reading ? { reading } : {}) } } : {}),
      ...(Number.isInteger(targetOffset) && targetOffset >= 0 ? { targetOffset } : {}),
    }, { invoker: door });
  });
  return door;
}

function sentencePracticeError(error) {
  if (!recordWritable()) return tx('この窓は保存を停止した。未保存の回答をコピーし、再読み込みして続ける。',
    'This window stopped saving. Copy any unsaved response, then reload to continue.');
  if (error?.message === 'sentence-practice-capacity') return tx(
    'この版の保存上限に達した。文章と前の記録は残っている。', 'This version’s practice storage is full. Your text and earlier records are kept.');
  if (/reading-cue|kanji-reading/u.test(`${error?.code || ''} ${error?.message || ''}`)) return tx(
    'この文の読みを確認できなかった。保存した出典と前の練習記録は残っている。元の文を開いて確認する。',
    'The reading for this word could not be verified. Your saved source and earlier practice are kept. Open the original sentence to check it.');
  if (/listening-(cue|audio)/u.test(error?.message || '')) return tx(
    'この文の音声を確認できなかった。出典と回答は残っている。接続を確認して、もう一度試す。',
    'The recording for this sentence could not be verified. Your source and responses are kept. Check your connection and try again.');
  return tx('練習を保存できなかった。文章はここに残っている。もう一度試す。',
    'Practice could not be saved. Your text is kept here. Try again.');
}

function sentenceSource(tokens, passageId, startHint) {
  const p = D.passages.find((entry) => entry.id === passageId);
  if (!tokens?.length || !p?.tokens?.length) return null;
  const matches = (start) => start >= 0 && start + tokens.length <= p.tokens.length &&
    tokens.every((token, offset) => token.s === p.tokens[start + offset].s && token.b === p.tokens[start + offset].b);
  if (Number.isInteger(startHint)) return matches(startHint) ? { passage: passageId, index: startHint } : null;
  let found = -1;
  for (let start = 0; start <= p.tokens.length - tokens.length; start += 1) {
    if (!matches(start)) continue;
    if (found !== -1) return null;
    found = start;
  }
  return found === -1 ? null : { passage: passageId, index: found };
}

function _strokeOf(x) {
  const k = D.kanji[x];
  if (k && k.st) return k.st;
  const r = D.radicals[x];
  if (r && r.st) return r.st;
  return null;
}

function _componentsOf(q) {
  if (_compsCache.has(q)) return _compsCache.get(q);
  const out = new Set();
  const kv = D.kanji[q];
  if (kv && kv.parts) for (const p of kv.parts) if (p !== q) out.add(p);
  const r = D.radicals[q];
  if (r && r.kanji && r.kanji.length >= 2 && r.kanji.length <= 12) {
    const lists = r.kanji.filter((x) => D.kanji[x]).map((x) => new Set(D.kanji[x].parts));
    if (lists.length >= 2) {
      const [first, ...rest] = lists;
      const qInK = !!D.kanji[q];
      const sq = _strokeOf(q);
      for (const p of first) {
        if (p === q || !rest.every((s) => s.has(p))) continue;
        const sp = _strokeOf(p);
        if (qInK && D.kanji[p] && sp != null && sq != null && sp > sq) continue;
        out.add(p);
      }
    }
  }
  out.delete(q);
  _compsCache.set(q, out);
  return out;
}

function _allSub(q) {
  const seen = new Set();
  const stack = [..._componentsOf(q)];
  while (stack.length) {
    const x = stack.pop();
    if (x !== q && !seen.has(x)) {
      seen.add(x);
      for (const y of _componentsOf(x)) stack.push(y);
    }
  }
  return seen;
}

function mainParts(c) {
  const k = D.kanji[c];
  if (!k || !k.parts || !k.parts.length) return [];
  const listed = [...new Set(k.parts)];
  // a part named twice, as written and as its standalone form, is the written one (first, so neither is taken for a
  // piece of the other)
  const P = listed.filter((p) => p !== c && !listed.some((v) => v !== p && (PART_WRITTEN[v] || []).includes(p)));
  const subs = new Map(P.map((q) => [q, _allSub(q)]));
  const st = P.map((p) => PART_STROKES[p] ?? _strokeOf(p));
  // the parts that make the kanji exactly, stroke for stroke, none inside another: the fewest (its own level: 総 = 糸 +
  // 忩, not 糸 + 公 + 心; 党 = 尚 + 儿), and of those the ones the list names first
  if (k.st && P.length > 1 && P.length <= 12) {
    let best = null;
    for (let mask = 1; mask < 1 << P.length; mask += 1) {
      const order = P.map((_, i) => i).filter((i) => mask & (1 << i));
      if (order.length < 2 || (best && order.length > best.length)) continue;
      if (order.some((i) => !st[i]) || order.reduce((sum, i) => sum + st[i], 0) !== k.st) continue;
      if (order.some((i) => order.some((j) => j !== i && subs.get(P[j]).has(P[i])))) continue;
      if (!best || order.length < best.length || order.join() < best.join()) best = order;
    }
    if (best) return best.map((i) => P[i]).slice(0, 3);
  }
  // no exact cover in the data: the top level by the lists alone, and the stroke budget (a part before its own parts:
  // one that would take the parts shown past the kanji's strokes is a piece of one already shown)
  let keep = P.filter((p) => !P.some((q) => q !== p && subs.get(q).has(p)));
  if (keep.length > 1) keep = keep.filter((p) => !GLUE_STROKE.has(p));
  if (k.st) {
    let strokes = 0;
    keep = keep.filter((p) => {
      if (strokes >= k.st) return false;
      const n = PART_STROKES[p] ?? _strokeOf(p);
      if (!n) return true;
      if (strokes + n > k.st) return false;
      strokes += n;
      return true;
    });
  }
  return keep.slice(0, 3);
}

function componentLabel(c) {
  const r = D.radicals[c];
  const name = shapeLabelsFor(D).get(c)?.name;
  if (name) return name;
  const n = r?.kanjiCount;
  if (n) return tx(`部品 — ${n} 字に使われる`, `component — used in ${n} kanji`);
  return tx('部品', 'Part');
}

/** The classical radical, named as a learner names it (tighten pass, 2026-11-10): a door to every kanji filed under it.
 * On the kanji page (fact: true) it is one item of the facts line and is returned with its source lines; elsewhere it is
 * a door row. Its scheme number, the Nelson radical and the dataset stand in Sources either way. */
function renderKanjiClassifications(sheet, id, node = {}, { fact = false } = {}) {
  const facts = kanjiFacts(id);
  if (!facts) return null;
  const number = facts.radicalSchemes.classical;
  const rad = D.radInfo?.[number];
  // Use the same written form and position as Living World. Without evidence of a left-hand
  // placement or a visible variant, prefer the plain name (土 in 堂 is つち).
  const own = radicalInKanji(id);
  const here = own?.number === number && own.visible ? own : null;
  const variant = here && here.form !== here.glyph ? here.form : '';
  const glyph = variant || here?.glyph || rad?.c || String(number);
  const name = (here && (variant || here.left || rad?.posEn !== 'left') ? here.name : rad?.base || rad?.name) || '';
  // the same set, entered with the kanji the learner came from (radicalDestination) and the written form it wears here
  const open = (invoker) => go({ ...radicalDestination(number, node.from, id), ...(here ? { form: here.form } : {}) }, { invoker });
  let door;
  if (fact) {
    // the radical's glyph is named only when it is not the page's own character (門 is its own radical)
    const named = `${glyph !== id ? `${glyph} ` : ''}${name || number}`;
    // the radical with its name (耳 みみへん): how it is called is part of what a learner comes here for
    door = el('button', 'kanji-fact', tx(`部首 ${named}`, `Radical ${named}`));
    door.type = 'button';
    door.dataset.uiContentValue = [glyph, name].filter(Boolean).join('|');
    door.setAttribute('aria-label', tx(`部首 ${named} の漢字をすべて見る`, `Radical ${named}: see every kanji`));
    door.addEventListener('click', () => open(door));
  } else {
    const text = el('span', 'rad-text');
    text.append(el('span', 'rad-name', tx('部首', 'Radical')));
    if (name) text.append(el('span', 'rad-sub', name));
    door = entryRow('rad-door', open, el('span', glyph === id ? 'rad-glyph row-self' : 'rad-glyph', glyph), text);
  }
  door.dataset.classicalRadical = String(number);
  const notes = [el('p', 'fine', tx(`伝統部首 ${number}・KANJIDIC2${name ? `・${name}` : ''}`,
    `Classical radical ${number} · KANJIDIC2${name ? ` · ${name}` : ''}`))];
  const nelson = facts.radicalSchemes.nelson;
  if (nelson != null) {
    const label = D.radInfo?.[nelson]?.c || '';
    const line = el('p', 'fine', tx(`Nelson 部首 ${nelson} ${label} — KANJIDIC2`, `Nelson radical ${nelson} ${label} — KANJIDIC2`));
    line.dataset.nelsonRadical = String(nelson);
    notes.push(line);
  }
  if (fact) return { door, notes, name, variant, whole: rad?.c, open };
  sheet.append(door);
  toSources(sheet, ...notes);
  return null;
}

/** The Kodansha number (John, 2026-11-10: "connect to something logical behind like the entire Kodansha map"): the
 * search room's Kodansha lens, opened at this number in its edition, among its neighbours in Kodansha order. Back
 * returns here (keepNavigationReturn keeps the finder as it was). */
function openKodanshaLookup(ed, number, invoker) {
  const from = S.view;
  keepNavigationReturn('search', invoker);
  S.kdx ||= {};
  S.kdx.kkldEd = ed;
  S.kdx.kkldQ = String(number);
  S.searchLens = 'kkld';
  if (from !== 'search') S.searchFrom = from;
  S.navOpen = false;
  S.view = 'search';
  render();
  window.scrollTo(0, 0);
}

function kanjiFamilyLiveVisit() {
  const visit = S.kanjiCourse;
  return visit?.unitId === 'shiki-shoku' && recordReady(visit.epoch) ? visit : null;
}

function kanjiFamilyHelpRow(row, at) {
  const about = row.about.type === 'word'
    ? { kind: 'word', term: row.about.id, reading: row.about.reading }
    : { kind: 'kanji', literal: row.about.id };
  return { what: row.what, about, reveals: [...row.reveals], at };
}

async function kanjiFamilyAuthorize(exposures, ticket) {
  if (!kanjiFamilyTicketCurrent(ticket)) return false;
  const visit = kanjiFamilyLiveVisit();
  if (!visit) return true;
  const at = Date.now();
  const outcome = await kanjiCourseRememberHelp(visit, exposures.map((row) => kanjiFamilyHelpRow(row, at)));
  if (!kanjiFamilyTicketCurrent(ticket) || !['kept', 'held'].includes(outcome?.status)) return false;
  kanjiCourseApplyHelp(visit);
  ticket.run = visit.run; // only this accepted projection may advance the captured run
  return true;
}

function kanjiFamilyHasExampleOrigin() {
  return S.stack.some((node) => !!kanjiFamilyResolveExample(node));
}

function activateKanjiFamily(sheet) {
  for (const section of sheet.querySelectorAll('[data-kanji-family-surface]')) kanjiFamilyMounts.get(section)?.();
}

function kanjiFamilyControlId(reference, suffix) {
  return `family-${encodeURIComponent(JSON.stringify(reference))}-${suffix}`;
}

function kanjiFamilyStatus(invoker, ja, en) {
  if (!invoker?.isConnected) return;
  let status = invoker.parentElement.querySelector('[data-family-status]');
  if (!status) {
    status = el('p', 'fine'); status.dataset.familyStatus = ''; status.setAttribute('role', 'status');
    invoker.after(status);
  }
  status.textContent = tx(ja, en);
}

function kanjiFamilyRefusal(invoker) {
  kanjiFamilyStatus(invoker, '開けませんでした。もう一度お試しください。',
    'Couldn’t open this. Try again.');
}

function kanjiFamilyCourseExpectation(reference) {
  const targets = window.BunkiKanjiCourse?.getUnit('shiki-shoku').targets || [];
  const target = targets.find((value) => value.teachingSentence?.reference?.id === reference.id && value.readings.length === 1);
  if (!target) return undefined;
  const sentence = target.teachingSentence;
  return { word: { type: 'word', id: target.wordKey, reading: target.readings[0] },
    sentence: sentence.text, english: sentence.english, sourceAttribution: sentence.sourceAttribution,
    ...(sentence.register ? { register: sentence.register } : {}) };
}

function renderKanjiFamilyDisclosure(section, node, exposures, renderFacts) {
  let state = kanjiFamilyViews.get(node);
  if (!state) { state = { stamp: null, busy: false }; kanjiFamilyViews.set(node, state); }
  const live = kanjiFamilyLiveVisit();
  if (!live) state.stamp = kanjiFamilyStamp();
  const panel = el('div', 'kanji-formation-body');
  panel.id = kanjiFamilyControlId({ type: node.t, id: node.id }, 'facts');
  panel.hidden = !kanjiFamilyStampCurrent(state.stamp);
  kanjiFamilyExposures.set(section, { state, panel });
  if (!panel.hidden) renderFacts(panel);
  if (live) {
    const reveal = biLabel('button', 'chip', '成り立ちを見る', 'Show formation notes');
    reveal.type = 'button'; reveal.id = kanjiFamilyControlId({ type: node.t, id: node.id }, 'disclose');
    reveal.setAttribute('aria-controls', panel.id); reveal.setAttribute('aria-expanded', String(!panel.hidden));
    state.control = reveal;
    reveal.disabled = !!state.busy;
    reveal.addEventListener('click', async () => {
      if (state.busy) return;
      if (!panel.hidden) {
        state.stamp = null; panel.hidden = true; panel.replaceChildren(); reveal.setAttribute('aria-expanded', 'false');
        return;
      }
      const ticket = kanjiFamilyTicket(reveal);
      state.busy = ticket; reveal.disabled = true;
      try {
        const allowed = await kanjiFamilyAuthorize(exposures, ticket);
        if (!kanjiFamilyTicketCurrent(ticket)) return;
        if (!allowed) { kanjiFamilyRefusal(reveal); return; }
        state.stamp = kanjiFamilyStamp();
        panel.replaceChildren(); renderFacts(panel); panel.hidden = false; reveal.setAttribute('aria-expanded', 'true');
      } finally {
        if (state.busy === ticket) { state.busy = false; if (state.control?.isConnected) state.control.disabled = false; }
      }
    });
    section.append(reveal);
  }
  section.append(panel);
}

function kanjiFamilyCitations(parent, citations) {
  if (!parent || !Array.isArray(citations)) return;
  for (const citation of citations) {
    const source = citation?.source;
    if (!source) continue;
    // Never render raw internal file keys, JSON pointer locators, or KanjiVG group IDs on learner screens.
    if (source.kind === 'dictionary-entry') {
      const key = `dict:${source.url || source.id}`;
      if (parent.querySelector?.(`[data-source-key="${key}"]`)) continue;
      const label = source.formationWork
        ? `${source.title || source.id}（${source.formationWork}）`
        : (source.title || source.id);
      const line = el(/^https:\/\//u.test(source.url || '') ? 'a' : 'p', 'fine', label);
      line.dataset.sourceKey = key;
      if (line.tagName === 'A') { line.href = source.url; line.target = '_blank'; line.rel = 'noopener noreferrer'; }
      parent.append(line);
      continue;
    }
    if (source.attribution) {
      const key = `attr:${source.url || source.attribution}`;
      if (parent.querySelector?.(`[data-source-key="${key}"]`)) continue;
      const label = [shownAttribution(source.attribution), source.licence || source.license].filter(Boolean).join(' · ');
      const line = el(/^https:\/\//u.test(source.url || '') ? 'a' : 'p', 'fine', label);
      line.dataset.sourceKey = key;
      if (line.tagName === 'A') { line.href = source.url; line.target = '_blank'; line.rel = 'noopener noreferrer'; }
      parent.append(line);
    }
  }
}

function activateKanjiStructure(sheet) {
  for (const section of sheet.querySelectorAll('[data-kanji-structure]')) kanjiStructureMounts.get(section)?.();
}

/** Subject once (tighten pass, 2026-11-10): in a list under the page's heading, the page's own kanji is drawn at list
 * strength and the partner characters carry the line. */
function dimSelf(root, self) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeValue.includes(self) && !n.parentElement?.classList.contains('row-self')) hits.push(n);
  }
  for (const n of hits) {
    const line = document.createDocumentFragment();
    n.nodeValue.split(self).forEach((part, i) => {
      if (i) line.append(el('span', 'row-self', self));
      if (part) line.append(part);
    });
    n.replaceWith(line);
  }
  return root;
}

/** "Show all": the rest of a long list, revealed in place (compounds, idioms). */
function showAllRow(total, shown, id, reveal, kind = 'compounds') {
  const more = el('button', 'more-row');
  more.type = 'button';
  if (id) more.id = id;
  more.textContent = kind === 'compounds'
    ? tx(`全 ${total} 語をすべて見る`, `Show all ${total} compounds`)
    : tx(`全 ${total} 件をすべて見る`, `Show all ${total}`);
  more.addEventListener('click', () => {
    reveal();
    more.remove();
  });
  return more;
}

function kanjiWordLabel(item, record) {
  const caption = !item.form && wordCaption(item.id, record, D.dict, item);
  return {
    word: item.form || caption?.word || item.id,
    reading: caption?.reading || record?.r,
    meaning: learnerGlosses(item.id, record, D.dict, item)[0],
  };
}

function renderKanjiNode(sheet, node) {
  const deps = {
    D,
    S,
    tx,
    bi,
    biLabel,
    withEn,
    el,
    go,
    render,
    toSources,
    entryRow,
    dimSelf,
    showAllRow,
    chipsFor,
    lookup,
    kanjiWordLabel,
    writtenFormNote,
    // M10 · the words that use the kanji, nearest the learner's level first (a stable sort; nothing removed)
    nearLevelFirst: (items, wordOf) => nearLevelFirst(items, (item) => wordLevelNumber(wordOf(item))),
    catalogChip,
    kankenGradeLabel,
    lensDoor,
    partGloss,
    mainParts,
    confusablesFor,
    strokePathsFor,
    strokeInkSpec: inkSpecFor,
    strokeDoor,
    openStrokePage,
    interaction,
    animcjkApproved,
    retainedKanjiRecord,
    kanjiReference,
    kanjiReferenceRows,
    kanjiReferenceView,
    kanjiEntryRecord,
    kanjiReadingsState,
    kanjiMasteryLabel,
    currentJoyoKunNote,
    joyoOnNote,
    loadReferenceExtra,
    renderKanjiClassifications,
    renderKanjiStructure,
    renderKanjiFamily,
    renderSourceKanjiDoor,
    kanjiWorldEligible,
    openKanjiWorldEncounter,
    renderKanjiCourseDoor,
    // the way to this kanji on the Wall: only where there is a Wall, and for a kanji that stands on it
    seeOnWall: !window.__CORRIDOR_BUNDLE__ && (D.wallChars?.size ? D.wallChars.has(node.id) || kkldOf(node.id) : D.kanji[node.id]?.kk)
      ? () => openWall({ at: node.id, back: '#kanji-wall-door' }) : null,
    renderStudyFold,
    kkldOf,
    kkldLine,
    kkldNeighbours,
    openKodanshaLookup,
    getSkipKanji: (id) => window.BunkiSkipUI?.getKanji(S.skipUi, id) || null,
    hasSkipLookup: !!window.BunkiSkipUI,
    partsIndex: D.partsIndex || null,
    lexicalResolver: D.lexicalResolver || null,
    wallData: D.wall || null,
    kanjiIndexes: D.kanjiIndexes || null,
    ijiDokunEntries: D.ijiDokunEntries || null,
    ijiDokunSky: D.ijiDokunSky || null,
    radicals214: D.radInfo || D.radicals214 || null,
    strokesAtlas: D.strokes || null,
    refreshSaveButton: () => {
      document.getElementById('sheet-take')?.saveOnePaint?.();
    },
    deferStrokePlayerUntilConnected: true,
    kanjiDataLoaded: Boolean(
      typeof D.wall?.wall?.chars === 'string' &&
        D.wall.wall.chars.length > 0 &&
        D.kanjiIndexes?.entries &&
        Object.keys(D.kanjiIndexes.entries).length > 0 &&
        (!window.BunkiSkipUI || skipState().data),
    ),
    isKanjiLookupReady: () =>
      Boolean(
        typeof D.wall?.wall?.chars === 'string' &&
          D.wall.wall.chars.length > 0 &&
          D.kanjiIndexes?.entries &&
          Object.keys(D.kanjiIndexes.entries).length > 0 &&
          (!window.BunkiSkipUI || skipState().data),
      ),
    loadMissingKanjiData: async (glyph) => {
      await Promise.all([
        ensureCanonicalSheetData({ needPartsGraph: false, rerender: false }),
        window.BunkiSkipUI && !skipState().data
          ? window.BunkiSkipUI.ensureData(skipState()).catch(() => null)
          : null,
      ]);
      const allReady = Boolean(
        typeof D.wall?.wall?.chars === 'string' &&
          D.wall.wall.chars.length > 0 &&
          D.kanjiIndexes?.entries &&
          Object.keys(D.kanjiIndexes.entries).length > 0 &&
          (!window.BunkiSkipUI || skipState().data),
      );
      const resolvedNow = Boolean(
        glyph &&
          (D.kanji?.[glyph] ||
            D.wall?.info?.[glyph] ||
            D.kanjiIndexes?.entries?.[glyph] ||
            kanjiReference(glyph) ||
            window.BunkiSkipUI?.getKanji(S.skipUi, glyph)),
      );
      if (!resolvedNow && !allReady) throw new Error('kanji-lookup-incomplete');
      return D;
    },
    ensureEnrichmentData: () => {
      if (!D.canonicalSheetLoaded) {
        void ensureCanonicalSheetData({ needPartsGraph: false, rerender: true });
      }
    },
  };
  return renderCanonicalKanjiSheet(sheet, node, deps);
}

function strokeStart(d) {
  const m = /M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(d);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
}

function strokeThumb(paths) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', STROKE_VIEWBOX);
  svg.setAttribute('class', 'strokes');
  svg.setAttribute('aria-hidden', 'true');
  svg.id = 'strokes';
  // just the painted character — no stroke-numbers on the preview (operator
  // 2026-08-10: "no writing next to the stroke-order kanji; tap to open"). The
  // numbers still guide inside the full-screen 筆順 page.
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

function strokeDoor(k) {
  const paths = strokePathsFor(k.c);
  const door = el('button', paths.length ? 'stroke-door' : 'stroke-door bare');
  door.type = 'button';
  door.id = 'strokes-door';
  door.dataset.action = 'entry.open';
  door.dataset.strokes = String(paths.length);
  door.setAttribute(
    'aria-label',
    paths.length
      ? tx(
          `${k.c} の筆順をひらく — ${paths.length} 画`,
          `open the stroke order for ${k.c} — ${paths.length} ${paths.length === 1 ? 'stroke' : 'strokes'}`,
        )
      : tx(
          `${k.c} の筆順 — 筆順のデータはまだない`,
          `${k.c} stroke order — stroke data not yet available`,
        ),
  );
  // just the stroke-order glyph — tap the box and it opens (operator 2026-08-10:
  // "no writing next to the stroke-order kanji"). No side label, no chevron.
  if (paths.length) door.append(strokeThumb(paths));
  else door.append(el('span', 'stroke-door-glyph', k.c));

  door.addEventListener('click', (event) => {
    interaction(
      { kind: 'entry.open', target: { kind: 'kanji', id: k.c } },
      event.detail === 0 ? 'keyboard' : 'pointer',
      'strokes-door',
    );
    openStrokePage(k.c, { invoker: door });
  });
  return door;
}

function paintStrokes(page, shown, progress = 1) {
  const paths = [...page.querySelectorAll('.stroke-ink path')];
  const bleeds = [...page.querySelectorAll('.stroke-bleed path')];
  const total = paths.length;
  paths.forEach((path, i) => {
    const len = Number(path.dataset.len) || 0;
    let offset = len;
    if (i < shown - 1) offset = 0;
    else if (i === shown - 1) offset = len * (1 - progress);
    path.style.strokeDashoffset = String(offset);
    if (bleeds[i]) bleeds[i].style.strokeDashoffset = String(offset);
  });
  // Once living ink owns the stage, its first-splat callback owns the number
  // clock too. The hidden SVG rAF must never race ahead of the real brush.
  if (page.dataset.living !== 'on') {
    // At progress zero the pending SVG stroke is still fully dash-hidden.
    // Keep its number hidden for that frame too; both become visible on the
    // first positive drawing sample, matching the living-ink first-splat law.
    syncStrokeNumbers(page, progress > 0 ? shown : shown - 1);
  }
  const counter = page.querySelector('#stroke-count');
  if (counter) {
    const current = Math.max(0, Math.min(total, shown));
    counter.dataset.current = String(current);
    counter.dataset.total = String(total);
    counter.textContent = `${current} / ${total}`;
  }
  const prev = page.querySelector('#stroke-prev');
  const next = page.querySelector('#stroke-next');
  if (prev) prev.disabled = shown <= 1;
  if (next) next.disabled = shown >= total;
}

function strokeControl(id, ja, en) {
  const btn = el('button', 'stroke-btn');
  btn.type = 'button';
  btn.id = id;
  btn.append(el('span', 'l-ja', tx(ja, en)));
  if (!bi()) btn.setAttribute('aria-label', ja);
  return btn;
}

function strokeReadingRow(ja, en, values, kind = 'on', official = []) {
  const row = el('div', 'stroke-reading-row');
  const label = el('span', 'stroke-reading-label', tx(ja, en));
  const raw = values?.length ? values : [];
  // K01 · a reading only the official 2010 table gives carries the same star as on the kanji page; each reading
  // stays whole on its line, so a complete list breaks only between readings
  const value = el('span', 'stroke-reading-value');
  if (!raw.length) value.textContent = '—';
  raw.forEach((item, i) => {
    value.append(el('span', 'stroke-reading-item',
      (kind === 'kun' ? displayKunReading(item) : item) + (official.includes(item) ? '*' : '') + (i < raw.length - 1 ? '・' : '')));
  });
  value.lang = 'ja';
  if (kind === 'kun' && raw.length) {
    value.setAttribute('aria-label', raw.map((item) => item.replaceAll('.', '')).join('、'));
  }
  row.append(label, value);
  return row;
}

function strokeAwakeField(page, k) {
  // 四隅の間 (operator spec, 2026-08-15): the corners carry the controls —
  // worlds top-right on the seal, numbers bottom-right, speed bottom-left,
  // back top-left. The wake mark opens ONLY the readings, underneath the
  // glyph, so nothing crowds the sheet.
  const field = el('section', 'stroke-awake-field');
  field.id = 'stroke-awake-field';
  field.dataset.strokeChrome = '';
  field.setAttribute('aria-label', tx('読み', 'readings'));
  field.append(strokeReadingField(k));
  return field;
}

function strokeReadingField(k) {
  const readings = el('div', 'stroke-reading-field');
  readings.setAttribute('role', 'group');
  readings.setAttribute('aria-label', tx('読み', 'readings'));
  // what the lists are (unfinished, or carrying a starred reading) is said above them: below, the writing-speed
  // corner covers the field's left edge
  readings.append(...strokeReadingsStatus(k));
  if (k?.sourceVersion) {
    const saved = !!retainedKanjiRecord(k.c);
    readings.append(el('p', 'stroke-reading-note', saved ? tx(
      `保存した読み — KANJIDIC2 ${k.sourceVersion.dictionaryDate}`,
      `Saved readings — KANJIDIC2 ${k.sourceVersion.dictionaryDate}`,
    ) : tx(
      `辞書の読み — KANJIDIC2 ${k.sourceVersion.dictionaryDate}`,
      `Dictionary readings — KANJIDIC2 ${k.sourceVersion.dictionaryDate}`,
    )));
  }
  if (k?.officialReadings?.length) {
    readings.append(el('p', 'stroke-reading-note', tx('* 常用漢字表（2010年）にある読み', '* a reading from the official Jōyō kanji table (2010)')));
  }
  readings.append(
    strokeReadingRow('音読み', 'on', k?.on, 'on', k?.officialReadings),
    strokeReadingRow('訓読み', 'kun', k?.kun, 'kun', k?.officialReadings),
  );
  const tableStatus = joyoOnNote(k?.c, k?.on, 'p', 'stroke-reading-note');
  if (tableStatus) readings.append(tableStatus);
  const currentKun = currentJoyoKunNote(k?.c, 'p', 'stroke-reading-note');
  if (currentKun) readings.append(currentKun);
  return readings;
}

function strokeClassificationLine(id, k) {
  const radical = kanjiFacts(id)?.radicalSchemes.classical;
  const glyph = D.radInfo?.[radical]?.c;
  return `${k?.st ?? strokePathsFor(id).length}画${glyph
    ? tx(` · 伝統部首 ${glyph}（KANJIDIC2）`, ` · classical radical ${glyph} (KANJIDIC2)`) : ''}`;
}

function strokeReferenceStatus(id, k) {
  const note = el('div', 'stroke-reference-status');
  const view = kanjiReferenceView(id, k);
  if (view.state === 'complete') note.append(el('p', 'stroke-read-note', tx(
    `意味・部首分類 — KANJIDIC2 ${view.referenceSource.dictionaryDate}`,
    `Meanings and classification — KANJIDIC2 ${view.referenceSource.dictionaryDate}`,
  )));
  else {
    note.append(el('p', 'stroke-read-note', tx('語義は保存済み・レッスン用のものです。', 'Meanings shown are saved or lesson keywords.')));
    if (view.state === 'absent') note.append(el('p', 'stroke-read-note', tx('この資料には辞書語義・部首分類がありません。', 'This source supplies no dictionary meanings or classification for this form.')));
    kanjiFactsStatus(note, view.state, 'stroke-facts-retry', refreshStrokeReadings);
  }
  if (k?.sourceVersion) {
    const saved = !!retainedKanjiRecord(id);
    note.append(el('p', 'stroke-read-note', saved ? tx(
      `読み・保存した回答 — KANJIDIC2 ${k.sourceVersion.dictionaryDate}`,
      `Readings and saved answer — KANJIDIC2 ${k.sourceVersion.dictionaryDate}`,
    ) : tx(
      `辞書の読み — KANJIDIC2 ${k.sourceVersion.dictionaryDate}`,
      `Dictionary readings — KANJIDIC2 ${k.sourceVersion.dictionaryDate}`,
    )));
  }
  return note;
}

function strokeClassicReadings(k) {
  const readings = el('span', 'stroke-readings');
  const officialOnly = new Set(k?.officialReadings || []);
  const star = (reading) => (officialOnly.has(reading) ? '*' : '');
  if (k?.on?.length) {
    const row = el('span', 'stroke-read-row');
    row.append(el('span', 'stroke-read-label', '音'), el('span', 'stroke-on', k.on.map((reading) => reading + star(reading)).join('・')));
    readings.append(row);
  }
  if (k?.kun?.length) {
    const row = el('span', 'stroke-read-row');
    row.append(el('span', 'stroke-read-label', '訓'));
    k.kun.forEach((kn, i) => {
      const [stem, oku] = kn.split('.');
      if (i) row.append(document.createTextNode('・'));
      const reading = el('span', 'stroke-kun');
      reading.append(el('span', 'stroke-kun-stem', stem));
      if (oku) reading.append(document.createTextNode(oku));
      if (star(kn)) reading.append(document.createTextNode(star(kn)));
      row.append(reading);
    });
    readings.append(row);
  }
  if (officialOnly.size) readings.append(el('span', 'stroke-read-note', tx('* 常用漢字表（2010年）にある読み', '* a reading from the official Jōyō kanji table (2010)')));
  readings.append(...strokeReadingsStatus(k, 'span', 'stroke-read-note'));
  const tableStatus = joyoOnNote(k?.c, k?.on, 'span', 'stroke-read-note');
  if (tableStatus) readings.append(tableStatus);
  const currentKun = currentJoyoKunNote(k?.c, 'span', 'stroke-read-note');
  if (currentKun) readings.append(currentKun);
  return readings;
}

function strokeReadingsStatus(k, tag = 'p', className = 'stroke-reading-note') {
  const state = k?.readingsState;
  if (state !== 'pending' && state !== 'failed') return [];
  const line = el(tag, className, state === 'failed'
    ? tx('すべての読みを読み込めなかった。いま見えているのはレッスン用に選んだ読みだけ。', 'Every reading could not be loaded — these are only the readings chosen for lessons.')
    : tx('いま見えているのはレッスン用に選んだ読み。すべての読みを読み込み中…', 'These are the readings chosen for lessons — loading every reading…'));
  line.id = 'stroke-readings-status';
  line.dataset.strokeReadings = state;
  line.setAttribute('role', 'status');
  if (state !== 'failed') return [line];
  const retry = biLabel('button', 'chip stroke-readings-retry', '再試行', 'Try again');
  retry.type = 'button';
  retry.id = 'stroke-readings-retry';
  retry.addEventListener('click', () => {
    void loadReferenceExtra();
    refreshStrokeReadings();
  });
  return [line, retry];
}

function strokeMissing(page, id, k) {
  const box = el('div', 'stroke-missing');
  box.append(el('div', 'stroke-missing-glyph', id));
  const line = el('p', 'stroke-missing-line');
  line.id = 'stroke-missing';
  line.textContent = tx('筆順のデータはまだない。', 'Stroke data not yet available.');
  box.append(line);
  const note = el('p', 'stroke-missing-note');
  note.textContent = k?.st
    ? tx(
        `画数：${k.st}`,
        `Stroke count: ${k.st}`,
      )
    : tx(
        'この漢字の書き順はまだありません。',
        'No stroke order for this kanji yet.',
      );
  box.append(note);
  box.append(el('p', 'stroke-meta-mean', kanjiReferenceView(id, k).meanings.join('; ')));
  box.append(strokeClassicReadings(k), strokeReferenceStatus(id, k));
  page.append(box);
}

async function animcjkGlyphFor(ch) {
  try {
    const approved = await animcjkApproved();
    const { loadAnimcjkGlyph } = await import('./stroke-player.mjs');
    return await loadAnimcjkGlyph(ch, {
      approvedSet: approved,
      fetchShard: (sid) => {
        if (!animcjkShards.has(sid)) {
          animcjkShards.set(
            sid,
            fetch(`data/arphic_copyleft/animcjk/${sid}.json`).then((r) => (r.ok ? r.json() : null)),
          );
        }
        return animcjkShards.get(sid);
      },
    });
  } catch {
    return null;
  }
}

/* ------------------------------------------------- 書の間 · the living ink
 * The stroke page's hero: the kanji WRITTEN in real fluid ink by the same
 * D2Q9 lattice engine that made the design renders (corridor-ink.js — the
 * canonical home of the physics). The ink follows the public ten-world
 * canon; the historical 殻 pigment remains loadable for saved state.
 * The sheet's paper is grown
 * by the same painters as the app ground. The engine mounts when the page
 * opens and stops when it leaves; reduced motion gets a hand-painted still;
 * no GPU at all keeps the SVG diagram alone. */
const INK_WORLDS = {
  // 藍 ベロ藍 — Prussian blue, TUNED against ink-hoku-berlin.png (mean Δ ≤ 6/255)
  hokusai: {
    pal: { mode: 0, low: [0.33, 0.43, 0.6], high: [0.08, 0.17, 0.35], sheen: [0.05, 0.06, 0.08] },
    wetScale: 1.0,
    still: '#1f3766',
  },
  // 墨 — the canon, stroke-art-v5's exact numbers
  sumi: {
    pal: {
      mode: 0,
      low: [0.512, 0.448, 0.352],
      high: [0.16, 0.16, 0.24],
      sheen: [0.05, 0.055, 0.06],
    },
    wetScale: 1.0,
    still: '#1c1913',
  },
  // 朱 — shrine vermilion, verbatim from stroke-art-iro
  shu: {
    pal: { mode: 0, low: [0.95, 0.52, 0.38], high: [0.62, 0.14, 0.1], sheen: [0.06, 0.05, 0.05] },
    wetScale: 1.0,
    still: '#a8281e',
  },
  // 赤 赤富士の錆 — rust, TUNED against ink-hoku-akafuji.png (mean Δ ≤ 4/255)
  akafuji: {
    pal: { mode: 0, low: [0.76, 0.44, 0.3], high: [0.55, 0.18, 0.09], sheen: [0.055, 0.05, 0.045] },
    wetScale: 1.0,
    still: '#8c351f',
  },
  // 柿 焦茶 — the iro card verbatim
  iwa: {
    pal: { mode: 0, low: [0.7, 0.52, 0.38], high: [0.3, 0.16, 0.08], sheen: [0.05, 0.045, 0.04] },
    wetScale: 1.0,
    still: '#3e2410',
  },
  // 漆 胡粉 — the iro card verbatim (additive shell-white)
  rokusho: {
    pal: {
      mode: 1,
      low: [0.3, 0.28, 0.25],
      high: [0.94, 0.91, 0.85],
      sheen: [0.14, 0.13, 0.12],
      spark: [1.0, 0.98, 0.92],
      metal: 0.25,
    },
    wetScale: 0.9,
    still: '#efe9dc',
  },
  // 金 金泥 — the canon, kept no matter what
  yoru: {
    pal: {
      mode: 1,
      low: [0.42, 0.3, 0.1],
      high: [1.0, 0.83, 0.45],
      sheen: [0.1, 0.12, 0.2],
      spark: [1.0, 0.9, 0.6],
      metal: 1,
    },
    wetScale: 0.85,
    still: '#d9b25f',
  },
  // 浪 波の泡 — spindrift, TUNED against ink-hoku-nami.png (light end exact)
  nami: {
    pal: {
      mode: 1,
      low: [0.5, 0.58, 0.66],
      high: [0.9, 0.94, 0.97],
      sheen: [0.1, 0.12, 0.16],
      spark: [0.95, 1.0, 1.0],
      metal: 0.35,
    },
    wetScale: 0.9,
    still: '#eae6d8',
  },
  // 板 — canonical keyblock sumi on print cream
  keyblock: {
    pal: {
      mode: 0,
      low: [0.512, 0.448, 0.352],
      high: [0.16, 0.16, 0.24],
      sheen: [0.05, 0.055, 0.06],
    },
    wetScale: 1.0,
    still: '#26221c',
  },
  // 雷 — canonical gold carried onto 山下白雨's storm paper
  hakuu: {
    pal: {
      mode: 1,
      low: [0.42, 0.3, 0.1],
      high: [1.0, 0.83, 0.45],
      sheen: [0.1, 0.12, 0.2],
      spark: [1.0, 0.9, 0.6],
      metal: 1,
    },
    wetScale: 0.85,
    still: '#d9a93f',
  },
  // 殻 燐光 — phosphor, TUNED against ink-cyber-ghost.png (light end exact)
  kaku: {
    pal: {
      mode: 1,
      low: [0.12, 0.52, 0.42],
      high: [0.36, 1.0, 0.82],
      sheen: [0.08, 0.14, 0.12],
      spark: [0.6, 1.0, 0.85],
      metal: 0.6,
    },
    wetScale: 0.9,
    still: '#50f0c3',
  },
};

function inkSpecFor(INK, strokes) {
  const world = THEME_UI[themeIx()];
  const iw = INK_WORLDS[world.id] || INK_WORLDS.sumi;
  return {
    pal: iw.pal,
    wetScale: iw.wetScale,
    strokes,
    still: iw.still || world.ink,
    ground: (r, size) => inkGroundFor(world, size),
    gpuN: 1024,
    gl2Sim: 800,
  };
}

function inkStrokeMs(strokes, speed = strokeSpeed()) {
  if (!(strokes > 0)) return 0;
  return Math.max(INK_TEMPO.floor, Math.min(INK_TEMPO.ceiling, INK_TEMPO.budget / strokes)) * (STROKE_SPEED_DEFAULT / speed);
}

function inkCeremony(depth, deliberate, brush = wordBrush()) {
  const bare = depth === 'recalled' || depth === 'owned';
  const write = !!deliberate && !strokeReduced() &&
    (brush === 'always' || (brush === 'first' && (depth === 'unmet' || depth === 'met')));
  return { depth, bare, write };
}

function renderRadicalNode(sheet, node) {
  const r = D.radicals[node.id];
  const choices = radicalIndexFor(D).numbersFor(node.id);
  const doors = () => {
    for (const number of choices) {
      const info = D.radInfo[number];
      const label = info.c + ' ' + (info.base || '');
      const all = el('button', 'radical-family-link', tx(`${label} · 部首で全字を見る`, `${label} · All kanji under this radical`));
      all.type = 'button';
      all.dataset.classicalRadical = String(number);
      all.addEventListener('click', () => go(radicalDestination(number,node.from), { invoker:all }));
      sheet.append(all);
    }
  };
  if (!r && choices.length) {
    sheet.append(el('h1', 'view-title', node.id));
    doors();
    return;
  }
  if (!r) {
    sheet.append(el('div', 'sem-empty', tx('この部品はこの層にない。', 'This part is not in this layer.')));
    return;
  }
  // Is this component itself one of the 214 official radicals? If so, name it
  // as one — the operator's point: the radical system is real, not "up for
  // debate". If not, it is a shape-component and says so plainly.
  // An official radical's own part page is its radical page; any other shape stands as a part, named as one.
  const listed = D.radByGlyph?.[node.id];
  if (listed) { renderRadicalPage(sheet, { ...node, value: listed.n, form: node.id }); return; }
  const official = choices.length === 1 ? D.radInfo[choices[0]] : null;
  const part = shapeLabelsFor(D).get(node.id);

  const hero = el('div', 'hero');
  hero.append(el('div', 'hero-glyph', r.c));
  const meta = el('div', 'hero-meta');
  meta.append(
    el(
      'div',
      'hero-mean',
      (choices.length > 1 ? tx('左右で異なる部首', 'Two different radicals') : '') ||
      part?.name || part?.reading || tx('この形を含む字', 'Kanji with this shape'),
    ),
  );
  const chips = el('div', 'shelf-meta');
  if (official) chips.append(el('span', 'pool-tag', tx('部首 ' + official.n, 'radical ' + official.n)));
  if (part?.st) chips.append(el('span', 'pool-tag shape-count', shapeHeading(tx, part.kind, part.st)));
  chips.append(el('span', 'pool-tag', tx(`${r.kanjiCount} 字`, `${r.kanjiCount} kanji`)));
  meta.append(chips);
  hero.append(meta);
  sheet.append(hero);

  doors();
  // RADK/KRAD membership is a shape grouping. A radical's canonical position
  // does not describe every member (火 also groups bottom 灬 and other forms).
  // Count this collection, not every kanji; the heading below reports the cap.
  const note = el('div', 'note');
  const count = r.kanjiCount || 0;
  note.textContent = tx(
    `この資料では、この形を部品に持つ字は全${count}字。`,
    `In this collection, this shape appears as a component in ${count} kanji.`,
  );
  sheet.append(note);

  if (r.isKanji && D.kanji[r.c]) {
    sheet.append(
      chipsFor(
        [{ label: r.c, sub: tx('字としても見る', 'view as a kanji') }],
        (item, invoker) => go({ t: 'kanji', id: item.label, from: node.from }, { invoker }),
        null,
        'kanji',
      ),
    );
  }

  sheet.append(
    withEn(
      el(
        'p',
        'eyebrow',
        r.kanjiCount > r.kanji.length
          ? `この部品を含む字 — ${r.kanjiCount} 字のうち ${r.kanji.length} 字`
          : `この部品を含む字 — ${r.kanjiCount} 字`,
      ),
      r.kanjiCount > r.kanji.length
        ? `kanji that contain this part — showing ${r.kanji.length} of ${r.kanjiCount}`
        : `kanji that contain this part — ${r.kanjiCount}`,
      'en-inline',
    ),
  );
  if (count > r.kanji.length) {
    const all = el('button', 'radical-family-link', tx(
      `この部品の全${count}字を調べる`, `Find all ${count} with this part`));
    all.type = 'button';
    all.id = 'shape-family-' + r.c.codePointAt(0).toString(16);
    all.dataset.shapeFamily = r.c;
    all.addEventListener('click', () => {
      // A detour through the same Parts finder. Restore the caller's
      // filters, sheet stack, scroll and focus with the ordinary Back frame.
      keepNavigationReturn('kanjidex', all);
      S.kdx = { mode: 'parts', parts: [r.c], open: `parts:${r.c}:` };
      S.navOpen = false;
      S.view = 'kanjidex';
      render();
      window.scrollTo(0, 0);
      document.querySelector('.kdx-chosen .kdx-part')?.focus({ preventScroll: true });
    });
    sheet.append(all);
  }
  sheet.append(
    chipsFor(
      r.kanji.map((c) => ({ label: c, sub: D.kanken[c]?.kk ? tx(D.kanken[c].kk, kankenGradeLabel(D.kanken[c].kk)) : '' })),
      (item, invoker) => go({ t: 'kanji', id: item.label, from: node.from }, { invoker }),
      null,
      'kanji',
    ),
  );


  renderStudyFold(sheet, node, null);
}

function renderIdiomNode(sheet, node) {
  const idiom = D.idioms[node.id];
  if (!idiom) {
    sheet.append(el('div', 'sem-empty', tx('この句はこの層にない。', 'This phrase is not in this layer.')));
    return;
  }
  const head = el('h2', 'headword', idiom.w);
  sheet.append(head);
  sheet.append(el('p', 'reading', idiom.r));
  const meta = el('div', 'shelf-meta');
  if (idiom.yoji) meta.append(withEn(el('span', 'pool-tag', '四字熟語'), 'four-character idiom'));
  sheet.append(meta);
  for (const g of idiom.g) sheet.append(el('p', 'gloss', g));

  sheet.append(withEn(el('p', 'eyebrow', '字へ'), 'into the kanji', 'en-inline'));
  sheet.append(
    chipsFor(
      idiom.k.map((c) => ({ label: c, sub: D.kanken[c]?.kk ? tx(D.kanken[c].kk, kankenGradeLabel(D.kanken[c].kk)) : '' })),
      (item, invoker) => go({ t: 'kanji', id: item.label, from: node.from }, { invoker }),
      null,
      'kanji',
    ),
  );

  renderStudyFold(sheet, node, null);
}

function heroOf(page) {
  return page?.querySelector('.headword, .kj-glyph, .hero-glyph, h2') || null;
}

function storyHeroOnScreen(img) {
  if (!img?.isConnected || !img.complete || !img.naturalWidth) return false;
  const r = img.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
}

function storyHeroArriving(hero) {
  if (S.view !== hero.to || S.passageId !== hero.passageId) return null;
  const src = hero.img.getAttribute('src');
  const candidates = hero.to === 'reader'
    ? [document.querySelector('#app > main .reader-picture-img')]
    : [...document.querySelectorAll('#shelf-body .shelf-item[data-passage] .story-img')]
      .filter((img) => img.closest('.shelf-item')?.dataset.passage === hero.passageId)
      .sort((a, b) => Number(!(hero.rank && a.closest(`.${hero.rank}`))) - Number(!(hero.rank && b.closest(`.${hero.rank}`))));
  const img = candidates.find((node) => node && node.getAttribute('src') === src && node.getBoundingClientRect().height > 0);
  if (!img) return null;
  const r = img.getBoundingClientRect();
  return r.bottom > 0 && r.top < innerHeight ? img : null;
}

function nameStoryHero(img, id) {
  img.style.viewTransitionName = 'hero';
  img.dataset.storyHero = String(id);
}

function clearStoryHero(hero) {
  for (const img of [hero?.img, hero?.arrived]) {
    if (img?.dataset.storyHero === String(hero.id)) {
      img.style.removeProperty('view-transition-name');
      delete img.dataset.storyHero;
    }
  }
}

function worldPickerEsc(e) {
  if (e.key === 'Escape') closeWorldPicker();
}

function worldName(t) {
  // a look the rooms wear under a sky without a twin carries its own English name (corridor.js, lookNow)
  return tx(t.name, t.en || {
    sumi: 'Ink on kozo paper', shu: 'Vermilion on shell white', iwa: 'Umber on persimmon paper',
    rokusho: 'Shell white on black lacquer', yoru: 'Gold on indigo', hokusai: 'Hokusai Prussian blue',
    akafuji: 'Red Fuji', nami: 'The Great Wave', keyblock: 'Woodblock ink',
    hakuu: 'Lightning below the summit', kaku: 'Electric phosphor',
  }[t.id]);
}

export { kdxLevelsUnder, renderKdxLevel, _kdxNorm, GRAMMARS, sentenceDraftInputMatches, sentenceDraftStatus, sentenceDraftCopyButton, beyondJoyo, storySeries, livingWords, cardVersion, nearStories, storyLevel, storyTopicKey, storyTopic, storyBlock, storyAccent, storyPictureSource, storyHeroKanji, storyPicture, storyKicker, storyVersions, storyYourWords, storyInstrument, storyLede, storyDate, paintTok, kanjiSlipReading, kanjiCourseEvidencePatch, kanjiCourseNodeUnit, kanjiCourseTeachingHelp, kanjiCourseReferenceHelp, kanjiCourseReturnFrame, kanjiCourseEntryNode, kanjiCourseRunKind, kanjiRoomEntry, kanjiChooseRoom, kanjiEnterCourseDoor, openKanjiRooms, renderKanjiRoomChooser, kanjiQuestStructural, kanjiQuestSeed, kanjiQuestSentences, kanjiQuestQuote, kanjiQuestStale, kanjiQuestLine, kanjiQuestLines, kanjiQuestBinding, kanjiQuestBound, kanjiQuestWordsDone, kanjiQuestRunStarted, kanjiQuestSettle, kanjiQuestSelfCheck, kanjiQuestRedraw, kanjiQuestAct, kanjiQuestCreate, kanjiQuestEnd, kanjiQuestClear, kanjiQuestOpen, kanjiQuestStage, kanjiQuestPool, kanjiQuestRender, kanjiQuestSummary, sentenceKept, kanjiFactsState, kanjiFacts, kanjiReferenceView, kanjiFactsStatus, kanjiReference, joyoOnNote, kanjiFinderUniverse, kanjiEntryRecord, strokeRoomRecord, kdxGridShown, kdxGlyphName, kdxPartHits, classicalRadicalHits, kdxRadicalResults, kdxFrequencyHits, kdxLoadFailed, kankenLevels, kkldNumberGlyphs, kkldNeighbours, kkldOf, kkldLine, kdxTextResults, renderKdxDraw, kdxDrawResults, recognizeKanji, wwSaveTrail, wwPush, wwKanjiOf, wwParts, wwWord, wwMine, wwDueToday, wwDefault, wwPassageIndex, wwSentences, wwPassages, wwKanjiPassage, wwGrammarFor, wwExcerpt, wwOpenPassage, wwKanjiCap, wwPartName, wwPartCap, wwModel, wwLearn, wwInkLabel, wwReadingChoices, wwSlipNode, wwValid, wwRecentre, renderParticleNode, renderGrammarNode, renderSentenceNode, sentenceDoor, sentencePracticeError, sentenceSource, _strokeOf, _componentsOf, _allSub, mainParts, componentLabel, renderKanjiClassifications, kanjiFamilyLiveVisit, kanjiFamilyHelpRow, kanjiFamilyAuthorize, kanjiFamilyHasExampleOrigin, activateKanjiFamily, kanjiFamilyControlId, kanjiFamilyStatus, kanjiFamilyRefusal, kanjiFamilyCourseExpectation, renderKanjiFamilyDisclosure, kanjiFamilyCitations, activateKanjiStructure, renderKanjiNode, strokeStart, strokeThumb, strokeDoor, paintStrokes, strokeControl, strokeReadingRow, strokeAwakeField, strokeReadingField, strokeClassificationLine, strokeReferenceStatus, strokeClassicReadings, strokeReadingsStatus, strokeMissing, animcjkGlyphFor, inkSpecFor, inkStrokeMs, inkCeremony, renderRadicalNode, renderIdiomNode, heroOf, storyHeroOnScreen, storyHeroArriving, nameStoryHero, clearStoryHero, worldPickerEsc, worldName };
