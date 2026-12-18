// The word inlay: under an open word on a narrow sky, each of its characters with the real words
// that share it. The engine's own draw pass calls sync(); nothing here keeps time, and a steady
// frame touches neither the DOM nor the index. It flies only through W's own calls.

const NEAR = 0.25; // st.fzS below this: the sky is still close in on the word
const CLEAR = 0.78; // how far the word has faded in before its branches may stand
const EDGE = { left: 42, right: 72, top: 6, foot: 117 }; // 42 + 14px inside the fade clears the 56px level track
const MIN_W = 206, MIN_H = 90;
const WIDE = 480; // room for a third column
const ROWS = 3;
const WORD_PX = 22; // the size a peer is set in, and the size it grows from

const isText = s => typeof s === 'string' && s.trim() !== '';

const EN = {
  inlay: text => `Words that share a character with ${text}`,
  branch: ch => `Words with ${ch}`,
  head: parts => `${parts.join(', ')}. Open this character`,
  word: (text, reading, grade) => `${[text, reading, grade].filter(Boolean).join(', ')}. Open this word`,
  choose: text => `Choose a character or related word for ${text}`,
  previous: 'Previous example', next: 'Next example', switchTo: text => `Show ${text}`,
  more: n => `${n} more →`,
  moreOf: (n, ch) => `${n} more: all words with ${ch}`,
};
const JA = {
  inlay: text => `「${text}」と漢字を分け合う言葉`,
  branch: ch => `「${ch}」を含む言葉`,
  head: parts => `${parts.join('、')}。この漢字を開く`,
  word: (text, reading, grade) => `${[text, reading, grade].filter(Boolean).join('、')}。この言葉を開く`,
  choose: text => `「${text}」の漢字や関連する言葉を選ぶ`,
  previous: '前の例', next: '次の例', switchTo: text => `「${text}」を見る`,
  more: n => `あと${n}語 →`,
  moreOf: (n, ch) => `あと${n}語。「${ch}」を含む言葉をすべて見る`,
};

// A close neighbour is a different word whose type would change in just
// one place. Rank only exact written overlaps. No claim about etymology,
// meaning or pronunciation follows from this visual comparison.
function nearSpelling(spelling, text) {
  if (spelling.length < 3) return false;
  const other = [...text];
  if (other.length !== spelling.length) return false;
  let changed = 0, shared = 0;
  for (let i = 0; i < spelling.length; i++) {
    if (spelling[i] !== other[i]) changed++;
    else if (/\p{Script=Han}/u.test(other[i])) shared++;
  }
  return changed === 1 && shared >= 2;
}

// A shared spelling is not proof of a shared pronunciation. Colour
// part of the reading only if the engine's own division, including any
// literal kana, puts that sound at exactly one position in this spelling.
export function peerReadingMark(text, reading, marks, voice) {
  if (!isText(text) || !isText(reading) || !Array.isArray(marks) || marks.length !== 1 ||
      !Number.isSafeInteger(marks[0]) || voice?.whole !== reading) return null;
  const chars = [...text], at = marks[0], ch = chars[at];
  if (!ch || !/\p{Script=Han}/u.test(ch) || chars.indexOf(ch) !== chars.lastIndexOf(ch)) return null;
  if (chars.length === 1) return voice.kind === 'none' ? null : ['',reading,''];
  if (voice.kind !== 'split' || !Array.isArray(voice.per)) return null;
  let i = 0, full = '', start = -1, end = -1;
  for (let j = 0; j < chars.length; j++) {
    const letter = chars[j];
    if (/^[ぁ-ゖァ-ヶー～〜]$/u.test(letter)) { full += letter; continue; }
    if (!/\p{Script=Han}/u.test(letter)) return null;
    const part = voice.per[i++];
    if (part?.i !== j || !isText(part.text)) return null;
    if (j === at) start = full.length;
    full += part.text;
    if (j === at) end = full.length;
  }
  return start >= 0 && end > start && full === reading && i === voice.per.length
    ? [full.slice(0,start), full.slice(start,end), full.slice(end)] : null;
}

// Engine order first, then the character's other postings; only words backed in both directions.
function peersOf(index, star, ch, wi, rows) {
  const posted = new Set(star.words);
  const peers = [];
  for (const id of new Set([...rows.map(r => r.wi), ...posted])) {
    if (id === wi || !posted.has(id)) continue;
    const w = index.word(id, star.id);
    if (!isText(w?.text) || !isText(w.reading) || !w.members.includes(star.id)) continue;
    const marks = [...w.text].flatMap((c, i) => (c === ch ? [i] : []));
    if (marks.length) peers.push({ id, text: w.text, reading: w.reading, marks });
  }
  return peers;
}

