/** Selected Japanese, read when its button is pressed.
 *
 * Select Japanese anywhere and one small button stands beside it, "Listen" or 読む by the interface language. Pressed, it
 * says the selection through the voice seam; pressed again while that is being said, it stops it. Nothing here speaks by
 * itself, and nothing on the page changes what a tap does.
 *
 * It is what stays of the ear (modules/ear.mjs, 2026-11-11 to 2026-12-22). The owner found the 耳 "not really serving a
 * purpose" and had it taken off every screen; its gestures (a tap that reads the next thing touched, a hold, a resting
 * pointer, Option-click) went with it, since a sound now comes only from a speaker button that is pressed. */
import { isJapaneseEnough } from './nihongo-speech/audio/speech-text.mjs';
import { VOICE_LINE_STANDS_MS, VOICE_WORDS, voiceLineOf } from './voice-lines.mjs';
import { spokenSentences, voiceKeyOf } from './voice-seam.mjs';

/** A read that ended this way had nothing to say: no line. */
const QUIET_ENDS = new Set(['nothing-to-say', 'not-japanese', 'aborted']);
/** The voice layer's own limit ran out (voice-layer.mjs, FIRST_CLIP_MS): the sentence had not begun to sound. Not the server
 * saying it is busy: that is 'voice-unavailable', in the seam's own words. */
export const VOICE_SLOW = 'ear-too-slow';
/** The one plain line for a cause, in the interface language. `plain.line(reason)`: the voice layer's own (it knows when
 * today's limit resets); without it the module's. */
export function noVoiceLine(reason, tx, plain = null) {
  const own = reason && plain?.line ? plain.line(reason) : '';
  return own || tx(...voiceLineOf(reason));
}

/* ------------------------------------------------------------------ what is read */
const SKIP_TAGS = new Set(['RT', 'RP', 'SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'DATALIST', 'CANVAS', 'IFRAME', 'TITLE', 'DESC', 'MATH', 'OBJECT', 'VIDEO', 'AUDIO']);
/** Fields: what is typed into them never leaves the device, whatever they stand in. */
const FIELD_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'DATALIST']);
const JAPANESE_LETTER = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const BARE_RUN = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー々〆ヶ]+/gu;

const tagOf = (node) => String(node?.tagName || '').toUpperCase();
const attr = (node, name) => (typeof node?.getAttribute === 'function' ? node.getAttribute(name) : null);
const hasClass = (node, name) => !!node?.classList?.contains?.(name);
const inside = (outer, node) => { for (let at = node; at; at = at.parentNode) if (at === outer) return true; return false; };
const hasJapanese = (text) => JAPANESE_LETTER.test(String(text || ''));
const isOwn = (node) => attr(node, 'data-read-selection') !== null;
const isEditable = (node) => FIELD_TAGS.has(tagOf(node)) || ['', 'true', 'plaintext-only'].includes(attr(node, 'contenteditable') ?? 'no');
const isHiddenText = (node) => node.hidden || attr(node, 'aria-hidden') === 'true' || hasClass(node, 'visually-hidden');
const isNote = (node) => hasClass(node, 'say-note') || hasClass(node, 'voice-note') || attr(node, 'data-reader-annotation') === 'true';
/** The app's own controls inside a passage (a listen mark, a button, an icon's glyph): masked out of what is sent. A link
 * in running text is a word of its sentence and stays. */
const MASKED_ROLES = new Set(['button', 'switch', 'checkbox', 'radio', 'tab', 'option', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'treeitem']);
/** The app's listen controls: their glyph (音, 聞く) is an icon. */
const LISTEN_CLASSES = ['voice-say', 'play-mark', 'kp-listen', 'mini-voice', 'say'];
const MASKED_CLASSES = [...LISTEN_CLASSES, 'icon-button'];
const isAppControl = (node) => tagOf(node) === 'BUTTON' || MASKED_ROLES.has(String(attr(node, 'role') || '').toLowerCase()) ||
  MASKED_CLASSES.some((name) => hasClass(node, name));
/** A selection the chip never offers to read: one that lies in, starts in, ends in or spans a card's question face, where
 * the only voice is the card's own control (the lead's ruling, 2026-11-12). The app says where such a face is:
 * context.onQuestion(element). An app that cannot tell leaves the selection closed. */
