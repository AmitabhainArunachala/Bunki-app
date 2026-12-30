/** Design pass 2026-09-30, steps 1–2: the reader and the bookshelf, measured in a real browser.
 *
 *   R1 flush tokens     — adjacent reader tokens on one line leave no gap between their glyphs
 *                         (base text only, readings excluded), before and after a reading shows;
 *                         and no whitespace text node stands between token elements.
 *   R2 readability      — (F, 2026-10-18: one ladder, one ruby; was 21–22 / 18–19 px and a reading
 *                         ≥ 0.55 × the body, drawn as ruby::before) the Japanese body is the ladder's
 *                         reading step, 23 px at 1368 and 21 px at 390. Depth sets the actual prose
 *                         at 21 px in both, with 42 px leading on desktop. A shown reading is a
 *                         native <rt> at exactly half the body and 10 px or more (MASTER_SPEC D5), at
 *                         ≥ 4.5:1 on its paper; the tap's English (in the word popup, reader lane
 *                         2026-10-02) is ≥ 15 px at ≥ 4.5:1; the body text itself is ≥ 4.5:1.
 *   R3 first sentence   — every token of the first sentence is inside the first viewport, and
 *                         nothing fixed (tip, bar, bug) covers it, at 390×844 and 1368×900.
 *   S1 learner wording  — no visible "signals disagree", 不一致 or "awaiting John" on the shelf or
 *                         in a reading.
 *   S2 first story      — the first shelf card's headline is inside 390×844 and not covered.
 *   S3 one count        — every number the unfiltered shelf states about its size is the same
 *                         number, and it equals the stories on the shelf (grid + today's band).
 *   S4 picture cards    — (FEEL pass 2026-10-02, John: "there are now NO pictures at all… we want
 *                         this to be like a magazine") every article card whose row has a picture or a
 *                         key kanji carries ONE picture slot, a fixed 3:2 box: the record's own picture
 *                         (index.json "picture".src, loaded, decorative inside the card) where it has
 *                         one, else its key kanji (index.json "heroKanji") alone, set at a third of the
 *                         box's height or more on the world's paper. A row with neither has no band at
 *                         all, and no card shows a category placeholder block (N, 2026-10-17, rewrites
 *                         the pin "else a calm block whose only words are its topic in small type, never
 *                         a kanji, no larger than 16 px"). Every card has a kicker, the headline, a level chip and
 *                         in English its English line; the lead adds its first sentence. No short word
 *                         definition stands on the shelf (N, 2026-10-17: culled as not articles). The 永 seal
 *                         sits inside the 本棚 title, ≤ 48 px. Control: 2ae957bb, whose cards had no
 *                         picture slot at all.
 *   T1 tools (glance)   — (glance pass 2026-10-01) the shelf's study tools sit behind ONE visible
 *                         Tools button at the shelf's foot (2026-11-23). No tool door is visible,
 *                         and the first story follows the filter chips (or, with the filters folded
 *                         into the Tools sheet, the title block) with only the beginner guide between.
 *                         The button opens one panel in which every door keeps its id, is visible
 *                         horizontally in the viewport and names itself in the active language, on one
 *                         line, with a matching accessible name. One door still opens its room.
 *                         Control: 7ef0e985, whose thirteen text doors stood in a row under the filters.
 *   M1 title block      — (glance pass) at 1368 and 390 the date and the article count stand on one
 *                         line; (S, 2026-10-16) no provenance note — no AI作成 / Made by AI, no ⓘ — on the
 *                         shelf in either language; the 永 seal stays ≤ 48 px inside the title. Control: 7ef0e985, whose phone dateline broke the
 *                         count onto a second line and whose note ran to three lines.
 *   O1 no clipped row   — (glance pass) at 320, 390 and 1368 the shelf as served, and with its tools
 *                         panel open, never runs past the screen's side: no element of the shelf
 *                         crosses the viewport's left or right edge, no row scrolls sideways, the page
 *                         itself does not, and the look-up field's hint fits inside the field.
 *                         Control: 7ef0e985, whose phone chip bar and today's six scrolled sideways
 *                         with a chip and a card cut mid-word at the edge.
 *   P1 word demonstration — G3 replaces the permanent tip with one silent, text-free word stage on
 *                         a genuinely fresh record. It creates no lookup/review work, does not replay
 *                         after navigation/reload, and a saved-history record suppresses it even without
 *                         the device-only seen key. Both 390 and 1368 are exercised.
 *   W1 ダマスカス saves  — (glance pass; reader lane 2026-10-02) at 1368 and 390, the word popup for
 *                         ダマスカス (Damascus, the fixture article's first word, read だますかす by the
 *                         article and ダマスカス by the dictionary: one reading in two scripts) offers a live
 *                         Save at full strength with no held reason, and Save then Review saves it (SAVE,
 *                         2026-11-11: ask first, save second): the button reads "Saved in Review ✓", the
 *                         record holds exactly one ダマスカス card, and no list window opens. A genuinely different reading stays held, in plain words
 *                         (test-word-saved-answer K1). Control: 7ef0e985 (seal disabled) and 3166ded3
 *                         (the press opened the list window and saved nothing).
 *   W2 one word, one card — (gate review on 8dea3c2e) at 1368, ダマスカス saved from the popup and then
 *                         opened in 全項目 shows "memorizing" there, with no conflict note and no replace
 *                         offer; saved in 全項目 first, the popup's Save is live and pressed ("Saved ✓")
 *                         with no held reason and no "open that card". Control: 8dea3c2e, where the quick
 *                         look kept だますかす as the card's reading and 全項目 called it "another reading".
 *   G1 stage meaning   — G3's known on-touch word reveals its reading, then opens the stage with
 *                         its meaning, Save and full-entry band. Switching words yields exactly one stage;
 *                         Escape closes it and restores focus. verify-word-grammar pins every rung.
 *   G2 hold → one card  — (John #11 "right click and choose save"; G5 hold = seal, 2026-10-18; SAVE 2026-11-11: the
 *                         strip asks first, a pick of Review seals) a right-click on 郊外 and Review keep it:
 *                         exactly one 郊外 card carrying its sentence (the capture path's ctx),
 *                         and the strip opens beside the word (never over it) with a polite status that says
 *                         Saved and the word's acts in the interface language: Full entry · Save the
 *                         sentence · Copy · Remove (Ask the tutor about the word only with a tutor set up:
 *                         Hfix-1B). A second right-click is the
 *                         same strip and still one card. A right-click off the words keeps the browser's own
 *                         menu. Control: 3166ded3, which had no word menu; 92e5492f, whose menu saved nothing
 *                         until its Save was chosen.
 *   G3 Save + Review off — (John #17; 1.3.0 Save ▾; SAVE 2026-11-11) at 1368 and 390, the popup's Save unfolds its
 *                         chooser inside the card and keeps nothing; Review makes one card, no list window
 *                         opens, the button reads "Saved in Review ✓" and the place line under it offers
 *                         Remove, which takes the card back out; the button reads "Save" again.
 *                         Control: 3166ded3, whose Save opened dialog#vocabulary-list-dialog.
 *   G4 keyboard strip   — the focused word's Shift+F10 (and the ContextMenu key) opens the strip as the chooser,
 *                         keeping nothing, with its first place focused (Review); ↓ moves to New list… (a
 *                         record with no lists), ↓ again to 全項目 · Full entry; Escape closes it and focus
 *                         returns to the word.
 *                         Enter on the word opens the popup with focus on Save; Escape returns to the word.
 *                         Control: 3166ded3 (no menu).
 *   G5 lists popover    — (John #17; round 4 T5, "click save and then add to list from there") the popup
 *                         has no list button; Save ▾ saves the word and unfolds its menu inside the card
 *                         under the button, at 1368 and 390 (no dialog#vocabulary-list-dialog, never over the
 *                         kanji or sentence bands), whose "+ New list" row becomes a name field that makes a
 *                         list holding the word and whose checkbox takes it off again while the card stays.
 *                         Control: 3166ded3.
 *                         In the galaxy, where a word's entry opens over the sky and a word of its example
 *                         sentences opens the same popup, the path is the same: no menu before Save, the
 *                         menu under "Saved ✓", and none again after Review off. Control: 890cd522, which
 *                         showed "Add to a list" beside an unsaved Save there.
 *                         That popup's word band is laid out there too: the word, its reading and its meaning
 *                         each stand on a row of their own, and the band itself is the door into the full entry
 *                         (a chevron at its end), at least 44px tall, inside the card and the screen, not covered.
 *                         Control: 76c40528, whose galaxy popup ran the three together on one line.
 *   G6 sentence door    — (John #18; round 4 T5) no sentence bar shows when a word is chosen (no sentence
 *                         action shows outside the popup); the popup's last band is one named door,
 *                         "Study this sentence", showing the sentence's start; it opens the sentence in
 *                         the card, the word marked, with "Ask the tutor" (a tutor set up) and "Practice it" and a quiet
 *                         "Save the sentence", which keeps that sentence on the tutor page without making
 *                         it the active one; and Ask the tutor opens the tutor with that sentence as its
 *                         active context. Control: 3166ded3, whose bar floated in on the first tap.
 *                         At 390 and 320 the sentence view keeps the word card's top within 1px, stays
 *                         inside the screen, saves one tutor entry without activation or navigation,
 *                         and Back to the word restores the word's Save. Focus stays wholly inside
 *                         the popup and article scroll stays still on opening, Tab to Listen/Ask/Practice,
 *                         and return from Practice, including a shorter kana-word card whose sentence
 *                         needs more room than its word view.
 *                         With motion enabled (390 and 320), return from Practice lands on the sentence
 *                         pane with Practice focused and wholly visible for a particle (の), a lookup word
 *                         (ダマスカス, whose popup opens after its dictionary rows load) and a content word
 *                         (その); each returned card, and a card whose sentence is opened while it is still
 *                         rising, keeps the seat within 1px when it fits. A longer sentence unfolds in
 *                         the page. Back restores its word and base character. Control: 890cd522.
 *                         A word card below 大丈夫 in やまなし at 390×844 keeps that below seat and its
 *                         top within 1px when its shorter sentence opens; the anchor and article scroll
 *                         stay unchanged, with no page errors. Control: 98f29059.
 *   G7 version switch   — (John #9) the 原文 / やさしい版 switch names each side and its level ("原文 Original
 *                         · N1", "やさしい版 Simplified · N3") with the caption "Simplified: the same story
 *                         in easier Japanese." (round 4: shorter), and an article without a
 *                         simplified version shows no switch. Control: 3166ded3 ("easier N3", no caption).
 *                         On a phone (390 and 320) each side of the switch and its ⓘ is a box at least
 *                         44px tall and wide (the brief's hit floor; added in round 4's review).
 *   G8 motion            — at 390 and 320, computed nonzero transitions and animation keyframes use
 *                         transform and opacity only, with reduced motion disabled so the rule cannot
 *                         pass by suppressing motion, across the reader room (#app: the top bar, the tab
 *                         bar, the title card, bookmarks, the play bar, the article and its footer), its
 *                         text settings, the word menu, the word/sentence popup, the Save toast, and the
 *                         list sheet reached by Save, then Add to a list. Control: 890cd522, whose chips,
 *                         top bar, tab bar and settings choices animated colour.
 *   G9 Japanese breaks   — at 390 and 320, the source title and article text survive unchanged, opening
 *                         brackets share a painted line with the following glyph, closing punctuation
 *                         shares one with the preceding glyph, and title lookup words do not split.
 *   J1 JLPT room        — the room and a question show no "awaiting John" / "machine-checked"
 *                         text and (S) no provenance chip or line at all; each level card carries its
 *                         level colour hook and a count of its tests (steps 3–4).
 *   K1 keyboard (R4)    — from the end of the title block to the article's close (読み終えた), a 3-paragraph
 *                         article reaches Listen, Text and Layers, one stop per paragraph, then Finish;
 *                         ←/→ move between words and Home/End reach a paragraph's ends; a word is
 *                         named by itself (control: bfb7ed50, where every word is a Tab stop).
 *   A1 no F1            — with a stored F1 preference and the listen control pressed where one
 *                         exists, no F1 clip is requested and no narration manifest naming F1 loads.
 *
 * Negative controls: the original design checks were run against the pre-pass artifact (72b8b3ab),
 * except R2's furigana ratio, which that build already met; its control is a scoped style injection
 * (the reading at 0.46em, the corridor.css default) that the check must reject. The round 4 review's
 * hit-floor checks target the first pass's 40px version choices, rather than an earlier 44px control.
 * Usage: KAIRO_SITE_DIR=<artifact> KAIRO_ARTIFACT_SHA256=<digest> node verify-design-reader-shelf.mjs
 *        KAIRO_BROWSER=chromium|webkit limits the engines; --control adds the injected control.
 */
import { entryCloseSelector } from './sheet-navigation-support.mjs';
import { openShelfTools } from './shelf-tools-support.mjs';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { designSelection, readingContrastHolds, rubyHalfOfBody, rubyLegible, scopeResult } from './vh-visual-contracts.mjs';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { resolveCorridorEvidence, resolveCorridorSite } from '../../../scripts/resolve-corridor-site.mjs';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';
import { readAppRecord, waitForAppRecord } from './record-test-support.mjs';
import { setUpDeviceTutor } from './tutor-fixture-support.mjs';

const require = createRequire(import.meta.url);
const { startStaticHost } = require('../../bunki-desktop/lib/static-host.cjs');
assert(process.env.KAIRO_SITE_DIR && process.env.KAIRO_ARTIFACT_SHA256, 'Choose an existing artifact and its exact digest');
const site = resolveCorridorSite(), evidence = resolveCorridorEvidence();
const manifest = JSON.parse(readFileSync(resolve(site, 'build-identity.json'), 'utf8'));
const engines = process.env.KAIRO_BROWSER && process.env.KAIRO_BROWSER !== 'all' ? [process.env.KAIRO_BROWSER] : ['chromium', 'webkit'];
assert(engines.every((engine) => ['chromium', 'webkit'].includes(engine)));
const browserVersions = {};
const g6SentenceDoorControl = process.argv.includes('--g6-sentence-door-control');
if (g6SentenceDoorControl) assert.deepEqual(process.argv.slice(2), ['--g6-sentence-door-control'], 'The G6 control must be the only argument');
const selectedDesign = g6SentenceDoorControl
  ? { scope: 'g6-sentence-door-control', diagnostic: true, cases: ['G6-sentence-return-motion-320'] }
  : designSelection(process.argv.slice(2));
const runId = process.env.KAIRO_GATE_RUN_ID || randomUUID();
const g3Only = process.argv.includes('--g3-only');
const spacingOnly = process.argv.includes('--spacing-only');
const fixesOnly = process.argv.includes('--design-fixes-only');
assert([g3Only, spacingOnly, fixesOnly].filter(Boolean).length <= 1, 'Choose one explicit narrow design schedule');
const verifierSha256 = createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex');
const DEMO_KEY = 'kairo-word-ladder-demo-v1';
const withControl = process.argv.includes('--control');

const ARTICLE = 'global-voices:2026-09-28-65726'; // 「ダマスカス 郊外 ジャラマナ」, 「正 反対」, 「「 連帯 の 畑 」」
const fixtureArticle = JSON.parse(readFileSync(resolve(site, 'data/articles/global-voices-2026-09-28-65726.json'), 'utf8'));
const NARRATED = 'aozora:000628';
const THREE_PARAS = 'real-hojoki'; // 方丈記 · 冒頭: three paragraphs // ごん狐: the pre-pass build carried F1 narration for it
const DESK = { width: 1368, height: 900 }, PHONE = { width: 390, height: 844 };
const NARROW = { width: 320, height: 700 };
const GAP_MAX = 1.5; // px between one token's last glyph and the next token's first
const DIAGNOSTIC = /signals disagree|不一致|awaiting John/iu;

const host = await startStaticHost({ site, port: 0 });
const results = [];

