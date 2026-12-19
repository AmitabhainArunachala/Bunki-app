// The word inlay: under an open word on a narrow sky, each of its characters with the real words
// that share it. The engine's own draw pass calls sync(); nothing here keeps time, and a steady
// frame touches neither the DOM nor the index. It flies only through W's own calls.

const NEAR = 0.25; // st.fzS below this: the sky is still close in on the word
const CLEAR = 0.78; // how far the word has faded in before its branches may stand
const EDGE = { left: 42, right: 72, top: 6, foot: 117 }; // left 42 + the 8px inline start padding below clears the 44px level track
const MIN_W = 206, MIN_H = 90;
const WIDE = 480; // room for a third column
const ROWS = 3;
const WORD_PX = 22; // the size a peer is set in, and the size it grows from

const isText = s => typeof s === 'string' && s.trim() !== '';

const EN = {
  inlay: text => `Words that share a character with ${text}`,
  branch: ch => `Words with ${ch}`,
  head: parts => `${parts.join(', ')}. Open this character`,
  word: (text, reading) => `${text}, ${reading}. Open this word`,
  more: n => `${n} more →`,
  moreOf: (n, ch) => `${n} more: all words with ${ch}`,
};
const JA = {
  inlay: text => `「${text}」と漢字を分け合う言葉`,
  branch: ch => `「${ch}」を含む言葉`,
  head: parts => `${parts.join('、')}。この漢字を開く`,
  word: (text, reading) => `${text}、${reading}。この言葉を開く`,
  more: n => `あと${n}語 →`,
  moreOf: (n, ch) => `あと${n}語。「${ch}」を含む言葉をすべて見る`,
};

// Engine order first, then the character's other postings; only words backed in both directions.
function peersOf(index, star, ch, wi, rows) {
  const posted = new Set(star.words);
  const peers = [];
  for (const id of new Set([...rows.map(r => r.wi), ...posted])) {
    if (id === wi || !posted.has(id)) continue;
    const w = index.word(id);
    if (!isText(w?.text) || !isText(w.reading) || !w.members.includes(star.id)) continue;
    const marks = [...w.text].flatMap((c, i) => (c === ch ? [i] : []));
    if (marks.length) peers.push({ id, text: w.text, reading: w.reading, marks });
  }
  return peers;
}

// One branch per distinct verified character of the word, in the order it is written. Readings and
// glosses are the engine's own per character, or empty: a whole reading is never split here.
export function wordBranches(index, v) {
  const lay = v?.lay;
  const word = lay && index?.word(v.wi);
  if (!isText(word?.text) || word.text !== lay.text) return [];
  const branches = new Map();
  for (const { k, ch } of lay.glyphs ?? []) {
    if (branches.has(k)) continue;
    const star = index.character(k); // null for kana
    if (!star || star.text !== ch || !lay.text.includes(ch)) continue;
    if (!word.members.includes(k) || !star.words.includes(v.wi)) continue;
    const g = lay.groups?.find(x => x.k === k && x.ch === ch);
    branches.set(k, {
      k, ch, reading: g?.rdT ?? '', gloss: g?.glT ?? '', rows: peersOf(index, star, ch, v.wi, g?.rows ?? []),
    });
  }
  return [...branches.values()];
}

// The free rectangle between the caption and the foot, or null when there is no honest room.
export function inlayFrame(S, v) {
  const lay = v?.lay, cap = v?.cap;
  if (!lay?.nar || !cap || lay.W !== S.W || lay.H !== S.H) return null;
  const { left } = EDGE;
  const top = Math.ceil(lay.capY + cap.h) + EDGE.top;
  const width = Math.floor(S.W - EDGE.right) - left;
  const height = Math.floor(S.H - S.foot - EDGE.foot) - top;
  return width >= MIN_W && height >= MIN_H ? { left, top, width, height } : null;
}