export function selectionClosed(range, context = {}) {
  if (!range) return false;
  const on = (node) => {
    const element = node?.nodeType === 3 ? node.parentElement || node.parentNode : node;
    if (element?.nodeType !== 1) return false;
    try { return !!context.onQuestion?.(element); } catch { return true; }
  };
  if ([range.startContainer, range.endContainer, range.commonAncestorContainer].some(on)) return true;
  const common = range.commonAncestorContainer;
  const stack = [...((common?.nodeType === 3 ? common.parentNode : common)?.childNodes || [])];
  while (stack.length) {
    const node = stack.pop();
    if (node?.nodeType !== 1) continue;
    if (typeof range.intersectsNode === 'function' && !range.intersectsNode(node)) continue;
    if (on(node)) return true;
    stack.push(...(node.childNodes || []));
  }
  return false;
}

/** Japanese a voice can say: each sentence by the seam's one rule (voice-seam.mjs, spokenText: whole when it is Japanese
 * through and through, its English left out when mixed); and a lone character ("門 Products") when that is all the
 * Japanese there is. */
const JA_MARK = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー々〆ヶ、。・「」『』（）！？〜～…]';
const AROUND_JAPANESE = new RegExp(`\\s+(?=${JA_MARK})|(?<=${JA_MARK})\\s+`, 'gu');
/** Spaces the page sets between Japanese words (word spans, line joins) are not read. */
const tidy = (text) => String(text).replace(AROUND_JAPANESE, '');
export function speakable(text) {
  return speakableRaw(text).map((sentence) => ({ ...sentence, text: tidy(sentence.text) })).filter((sentence) => sentence.text);
}
function speakableRaw(text) {
  const raw = String(text ?? '');
  if (!hasJapanese(raw)) return [];
  const spoken = spokenSentences(raw);
  if (spoken.length) return spoken;
  const bare = (raw.match(BARE_RUN) || []).join('、');
  return bare && isJapaneseEnough(bare) ? [{ text: bare }] : [];
}

/** The text nodes of `root` a learner reads as its words, in order: no readings above words, no notes, nothing hidden
 * (unless `keep` is inside it: what is selected is what is seen), never a field or anything in one, and nothing inside
 * one of the app's own controls. */
function textNodes(root, keep = null) {
  const out = [];
  if (isEditable(root)) return out;
  const visit = (node) => {
    if (node.nodeType === 3) { if (node.nodeValue) out.push(node); return; }
    if (node.nodeType !== 1) return;
    if (node !== root) {
      if (SKIP_TAGS.has(tagOf(node)) || isEditable(node) || isOwn(node) || isNote(node) || isAppControl(node)) return;
      if (isHiddenText(node) && !(keep && inside(node, keep))) return;
    }
    for (const child of node.childNodes || []) visit(child);
  };
  visit(root);
  return out;
}
/** The words a selection holds, as the page shows them: no readings above words, no notes, nothing hidden. */
export function rangeText(range) {
  const common = range.commonAncestorContainer;
  const root = common?.nodeType === 3 ? common.parentNode : common;
  if (!root) return '';
  let out = '';
  for (const node of textNodes(root, common?.nodeType === 3 ? common : null)) {
    if (typeof range.intersectsNode === 'function' && !range.intersectsNode(node)) continue;
    const from = node === range.startContainer ? range.startOffset : 0;
    const to = node === range.endContainer ? range.endOffset : node.nodeValue.length;
    out += node.nodeValue.slice(from, to);
  }
  return out;
}
/** A short string that names a text, for a voice key: stable, no spaces. */
function digest(text) {
  let a = 0x811c9dc5, b = 0x01000193;
  for (const ch of String(text)) {
    const code = ch.codePointAt(0);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b + code, 0x5bd1e995) >>> 0;
  }
  return a.toString(36) + b.toString(36).slice(0, 3);
}
/** The voice key: a sentence of an article keeps article:<id>; text a listen mark reads keeps that mark's key (a replay of
 * what it said is free); any other text one key per screen and passage, so a replay is free and one passage keeps one
 * narrator. The `ear.` in that last key is the name the clips kept on his devices already have. */