// Exact40 asset admission5e340029; independent of the index being checked.
const SHELF40 = Object.freeze([
  {
    "id": "bunki-read-n2-shosoin-names",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-shosoin-names.webp",
      "alt": "A long raised log storehouse on tall pillars among autumn maples, with deer resting in the sunlit grass.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-shosoin-names-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "bc26bb1e2cccfe5c81450bfb3249d89a5f9d8dc139bb0d3728e12ecfa1102518",
      "768a1a4554e84f5133c0f5d0d64c0aaf36732b90cefd34850559dd09c4f5bdad"
    ]
  },
  {
    "id": "aozora:000772-1",
    "picture": {
      "src": "articles/pictures/aozora-000772-1.webp",
      "alt": "A man in a long coat and hat walks a foggy brick-lined street at dawn, carrying a glowing lantern.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/aozora-000772-1-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "f27c9bdf83d997ef0a824b25833f724c055648de50fff37b28be1823b37b3892",
      "c60d760e17071700e4c9c57eea54994138ae73be2b2262575b64dc100eaedfdb"
    ]
  },
  {
    "id": "bunki-read-n2-shima-4004",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-shima-4004.webp",
      "alt": "An open calculator showing its circuit board on a workbench beside a lamp and soldering iron, rain outside.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-shima-4004-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "c4240a196ca77adc52adbde8d9e42d6882a8b27252df5aceb10165f63fae675b",
      "a8022462c0523868d52ce5fb7292dcab7b5d50004b7572ea01aab3018354f826"
    ]
  },
  {
    "id": "bunki-read-n1-optogenetics-nobel",
    "picture": {
      "src": "articles/pictures/bunki-read-n1-optogenetics-nobel.webp",
      "alt": "A glowing blue fibre over a microscope stage beside a flask of green algae, a researcher at the window behind.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n1-optogenetics-nobel-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "7139ffed48b76b4ab529fe04f3131c7ce85144ae06c2d3420440057c88b31984",
      "eb975e25d7125c25c0c616442960e900c0c1dc262e1ca84eb9fe3b29f5efe714"
    ]
  },
  {
    "id": "bunki-read-n2-kobe-jain",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-kobe-jain.webp",
      "alt": "A small white Jain temple with a dome and short spire beside clapboard houses on a sloping lane above the bay.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-kobe-jain-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "abd9f04678084c37b95de3a055b8ce85ae41b7bacc2df0ba3eb6ed73b7cc5d40",
      "5be0a482d4f9199a5e018d154589dc345ed27df2b46222f2a24bedbfe7bfb8ee"
    ]
  },
  {
    "id": "bunki-read-n3-honda-quarter",
    "picture": {
      "src": "articles/pictures/bunki-read-n3-honda-quarter.webp",
      "alt": "An abacus, a tied ledger and stacks of coins on a low desk, one stack on a blue cloth, young trees outside.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n3-honda-quarter-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "872acac9833776c443f4d3a87366ae4837bf70d79c28f8c904bbc9364297628f",
      "a575615b689223b88fe5999be245c3df319b3158e7758d79b9916393007db0e7"
    ]
  },
  {
    "id": "bunki-read-n2-bodhisena",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-bodhisena.webp",
      "alt": "A monk on a scaffold paints the eye of the great bronze Buddha, blue cords running down to the crowd below.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-bodhisena-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "a0522f83fdfd1736dffed908920ef355a75e221e85af2168941a525b118b0b9e",
      "cf5c38561b47734ebf3bba1cba5e5ebd10621134f62dc33640eb4798a8e058af"
    ]
  },
  {
    "id": "aozora:049966-1",
    "picture": {
      "src": "articles/pictures/aozora-049966-1.webp",
      "alt": "A young monk at a red lacquer desk holds two slips of paper side by side before his face, one with the character 有 ringed in red and the other with 無, and frowns from one to the other; behind him shelves of printing blocks run to a bright doorway on tea fields, where a pilgrim's hat and staff lean.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/aozora-049966-1-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "a45f8230baf1aedb77fd1784fc57c906bc1eb62c32759c2b6387ce7e4a89243e",
      "5d185201ef858aca106c78ae13a8d7860a6ed3b2241df40f120afd8c3fab49fd"
    ]
  },
  {
    "id": "bunki-read-n2-forgetting-curve",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-forgetting-curve.webp",
      "alt": "A dusk study desk with an hourglass, metronome, pocket watch, oil lamp and a row of blank cards.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-forgetting-curve-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "0bb02da6155dc86c3767e7cedf0a5bc99af51b9fc3a2976d6481ff50a8463331",
      "8ffa52dcb18216a226c367626c60b56e295e2f74334ff9c2b6641d600fcda848"
    ]
  },
  {
    "id": "bunki-read-n1-neocognitron",
    "picture": {
      "src": "articles/pictures/bunki-read-n1-neocognitron.webp",
      "alt": "A researcher works under a desk lamp beside mainframe cabinets with tape reels, a circuit diagram on the wall.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n1-neocognitron-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "cb3910d3cfa11f829f5a691701ae8d58897ebc06fc1bee6b902423e973c253b0",
      "e8b268e236e70ea0fefb00be5dfa75b020b356af79cbb6c8594ff14e99823f33"
    ]
  },
  {
    "id": "bunki-read-n2-kokugo-survey",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-kokugo-survey.webp",
      "alt": "Hands untie the cord of a closed string-bound book on a low table, with a stack of books and a tea bowl.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-kokugo-survey-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "0c120aaaed4b58dccb047d3423997af49b75e7195f0d78f73a570e85581e5743",
      "31d4cc568108addbf4cf8d2b31e71453d114e730e3d10452d960bee08c917b20"
    ]
  },
  {
    "id": "bunki-read-n1-strange-loop",
    "picture": {
      "src": "articles/pictures/bunki-read-n1-strange-loop.webp",
      "alt": "A stone staircase winds around a mossy hill past a lit lantern, mirrored in a still pond at dusk.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n1-strange-loop-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "e31eaf041b1d0d99e6dae61cdd862f6431135946c29e89e2e22183a1477d8a8a",
      "33c45999a2b0b20cf053809810b6d3861593454c1fecb7b1485b01e5a6b547cf"
    ]
  },
  {
    "id": "bunki-read-n2-benzaiten",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-benzaiten.webp",
      "alt": "A figure rinses coins in a bamboo basket at a spring in a candlelit grotto, red shrine gates beyond.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-benzaiten-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "66402cdc128d4d621f1368b3624a2e15caf6149f41c1453beebdcb9f8221da1a",
      "01dbaa327886de1f40a097dac46dd18d4dddfcbfdbbeaca17bf68c3f641b01c4"
    ]
  },
  {
    "id": "bunki-read-n1-soai-nobel",
    "picture": {
      "src": "articles/pictures/bunki-read-n1-soai-nobel.webp",
      "alt": "Round glass flasks on a lab bench, crystals growing in the nearest, and a quartz crystal on the windowsill.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n1-soai-nobel-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "0eec5a93508352f13f748735d8853243508730ad6e6cc76c38080cb66dc0a024",
      "2ed48566c821025b2558ca17d5ba7fca29f347502979d3a73cfa541223011bd8"
    ]
  },
  {
    "id": "bunki-read-n3-gojuon-sanskrit",
    "picture": {
      "src": "articles/pictures/bunki-read-n3-gojuon-sanskrit.webp",
      "alt": "A low writing desk with brush, inkstone, blank paper and a brass bell, open to a garden of white plum blossom.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n3-gojuon-sanskrit-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "30510206a848445fe0fee7beaca0faacac267848ff024f38bddf554d267ef667",
      "15240d4380cfc36036d2a52e15f37b0c0db3500629dcea77497788308840d5ca"
    ]
  },
  {
    "id": "aozora:002359-1",
    "picture": {
      "src": "articles/pictures/aozora-002359-1.webp",
      "alt": "A traveller in a straw hat stops on a mountain path to look at a wildflower, Mount Fuji above the mist.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/aozora-002359-1-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "4b2d8f4886dd0e3f3c0975f02235a41ee87f1f51a1927503d3f5d163b6ee53af",
      "d6b1415da72af524b5111866a4b71d65d6047b8e397d20f7c524be4a297c5728"
    ]
  },
  {
    "id": "bunki-read-n1-nobel-economics",
    "picture": {
      "src": "articles/pictures/bunki-read-n1-nobel-economics.webp",
      "alt": "A grey stone bank with a green copper dome above a wet street, cars and people in winter coats with umbrellas.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n1-nobel-economics-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "a2c63f4c0334d41b08bd57f9062813bd7e1bbec306744023b05da5f2ca03ccf8",
      "1534d521784ad3cf5db11c8c34d444f539a68d9d3ba742b34a1601f4c010b286"
    ]
  },
  {
    "id": "bunki-read-n2-sleep-memory",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-sleep-memory.webp",
      "alt": "A person asleep in a small room beside a desk with a lit lamp and an open book, snow outside the window.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-sleep-memory-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "e139ed969bbb725a73e3c43f24436cbddb500b92fc88e3b003c2abe65ba7dd7a",
      "9cbb67dac78ad0dd27fe84f4850ada6ebe507c97170586e5953803098b861418"
    ]
  },
  {
    "id": "bunki-read-n3-transistor-class",
    "picture": {
      "src": "articles/pictures/bunki-read-n3-transistor-class.webp",
      "alt": "An open red transistor radio, a ring magnifier lamp, soldering iron and tweezers, an old tube radio behind.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n3-transistor-class-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "ae632f66823b7011137292d83c322d2a7275b44386d3f971f03afa16c1680749",
      "f5fdeb0c35ec3e2f82490850299a6ce40f6b0f7a808a167a906c799157d911f2"
    ]
  },
  {
    "id": "bunki-read-n1-zazen-brainwaves",
    "picture": {
      "src": "articles/pictures/bunki-read-n1-zazen-brainwaves.webp",
      "alt": "A row of monks sit in meditation in a dim wooden hall, one lamp lit, the doors open to a night garden.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n1-zazen-brainwaves-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "5fae50ebc2eff53353c80e64dedf3f74056087095e337538187578186581cd9b",
      "41f687f7a38753cf5a25b652a1544119c726c6210274469c9ae5a7094a337a5c"
    ]
  },
  {
    "id": "bunki-read-n2-japan-us-chip-fab",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-japan-us-chip-fab.webp",
      "alt": "A large white factory under construction on farmland, with tall cranes, trucks and red maples in front.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-japan-us-chip-fab-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "f7abd227d47efa33ac584fbf827aea3dff72b4c82a12c7282697d7ea1fb0cd3a",
      "7c8170c572cd873ef2fef9d177dad6bb51af0633b34f1edb9d9b457c5c5ac1b6"
    ]
  },
  {
    "id": "bunki-read-n2-shoten-ganesha",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-shoten-ganesha.webp",
      "alt": "At a temple festival a girl in a yellow cap lifts one mitten high and puffs her cheeks, copying a thick column of steam that curls like an elephant's trunk above an iron cauldron of simmering radish; a woman in white lifts a slice into a bowl with chopsticks, radishes tied in pairs with straw lie piled at the left, and a grandmother sips with her eyes closed.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-shoten-ganesha-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "4316b7d016a19f468b5e842db1900eaff5983d811fbdc6b1ffa47f34d46c246c",
      "ea268d11f5242bdc2792aa594b40185cd1d42354a9314bab77d8f9abcc89e6d7"
    ]
  },
  {
    "id": "bunki-read-n2-icecube-nobel",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-icecube-nobel.webp",
      "alt": "A two-storey lab on stilts on a white ice plain under a green aurora, with a few small figures nearby.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-icecube-nobel-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "e2ce0e87784ab2eb4862961b616dc0ec4248f9d8ea45860a6fb4548eecf22e69",
      "5d822f0f0a4d3b3685fb0b20876f315194731dee2e310e5a7636ba8c05f4f9bc"
    ]
  },
  {
    "id": "aozora:058059-1",
    "picture": {
      "src": "articles/pictures/aozora-058059-1.webp",
      "alt": "A monk crouches at a mossy stone basin to wash his face with a dipper, a frosty garden beside the veranda.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/aozora-058059-1-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "ce5f5974eb417b947c88e3d2df02b9d654f622f14b636f43d8ada409992eeba3",
      "f26553c4c09a571bfa75fc09c107c73fcd28b591c33b580ff99c2637f12b64da"
    ]
  },
  {
    "id": "bunki-read-n3-rule-of-72",
    "picture": {
      "src": "articles/pictures/bunki-read-n3-rule-of-72.webp",
      "alt": "In a Venetian printing shop a friar with a sly half smile holds up a printed sheet bearing a large red 72 in a woodcut border and sets a coin on the tallest of five piles of gold coins, each twice the height of the last, on a red cloth; a pressman strains at the press behind him, printed sheets hang to dry, and a gondola passes the window.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n3-rule-of-72-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "07efaa4b1e075450cb976b703d3030cf1845ba60ee6647633e13088c9e40c6e8",
      "c9a7a1b7e6ace0605857535e204ee7f71c15c014063871f84b172eb9f346df42"
    ]
  },
  {
    "id": "global-voices:2026-08-03-65560",
    "picture": {
      "src": "articles/pictures/global-voices-2026-08-03-65560.webp",
      "alt": "A young forest guard, finger to her lips, looks out through a door held slightly open; on the grass outside in the dawn a tiger lies looking straight at her and another yawns behind it, with a rhinoceros in the mist and two langurs in a bare tree.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/global-voices-2026-08-03-65560-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "10c926e99b8696d7f620b1d84232f652bc8c4656c4175774059813c157c0efd1",
      "47b22e7338dd504bb09f8721c6451a2f7c1a432842e9e80601ee7f039ddefd5c"
    ]
  },
  {
    "id": "bunki-read-n1-kukai-sanskrit",
    "picture": {
      "src": "articles/pictures/bunki-read-n1-kukai-sanskrit.webp",
      "alt": "A young monk carrying scrolls crosses a moonlit temple courtyard, with a great pagoda and willows behind.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n1-kukai-sanskrit-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "8935c15d36c0b8f84d6d09a8a01a0695db92528c27e960d7081509292fd9546b",
      "f2bdf99ca948ddc6888c47db3ea70905233ee01b9c9c1d5359d8e0c3b7f17211"
    ]
  },
  {
    "id": "global-voices:2026-07-28-65374",
    "picture": {
      "src": "articles/pictures/global-voices-2026-07-28-65374.webp",
      "alt": "A hillside village of flat-roofed stone houses at dusk, one window glowing blue, a phone mast on the ridge.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/global-voices-2026-07-28-65374-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "17f1b0ee11a480e259cfb775da3cd9a8d861d7da080a9c881f626db7712ee91d",
      "4800ac20f03d8a9627e39116b255f4a3aaa4f2bf604031c998971e583e07c3cf"
    ]
  },
  {
    "id": "govonline:202403-entry-5920-column",
    "picture": {
      "src": "articles/pictures/govonline-202403-entry-5920-column.webp",
      "alt": "A grandmother at a low table, her face lit blue by a phone on which her grandson begs with folded hands, holds her name seal over a bank slip; behind her the real grandson, the same face, leans in at the door pointing at himself, snow on his hood.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/govonline-202403-entry-5920-column-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "8194165f2822b963d135f5038951270f1e5252776785525629453d79d044ae60",
      "14e6d7a9dfbb973caf62e08bbc1865690f831f63973824384a23fad3723aa1b1"
    ]
  },
  {
    "id": "mext:b_menu-hakusho-html-hpaa202601-1421221_00020-column2-3",
    "picture": {
      "src": "articles/pictures/mext-b-menu-hakusho-html-hpaa202601-1421221-00020-column2-3.webp",
      "alt": "In a small metal-spinning workshop an old craftsman smiles and lays his hand over the wrist of a white robot arm that presses a steel lever against a spinning bowl; the bowl mirrors his face and the robot's two lenses, and a young woman in a suit crouches to film them with a tablet.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/mext-b-menu-hakusho-html-hpaa202601-1421221-00020-column2-3-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "b6796e054298a31922c1383d32c4cc47ef6e7f3a70646576897eeaa9e988bbd4",
      "1345069988c9d9eaa055fc443c57077f5aa9f35cabb5157e8d389eea02ee68f3"
    ]
  },
  {
    "id": "aozora:004668-1",
    "picture": {
      "src": "articles/pictures/aozora-004668-1.webp",
      "alt": "Beside a stone carved with the words 此処より下に家を建てるな, a woman with a basket of kelp on her back presses a hand to her chest and looks down the hill to the beach, where a new house frame is going up among cherry blossom in the morning sun.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/aozora-004668-1-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "d1608ef6bfb62211e9409551c0335796c608dcc1255fe850cedb570468329df3",
      "daa26e7c6c6cfc3efdbff7691068d1d0daabbc5d376feae145f8583332e42c48"
    ]
  },
  {
    "id": "bunki-read-n2-carson-nobel",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-carson-nobel.webp",
      "alt": "A small boy in a red sweater with real crimson wings rolls his eyes upward, hugging a lunch box, while his kneeling mother smooths the feathers with both hands; the shadow of the screen door falls on the turquoise wall, and through the open kitchen door a yellow school bus waits.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-carson-nobel-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "5ac63426fc8ea69fc3b663fbb4cd1d795c973bd62cb09158f25d9c7c7823c3bb",
      "53fb29063031b8d28690f9392be0650d388e8c0b6d864f9523f32b002aa8624c"
    ]
  },
  {
    "id": "aozora:053224-1",
    "picture": {
      "src": "articles/pictures/aozora-053224-1.webp",
      "alt": "A steam train with lit windows crosses a snowy field at night, its lights reflected in the flooded rice paddy.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/aozora-053224-1-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "b946dfb655067cd2b1638d6f211aed6cb524b02ce47b3d44263fae7a1cb410a1",
      "b27795a5b9ac49ae506aa411a976dc42860a5486eb17c3b0cdc432498ebc791c"
    ]
  },
  {
    "id": "bunki-read-n2-imf-outlook",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-imf-outlook.webp",
      "alt": "From a small blue boat an old fisherman points, smiling, and a young one stares up at a gull sitting on a nest built in the anchor chain of a red and black tanker; a line of anchored tankers stretches to the mountains across turquoise water.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-imf-outlook-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "6dadd290a20c7220cf65ca3fca2a860497d35a589e96767dec4d41a3aa63e5e1",
      "0fc40c58c2342bd6e3d683f701316ada9033aa3a3e299b19b8a98b72742d2227"
    ]
  },
  {
    "id": "aozora:049966-2",
    "picture": {
      "src": "articles/pictures/aozora-049966-2.webp",
      "alt": "A girl with red-tied plaits points into her wide-open mouth to show a Japanese monk a sound; he sticks out his tongue, her mother, little brother and an old lama laugh out loud, a snow mountain fills the window, and a slate shows Tibetan letters.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/aozora-049966-2-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "9f13722fe3563ef67288e5716bd9cc933eb4319f897195c31fce24c24bf8f4b1",
      "a2008478c5708307cd992aa93be5d61a029c924586cfe7e51790954204166c96"
    ]
  },
  {
    "id": "bunki-read-n2-pillay-peace-nobel",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-pillay-peace-nobel.webp",
      "alt": "A red-brick palace with a tall clock tower behind a gate, autumn trees and umbrellas on a wet forecourt.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-pillay-peace-nobel-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "2a9b3f5ae50546ef3449761d871f9f3c31475756b9ef88ae883f6a151e70cb79",
      "8a69ee49db910ea78516ae5f66a87b61c6349573e78d9550105b8acdc30d8ba6"
    ]
  },
  {
    "id": "bunki-read-n1-suzuki-zen",
    "picture": {
      "src": "articles/pictures/bunki-read-n1-suzuki-zen.webp",
      "alt": "At a seminar table a small old man with large white eyebrows keeps speaking calmly while everyone else looks up at a silver propeller airliner passing low outside the window.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n1-suzuki-zen-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "8b5face02faddac76d29fd4e5b9d4808a769bc160d0529270225cf1d4cdddb43",
      "fe2ae86baf950ac8fcf4188c7e57800dc62f6f018d28cdce2eca73198eebda1c"
    ]
  },
  {
    "id": "bunki-read-n2-grit-checked",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-grit-checked.webp",
      "alt": "A new cadet in a sweat-soaked white T-shirt salutes, jaw clenched, nose sunburnt, as a cadet in a white cap and a red sash lifts his saluting arm at the wrist to correct it; other new cadets wait in line before grey stone barracks, and at the far gate a young man with a duffel bag walks away, looking back.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-grit-checked-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "a92fcc2b8d61dc4595f0530601099221d2919519527ea717630e507cd359587f",
      "7e587be469788fddaaeb5f062ba9a7d1424b02ca80de6ecfb9a513e57e33a799"
    ]
  },
  {
    "id": "bunki-read-n3-felt-prices",
    "picture": {
      "src": "articles/pictures/bunki-read-n3-felt-prices.webp",
      "alt": "Shoppers with baskets in a small lit supermarket seen from the rainy street, crates of cabbages and apples.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n3-felt-prices-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "fe31e1a25563cbddd1519693059e8e47197df429b9ffcc13d9e778caf0dc22c6",
      "fc8c90b67940a056f9c031684c11598bd22bccc51743594eefe47e4b1e5c4b4b"
    ]
  },
  {
    "id": "bunki-read-n2-hofstadter-law",
    "picture": {
      "src": "articles/pictures/bunki-read-n2-hofstadter-law.webp",
      "alt": "A chessboard mid-game beside an old computer terminal and a coffee cup, grey dawn light in the window.",
      "w": 1200,
      "h": 800,
      "srcSmall": "articles/pictures/bunki-read-n2-hofstadter-law-600.webp",
      "wSmall": 600
    },
    "hashes": [
      "0e15519fe761c6192c4d6b1ef96c376c8c919542c217a80cb4d503aafc831898",
      "13b2d62268e2d45dcc960bc297085480b016a412bc8de87de86618e42c7f7f35"
    ]
  }
]);
function shelf40SourceProof() {
  const index = JSON.parse(readFileSync(resolve(site, 'data/articles/index.json'), 'utf8'));
  assert.equal(index.articles.length, 156, 'The complete curated index remains156 rows');
  assert.equal(index.articles.filter((row) => row.picture?.src).length, 156, 'All156 rows carry real picture metadata');
  assert.equal(new Set(SHELF40.map((row) => row.id)).size, 40);
  for (const expected of SHELF40) {
    const found = index.articles.filter((row) => row.id === expected.id);
    assert.equal(found.length, 1, `Admitted article missing/duplicated: ${expected.id}`);
    assert.deepEqual(found[0].picture, expected.picture, `Admitted picture metadata drift: ${expected.id}`);
    for (const [i, key] of ['src', 'srcSmall'].entries()) {
      const bytes = readFileSync(resolve(site, 'data', expected.picture[key]));
      assert.equal(createHash('sha256').update(bytes).digest('hex'), expected.hashes[i], `Admitted bytes drift: ${expected.id}/${key}`);
    }
  }
  return { ids: SHELF40.map((row) => row.id), images: SHELF40.length * 2 };
}
// Shelf40: fault data belongs only to an isolated verifier response, never the artifact.
const SHELF_FALLBACK_ID = 'bunki-read-n2-shima-4004';
function shelfFallbackIndex(index, mode) {
  assert(['missing', 'failed', 'no-band'].includes(mode), 'Unknown shelf fallback fixture');
  const copy = structuredClone(index);
  const rows = copy.articles.filter((row) => row.id === SHELF_FALLBACK_ID);
  assert.equal(rows.length, 1, 'The exact fallback article must exist once');
  const row = rows[0];
  assert.equal(row.heroKanji, '算', 'The fallback has a real attested key kanji');
  assert(row.picture?.src && row.picture?.srcSmall, 'Both real responsive resources must exist');
  if (mode !== 'failed') delete row.picture;
  if (mode === 'no-band') delete row.heroKanji;
  return copy;
}
async function installShelfFallback(page, mode) {
  const original = JSON.parse(readFileSync(resolve(site, 'data/articles/index.json'), 'utf8'));
  const picture = original.articles.find((row) => row.id === SHELF_FALLBACK_ID)?.picture;
  const data = shelfFallbackIndex(original, mode);
  const urls = ['src', 'srcSmall'].map((key) => `/data/${picture[key]}`);
  const aborted = [], failed = [];
  const indexRoute = (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  const imageRoute = (route) => {
    const path = new URL(route.request().url()).pathname;
    if (urls.includes(path)) { aborted.push(path); return route.abort('failed'); }
    return route.fallback();
  };
  const recordFailure = (request) => {
    const path = new URL(request.url()).pathname;
    if (urls.includes(path)) failed.push({ path, error: request.failure()?.errorText || null });
  };
  const dispose = async () => {
    const failures = [];
    const cleanup = [() => page.unroute('**/data/articles/index.json', indexRoute)];
    if (mode === 'failed') cleanup.push(
      () => page.unroute('**/data/articles/pictures/*', imageRoute),
      () => page.off('requestfailed', recordFailure));
    for (const retire of cleanup) {
      try { await retire(); } catch (error) { failures.push(error); }
    }
    if (failures.length) throw new AggregateError(failures, 'Shelf fixture cleanup did not complete');
  };
  try {
    await page.route('**/data/articles/index.json', indexRoute);
    if (mode === 'failed') {
      page.on('requestfailed', recordFailure);
      await page.route('**/data/articles/pictures/*', imageRoute);
    }
  } catch (error) {
    try { await dispose(); }
    catch (cleanupError) { throw new AggregateError([error, cleanupError], 'Shelf fixture setup and cleanup failed'); }
    throw error;
  }
  return { id: SHELF_FALLBACK_ID, mode, urls, aborted, failed,
    responseSHA256: createHash('sha256').update(JSON.stringify(data)).digest('hex'), dispose };
}
async function shelfFallbackObservation(page, fixture, expectedFailedPath, originalBox) {
  const card = page.locator(`#shelf-body [data-passage="${fixture.id}"].story-card`).first();
  await card.scrollIntoViewIfNeeded();
  await card.locator('img.story-img').evaluateAll((images) => { for (const img of images) img.loading = 'eager'; });
  await page.waitForFunction(({ id, mode }) => {
    const card = document.querySelector(`#shelf-body [data-passage="${id}"].story-card`);
    return !!card && (mode === 'no-band' ? !card.querySelector('.story-picture')
      : !card.querySelector('.story-img') && !!card.querySelector('.story-picture.is-kanji .story-hero-kanji'));
  }, { id: fixture.id, mode: fixture.mode });
  const observed = await card.evaluate((node) => {
    const bands = node.querySelectorAll('.story-picture'), band = bands[0], glyph = band?.querySelector('.story-hero-kanji');
    const box = band?.getBoundingClientRect();
    return { bands: bands.length, images: node.querySelectorAll('.story-img').length,
      glyph: glyph?.textContent || '', text: band?.textContent.trim() || '',
      size: glyph ? parseFloat(getComputedStyle(glyph).fontSize) : 0,
      width: box?.width || 0, height: box?.height || 0,
      placeholder: !!node.querySelector('.is-placeholder, .story-picture-word') };
  });
  assert.equal(observed.images, 0, 'No failed or absent image may stand over the fallback');
  assert.equal(observed.placeholder, false, 'No category placeholder');
  if (fixture.mode === 'no-band') assert.equal(observed.bands, 0, 'No picture and no kanji means no band');
  else {
    assert.equal(observed.bands, 1, 'Exactly one genuine fallback band');
    assert.equal(observed.glyph, '算'); assert.equal(observed.text, '算');
    assert(observed.size >= observed.height / 3, 'Key kanji occupies at least a third of the band');
    assert(Math.abs(observed.width / observed.height - 1.5) <= .02, 'Fallback preserves the3:2 slot');
    if (originalBox) assert(Math.abs(observed.width - originalBox.width) <= 1 && Math.abs(observed.height - originalBox.height) <= 1, 'Fallback preserves the loaded-picture box');
  }
  if (fixture.mode === 'failed') {
    assert(expectedFailedPath && fixture.urls.includes(expectedFailedPath), 'Expected resource must be one of the original src/srcSmall');
    assert(fixture.aborted.includes(expectedFailedPath), `Responsive request not aborted: ${expectedFailedPath}`);
    assert(fixture.failed.some((row) => row.path === expectedFailedPath && row.error), `No actual transport failure: ${expectedFailedPath}`);
  }
  return { mode: fixture.mode, id: fixture.id, responseSHA256: fixture.responseSHA256,
    expectedFailedPath, armedFailures: fixture.mode === 'failed' ? fixture.urls : [],
    aborted: [...fixture.aborted], failed: [...fixture.failed], ...observed };
}

async function open(page, search = '') {
  await page.goto(`${host.origin}/?entry=shelf&ui=bi${search}`);
  await g6Wait(page, 'app-ready', () => document.body.dataset.ready === '1');
  await page.waitForTimeout(400);
}
/** Safari's engine calls a fetch that a navigation cuts short a page error. A walk that leaves a page lets it finish. */
async function wireQuiet(page) {
  for (let still = 0, waited = 0; still < 3 && waited < 100; waited += 1) {
    still = page.__onTheWire.size ? 0 : still + 1;
    await page.waitForTimeout(100);
  }
}
async function openArticle(page, id, search = '') {
  await open(page, search);
  await page.evaluate((pid) => document.querySelector(`#shelf-body [data-passage="${pid}"] .shelf-open`).click(), id);
  await g6Wait(page, 'article-reader-ready', () => document.body.dataset.view === 'reader' && document.querySelector('#reader .tok'));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
}

/** Glyph gaps between adjacent tokens, measured on base text (never inside <rt>). */
const measureGaps = (count) => {
  const reader = document.querySelector('#reader');
  const stray = [...reader.querySelectorAll('*')].concat(reader)
    .flatMap((node) => [...node.childNodes])
    .filter((node) => node.nodeType === 3 && !node.textContent.trim() && !node.parentElement.closest('rt'))
    .filter((node) => node.parentElement === reader || node.parentElement.classList.contains('token-door') || node.parentElement.classList.contains('bunsetsu'));
  // Two measures, because engines disagree about ruby: WebKit reports the base glyphs where they
  // sit, Chromium reports a base text box already widened to its reading. So besides the glyph
  // gap between tokens, each word's box is compared with the same base text set plain in the
  // reader's own font: any excess is air the reading pried into the line.
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;left:0;top:0;padding:0;margin:0;border:0';
  reader.append(probe);
  const boxes = [];
  for (const tok of [...reader.querySelectorAll('.tok')].slice(0, count)) {
    const word = tok.querySelector('.tok-word') || tok;
    const walker = document.createTreeWalker(word, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement.closest('rt, .tok-en') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const rects = [];
    let base = '';
    while (walker.nextNode()) {
      base += walker.currentNode.textContent;
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      rects.push(...[...range.getClientRects()].filter((r) => r.width > 0));
    }
    if (!rects.length) continue;
    probe.textContent = base;
    // Native prose may wrap within one token. Its union spans the empty
    // distance between line ends; only the actual fragment widths carry ink.
    const excess = [...word.getClientRects()].reduce((sum, rect) => sum + rect.width, 0) - probe.getBoundingClientRect().width;
    boxes.push({ text: base, index: Number(tok.dataset.index), first: rects[0], last: rects.at(-1), excess });
  }
  probe.remove();
  let worst = { gap: 0 };
  for (let i = 1; i < boxes.length; i += 1) {
    const a = boxes[i - 1], b = boxes[i];
    if (a.excess > worst.gap) worst = { gap: Math.round(a.excess * 100) / 100, pair: `${a.text} (box wider than its text)`, at: a.index };
    if (Math.abs(a.last.top - b.first.top) > 3 || b.first.left < a.last.left) continue; // a line break
    const gap = b.first.left - a.last.right;
    if (gap > worst.gap) worst = { gap: Math.round(gap * 100) / 100, pair: `${a.text}|${b.text}`, at: a.index };
  }
  return { tokens: boxes.length, worst, strayWhitespace: stray.length };
};

/** The rendered base glyphs, rather than wrapper names, establish Japanese line-breaking behavior. */
const measureJapaneseBreaks = (selector) => {
  const node = document.querySelector(selector);
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => n.parentElement.closest('rt, .tok-en') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const glyphs = [];
  let text = '';
  while (walker.nextNode()) {
    const current = walker.currentNode;
    text += current.textContent;
    let offset = 0;
    for (const char of current.textContent) {
      const range = document.createRange();
      range.setStart(current, offset); offset += char.length; range.setEnd(current, offset);
      const rect = [...range.getClientRects()].find((box) => box.width > 0 && box.height > 0);
      if (rect && !/\s/u.test(char)) glyphs.push({ char, y: rect.top + rect.height / 2 });
    }
  }
  const opening = /[「『（〈《〔［｛]/u, closing = /[、。，．！？」』）〉》〕］｝]/u;
  const violations = [];
  let openings = 0, closings = 0;
  for (let i = 0; i < glyphs.length; i += 1) {
    const here = glyphs[i];
    const neighbor = opening.test(here.char) ? glyphs[i + 1] : closing.test(here.char) ? glyphs[i - 1] : null;
    if (opening.test(here.char)) openings += 1;
    if (closing.test(here.char)) closings += 1;
    if (neighbor && Math.abs(here.y - neighbor.y) > 3) violations.push({ mark: here.char, neighbor: neighbor.char, gap: +Math.abs(here.y - neighbor.y).toFixed(1) });
  }
  const splitWords = [...node.querySelectorAll('.japanese-lookup-word')].flatMap((word) => {
    const range = document.createRange(); range.selectNodeContents(word);
    const centers = [...range.getClientRects()].filter((box) => box.width > 0 && box.height > 0).map((box) => box.top + box.height / 2);
    return centers.length && Math.max(...centers) - Math.min(...centers) > 3 ? [word.textContent] : [];
  });
  return { text, glyphs: glyphs.length, openings, closings, violations, splitWords };
};

/** Read the actual cascade and named keyframes, including pseudo-elements, with motion enabled. */
const measureReaderMotion = () => {
  const allowed = new Set(['transform', 'opacity']);
  const definitions = new Map();
  const collect = (rules) => {
    for (const rule of rules) {
      if (rule.type === CSSRule.KEYFRAMES_RULE) definitions.set(rule.name, [...rule.cssRules].flatMap((frame) => [...frame.style]));
      else if (rule.cssRules) collect(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) collect(sheet.cssRules);
  const seconds = (value) => parseFloat(value) * (value.trim().endsWith('ms') ? 0.001 : 1);
  const violations = [];
  let transitions = 0, animations = 0;
  const nodes = [...document.querySelectorAll('#app, #app *, #mini, #mini *, #seal-strip, #seal-strip *, #reader-toast, #reader-toast *, #vocabulary-list-popover, #vocabulary-list-popover *')];
  const groups = { topBar: '#app > .chrome button', tabBar: '#primary-tabs .primary-tab', titleCard: '.reader-card button, .reader-card summary',
    bookmark: '#reader-place-save', playBar: '.listen-row', words: '#reader .tok[data-prose-label]', finished: '#read-fin', settings: '.dials .seg button',
    menu: '#seal-strip', popup: '#mini button', toast: '#reader-toast', listAdd: '#vocabulary-list-create' };
  const covered = Object.fromEntries(Object.entries(groups).map(([group, selector]) => [group, nodes.filter((node) => node.matches(selector)).length]));
  for (const node of nodes) for (const pseudo of [null, '::before', '::after']) {
    const style = getComputedStyle(node, pseudo);
    const name = `${node.id || node.className}${pseudo || ''}`;
    const durations = style.transitionDuration.split(',').map(seconds);
    style.transitionProperty.split(',').map((value) => value.trim()).forEach((property, i) => {
      if (property !== 'none' && durations[i % durations.length] > 0) {
        transitions += 1;
        if (!allowed.has(property)) violations.push({ name, kind: 'transition', property });
      }
    });
    const animationDurations = style.animationDuration.split(',').map(seconds);
    style.animationName.split(',').map((value) => value.trim()).forEach((animation, i) => {
      if (animation === 'none' || !(animationDurations[i % animationDurations.length] > 0)) return;
      animations += 1;
      const properties = definitions.get(animation);
      if (!properties) violations.push({ name, kind: 'animation', animation, property: 'missing keyframes' });
      for (const property of new Set(properties || [])) if (!allowed.has(property)) violations.push({ name, kind: 'animation', animation, property });
    });
  }
  return { nodes: nodes.length, transitions, animations, violations, covered };
};

/** WCAG contrast of a node's text against the first opaque background behind it. */
const contrastOf = (selector) => {
  const node = document.querySelector(selector);
  if (!node) return null;
  const parse = (value) => {
    const srgb = value.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/u);
    if (srgb) return { rgb: [srgb[1], srgb[2], srgb[3]].map((v) => Number(v) * 255), a: srgb[4] === undefined ? 1 : Number(srgb[4]) };
    const rgb = value.match(/rgba?\(([^)]+)\)/u);
    if (!rgb) {
      // Depth mixes inks in OKLab. Ask this engine to convert its computed
      // colour to sRGB, failing closed if the canvas rejects the value.
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.fillStyle = '#000';
      ctx.fillStyle = value;
      const parsed = ctx.fillStyle;
      ctx.fillStyle = '#fff';
      ctx.fillStyle = value;
      if (parsed !== ctx.fillStyle) throw new Error(`Unsupported colour ${value} on ${selector}`);
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return { rgb: [r, g, b], a: a / 255 };
    }
    const parts = rgb[1].split(/[\s,/]+/u).filter(Boolean).map(Number);
    return { rgb: parts.slice(0, 3), a: parts.length > 3 ? parts[3] : 1 };
  };
  const lum = (rgb) => {
    const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  let bg = null;
  for (let el = node; el && !bg; el = el.parentElement) {
    const c = parse(getComputedStyle(el).backgroundColor);
    if (c && c.a > 0.95) bg = c;
  }
  bg ||= { rgb: [255, 255, 255], a: 1 };
  const fg = parse(getComputedStyle(node).color);
  const mixed = fg.rgb.map((v, i) => v * fg.a + bg.rgb[i] * (1 - fg.a));
  const [l1, l2] = [lum(mixed), lum(bg.rgb)];
  return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
};

async function focusToken(page, index) {
  const tok = page.locator(`#reader .tok[data-index="${index}"]`);
  const at = await tok.evaluate((node) => [...node.closest('[data-prose-roving]').querySelectorAll('.tok[data-para]')].indexOf(node));
  assert(at >= 0, `token ${index} has no paragraph rover`);
  await tok.locator('xpath=ancestor::*[@data-prose-roving][1]').focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < at; i++) await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.index), String(index), 'paragraph rover selected the wrong word');
}