// One branch per distinct verified character of the word, in the order it is written. Readings and
// glosses are the engine's own per character, or empty: a whole reading is never split here.
export function wordBranches(index, v, projected = index) {
  const lay = v?.lay;
  const word = lay && index?.word(v.wi, v.letter ?? -1);
  if (!isText(word?.text) || word.text !== lay.text) return [];
  const branches = new Map();
  const spelling = [...lay.text];
  for (const { k, ch } of lay.glyphs ?? []) {
    if (branches.has(k)) continue;
    const star = index.character(k); // null for kana
    if (!star || star.text !== ch || !lay.text.includes(ch)) continue;
    if (!word.members.includes(k) || !star.words.includes(v.wi)) continue;
    const g = lay.groups?.find(x => x.k === k && x.ch === ch);
    // The canvas may lay out only its first three groups. A later letter
    // can still have verified ruby. Never divide an unsplit whole reading.
    const reading = lay.rd?.kind === 'split'
      ? [...new Set((lay.rd.per ?? []).filter(p => spelling[p.i] === ch && isText(p.text)).map(p => p.text))].join('・')
      : lay.rd ? '' : g?.rdT ?? '';
    // An explicit lookup can be outside the rail. Verify its spelling
    // against the whole index, then expand only eligible neighbouring words.
    const peers = projected === index ? star : projected.character(k);
    branches.set(k, {
      k, ch, reading, gloss: g?.glT ?? '',
      rows: peers ? peersOf(index, peers, ch, v.wi, g?.rows ?? []) : [],
    });
  }
  return [...branches.values()];
}

// The free rectangle between the caption and the foot, or null when there is no honest room.
export function inlayFrame(S, v, compact = false) {
  // A single horizontal comparison needs two 2px gutters and a 48px
  // target. The multi-column version still requires the full heading.
  const minHeight = compact ? 54 : MIN_H;
  const lay = v?.lay, cap = v?.cap;
  if (!lay?.nar || !cap || lay.W !== S.W || lay.H !== S.H) return null;
  const { left } = EDGE;
  let top = Math.ceil(lay.capY + cap.h) + EDGE.top;
  const width = Math.floor(S.W - EDGE.right) - left;
  let bottom;
  // A control may already overlap the caption's lower edge after reflow.
  // Work down to the first uninterrupted strip with room for a live row.
  let previous;
  do {
    previous = top;
    bottom = S.H - S.foot - EDGE.foot;
    for (const [x, y, hw, hh] of lay.room?.boxes ?? []) {
      if (x+hw <= 56 || x-hw >= left+width || y+hh <= top || y-hh > bottom) continue;
      if (y-hh-4 < top+minHeight) top = Math.ceil(y+hh+4);
      else bottom = y-hh-4;
    }
  } while (top > previous && top + minHeight <= S.H - S.foot - EDGE.foot);
  const height = Math.floor(bottom) - top;
  return width >= MIN_W && height >= minHeight ? { left, top, width, height } : null;
}