function keyOf(node, passage, context) {
  let article = null;
  try { article = context.articleOf?.(node) || null; } catch { /* no article here */ }
  if (article) return voiceKeyOf('article', article);
  let mark = null;
  try { mark = context.keyFor?.(node) || null; } catch { /* no mark here */ }
  if (mark) return mark;
  return voiceKeyOf('word', `ear.${String(context.view || 'app').replace(/[^\w-]/g, '') || 'app'}.${digest(passage)}`);
}

/* ------------------------------------------------------------------ the look */
export const READ_SELECTION_CSS = `
.read-selection { position: fixed; z-index: 2147483000; min-width: 44px; height: 32px; padding: 0 10px; border-radius: 3px; border: 1px solid var(--red);
  background: var(--print-white, var(--ground-0, var(--color-paper, var(--ground)))); color: var(--red); font: 500 15px/1 "Hiragino Mincho ProN", "Noto Serif JP", var(--serif, serif);
  box-shadow: 0 1px 0 color-mix(in oklab, var(--ink) 18%, transparent), 0 8px 18px -10px color-mix(in oklab, var(--ink) 50%, transparent); cursor: pointer; -webkit-user-select: none; user-select: none; }
.read-selection-why { position: fixed; left: var(--read-selection-why-left, 16px); top: var(--read-selection-why-top, 56px); z-index: 2147483000; box-sizing: border-box;
  width: max-content; max-width: calc(100vw - 32px); padding: 6px 10px; border-radius: 3px; white-space: normal; overflow-wrap: anywhere;
  font: 13px/1.35 "Hiragino Sans", "Noto Sans JP", var(--sans, sans-serif); color: color-mix(in oklab, var(--ink) 82%, transparent);
  background: color-mix(in oklab, var(--print-white, var(--ground-0, var(--color-paper, var(--ground)))) 94%, transparent);
  box-shadow: 0 0 0 1px color-mix(in oklab, var(--ink) 26%, transparent), 0 6px 14px -8px color-mix(in oklab, var(--ink) 40%, transparent); pointer-events: none; }
.read-selection-why[hidden] { display: none; }
`;

/* ------------------------------------------------------------------ the wiring */
/** Install it in `doc`. `speak(passage, done)` says a passage ({ element, text, sentences, voiceKey, key }) through the voice
 * seam and returns its handle ({ stop() }); `done(outcome, reason)` is called once when it ends. `cannot(passage)` names why
 * there is no voice right now, or null; `offered(passage)` is false where no button stands at all (an address with no
 * voice). `context()` gives { view, articleOf, keyFor, onQuestion }.
 * Returns { stop }: the screen changed, or the app stopped every sound. */
