/** May the text move under a tapped word? Only where its card has no room beside it, and then by what the card records.
 *
 * Ladder D7 (a822449cd, 2026-10-19): every kanji row of a word's card must show without a scroll inside the card, and the
 * card covers neither the word nor its reading. Where the room above and the room below the word are both too small even
 * for the compact card, the text moves by the least that makes one of them large enough, and the card carries that number
 * (data-glide). verify-word-grammar.mjs measures the rule at three heights (L.d7); this is the same measure for the checks
 * that tap one word in passing. Since the tabs stand at the foot of the reader the room at 390 × 844 is small enough for it.
 *
 * And where the whole card lacks only a few px (FEW_PX at the most), the text moves by just those and the card stands whole
 * (2026-12-27: its last row stood under the cut for 2 to 6 px).
 *
 * A move with room to spare, one the card does not record, or one further than the card needs is a fault, as before. */

/** The most the text may move only to show the whole card where its kanji rows had room already (placeFloating's limit). */
const FEW_PX = 24;

/** The word as it stands just before the tap that opens its card (its reading over it, its English under it): the room
 * above it and below it. */
export async function roomsBesideWord(word) {
  return word.evaluate((node) => {
    const edge = (selector, side, fallback) => {
      const bar = document.querySelector(selector);
      if (!bar) return fallback;
      const style = getComputedStyle(bar);
      if (!['fixed', 'sticky'].includes(style.position) || style.display === 'none') return fallback;
      const box = bar.getBoundingClientRect();
      return box.height ? box[side] : fallback;
    };
    const ceiling = Math.max(8, edge('#app > .chrome', 'bottom', 0), edge('#app > .scale-thread', 'bottom', 0));
    const floor = Math.min(edge('#primary-tabs', 'top', innerHeight), edge('.listen-row', 'top', innerHeight), innerHeight) - 8;
    const range = document.createRange();
    const boxes = [node.getBoundingClientRect()];
    for (const rt of node.querySelectorAll('rt')) {
      if (rt.classList.contains('hidden-rt')) continue;
      range.selectNodeContents(rt);
      boxes.push(rt.getBoundingClientRect(), ...range.getClientRects());
    }
    const seen = boxes.filter((box) => box.height > 0.5);
    const top = Math.min(...seen.map((box) => box.top)), bottom = Math.max(...seen.map((box) => box.bottom));
    const mark = document.getElementById('layers-mark');
    const markBox = mark && !mark.dataset.docked ? mark.getBoundingClientRect() : null;
    return { above: Math.round(top - 10 - ceiling), below: Math.round(floor - (bottom + 10)), bottom,
      up: Math.round(scrollY), down: Math.round(document.documentElement.scrollHeight - innerHeight - scrollY),
      mark: markBox?.height ? { top: markBox.top, left: markBox.left, right: markBox.right } : null };
  });
}

/** The page's own smooth scroll has ended: the same scroll offset for six frames. */
export async function pageAtRest(page) {
  await page.evaluate(() => new Promise((done) => {
    let last = scrollY, still = 0, frames = 0;
    const tick = () => {
      frames += 1;
      if (scrollY === last) still += 1; else { still = 0; last = scrollY; }
      if (still >= 6 || frames > 300) done(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}

/** The open card, once it stands: its whole height; the height it must show, which is its last kanji row and, for a compact
 * card, the depth its fade needs under that row once it is cut (is-cut, read with the class set and taken off again in one
 * step); whether it is compact; and the move it records. */
export async function cardSeat(page) {
  return page.evaluate(() => {
    const card = document.getElementById('mini');
    if (!card) return null;
    const box = card.getBoundingClientRect(), compact = card.classList.contains('is-compact');
    const whole = Math.round(card.scrollHeight + box.height - card.clientHeight), cut = card.classList.contains('is-cut');
    if (compact) card.classList.add('is-cut');
    const web = card.querySelector(':scope > .mini-web')?.getBoundingClientRect();
    const must = web ? Math.round(web.bottom - card.getBoundingClientRect().top + card.scrollTop) : null;
    if (!cut) card.classList.remove('is-cut');
    return { left: box.left, right: box.right, compact, cut, glide: card.dataset.glide ?? null, whole, must };
  });
}

/** `up` is how far the word's glyphs rose on the glass (their bottom before, less their bottom after). */
export function wordKeptItsPlace(rooms, seat, up) {
  if (!rooms || !seat || !Number.isFinite(up)) return { ok: false, why: 'not measured', up };
  if (seat.glide === null) return { ok: Math.abs(up) < 2, why: 'the card records no move', up };
  const underMark = rooms.mark && seat.left < rooms.mark.right && seat.right > rooms.mark.left;
  const below = underMark ? Math.min(rooms.below, Math.round(rooms.mark.top - 8 - (rooms.bottom + 10))) : rooms.below;
  const room = Math.max(rooms.above, below);
  // the kanji rows had no room; or the whole card lacked a few px, stands whole now, and the text moved no further than that
  const few = !seat.cut && seat.whole > room && seat.whole - room <= FEW_PX + 1 && Math.abs(up) <= FEW_PX;
  const needed = (seat.compact && seat.must !== null && room < seat.must - 1) || few;
  // the least move that lets a seat hold the whole card: the text falls for the room above the word, rises for the room
  // below it, each only as far as the page can scroll and the word stays on the glass
  const least = Math.min(...[[seat.whole - rooms.above, Math.min(rooms.up, below + 10)], [seat.whole - below, Math.min(rooms.down, rooms.above + 10)]]
    .filter(([move, reach]) => move <= reach).map(([move]) => Math.max(0, move)));
  const enough = !Number.isFinite(least) || Math.abs(up) <= least + 3;
  return { ok: needed && enough && Math.abs(up - Number(seat.glide)) <= 2,
    why: !needed ? 'there was room' : enough ? 'no room beside the word' : 'further than the card needs', up,
    room, must: seat.must, whole: seat.whole, least: Number.isFinite(least) ? least : null, glide: Number(seat.glide) };
}