export function makeWordInlay({ S, W, ui, index, ja, browse = () => index, presentation }) {
  const single = presentation === 'encounter';
  const visits = new WeakMap();
  const level = id => {
    const n = W.lvl?.[id] ?? W.D?.words?.[id]?.[3];
    return Number.isInteger(n) && n >= 1 && n <= 5 ? 'N' + n : '';
  };
  const doc = ui.ownerDocument;
  const say = ja ? JA : EN;
  let gone = false;
  let style = null, root = null;
  let known = null; // the last word looked up, even if it had no branches
  let drawn = null; // the one whose branches are in root
  let live = null; // the one on show; null makes every button inert
  let drawnSeat = '', drawnGround = '';
  let awaitingCaption = null;

  // The word the sky is holding open at this moment, not as of the last frame.
  const held = () => {
    const st = W.star, v = st?.wv;
    return !S.dead && !S.paused && W.ready && st?.ok && W.lens === 'star'
      && st.fzS < NEAR && v?.a >= CLEAR ? v : null;
  };
  const isOf = (made, v) => made?.v === v && made.lay === v.lay && made.wi === v.wi && made.letter === v.letter && made.band === W.studyBand;

  const focus = () => root?.getRootNode?.()?.activeElement ?? doc.activeElement;
  const current = (made, el) => {
    const v = held();
    if (!v || live !== made || !isOf(made, v)) return false;
    if (!single) return true;
    const { head, peer, controls } = made.reader;
    if (el !== head && el !== peer && !controls.includes(el)) return false;
    return inlayFrame(S, v, single) && !W.star.hid?.has(v.wi) &&
      index.word(v.wi, v.letter ?? -1)?.text === v.lay.text;
  };
  const leaving = (made, el) => {
    if (!single) return;
    const { book } = made.reader;
    book.scroll = root.scrollTop;
    book.focus = focus() === el ? el.className : '';
  };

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
      if (current(made, el)) onClick();
    });
    return el;
  };

  const headOf = (made, { k, ch, reading, gloss }) => {
    // An isolated dictionary sense can be wrong in this compound. Let
    // the learner open the character deliberately to explore its meanings.
    const sense = single || ja ? '' : gloss;
    const head = button(made, 'nc-branch-head', say.head([ch, reading, sense].filter(isText)), () => {
      leaving(made, head);
      W.starWordKanji(k);
    });
    head.dataset.kanji = k;
    const glyph = node('span', 'nc-branch-glyph', ch);
    glyph.lang = 'ja';
    head.append(glyph);
    if (isText(reading) || isText(sense)) {
      const side = node('span', 'nc-branch-side');
      side.lang = 'ja';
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
    word.lang = 'ja';
    const grade = single && level(id);
    const peer = button(made, 'nc-branch-peer', say.word(text, reading, grade), () => {
      // Recheck the precise written form and level at the press, even if
      // the next draw has not run yet after a change to the vocabulary.
      if (single) {
        const form = index.word(id, letter);
        if (W.star.hid?.has(id) || level(id) !== grade || (made.band && grade !== 'N' + made.band) ||
            !browse().character(letter)?.words.includes(id) || !form?.members.includes(letter) ||
            form.text !== text || form.reading !== reading) return;
      }
      const t = word.getBoundingClientRect(), u = ui.getBoundingClientRect();
      const sx = single && u.width > 0 ? S.W / u.width : 1;
      const sy = single && u.height > 0 ? S.H / u.height : 1;
      const size = single ? parseFloat(doc.defaultView?.getComputedStyle?.(word)?.fontSize) || 28 : WORD_PX;
      const from = { size,
        x: (t.left + t.width / 2 - u.left) * sx, y: (t.top + t.height / 2 - u.top) * sy };
      // Measure the actual shared ink, before leaving() can detach it.
      // A multi-line example or a repeated glyph cannot name one origin.
      if (single && !S.reduced && marks.length === 1 && t.height > 0 && t.height <= 1.7*size) {
        const hit = word.querySelector?.('.nc-branch-shared')?.getBoundingClientRect?.();
        const count = [...text].length, pitch = t.width * sx / count;
        if (hit?.width > 0 && hit.height > 0 && pitch > .78*size && pitch < 1.28*size) {
          const x = (hit.left + hit.width/2 - u.left) * sx;
          const y = (hit.top + hit.height/2 - u.top) * sy;
          if (x > 0 && x < S.W && y > 0 && y < S.H - S.foot)
            from.print = { x, y, pitch, at: marks[0], text, origin: made.wi };
        }
      }
      leaving(made, peer);
      W.starWordOpen(id, { letter, from });
    });
    peer.dataset.word = id;
    if (single) {
      if ([...text].length > 3) peer.dataset.long = [...text].length > 5 ? 'two' : 'one';
      if ([...reading].length > 5) peer.dataset.wide = '1';
    }
    const primary = W.D?.words?.[id]?.[0]?.split(';')[0]?.trim();
    const tone = single && primary === text && peerReadingMark(text, reading, marks, W.readShown?.(id));
    const sound = node('span', 'nc-branch-reading', tone ? '' : reading);
    if (tone) sound.append(tone[0], node('span','nc-branch-sound',tone[1]), tone[2]);
    sound.lang = 'ja';
    if (grade) sound.append(node('span', 'nc-word-level', grade));
    peer.append(sound, word);
    // At the second word the contrast matters. Only use the short,
    // complete dictionary line for this primary spelling. Never cut a
    // sense mid-phrase or borrow the first spelling's gloss for a variant.
    if (single && !ja) {
      const record = W.D?.words?.[id];
      const gloss = W.glossFix?.[id] || record?.[2];
      if (record?.[0] === text && isText(gloss) && [...gloss.trim()].length <= 28) {
        const meaning = node('span', 'nc-word-meaning', gloss.trim());
        meaning.lang = 'en';
        peer.append(meaning);
        peer.setAttribute('aria-label', say.word(text, reading, grade) + '. ' + gloss.trim());
      }
    }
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

  // A word is recreated by Back. Its trail entry survives that round trip.
  // Keep each spelling and level independent, with no writes to the engine.
  const bookmark = v => {
    const place = W.star.places?.at(-1);
    const owner = place?.w === v.wi ? place : v;
    const key = [v.letter ?? -1, W.studyBand || 0, v.lay.text].join('/');
    const book = visits.get(owner) ?? new Map();
    visits.set(owner, book);
    if (!book.has(key)) book.set(key, { scroll: 0 });
    return book.get(key);
  };

  // The word itself stays put. Its large letters have two ways to light
  // a branch: the existing sky tap recogniser (also owns drags and pinch)
  // and matching keyboard targets. Never put another pointer surface over
  // the glass. The real capture, spelling and navigation origin stay intact.
  let lights = null;
  const retireLights = () => {
    if (lights) { lights.base.remove(); lights = null; }
  };
  const lightBranch = (v, k) => {
    const made = live, block = lights;
    if (!block || !made || made !== block.made || made.v !== v || held() !== v ||
        !isOf(made, v) || v.a < .975 || !inlayFrame(S, v, single) || W.star.hid?.has(v.wi) ||
        !block.keys.has(k) || block.lay !== made.lay) return false;
    const { pages, page, book, show } = made.reader;
    const branch = pages.find(p => p.branch.k === k)?.branch;
    const entry = index.character(k);
    const origin = index.word(v.wi, v.letter ?? -1);
    if (!branch || entry?.text !== branch.ch || !entry.words.includes(v.wi) ||
        origin?.text !== made.lay.text || !origin.members.includes(k)) return false;
    const currentRows = browse().character(k)?.words ?? [];
    const candidates = pages.map((p, i) => {
      const r = p.row;
      if (p.branch !== branch) return -1;
      if (!r) return i;
      if (W.star.hid?.has(r.id) || !currentRows.includes(r.id) ||
          (made.band && level(r.id) !== 'N' + made.band)) return -1;
      const item = index.word(r.id, k);
      return item?.text === r.text && item.reading === r.reading && item.members.includes(k) ? i : -1;
    }).filter(i => i >= 0);
    if (!candidates.length) return false;
    // A second tap advances within the chosen character, including
    // the last-to-first turn. Each other letter keeps its own place.
    const selected = candidates.indexOf(page);
    const target = selected >= 0 ? candidates[(selected + 1) % candidates.length]
      : candidates.find(i => pages[i].row?.id === book.letters?.get(k)) ?? candidates[0];
    show(target);
    return true;
  };
  const colourKeys = reader => {
    if (!lights || lights.made.reader !== reader) return;
    const k = reader.pages[reader.page].branch.k;
    lights.active = k;
    for (const [id, key] of lights.keys)
      key.setAttribute('aria-pressed', String(k === id));
  };
  const placeKeys = made => {
    const { lay, v } = made;
    if (!single || v.a < .975 || made.branches.length < 2 || !(lay.G >= 28) ||
        !(lay.pitch >= 28) || !Number.isFinite(lay.wy) || !isOf(made, v))
      return retireLights();
    if (lights?.made === made && lights.lay === lay) return;
    const before = focus();
    const restore = lights && [...lights.keys].find(([, key]) => key === before)?.[0];
    retireLights();
    const base = node('div', 'nc-word-keys');
    base.setAttribute('role','group');
    base.setAttribute('aria-label', ja ? '漢字を選んで言葉を比べる' : 'Choose a letter to compare words');
    const keys = new Map();
    const reach = Math.min(lay.pitch, Math.max(44, lay.G));
    const top = lay.wy - reach * .5;
    if (top < 0 || top + reach > lay.capY || top + reach > S.H - S.foot) return;
    for (const {k, ch} of made.branches) {
      const glyph = lay.glyphs.find(g => g.k === k && g.ch === ch);
      const left = glyph?.x - reach * .5;
      if (!(left >= 0 && left + reach <= S.W)) continue;
      const key = node('button', 'nc-word-key');
      key.setAttribute('type','button');
      key.setAttribute('aria-label',say.branch(ch));
      key.dataset.kanji = k;
      key.style.left = left+'px';
      key.style.top = top+'px';
      key.style.width = key.style.height = reach+'px';
      key.addEventListener('click', event => {
        event.stopPropagation();
        if (lights?.keys.get(k) === key) lightBranch(v, k);
      });
      base.append(key); keys.set(k, key);
    }
    if (keys.size < 2) return;
    lights = { base, keys, made, lay, active: -1 };
    colourKeys(made.reader);
    ui.append(base);
    keys.get(restore)?.focus({preventScroll:true});
  };

  const present = made => {
    const book = bookmark(made.v);
    const pages = [];
    const spelling=[...made.lay.text];
    for (const branch of made.branches) {
      const rows = branch.rows.filter(r => !W.star.hid?.has(r.id) &&
        (!made.band || level(r.id) === 'N' + made.band));
      // When one character can change beneath the reader's eye, put
      // that contrast first without removing any of the original walk.
      if (spelling.length>=3) {
        let choice=-1, best=-1;
        rows.forEach((r,i)=>{
          if (!nearSpelling(spelling,r.text)) return;
          const score=(W.front?.[r.id] ? 2 : 0)+(level(r.id)===level(made.wi) ? 1 : 0);
          if (score>best) { choice=i; best=score; }
        });
        if (choice>0) rows.unshift(rows.splice(choice,1)[0]);
      }
      // A kanji without an eligible neighbour is still a real destination.
      let number=0;
      for (const row of rows.length ? rows : [null]) pages.push({ branch, row, number:++number, count:rows.length });
    }
    const saved = pages.findIndex(p => p.branch.k === book.k && p.row?.id === book.word);
    const start = pages.findIndex(p => p.row && p.branch.k === made.v.letter);
    const first = saved >= 0 ? saved : start >= 0 ? start : Math.max(0, pages.findIndex(p => p.row));
    const stage = node('section', 'nc-branch');
    stage.setAttribute('aria-live', 'polite');
    stage.setAttribute('aria-atomic', 'true');
    const total = pages.length;
    const controls = node('div', 'nc-word-turns');
    let picker, counter, prior, next, other;
    const reader = made.reader = { book, pages, page: -1, show };
    if (total === 2) {
      // With just one other choice, a single control can name it directly.
      other = button(made, 'nc-word-other', '', () => show(1 - reader.page));
      controls.append(other);
    } else if (total > 2) {
      prior = button(made, 'nc-word-turn', say.previous, () => show(reader.page - 1));
      next = button(made, 'nc-word-turn', say.next, () => show(reader.page + 1));
      prior.textContent = '‹';
      next.textContent = '›';
      const choose = node('label', 'nc-word-choose');
      counter = node('span', 'nc-word-position');
      counter.setAttribute('aria-hidden', 'true');
      picker = node('select', 'nc-word-picker');
      picker.setAttribute('aria-label', say.choose(made.lay.text));
      // A single native list permits a direct jump, even across hundreds
      // of examples. It is built once for the visit, never on a page turn.
      let group, last;
      for (const { branch, row } of pages) {
        if (branch !== last) {
          group = node('optgroup');
          group.label = branch.ch;
          picker.append(group);
          last = branch;
        }
        const parts = row ? [row.text, row.reading, level(row.id)] : [branch.ch, branch.reading];
        const option = node('option', '', parts.filter(isText).join('　'));
        option.lang = 'ja';
        group.append(option);
      }
      picker.addEventListener('change', e => {
        e.stopPropagation();
        if (current(made, picker)) show(picker.selectedIndex);
      });
      choose.append(counter, picker);
      controls.append(prior, choose, next);
    }
    reader.controls = [prior, next, picker, other].filter(Boolean);
    root.replaceChildren(stage);
    if (total > 1) root.append(controls);
    show(first);

    function show(page) {
      if (!pages[page] || reader.page === page) return;
      const { branch, row } = pages[page];
      const initial = reader.page < 0;
      const held = focus();
      const from = !initial && held && stage.contains(held) ? held.className : '';
      const head = headOf(made, branch);
      const peer = row && peerOf(made, row, branch.k);
      if (peer) {
        head.dataset.open = ja ? '漢字を見る' : 'Open kanji';
        head.dataset.short = ja ? '漢字' : 'Kanji';
      }
      stage.setAttribute('aria-label', row ? say.branch(branch.ch) : branch.ch);
      stage.replaceChildren(head, ...(peer ? [peer] : []));
      reader.page = page;
      book.k = branch.k;
      book.word = row?.id;
      (book.letters ??= new Map()).set(branch.k,book.word);
      colourKeys(reader);
      if (other) {
        const target = pages[1 - page];
        const name = target.branch === branch ? target.row.text : target.branch.ch;
        other.setAttribute('aria-label', say.switchTo(name));
        if (target.branch !== branch) other.dataset.letter = '1';
        else delete other.dataset.letter;
        const cue = target.branch === branch ? (page + 1) + ' / 2' : name;
        other.textContent = page ? '‹　' + cue : cue + '　›';
      } else if (picker) {
        const {number,count}=pages[page];
        counter.textContent = count ? number + ' / ' + count + '  ▾' : branch.ch + '  ▾';
        picker.selectedIndex = page;
        prior.disabled = page === 0;
        next.disabled = page === total - 1;
      }
      if (!initial) {
        const arrowAtEnd = (held === prior && prior?.disabled) || (held === next && next?.disabled);
        book.scroll = root.scrollTop = 0;
        if (from || arrowAtEnd || (picker && held === picker)) {
          const target = from === head.className ? head : peer || head;
          target.focus({ preventScroll: true });
          // Keep expanded readings visible without scrolling the sky host.
          const bounds = root.getBoundingClientRect(), ink = target.getBoundingClientRect();
          if (ink.bottom > bounds.bottom) root.scrollTop = Math.max(0,
            Math.min(ink.top - bounds.top, ink.bottom - bounds.bottom + 12));
        }
      }
      reader.head = head;
      reader.peer = peer;
    }
  };

  const key = (event, el) => {
    if (!single || !live || !el || !root.contains(el) || event.isComposing || event.keyCode === 229) return false;
    if (el.tagName === 'SELECT') return true; // including native picker dismissal
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !current(live, el)) return false;
    const { page, pages, show } = live.reader;
    const to = event.key === 'ArrowLeft' ? page - 1 : event.key === 'ArrowRight' ? page + 1 :
      event.key === 'Home' ? 0 : event.key === 'End' ? pages.length - 1 : null;
    // Keep vertical scrolling for expanded type and Escape for the real trail.
    if (to == null || pages.length < 2) return false;
    event.preventDefault();
    show(to);
    return true;
  };

  const build = () => {
    style = node('style', '', inlayInk);
    root = node('div', 'nc-inlay');
    root.hidden = true;
    root.setAttribute('role', 'group');
    root.setAttribute('lang', single && !ja ? 'en' : 'ja');
    if (single) root.dataset.presentation = 'encounter';
    root.addEventListener('pointerdown', e => e.stopPropagation());
    root.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    ui.append(style, root);
  };

  const hide = () => {
    retireLights();
    if (live) {
      if (single) live.reader.book.scroll = root.scrollTop;
      live = null;
      root.hidden = true;
    }
    return null;
  };

  const place = ({ left, top, width, height }) => {
    // The 14px fade used to intercept touches on the edge of the level
    // track. Keep even the scroll surface clear of the full 56px rail.
    if (single) { left += 14; width -= 14; }
    const cols = single ? 1 : Math.min(known.branches.length, width >= WIDE ? 3 : 2);
    const seat = [left, top, width, height, cols].join();
    if (seat === drawnSeat) return;
    drawnSeat = seat;
    root.style.left = `${left}px`;
    root.style.top = `${top}px`;
    root.style.width = `${width}px`;
    root.style.maxHeight = `${height}px`;
    if (single) {
      root.dataset.fit = height < 196 ? 'close' : 'open';
      if (height < 178) root.dataset.rows = height < 106 ? 'one' : 'two';
      else delete root.dataset.rows;
    }
    else root.style.setProperty('--nc-cols', String(cols));
  };

  return {
    // The canvas reads this once per frame. A descriptor belongs to
    // exactly one mounted word, presentation, level and geometry.
    letters(v) {
      return lights && lights.made === live && isOf(live, v) && lights.lay===v.lay && held()===v && v.a>=.975
        ? lights : null;
    },
    focusLetter:lightBranch,
    // The word now shown with its branches, or null: then the sky draws its own.
    sync(allowed) {
      const v = !gone && allowed ? held() : null;
      if (v && live?.v === v && live.wi === v.wi && live.band === W.studyBand && v.lay?.room) {
        // The engine holds the old projection until a grip ends. The web
        // caption is then measured *after* this pass. Keep the same buttons
        // mounted for that one intervening frame. isOf rejects stale clicks.
        if (v.lay === live.lay && (v.lay.W !== S.W || v.lay.H !== S.H)) return v;
        if (v.lay !== live.lay && v.lay.nar && !v.cap && awaitingCaption !== v.lay) {
          awaitingCaption = v.lay;
          return v;
        }
      }
      awaitingCaption = null;
      const frame = v && inlayFrame(S, v, single);
      if (!frame) return hide();
      if (!isOf(known, v)) {
        const rows = wordBranches(index, v, browse());
        // A new rectangle alone must not evict the focused button or alter
        // the reading position. Keep stale actions inert on a real change.
        if (known?.v === v && known.wi === v.wi && known.letter === v.letter && known.band === W.studyBand &&
            rows.length === known.branches.length && rows.every((b,i) => {
              const a = known.branches[i];
              return a.k === b.k && a.ch === b.ch && a.reading === b.reading && a.gloss === b.gloss &&
                a.rows.length === b.rows.length && a.rows.every((r,j) => {
                  const next = b.rows[j];
                  return r.id === next.id && r.text === next.text && r.reading === next.reading;
                });
            })) known.lay = v.lay;
        else known = { v, lay: v.lay, wi: v.wi, letter: v.letter, band: W.studyBand, branches: rows };
      }
      if (!known.branches.length) return hide();

      if (!root) build();
      const turned = drawn?.v !== v;
      const mounting = drawn !== known || live !== known;
      if (drawn !== known) {
        if (single && live) live.reader.book.scroll = root.scrollTop;
        const made = known;
        root.setAttribute('aria-label', single ? say.choose(v.lay.text) : say.inlay(v.lay.text));
        if (single) present(made);
        else root.replaceChildren(...made.branches.map(b => branchOf(made, b)));
        drawn = made;
      }
      place(frame);
      const ground = S.look === 'paper' ? 'paper' : 'night';
      if (ground !== drawnGround) root.dataset.ground = drawnGround = ground;
      const motion = S.reduced ? 'still' : 'flight';
      if (root.dataset.motion !== motion) root.dataset.motion = motion;
      if (live !== known) {
        live = known;
        root.hidden = false;
      }
      placeKeys(known);
      if (single && mounting) {
        const { head, peer, book } = known.reader;
        root.scrollTop = book.scroll ?? 0;
        const active = focus();
        if (book.focus && (!active || active === doc.body)) {
          const target = book.focus === head.className ? head : peer;
          target?.focus({ preventScroll: true });
        }
        book.focus = '';
      } else if (!single && turned) root.scrollTop = 0;
      return v;
    },
    key,
    contains: node => !!root?.contains(node) || !!lights?.base.contains(node),
    destroy() {
      gone = true;
      retireLights();
      root?.remove();
      style?.remove();
      style = root = known = drawn = live = null;
    },
  };
}