/** Ladder (John, 10-19, a spec change): a word's box by its own ladder — its reading where that is not up, then its English
 * under it, then the box — each press only once the rung before it is seen, never a blind extra. Whether the box came. */
async function climbToBox(page, locator, press = () => locator.click()) {
  const node = await locator.elementHandle();
  try {
    let last = await locator.getAttribute('data-ladder-rung');
    for (let step = 0; step < 3 && !(await page.locator('#mini').count()); step += 1) {
      await press();
      last = await page.waitForFunction(([n, was]) => (document.getElementById('mini') ? 'stage'
        : ['reading', 'gloss'].includes(n?.dataset.ladderRung) && n.dataset.ladderRung !== was ? n.dataset.ladderRung : null),
      [node, last], { timeout: 10000 }).then((handle) => handle.jsonValue(), () => null);
      if (!last) break;
    }
  } finally { await node?.dispose(); }
  return (await page.locator('#mini').count()) > 0;
}
/** G6 records dispatches and predicates without introducing a wait or retry. Event capture runs
 * synchronously at the physical tap, so a rising target is observed where it was actually hit. */
const g6Phase = (page, phase, predicate = null) => {
  if (page.__g6) Object.assign(page.__g6, { phase, predicate });
};
const g6Wait = (page, phase, predicate, arg, options) => {
  g6Phase(page, phase, predicate.toString());
  return page.waitForFunction(predicate, arg, options);
};
const g6Tap = async (page, selector, point, invoke) => {
  if (!page.__g6) return invoke();
  const tap = { sequence: page.__g6.taps.length + 1, phase: page.__g6.phase, token: page.__g6.token,
    selector, intendedCoordinates: point, coordinateSource: point ? 'explicit physical point' : 'locator resolves physical point',
    startedAt: Date.now() };
  page.__g6.taps.push(tap);
  try { return await invoke(); } finally { tap.finishedAt = Date.now(); }
};
async function installG6Observability(page) {
  page.__g6 = { phase: 'open-article', predicate: null, token: null, taps: [] };
  await page.addInitScript(({ control }) => {
    const describe = (node) => node instanceof Element ? { tag: node.tagName, id: node.id || null,
      classes: node.getAttribute('class'), tokenIndex: node.closest('.tok[data-index]')?.dataset.index ?? null } : null;
    const evidence = { taps: [], sentenceDoorClicks: 0, controlApplications: 0, blocked: [] };
    window.__readerShelfG6Evidence = evidence;
    for (const type of ['pointerdown', 'pointerup', 'click']) window.addEventListener(type, (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const door = target?.closest('#mini #mini-sentence-open');
      if (type === 'click' && door) evidence.sentenceDoorClicks += 1;
      const blocked = Boolean(control && type === 'click' && door && evidence.sentenceDoorClicks === 4);
      const token = target?.closest('.tok[data-index]');
      const mini = document.getElementById('mini');
      const row = { type, at: Date.now(), coordinates: { x: event.clientX, y: event.clientY },
        actualTarget: describe(target), sentenceDoor: describe(door), hitTarget: describe(document.elementFromPoint(event.clientX, event.clientY)),
        token: token ? { index: token.dataset.index, rung: token.dataset.ladderRung ?? null } : null,
        view: document.body?.dataset.view ?? null, focus: describe(document.activeElement),
        scroll: { x: scrollX, y: scrollY }, viewport: { width: innerWidth, height: innerHeight },
        popup: mini ? { word: mini.querySelector('.mini-word')?.textContent ?? null,
          sentence: mini.querySelector('.mini-sentence-pane')?.hidden === false } : null,
        isTrusted: event.isTrusted, blocked };
      evidence.taps.push(row);
      if (blocked) {
        evidence.controlApplications += 1;
        evidence.blocked.push(row);
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
  }, { control: g6SentenceDoorControl });
}
function g6ControlOutcome(error, diagnostics) {
  const events = diagnostics?.observed.events;
  return { applications: events?.controlApplications ?? 0,
    killed: diagnostics?.phase === 'rising-sentence-pane' &&
      diagnostics?.predicate === String(() => document.querySelector('#mini .mini-sentence-pane')?.hidden === false) &&
      /Timeout/u.test(String(error.message || error)) && events?.controlApplications === 1 &&
      diagnostics?.observed.popup?.sentence === false && events?.blocked.length === 1 &&
      events?.blocked[0].sentenceDoor?.id === 'mini-sentence-open' };
}
async function g6Diagnostics(page) {
  const state = page.__g6;
  if (!state) return undefined;
  const observed = await page.evaluate((index) => {
    const describe = (node) => node instanceof Element ? { tag: node.tagName, id: node.id || null,
      classes: node.getAttribute('class'), tokenIndex: node.closest('.tok[data-index]')?.dataset.index ?? null } : null;
    const token = index === null ? null : document.querySelector(`#reader .tok[data-index="${index}"]`);
    const mini = document.getElementById('mini'), box = mini?.getBoundingClientRect();
    return { token: token ? { index: token.dataset.index, rung: token.dataset.ladderRung ?? null,
      text: token.textContent } : null, view: document.body?.dataset.view ?? null,
      focus: describe(document.activeElement), scroll: { x: scrollX, y: scrollY },
      viewport: { width: innerWidth, height: innerHeight }, popup: mini ? {
        word: mini.querySelector('.mini-word')?.textContent ?? null,
        sentence: mini.querySelector('.mini-sentence-pane')?.hidden === false,
        rect: { x: box.x, y: box.y, width: box.width, height: box.height } } : null,
      events: window.__readerShelfG6Evidence ?? null };
  }, state.token).catch(error => ({ collectionError: String(error.message || error) }));
  const taps = state.taps.map(tap => {
    const events = observed.events?.taps.filter(event => event.at >= tap.startedAt && event.at <= (tap.finishedAt ?? Infinity)) ?? [];
    const down = events.find(event => event.type === 'pointerdown');
    return { ...tap, intendedCoordinates: tap.intendedCoordinates ?? down?.coordinates ?? null, events };
  });
  return { phase: state.phase, predicate: state.predicate, selectedToken: state.token, taps, observed };
}

async function tapToken(page, index, { scroll = true } = {}) {
  if (page.__g6) page.__g6.token = index;
  g6Phase(page, `token-${index}-first-tap`);
  const tok = page.locator(`#reader .tok[data-index="${index}"]`);
  if (scroll) await tok.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  const box = await tok.evaluate((node) => { const r = node.getClientRects()[0]; return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await g6Tap(page, `#reader .tok[data-index="${index}"]`, box, () => page.mouse.click(box.x, box.y));
  // Lookup-only words may still be resolving their dictionary index after
  // 250 ms. Observe this activation on the exact node; never add a retry tap.
  const activated = await tok.elementHandle();
  try {
    await g6Wait(page, `token-${index}-activated`, (node) => node?.isConnected &&
      (node.dataset.ladderRung === 'reading' || node.dataset.ladderRung === 'gloss' ||
        (node.dataset.ladderRung === 'stage' && !!document.querySelector('#mini'))), activated, { timeout: 5000 });
  } finally { await activated?.dispose(); }
  if (!await page.locator('#mini').count()) {
    const revealed = await tok.evaluate((node) => node.dataset.ladderRung === 'reading' || node.dataset.ladderRung === 'gloss');
    assert(revealed, `token ${index}: first activation produced neither the reading rung, the English rung nor a stage`);
    // Ladder (John, 10-19): after the reading comes the English under the word, then the stage — each click only once the
    // rung before it is seen, never a blind retry
    if (await tok.evaluate((node) => node.dataset.ladderRung === 'reading')) {
      g6Phase(page, `token-${index}-reading-to-gloss-tap`);
      await g6Tap(page, `#reader .tok[data-index="${index}"]`, null, () => tok.click());
      await g6Wait(page, `token-${index}-gloss-or-popup`, (node) => node?.isConnected && (node.dataset.ladderRung === 'gloss' || !!document.querySelector('#mini')),
        await tok.elementHandle(), { timeout: 5000 });
    }
    if (!await page.locator('#mini').count()) {
      assert(await tok.evaluate((node) => node.dataset.ladderRung === 'gloss'), `token ${index}: the English rung did not follow the reading`);
      g6Phase(page, `token-${index}-gloss-to-popup-tap`);
      await g6Tap(page, `#reader .tok[data-index="${index}"]`, null, () => tok.click());
    }
    g6Phase(page, `token-${index}-popup-visible`, 'waitForSelector("#mini")');
    await page.waitForSelector('#mini');
    await page.waitForTimeout(250);
  }
}

/** Ladder · a tap where the control stands on the glass, once it holds still (two frames alike): a finger's tap, which never
 * scrolls the page to its target first. */
async function tapWhereItStands(page, selector) {
  g6Phase(page, `tap-target-visible:${selector}`, `locator(${JSON.stringify(selector)}).waitFor()`);
  await page.locator(selector).waitFor();
  g6Phase(page, `tap-target-still:${selector}`, 'two consecutive animation-frame bounding rects are identical');
  const at = await page.locator(selector).evaluate((node) => new Promise((done) => {
    let last = null;
    const tick = () => { const r = node.getBoundingClientRect(), now = `${r.x}|${r.y}|${r.width}|${r.height}`;
      if (now === last) done({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); else { last = now; requestAnimationFrame(tick); } };
    requestAnimationFrame(tick);
  }));
  g6Phase(page, `physical-tap:${selector}`);
  await g6Tap(page, selector, at, () => page.mouse.click(at.x, at.y));
}

async function reachSentenceButton(page, selector) {
  const measure = () => page.locator(selector).evaluate(buttonMetrics);
  await settleSentence(page);
  let metrics = await measure();
  if (!metrics.onScreen && metrics.flow === 'document' && !metrics.verticallyVisible) {
    await page.mouse.move(metrics.x, (metrics.readingTop + metrics.readingBottom) / 2);
    await page.mouse.wheel(0, metrics.shift);
    const before = metrics.scrollY;
    await page.waitForFunction(scrollYBefore => scrollY !== scrollYBefore, before, { timeout: 4000 });
    await settleSentence(page);
    metrics = await measure();
  }
  assert(metrics.onScreen, selector + ' is not wholly visible and hittable: ' + JSON.stringify(metrics));
  return metrics;
}

function buttonMetrics(button) {
  const overlay = selector => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return null;
    if (style.position !== 'fixed' && style.position !== 'sticky') return null;
    const rect = el.getBoundingClientRect();
    return rect.width || rect.height ? rect : null;
  };

  let readingTop = 0;
  for (const selector of ['#app > .chrome', '#app > .scale-thread']) {
    const rect = overlay(selector);
    if (rect) readingTop = Math.max(readingTop, rect.bottom);
  }
  let readingBottom = innerHeight;
  for (const selector of ['#primary-tabs', '.listen-row', '#layers-mark']) {
    const rect = overlay(selector);
    if (rect) readingBottom = Math.min(readingBottom, rect.top);
  }

  const rect = button.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const mini = document.querySelector('#mini');
  const flow = mini && mini.dataset.flow;
  const verticallyVisible = rect.top >= readingTop && rect.bottom <= readingBottom;
  const hit = document.elementFromPoint(x, y);
  const onScreen = rect.width > 0 && rect.height > 0 && verticallyVisible &&
    rect.left >= 0 && rect.right <= innerWidth &&
    !!hit && button.contains(hit);

  return {
    x, y, scrollY, flow, onScreen,
    shift: verticallyVisible ? 0 : y - (readingTop + readingBottom) / 2,
    verticallyVisible, readingTop, readingBottom,
  };
}

// The English underneath can move Practice after its first paint. Wait for the actual
// room to finish placing it, without relying on Playwright to scroll the button.
async function settleSentence(page) {
  await page.waitForFunction(() => document.querySelector('#mini .reader-context-en[lang="en"]:not([hidden])')?.textContent.trim(), null, { timeout: 10000 });
  await page.locator('#mini').evaluate(async card => {
    let last, stable = 0;
    for (let i = 0; i < 180; i++) {
      await new Promise(requestAnimationFrame);
      const { x, y, height } = card.getBoundingClientRect();
      const now = [scrollY, x, y, height].join(',');
      stable = last === now ? stable + 1 : 0;
      if (stable >= 6) return;
      last = now;
    }
    throw Error('the sentence never settled');
  });
}

// The first base glyph is the reader's place. Ruby and the English rung
// change the bounding box around it without moving the glyph itself.
async function readingPlace(page, index) {
  return page.locator('#reader .tok[data-index="' + index + '"]').evaluate(token => {
    const walk = document.createTreeWalker(token.querySelector('.tok-word') || token, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const text = walk.currentNode, start = text.data.search(/\S/u);
      if (start < 0 || text.parentElement.closest('rt,rp,.tok-en,[aria-hidden=true]')) continue;
      const range = new Range();
      range.setStart(text, start);
      range.setEnd(text, start + String.fromCodePoint(text.data.codePointAt(start)).length);
      const r = range.getBoundingClientRect();
      if (r.width && r.height) return { glyph: range.toString(), y: r.top, scrollY };
    }
    throw Error('the tapped base character is missing');
  });
}

// A long sentence unfolds below the word, in the document (6d622043a).
// The card must show the headword and a complete first line above the dock,
// which can cover text even where elementFromPoint would pass through it.
async function openingLine(page) {
  const bounds = await page.locator('#mini-sentence-back').evaluate(buttonMetrics);
  return page.locator('#mini').evaluate((mini, { readingTop, readingBottom }) => {
    const line = mini.querySelector('.mini-sentence-full'), title = mini.querySelector('.mini-word');
    // the headword as it is printed; the press area round it reaches a few px further, under the bar's edge
    const letters = [];
    const inTitle = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    while (inTitle.nextNode()) {
      const range = new Range();
      range.selectNodeContents(inTitle.currentNode);
      if (inTitle.currentNode.data.trim()) letters.push(...[...range.getClientRects()].filter(r => r.width && r.height));
    }
    const edge = (side, pick) => (letters.length ? pick(...letters.map(r => r[side])) : 0);
    const word = { left: edge('left', Math.min), right: edge('right', Math.max), top: edge('top', Math.min), bottom: edge('bottom', Math.max) };
    word.width = word.right - word.left; word.height = word.bottom - word.top;
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    const fragments = [];
    while (walker.nextNode()) {
      const range = new Range();
      range.selectNodeContents(walker.currentNode);
      for (const r of range.getClientRects()) {
        if (r.width && r.height && (!fragments.length || Math.abs(r.top - fragments[0].top) < r.height / 2)) fragments.push(r);
      }
    }
    const top = Math.min(...fragments.map(r => r.top)), bottom = Math.max(...fragments.map(r => r.bottom));
    const half = Math.max(0, (parseFloat(getComputedStyle(line).lineHeight) - (bottom - top)) / 2) || 0;
    const fits = r => r.left >= 0 && r.right <= innerWidth && r.height > 0 && r.width > 0;
    return { text: title.textContent, marked: line.querySelector('mark')?.textContent,
      firstBottom: bottom + half, readingBottom, height: mini.getBoundingClientRect().height,
      shown: fits(word) && word.top >= readingTop && word.bottom <= readingBottom && fragments.length > 0 &&
        fragments.every(fits) && top - half >= readingTop && bottom + half <= readingBottom };
  }, bounds);
}

/** The popup's painted box and which of its views is open. */
const popupSeat = (page) => page.locator('#mini').evaluate((node) => {
  const r = node.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, flow: node.dataset.flow, word: node.querySelector('.mini-word')?.textContent ?? null,
    sentence: node.querySelector('.mini-sentence-pane')?.hidden === false, scrollY };
});

/** The focused control, and whether it lies wholly inside the popup's painted box. */
const popupFocus = (page) => page.evaluate(() => {
  const mini = document.querySelector('#mini'), active = document.activeElement;
  if (!mini || !active) return { id: active?.id ?? null, inside: false, shown: false, scrollY };
  const r = active.getBoundingClientRect(), m = mini.getBoundingClientRect();
  return { id: active.id, inside: mini.contains(active), scrollY,
    shown: r.height > 0 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1 && r.left >= m.left - 1 && r.right <= m.right + 1 };
});

try {
  for (const engine of engines) {
    const browser = await { chromium, webkit }[engine].launch({ headless: true });
    browserVersions[engine] = browser.version();
    console.log(`${engine} ${browserVersions[engine]}`);
    const context = async (viewport, init, { demo = false } = {}) => {
      const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
      await silenceBrowserAudio(ctx);
      if (!demo) await ctx.addInitScript((key) => localStorage.setItem(key, '1'), DEMO_KEY);
      if (init) await ctx.addInitScript(init);
      await ctx.route('**/*', (route) => (new URL(route.request().url()).origin === host.origin ? route.continue() : route.abort()));
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      return { ctx, page };
    };
    const run = async (name, viewport, body, init, options) => {
      assert(selectedDesign.cases.includes(name) || selectedDesign.diagnostic, `Undeclared design case ${name}`);
      if (!selectedDesign.cases.includes(name)) return;
      const { ctx, page } = await context(viewport, init, options);
      const pageErrors = [], pageErrorDetails = [], networkEvents = [];
      const traceRequest = (event, request) => {
        if (/\/dict-v2\//u.test(request.url())) networkEvents.push({ event, phase: page.__verifierPhase || 'walk', url: request.url(), failure: request.failure()?.errorText || null });
      };
      // what this page still has on the wire (wireQuiet)
      page.__onTheWire = new Set();
      page.on('request', (request) => page.__onTheWire.add(request));
      for (const end of ['requestfinished', 'requestfailed']) page.on(end, (request) => page.__onTheWire.delete(request));
      page.on('request', (request) => traceRequest('request', request));
      page.on('requestfinished', (request) => traceRequest('finished', request));
      page.on('requestfailed', (request) => traceRequest('failed', request));
      page.on('pageerror', (error) => { pageErrors.push(error.message); pageErrorDetails.push({ phase: page.__verifierPhase || 'walk', message: error.message }); });
      try {
        const observations = await body(page);
        assert.deepEqual(pageErrors, [], 'unfiltered browser page errors');
        results.push({ engine, name, passed: true, observations });
        console.log(`PASS ${engine}/${name} ${JSON.stringify(observations)}`);
      } catch (error) {
        // Collect before a screenshot disables animations or changes the state being diagnosed.
        const diagnostics = await g6Diagnostics(page);
        const controlOutcome = g6SentenceDoorControl ? g6ControlOutcome(error, diagnostics) : undefined;
        const screenshot = resolve(evidence, `${engine}-${name}.png`);
        await page.screenshot({ path: screenshot, animations: 'disabled' }).catch(() => {});
        results.push({ engine, name, passed: false, error: String(error.message || error), pageErrorDetails, networkEvents,
          ...(diagnostics ? { diagnostics, stack: error.stack ?? null } : {}), ...(controlOutcome ? { controlOutcome } : {}), screenshot });
        console.log(`FAIL ${engine}/${name}: ${String(error.message || error).split('\n')[0]}`);
      } finally { await ctx.close(); }
    };

    for (const [label, viewport] of [['1368', DESK], ['390', PHONE]]) {
      await run(`R1-flush-tokens-${label}`, viewport, async (page) => {
        await openArticle(page, ARTICLE);
        if (withControl) await page.addStyleTag({ content: '#reader .tok[data-index="1"] .tok-word { padding-inline-end: 8px !important; }' });
        const resting = await page.evaluate(measureGaps, 220);
        assert(resting.tokens > 100, `measured only ${resting.tokens} tokens`);
        assert.equal(resting.strayWhitespace, 0, 'whitespace text nodes stand between reader tokens');
        assert(resting.worst.gap <= GAP_MAX, `gap ${resting.worst.gap}px at ${resting.worst.pair} (token ${resting.worst.at})`);
        await tapToken(page, 1); // 郊外: its reading shows
        const shown = await page.evaluate(measureGaps, 220);
        assert(shown.worst.gap <= GAP_MAX, `with a reading shown: gap ${shown.worst.gap}px at ${shown.worst.pair}`);
        return { resting: resting.worst, shown: shown.worst, tokens: resting.tokens };
      });

      await run(`R2-readability-${label}`, viewport, async (page) => {
        await openArticle(page, ARTICLE);
        if (withControl) await page.addStyleTag({ content: '#reader rt { font-size: 0.46em !important; }' });
        const { room, body, leading } = await page.evaluate(() => {
          const reader = document.querySelector('#reader');
          const prose = getComputedStyle(reader.querySelector('.reader-prose'));
          return { room: parseFloat(getComputedStyle(reader).fontSize), body: parseFloat(prose.fontSize), leading: parseFloat(prose.lineHeight) };
        });
        const want = label === '1368' ? 23 : 21; // the ladder's reading step (21 on a phone)
        assert.equal(room, want, `Reader ${room}px, wanted the reading step ${want}px`);
        assert.equal(body, 21, 'Depth places the actual Japanese text at 21px');
        if (label === '1368') assert.equal(leading, 42, 'Desktop prose uses double leading');
        const bodyContrast = await page.evaluate(contrastOf, '#reader .tok.content');
        assert(bodyContrast >= 4.5, `reading text contrast ${bodyContrast}:1`);
        await tapToken(page, 1);
        // what is painted is the <rt> itself (one ruby, native): no pseudo-element draws a reading
        const rt = await page.evaluate(() => {
          const node = [...document.querySelectorAll('#reader .tok[data-index="1"] rt')].find((n) => !n.classList.contains('hidden-rt'));
          if (!node) return null;
          const cs = getComputedStyle(node), ruby = node.parentElement;
          const pseudo = ['::before', '::after'].map((p) => getComputedStyle(ruby, p).content).filter((c) => c && c !== 'none' && c !== 'normal');
          return { size: parseFloat(cs.fontSize), base: parseFloat(getComputedStyle(ruby).fontSize),
            opacity: Number(cs.opacity), shown: cs.display !== 'none' && cs.visibility !== 'hidden',
            text: node.textContent, carrier: 'rt', pseudo };
        });
        assert(rt && rt.shown && rt.opacity > 0.9 && rt.text, `the first tap shows no reading: ${JSON.stringify(rt)}`);
        assert.deepEqual(rt.pseudo, [], `a pseudo-element draws a reading: ${JSON.stringify(rt.pseudo)}`);
        assert.equal(rt.base, body, 'The annotated word keeps the prose size');
        assert(rubyHalfOfBody(rt.size, body), `furigana ${rt.size}px is ${(rt.size / body).toFixed(2)}× the body, not half`);
        assert(rubyLegible(rt.size), `furigana ${rt.size}px is under 10px`);
        const readingContrast = await page.evaluate(contrastOf, '#reader .tok[data-index="1"] rt:not(.hidden-rt)');
        assert(readingContrastHolds(readingContrast), `the reading's contrast ${readingContrast}:1`);
        // one tap is the meaning (reader lane 2026-10-02): the English stands in the word's popup
        const gloss = await page.evaluate(() => {
          const node = document.querySelector('#mini .mini-gloss');
          return node ? { size: parseFloat(getComputedStyle(node).fontSize), text: node.textContent } : null;
        });
        assert(gloss, 'the tap shows no English in its popup');
        const glossContrast = await page.evaluate(contrastOf, '#mini .mini-gloss');
        assert(gloss.size >= 15, `English gloss ${gloss.size}px`);
        assert(glossContrast >= 4.5, `English gloss contrast ${glossContrast}:1`);
        return { room, body, leading, bodyContrast, furigana: rt.size, carrier: rt.carrier, ratio: Math.round((rt.size / body) * 100) / 100, readingContrast, gloss: gloss.size, glossContrast };
      });

      await run(`R3-first-sentence-${label}`, viewport, async (page) => {
        await openArticle(page, ARTICLE);
        const probe = await page.evaluate(() => {
          const toks = [...document.querySelectorAll('#reader .tok')];
          const end = toks.findIndex((t) => /[。！？]/u.test(t.textContent));
          const sentence = toks.slice(0, end + 1);
          const misses = [];
          for (const t of sentence) {
            const r = t.getClientRects()[0];
            const x = r.left + r.width / 2, y = r.top + r.height / 2;
            const hit = document.elementFromPoint(x, y);
            if (r.bottom > innerHeight || r.top < 0) misses.push({ t: t.textContent, bottom: Math.round(r.bottom), why: 'outside' });
            else if (!hit || !t.contains(hit)) misses.push({ t: t.textContent, why: `covered by ${hit?.tagName.toLowerCase()}.${[...(hit?.classList || [])].join('.')}` });
          }
          const last = sentence.at(-1).getClientRects()[0];
          return { tokens: sentence.length, lastBottom: Math.round(last.bottom), viewport: innerHeight, misses: misses.slice(0, 4), missCount: misses.length };
        });
        assert.equal(probe.missCount, 0, `first sentence not wholly on the first screen: ${JSON.stringify(probe.misses)}`);
        if (label === '390') {
          // A phone rotation keeps the open article and puts its first word
          // between the fixed navigation bars on short landscape displays.
          const intro = page.locator('.pl-intro-ok');
          if (await intro.isVisible()) await intro.click();
          const first = page.locator('#reader .tok.content').first();
          const firstText = await first.innerText();
          for (const size of [{ width: 568, height: 320 }, { width: 844, height: 390 }]) {
            await page.setViewportSize(size);
            assert.equal(await first.innerText(), firstText);
            const reachable = await first.evaluate(node => {
              const box = node.getClientRects()[0];
              return node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)) &&
                document.documentElement.scrollWidth <= innerWidth;
            });
            assert(reachable, `opening word clipped or covered at ${size.width}×${size.height}`);
          }
        }
        return probe;
      });
    }

    await run('S1-learner-wording', DESK, async (page) => {
      const seen = [];
      for (const ui of ['bi', 'ja']) {
        await page.goto(`${host.origin}/?entry=shelf&ui=${ui}`);
        await page.waitForFunction(() => document.body.dataset.ready === '1');
        await page.waitForTimeout(400);
        const shelf = await page.evaluate(() => document.body.innerText);
        if (DIAGNOSTIC.test(shelf)) seen.push(`shelf/${ui}: ${shelf.match(/.{0,30}(signals disagree|不一致|awaiting John).{0,30}/iu)?.[0]}`);
        await page.evaluate((pid) => document.querySelector(`#shelf-body [data-passage="${pid}"] .shelf-open`).click(), ARTICLE);
        await page.waitForFunction(() => document.querySelector('#reader .tok'));
        const reader = await page.evaluate(() => document.body.innerText);
        if (DIAGNOSTIC.test(reader)) seen.push(`reader/${ui}: ${reader.match(/.{0,30}(signals disagree|不一致|awaiting John).{0,30}/iu)?.[0]}`);
      }
      assert.equal(seen.length, 0, seen.join(' | '));
      return { screens: 4 };
    });

    await run('S2-first-story-above-fold-390', PHONE, async (page) => {
      await open(page);
      const probe = await page.evaluate(() => {
        const card = document.querySelector('#shelf-reading-results > [data-passage]');
        const title = card.querySelector('.shelf-title');
        const r = title.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + Math.min(r.width, 40) / 2, r.top + Math.min(r.height, 30) / 2);
        return { passage: card.dataset.passage, top: Math.round(r.top), bottom: Math.round(r.bottom), viewport: innerHeight, own: !!hit && card.contains(hit) };
      });
      assert(probe.bottom <= probe.viewport, `first story headline ends at ${probe.bottom}px of ${probe.viewport}`);
      assert(probe.own, 'something covers the first story headline');
      return probe;
    });

    await run('S3-counts-agree', DESK, async (page) => {
      await open(page);
      const probe = await page.evaluate(() => {
        const cards = new Set([...document.querySelectorAll('#shelf-body [data-passage] .shelf-open')]
          .map((n) => n.closest('[data-passage]').dataset.passage)).size;
        const lines = [...document.querySelectorAll('.shelf-masthead p, .shelf-masthead .shelf-review-text, .shelf-results-count')]
          .filter((n) => n.offsetParent !== null || n.classList.contains('shelf-results-count')).map((n) => n.innerText);
        // a size is "N articles" / "N本" / "of (these) N"; "N of" is a subset (the unreviewed count)
        const numbers = lines.flatMap((t) => [
          ...[...t.matchAll(/(\d+)\s*(?:readings|articles|本)/gu)].map((m) => Number(m[1])),
          ...[...t.matchAll(/of (?:these )?(\d+)/gu)].map((m) => Number(m[1])),
        ]);
        return { cards, lines, numbers };
      });
      assert(probe.numbers.length, `no size stated: ${JSON.stringify(probe.lines)}`);
      assert(probe.numbers.every((n) => n === probe.cards), `stated ${JSON.stringify(probe.numbers)} for ${probe.cards} stories: ${JSON.stringify(probe.lines)}`);
      return probe;
    });

    for (const [label, viewport] of [['1368', DESK], ['390', PHONE]]) {
      await run(`S4-picture-cards-${label}`, viewport, async (page) => {
        const admission = shelf40SourceProof();
        await open(page);
        // let every picture the index names arrive (they are lazy below the fold)
        await page.evaluate(async () => {
          for (const img of document.querySelectorAll('#shelf-body img.story-img')) img.loading = 'eager';
          await Promise.all([...document.querySelectorAll('#shelf-body img.story-img')].map((img) => img.decode().catch(() => {})));
        });
        const probe = await page.evaluate(async ({ admittedIds, fallbackId }) => {
          const index = await (await fetch('data/articles/index.json')).json();
          const byId = new Map(index.articles.map((row) => [row.id, row]));
          const cards = [...document.querySelectorAll('#shelf-body .story-card')];
          const glossary = (card) => byId.get(card.dataset.passage)?.source === 'isa-yasashii-glossary';
          const articles = cards.filter((card) => !glossary(card)), definitions = cards.filter(glossary);
          const bad = [];
          let pictured = 0;
          let kanjiSheets = 0;
          for (const card of articles) {
            const slots = card.querySelectorAll('.story-picture');
            const slot = slots[0];
            const row = byId.get(card.dataset.passage) || {};
            // N (2026-10-17) rewrites the pin "a row with no picture shows the calm block with its topic word": a row with
            // no picture shows its key kanji (heroKanji) on the world's paper, and a row with neither has no band at all
            const heroKanji = typeof row.heroKanji === 'string' && /^[\p{Script=Han}々]{1,2}$/u.test(row.heroKanji) ? row.heroKanji : '';
            if (card.querySelector('.is-placeholder, .story-picture-word')) bad.push(`${card.dataset.passage}: a category placeholder block`);
            if (!row.picture?.src && !heroKanji) {
              if (slots.length) bad.push(`${card.dataset.passage}: a row with neither picture nor key kanji wears ${slots.length} band(s)`);
              continue;
            }
            if (slots.length !== 1) { bad.push(`${card.dataset.passage}: ${slots.length} picture slots`); continue; }
            const box = slot.getBoundingClientRect();
            const ratio = box.width / box.height;
            // the lead's spread on a wide screen lets its picture fill the story's height; every other slot is 3:2
            if (!card.classList.contains('story-lead') || innerWidth < 900) {
              if (Math.abs(ratio - 1.5) > 0.02) bad.push(`${card.dataset.passage}: picture box ${Math.round(box.width)}×${Math.round(box.height)}`);
            }
            const img = slot.querySelector('img');
            if (row.picture?.src) {
              const src = img ? new URL(img.getAttribute('src'), location.href).pathname : '';
              if (!img || src !== `/data/${row.picture.src}`) bad.push(`${card.dataset.passage}: picture ${src || 'missing'} for ${row.picture.src}`);
              else if (!(img.complete && img.naturalWidth > 0)) bad.push(`${card.dataset.passage}: picture did not load`);
              else if (img.alt !== '') bad.push(`${card.dataset.passage}: picture inside the card is not decorative`);
              else pictured += 1;
            } else {
              const glyph = slot.querySelector('.story-hero-kanji');
              const words = slot.textContent.trim();
              const size = glyph ? parseFloat(getComputedStyle(glyph).fontSize) : 0;
              // the key kanji alone, large (a third of the box's height or more), and nothing else in the band
              if (img || !slot.classList.contains('is-kanji') || !glyph) bad.push(`${card.dataset.passage}: a picture-less row does not show its key kanji`);
              else if (words !== heroKanji || size < box.height / 3) bad.push(`${card.dataset.passage}: the key kanji band reads "${words}" at ${size}px in a ${Math.round(box.height)}px box`);
              else kanjiSheets += 1;
            }
          }
          for (const card of definitions) {
            if (card.querySelector('.story-picture, img')) bad.push(`${card.dataset.passage}: a word definition carries a picture`);
            if (!card.closest('.shelf-definitions')) bad.push(`${card.dataset.passage}: a word definition stands among the articles`);
          }
          const incomplete = cards.filter((card) => !card.querySelector('.story-kicker') || !card.querySelector('.shelf-title')?.textContent.trim() ||
            !card.querySelector('.level-chip')?.textContent.trim() || !card.querySelector('.shelf-title-en')?.textContent.trim()).map((card) => card.dataset.passage);
          const lead = document.querySelector('#shelf-reading-results .story-lead');
          const seal = document.querySelector('.shelf-masthead .shelf-art');
          const sealBox = seal?.getBoundingClientRect();
          const named = index.articles.filter((row) => row.picture?.src && cards.some((card) => card.dataset.passage === row.id)).length;
          const keyed = index.articles.filter((row) => !row.picture?.src && row.heroKanji && cards.some((card) => card.dataset.passage === row.id)).length;
          const fallbackBox = document.querySelector(`#shelf-body [data-passage="${fallbackId}"] .story-picture`)?.getBoundingClientRect();
          const missingAdmitted = admittedIds.filter((id) => !cards.some((card) => card.dataset.passage === id));
          return { missingAdmitted, fallbackBox: fallbackBox ? { width: fallbackBox.width, height: fallbackBox.height } : null, cards: cards.length, articles: articles.length, definitions: definitions.length, pictured, named, kanjiSheets, keyed, bad: bad.slice(0, 4), badCount: bad.length,
            incomplete: incomplete.slice(0, 4), incompleteCount: incomplete.length,
            lede: lead?.querySelector('.story-lede')?.textContent ?? '', sealInTitle: !!seal?.closest('.shelf-mast-title'),
            seal: sealBox ? Math.round(Math.max(sealBox.width, sealBox.height)) : 0 };
        }, { admittedIds: admission.ids, fallbackId: SHELF_FALLBACK_ID });
        // N (2026-10-17) rewrites the pin "word definitions stand on the shelf, in their own band": the ten left through
        // the cull queue as not articles — none stands, and every card is an article wearing its picture slot
        assert(probe.cards > 20 && probe.articles === probe.cards && probe.definitions === 0, `${probe.cards} cards, ${probe.articles} articles, ${probe.definitions} word definitions`);
        assert.equal(probe.badCount, 0, `picture slots wrong: ${probe.bad.join(' | ')}`);
        assert(probe.named > 0 && probe.pictured === probe.named, `${probe.pictured} of the ${probe.named} pictures the index names stand on their cards`);
        assert.equal(probe.keyed, 0, 'Shipped data now has no organically pictureless row');
        assert.equal(probe.kanjiSheets, 0);
        assert.deepEqual(probe.missingAdmitted, [], 'Every admitted article has its own rendered card');
        assert(probe.fallbackBox, 'Exact fallback target is present in the real baseline');
        assert.equal(probe.incompleteCount, 0, `cards missing kicker, headline, English line or level: ${probe.incomplete.join(', ')}`);
        assert(/[。！？…]$/u.test(probe.lede), `the lead has no first-sentence teaser: "${probe.lede}"`);
        assert(probe.sealInTitle && probe.seal > 0 && probe.seal <= 48, `the 永 seal is not a small mark inside the title: ${JSON.stringify(probe)}`);
        const fallback = [];
        for (const mode of ['missing', 'failed', 'no-band']) {
          const fixture = await installShelfFallback(page, mode);
          try {
            await open(page);
            // Original srcset is retained:1368/DPR1 chooses1200,390/DPR1 chooses600.
            const expected = mode === 'failed' ? fixture.urls[label === '390' ? 1 : 0] : null;
            fallback.push(await shelfFallbackObservation(page, fixture, expected, probe.fallbackBox));
          } finally { await fixture.dispose(); }
        }
        return { cards: probe.cards, pictured: probe.pictured, definitions: probe.definitions, lede: probe.lede.slice(0, 24), seal: probe.seal,
          admittedIds: admission.ids, admittedImageBytesChecked: admission.images, fallback };
      });
    }

    const TOOL_DOORS = ['feed', 'source-inbox', 'levels', 'lessons', 'mock', 'decks', 'kagami', 'grammar', 'thesaurus', 'yoji', 'kanjidex', 'ai', 'airead', 'context-deck'].map((d) => `${d}-link`);
    for (const [label, viewport] of [['1368', DESK], ['390', PHONE]]) {
      await run(`T1-tools-behind-one-button-${label}`, viewport, async (page) => {
        // Since the 22 November pass, only a configured tutor has a shelf
        // door. Exercise both states and keep the full door roster below.
        await open(page);
        assert.equal(await page.locator('#ai-link').count(), 0, 'An unset tutor stays in Settings');
        await setUpDeviceTutor(page);
        await open(page);
        const served = await page.evaluate((ids) => {
          const shown = (n) => !!n && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';
          const toggle = document.getElementById('shelf-tools-toggle');
          // the filters fold into the Tools sheet (fix lane rooms, 2026-10-08): when the chip bar is
          // not drawn, nothing may stand between the title block and the first story
          const chipbar = document.querySelector('#shelf-body .shelf-chipbar');
          const chips = shown(chipbar) ? chipbar : document.querySelector('#shelf-body .shelf-masthead');
          const first = document.querySelector('#shelf-reading-results > [data-passage]');
          const foot = document.querySelector('#shelf-body > .shelf-foot-tools');
          const grid = document.getElementById('shelf-reading-results');
          // every control drawn between the chip bar's foot and the first story's top
          const between = chips && first ? [...document.querySelectorAll('#shelf-body button, #shelf-body a[href], #shelf-body summary')].filter((n) => {
            if (!shown(n) || chips.contains(n) || first.contains(n)) return false;
            const r = n.getBoundingClientRect();
            return r.top >= chips.getBoundingClientRect().bottom - 1 && r.bottom <= first.getBoundingClientRect().top + 1;
          }).map((n) => n.id || n.textContent.trim().slice(0, 16)) : ['(no chip bar or story)'];
          return {
            toggle: toggle && { shown: shown(toggle), expanded: toggle.getAttribute('aria-expanded'), controls: toggle.getAttribute('aria-controls'),
              text: toggle.querySelector('.l-ja')?.textContent.trim(),
              count: document.querySelectorAll('#shelf-tools-toggle').length,
              atFoot: foot?.firstElementChild === toggle && foot.lastElementChild === document.getElementById('shelf-tools-panel')
                && foot.getBoundingClientRect().top >= grid.getBoundingClientRect().bottom - 1 },
            doors: ids.filter((id) => document.getElementById(id)).length,
            visibleDoors: ids.filter((id) => shown(document.getElementById(id))),
            between,
          };
        }, TOOL_DOORS);
        assert.deepEqual(served.toggle, { shown: true, expanded: 'false', controls: 'shelf-tools-panel',
          text: 'Tools', count: 1, atFoot: true }, 'One closed Tools row follows the shelf');
        assert.equal(served.visibleDoors.length, 0, `tool doors visible before the button is pressed: ${served.visibleDoors.join(', ')}`);
        // the beginner guide, and since 2026-12-17 the line from another story; nothing else
        assert.deepEqual(served.between, ['beginner-start', 'page-light-fresh'], 'Only the beginner guide and the line from another story precede the lead story');
        assert.equal(await page.locator('#beginner-start').getAttribute('aria-expanded'), 'false');
        await page.locator('#shelf-tools-toggle').click();
        const opened = await page.evaluate((ids) => {
          const panel = document.getElementById(document.getElementById('shelf-tools-toggle').getAttribute('aria-controls'));
          const doors = ids.map((id) => document.getElementById(id)).filter(Boolean);
          return {
            expanded: document.getElementById('shelf-tools-toggle').getAttribute('aria-expanded'),
            panel: !!panel && panel.getClientRects().length > 0,
            missing: ids.filter((id) => !document.getElementById(id)),
            tiles: doors.map((door) => {
              const r = door.getBoundingClientRect();
              const ja = door.querySelector('.l-ja');
              const range = document.createRange();
              if (ja) range.selectNodeContents(ja);
              const lines = ja ? new Set([...range.getClientRects()].filter((b) => b.width > 0).map((b) => Math.round(b.top))).size : 0;
              return { id: door.id, inPanel: !!panel?.contains(door), inView: r.width > 0 && r.left >= 0 && r.right <= innerWidth + 0.5,
                ja: ja?.textContent.trim() || '', oneLine: lines === 1, en: door.querySelector('.en-sub')?.textContent.trim() || '',
                name: door.getAttribute('aria-label') || '' };
            }),
          };
        }, TOOL_DOORS);
        assert.equal(opened.expanded, 'true', 'the button does not report the panel open');
        assert(opened.panel, 'the tools panel is not shown');
        assert.deepEqual(opened.missing, [], `the panel is missing doors: ${opened.missing.join(', ')}`);
        const bad = opened.tiles.filter((t) => !t.inPanel || !t.inView || !t.ja || !t.oneLine || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t.ja) || t.name !== t.ja);
        assert.equal(bad.length, 0, `tiles not in the panel, off screen, broken over two lines, or missing their active English accessible name: ${JSON.stringify(bad.slice(0, 3))}`);
        await page.locator('#grammar-link').click();
        await page.waitForFunction(() => document.body.dataset.view === 'grammar');
        return { doors: served.doors, tiles: opened.tiles.length, toggle: served.toggle.text };
      });
    }

    for (const [label, viewport] of [['1368', DESK], ['390', PHONE]]) {
      await run(`M1-title-block-${label}`, viewport, async (page) => {
        await open(page);
        const probe = await page.evaluate(() => {
          const lines = (node) => {
            if (!node) return 0;
            const tops = new Set();
            const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
              const text = walker.currentNode;
              if (!text.textContent.trim() || !text.parentElement.getClientRects().length || text.parentElement.closest('details:not([open]) > :not(summary)')) continue;
              const range = document.createRange();
              range.selectNodeContents(text);
              for (const r of range.getClientRects()) if (r.width > 0) tops.add(Math.round(r.top / 4));
            }
            return tops.size;
          };
          const date = document.querySelector('.shelf-dateline .dateline-date');
          const tally = [...document.querySelectorAll('.shelf-dateline :is(.tally-long, .tally-short)')].find((n) => n.getClientRects().length);
          const note = document.querySelector('.shelf-review-note');
          const seal = document.querySelector('.shelf-masthead .shelf-art')?.getBoundingClientRect();
          const why = note?.querySelector('details');
          return { dateTop: Math.round(date?.getBoundingClientRect().top ?? -1), tallyTop: Math.round(tally?.getBoundingClientRect().top ?? -99),
            datelineLines: lines(document.querySelector('.shelf-dateline')), noteLines: lines(note), note: note?.innerText.trim() ?? '',
            why: !!why?.querySelector('summary'), seal: seal ? Math.round(Math.max(seal.width, seal.height)) : 0 };
        });
        assert(Math.abs(probe.dateTop - probe.tallyTop) <= 2 && probe.datelineLines === 1, `date and count are not one line: ${JSON.stringify(probe)}`);
        // S · no provenance on the shelf (John, 2026-10-16: "and made by AI!! do not write that!!!!"). This pinned the AI作成
        // note — its count against the total, its one line, its ⓘ and the explanation behind it. The new truth: the
        // masthead carries no such note in any form, in either language; how a story was made stays in its record.
        assert.equal(probe.note, '', `the shelf still carries a provenance note: "${probe.note}"`);
        assert(!probe.why, 'a provenance ⓘ is still on the shelf');
        const masthead = await page.evaluate(() => [...document.querySelectorAll('.shelf-masthead, #shelf-reading-results')].map((n) => n.innerText).join(' \n '));
        assert(!/Made by AI|AI作成|not yet checked|人の確認|未確認|unreviewed/iu.test(masthead), `the shelf names provenance: "${masthead.match(/.{0,30}(Made by AI|AI作成|not yet checked|人の確認|未確認|unreviewed).{0,30}/iu)?.[0]}"`);
        assert(probe.seal > 0 && probe.seal <= 48, `the 永 seal is ${probe.seal}px`);
        return { note: null, seal: probe.seal };
      });
    }

    /** Everything on the shelf that crosses the screen's side, scrolls sideways, or is cut. */
    const clippedRows = () => {
      const shown = (n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';
      const label = (n) => `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}.${[...n.classList].slice(0, 2).join('.')}`;
      const crossing = [...document.querySelectorAll('#shelf-body *')].filter((n) => {
        if (!shown(n) || n.closest('.is-quiet')) return false;
        const r = n.getBoundingClientRect();
        return r.width > 0 && (r.left < -0.5 || r.right > innerWidth + 0.5);
      }).map((n) => `${label(n)} ${Math.round(n.getBoundingClientRect().left)}→${Math.round(n.getBoundingClientRect().right)}`);
      const sideways = [...document.querySelectorAll('#shelf-body, #shelf-body *')].filter((n) => shown(n) &&
        ['auto', 'scroll'].includes(getComputedStyle(n).overflowX) && n.scrollWidth > n.clientWidth + 1).map(label);
      const field = document.querySelector('#search');
      let hint = null;
      const fieldVisible = !!field && shown(field);
      if (fieldVisible) {
        const style = getComputedStyle(field);
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const room = field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        hint = { text: field.placeholder, width: Math.ceil(ctx.measureText(field.placeholder).width), room: Math.floor(room) };
      }
      return { crossing: crossing.slice(0, 4), crossingCount: crossing.length, sideways, pageScroll: document.documentElement.scrollWidth > innerWidth + 1, fieldVisible, hint };
    };
    for (const [label, viewport] of [['320', NARROW], ['390', PHONE], ['1368', DESK]]) {
      await run(`O1-no-clipped-row-${label}`, viewport, async (page) => {
        await open(page);
        const served = await page.evaluate(clippedRows);
        assert.equal(served.fieldVisible, false, 'the lookup field must wait inside the closed Tools panel at arrival');
        await openShelfTools(page);
        const tools = await page.evaluate(clippedRows);
        assert.equal(tools.fieldVisible, true, 'the Tools panel must expose the actual lookup field');
        for (const [state, probe] of [['as served', served], ['tools open', tools]]) {
          assert.equal(probe.crossingCount, 0, `${state}: ${probe.crossingCount} shelf elements cross the screen's side: ${probe.crossing.join(' | ')}`);
          assert.equal(probe.sideways.length, 0, `${state}: rows that scroll sideways: ${probe.sideways.join(', ')}`);
          assert(!probe.pageScroll, `${state}: the page scrolls sideways`);
          if (probe.fieldVisible) assert(probe.hint && probe.hint.width <= probe.hint.room, `${state}: the look-up hint is cut: ${JSON.stringify(probe.hint)}`);
        }
        return { hint: tools.hint.text, toolsOpened: true, fieldHiddenAtArrival: !served.fieldVisible };
      });
    }

    for (const [label, viewport] of [['1368', DESK], ['390', PHONE]]) {
      await run(`P1-fresh-word-demo-${label}`, viewport, async (page) => {
        page.__verifierPhase = 'fresh shelf';
        await open(page);
        const intro = page.locator('.pl-intro-ok');
        if (await intro.isVisible()) await intro.click();
        const learning = (record) => Object.fromEntries(['taken', 'srs', 'obslog', 'revlog', 'lists', 'teacherContexts']
          .map((key) => [key, record[key] ?? null]));
        const before = learning(await readAppRecord(page));
        page.__verifierPhase = 'open article';
        await openArticle(page, ARTICLE);
        await page.locator('#reader-show-word').waitFor({ state: 'visible' });
        if (await page.locator('#mini').count()) throw new Error('Word demo opened without a request');
        await page.locator('#reader-show-word').click();
        await page.locator('#mini[data-demo="true"] .mini-word').waitFor();
        const demonstration = await page.evaluate(() => ({
          word: document.querySelector('#mini[data-demo="true"] .mini-word')?.textContent.trim(),
          stages: document.querySelectorAll('#mini').length,
          tip: document.querySelectorAll('#reader-tip').length,
          instructions: /Tap any word for its meaning\./u.test(document.body.innerText),
          seen: localStorage.getItem('kairo-word-ladder-demo-v1'),
          audio: window.__g3DemoAudio,
        }));
        assert(demonstration.word && demonstration.stages === 1, `fresh demo did not choose one real word: ${JSON.stringify(demonstration)}`);
        assert(!demonstration.tip && !demonstration.instructions, 'the permanent reader tip remains');
        assert.equal(demonstration.seen, '1', 'demonstration did not remember its device-only seen mark');
        assert.equal(demonstration.audio, 0, 'the demonstration played audio');
        if (label === '390') {
          for (const size of [{ width: 844, height: 390 }, PHONE]) {
            await page.setViewportSize(size);
            await page.waitForFunction(({ width, word }) => {
              const card = document.querySelector('#mini[data-demo="true"]');
              const headline = card?.querySelector('.mini-word');
              if (!headline || headline.textContent.trim() !== word) return false;
              const bounds = card.getBoundingClientRect();
              const head = headline.getBoundingClientRect();
              const hit = document.elementFromPoint(head.left + head.width / 2, head.top + head.height / 2);
              return bounds.left >= 0 && bounds.right <= width + 1
                && document.documentElement.scrollWidth <= width + 1 && headline.contains(hit);
            }, { width: size.width, word: demonstration.word });
          }
        }
        await page.waitForTimeout(800);
        assert.deepEqual(learning(await readAppRecord(page)), before, 'the demonstration created learner history or review work');
        await page.keyboard.press('Escape');
        await wireQuiet(page);
        page.__verifierPhase = 'navigation after demo';
        await openArticle(page, ARTICLE);
        await page.waitForTimeout(1000);
        assert.equal(await page.locator('#mini[data-demo="true"], #reader-tip').count(), 0, 'demonstration/tip replayed after navigation');
        await wireQuiet(page);
        page.__verifierPhase = 'reload after demo';
        await page.reload();
        await page.waitForFunction(() => document.body.dataset.ready === '1');
        await page.waitForTimeout(1000);
        assert.equal(await page.locator('#mini[data-demo="true"], #reader-tip').count(), 0, 'demonstration/tip replayed after reload');
        await wireQuiet(page);
        page.__verifierPhase = 'lookup-only setup';
        // A lookup alone is history too: no saved card is needed to suppress the demo.
        await openArticle(page, ARTICLE);
        const beforeLookup = await readAppRecord(page);
        page.__verifierPhase = 'deliberate lookup';
        await tapToken(page, 1);
        const looked = await waitForAppRecord(page, (r) => r.obslog.length > beforeLookup.obslog.length, { description: 'lookup-only history' });
        assert.equal(looked.taken.length, 0, 'lookup-only fixture accidentally saved a card');
        page.__verifierPhase = 'navigate after lookup';
        await page.evaluate((key) => localStorage.removeItem(key), DEMO_KEY);
        await openArticle(page, ARTICLE);
        await page.waitForTimeout(1000);
        assert.equal(await page.locator('#mini[data-demo="true"]').count(), 0, 'lookup-only history received a demonstration');
        assert.deepEqual(learning(await readAppRecord(page)), learning(looked), 'suppressed lookup-history demo changed learning roots');
        page.__verifierPhase = 'saved-history setup';
        // Establish real saved history through its UI, then remove only the device mark. The
        // durable record, not this mark, must prevent teaching an existing learner again.
        await openArticle(page, ARTICLE);
        await tapToken(page, 1);
        await page.locator('#mini #mini-take:not([disabled])').click();
        // SAVE (2026-11-11): Save asks where the word goes first; Review, the study queue, is picked
        await page.locator('#mini #mini-review').click();
        page.__verifierPhase = 'save history';
        const saved = await waitForAppRecord(page, (r) => r.taken.some((item) => item.t === 'word' && item.id === '郊外'),
          { description: 'history fixture saved through the real stage' });
        page.__verifierPhase = 'navigate after Save';
        await page.evaluate((key) => localStorage.removeItem(key), DEMO_KEY);
        await openArticle(page, ARTICLE);
        await page.waitForTimeout(1000);
        assert.equal(await page.locator('#mini[data-demo="true"], #reader-tip').count(), 0, 'a learner with saved history received the demonstration');
        assert.deepEqual(learning(await readAppRecord(page)), learning(saved), 'suppressed demonstration changed learner history');
        return { demonstration, navigationReplay: false, reloadReplay: false, historyReplay: false, lookupHistoryReplay: false };
      }, () => {
        window.__g3DemoAudio = 0;
        const play = window.HTMLMediaElement.prototype.play;
        window.HTMLMediaElement.prototype.play = function (...args) { window.__g3DemoAudio++; return play.apply(this, args); };
        if (window.speechSynthesis) {
          const speak = window.speechSynthesis.speak.bind(window.speechSynthesis);
          window.speechSynthesis.speak = (...args) => { window.__g3DemoAudio++; return speak(...args); };
        }
      }, { demo: true });
    }

    await run('P1-history-only-no-demo', PHONE, async (page) => {
      await open(page);
      const before = await readAppRecord(page);
      assert.equal(before.readerPos?.['aozora:049966-1'], 120, 'real migration must retain the history-only position fixture');
      assert.equal(before.taken.length, 0, 'history-only fixture has no saved card');
      assert.equal((before.obslog || []).length, 0, 'history-only fixture has no lookup');
      assert.equal(await page.evaluate(key => localStorage.getItem(key), DEMO_KEY), null, 'no device seen key may suppress this fixture');
      await openArticle(page, ARTICLE); await page.waitForTimeout(1200);
      assert.equal(await page.locator('#mini[data-demo="true"], #reader-tip').count(), 0, 'existing reader-position history must suppress the demonstration');
      const after = await readAppRecord(page);
      for (const key of ['taken', 'srs', 'obslog', 'revlog', 'lists', 'teacherContexts']) assert.deepEqual(after[key], before[key], `suppressed demonstration changed ${key}`);
      assert.equal(after.readerPos?.['aozora:049966-1'], 120, 'opening another article lost existing reading position');
      return { savedCards: 0, lookups: 0, priorArticlePosition: 120, demonstration: false };
    }, () => {
      // Migration input only. The app installs and reads its normal native record;
      // the verifier never writes the active database or replaces a state reducer.
      if (!localStorage.getItem('g3-history-fixture-installed')) {
        localStorage.setItem('kairo-corridor-v1', JSON.stringify({ v: 1, taken: [], srs: {}, readerPos: { 'aozora:049966-1': 120 } }));
        localStorage.setItem('g3-history-fixture-installed', '1');
      }
    }, { demo: true });

    for (const [label, viewport] of [['1368', DESK], ['390', PHONE]]) {
      await run(`W1-damascus-can-be-saved-${label}`, viewport, async (page) => {
        await openArticle(page, ARTICLE);
        // Ladder (John, 10-19, a spec change): a kana word's first tap sets its English under it, the next opens its box
        await climbToBox(page, page.locator('#reader .tok[data-index="0"]'));
        await page.waitForSelector('#mini #mini-take');
        const probe = await page.evaluate(() => {
          const seal = document.querySelector('#mini #mini-take');
          return { word: document.querySelector('#mini .mini-word')?.textContent, reading: document.querySelector('#mini .mini-reading')?.textContent,
            disabled: seal.disabled, held: seal.classList.contains('reader-capture-held'), opacity: Number(getComputedStyle(seal).opacity),
            reason: document.querySelector('#mini .mini-take-reason')?.textContent.trim() ?? null };
        });
        assert.equal(probe.word, 'ダマスカス', `the fixture's first word is ${probe.word}`);
        assert(!probe.disabled && !probe.held && probe.opacity >= 0.9 && probe.reason === null,
          `ダマスカス (read だますかす in the article, ダマスカス in the dictionary: one reading) cannot be saved: ${JSON.stringify(probe)}`);
        await page.locator('#mini #mini-take').click();
        // SAVE (2026-11-11): Save asks where the word goes first and keeps nothing; Review is picked
        await page.locator('#mini #mini-review').waitFor();
        const asked = (await readAppRecord(page)).taken.filter((t) => t.t === 'word' && t.id === 'ダマスカス').length;
        await page.locator('#mini #mini-review').click();
        const record = await waitForAppRecord(page, (r) => r.taken.some((t) => t.t === 'word' && t.id === 'ダマスカス'), { description: 'ダマスカス saved in one press' });
        // the durable write lands a beat before the app repaints its button: wait for the page, then read it
        await page.waitForFunction(() => document.querySelector('#mini #mini-take')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5_000 }).catch(() => {});
        const saved = await page.evaluate(() => ({ label: document.querySelector('#mini #mini-take')?.textContent, pressed: document.querySelector('#mini #mini-take')?.getAttribute('aria-pressed'),
          // Save ▾'s own menu unfolds inside the card (1.3.0): a dialog, but no window
          window: [...document.querySelectorAll('dialog[open], [role="dialog"]:not(#mini):not(#mini *)')].some((n) => n.getClientRects().length > 0) }));
        const cards = record.taken.filter((t) => t.t === 'word' && t.id === 'ダマスカス').length;
        assert(asked === 0 && saved.label === 'Saved in Review ✓' && saved.pressed === 'true' && !saved.window && cards === 1, `Save then Review did not save ダマスカス once: ${JSON.stringify({ ...saved, asked, cards })}`);
        return { reading: probe.reading, saved: saved.label, cards };
      });
    }

    // the popup's one-tap Save; then 全項目 from the same popup
    const saveFromQuickLook = async (page) => {
      // Ladder (John, 10-19, a spec change): the kana word's English first, then its box
      await climbToBox(page, page.locator('#reader .tok[data-index="0"]'));
      await page.waitForSelector('#mini #mini-take:not([disabled])');
      await page.locator('#mini #mini-take').click();
      // SAVE (2026-11-11): Save asks where the word goes first; Review is picked
      await page.locator('#mini #mini-review').click();
      await page.waitForFunction(() => document.querySelector('#mini #mini-take')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5_000 });
    };
    // S · the page's one Save is its bar's (#sheet-take); the foot's 覚える (#take) these pinned is gone
    const fullEntryState = (page) => page.evaluate(() => {
      const take = document.querySelector('#sheet #sheet-take');
      return { take: take && { pressed: take.getAttribute('aria-pressed'), disabled: take.disabled, held: take.classList.contains('word-capture-held') },
        note: document.querySelector('#word-capture-note')?.textContent.trim() ?? null, replace: !!document.querySelector('#word-capture-replace') };
    });
    await run('W2-one-word-one-card', DESK, async (page) => {
      // quick look first, then 全項目
      await openArticle(page, ARTICLE);
      await saveFromQuickLook(page);
      await page.locator('#mini button.mini-word').click(); // the band is the door
      await page.waitForSelector('#sheet #sheet-take');
      const full = await fullEntryState(page);
      assert(full.take?.pressed === 'true' && !full.take.disabled && !full.take.held && full.note === null && !full.replace,
        `saved from the quick look, 全項目 does not show it saved: ${JSON.stringify(full)}`);
      return { full };
    });
    // 全項目 first, then the quick look (a fresh context: a fresh record)
    await run('W2-one-word-one-card-reverse', DESK, async (page) => {
      await openArticle(page, ARTICLE);
      // Ladder (John, 10-19, a spec change): the kana word's English first, then its box
      await climbToBox(page, page.locator('#reader .tok[data-index="0"]'));
      await page.waitForSelector('#mini button.mini-word');
      await page.locator('#mini button.mini-word').click();
      await page.waitForSelector('#sheet #sheet-take:not([disabled])');
      await page.locator('#sheet #sheet-take').click();
      // SAVE (2026-11-11): the page's Save asks first (a drawer under the bar); Review is picked
      await page.locator('#vocabulary-list-popover.is-drawer #mini-review').click();
      await page.waitForFunction(() => document.querySelector('#sheet #sheet-take')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5_000 });
      await page.locator(await entryCloseSelector(page)).click();
      await page.waitForFunction(() => !document.querySelector('#sheet'), null, { timeout: 5_000 });
      await page.locator('#mini .mini-word').waitFor(); // G3: Back from a stage-origin page restores that stage.
      const quick = await page.evaluate(() => {
        const seal = document.querySelector('#mini #mini-take');
        return { pressed: seal.getAttribute('aria-pressed'), disabled: seal.disabled, held: seal.classList.contains('reader-capture-held'),
          reason: document.querySelector('#mini #mini-take-reason')?.textContent.trim() ?? null, open: !!document.querySelector('#mini #mini-take-open') };
      });
      assert(quick.pressed === 'true' && !quick.disabled && !quick.held && quick.reason === null && !quick.open,
        `saved in 全項目, the quick look does not show it saved: ${JSON.stringify(quick)}`);
      return { quick };
    });

    // the reader's word doors (reader lane, 2026-10-02): one tap is the meaning, the menu saves, Save is one tap
    const SUBURB = 1; // 郊外, the fixture's second word: a core dictionary word read こうがい, "suburb"
    const popupState = (page) => page.evaluate(() => {
      const mini = document.getElementById('mini');
      if (!mini) return null;
      const box = mini.getBoundingClientRect(), take = mini.querySelector('#mini-take'), door = mini.querySelector('button.mini-word[data-action="entry.open"]'), head = mini.querySelector('.mini-head');
      return { word: mini.querySelector('.mini-word')?.textContent, reading: mini.querySelector('.mini-reading')?.textContent,
        gloss: mini.querySelector('.mini-gloss')?.textContent, save: take && { label: take.textContent, disabled: take.disabled,
          filled: getComputedStyle(take).backgroundColor !== 'rgba(0, 0, 0, 0)' && getComputedStyle(take).backgroundColor !== 'transparent' },
        door: door && { name: door.getAttribute('aria-label'), chevron: getComputedStyle(head, '::after').content !== 'none', entryButton: !!mini.querySelector('.mini-entry') },
        inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
        underWord: document.querySelectorAll('#reader .tok-en').length,
        underAt: [...document.querySelectorAll('#reader .tok-en')].map((row) => row.closest('.tok')?.dataset.index ?? null) };
    });
    const cardsFor = (record, id) => record.taken.filter((t) => t.t === 'word' && t.id === id);
    for (const [label, viewport] of [['1368', DESK], ['390', PHONE]]) {
      await run(`G1-stage-meaning-${label}`, viewport, async (page) => {
        await openArticle(page, ARTICLE);
        await tapToken(page, SUBURB);
        // R3 (Grok 2029) · a slip drawn before its word's sense is at hand shows a quiet "…" (aria-busy, R2's contract) until
        // it is: the card is read once answered, up to 5 s, then asserted exactly as before
        await page.waitForFunction(() => !!document.getElementById('mini') && document.getElementById('mini').getAttribute('aria-busy') !== 'true',
          null, { timeout: 5_000 }).catch(() => {});
        const one = await popupState(page);
        assert(one, 'reading → stage opened no popup');
        assert.deepEqual([one.word, one.reading, one.gloss], ['郊外', 'こうがい', 'suburb'], `the stage does not show the word, reading and meaning: ${JSON.stringify(one)}`);
        assert(one.save?.label === 'Save' && !one.save.disabled && one.save.filled, `no filled Save: ${JSON.stringify(one.save)}`);
        assert(one.door?.name === 'Open the full entry' && one.door.chevron && !one.door.entryButton, `the band is not the door into the full entry: ${JSON.stringify(one.door)}`);
        // Ladder (John, 10-19, a spec change): "nothing written under the word" becomes: the word's own English, which its
        // second tap set, stays under it while its box stands, and no other word has one
        assert(one.inside && one.underWord === 1 && one.underAt[0] === String(SUBURB),
          `the popup is off screen, or English other than the word's own was written under a word: ${JSON.stringify(one)}`);
        await tapToken(page, 2);
        const moved = await page.evaluate(() => ({ count: document.querySelectorAll('#mini').length, word: document.querySelector('#mini .mini-word')?.textContent }));
        const third = await page.evaluate(() => document.querySelector('#reader .tok[data-index="2"] .tok-word')?.textContent.replace(/\s/gu, ''));
        assert(moved.count === 1 && moved.word && moved.word !== '郊外' && third.includes(moved.word.slice(0, 1)), `another word did not move the popup: ${JSON.stringify({ moved, third })}`);
        await focusToken(page, 2);
        await page.keyboard.press('Escape');
        const closed = await page.evaluate(() => ({ mini: !!document.getElementById('mini'), focus: document.activeElement?.dataset.index }));
        assert(!closed.mini && closed.focus === '2', `Escape did not put the popup away and keep the word: ${JSON.stringify(closed)}`);
        return { popup: [one.word, one.reading, one.gloss], moved: moved.word };
      });
    }

    await run('G2-menu-save-one-card', DESK, async (page) => {
      await openArticle(page, ARTICLE);
      const tok = page.locator(`#reader .tok[data-index="${SUBURB}"]`);
      await tok.evaluate((node) => node.scrollIntoView({ block: 'center' }));
      const at = await tok.evaluate((node) => { const r = node.getClientRects()[0]; return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      const wordBox = await tok.evaluate((node) => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
      await page.mouse.click(at.x, at.y, { button: 'right' });
      await page.waitForSelector('#seal-strip');
      // SAVE (2026-11-11): ask first, save second. The right-click opens the strip as the chooser and keeps nothing; a pick
      // of Review keeps the word (and its seal presses then)
      await page.waitForTimeout(300);
      const asked = { mode: await page.locator('#seal-strip').getAttribute('data-mode'), cards: cardsFor(await readAppRecord(page), '郊外').length };
      assert.deepEqual(asked, { mode: 'choose', cards: 0 }, `the right-click kept the word before a place was picked: ${JSON.stringify(asked)}`);
      await page.locator('#seal-strip #seal-strip-review').click();
      const record = await waitForAppRecord(page, (r) => cardsFor(r, '郊外').length > 0, { description: '郊外 sealed by the right-click and Review' });
      await page.waitForSelector('#seal-strip[data-mode="placed"]');
      await page.waitForTimeout(300);
      const strip = await page.evaluate(() => {
        const node = document.getElementById('seal-strip'), box = node.getBoundingClientRect(), status = document.getElementById('seal-strip-status');
        return { role: node.getAttribute('role'), items: [...node.querySelectorAll('[data-strip-action]')].filter((item) => !item.hidden).map((item) => item.textContent.trim()),
          status: status && { text: status.textContent.trim(), role: status.getAttribute('role') }, top: box.top, bottom: box.bottom, left: box.left, right: box.right };
      });
      // the word's one way out stands in the first row (lead's ruling, 2026-10-18), after Saved in Review ✓ · Show · Move… (SAVE);
      // the acts follow under the hairline
      // Hfix-1B (item 11): no tutor is set up here, so the strip has no "Ask the tutor about the word"
      assert.deepEqual(strip.items, ['Remove', 'Full entry', 'Save the sentence', 'Copy'], `the strip: ${JSON.stringify(strip.items)}`);
      assert.equal(await page.locator('#seal-strip .seal-strip-lists > #seal-strip-move + [data-strip-action="remove"]').count(), 1, 'Remove does not stand in the first row');
      const overWord = !(strip.right <= wordBox.left || strip.left >= wordBox.right || strip.bottom <= wordBox.top || strip.top >= wordBox.bottom);
      assert(strip.role === 'dialog' && !overWord, `the strip is not beside its word: ${JSON.stringify({ strip, wordBox })}`);
      const after = await readAppRecord(page);
      const cards = cardsFor(after, '郊外');
      assert.equal(cards.length, 1, `the right-click made ${cards.length} 郊外 cards`);
      assert.ok(Number.isFinite(cards[0].started), 'Save word makes its card at once (M6)');
      assert(cards[0].ctx?.scope === 'sent' && cards[0].ctx.p === ARTICLE && cards[0].ctx.i === SUBURB, `the card lost its sentence: ${JSON.stringify(cards[0])}`);
      // S · what the keep says, it says once and politely. SAVE (2026-11-11): it names the place the pick put it ("Saved in
      // Review ✓"; it said only "Saved" before the place was asked for)
      assert(strip.status && strip.status.text === 'Saved in Review ✓' && strip.status.role === 'status', `no polite status: ${JSON.stringify(strip.status)}`);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#seal-strip').count(), 0, 'Escape left the strip open');
      await page.mouse.click(at.x, at.y, { button: 'right' });
      await page.waitForSelector('#seal-strip');
      await page.waitForTimeout(300);
      const again = await page.evaluate(() => ({ status: document.getElementById('seal-strip-status')?.textContent.trim(),
        remove: !document.querySelector('#seal-strip [data-strip-action="remove"]')?.hidden }));
      assert.deepEqual(again, { status: 'Saved in Review ✓', remove: true }, `the second right-click does not show the word kept: ${JSON.stringify(again)}`);
      assert.equal(cardsFor(await readAppRecord(page), '郊外').length, 1, 'a second right-click duplicated or removed the card');
      await page.keyboard.press('Escape');
      // the browser keeps its own menu off the words
      const offWord = await page.evaluate(() => {
        const title = document.querySelector('h1.view-title');
        const event = new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
        return title.dispatchEvent(event);
      });
      assert.equal(offWord, true, 'a right-click off the words lost the browser menu');
      return { items: strip.items.length, cards: cards.length, ctx: cards[0].ctx, srs: !!record.srs, status: strip.status.text };
    });

    for (const [label, viewport] of [['1368', DESK], ['390', PHONE]]) {
      await run(`G3-save-and-undo-${label}`, viewport, async (page) => {
        await openArticle(page, ARTICLE);
        await tapToken(page, SUBURB);
        await page.locator('#mini #mini-take').click();
        // SAVE (2026-11-11): ask first, save second. The press unfolds the chooser inside the card and keeps nothing; Review,
        // picked, makes the one card and folds the chooser
        await page.locator('#mini #vocabulary-list-popover.is-inline #mini-review').waitFor();
        const asked = cardsFor(await readAppRecord(page), '郊外').length;
        await page.locator('#mini #mini-review').click();
        await waitForAppRecord(page, (r) => cardsFor(r, '郊外').length === 1, { description: 'Save then Review saves 郊外' });
        // the durable write lands a beat before the app repaints its button: wait for the page
        await page.waitForFunction(() => document.querySelector('#mini #mini-take')?.getAttribute('aria-pressed') === 'true'
          && !!document.querySelector('#mini #mini-place-remove'), null, { timeout: 5_000 }).catch(() => {});
        const saved = await page.evaluate(() => ({ label: document.querySelector('#mini #mini-take')?.textContent, pressed: document.querySelector('#mini #mini-take')?.getAttribute('aria-pressed'),
          window: !!document.querySelector('#vocabulary-list-dialog, dialog[open]'),
          toast: document.querySelector('#reader-toast:not([hidden])')?.innerText.replace(/\s+/gu, ' ').trim() ?? null,
          role: document.querySelector('#reader-toast')?.getAttribute('role') }));
        assert(asked === 0 && saved.label === 'Saved in Review ✓' && saved.pressed === 'true' && !saved.window, `Save then Review did not save in place: ${JSON.stringify({ ...saved, asked })}`);
        // SAVE (2026-11-11): the saved word's box names its place under its Save, Show · Move… · Remove; its Remove is the way
        // back out (it replaced Save ▾'s Review checkbox)
        const menu = await page.evaluate(() => ({ chooser: !!document.querySelector('#mini #vocabulary-list-popover'),
          line: [...document.querySelectorAll('#mini .save-place-line button')].map((node) => node.id) }));
        assert(!menu.chooser && JSON.stringify(menu.line) === JSON.stringify(['mini-place-show', 'mini-place-move', 'mini-place-remove']),
          `the saved box does not name its place with Show, Move… and Remove: ${JSON.stringify(menu)}`);
        await page.locator('#mini #mini-place-remove').click();
        const undone = await waitForAppRecord(page, (r) => cardsFor(r, '郊外').length === 0, { description: 'Remove takes the card out' });
        await page.waitForFunction(() => document.querySelector('#mini #mini-take')?.getAttribute('aria-pressed') === 'false', null, { timeout: 5_000 }).catch(() => {});
        const label2 = await page.locator('#mini #mini-take').textContent();
        assert.equal(label2, 'Save', 'after Remove the button does not read Save');
        return { saved: saved.label, toast: saved.toast, afterUndo: cardsFor(undone, '郊外').length };
      });
    }

    await run('G4-keyboard-menu', DESK, async (page) => {
      await openArticle(page, ARTICLE);
      const word = page.locator(`#reader .tok[data-index="${SUBURB}"]`);
      await focusToken(page, SUBURB);
      await page.keyboard.press('Shift+F10');
      await page.waitForSelector('#seal-strip');
      const control = () => page.evaluate(() => document.activeElement?.closest('#seal-strip') ? document.activeElement.dataset.stripAction || document.activeElement.id : null);
      // SAVE (2026-11-11): the strip asks first: the keyboard lands on Review, the first place; nothing is kept yet
      const first = await control();
      const kept = cardsFor(await readAppRecord(page), '郊外').length;
      await page.keyboard.press('ArrowDown');
      const second = await control();
      await page.keyboard.press('ArrowDown');
      const third = await control();
      await page.keyboard.press('Escape');
      const back = await page.evaluate(() => ({ menu: !!document.getElementById('seal-strip'), focus: document.activeElement?.dataset.index }));
      assert.deepEqual([first, kept, second, third, back.menu, back.focus], ['seal-strip-review', 0, 'seal-strip-new', 'entry', false, String(1)],
        `Shift+F10, ↓, ↓, Escape: ${JSON.stringify({ first, kept, second, third, back })}`);
      await page.keyboard.press('ContextMenu');
      await page.waitForSelector('#seal-strip');
      const byKey = await control();
      assert.equal(byKey, 'seal-strip-review', 'the ContextMenu key did not open the strip with the keyboard inside it');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Enter');
      const reveal = await word.evaluate((node) => node.dataset.ladderRung === 'reading');
      assert(reveal && await page.locator('#mini').count() === 0, 'first Enter did not stop at the reading rung');
      // Ladder (John, 10-19): the second Enter sets the English under the word; the third opens the popup
      await page.keyboard.press('Enter');
      const english = await word.evaluate((node) => node.dataset.ladderRung === 'gloss' && !!node.querySelector(':scope > .tok-en'));
      assert(english && await page.locator('#mini').count() === 0, 'second Enter did not stop at the English rung');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#mini');
      const popup = await page.evaluate(() => document.activeElement?.id);
      await page.keyboard.press('Escape');
      const after = await page.evaluate(() => ({ mini: !!document.getElementById('mini'), focus: document.activeElement?.dataset.index }));
      assert(popup === 'mini-take' && !after.mini && after.focus === String(1), `Enter, then Escape: ${JSON.stringify({ popup, after })}`);
      return { first, second, third, popupFocus: popup };
    });

    for (const [label, viewport] of [['1368', DESK], ['390', PHONE]]) {
      await run(`G5-lists-popover-${label}`, viewport, async (page) => {
        await openArticle(page, ARTICLE);
        await tapToken(page, SUBURB);
        // one path (round 4, T5; 1.3.0 Save ▾): the popup has no list button; Save unfolds its menu inside the card, under
        // the button — never a window, never over another band. SAVE (2026-11-11): the menu is the chooser, and it keeps
        // nothing until a place is picked
        assert.equal(await page.locator('#mini #mini-lists, #mini .mini-entry').count(), 0, 'the popup carries a list or entry button');
        assert.equal(await page.locator('#vocabulary-list-popover').count(), 0, 'a menu is open before Save');
        await page.locator('#mini #mini-take').click();
        await page.waitForSelector('#mini #vocabulary-list-popover.is-inline');
        assert.equal(cardsFor(await readAppRecord(page), '郊外').length, 0, 'Save kept the word before a place was picked');
        const shape = await page.evaluate(() => {
          const mini = document.getElementById('mini'), pop = document.getElementById('vocabulary-list-popover'), box = pop.getBoundingClientRect(), card = mini.getBoundingClientRect(), take = document.getElementById('mini-take').getBoundingClientRect();
          const bands = [...mini.querySelectorAll('.mini-web, .mini-sentence-wrap')].map((n) => n.getBoundingClientRect()).filter((r) => r.height);
          // SAVE (2026-11-11): the chooser is taller than the old menu; it may run past the card's foot inside the card's own
          // scroll (the card scrolls only to bring Review, its first place, into sight: keepMenuInCard), never out of the card
          const review = pop.querySelector('#mini-review')?.getBoundingClientRect(), scrolls = ['auto', 'scroll'].includes(getComputedStyle(mini).overflowY);
          return { modal: !!document.querySelector('dialog[open], #vocabulary-list-dialog'), inCard: pop.closest('#mini') === mini, position: getComputedStyle(pop).position,
            inside: box.left >= card.left - 0.5 && box.right <= card.right + 0.5 && box.top >= card.top - 0.5 && (box.bottom <= card.bottom + 0.5 || scrolls),
            reviewInside: !!review && review.top >= card.top - 0.5 && review.bottom <= card.bottom + 0.5,
            card: { top: Math.round(card.top), bottom: Math.round(card.bottom), scrolls }, box: { top: Math.round(box.top), bottom: Math.round(box.bottom) },
            underSave: box.top >= take.bottom - 1, aboveBands: bands.every((r) => r.top >= box.bottom - 0.5), expanded: document.getElementById('mini-take').getAttribute('aria-expanded'),
            newList: !!pop.querySelector('#vocabulary-list-new'), width: Math.round(box.width), height: Math.round(box.height), viewport: [innerWidth, innerHeight] };
        });
        assert(!shape.modal && shape.inCard && shape.position === 'static' && shape.inside && shape.reviewInside && shape.underSave && shape.aboveBands && shape.expanded === 'true' && shape.newList,
          `Save ▾'s menu is not inside the card under its button: ${JSON.stringify(shape)}`);
        // New list… names the list and saves the word there in one act (its one card made with it)
        await page.locator('#vocabulary-list-new').click();
        await page.locator('#vocabulary-list-name').fill('Syria');
        await page.locator('#vocabulary-list-create').click();
        await waitForAppRecord(page, (r) => r.lists?.Syria?.some((m) => m.t === 'word' && m.id === '郊外') && cardsFor(r, '郊外').length === 1,
          { description: 'a new list holding 郊外, and its one card' });
        // SAVE (2026-11-11): the list's checkbox is gone; Move… opens the chooser with the list ticked (aria-current), and
        // Review takes the word off the list while the card stays
        await page.locator('#mini #mini-place-move').click();
        const box = page.locator('#vocabulary-list-popover .save-place[data-list="Syria"]');
        assert.equal(await box.getAttribute('aria-current'), 'true', 'the new list is not ticked');
        await page.locator('#vocabulary-list-popover #mini-review').click();
        const off = await waitForAppRecord(page, (r) => r.lists?.Syria && !r.lists.Syria.some((m) => m.id === '郊外'), { description: '郊外 off the list' });
        assert.equal(cardsFor(off, '郊外').length, 1, 'taking it off a list removed the card');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#vocabulary-list-popover').count(), 0, 'Escape left the popover open');
        return shape;
      });
    }

    // the galaxy's own way to a word's entry is its tap ladder; the entry's example words open the same popup
    await run('G5-galaxy-one-path', PHONE, async (page) => {
      await page.goto(`${host.origin}/?entry=drift&ui=bi`);
      await page.waitForFunction(() => document.body.dataset.ready === '1');
      await page.waitForSelector('#drift-layer.active .word');
      await page.waitForTimeout(2300);
      let taps = 0;
      for (; taps < 12 && !(await page.locator('#sheet').count()); taps += 1) {
        const at = await page.evaluate(() => {
          let word = document.querySelector('#drift-layer .word[data-one-path]');
          if (!word?.getBoundingClientRect().width) {
            word = [...document.querySelectorAll('#drift-layer .word')].find((node) => {
              const r = node.getBoundingClientRect();
              return r.width && /[\u4e00-\u9fff]/u.test(node.textContent) && parseFloat(node.style.opacity || '1') > 0.5
                && r.left > 60 && r.right < innerWidth - 60 && r.top > 260 && r.bottom < innerHeight - 200;
            });
            if (word) word.dataset.onePath = '1';
          }
          const r = word?.getBoundingClientRect();
          return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
        });
        if (at) await page.mouse.click(at.x, at.y);
        await page.waitForTimeout(700);
      }
      const entry = await page.evaluate(() => ({ view: document.body.dataset.view, node: document.querySelector('#sheet')?.dataset.node ?? null }));
      assert(entry.view === 'drift' && entry.node?.startsWith('word:'), `the galaxy's taps did not open a word's entry over the sky: ${JSON.stringify({ taps, entry })}`);
      await page.waitForFunction(() => document.querySelectorAll('#sheet .example .sentence-tok').length > 0);
      await page.waitForFunction(() => !document.querySelector('#sheet .dictionary-opening'), null, { timeout: 8_000 }).catch(() => {});
      await page.waitForTimeout(400);
      const path = () => page.evaluate(() => {
        const mini = document.getElementById('mini'), take = mini?.querySelector('#mini-take'), menu = mini?.querySelector('#vocabulary-list-popover.is-inline');
        const shown = (node) => !!node && node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
        return { view: document.body.dataset.view, word: mini?.querySelector('.mini-word')?.textContent ?? null, save: take?.textContent ?? null,
          pressed: take?.getAttribute('aria-pressed') ?? null, held: take?.disabled ?? null, hasMenu: !!take?.dataset.saveMenu, list: shown(menu), note: shown(mini?.querySelector('.mini-take-note')),
          remove: shown(mini?.querySelector('#mini-place-remove')) };
      });
      // a word of an example sentence whose Save is live and not yet pressed
      let before = null, chosen;
      const tokens = page.locator('#sheet .example .sentence-tok');
      for (let i = 0, n = Math.min(await tokens.count(), 30); i < n && !before; i += 1) {
        await tokens.nth(i).scrollIntoViewIfNeeded();
        // Ladder (John, 10-19, a spec change): a sentence word's box is its third rung (its reading, its English, the box)
        assert(await climbToBox(page, tokens.nth(i)), 'An example word must reach its popup');
        await page.waitForTimeout(250);
        const seen = await path();
        assert(seen.word, 'A background refresh must not remove the example popup');
        if (seen.hasMenu && seen.held === false && seen.pressed === 'false') {
          before = seen;
          chosen = i;
        }
        else await page.keyboard.press('Escape');
      }
      assert(before, 'no example word in the galaxy entry offers a live, unpressed Save');
      // S · no caption beside Save (John, 2026-10-16: ":goes into review is excessive and 無駄"): this pinned the
      // "goes into review" note under an unpressed Save; the new truth is the Save alone, no note at any moment
      assert(before.view === 'drift' && before.save === 'Save' && !before.list && !before.note, `the galaxy popup opens its menu before the word is saved, or a caption stands beside Save: ${JSON.stringify(before)}`);
      const band = await page.evaluate(() => {
        const mini = document.getElementById('mini'), head = mini.querySelector('.mini-head'), door = mini.querySelector('button.mini-word[data-action="entry.open"]');
        const box = (node) => { const r = node.getBoundingClientRect(); return { top: r.top, right: r.right, bottom: r.bottom, left: r.left, width: r.width, height: r.height }; };
        const h = box(head), e = box(door), end = document.elementFromPoint(h.right - 20, h.top + h.height / 2), mid = document.elementFromPoint(e.left + e.width / 2, e.top + e.height / 2);
        return { card: box(mini), screen: { width: innerWidth, height: innerHeight }, band: h, entry: e, entryName: door.getAttribute('aria-label'),
          chevron: getComputedStyle(head, '::after').content !== 'none', entryOnTop: !!mid && door.contains(mid), bandIsDoor: !!end && (end === door || door.contains(end)),
          entryButton: !!mini.querySelector('.mini-entry'),
          // the word is a button whose padding reaches 5px past its glyph line (its 44px hit): a row is the content box
          rows: ['.mini-word', '.mini-reading', '.mini-gloss'].map((selector) => mini.querySelector(selector)).filter(Boolean)
            .map((node) => { const r = node.getBoundingClientRect(), s = getComputedStyle(node), pt = parseFloat(s.paddingTop) || 0, pb = parseFloat(s.paddingBottom) || 0;
              return { part: node.classList[0], text: node.textContent, top: r.top + pt, right: r.right, bottom: r.bottom - pb, left: r.left, width: r.width, height: r.height - pt - pb }; }) };
      });
      assert(band.rows.length >= 2 && band.rows.every((row) => row.width > 0 && row.height > 0), `the galaxy popup's word band is missing a line: ${JSON.stringify(band.rows)}`);
      const runOn = band.rows.slice(1).map((row, i) => [band.rows[i], row]).filter(([above, below]) => below.top < above.bottom - 1).map(([above, below]) => `${above.part} and ${below.part}`);
      assert.equal(runOn.length, 0, `the galaxy popup runs its word, reading and meaning together on one line (${runOn.join('; ')}): ${JSON.stringify(band.rows)}`);
      assert(band.entry.width >= 44 && band.entry.height >= 44 && band.band.height >= 44, `the galaxy popup's door into the full entry is under 44px: ${JSON.stringify({ entry: band.entry, band: band.band })}`);
      assert(band.entryName === 'Open the full entry' && band.entryOnTop && band.bandIsDoor && band.chevron && !band.entryButton,
        `the galaxy popup's band is not the door into the full entry: ${JSON.stringify({ name: band.entryName, onTop: band.entryOnTop, bandIsDoor: band.bandIsDoor, chevron: band.chevron, entryButton: band.entryButton })}`);
      assert(band.band.left >= band.card.left - 1 && band.band.right <= band.card.right + 1 && band.band.top >= band.card.top - 1 && band.band.bottom <= band.card.bottom + 1
        && band.band.left >= 0 && band.band.right <= band.screen.width && band.band.top >= 0 && band.band.bottom <= band.screen.height,
        `the galaxy popup's band leaves its card or the screen: ${JSON.stringify(band)}`);
      // SAVE (2026-11-11): Save unfolds the chooser and keeps nothing; Review, picked, saves it and folds the chooser
      await page.locator('#mini #mini-take').click();
      const asking = await path();
      assert(asking.list && asking.pressed === 'false' && cardsFor(await readAppRecord(page), before.word).length === 0,
        `Save in the galaxy popup did not ask first: ${JSON.stringify(asking)}`);
      await page.locator('#mini #mini-review').click();
      await page.waitForFunction(() => document.querySelector('#mini #mini-take')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5_000 });
      await waitForAppRecord(page, (r) => cardsFor(r, before.word).length === 1, { description: 'the galaxy popup saved one card' });
      const saved = await path();
      assert(saved.save === 'Saved in Review ✓' && !saved.list && saved.remove && !saved.note, `after the pick the galaxy popup does not name its place: ${JSON.stringify(saved)}`);
      // the place line's Remove is the way back out (it replaced the menu's Review row); the card is as before
      await page.locator('#mini #mini-place-remove').click();
      await waitForAppRecord(page, (r) => cardsFor(r, before.word).length === 0, { description: 'Remove takes the card out' });
      await page.waitForFunction(() => document.querySelector('#mini #mini-take')?.getAttribute('aria-pressed') === 'false', null, { timeout: 5_000 });
      await page.waitForFunction(() => !document.getElementById('vocabulary-list-popover'), null, { timeout: 5_000 });
      const undone = await path();
      assert(undone.save === 'Save' && !undone.list && !undone.note, `after Remove the galaxy popup still shows its menu, or a caption beside Save: ${JSON.stringify(undone)}`);
      // A late sheet refresh may run after dismissal. It must neither close
      // the parent entry nor replace the next entry opened from the popup.
      await page.keyboard.press('Escape');
      await page.locator('#mini').waitFor({ state: 'detached' });
      assert.equal(await page.locator('#sheet').getAttribute('data-node'), entry.node);
      assert(await tokens.nth(chosen).evaluate((word) => document.activeElement === word),
        'Escape returns focus to the same example word');
      assert(await climbToBox(page, tokens.nth(chosen)), 'The same example opens again');
      await page.locator('#mini #mini-take:enabled').waitFor();
      assert.equal((await path()).word, before.word);
      await page.locator('#mini button.mini-word[data-action="entry.open"]').click();
      const destination = `word:${before.word}`;
      await page.locator(`#sheet[data-node=${JSON.stringify(destination)}]`).waitFor();
      await page.locator('#mini').waitFor({ state: 'detached' });
      assert.equal(await page.locator('#sheet').getAttribute('data-node'), destination);
      assert.equal(cardsFor(await readAppRecord(page), before.word).length, 0, 'Reopening does not save again');
      return { taps, entry: entry.node, word: before.word, before, asking, saved, undone, band: { rows: band.rows.map((row) => `${row.part}@${Math.round(row.top)}`), entry: [Math.round(band.entry.width), Math.round(band.entry.height)] } };
    });

    await run('G6-sentence-row', DESK, async (page) => {
      await openArticle(page, ARTICLE);
      await setUpDeviceTutor(page); // precondition now (Hfix-1B, item 11): a tutor set up, so the pane offers Ask the tutor
      await tapToken(page, SUBURB);
      const row = await page.evaluate(() => ({
        bar: [...document.querySelectorAll('.teacher-door, #reader-context-save, #reader-teacher, #reader-sentence-practice')]
          .filter((n) => !n.closest('#mini') && n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden').length,
        label: document.querySelector('#mini .mini-sentence .mini-sentence-label')?.innerText.trim() ?? null,
        quote: document.querySelector('#mini .mini-sentence .mini-sentence-quote')?.textContent ?? null,
      }));
      assert.equal(row.bar, 0, 'a sentence bar shows when a word is chosen');
      // one named door (round 4, T5): it names itself and shows the sentence's own start
      assert.equal(row.label, 'Study this sentence', `the popup's sentence door: ${JSON.stringify(row)}`);
      assert(row.quote?.startsWith('ダマスカス郊外'), `the door does not show its sentence: ${JSON.stringify(row)}`);
      await page.locator('#mini #mini-sentence-open').click();
      const pane = await page.evaluate(() => ({
        marked: document.querySelector('#mini .mini-sentence-pane:not([hidden]) .mini-sentence-full mark')?.textContent ?? null,
        choices: [...document.querySelectorAll('#mini .mini-sentence-pane .mini-sentence-action-name')].map((n) => n.textContent),
        // S · the sentence's keep is the one Save (button.save-one, Save · Saved ✓); it pinned "Save the sentence" with a hint line
        keep: (() => { const k = document.querySelector('#mini .mini-sentence-pane #reader-context-save'); return k && { one: k.matches('button.save-one[data-save-one]'), text: k.textContent }; })(),
      }));
      assert.deepEqual([pane.marked, pane.choices, pane.keep], ['郊外', ['Ask the tutor', 'Practice it'], { one: true, text: 'Save' }], `the sentence pane: ${JSON.stringify(pane)}`);
      // the sentence's own Save keeps it on the tutor page, in the reader, without making it the active sentence
      const unkept = await readAppRecord(page);
      await page.locator('#mini #reader-context-save').click();
      // SAVE (2026-11-11): the sentence's Save asks for its one place, the tutor page, and keeps it only on that pick
      await page.locator('#save-chooser-home').click();
      const kept = await waitForAppRecord(page, (r) => (r.teacherContexts?.entries || []).some((entry) => entry.sourceId === ARTICLE && entry.quote?.startsWith('ダマスカス郊外')),
        { description: 'the sentence kept on the tutor page' });
      assert.equal(kept.teacherContexts.activeRef ?? null, unkept.teacherContexts?.activeRef ?? null, 'Save the sentence made it the active sentence');
      assert.equal(await page.evaluate(() => document.body.dataset.view), 'reader', 'Save the sentence left the reader');
      await page.locator('#mini #reader-teacher').click();
      await page.waitForFunction(() => document.body.dataset.view === 'ai');
      const record = await readAppRecord(page);
      const active = record.teacherContexts?.entries?.find((entry) => entry.id === record.teacherContexts.activeRef);
      assert(active?.sourceId === ARTICLE && active.quote.startsWith('ダマスカス郊外') && active.target?.id === '郊外',
        `the tutor did not open on that sentence: ${JSON.stringify(active)}`);
      return { door: row.label, pane, quote: active.quote.slice(0, 20) };
    });

    await run('G6-sentence-below-seat-390', PHONE, async (page) => {
      const pageErrors = [], pageErrorDetails = [], networkEvents = [];
      const traceRequest = (event, request) => {
        if (/\/dict-v2\//u.test(request.url())) networkEvents.push({ event, phase: page.__verifierPhase || 'walk', url: request.url(), failure: request.failure()?.errorText || null });
      };
      page.on('request', (request) => traceRequest('request', request));
      page.on('requestfinished', (request) => traceRequest('finished', request));
      page.on('requestfailed', (request) => traceRequest('failed', request));
      page.on('pageerror', (error) => { pageErrors.push(error.message); pageErrorDetails.push({ phase: page.__verifierPhase || 'walk', message: error.message }); });
      await open(page);
      await page.locator('#shelf-body [data-passage="aozora:046605"] .shelf-open').first().click();
      const token = page.locator('#reader .tok[data-index="816"]');
      await token.waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(500);
      // the public fixture seats token 816 at the viewport top it had at article scroll 4716 before the ladder
      // (332 px down a 390×844 screen, its card below it); the page has grown, so the scroll is derived from the token.
      // 316 since 2026-12-30: the strip 層 stands on the redesigned bar, its top 3 px over the card's old foot, and the app
      // rightly moved the page those 3 px to keep the card clear. This fixture wants a card that has its room
      const fixture = await page.evaluate(() => {
        const t = document.querySelector('#reader .tok[data-index="816"]').getBoundingClientRect();
        const y = Math.round(t.top + scrollY - 316);
        window.scrollTo(0, y);
        return { y, top: document.querySelector('#reader .tok[data-index="816"]').getBoundingClientRect().top };
      });
      assert(Math.abs(fixture.top - 316) <= 1.5 && fixture.y > 0, `the fixture seats the word at 316 px: ${JSON.stringify(fixture)}`);
      await tapToken(page, 816, { scroll: false }); // G3 · a tap on the word the fixture seats, where it stands
      await page.waitForSelector('#mini #mini-sentence-open');
      await page.waitForTimeout(400);
      const seat = () => page.evaluate(() => {
        const anchor = document.querySelector('#reader .tok[data-index="816"]').getBoundingClientRect();
        const mini = document.querySelector('#mini'), card = mini.getBoundingClientRect();
        return {
          word: mini.querySelector('.mini-word')?.textContent,
          anchor: { top: anchor.top, bottom: anchor.bottom, left: anchor.left, right: anchor.right },
          card: { top: card.top, bottom: card.bottom,
            side: card.top >= anchor.bottom ? 'below' : card.bottom <= anchor.top ? 'above' : 'overlap' },
          sentence: mini.querySelector('.mini-sentence-pane')?.hidden === false,
          quote: mini.querySelector('.mini-sentence-full')?.textContent,
          scrollY,
        };
      });
      const word = await seat();
      assert.equal(word.word, '大丈夫', 'token 816 of やまなし opens its own word');
      assert.equal(word.scrollY, fixture.y, `The public below-word fixture keeps its article scroll (${fixture.y})`);
      assert.equal(word.card.side, 'below', `the public fixture must start with the word card below its anchor: ${JSON.stringify(word)}`);
      assert.equal(word.sentence, false, 'The public fixture starts on the word view');
      await page.locator('#mini #mini-sentence-open').click();
      await page.waitForTimeout(400);
      const sentence = await seat();
      assert.equal(sentence.sentence, true, 'Study this sentence opens the sentence view');
      assert.equal(sentence.quote, '大丈夫だ、安心しろ。', 'The sentence view carries the chosen public sentence');
      assert.equal(sentence.card.side, 'below', `opening a shorter sentence must keep the below-word seat: ${JSON.stringify({ word, sentence })}`);
      assert(Math.abs(sentence.card.top - word.card.top) <= 1,
        `opening a shorter sentence moved the below-word card's top: ${JSON.stringify({ word, sentence })}`);
      assert.equal(sentence.scrollY, word.scrollY, 'Opening the below-word sentence must not move the article scroll');
      assert.deepEqual(sentence.anchor, word.anchor, 'Opening the below-word sentence must not move its token anchor');
      assert.deepEqual(pageErrors, [], 'The public below-word sentence path must have no page errors');
      return { article: 'aozora:046605', index: 816, word, sentence, pageErrors };
    });

    for (const [label, viewport] of [['390', PHONE], ['320', NARROW]]) {
      await run(`G6-sentence-pane-seat-${label}`, viewport, async (page) => {
        // The static preview has no voice and no recording of this sentence.
        // Ask the real layer to render both host states. No audio is requested.
        const hostAnswers = [];
        let withVoice = false;
        await page.route(host.origin + '/api/voice-route.json', route => {
          hostAnswers.push(withVoice);
          return route.fulfill({ json: { schemaVersion: 1, voice: withVoice } });
        });
        const openWord = async (voice) => {
          withVoice = voice;
          const before = hostAnswers.length;
          await openArticle(page, ARTICLE);
          await setUpDeviceTutor(page);
          await tapToken(page, SUBURB);
          assert(hostAnswers.length > before && hostAnswers.slice(before).every(value => value === voice),
            'The sentence focus visit must see its own host answer');
        };
        const box = () => page.locator('#mini').evaluate((node) => {
          const r = node.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height,
            clipped: !!node.style.maxHeight, side: node.dataset.side, flow: node.dataset.flow,
            // G6 · the chrome's edge is the frame's foot: the scale thread stands under the bar as its second row
            chromeBottom: Math.max(...['#app > .chrome', '#app > .scale-thread'].map((sel) => {
              const edge = document.querySelector(sel);
              return edge && ['fixed', 'sticky'].includes(getComputedStyle(edge).position) ? edge.getBoundingClientRect().bottom : 0;
            })) };
        });
        const focused = () => page.evaluate(() => {
          const mini = document.querySelector('#mini'), active = document.activeElement;
          const r = active.getBoundingClientRect(), m = mini.getBoundingClientRect();
          return { id: active.id, inside: mini.contains(active), scrollY, documentFlow: mini.dataset.flow === 'document',
            listen: active.matches('button[data-voice-say="box-sentence"][aria-label="Listen"]'),
            control: { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
            popup: { top: m.top, bottom: m.bottom, left: m.left, right: m.right } };
        });
        const revealFrames = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        const checkSeat = async (word, sentence, label) => {
          if (sentence.flow === 'document') {
            const first = await openingLine(page);
            assert(first.height > first.readingBottom - word.top, 'a sentence that fits must keep the word seat');
            assert(first.shown && first.text === label && first.marked === label,
              'the headword and first full line must be visible on opening: ' + JSON.stringify(first));
          } else {
            assert(Math.abs(sentence.top - word.top) <= 1, 'opening the sentence moved the card: ' + JSON.stringify({ word, sentence }));
            assert(sentence.bottom <= viewport.height, 'the sentence card falls outside the screen: ' + JSON.stringify(sentence));
          }
        };
        const assertFocus = (seen, beforeScroll, expectedId = null) => {
          assert(seen.inside, `the focused sentence control must be inside the popup: ${JSON.stringify(seen)}`);
          if (expectedId) assert.equal(seen.id, expectedId, 'The sentence control keeps the intended focus');
          assert(seen.control.top >= seen.popup.top - 1 && seen.control.bottom <= seen.popup.bottom + 1
            && seen.control.left >= seen.popup.left - 1 && seen.control.right <= seen.popup.right + 1,
          `the focused sentence action must be wholly visible inside the popup: ${JSON.stringify(seen)}`);
          if (seen.documentFlow) {
            assert(seen.control.top >= 0 && seen.control.bottom <= viewport.height,
              'a focused action must be visible on the unfolded sentence');
          } else assert.equal(seen.scrollY, beforeScroll, 'A floating sentence must not move the article scroll');
        };
        const tab = async () => {
          await page.keyboard.press('Tab');
          await revealFrames();
        };
        const tabToAsk = async (position, voice) => {
          const listenMark = page.locator('#mini button[data-voice-say="box-sentence"]');
          assert.equal(await listenMark.count(), voice ? 1 : 0, 'the host determines whether Listen is offered');
          if (voice) {
            await tab();
            const listen = await focused();
            assertFocus(listen, position);
            assert(listen.listen, 'The sentence Listen button follows Back');
          }
          await tab();
          assertFocus(await focused(), position, 'reader-sentence-words');
          await tab();
          const ask = await focused();
          assertFocus(ask, position, 'reader-teacher');
          return ask;
        };
        await openWord(false);
        const quietScroll = await page.evaluate(() => scrollY);
        await page.locator('#mini #mini-sentence-open').click();
        await settleSentence(page);
        assertFocus(await focused(), quietScroll, 'mini-sentence-back');
        const quietAsk = await tabToAsk(quietScroll, false);

        await openWord(true);
        const word = await box();
        if (word.clipped && word.side === 'above') assert(Math.abs(word.top - word.chromeBottom) <= 1,
          'A clipped word card must meet the chrome edge, leaving no strip of cut title glyphs');
        // Ladder · D7 (the lead's ruling, 10-19): on a short glass the word's box may glide the text to make room for its kanji
        // rows as it opens (smoothly, unless motion is reduced); that is the box's own seat, so the article's place is read
        // once the text stands still, and opening the sentence must not move it from there
        await page.evaluate(() => new Promise((done) => { let last = scrollY, still = 0, frames = 0;
          const tick = () => { frames += 1; if (scrollY === last) still += 1; else { still = 0; last = scrollY; }
            if (still >= 6 || frames > 300) done(); else requestAnimationFrame(tick); };
          requestAnimationFrame(tick); }));
        const beforeScroll = await page.evaluate(() => scrollY);
        await page.locator('#mini #mini-sentence-open').click();
        await page.waitForTimeout(200); // ResizeObserver has placed the settled sentence view.
        const sentence = await box();
        const focus = await focused();
        assert.equal(await page.locator('#mini #mini-sentence-open').isVisible(), false,
          'The sentence door is hidden while its pane is open');
        await checkSeat(word, sentence, '郊外');
        assertFocus(focus, beforeScroll, 'mini-sentence-back');
        const askFocus = await tabToAsk(beforeScroll, true);
        assert.equal(await page.locator('#mini .mini-sentence-full mark').textContent(), '郊外');
        assert.equal(await page.locator('#mini #mini-take').isVisible(), false, 'The sentence view still offers the word Save');
        const before = await readAppRecord(page);
        await page.locator('#mini #reader-context-save').click();
        // SAVE (2026-11-11): the sentence's Save asks for its one place, the tutor page, and keeps it only on that pick
        await page.locator('#save-chooser-home').click();
        const kept = await waitForAppRecord(page, (r) => (r.teacherContexts?.entries || []).some((entry) => entry.sourceId === ARTICLE && entry.quote?.startsWith('ダマスカス郊外')));
        assert.equal(kept.teacherContexts.entries.filter((entry) => entry.sourceId === ARTICLE && entry.quote?.startsWith('ダマスカス郊外')).length, 1, 'Save the sentence keeps exactly one tutor entry');
        assert.equal(kept.teacherContexts.activeRef ?? null, before.teacherContexts?.activeRef ?? null, 'Save the sentence must not activate it');
        assert.equal(await page.evaluate(() => document.body.dataset.view), 'reader', 'Save the sentence must stay in the reader');
        await page.locator('#mini #mini-sentence-back').click();
        assert.equal(await page.locator('#mini #mini-take').isVisible(), true, 'Back to the word restores its Save');
        assert.equal(await page.locator('#mini .mini-sentence-pane').isVisible(), false, 'Back to the word hides the sentence view');
        // その has no kanji band: its shorter word card exposes the sentence view's clipped-focus regression.
        // 郊外's card still floats over the text (its band is a door into the entry): put it away first, as a finger
        // would have to, then tap the next word where it stands
        await page.locator('#mini').focus();
        await page.keyboard.press('Escape');
        await page.locator('#mini').waitFor({ state: 'detached' });
        await tapToken(page, 12); // tapToken centers the real article token before opening its word popup.
        const shortWord = await box();
        const shortScroll = await page.evaluate(() => scrollY);
        await page.locator('#mini #mini-sentence-open').click();
        await page.waitForTimeout(200);
        const shortSentence = await box();
        const shortFocus = await focused();
        await checkSeat(shortWord, shortSentence, 'その');
        assertFocus(shortFocus, shortScroll, 'mini-sentence-back');
        const shortAskFocus = await tabToAsk(shortScroll, true);
        await page.keyboard.press('Tab');
        await revealFrames();
        const practiceFocus = await focused();
        assertFocus(practiceFocus, shortScroll, 'reader-sentence-practice');
        await page.locator('#mini #reader-sentence-practice').click();
        await page.waitForFunction(() => document.body.dataset.view === 'sentence-practice');
        await page.locator('#sentence-practice-back').click();
        await page.waitForFunction(() => document.body.dataset.view === 'reader' && document.activeElement?.id === 'reader-sentence-practice');
        await page.waitForTimeout(200);
        const returnedFocus = await focused();
        assertFocus(returnedFocus, shortScroll, 'reader-sentence-practice');
        return { hostAnswers, quietAsk, word, sentence, focus, askFocus, shortWord, shortSentence, shortFocus, shortAskFocus, practiceFocus, returnedFocus, kept: 1, activeRef: kept.teacherContexts.activeRef ?? null };
      });

      await run(`G6-sentence-return-motion-${label}`, viewport, async (page) => {
        await installG6Observability(page);
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await openArticle(page, ARTICLE);
        const putAway = async () => {
          if (!await page.locator('#mini').count()) return;
          await page.locator('#mini').focus();
          await page.keyboard.press('Escape');
        };
        // の is a particle; ダマスカス is a name, whose popup opens through the lookup door once its dictionary
        // rows are in; その is a content word. All three must come back the same way.
        const problems = [], returns = {};
        for (const [index, text] of [[4, 'の'], [0, 'ダマスカス'], [12, 'その']]) {
          await tapToken(page, index);
          g6Phase(page, `token-${index}-sentence-door-visible`, 'waitForSelector("#mini #mini-sentence-open")');
          await page.waitForSelector('#mini #mini-sentence-open');
          await page.waitForTimeout(400); // the card has finished rising
          const left = await popupSeat(page), original = await readingPlace(page, index);
          assert.equal(left.word, text, `token ${index} of the fixture article`);
          // Ladder (the lead's ruling (c), 10-19: the box rides in the text's layer): the doors are tapped where they stand,
          // as a finger does. Playwright's click first scrolls its target into view; with the box in the text layer that
          // scroll moves the article (to 413 px here, then the practice view starts at 0), which no finger's tap does
          await tapWhereItStands(page, '#mini #mini-sentence-open');
          const practice = await reachSentenceButton(page, '#mini #reader-sentence-practice');
          await tapWhereItStands(page, '#mini #reader-sentence-practice');
          await g6Wait(page, `token-${index}-practice-view`, () => document.body.dataset.view === 'sentence-practice');
          g6Phase(page, `token-${index}-practice-back-tap`);
          await g6Tap(page, '#sentence-practice-back', null, () => page.locator('#sentence-practice-back').click());
          await g6Wait(page, `token-${index}-returned-reader`, () => document.body.dataset.view === 'reader');
          await g6Wait(page, `token-${index}-returned-practice-focus`, () => document.activeElement?.id === 'reader-sentence-practice', null, { timeout: 5_000 })
            .catch(() => {});
          await page.waitForTimeout(400);
          const focus = await popupFocus(page);
          const returned = await page.locator('#mini').count() ? await popupSeat(page) : null;
          returns[text] = { original, practice, focus, returned };
          if (focus.id !== 'reader-sentence-practice' || !focus.inside || !focus.shown) problems.push(`${text}: Practice is not focused and wholly visible inside the popup: ${JSON.stringify(focus)}`);
          if (practice.flow !== 'document' && focus.scrollY !== left.scrollY) problems.push(`${text}: the article moved from ${left.scrollY} to ${focus.scrollY}`);
          if (!returned?.sentence || returned.word !== text) problems.push(`${text}: its sentence pane did not reopen: ${JSON.stringify(returned)}`);
          else {
            g6Phase(page, `token-${index}-sentence-back-tap`);
            await reachSentenceButton(page, '#mini #mini-sentence-back');
            await tapWhereItStands(page, '#mini #mini-sentence-back');
            await page.waitForTimeout(200);
            const word = await popupSeat(page);
            const restored = await readingPlace(page, index);
            Object.assign(returns[text], { word, restored });
            if (word.sentence || word.word !== text || Math.abs((practice.flow === 'document' ? left : returned).top - word.top) > 1)
              problems.push(text + ': Back did not restore the word card: ' + JSON.stringify({ left, returned, word }));
            if (restored.glyph !== original.glyph || Math.abs(restored.y - original.y) > 8)
              problems.push(text + ': Back lost the tapped character: ' + JSON.stringify({ original, restored }));
          }
          await putAway();
        }
        // その once more: its sentence is opened by a second tap while the card is still rising
        await tapToken(page, 12);
        g6Phase(page, 'rising-setup-sentence-door-visible', 'waitForSelector("#mini #mini-sentence-open")');
        await page.waitForSelector('#mini #mini-sentence-open');
        await page.waitForTimeout(400);
        const settled = await popupSeat(page);
        await putAway();
        const point = (selector) => page.locator(selector).evaluate((node) => { const r = node.getClientRects()[0]; return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
        const tok = await point('#reader .tok[data-index="12"]');
        g6Phase(page, 'rising-token-first-tap');
        await g6Tap(page, '#reader .tok[data-index="12"]', tok, () => page.mouse.click(tok.x, tok.y));
        // Ladder (John, 10-19, a spec change): その (kana) shows its English under it first; the next tap, taken only once that
        // rung is seen, opens its box, and its sentence is opened while the card still rises
        await g6Wait(page, 'rising-token-gloss-or-popup', () => document.querySelector('#reader .tok[data-index="12"]')?.dataset.ladderRung === 'gloss' || !!document.getElementById('mini'));
        if (!(await page.locator('#mini').count())) {
          const again = await point('#reader .tok[data-index="12"] .tok-word');
          g6Phase(page, 'rising-token-popup-tap');
          await g6Tap(page, '#reader .tok[data-index="12"] .tok-word', again, () => page.mouse.click(again.x, again.y));
        }
        const door = await point('#mini #mini-sentence-open');
        g6Phase(page, 'rising-sentence-door-tap');
        await g6Tap(page, '#mini #mini-sentence-open', door, () => page.mouse.click(door.x, door.y));
        await g6Wait(page, 'rising-sentence-pane', () => document.querySelector('#mini .mini-sentence-pane')?.hidden === false);
        await page.waitForTimeout(500);
        const rising = await popupSeat(page);
        if (rising.sentence && rising.flow === 'document') {
          const first = await openingLine(page);
          if (first.height <= first.readingBottom - settled.top || !first.shown || first.text !== 'その' || first.marked !== 'その')
            problems.push('その: the rising sentence missed its opening line: ' + JSON.stringify(first));
        } else if (rising.scrollY !== settled.scrollY || !rising.sentence || Math.abs(rising.top - settled.top) > 1) {
          problems.push(`その: a sentence opened while the card rises is off the word card's seat: ${JSON.stringify({ settled, rising })}`);
        }
        assert.deepEqual(problems, [], 'Returning from Practice, and opening a sentence while the card rises, must land on the sentence pane at the word card\'s seat');
        return { returns, settled, rising, diagnostics: await g6Diagnostics(page) };
      });
    }

    await run('G7-version-switch', DESK, async (page) => {
      await openArticle(page, ARTICLE);
      const read = () => page.evaluate(() => ({
        choices: [...document.querySelectorAll('.version-toggle .version-choice')].map((b) => [b.innerText.replace(/\s+/gu, ' ').trim(), b.getAttribute('aria-pressed')]),
        caption: document.querySelector('.version-caption')?.textContent ?? null,
      }));
      const shown = await read();
      assert.deepEqual(shown.choices, [['Original · N1', 'true'], ['Simplified · N3', 'false']], `the switch: ${JSON.stringify(shown.choices)}`);
      // round 4 (John T4, "the explanaiton (that is too verbose"): the note behind the switch's ⓘ is one short line
      assert.equal(shown.caption, 'Simplified: the same story in easier Japanese.');
      await page.locator('.version-toggle .version-choice[aria-pressed="false"]').click();
      await page.waitForFunction(() => document.querySelector('.version-toggle .version-choice[aria-pressed="true"]')?.innerText.includes('Simplified'));
      await openArticle(page, THREE_PARAS);
      const none = await read();
      assert(none.choices.length === 0 && none.caption === null, `an article without a simplified version shows the switch: ${JSON.stringify(none)}`);
      return shown;
    });
    // round 4 review: on a phone each side of the switch and its ⓘ keep the 44px hit floor
    for (const [label, viewport] of [['390', PHONE], ['320', NARROW]]) {
      await run(`G7-version-switch-hit-${label}`, viewport, async (page) => {
        await openArticle(page, ARTICLE);
        const boxes = await page.evaluate(() => [...document.querySelectorAll('.version-toggle .version-choice, .version-toggle .version-help > summary')]
          .map((n) => { const r = n.getBoundingClientRect(); return { name: n.innerText.replace(/\s+/gu, ' ').trim() || n.getAttribute('aria-label'), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; }));
        assert.equal(boxes.length, 3, `the switch's controls: ${JSON.stringify(boxes)}`);
        for (const box of boxes) assert(box.w >= 44 && box.h >= 44, `a control of the version switch is under 44px: ${JSON.stringify(box)}`);
        return boxes;
      });
    }

    for (const [label, viewport] of [['390', PHONE], ['320', NARROW]]) {
      await run(`G8-reader-popup-motion-${label}`, viewport, async (page) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await openArticle(page, ARTICLE);
        await tapToken(page, SUBURB);
        const word = await page.evaluate(measureReaderMotion);
        assert(word.nodes > 100 && word.transitions > 0 && word.animations > 0, `motion check did not observe the reader and popup: ${JSON.stringify(word)}`);
        for (const group of ['topBar', 'tabBar', 'titleCard', 'bookmark', 'playBar', 'words', 'finished', 'popup']) {
          assert(word.covered[group] > 0, `motion check did not observe the reader's ${group}: ${JSON.stringify(word.covered)}`);
        }
        assert.deepEqual(word.violations, [], 'Reader and word popup may animate only transform and opacity');
        await page.locator('#mini #mini-sentence-open').click();
        const sentence = await page.evaluate(measureReaderMotion);
        assert.deepEqual(sentence.violations, [], 'The sentence popup may animate only transform and opacity');
        // the popup's own path, by its public controls: Save, its toast, then Add to a list and the sheet's Add
        await page.locator('#mini #mini-sentence-back').click();
        await page.locator('#mini #mini-take').click();
        // SAVE (2026-11-11): Save unfolds its chooser inside the card (it keeps nothing until a place is picked)
        await page.waitForSelector('#mini #vocabulary-list-popover.is-inline #vocabulary-list-new');
        const saved = await page.evaluate(measureReaderMotion);
        assert(saved.animations > word.animations - 1, `motion check did not observe the saved popup and its menu: ${JSON.stringify(saved.covered)}`);
        assert.deepEqual(saved.violations, [], 'The saved popup and its menu may animate only transform and opacity');
        await page.locator('#vocabulary-list-new').click();
        await page.waitForSelector('#vocabulary-list-popover #vocabulary-list-create');
        const lists = await page.evaluate(measureReaderMotion);
        assert.equal(lists.covered.listAdd, 1, `motion check did not observe the menu's Add: ${JSON.stringify(lists.covered)}`);
        assert.deepEqual(lists.violations, [], 'The menu may animate only transform and opacity');
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await page.locator('#dials-toggle').click();
        await page.waitForSelector('.dials .seg button');
        const settings = await page.evaluate(measureReaderMotion);
        assert(settings.covered.settings > 0, `motion check did not observe the text settings: ${JSON.stringify(settings.covered)}`);
        assert.deepEqual(settings.violations, [], 'The text settings may animate only transform and opacity');
        await page.locator('#dials-toggle').click();
        await focusToken(page, SUBURB);
        await page.keyboard.press('Shift+F10');
        await page.waitForSelector('#seal-strip');
        const menu = await page.evaluate(measureReaderMotion);
        assert.equal(menu.covered.menu, 1, `motion check did not observe the strip: ${JSON.stringify(menu.covered)}`);
        assert.deepEqual(menu.violations, [], 'The strip may animate only transform and opacity');
        return { word, sentence, saved, lists, settings, menu };
      });

      await run(`G9-japanese-line-breaks-${label}`, viewport, async (page) => {
        await openArticle(page, ARTICLE);
        await page.evaluate(() => document.fonts.ready);
        const title = await page.evaluate(measureJapaneseBreaks, '.reader-card h1.view-title');
        const article = await page.evaluate(measureJapaneseBreaks, '#reader');
        assert.equal(title.text, fixtureArticle.title, 'Lookup preserves the exact Japanese title');
        // the article's own text without its line ends: the cut tokens lack the spaces between Latin words, the reader
        // has printed them since 2026-12-27
        assert.equal(article.text, fixtureArticle.text.replace(/\n+/gu, ''), 'Kinsoku preserves the exact article text');
        assert(title.openings > 0 && title.closings > 0 && article.openings > 0 && article.closings > 0, 'The fixture must exercise opening brackets and closing punctuation in both title and article');
        assert.deepEqual(title.violations, [], 'Title punctuation must stay on the painted line of its neighboring word');
        assert.deepEqual(article.violations, [], 'Article punctuation must stay on the painted line of its neighboring word');
        assert.deepEqual(title.splitWords, [], 'Japanese lookup words in the title must not split across lines');
        return { title: { glyphs: title.glyphs, openings: title.openings, closings: title.closings }, article: { glyphs: article.glyphs, openings: article.openings, closings: article.closings } };
      });
    }

    await run('J1-jlpt-room-wording', DESK, async (page) => {
      await open(page);
      await openShelfTools(page);
      await page.evaluate(() => document.getElementById('mock-link').click());
      await page.waitForSelector('[data-exam-start]');
      const room = await page.evaluate(() => ({
        text: document.querySelector('#app main').innerText,
        chips: document.querySelectorAll('#app main .status-chip').length,
        levels: [...document.querySelectorAll('[data-exam-level]')].map((n) => ({ level: n.dataset.level || null, tests: n.querySelector('.exam-level-tests')?.textContent || '' })),
      }));
      await page.evaluate(() => document.querySelector('[data-exam-start]').click());
      await page.waitForSelector('.exam-confirm');
      await page.locator('.exam-confirm button', { hasText: /study/i }).first().click();
      await page.waitForSelector('.exam-paper');
      const question = await page.evaluate(() => document.querySelector('#app main').innerText);
      // S · no provenance in the learner's app (John, 2026-10-16): this pinned "a 未確認 chip on unreviewed tests"; the new
      // truth is no provenance chip or line in the room or a question — the review state stays in the form's record
      const leaks = [room.text, question].flatMap((t) => t.match(/.{0,20}(awaiting John|machine-checked|Made by AI|AI作成|Written by AI|AIが書きました|not yet checked|未確認|人の確認).{0,20}/giu) || []);
      assert.equal(leaks.length, 0, `diagnostic or provenance wording: ${leaks.join(' | ')}`);
      assert.equal(room.chips, 0, `${room.chips} provenance chips on the tests`);
      assert(room.levels.length === 5 && room.levels.every((l) => l.level && /\d/u.test(l.tests)), `level cards: ${JSON.stringify(room.levels)}`);
      return { chips: room.chips, levels: room.levels };
    });

    await run('K1-keyboard-roving', DESK, async (page) => {
      await openArticle(page, THREE_PARAS);
      const paragraphs = await page.evaluate(() => document.querySelectorAll('#reader .para-break').length + 1);
      assert.equal(paragraphs, 3, `fixture has ${paragraphs} paragraphs`);
      // start at the end of the title block: the title's own lookup words are prose lookup (Codex's
      // prose R4, one stop per block when it lands); this counts the reader from there to its close
      await page.evaluate(() => {
        const t = document.querySelector('h1.view-title');
        const last = [...t.querySelectorAll('button, a[href], [tabindex]')].at(-1);
        if (last) last.focus(); else { t.tabIndex = -1; t.focus(); }
      });
      // Since 2026-12-17 the key for the article's English stands over the text. This address has no recording and no voice,
      // so there is no Listen button (the ruling: no dead control), and this walk's learner has seen the word
      // demonstration, so there is no Look up. Pin the reader's controls and each paragraph, and their order: a stop more
      // or less is red.
      const stops = ['reader-english', 'dials-toggle', 'layers-mark', ...Array.from({ length: paragraphs }, (_, i) => `para-${i}`), 'read-fin'];
      const visited = [];
      for (const stop of stops) {
        await page.keyboard.press('Tab');
        const observed = await page.evaluate(() => {
          const active = document.activeElement;
          const paras = [...document.querySelectorAll('#reader [data-reader-prose][tabindex="0"]')];
          return paras.includes(active) ? `para-${paras.indexOf(active)}` : active?.id;
        });
        assert.equal(observed, stop, `Tab ${visited.length + 1} after the title`);
        visited.push(observed);
      }
      const first = page.locator('#reader [data-reader-prose][tabindex="0"]').first();
      const idle = await page.evaluate(() => ({ paragraphs: document.querySelectorAll('#reader [data-reader-prose][tabindex="0"]').length,
        buttons: document.querySelectorAll('#reader button.tok, #reader .tok[role="button"]').length }));
      assert.deepEqual(idle, { paragraphs, buttons: 0 }, 'idle prose must have one paragraph stop and no word buttons');
      await first.focus();
      await page.keyboard.press('Home');
      const walk = await page.evaluate(() => {
        const a = document.activeElement;
        return { index: a.dataset.index, name: a.getAttribute('aria-label'), word: a.querySelector('.tok-word')?.textContent.replace(/\s/gu, '') ?? '' };
      });
      await page.keyboard.press('ArrowRight');
      const right = await page.evaluate(() => document.activeElement?.dataset.index);
      await page.keyboard.press('End');
      const end = await page.evaluate(() => ({ index: document.activeElement?.dataset.index, para: document.activeElement?.dataset.para }));
      await page.keyboard.press('Home');
      const home = await page.evaluate(() => document.activeElement?.dataset.index);
      assert(Number(right) > Number(walk.index), `→ did not move forward (${walk.index} → ${right})`);
      assert(Number(end.index) > Number(right) && home === walk.index, `Home/End: ${JSON.stringify({ end, home, start: walk.index })}`);
      assert(walk.name && !/activation|word ·|読みと意味/u.test(walk.name), `a word is named by more than itself: "${walk.name}"`);
      return { paragraphs, presses: visited.length, visited, name: walk.name };
    });

    await run('A1-no-f1-audio', DESK, async (page) => {
      const requests = [];
      page.on('request', (r) => requests.push(r.url()));
      const manifests = [];
      page.on('response', async (response) => {
        if (/article-narration\.json/u.test(response.url())) manifests.push(await response.json().then((j) => j.voice ?? null).catch(() => 'unreadable'));
      });
      for (const id of [NARRATED, ARTICLE]) {
        await openArticle(page, id);
        const listen = page.locator('#listen-toggle');
        // the bar stands folded to its mark (one-hand 5a-ii): the mark opens it before its play control is pressed
        if (await listen.count()) {
          await page.locator('#listen-open').click();
          await page.waitForSelector('.listen-row.play-bar[data-open="true"]', { timeout: 5000 });
          if (await listen.isEnabled()) { await listen.click(); await page.waitForTimeout(1500); }
        }
      }
      const listenText = await page.evaluate(() => document.querySelector('.listen-row')?.innerText ?? '');
      const f1 = requests.filter((u) => /\/audio\/(narration|w)\/f1\//u.test(u));
      assert.equal(f1.length, 0, `F1 clips requested: ${f1.slice(0, 3).join(', ')}`);
      assert(!manifests.includes('f1'), 'a narration manifest naming F1 was loaded');
      assert(!/\bF1\b/u.test(listenText), `the listen row names F1: ${listenText}`);
      return { f1Requests: 0, narrationManifests: manifests, listenText };
    }, () => { try { localStorage.setItem('kairo-rec-voice-v1', 'f1'); } catch { /* storage refused */ } });

    await browser.close();
  }
} finally {
  await host.close();
  const acceptance = scopeResult({ expected: engines.flatMap(engine => selectedDesign.cases.map(id => `${engine}/${id}`)),
    observed: results.map(row => `${row.engine}/${row.name}`), passed: results.every(row => row.passed), diagnostic: selectedDesign.diagnostic });
  const receipt = {
    schemaVersion: 2, runId, requestedScope: selectedDesign.scope, engines, ...acceptance,
    artifactSha256: manifest.artifactSha256, gitSha: manifest.gitSha, sourceDirty: manifest.sourceDirty,
    verifierSha256,
    control: g6SentenceDoorControl ? 'block exactly the fourth sentence-door click (the rising-card path); no extra tap or wait' : withControl ? (spacingOnly ? '8px padding after the actual 郊外 token' : '8px token padding; rt and ruby::before forced to 0.46em') : null,
    scope: fixesOnly ? 'R1 fragment spacing, W2 saved page return, G6 pinned below seat, and G8 motion coverage only; other design gates not run' : spacingOnly ? 'R1 actual inline-fragment widths and same-line printed-token gaps at 1368/390 only; no other design gates' : 'Design pass steps 1–2: reader token flushness, readability, first screen; shelf wording, first story and text-first cards; no F1 audio; glance pass: the study tools behind one button, a one-line title block, no clipped row at 320/390/1368, the silent fresh-record word demonstration with no permanent tip, ダマスカス savable, one word one card; reader lane: reading then stage shows the meaning, the word menu saves one card, Save is one tap with Undo, the menu by keyboard, the lists popover, the sentence row and phone seating, sentence Save without activation, the version switch with 44px hit boxes, transform/opacity-only motion across the reader room and the popup Save and list path, the same one path in the galaxy, return from Practice on lookup and content words with motion enabled, a public below-word sentence seat with unchanged anchor and article scroll, and Japanese punctuation line breaks with source text preserved',
    browserVersions,
    selectedScope: g6SentenceDoorControl ? 'G6/320 single sentence-door negative control only; diagnostic, never full acceptance' : fixesOnly ? 'Six exact changed or diagnosed design cases per engine' : spacingOnly ? 'R1 spacing only, both viewport sizes' : g3Only ? 'G3 demonstration, stage, keyboard and prose; older design gates not run' : 'all design gates',
    results,
    passed: acceptance.fullAcceptance,
  };
  writeFileSync(resolve(evidence, 'design-reader-shelf.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log(`${results.filter((r) => r.passed).length}/${results.length} passed · evidence ${evidence}`);
  process.exitCode = acceptance.exitCode;
}
