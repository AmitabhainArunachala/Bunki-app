/**
 * One entry (bunki.entry/2) -> the sheet a reader sees, plus the data its script needs.
 *
 * Text reaches the page only through `tx`, which looks up the record behind it and stops the build when there is none.
 * Every optional part returns '' when its field is missing, so a thin entry is a short page and never a broken one.
 */
import { CONFIDENCE, KINDS, SOURCE_TYPES, isVerified, moraeOf } from './schema.mjs';

const KANA = /^[぀-ヿー]$/u;
const TAIL = /^(は|が|を|に|へ|と|の|で|も|や|か|から|まで|より|ほど|だけで|でも|につれて|わけでも|わけでもない|という|だろう|べきである|です|ですか|ではないんですか|である|だ|する|します|している|なる|しまった|ある|よう|ころ)$/u;
/** Particles and endings: a line never breaks in front of one, and they open no entry of their own. */
export const isTail = (w) => TAIL.test(w);
export const attr = (t) => String(t).replace(/&/gu, '&amp;').replace(/"/gu, '&quot;').replace(/</gu, '&lt;');
const esc = (t) => String(t).replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');

/** Furigana over the kanji only: 調べた + しらべた gives 調[しら]べた. */
export function ruby(w, r) {
  if (!r || w === r || !/[㐀-鿿々0-9０-９%％]/u.test(w)) return esc(w);
  const a = [...w];
  const b = [...r];
  let pre = '';
  let post = '';
  while (a.length > 1 && KANA.test(a[0]) && a[0] === b[0]) {
    pre += a.shift();
    b.shift();
  }
  while (a.length > 1 && KANA.test(a.at(-1)) && a.at(-1) === b.at(-1)) {
    post = a.pop() + post;
    b.pop();
  }
  const mid = a.findIndex((c) => KANA.test(c));
  if (mid > 0) {
    const at = b.indexOf(a[mid], mid);
    if (at > 0) return `${pre}<ruby>${a.slice(0, mid).join('')}<rt>${b.slice(0, at).join('')}</rt></ruby>${ruby(a.slice(mid).join(''), b.slice(at).join(''))}${post}`;
  }
  return `${pre}<ruby>${a.join('')}<rt>${b.join('')}</rt></ruby>${post}`;
}

/** The Tokyo pitch pattern: true where the voice is high. 0 never drops. The last item is a particle after the word. */
export const highs = (r, n) => [...moraeOf(r), 'が'].map((_, i) => (n === 1 ? i === 0 : i > 0 && (n === 0 || i < n)));

/** The word with a bar over the high beats and a tick where the voice drops. */
export function pitchLine(r, n) {
  const m = moraeOf(r);
  const a = n === 1 ? 0 : 1;
  const b = n || m.length;
  return `<span lang="ja">${m.slice(0, a).join('')}<i${n ? ' class="dn"' : ''}>${m.slice(a, b).join('')}</i>${m.slice(b).join('')}</span>`;
}
const pitchWords = (r, n) => (n ? `the voice drops after ${moraeOf(r)[n - 1]}` : 'the voice rises and stays up');

/** The contour as a drawing: one dot for each beat, an open dot for the particle that would follow. */
export function contour(r, n, { particle = true } = {}) {
  const m = moraeOf(r);
  const up = highs(r, n);
  const list = particle ? [...m, 'が'] : m;
  const step = 46;
  const at = (i) => [24 + i * step, up[i] ? 18 : 52];
  const dots = list.map((c, i) => {
    const [x, y] = at(i);
    const open = i === m.length;
    return `<circle cx="${x}" cy="${y}" r="6" class="${open ? 'open' : ''}"/><text x="${x}" y="88" lang="ja"${open ? ' class="open"' : ''}>${c}</text>`;
  });
  const lines = list.slice(1).map((_, i) => {
    const [x1, y1] = at(i);
    const [x2, y2] = at(i + 1);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${n && i === n - 1 ? ' class="drop"' : ''}/>`;
  });
  return `<svg class="contour" viewBox="0 0 ${48 + (list.length - 1) * step} 98" style="--n:${list.length}" role="img" aria-label="${attr(`${r}: ${pitchWords(r, n)}`)}">${lines.join('')}${dots.join('')}</svg>`;
}

export function render(entry) {
  const { claims, sources } = entry;
  const STEM = entry.word.length > 1 ? entry.word.slice(0, -1) : entry.word;
  const steps = {};
  const says = {};
  const written = {};
  const shown = new Set();

  const claim = (ref) => {
    const c = claims[ref?.$];
    if (!c) throw new Error(`text without a record: ${JSON.stringify(ref)}`);
    return c;
  };
  const say = (reading, text = null) => {
    if (reading && !(reading in says)) says[reading] = text;
    return attr(reading);
  };
  /** English with Japanese inside it: the Japanese gets its own face. [字|じ] sets a reading over it. */
  const mixed = (t) =>
    esc(t)
      .replace(/\[([^|\]]+)\|([^\]]+)\]/gu, '\ue001$1\ue002$2\ue003')
      .replace(/(?:[぀-ヿ㐀-鿿々〜～（）「」・]|\ue001[^\ue003]*\ue003)+/gu, (m) => `<span class="jp" lang="ja">${m}</span>`)
      .replace(/\ue001/gu, '<ruby>')
      .replace(/\ue002/gu, '<rt>')
      .replace(/\ue003/gu, '</rt></ruby>');
  const tx = (ref) => {
    shown.add(ref.$);
    return claim(ref).text;
  };
  const state = (c) => (c.source_type === 'community_flagged' ? 'flag' : c.source_type === 'human_verified' ? 'ok' : isVerified(c) ? 'src' : 'ai');
  const worst = (refs) => {
    const all = refs.map((r) => state(claim(r)));
    return ['flag', 'ai', 'ok', 'src'].find((s) => all.includes(s)) ?? 'src';
  };
  /** Only a text that a reader has questioned carries a mark. Where the rest comes from is said once, at the entry's end. */
  const mark = (...refs) => {
    const s = worst(refs);
    for (const r of refs) shown.add(r.$);
    return s === 'flag' ? ` <button type="button" class="mk flag" data-c="${refs.map((r) => attr(r.$)).join(' ')}" aria-label="A reader has questioned this. Where this comes from">Questioned</button>` : '';
  };
  const from = (ref) => {
    shown.add(ref.$);
    return ` data-c="${attr(ref.$)}"`;
  };
  /** An item that "Show verified only" keeps or hides as one. */
  const item = (tag, refs, inner, extra = '') => `<${tag} data-p="${worst(refs)}"${extra}>${inner}</${tag}>`;
  const part = (inner, cls = '') => (inner ? `<div class="part${cls ? ` ${cls}` : ''}">${inner}</div>` : '');

  const know = (w) => ({ r: '', m: [], ...entry.peek?.[w] });
  const single = (w, r) => {
    if (r && w !== r && !(r in written)) written[r] = w;
    return `data-say="${say(r || w)}"`;
  };
  const jw = (w, r = know(w).r) => `<span class="jw" role="button" tabindex="0" lang="ja" ${single(w, r)} data-w="${attr(w)}">${ruby(w, r)}</span>`;
  const reading = (words, text) => {
    let out = '';
    let at = 0;
    for (const w of words) {
      const i = text.indexOf(w.w, at);
      out += text.slice(at, i) + (w.r && !isTail(w.w) ? w.r : w.w);
      at = i + w.w.length;
    }
    return out + text.slice(at);
  };
  const hot = (w) => w.startsWith(STEM) || w.startsWith('揚') || (entry.word === '上がる' && w.startsWith('あが'));
  /** A line of Japanese set from its word notes: readings over kanji, the word in red, breaks only between phrases. */
  const line = (ja, words) => {
    steps[ja] ??= words.map((w) => ({ ...w }));
    let at = 0;
    let out = '';
    for (const w of words) {
      const i = ja.indexOf(w.w, at);
      const gap = ja.slice(at, i);
      out += esc(gap);
      if (i > 0 && !isTail(w.w) && !/[「（『]$/u.test(ja.slice(0, i))) out += '<wbr>';
      const wide = /[0-9０-９]/u.test(w.w) && (w.r ?? '').length > 13;
      out += hot(w.w) ? `<b class="hot">${esc(w.w)}</b>` : wide ? esc(w.w) : ruby(w.w, w.r);
      at = i + w.w.length;
    }
    return out + esc(ja.slice(at));
  };
  const spoken = (ja, words) => `data-say="${say(reading(words, ja), ja)}" data-s="${attr(ja)}"`;
  const picture = (id, name = 'picture') => (id ? ` <a href="#${id}" class="pic">${name}</a>` : '');
  const phrase = (p, tag = 'p', withMark = true, after = '') => {
    const ja = tx(p.ja);
    const en = tx(p.en);
    return item(tag, [p.ja, p.en], `<span class="ja" role="button" tabindex="0" lang="ja" ${spoken(ja, p.words)} data-en="${attr(en)}">${line(ja, p.words)}</span> ${mixed(en)}${picture(p.pic)}${withMark ? mark(p.ja, p.en) : after}`, ' class="ph"');
  };
  /** Several AI phrases in a row carry one mark, on the heading; a phrase someone has checked carries its own. */
  const drafts = (refs) => refs.every((r) => state(claim(r)) === 'ai');
  const group = (list, tag = 'p') => {
    const refs = list.flatMap((p) => [p.ja, p.en]);
    const same = list.length > 1 && drafts(refs);
    return { head: same ? mark(...refs) : '', body: list.map((p) => phrase(p, tag, !same)).join('') };
  };
  const text = (ref, tag = 'p', cls = '') => (ref ? item(tag, [ref], `${mixed(tx(ref))}${mark(ref)}`, `${cls ? ` class="${cls}"` : ''}`) : '');

  /* ── the parts ── */
  const total = Object.values(claims).length;
  const good = Object.values(claims).filter(isVerified).length;
  const people = Object.values(claims).filter((c) => c.source_type === 'human_verified').length;

  const head = () => {
    const p = entry.pitch;
    const n = entry.count;
    return `<header><h1 role="button" tabindex="0" lang="ja" ${single(entry.word, entry.reading)}>${entry.head ?? ruby(entry.word, entry.reading)}</h1><p class="lead"${from(entry.lead)}>${mixed(tx(entry.lead))}</p>
<div class="facts"><button type="button" class="tap" data-say="${attr(entry.reading)}">Hear it</button>${p ? `<a class="pitch" href="#e-pitch" aria-label="Tokyo pitch accent ${p.n}: ${attr(pitchWords(entry.reading, p.n))}. See the pitch">${pitchLine(entry.reading, p.n)} <small${from(p.t)}>[${p.n}]</small></a>` : ''}${entry.level ? `<button type="button" class="lv" data-c="${entry.level.t.$}">${tx(entry.level.t)}</button>` : ''}${n ? `<button type="button" class="lv" data-open="count" data-c="${n.t.$}">${tx(n.t)}</button>` : ''}</div></header>
${entry.alsoLine ? text(entry.alsoLine, 'p', 'also') : entry.also?.length ? `<p class="also"><em>also written</em> ${entry.also.map((a) => jw(a.w, a.r)).join('　')}</p>` : ''}
<div class="study"><span id="known">${entry.status === 'New to you' || !entry.status ? 'New to you. No card yet.' : esc(entry.status)}</span><button type="button" class="tap" data-app="practice">Practice once</button><button type="button" class="tap" data-app="card">Make a card</button></div>`;
  };

  const pair = () => {
    const p = entry.pair;
    if (!p) return '';
    const cell = (q, kind, name) => `<span class="v"><b role="button" tabindex="0" lang="ja" ${single(q.w, q.r)}${q.w === entry.word ? '' : ` data-w="${attr(q.w)}"`}>${ruby(q.w, q.r)}</b><small><span lang="ja" class="jp">${kind}</span> ${name}</small><em>${esc(q.say)}</em></span>`;
    return part(`<div class="pair"${from(p.t)}>${cell(p.self, '自', 'intransitive')}<i aria-hidden="true">⇄</i>${cell(p.other, '他', 'transitive')}</div>${p.note ? text(p.note, 'p', 'small') : ''}`);
  };

  const sense = (s, seen) => {
    const no = s.pic ? `<a class="no" href="#${s.pic}" aria-label="${s.n}, see its picture">${s.n}</a>` : `<b class="no">${s.n}</b>`;
    const inside = s.phrases.flatMap((p) => [p.ja, p.en]);
    // when a meaning is an AI draft from top to bottom, one mark beside it covers the tags and phrases under it
    const one = s.short && drafts([s.short, ...s.tags, ...inside]);
    const tags = s.tags.map((t) => item('span', [t], `${mixed(tx(t))}${one || state(claim(t)) === 'src' ? '' : mark(t)}`, ` class="tag"${from(t)}`)).join(' ');
    const words = s.short
      ? `<span data-p="${worst([s.short])}" class="short">${mixed(tx(s.short))}${one ? mark(s.short, ...s.tags, ...inside) : mark(s.short)}</span><span class="alt"${from(s.full)}>${mixed(tx(s.full))}</span>`
      : `<span${from(s.full)}>${mixed(tx(s.full))}</span>`;
    const notes = s.notes.map((n) => ` <em${from(n)}>(${mixed(tx(n))})</em>`).join('');
    const KIN = { 'related words': 'near', opposites: 'opposite' };
    const rel = s.rel.map((r) => `<span class="rel"><em>${KIN[r.kind] ?? esc(r.kind)}</em> ${r.words.map((w) => {
      const first = !seen.has(w.w);
      seen.add(w.w);
      return `${jw(w.w, w.r)}${first && w.m[0] ? ` ${mixed(w.m[0])}` : ''}`;
    }).join('　')}</span>`).join('');
    const alike = !one && s.phrases.length > 1 && drafts(inside);
    const phrases = s.phrases.map((p, i) => phrase(p, 'span', !one && !alike, alike && i === s.phrases.length - 1 ? mark(...inside) : '')).join('');
    const thumb = s.thumb ? `<button type="button" class="thumb" data-look="${s.thumb}" aria-label="See the picture for meaning ${s.n}"><img src="art/${s.thumb}.webp" alt="${attr(entry.pictures?.[s.thumb]?.alt ?? '')}" loading="lazy"></button>` : '';
    return `<li value="${s.n}" id="m${s.n}"${thumb ? ' class="has"' : ''}>${no}${thumb}<span class="g">${words}</span>${notes}${tags ? ` <span class="tags">${tags}</span>` : ''}${rel}${phrases ? `<span class="phs">${phrases}</span>` : ''}</li>`;
  };
  const means = () => {
    const seen = new Set();
    let pos = '';
    const list = (senses) => senses.map((s) => {
      const top = s.pos && s.pos !== pos ? `<li class="pos">${s.voice ? `<span lang="ja" class="jp">${s.voice}</span> ` : ''}${esc(s.pos.replace(/ · /gu, ', '))}</li>` : '';
      pos = s.pos;
      return top + sense(s, seen);
    }).join('');
    const first = entry.senses.filter((s) => s.start);
    const rest = entry.senses.filter((s) => !s.start);
    const seenIn = (s) => Boolean(s.pic || s.thumb || s.phrases.some((p) => p.pic));
    const drawn = entry.senses.filter(seenIn).length;
    const meter = entry.senses.length > 3 ? `<div class="meter"><div class="ticks">${entry.senses.map((s) => `<a href="#m${s.n}"${seenIn(s) ? ' class="on"' : ''} aria-label="Meaning ${s.n}, ${seenIn(s) ? 'has a picture' : 'no picture yet'}">${s.n}</a>`).join('')}</div><p class="small">${drawn} of ${entry.senses.length} meanings have a picture.</p></div>` : '';
    const define = entry.define ? part(item('div', [entry.define.ja], `<p class="jt def" lang="ja"${entry.define.words.length ? ` role="button" tabindex="0" ${spoken(plain(tx(entry.define.ja)), entry.define.words)}` : ''}>${mixed(tx(entry.define.ja))}</p>${entry.define.en ? `<p>${mixed(tx(entry.define.en))}${mark(entry.define.ja, entry.define.en)}</p>` : `<p>${mark(entry.define.ja)}</p>`}`)) : '';
    const core = entry.core ? part(item('p', [entry.core], `<em>Core image</em> ${mixed(tx(entry.core))}${mark(entry.core)}`, ' class="core"')) : '';
    let folds = '';
    if (rest.length) {
      const groups = entry.groups ?? [['The other meanings', rest.map((s) => s.n)]];
      folds = groups.map(([name, ns]) => {
        const mine = rest.filter((s) => ns.includes(s.n));
        if (!mine.length) return '';
        pos = first.at(-1)?.pos ?? '';
        return `<details class="fold"><summary>${mixed(name)} <span>${mine.map((s) => s.n).join(', ')}</span></summary><ol class="means">${list(mine)}</ol></details>`;
      }).join('');
      const lost = rest.filter((s) => !groups.some(([, ns]) => ns.includes(s.n)));
      if (lost.length) throw new Error(`meanings in no group: ${lost.map((s) => s.n)}`);
    }
    pos = '';
    const main = list(first);
    return `${define}${core}${pair()}${meter}${rest.length ? '<h3>Start with these</h3>' : ''}<ol class="means">${main}</ol>${rest.length ? `<h3>The other ${rest.length} meanings</h3>${folds}` : ''}`;
  };

  const use = () => {
    const u = entry.use ?? {};
    const frame = u.frame ? part(item('div', [u.frameNote], `<p class="frame" lang="ja">${u.frame.map((q) => (Array.isArray(q) ? `<span class="slot"><span>${esc(q[0])}</span><small lang="en">${esc(q[1])}</small></span>` : `<span>${esc(q)}</span>`)).join('')}<b class="hot">${esc(u.frameEnd ?? entry.word)}</b>${mark(u.frameNote)}</p>`)) : '';
    const note = u.note ? part(text(u.note)) : '';
    let matrix = '';
    if (u.matrix) {
      // the first column is the word itself, the second its partner
      const own = entry.senses[0].voice;
      const VOICE = own ? [own, own === '自' ? '他' : '自'] : [];
      const cells = u.matrix.rows.flatMap((r) => r.cells.filter(Boolean));
      const refs = cells.flatMap((c) => [c.role, c.ja, c.en]);
      const same = refs.every((r) => state(claim(r)) === 'ai');
      const cell = (c, i) => (c ? item('td', [c.role, c.ja, c.en], `<small>${mixed(tx(c.role))}</small><span class="ja" role="button" tabindex="0" lang="ja" ${spoken(tx(c.ja), c.words)} data-en="${attr(tx(c.en))}">${line(tx(c.ja), c.words)}</span><span>${mixed(tx(c.en))}</span>${same ? '' : mark(c.role, c.ja, c.en)}`, ` data-h="${attr(u.matrix.heads[i])}"`) : `<td class="none" data-h="${attr(u.matrix.heads[i])}"><span>not used</span></td>`);
      matrix = part(`<h3>Which particle${same ? mark(...refs) : ''}</h3><table class="matrix"><thead><tr><th><span class="off">Particle</span></th>${u.matrix.heads.map((h, i) => `<th lang="ja">${esc(h)}${VOICE[i] ? ` <small>${VOICE[i]}</small>` : ''}</th>`).join('')}</tr></thead><tbody>${u.matrix.rows.map((r) => `<tr><th lang="ja">${esc(r.p)}</th>${r.cells.map(cell).join('')}</tr>`).join('')}</tbody></table>${u.matrix.note ? text(u.matrix.note, 'p', 'small') : ''}`);
    }
    const list = group(u.phrases ?? []);
    const idioms = group(u.idioms ?? []);
    const asked = entry.ask?.length ? `<details class="ask"><summary>Ask this entry</summary><div class="chips">${entry.ask.map((q, i) => `<button type="button" class="chip" aria-expanded="false" aria-controls="ask${i}">${mixed(q.q)}</button>`).join('')}${entry.check?.length ? '<button type="button" class="chip own" data-app="practice">Test me</button>' : ''}</div>${entry.ask.map((q, i) => {
      const g = group(q.list);
      return `<div class="ans" id="ask${i}" hidden>${q.t ? text(q.t) : ''}${g.body}${q.t ? '' : g.head}${q.try ? '<div class="try"></div>' : ''}</div>`;
    }).join('')}</details>` : '';
    return `${frame}${note}${matrix}${list.body ? part(`${list.head ? `<h3>Common phrases${list.head}</h3>` : ''}${list.body}`) : ''}${idioms.body ? part(`<h3>${mixed(entry.use.idiomHead ?? 'Set phrases')}${idioms.head}</h3>${idioms.body}`) : ''}${asked}`;
  };

  const forms = () => {
    if (!entry.forms?.length) return '';
    const base = [...entry.word];
    return `<div class="forms"${entry.formsNote ? from(entry.formsNote) : ''}>${entry.forms.map((q) => {
      const c = [...q.w];
      const cut = c.findIndex((ch, i) => ch !== base[i]);
      const n = cut < 0 ? 0 : cut;
      const r = entry.stem.r + q.w.slice(entry.stem.w.length);
      return `<div role="button" tabindex="0" ${single(q.w, r)}><b lang="ja"><s>${c.slice(0, n).join('')}</s>${c.slice(n).join('')}</b><span><em>${esc(q.en)}</em> <span class="jp" lang="ja">${esc(q.ja)}</span></span></div>`;
    }).join('')}</div>`;
  };
  const pitch = () => {
    const p = entry.pitch;
    if (!p) return '';
    const list = p.forms.length ? p.forms : [{ w: entry.word, r: entry.reading, n: p.n, en: 'plain', t: p.t }];
    return `<div id="e-pitch"><h3>Pitch</h3><div class="pv"><div class="stage" aria-live="polite">${contour(list[0].r, list[0].n)}<p>${pitchLine(list[0].r, list[0].n)} <small>[${list[0].n}]</small> <span>${esc(pitchWords(list[0].r, list[0].n))}</span></p></div><div class="chips">${list.map((f, i) => `<button type="button" class="chip" aria-pressed="${!i}" data-pitch="${i}" ${single(f.w, f.r)}${from(f.t)}><span class="jp" lang="ja">${esc(f.w)}</span> <small>${mixed(f.en)}</small></button>`).join('')}</div><p class="small">The line is the dictionary pattern for Tokyo speech. The open dot is a particle such as <span class="jp" lang="ja">が</span> after the word. The recording is an AI voice, and nobody has checked its accent. A particle on its own, such as <span class="jp" lang="ja">に</span> or <span class="jp" lang="ja">わ</span>, is too short to judge by ear or by program.</p></div></div>`;
  };

  const kanji = () => (entry.kanji ?? []).map((c) => {
    const here = c.here ?? '';
    const kun = c.kun.map((q) => (q.includes('.') ? `${q.replace('.', '（')}）` : q)).filter((q) => q !== here);
    const jp = (q) => `<span class="jp" lang="ja">${esc(q)}</span>`;
    const g = group(c.phrases);
    const spokenAs = here.replace(/（.*/u, '') || c.kun[0]?.replace('.', '') || c.on[0];
    return `<div class="kj"><b role="button" tabindex="0" lang="ja" data-say="${say(spokenAs)}"${from(c.t)}>${c.c}</b><p><strong>${mixed(tx(c.t))}</strong>${here ? `<br><em>here</em> ${jp(here)}` : ''}${kun.length ? `<br><em>kun</em> ${kun.map(jp).join('　')}` : ''}${c.on.length ? `<br><em>on</em> ${jp(c.on.join('　'))}` : ''}<br>${c.strokes} strokes, <em>from</em> ${c.parts ? item('span', [c.parts], `${mixed(tx(c.parts))}${mark(c.parts)}`, from(c.parts)) : ''}${c.kin.length ? `<br>${c.kin.map((q) => `${jw(q.w, q.r)}${q.m[0] ? ` ${mixed(q.m[0])}` : ''}`).join('　')}` : ''}<br><button type="button" class="go" data-app="kanji" data-kanji="${c.c}">Stroke order and practice</button></p></div>${g.body ? part(g.body + g.head) : ''}`;
  }).join('');

  const near = () => {
    const words = (entry.near ?? []).map((q) => item('div', [q.t], `<b role="button" tabindex="0" lang="ja" ${single(q.w, q.r)} data-w="${attr(q.w)}">${ruby(q.w, q.r)}</b><p>${q.opposite ? '<em>opposite</em> ' : ''}${mixed(tx(q.t))}${mark(q.t)}</p>`, ` class="cmp"${from(q.t)}`)).join('');
    const built = entry.built?.length ? `<h3>${mixed(entry.builtHead ?? 'Longer words')}</h3><div class="built">${entry.built.map((q) => `<div role="button" tabindex="0" ${single(q.w, q.r)} data-w="${attr(q.w)}"${from(q.t)}><b lang="ja">${ruby(q.w, q.r)}</b><span>${mixed(tx(q.t))}</span></div>`).join('')}</div>` : '';
    const s = entry.spelling;
    const spell = s ? `<h3>Same sound, other kanji</h3>${s.cards.map((c) => `<div class="cmp"${from(c.t)}><b lang="ja">${mixed(c.w).replace(/<\/?span[^>]*>/gu, '')}</b>${c.en ? text(c.en) : ''}<p lang="ja" class="jt">${mixed(tx(c.t))}</p>${c.ex.map((e) => {
      // the source's footnote star and its second spelling in brackets are printed, never spoken
      const spoken = e.ja.replace(/（[^）]*）|[*＊]/gu, '');
      const ja = plain(spoken);
      const kana = spoken.replace(/\[([^|\]]+)\|([^\]]+)\]/gu, '$2');
      return `<p class="ph"><span class="ja" role="button" tabindex="0" lang="ja" data-say="${say(kana, ja)}" data-s="${attr(ja)}" data-en="${attr(tx(e.en))}">${mixed(e.ja).replace(/<\/?span[^>]*>/gu, '')}</span> ${item('span', [e.en], `${mixed(tx(e.en))}${mark(e.en)}`)}</p>`;
    }).join('')}${c.plain ? `<p lang="ja" class="jt ex">${esc(c.plain)}</p>` : ''}</div>`).join('')}<p lang="ja" class="jt ex"${from(s.foot)}>${mixed(tx(s.foot))}</p>${s.footEn ? text(s.footEn) : ''}` : '';
    return `${words ? part(`<div class="cmps">${words}</div>`) : ''}${built}${spell}`;
  };

  const sents = () => {
    const list = entry.sentences ?? [];
    if (!list.length) return '';
    const later = list.some((s) => s.first) ? list.filter((s) => !s.first).length : 0;
    const have = Object.keys(KINDS).filter((k) => list.some((s) => s.kinds.includes(k)));
    const one = (s) => {
      const ja = tx(s.ja);
      const en = tx(s.en);
      const c = claim(s.ja);
      const alt = s.enSource && !isVerified(claim(s.en)) ? `<p class="alt"${from(s.enSource)}>${mixed(tx(s.enSource))}</p>` : s.enSource ? `<span hidden${from(s.enSource)}></span>` : '';
      const source = `<button type="button" class="src1" data-c="${attr(s.ja.$)}">${mixed(s.from)}</button>`;
      return `<li data-p="${state(c)}" data-kind="${s.kinds.join(' ')}"${later && !s.first ? ' class="later"' : ''}><p class="ja" role="button" tabindex="0" lang="ja" ${spoken(ja, s.words)} data-en="${attr(en)}">${line(ja, s.words)}</p><p data-p="${state(claim(s.en))}">${mixed(en)}${mark(s.en)}</p>${alt}<p class="from">${s.sense ? `<a href="#m${s.sense}">meaning ${s.sense}</a> · ` : ''}${s.kinds.map((k) => KINDS[k].toLowerCase()).join(', ')} · ${source}${state(c) === 'src' ? '' : mark(s.ja)}<span class="fit"></span></p></li>`;
    };
    return `<div class="kinds" role="group" aria-label="Which sentences"><button type="button" class="kind" data-kind="" aria-pressed="true">All</button>${have.map((k) => `<button type="button" class="kind" data-kind="${k}" aria-pressed="false">${KINDS[k]}</button>`).join('')}</div><div class="ready"><button type="button" class="kind" id="iplus" aria-pressed="false">At most one new word</button><label>for <select id="level" aria-label="Words you already know"><option value="host">my own words</option>${['N5', 'N4', 'N3', 'N2'].map((l) => `<option value="${l}">${l} words</option>`).join('')}</select></label></div><p class="from hint" id="sayfit">Tap a sentence to hear it and see it word by word.</p><ul class="sents${later ? ' folded' : ''}">${list.map(one).join('')}</ul>${later ? `<button type="button" class="tap" id="later">Show ${later} more</button>` : ''}`;
  };

  const history = () => {
    const h = entry.history;
    if (!h) return '';
    const rows = h.rows.map((q) => item('li', [q.t], `<b lang="ja">${q.r ? ruby(q.w, q.r) : esc(q.w)}</b>${q.when ? `<small>${esc(q.when)}</small>` : ''}<p>${mixed(tx(q.t))}${mark(q.t)}${picture(q.pic)}</p>`, from(q.t))).join('');
    const poem = h.poem ? `<div class="poem"><p class="ja" role="button" tabindex="0" lang="ja" data-say="${say(h.poem.say, h.poem.say)}"${from(h.poem.ja)}>${esc(tx(h.poem.ja)).replace(/(?<=ものを)/u, '<br>')}</p>${text(h.poem.en)}<p class="from">${mixed(h.poem.by)}</p></div>` : '';
    return `<ol class="hist">${rows}</ol>${poem}<p class="small">This is where the word has been, not how it is used today. From <button type="button" class="src1" data-c="${attr(h.rows[0].t.$)}">Wiktionary</button>.</p>`;
  };

  const src = () => {
    const used = Object.values(claims).reduce((m, c) => m.set(c.source, (m.get(c.source) ?? 0) + 1), new Map());
    return `<ul class="src">${Object.entries(sources).map(([k, s]) => `<li>${s.url ? `<a href="${attr(s.url)}" target="_blank" rel="noopener">${mixed(s.name)}</a>` : `<b>${mixed(s.name)}</b>`}${used.get(k) ? ` · ${used.get(k)} here` : ''}<br>${mixed(k === 'elevenlabs' && entry.voiceBy ? `Every line on this page is read by ${entry.voiceBy}, one of Bunki’s four voices. An AI voice` : s.for)}. ${mixed(s.by)}. ${mixed(s.license)}.</li>`).join('')}</ul>`;
  };

  const plain = (t) => t.replace(/\[([^|\]]+)\|([^\]]+)\]/gu, '$1');
  const bands = [
    ['means', 'Meanings', null, means()],
    ['use', 'Use', 'How it is used', use()],
    ['forms', 'Forms', 'Forms', `${forms()}${pitch()}`],
    ['kanji', 'Kanji', 'Kanji', kanji()],
    ['near', 'Words', 'Words close to it', near()],
    ['sents', 'Sentences', 'Sentences', sents()],
  ].filter(([, , , inner]) => inner);
  const icon = (w) => `<svg viewBox="0 0 24 18" width="24" height="18" aria-hidden="true"><rect x=".75" y=".75" width="22.5" height="16.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="${23 - w}" y="1" width="${w}" height="16" fill="currentColor"/></svg>`;
  const none = '<p class="nothing">Nothing in this part has been checked yet. <button type="button" class="go" data-trust="all">Show the AI drafts</button></p>';
  const hist = history();
  const html = `<aside id="entry" aria-label="Full entry"><nav aria-label="In this entry"><div class="m"><div class="jump">${bands.map(([id, name]) => `<a href="#e-${id}">${name}</a>`).join('')}<a href="#e-src">Sources</a></div><div id="pane" role="group" aria-label="Width of the entry"><button type="button" data-pane="side" title="Beside the pictures" aria-label="Side: beside the pictures">${icon(8)}</button><button type="button" data-pane="half" title="Half the window" aria-label="Half the window">${icon(12)}</button><button type="button" data-pane="full" title="The whole window" aria-label="Full: the whole window">${icon(22)}</button></div></div></nav>
<section class="band b-head"><div class="m">${head()}</div></section>
${bands.map(([id, , title, inner]) => `<section class="band b-${id}" id="e-${id}"><div class="m">${title ? `<h2>${title}</h2>` : ''}${inner}${none}</div></section>`).join('\n')}
${hist ? `<details class="band b-hist" id="e-hist"><summary><span class="m">Where <span class="jp" lang="ja">${esc(entry.word)}</span> comes from</span></summary><div class="m">${hist}</div></details>` : ''}
<details class="band b-src" id="e-src"><summary><span class="m">Sources <span>· ${Object.keys(sources).length}</span></span></summary><div class="m">${src()}</div></details>
<section class="band b-end" aria-label="Where the texts come from"><div class="m"><div class="trust"><div class="seg" role="group" aria-label="What to show"><button type="button" data-trust="all" aria-pressed="true">Everything</button><button type="button" data-trust="verified" aria-pressed="false">Show verified only</button></div><p>${good} of ${total} texts come from a named source${people ? `, ${people} of them checked by a person` : ''}. The others were written by AI${entry.checked ? ` and read for mistakes by ${entry.checked.by} on ${entry.checked.on}` : ''}.${people ? '' : ' No teacher has checked this entry yet.'}</p></div></div></section>
<button type="button" id="old" hidden><span class="m">Old page</span></button>
<div id="foot" role="group" aria-label="How well do you know it?"><div class="m">${['Unknown', 'Not sure', 'Know it'].map((q) => `<button type="button" class="mark" aria-pressed="false">${q}</button>`).join('')}</div></div></aside>
<div id="grip" role="separator" aria-orientation="vertical" aria-label="Width of the entry" aria-controls="entry" tabindex="0"></div>
<div id="acts"><button type="button" id="hear" aria-label="Hear all of it" title="Hear all of it"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path class="go" d="M7 4.5v15l12-7.5z"/><path class="stop" d="M6.5 5h3.6v14H6.5zM13.9 5h3.6v14h-3.6z"/></svg></button><button type="button" id="full" aria-expanded="false" aria-controls="entry">Full entry</button></div>`;

  for (const list of Object.values(steps)) {
    for (const w of list) {
      if (isTail(w.w)) w.tail = 1;
      const [o, or] = (w.of || '').split('|');
      const r = o ? or || o : w.r || w.w;
      say(r);
      if (o && or && o !== or && !(or in written)) written[or] = o;
      if (!o && w.r && w.r !== w.w && !(w.r in written)) written[w.r] = w.w;
    }
  }
  for (const q of entry.check ?? []) {
    const japanese = !/[a-z]/iu.test(q.o.join('')); // an answer in English is read, never spoken
    const whole = japanese ? (q.t[0] + q.o[q.ok] + (q.t[1] ?? '')).replace(/。[^。]*$/u, '。') : q.t[0];
    say(whole, whole);
    shown.add(q.why.$);
  }
  for (const p of Object.values(entry.pictures ?? {})) if (p.why) shown.add(p.why.$);
  if (entry.count?.note) shown.add(entry.count.note.$);
  const missed = Object.keys(claims).filter((id) => !shown.has(id));
  if (missed.length) throw new Error(`records nothing shows: ${missed.join(', ')}`);

  const data = {
    word: entry.word,
    reading: entry.reading,
    stem: STEM,
    steps,
    near: entry.peek ?? {},
    check: (entry.check ?? []).map((q) => ({ ...q, why: claims[q.why.$].text, c: q.why.$ })),
    pitch: entry.pitch ? (entry.pitch.forms.length ? entry.pitch.forms : [{ w: entry.word, r: entry.reading, n: entry.pitch.n }]).map((f) => ({ svg: contour(f.r, f.n), line: `${pitchLine(f.r, f.n)} <small>[${f.n}]</small> <span>${esc(pitchWords(f.r, f.n))}</span>` })) : [],
    count: entry.count ? { hits: entry.count.hits, sentences: entry.count.sentences, by: entry.count.by, of: entry.count.of, rank: entry.count.rank, words: entry.count.words, note: claims[entry.count.note.$].text } : null,
    claims: Object.fromEntries(Object.entries(claims).map(([id, c]) => [id, { f: c.field, t: c.text, s: c.source_type, o: c.source, l: c.license, k: c.confidence, n: c.reviewer_note, u: c.url ?? null, b: c.base, v: c.review ?? null }])),
    sources: Object.fromEntries(Object.entries(sources).map(([k, s]) => [k, { name: s.name, by: s.by, url: s.url }])),
    words: { types: SOURCE_TYPES, confidence: CONFIDENCE },
    pictures: Object.fromEntries(Object.entries(entry.pictures ?? {}).map(([k, p]) => [k, { work: p.work, why: p.why ? claims[p.why.$].text : null, c: p.why?.$ ?? null }])),
    card: {
      lead: claims[entry.lead.$].text,
      pitch: entry.pitch?.n ?? null,
      senses: entry.senses.map((s) => ({ n: s.n, en: claims[(s.short ?? s.full).$].text, c: (s.short ?? s.full).$ })),
      sentences: (entry.sentences ?? []).map((s) => ({ ja: claims[s.ja.$].text, en: claims[s.en.$].text, sense: s.sense, c: s.ja.$, from: s.from })),
    },
  };
  const kept = html.replace(/([^\s<>]+) (<button type="button" class="mk [^>]*>[^<]*<\/button>)/gu, '<span class="nb">$1 $2</span>');
  return { html: kept, data, says, written };
}