// The mask feathers the ground on all four sides; the padding keeps resting text out of the fade.
const inlayInk = `
.nc-inlay{
  --nc-ink:#fff6dd;--nc-gold:#ffdb89;--nc-pale:#f4e2b0;--nc-line:#b18d4b;
  position:absolute;box-sizing:border-box;margin:0;padding:8px 8px 18px 14px;
  display:grid;grid-template-columns:repeat(var(--nc-cols,2),minmax(0,240px));
  justify-content:center;align-items:start;gap:10px 8px;
  overflow:hidden auto;overscroll-behavior:contain;touch-action:pan-y;pointer-events:auto;
  scrollbar-width:thin;scrollbar-color:var(--nc-line) transparent;
  scroll-padding-block:9px 19px;
  color:var(--nc-ink);line-height:1.3;text-align:center;white-space:normal;overflow-wrap:anywhere;
  background:
    radial-gradient(ellipse 80% 68% at 18% -17%,rgba(56,127,137,.26),transparent),
    radial-gradient(ellipse 73% 95% at 99% 119%,rgba(53,60,114,.26),transparent),
    linear-gradient(rgba(8,16,30,.87),rgba(5,10,22,.95) 65%);
  --nc-x:linear-gradient(90deg,transparent,#000 8px,#000 calc(100% - 8px),transparent);
  --nc-y:linear-gradient(transparent,#000 8px,#000 calc(100% - 18px),transparent);
  -webkit-mask-image:var(--nc-x),var(--nc-y);-webkit-mask-composite:source-in;
  mask-image:var(--nc-x),var(--nc-y);mask-composite:intersect;
}
.nc-inlay[data-ground=paper]{
  --nc-ink:#2a1b12;--nc-gold:#704413;--nc-pale:#6a3a1e;--nc-line:#a5763f;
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
  left:calc(50% - 2.5px);top:4px;width:5px;height:5px;border-radius:50%;background:var(--nc-gold);
}
.nc-branch-peers li{position:relative;margin:0;padding:0}
.nc-branch-peers li::before{
  left:-9px;top:0;width:8px;height:50%;
  border:solid var(--nc-line);border-width:0 0 1px 1px;border-bottom-left-radius:100% 22px;
}
.nc-branch-peers li:not(:last-child)::after{left:-9px;top:0;bottom:0;border-left:1px solid var(--nc-line)}
.nc-inlay .nc-branch-peer{flex-direction:column}
.nc-branch-word{font-size:${WORD_PX}px;text-wrap:balance}
.nc-branch-shared{color:var(--nc-gold)}
.nc-inlay[data-ground=night] .nc-branch-glyph{ text-shadow:0 1px 3px #080c1c,0 0 14px #ecad543b }
.nc-inlay[data-ground=night] .nc-branch-reading{color:#c5e4e3}
.nc-inlay .nc-branch button:is(:hover,:focus-visible) .nc-branch-shared{
  text-decoration:underline solid var(--nc-line) 2px;text-underline-offset:.12em;
}
.nc-inlay[data-motion=still] .nc-branch button:active{transform:none}
@media(prefers-reduced-motion:no-preference){
  .nc-inlay[data-motion=flight] .nc-branch-glyph{animation:nc-patina 340ms ease-out both}
  @keyframes nc-patina{from{text-shadow:none}}
}
@media(forced-colors:active){
  .nc-inlay .nc-branch-shared{text-decoration:underline}
}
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
.nc-word-keys {
  position:absolute; inset:0; pointer-events:none; z-index:3;
}
.nc-word-keys button.nc-word-key {
  position:absolute; display:block; margin:0; padding:0; border:0;
  pointer-events:none; background:none; box-shadow:none; border-radius:0;
}
.nc-word-key::after {
  position:absolute; content:''; bottom:-3px; left:40%; width:20%; height:1px;
  background:linear-gradient(90deg,transparent,#f6f6f6a6,transparent);
}
.nc-word-key[aria-pressed="true"]::after {
  left:18%; width:64%; height:1.5px;
  background:linear-gradient(90deg,transparent,#fff0bf 42% 58%,transparent);
}
.nc-word-keys button:focus-visible {
  outline:2px solid #fff3c1; outline-offset:2px; box-shadow:0 0 0 4px #0c182a;
}
/* On the mounted sky one shared character and one example have the
   available width. No connectors, repeat headings, or cut-off readings. */
.nc-inlay[data-presentation=encounter]{
  display:block; padding:12px 9px; margin:0;
  --nc-ink:#fbf5e9; --nc-gold:#f3d49d; --nc-pale:#d0dcdd;
  background:linear-gradient(90deg,transparent,rgba(5,13,24,.78) 25% 75%,transparent);
  text-shadow:0 1px 4px #071326;
}
.nc-inlay[data-presentation=encounter][hidden]{display:none}
.nc-inlay[data-presentation=encounter][data-ground=paper]{
  --nc-ink:#211c17; --nc-gold:#704413; --nc-pale:#54321f;
  text-shadow:none; background:linear-gradient(90deg,#f4ecdbbb,#faf3e5ee 30% 70%,#f4ecdbbb);
}
.nc-inlay[data-presentation=encounter] .nc-branch{
  margin-inline:auto; max-width:22rem; padding:0; line-height:1.22;
}
.nc-inlay[data-presentation=encounter] .nc-branch-glyph{
  font-size:max(34px,2.1rem); animation:none; text-shadow:inherit;
}
.nc-inlay[data-presentation=encounter] .nc-branch-head{column-gap:10px}
.nc-inlay[data-presentation=encounter] .nc-branch-head::after{
  content:'›'; color:var(--nc-pale); font:400 max(20px,1.24rem)/1 system-ui;
}
.nc-word-meaning{
  max-width:100%; margin-top:1px; font:italic max(17px,1.06rem)/1.18 Georgia,serif;
  color:var(--nc-ink); text-wrap:balance; overflow-wrap:anywhere;
}
.nc-inlay[data-presentation=encounter] .nc-branch-reading{
  color:var(--nc-pale); font-size:max(18px,1.125rem);
}
.nc-inlay[data-presentation=encounter] .nc-branch-peer{gap:3px; margin-top:10px}
.nc-inlay[data-presentation=encounter] .nc-branch-word{
  font-size:max(28px,1.75rem); letter-spacing:.04em;
}
.nc-inlay[data-presentation=encounter] :is(.nc-branch-reading,.nc-branch-word){
  min-width:0; max-width:100%; white-space:normal; overflow-wrap:anywhere; hyphens:none;
}
.nc-word-level{margin-inline-start:.7em; font:500 max(14px,.875rem)/1.2 system-ui; color:var(--nc-pale)}
.nc-word-turns{
  margin:10px auto 0; display:flex; align-items:center; justify-content:center;
  max-width:15rem; color:var(--nc-pale);
}
.nc-inlay .nc-word-turn{flex:0 0 44px; font-size:max(26px,1.625rem)}
.nc-inlay .nc-word-other{width:auto; min-width:72px; font-size:max(19px,1.18rem); gap:8px}
.nc-inlay .nc-word-turn:disabled{opacity:.35; cursor:default}
.nc-word-choose{
  flex:1; display:grid; place-items:center; position:relative; min-width:0;
  min-height:48px; font:500 max(15px,.94rem)/1.35 system-ui; font-variant-numeric:tabular-nums;
}
.nc-word-picker{
  position:absolute; inset:0; appearance:none; opacity:0; cursor:pointer;
  display:block; width:100%; min-width:0; height:100%; font-size:max(18px,1.125rem);
}
.nc-word-choose:focus-within{outline:2px solid var(--nc-gold); outline-offset:-2px}
.nc-inlay[data-presentation=encounter][data-fit=close]{padding-block:8px}
.nc-inlay[data-fit=close] :is(.nc-branch .nc-branch-peer,.nc-word-turns){margin-top:2px}
.nc-inlay[data-presentation=encounter] button:active{transform:none}
/* Short views keep the same buttons, reading and level checks. A native
   list still reaches every page when the arrows cannot fit beside it. */
.nc-inlay[data-presentation=encounter][data-rows] {
  --nc-x:linear-gradient(#000,#000); --nc-y:var(--nc-x);
  padding:2px; gap:0; scroll-padding-block:2px;
}
.nc-inlay[data-presentation=encounter][data-rows] .nc-branch {
  display:flex; align-items:center; flex:1; max-width:25rem;
}
.nc-inlay[data-presentation=encounter][data-rows] .nc-branch-head {
  flex:none; width:44px; gap:1px;
}
.nc-inlay[data-presentation=encounter][data-rows] .nc-branch-head:only-child {width:100%}
.nc-inlay[data-presentation=encounter][data-rows] .nc-branch-glyph { font-size:28px; }
.nc-inlay[data-presentation=encounter][data-rows] .nc-branch-peer {
  flex:1; gap:2px; margin-top:0; padding:0; min-height:48px;
}
.nc-inlay[data-presentation=encounter][data-rows] .nc-branch-word {
  font-size:clamp(22px,16cqi,28px); letter-spacing:0; line-height:1.09;
}
.nc-inlay[data-presentation=encounter][data-rows] .nc-branch-reading {
  font-size:18px; line-height:1.1; letter-spacing:0;
}
.nc-inlay[data-rows] :is(.nc-branch-head .nc-branch-side,.nc-word-meaning,.nc-word-level) {display:none}
.nc-inlay[data-rows] .nc-word-turns {margin:0 auto}
.nc-inlay[data-rows="one"][data-presentation=encounter]:not([hidden]) {
  display:flex; align-items:flex-start;
}
.nc-inlay[data-rows="one"] :is(.nc-word-turn,.nc-word-level) { display:none }
.nc-inlay[data-rows="one"] .nc-word-turns {flex:none;width:50px;min-height:48px}
.nc-inlay[data-rows="one"] .nc-word-other{min-width:44px;width:100%}
.nc-inlay[data-rows="one"] .nc-word-choose, .nc-inlay[data-rows="one"] .nc-word-other {
  font-size:14px; line-height:1.35;
}
.nc-inlay[data-rows="one"] .nc-word-other {padding-inline:0; letter-spacing:-.04em; white-space:nowrap}
/* Expose the destination of the third action without printing another
   gold copy of the same kanji. The original form and verified reading
   remain in its full accessible name and in the native list. */
.nc-inlay[data-presentation=encounter] .nc-branch-head[data-open] {
  width:max-content; max-width:100%; margin:auto;
  display:flex; flex-wrap:nowrap; column-gap:5px; line-height:1.2;
  color:var(--nc-pale);
}
.nc-inlay[data-presentation=encounter] .nc-branch-head[data-open] > * {display:none}
.nc-inlay[data-presentation=encounter] .nc-branch-head[data-open]::before {
  content:attr(data-open); font:500 max(16px,1rem)/1.25 system-ui,sans-serif;
  text-underline-offset:.22em;
}
.nc-inlay[data-presentation=encounter][data-rows] .nc-branch-head[data-open] {
  width:44px; align-self:center;
}
.nc-inlay[data-presentation=encounter][data-rows] .nc-branch-head[data-open]::before {
  content:attr(data-short); font:500 16px/1.2 system-ui,sans-serif;
}
.nc-inlay[data-presentation=encounter][data-rows][lang=ja] .nc-branch-head[data-open]::before {
  font-size:18px;
}
.nc-inlay[data-presentation=encounter][data-rows] .nc-branch-head[data-open]::after {display:none}
.nc-inlay[data-presentation=encounter] .nc-branch-head[data-open]:is(:focus-visible,:hover) {color:var(--nc-gold)}
.nc-inlay[data-presentation=encounter] :is(.nc-branch-shared,.nc-branch-sound) {color:var(--nc-gold)}
.nc-inlay[data-presentation=encounter]:not([data-rows]) .nc-branch-peer { margin-top:4px }
.nc-inlay[data-presentation=encounter][data-fit=open] .nc-branch-word {font-size:max(31px,1.94rem)}
.nc-inlay[data-presentation=encounter] .nc-branch-sound {font-weight:650}
.nc-inlay[data-rows="one"] .nc-word-other[data-letter] {font-size:18px}
.nc-inlay[data-rows="one"] .nc-word-position {letter-spacing:-.035em;}
.nc-inlay[data-presentation=encounter][data-rows="one"] .nc-branch-peer[data-long] .nc-branch-word {
  font-size:18px;
}
.nc-inlay[data-presentation=encounter][data-rows="one"] .nc-branch-peer:is([data-wide],[data-long="two"]) .nc-branch-reading {
  display:none;
}
.nc-inlay[data-rows="two"][data-presentation=encounter] .nc-branch-head { width:56px }
.nc-inlay[data-rows="two"][data-presentation=encounter] .nc-branch-peer .nc-word-level {display:inline}
.nc-inlay[data-presentation=encounter] button:focus-visible{outline:2px solid var(--nc-gold)}
`;
