/**
 * The fast answers (the owner, 2026-12-22): on a turned card a tap on its right side, or a swipe right, is 正解 (Good);
 * a tap on its left side, or a swipe left, is もう一度 (Again). They stand beside the grade buttons, never in their place:
 * the four grades and their dates stay where they are.
 *
 * What a fast answer is not, because the back of a card is also a page to read:
 *   - the middle half of the card answers nothing;
 *   - a tap that something on the card already answers (a word, a button, a fold, a link) stays that thing's own;
 *   - a hold, a scroll, a drag, a second finger or a tap over selected text answers nothing;
 *   - the tap that turned the card, and one right on its heels, answers nothing.
 *
 * One pair of listeners on the document serves a room. The room says which card is turned and what an answer does.
 */
/** how much of the card, from each edge, answers */
export const SIDE = 0.25;
/** a tap this soon after a touch on a card that was not yet turned is that touch's echo */
export const SETTLE_MS = 400;
/** held longer than this it is a hold, not a tap */
const TAP_MS = 350;
const SLOP = 10;
/** the deck player's own swipe law: more than 90px, and at least twice as far sideways as down */
export const SWIPE_PX = 90;

const CONTROLS =
  'button, a, summary, label, input, textarea, select, audio, video, dialog, [contenteditable], [role="button"], [role="link"], [role="dialog"]';

/** the answer a point on the card gives: 'good' on the right side, 'again' on the left, null between */
export function sideOf(x, { left, width }) {
  if (!(width > 0) || !Number.isFinite(x)) return null;
  const at = (x - left) / width;
  if (at < 0 || at > 1) return null;
  return at >= 1 - SIDE ? 'good' : at <= SIDE ? 'again' : null;
}

/** the answer a finished drag gives, by the player's swipe law */
export function swipeOf(dx, dy) {
  return Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy) ? (dx > 0 ? 'good' : 'again') : null;
}

/**
 * @param {Document} doc
 * @param {object} room
 * @param {() => ({ key: unknown, surface: Element, avoid?: string } | null)} room.turned the turned card that may be
 *   answered now: `key` is its identity, `surface` what is tapped, `avoid` the parts of it that answer nothing
 * @param {(answer: 'good' | 'again') => void} room.answer
 * @param {boolean} [room.swipe] also read swipes here (the deck player reads its own, with the card under the finger)
 * @param {() => number} [room.now]
 */
export function quickAnswers(doc, { turned, answer, swipe = false, now = () => Date.now() }) {
  let down = null;
  let unturnedAt = -Infinity;
  const view = doc.defaultView;
  const selecting = () => view?.getSelection?.()?.isCollapsed === false;
  const same = (card) => card && down && card.key === down.key && card.surface === down.surface;

  doc.addEventListener(
    'pointerdown',
    (e) => {
      // read before the room's own listeners: a press that closes a slip or a popover is not an answer
      const card = turned();
      const at = now();
      const early = at - unturnedAt < SETTLE_MS;
      if (!card) unturnedAt = at;
      down = null;
      if (!card || early || e.isPrimary === false || (e.button ?? 0) !== 0 || selecting()) return;
      const target = e.target;
      if (!card.surface.contains(target) || target.closest?.(CONTROLS) || (card.avoid && target.closest?.(card.avoid))) return;
      down = { ...card, id: e.pointerId, x: e.clientX, y: e.clientY, at, moved: false };
    },
    true,
  );
  doc.addEventListener(
    'pointermove',
    (e) => {
      if (down?.id === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) > SLOP) down.moved = true;
    },
    { passive: true },
  );
  doc.addEventListener(
    'pointerup',
    (e) => {
      const card = turned();
      if (!card) unturnedAt = now();
      if (!swipe || !down || down.id !== e.pointerId) return;
      const by = swipeOf(e.clientX - down.x, e.clientY - down.y);
      if (!by || !same(card) || selecting()) return;
      down = null;
      answer(by);
    },
    true,
  );
  doc.addEventListener('pointercancel', () => (down = null), true);
  // on the bubble: a word, a fold or a control that answers its own click has stopped it before it gets here
  doc.addEventListener('click', (e) => {
    const from = down;
    if (!from) return;
    const card = turned();
    const mine = same(card);
    down = null;
    if (!mine || e.defaultPrevented || !e.detail || from.moved || selecting()) return;
    if (now() - from.at > TAP_MS || Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLOP) return;
    const side = sideOf(from.x, from.surface.getBoundingClientRect());
    if (side) answer(side);
  });
}