export function makeWordInlay({ S, W, ui, index, ja }) {
  const doc = ui.ownerDocument;
  const say = ja ? JA : EN;
  let gone = false;
  let style = null, root = null;
  let known = null; // the last word looked up, even if it had no branches
  let drawn = null; // the one whose branches are in root
  let live = null; // the one on show; null makes every button inert
  let drawnSeat = '', drawnGround = '';

  // The word the sky is holding open at this moment, not as of the last frame.
  const held = () => {
    const st = W.star, v = st?.wv;
    return !S.dead && !S.paused && W.ready && st?.ok && W.lens === 'star'
      && st.fzS < NEAR && v?.a >= CLEAR ? v : null;
  };
  const isOf = (made, v) => made?.v === v && made.lay === v.lay && made.wi === v.wi;

  const node = (tag, className, text) => {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  };
  const button = (made, className, label, onClick) => {
    const el = node('button', className);
    el.setAttribute('type', 'button');
    el.setAttribute('aria-label', label);
    el.addEventListener('pointerdown', e => e.stopPropagation()); // not the start of a sky drag
    el.addEventListener('click', e => {
      e.stopPropagation();
      const v = held();
      if (v && live === made && isOf(made, v)) onClick();
    });
    return el;
  };

  const headOf = (made, { k, ch, reading, gloss }) => {
    const sense = ja ? '' : gloss;
    const head = button(made, 'nc-branch-head', say.head([ch, reading, sense].filter(isText)), () => W.starWordKanji(k));
    head.dataset.kanji = k;
    head.append(node('span', 'nc-branch-glyph', ch));
    if (isText(reading) || isText(sense)) {
      const side = node('span', 'nc-branch-side');
      if (isText(reading)) side.append(node('span', 'nc-branch-reading', reading));
      if (isText(sense)) {
        const en = node('span', 'nc-branch-gloss', sense);
        en.setAttribute('lang', 'en');
        side.append(en);
      }
      head.append(side);
    }
    return head;
  };

  const peerOf = (made, { id, text, reading, marks }, letter) => {
    const word = node('span', 'nc-branch-word');
    [...text].forEach((c, i) => word.append(marks.includes(i) ? node('span', 'nc-branch-shared', c) : c));
    const peer = button(made, 'nc-branch-peer', say.word(text, reading), () => {
      const t = word.getBoundingClientRect(), u = ui.getBoundingClientRect();
      const x = t.left + t.width / 2 - u.left, y = t.top + t.height / 2 - u.top;
      W.starWordOpen(id, { letter, from: { x, y, size: WORD_PX } });
    });
    peer.dataset.word = id;
    peer.append(node('span', 'nc-branch-reading', reading), word);
    return peer;
  };

  const moreOf = (made, { k, ch, rows }) => {
    const n = rows.length - ROWS;
    const more = button(made, 'nc-branch-more', say.moreOf(n, ch), () => W.starWordKanji(k));
    more.textContent = say.more(n);
    if (!ja) more.setAttribute('lang', 'en');
    return more;
  };

  const branchOf = (made, branch) => {
    const { ch, rows } = branch;
    const section = node('section', 'nc-branch');
    section.setAttribute('aria-label', rows.length ? say.branch(ch) : ch);
    section.append(headOf(made, branch));
    if (!rows.length) return section;
    const twigs = rows.slice(0, ROWS).map(row => peerOf(made, row, branch.k));
    if (rows.length > ROWS) twigs.push(moreOf(made, branch));
    const list = node('ul', 'nc-branch-peers');
    for (const twig of twigs) {
      const item = node('li');
      item.append(twig);
      list.append(item);
    }
    section.append(list);
    return section;
  };

  const build = () => {
    style = node('style', '', inlayInk);
    root = node('div', 'nc-inlay');
    root.hidden = true;
    root.setAttribute('role', 'group');
    root.setAttribute('lang', 'ja');
    root.addEventListener('pointerdown', e => e.stopPropagation());
    root.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    ui.append(style, root);
  };

  const hide = () => {
    if (live) {
      live = null;
      root.hidden = true;
    }
    return null;
  };

  const place = ({ left, top, width, height }) => {
    const cols = Math.min(known.branches.length, width >= WIDE ? 3 : 2);
    const seat = [left, top, width, height, cols].join();
    if (seat === drawnSeat) return;
    drawnSeat = seat;
    root.style.left = `${left}px`;
    root.style.top = `${top}px`;
    root.style.width = `${width}px`;
    root.style.maxHeight = `${height}px`;
    root.style.setProperty('--nc-cols', String(cols));
  };

  return {
    // The word now shown with its branches, or null: then the sky draws its own.
    sync(allowed) {
      const v = !gone && allowed ? held() : null;
      const frame = v && inlayFrame(S, v);
      if (!frame) return hide();
      if (!isOf(known, v)) known = { v, lay: v.lay, wi: v.wi, branches: wordBranches(index, v) };
      if (!known.branches.length) return hide();

      if (!root) build();
      const turned = drawn?.v !== v;
      if (drawn !== known) {
        const made = known;
        root.setAttribute('aria-label', say.inlay(v.lay.text));
        root.replaceChildren(...made.branches.map(b => branchOf(made, b)));
        drawn = made;
      }
      place(frame);
      const ground = S.look === 'paper' ? 'paper' : 'night';
      if (ground !== drawnGround) root.dataset.ground = drawnGround = ground;
      if (live !== known) {
        live = known;
        root.hidden = false;
      }
      if (turned) root.scrollTop = 0; // a new word starts at its top; a new layout keeps its place
      return v;
    },
    contains: node => !!root?.contains(node),
    destroy() {
      gone = true;
      root?.remove();
      style?.remove();
      style = root = known = drawn = live = null;
    },
  };
}

