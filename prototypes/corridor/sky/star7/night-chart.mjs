// The night chart: the star lens's map button, its way back, and the rose of eight region seals.
// The engine's own draw pass calls sync(); nothing here keeps time. The chart flies only through
// W's calls, and records a visit only for a star really selected or a family chosen on the shelf.
import { chartBearing, roseMotion } from './chart-bearing.mjs';
import { engrave } from './chart-engraving.mjs';
import { nightInk } from './chart-ink.mjs';
import { makeChartShelf } from './chart-shelf.mjs';
import { makeNightIndex } from './night-index.mjs';
import { makeStarWords } from './star-words.mjs';
import { makeWordInlay } from './word-inlay.mjs';

const OVERVIEW = 0.92; // how far st.fzS has settled before the seals may stand
const PIN_HALF = 22;
const FIELD = /^(INPUT|TEXTAREA|SELECT)$/;
const quarter = v => Math.round(v * 4) / 4;

const EN = {
  title: 'Star chart',
  find: 'Find a word',
  prior: 'Back to the earlier view',
  visited: (seen, total) => `${seen} of ${total} families visited`,
  seals: 'Open a seal to explore',
  chart: 'Open the star chart to explore',
};
const JA = {
  title: '星図',
  find: '言葉を探す',
  prior: '前の眺めに戻る',
  visited: (seen, total) => `${total}の仲間のうち${seen}を訪問済み`,
  seals: '印を開いて探索',
  chart: '星図を開いて探索',
};

// The same three real members that appear in the first row of this region.
// The sign can be a radical absent from the words. Underline only the member
// a learner can actually find there. Never shorten a spelling or a reading.
export function chartExample(index, family) {
  if (!family || index.families.get(family.ci) !== family) return null;
  const candidates = family.members.slice(0, 3).map(k => index.character(k))
    .filter(c => c && c.ci === family.ci && family.members.includes(c.id))
    .sort((a, b) => Number(b.text === family.sign) - Number(a.text === family.sign));
  for (const member of candidates) {
    for (const wi of member.words.slice(0, 4)) {
      const word = index.word(wi);
      if (!word?.members.includes(member.id) || !word.text.includes(member.text)) continue;
      if (!/^[\p{Script=Han}々ぁ-ゖァ-ヶー]{2,3}$/u.test(word.text)
        || !/^[ぁ-ゖァ-ヶー]{1,6}$/u.test(word.reading)) continue;
      return { member, word };
    }
  }
  return null;
}