export function installReadSelection({ doc, tx, speak, cannot = () => null, offered = () => true, context = () => ({}), plain = null }) {
  const view = doc.defaultView;
  if (!doc.getElementById('read-selection-style')) {
    const style = doc.createElement('style');
    style.id = 'read-selection-style';
    style.textContent = READ_SELECTION_CSS;
    doc.head.append(style);
  }
  const ctx = () => { try { return context() || {}; } catch { return {}; } };
  const own = (tag, className) => {
    const node = doc.createElement(tag);
    node.className = className;
    node.setAttribute('data-read-selection', '');
    node.hidden = true;
    return node;
  };
  const chip = own('button', 'read-selection');
  chip.type = 'button';
  const why = own('span', 'read-selection-why');
  why.setAttribute('role', 'status');

  let picked = null; // { text, node, range }
  let current = null; // { key, handle, ended }
  let whyTimer = 0, chipTimer = 0;
  const hideWhy = () => { view.clearTimeout(whyTimer); why.hidden = true; };
  const hideChip = () => { chip.hidden = true; picked = null; hideWhy(); };
  function stopCurrent() {
    const was = current;
    current = null;
    if (was && !was.ended) { was.ended = true; try { was.handle?.stop?.(); } catch { /* already gone */ } }
  }
  /** No voice: one line under the chip, inside the screen with 16 px on each side, for as long as a control's line stands. */
  function sayWhy(reason) {
    if (chip.hidden || !chip.isConnected) return;
    if (!why.isConnected) doc.body.append(why);
    why.textContent = noVoiceLine(reason, tx, plain);
    why.hidden = false;
    const r = chip.getBoundingClientRect(), side = 16;
    const width = Math.min(view.innerWidth - 2 * side, why.getBoundingClientRect().width || view.innerWidth);
    const below = r.bottom + 6 + 40 <= view.innerHeight ? r.bottom + 6 : Math.max(side, r.top - 46);
    why.style.setProperty('--read-selection-why-top', `${Math.round(below)}px`);
    why.style.setProperty('--read-selection-why-left', `${Math.round(Math.max(side, Math.min(r.left, view.innerWidth - side - width)))}px`);
    view.clearTimeout(whyTimer);
    whyTimer = view.setTimeout(hideWhy, VOICE_LINE_STANDS_MS);
  }
  function read(passage) {
    const again = current && !current.ended && current.key === passage.key;
    stopCurrent();
    hideWhy();
    if (again) return;
    let reason = null;
    try { reason = cannot(passage); } catch { reason = 'speak-failed'; }
    if (reason) { sayWhy(reason); return; }
    const mine = { key: passage.key, handle: null, ended: false };
    current = mine;
    const done = (outcome, code) => {
      if (mine.ended) return;
      mine.ended = true;
      if (current === mine) current = null;
      if (outcome === 'error' && code && !QUIET_ENDS.has(code)) sayWhy(code);
    };
    try { mine.handle = speak(passage, done); } catch { done('error', 'speak-failed'); }
  }

  chip.addEventListener('pointerdown', (event) => event.preventDefault());
  chip.addEventListener('mousedown', (event) => event.preventDefault());
  chip.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    // a card turned to its question side under the selection since the chip was offered: nothing is read there
    if (!picked || picked.node?.isConnected === false || picked.range.collapsed ||
        selectionClosed(picked.range, ctx())) { hideChip(); return; }
    const sentences = speakable(picked.text);
    if (!sentences.length) return;
    const anchor = picked.node?.nodeType === 3 ? picked.node.parentNode : picked.node;
    read({ element: anchor, text: picked.text, sentences, voiceKey: keyOf(anchor, picked.text, ctx()), key: `sel:${picked.text}` });
  });
  doc.addEventListener('selectionchange', () => {
    // Old text must not remain actionable during the debounce interval.
    hideChip();
    view.clearTimeout(chipTimer);
    chipTimer = view.setTimeout(() => {
      const selection = view.getSelection?.();
      if (!selection || selection.isCollapsed || !selection.rangeCount) { hideChip(); return; }
      const range = selection.getRangeAt(0);
      let text = '';
      try { text = rangeText(range); } catch { text = selection.toString(); }
      const node = range.commonAncestorContainer;
      const element = node?.nodeType === 3 ? node.parentNode : node;
      // a selection that lies in, starts in, ends in or spans a card's question face: no chip (the only voice there is the
      // card's own control)
      if (!hasJapanese(text) || !element || element.closest?.('[data-read-selection], input, textarea, select, [contenteditable=""], [contenteditable="true"]') || selectionClosed(range, ctx()) ||
          !offered({ sentences: speakable(text), voiceKey: keyOf(element, text, ctx()) })) { hideChip(); return; }
      const boxes = [...range.getClientRects()].filter((box) => box.width || box.height);
      const box = boxes[boxes.length - 1] || range.getBoundingClientRect();
      if (!chip.isConnected) doc.body.append(chip);
      picked = { text, node, range };
      chip.setAttribute('aria-label', tx(...VOICE_WORDS.selection));
      chip.title = tx(...VOICE_WORDS.selection);
      // the chip's own word follows the interface language, as the seals' captions do (M13)
      chip.textContent = tx('読む', 'Listen');
      chip.lang = chip.textContent === 'Listen' ? 'en' : 'ja';
      chip.hidden = false;
      const width = chip.offsetWidth || 48, height = chip.offsetHeight || 32;
      const left = Math.max(8, Math.min(view.innerWidth - width - 8, box.right + 6));
      let top = box.bottom + 8;
      if (top + height > view.innerHeight - 8) top = Math.max(8, box.top - height - 8);
      chip.style.left = `${Math.round(left)}px`;
      chip.style.top = `${Math.round(top)}px`;
    }, 120);
  });
  view.addEventListener('scroll', () => { if (!chip.hidden) hideChip(); }, { capture: true, passive: true });

  return {
    stop() {
      // a selection belongs to the face where it was made
      view.clearTimeout(chipTimer);
      hideChip();
      stopCurrent();
    },
  };
}