// The mask feathers the ground on all four sides; the padding keeps resting text out of the fade.
const inlayInk = `
.nc-inlay{
  --nc-ink:#fff6dd;--nc-gold:#ffdb89;--nc-pale:#f4e2b0;--nc-line:#b18d4b;--nc-seal:#e8553b;
  position:absolute;box-sizing:border-box;margin:0;padding:8px 8px 18px;
  display:grid;grid-template-columns:repeat(var(--nc-cols,2),minmax(0,240px));
  justify-content:center;align-items:start;gap:10px 8px;
  overflow:hidden auto;overscroll-behavior:contain;touch-action:pan-y;pointer-events:auto;
  scrollbar-width:thin;scrollbar-color:var(--nc-line) transparent;
  scroll-padding-block:9px 19px;
  color:var(--nc-ink);line-height:1.3;text-align:center;white-space:normal;overflow-wrap:anywhere;
  background:linear-gradient(rgba(8,12,28,.84),rgba(5,8,20,.94) 60%);
  --nc-x:linear-gradient(90deg,transparent,#000 8px,#000 calc(100% - 8px),transparent);
  --nc-y:linear-gradient(transparent,#000 8px,#000 calc(100% - 18px),transparent);
  -webkit-mask-image:var(--nc-x),var(--nc-y);-webkit-mask-composite:source-in;
  mask-image:var(--nc-x),var(--nc-y);mask-composite:intersect;
}
.nc-inlay[data-ground=paper]{
  --nc-ink:#2a1b12;--nc-gold:#8a2c14;--nc-pale:#6a3a1e;--nc-line:#a5763f;--nc-seal:#c43a22;
  background:linear-gradient(rgba(248,241,226,.88),rgba(244,234,212,.96) 60%);
}
.nc-inlay[hidden]{display:none}
/* The edge wash is a hint that more words follow. Do not wash out
   the focused word or its keyboard outline, even at a scroll boundary. */
.nc-inlay:has(button:focus-visible) {
  --nc-y:linear-gradient(#000,#000);
}
.nc-inlay .nc-branch button:focus-visible {
  outline:2px solid var(--nc-gold); outline-offset:-2px;
  background:color-mix(in srgb,var(--nc-gold) 11%,transparent);
}
@media(prefers-reduced-motion:reduce) {
  .nc-inlay {scroll-behavior:auto}
  .nc-inlay .nc-branch button:active {transform:none}
}
.nc-inlay *{box-sizing:border-box}
.nc-inlay .nc-branch{min-width:0;margin:0;padding:0 0 0 11px;container-type:inline-size}
.nc-inlay button{
  -webkit-appearance:none;appearance:none;display:flex;align-items:center;justify-content:center;
  width:100%;min-width:0;min-height:48px;margin:0;padding:1px 0;border:0;border-radius:6px;
  background:none;color:inherit;font:inherit;letter-spacing:inherit;text-align:inherit;
  cursor:pointer;-webkit-tap-highlight-color:transparent;
}
.nc-inlay button:active{transform:scale(.96);color:var(--nc-gold)}
.nc-inlay button:focus-visible{outline:2px solid var(--nc-gold);outline-offset:-2px}
.nc-inlay .nc-branch-head{gap:6px}
.nc-branch-glyph{flex:none;font-size:34px;color:var(--nc-gold)}
.nc-branch-side{display:flex;flex-direction:column;min-width:0;text-align:left}
.nc-branch-reading{font-size:14px;color:var(--nc-pale)}
.nc-branch-gloss{font-size:13px;-webkit-hyphens:auto;hyphens:auto}
.nc-branch-peers{
  position:relative;margin:0;padding:12px 0 0;list-style:none;
  background:linear-gradient(var(--nc-line),var(--nc-line)) 50% 0/1px 6px no-repeat;
}
.nc-branch-peers::before,.nc-branch-peers::after,.nc-branch-peers li::before,.nc-branch-peers li::after{
  content:'';position:absolute;pointer-events:none;
}
.nc-branch-peers::before{
  left:-9px;top:6px;width:calc(50% + 9px);height:6px;
  border:solid var(--nc-line);border-width:1px 0 0 1px;border-top-left-radius:6px;
}
.nc-branch-peers::after{
  left:calc(50% - 2.5px);top:4px;width:5px;height:5px;border-radius:50%;background:var(--nc-seal);
}
.nc-branch-peers li{position:relative;margin:0;padding:0}
.nc-branch-peers li::before{
  left:-9px;top:0;width:8px;height:50%;
  border:solid var(--nc-line);border-width:0 0 1px 1px;border-bottom-left-radius:8px;
}
.nc-branch-peers li:not(:last-child)::after{left:-9px;top:0;bottom:0;border-left:1px solid var(--nc-line)}
.nc-inlay .nc-branch-peer{flex-direction:column}
.nc-branch-word{font-size:${WORD_PX}px;text-wrap:balance}
.nc-branch-shared{color:var(--nc-gold)}
.nc-inlay .nc-branch-more{font-size:14px;color:var(--nc-pale)}
.nc-inlay .nc-branch-more:lang(ja){font-size:max(18px,1.125rem)}
@container (max-width:155px){
  .nc-inlay .nc-branch-head{
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));
    justify-content:center;justify-items:center;align-content:center;
    column-gap:6px;row-gap:2px;text-align:center;
  }
  .nc-branch-side{display:contents}
  .nc-branch-glyph{grid-column:1;grid-row:1;justify-self:center;max-width:100%}
  .nc-branch-reading{
    grid-column:2;grid-row:1;justify-self:center;min-width:0;max-width:100%;
    overflow-wrap:anywhere;-webkit-hyphens:none;hyphens:none;
  }
  .nc-branch-gloss{
    grid-column:1 / -1;justify-self:center;min-width:0;max-width:100%;
    -webkit-hyphens:none;hyphens:none;overflow-wrap:anywhere;word-break:normal;
  }
  .nc-inlay .nc-branch-head > .nc-branch-glyph:only-child{grid-column:1 / -1}
}
@media (hover:hover){
  .nc-inlay button:hover :is(.nc-branch-glyph,.nc-branch-word),.nc-inlay .nc-branch-more:hover{
    text-decoration:underline 1px var(--nc-line);text-underline-offset:4px;
  }
}
`;