export function installNightChart(api) {
  const { W, S, ui } = api ?? {};
  const doc = ui?.ownerDocument;
  if (!W || !S || !doc || api.ok === false || S.dead) return null;
  if (W.nightChart) return W.nightChart;

  const ja = api.opt?.lang === 'ja';
  const words = ja ? JA : EN;
  const out = [0, 0, 0];
  let tried = false, gone = false;
  let index = null, view = null, inlay = null, companion = null, intro = null;
  let back = null; // W's one-use bookmark of the view before the last choice
  let lastSel = -1, lastOpened = null;
  // Cache only the latest verified record for display. The index owns membership.
  const record = ci => {
    if (index.visit(ci)) lastOpened = index.families.get(ci);
  };
  let drawnState = '', drawnSeat = '';
  let hovered = null, focused = null, turned = null;
  let fitted = null, grip = null;
  const muted = new WeakSet();
  const releaseRose = () => {
    fitted = grip = turned = hovered = focused = null;
  };
  const examples = new Map();
  const exampleFor = family => {
    if (!family) return null;
    if (!examples.has(family)) examples.set(family, chartExample(index, family));
    return examples.get(family);
  };
  const cueFor = (door, family, seated) => family
    ? (door === family.sign
      ? (ja ? `${door}を開く` : `Open ${door}`)
      : (ja ? `${door}で${family.sign}を探す` : `Open ${door} for ${family.sign}`))
    : seated ? words.seals : words.chart;

  const nameOf = r => (ja ? r.ja || r.en : r.en || r.ja) || r.mark;
  const origin = () => index.families.get(W.star.con1) ?? index.families.get(W.star.bearingCi)
    ?? index.families.get(W.star.face);
  const activeRegion = () => origin()?.region ?? lastOpened?.region ?? view.regions[0].i;

  const introUp = () => {
    if (!intro?.isConnected) intro = doc.querySelector('.pl-intro'); // it may arrive late
    return !!intro && !intro.hidden;
  };
  const shown = () => {
    const st = W.star;
    return !S.dead && !S.paused && !!W.ready && !!st?.ok && W.lens === 'star'
      && !(st.sel >= 0) && !st.wv && !(st.word >= 0)
      && !api.wall?.mode?.() && !W.web?.isOpen?.() && !introUp();
  };

  const goBack = () => {
    const fly = back;
    back = null;
    fly?.();
  };
  const known = {
    family: ci => index.families.has(ci),
    kanji: k => index.character(k),
    word: wi => index.word(wi),
  };
  const flights = {
    family: ci => W.starFrame(ci),
    kanji: k => W.starGo(k),
    word: wi => W.starWordOpen(wi),
  };
  const choose = (kind, id) => {
    if (!known[kind]?.(id) || !shown()) return;
    const bookmark = W.nightBookmark?.();
    if (flights[kind](id) === false) return;
    back = typeof bookmark === 'function' ? bookmark : null;
    if (kind === 'family') record(id); // a character is recorded when st.sel really changes
  };

  const node = (tag, className, text) => {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  };
  const button = (className, text, onClick) => {
    const el = node('button', className, text);
    el.setAttribute('type', 'button');
    // Only a bearing shares the sky's existing glass gesture. Other controls
    // retain exclusive ownership, including the map button and Back.
    if (className !== 'nc-pin') el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('click', onClick);
    return el;
  };

  const build = () => {
    const root = node('div', 'nc-chart');
    root.hidden = true;
    const map = button('nc-map', '', () => shelf.show(activeRegion(), map));
    const tally = node('span', 'nc-tally');
    map.lang = ja ? 'ja' : 'en';
    map.append(node('span', 'nc-compass'), node('span', 'nc-map-title', words.title), tally);
    const prior = button('nc-prior', '↶', goBack);
    prior.setAttribute('aria-label', words.prior);
    const bar = node('div', 'nc-bar');
    bar.append(map, prior);

    const caption = node('p', 'nc-caption');
    const rose = node('div', 'nc-rose');
    rose.hidden = true;
    const canvas = node('canvas', 'nc-engraving');
    canvas.setAttribute('aria-hidden', 'true');
    const regions = [...index.regions].sort((a, b) => a.i - b.i);
    const pins = regions.map(r => {
      const pin = button('nc-pin', r.mark, e => {
        if (!chart.ready || !shown() || view.shelf.dialog.open) return;
        // Native keyboard/assistive activation has no pointing device.
        if ((e.detail > 0 || e.pointerType) && muted.has(pin)) return;
        turned = hovered = focused = null;
        shelf.show(r.i, pin);
      });
      // A touch still goes straight to the shelf. Moving a pointer over the
      // map, or tabbing across it, never moves the eye or makes a visit.
      pin.addEventListener('pointermove', e => {
        if (e.pointerType === 'mouse' && !e.buttons && chart.ready) hovered = r.i;
      });
      const leave = () => { if (hovered === r.i) hovered = null; };
      pin.addEventListener('pointerleave', leave);
      pin.addEventListener('pointercancel', leave);
      pin.addEventListener('focus', () => {
        if (chart.ready && pin.matches?.(':focus-visible') !== false) focused = r.i;
      });
      pin.addEventListener('blur', () => { if (focused === r.i) focused = null; });
      return pin;
    });
    const at = node('div', 'nc-origin');
    at.setAttribute('aria-hidden', 'true'); // also named on the existing map button
    const sign = node('strong', 'nc-origin-sign');
    const meaning = node('span', 'nc-origin-name');
    at.append(node('span', '', ja ? '出発点' : 'From'), sign, meaning);
    rose.append(canvas, at, ...pins);
    root.append(bar, caption, rose);
    const shelf = makeChartShelf(root, { index, ja, choose });

    const style = node('style', '', nightInk);
    ui.append(style, root);
    return { style, root, shelf, bar, map, tally, prior, caption, rose, canvas, regions, pins, at, sign, meaning };
  };

  const hide = () => {
    chart.heading = null;
    chart.bearing = null;
    chart.ready = false;
    releaseRose();
    drawnState = '';
    if (!view) return;
    if (view.shelf.dialog.open) view.shelf.close();
    if (!view.root.hidden) view.root.hidden = true;
  };

  // All eight regions at their true points, or no seat at all.
  const findSeat = () => {
    const points = [];
    for (const { i } of view.regions) {
      if (!W.nightPoint?.(i, out)) return null;
      points.push([out[0], out[1]]);
    }
    return chartBearing(S.W, S.H, S.foot, S.px, S.py, points);
  };

  const writeState = ({ region, light, overview, seat, current, latest, wide, centre, destination, room }) => {
    const { root, map, tally, prior, caption, regions, pins } = view;
    const seen = index.count(), total = index.families.size;
    root.dataset.ground = light ? 'paper' : 'night';
    tally.textContent = `${seen}/${total}`;
    const zone = regions.find(r => r.i === region);
    const next = index.families.get(index.next(region));
    const from = current && (ja ? `出発点 ${current.sign}` : `From ${current.sign}`);
    // The chart owns its verified origin. A short complete name fits the
    // 76px hub. For longer labels the map has the full accessible name.
    const sense = (ja ? current?.ja : current?.en)?.trim() || '';
    const short = (ja ? /^[ぁ-ゖー]{1,5}$/u : /^[a-z]{1,7}$/iu).test(sense) && sense !== current?.sign;
    const last = latest && (ja ? `最近 ${latest.sign}` : `Last ${latest.sign}`);
    // The shelf lists this exact family first. A completed region offers its
    // ordinary shelf. No view or suggestion is recorded by this code.
    const guide = cueFor(seat ? zone.mark : words.title, next, !!seat);
    const target = regions.find(r => r.i === destination) ?? zone;
    const family = index.families.get(index.next(target.i));
    const example = room && exampleFor(family);
    const cue = seat ? cueFor(target.mark, family, true) : guide;
    const announce = example && `${example.word.text} · ${example.word.reading}`;
    // The map button always opens the true origin region, even if a different
    // pin has a keyboard preview. Its accessible name must describe that action.
    map.setAttribute('aria-label', [words.title, words.find, words.visited(seen, total),
      nameOf(zone), from, sense !== current?.sign && sense, last, guide,
      destination === region && announce].filter(Boolean).join(' · '));
    prior.hidden = !back;
    view.at.hidden = !centre;
    view.sign.textContent = current?.sign ?? '';
    view.meaning.hidden = !(centre && short);
    view.meaning.textContent = centre && short ? sense : '';
    caption.hidden = !wide;
    caption.textContent = [!centre && from, last, cue].filter(Boolean).join(' · ');
    if (example) {
      const { member, word } = example;
      const offset = word.text.indexOf(member.text);
      const line = node('span', 'nc-example');
      line.lang = 'ja';
      const spelling = node('span', 'nc-spelling');
      spelling.append(word.text.slice(0, offset), node('span', 'nc-member', member.text),
        word.text.slice(offset + member.text.length));
      line.append(spelling, node('span', 'nc-reading', word.reading));
      caption.append(line);
    }
    if (room) caption.dataset.seated = '1';
    else delete caption.dataset.seated;
    // The order comes from the index, never from the shelf's changing "next"
    // promotion. A visit changes the kind of one mark, never its location.
    view.groups = seat ? regions.map(r => ({
      i: r.i, items: r.families.map(ci => ({ ci, seen: index.seen(ci), next: ci === family?.ci })),
    })) : null;
    // Change the heading token only when its content can change.
    // The renderer owns layout measurements and the hit map.
    chart.heading = { bar: view.bar, caption: wide ? caption : null, origin: current };
    chart.bearing = wide ? { ci: current?.ci, seen: index.seen, overview } : null;
    regions.forEach((r, n) => {
      const visits = index.count(r.i);
      if (visits) pins[n].dataset.seen = '1';
      pins[n].setAttribute('aria-pressed', String(r.i === region));
      const preview = seat && r.i === target.i;
      if (preview && r.i !== region) pins[n].dataset.preview = '1';
      else delete pins[n].dataset.preview;
      pins[n].setAttribute('aria-label', [`${r.mark} — ${nameOf(r)}`,
        words.visited(visits, r.families.length), preview && family && cue,
        preview && announce].filter(Boolean).join(' · '));
    });
  };

  const drawSeat = ({ region, light, seat, destination }) => {
    view.at.style.transform = `translate3d(${quarter(seat.cx)}px,${quarter(seat.cy)}px,0) translate(-50%,-50%)`;
    seat.pins.forEach((p, n) => {
      view.pins[n].style.transform =
        `translate3d(${quarter(p.x) - PIN_HALF}px,${quarter(p.y) - PIN_HALF}px,0)`;
    });
    const seen = view.regions.map(r => index.count(r.i) > 0);
    engrave(view.canvas, seat, { w: S.W, h: S.H, dpr: S.dpr, seen, selected: region, light,
      groups: view.groups, preview: destination !== region ? destination : null });
  };

  const draw = () => {
    if (!view) {
      if (tried || !W.ready || !W.star?.ok) return;
      tried = true;
      index = makeNightIndex(W);
      if (!index) return;
      view = build();
      inlay = makeWordInlay({ W, S, ui, index, ja });
      companion = makeStarWords({ W, S, ui, index, ja });
    }
    const st = W.star;
    if (st.sel !== lastSel) {
      lastSel = st.sel;
      record(index.character(lastSel)?.ci);
    }
    const allowed = !api.wall?.mode?.() && !W.web?.isOpen?.() && !introUp();
    const live = inlay.sync(allowed);
    chart.forked = live ?? null;
    if (live) {
      if (ui.dataset.wordBranches !== 'on') ui.dataset.wordBranches = 'on';
    } else if (ui.dataset.wordBranches !== undefined) delete ui.dataset.wordBranches;
    chart.fanned = companion.sync(allowed && !live && !S.paused && W.ready && st.ok) ?? null;
    if (!shown()) return hide();

    const overview = !!st.far && st.fzS >= OVERVIEW;
    const seat = overview ? findSeat() : null;
    const current = origin(), latest = lastOpened;
    const wide = overview || st.fzS > 0.19 || (st.unit > 0 && st.unit < 11.5);
    const centre = !!current && !!seat && seat.radius >= 68;
    const region = current?.region ?? latest?.region ?? view.regions[0].i;
    if (!seat || view.shelf.dialog.open) releaseRose();
    else fitted = seat;
    const destination = focused ?? hovered ?? turned ?? region;
    // The example fits between the rails with the trail raised and two lines
    // of guide. A short or high seat still has its ordinary concise guide.
    const room = centre && S.W >= 320 && S.H > 600 &&
      (seat.cy - seat.radius >= 263 || seat.cx - seat.radius >= 330);
    const now = { region, light: S.look === 'paper', overview, seat, current, latest, wide, centre,
      destination, room };
    // Revisiting a family can change order without changing the count.
    const state = [region, now.light, overview, !!seat, !!back, index.count(),
      current?.ci, latest?.ci, wide, centre, destination, room].join();
    if (state !== drawnState) {
      writeState(now);
      drawnState = state;
    }
    if (seat) {
      const spots = seat.pins.flatMap(p => [p.x, p.y, p.toX, p.toY].map(quarter));
      const key = [state, S.W, S.H, S.dpr, ...spots].join();
      if (key !== drawnSeat) {
        drawSeat(now);
        drawnSeat = key;
      }
    }
    if (view.rose.hidden !== !seat) view.rose.hidden = !seat;
    if (view.root.hidden) view.root.hidden = false;
    chart.ready = !!seat; // false gives the sky its native labels back
  };

  const chart = {
    heading: null,
    bearing: null,
    ready: false,
    // Called only by the sky's pointer owner. A plain tap is still a native
    // button click. A drag, lost capture or second contact never opens it.
    takeRose(target, canvas, x, y, slop) {
      if (!chart.ready || !fitted || !shown() || view.shelf.dialog.open) return null;
      const pin = target === canvas ? null : target;
      const n = view.pins.indexOf(pin);
      if (target !== canvas && n < 0) return null;
      if (pin) muted.add(pin);
      const region = pin ? view.regions[n].i : null;
      const turn = roseMotion(fitted, S, x, y);
      const { W: width, H: height, foot } = S;
      const token = grip = {};
      let moved = false, preview = false;
      const valid = () => grip === token && chart.ready && fitted && !gone &&
        S.W === width && S.H === height && S.foot === foot && W.star.far &&
        W.star.fzS >= OVERVIEW && shown() && !view.shelf.dialog.open;
      return {
        pin,
        move(u, v) {
          if (!valid() || (!moved && Math.hypot(u - x, v - y) <= slop)) return null;
          moved = true;
          const delta = turn(u, v);
          if (!preview && Math.abs(delta) > .001) {
            preview = true;
            // Stay on the last held family after lift. The next tap still
            // enters its real shelf. No visit or change to the From bearing.
            hovered = focused = null;
            turned = region;
          }
          return delta;
        },
        finish(up) {
          const tap = up && valid() && !moved;
          if (tap && pin) muted.delete(pin);
          if (grip === token) {
            grip = null;
            if (!up || (tap && !pin)) turned = null;
          }
          return !!pin || !tap; // only a real canvas tap may reach pick()
        },
      };
    },
    forked: null,
    fanned: null,
    // The incoming phone page has no visible count until either its own
    // words take the surface or the settled native ring remains in charge.
    get enteringWords() {
      const st = W.star;
      return !!(companion && !gone && !chart.fanned && W.lens === 'star' &&
        S.W >= 318 && S.W <= 600 && st?.sel >= 0 && st.lay?.k === st.sel &&
        st.selA < 1 && !st.wv && !(st.why >= 0) && !st.far && st.fzS <= .24);
    },
    sync() {
      if (gone) return;
      if (S.dead) {
        chart.destroy();
        return;
      }
      try {
        draw();
      } catch {
        try { inlay?.sync(false); } catch { /* ignore */ }
        try { companion?.sync(false); } catch { /* ignore */ }
        chart.forked = null;
        chart.fanned = null;
        if (ui.dataset.wordBranches !== undefined) delete ui.dataset.wordBranches;
        hide(); // the sky goes on without its chart
      }
    },
    // True keeps the key from the sky; the event's own default is never cancelled.
    key(e) {
      if (gone || !view) return false;
      if (view.shelf.dialog.open) return true;
      if (e.isComposing || e.keyCode === 229) return false;
      const path = e.composedPath?.() ?? [];
      if (e.key === 'Enter' || e.key === ' ') return path.includes(view.root)
        || !!inlay?.contains(path[0]) || !!companion?.contains(path[0]);
      if (e.key !== 'Escape' || !back || !shown()) return false;
      if (path[0]?.isContentEditable || FIELD.test(path[0]?.tagName)) return false;
      goBack();
      return true;
    },
    destroy() {
      if (gone) return;
      gone = true;
      chart.heading = null;
      chart.bearing = null;
      chart.ready = false;
      releaseRose();
      chart.forked = null;
      chart.fanned = null;
      try { inlay?.destroy(); } catch { /* ignore */ }
      try { companion?.destroy(); } catch { /* ignore */ }
      inlay = companion = null;
      if (ui.dataset.wordBranches !== undefined) delete ui.dataset.wordBranches;
      view?.shelf.destroy();
      view?.root.remove();
      view?.style.remove();
      index = view = intro = back = lastOpened = null;
      if (W.nightChart === chart) delete W.nightChart;
    },
  };
  W.nightChart = chart;
  return chart;
}
