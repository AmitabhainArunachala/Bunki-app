// A landing for each of the eight regions, with the same exact return as a star.
// The engine's own draw pass calls sync(); nothing here keeps time. The chart flies only through
// W's calls, and records a visit only for a star really selected or a family chosen on the shelf.
import { chartBearing } from './chart-bearing.mjs';
import { paintValley, valleyView, regionTitles } from './valley.mjs';
import { nightInk } from './chart-ink.mjs';
import { makeChartShelf, chartAtLevel, chartLandmarks } from './chart-shelf.mjs';
import { makeNightIndex } from './night-index.mjs';
import { makeStarWords, closeMount } from './star-words.mjs';
import { makeWordInlay } from './word-inlay.mjs';

// Shared with the local ink and its hit map in drawStars. Orientation is
// measured, never inferred from the far/near intent when the user reverses.
const OVERVIEW = .5;
const ORIGIN = .16; // the local relief has resolved into one named region
const seatPhase = seat => seat.phase ?? Math.atan2(seat.pins[0].y-seat.cy, seat.pins[0].x-seat.cx);
const PIN_HALF = 22;
const FIELD = /^(INPUT|TEXTAREA|SELECT)$/;
const quarter = v => Math.round(v * 4) / 4;

// The app measures the Kyoto button outside this shadow root. Its position
// changes independently of the nav bar, including after a device rotation.
// Ignore the side rails here, since the valley already reserves both edges.
function landingSpace(S, trail) {
  const bottom = S.H - S.foot;
  let floor = bottom, end = 0;
  for (const [x, y, w, h] of S.clear ?? []) {
    if (x + w <= 56 || x >= S.W - 70 || !(y >= bottom / 2 && y < bottom && h > 0)) continue;
    floor = Math.min(floor, Math.floor(y) - 4);
    end = Math.max(end, Math.ceil(y + h) + 4);
  }
  const narrow = S.W < 314; // two columns in valleyView
  // Below 456px the chart heading must pass under the centre menu.
  const header = S.W < 456 ? (trail ? 142 : 104) : (trail ? 84 : 58);
  const roomy = narrow ? header + 204 : Math.max(238, (header + 44) / .45);
  if (floor >= roomy) return { bottom, floor, end };
  const below = end > 0 && bottom - end >= 2 * PIN_HALF;
  const rows = (narrow ? 4 : 2) - Number(below);
  const first = header + PIN_HALF + 1;
  const last = floor - PIN_HALF - 1;
  // If even bare 44px destinations would overlap, keep the full chart
  // button and its search, with no clipped landscape controls.
  if (last - first < (rows - 1) * 45) return null;
  return { bottom, floor, end, strip: { below, rows, first, last } };
}

function landings(S, space, phase, trail) {
  const { bottom, floor, end, strip } = space;
  const ranges = strip ? strip.rows + Number(strip.below) : 0;
  const view = valleyView(S.W, S.H, S.H - Math.max(238, floor), phase, S.reduced, trail, ranges);
  if (!view || !strip) return view;
  // On short screens the street button may run between two banks.
  // Keep the painted peaks and native button centres on the same projection.
  const { below, rows, first, last } = strip;
  view.floor = bottom;
  view.top = Math.max(first, Math.min(view.top, last - (rows - 1) * 45));
  const pitch = rows > 1 ? (last - view.top) / (rows - 1) : 0;
  view.pitch = ((below ? (end + bottom) / 2 : last) - view.top) / (view.rows - 1);
  for (const p of view.points) {
    p.showNames = false;
    p.y = p.row < rows ? view.top + p.row * pitch : (end + bottom) / 2;
  }
  return view;
}

const EN = {
  title: 'Star chart',
  find: 'Find a word',
  prior: 'Back to the earlier view',
  visited: (seen, total) => `${seen} of ${total} ${total === 1 ? 'family' : 'families'} visited`,
  seals: 'Choose a region',
  chart: 'Open the star chart to explore',
};
const JA = {
  title: '星図',
  find: '言葉を探す',
  prior: '前の眺めに戻る',
  visited: (seen, total) => `${total}の仲間のうち${seen}を訪問済み`,
  seals: '領域を選ぶ',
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
      if (word.text.indexOf(member.text) !== word.text.lastIndexOf(member.text)) continue;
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
  const mount = closeMount(ui, S, W);
  let tried = false, gone = false;
  let index = null, view = null, inlay = null, companion = null, intro = null;
  let back = null; // W's one-use bookmark of the view before the last choice
  let lastSel = -1, lastOpened = null;
  // Cache only the latest verified record for display. The index owns membership.
  const record = ci => {
    if (index.visit(ci)) lastOpened = index.families.get(ci);
  };
  let drawnState = '', drawnSeat = '', viewport = '';
  // The renderer's last visible origin is consumed once, before its next
  // frame clears the 3D ink. Retain it for an exact reversal of this flight.
  let departure = null;
  let hovered = null, focused = null, turned = null;
  let fitted = null, grip = null;
  let press = null, revisit = null;
  let drawnBand = 0, drawnCode = '', pendingPin = null;
  const sameBand = () => drawnBand === (W.studyBand || 0) && drawnCode === (W.studyCode || '');
  const releaseRose = () => {
    fitted = grip = pendingPin = turned = hovered = focused = press = null;
  };
  // A level can change between two input events, before the next paint.
  // Neither a press nor its delayed click belongs to the replacement shelf.
  const activePins = () => {
    if (!sameBand()) { releaseRose(); return false; }
    return !gone && chart.ready && fitted && W.star.fzS >= (fitted.axis ? ORIGIN : OVERVIEW) &&
      shown() && !view.shelf.dialog.open;
  };
  const examples = new Map();
  let chartIndex = null, chartBand = 0;
  const browse = () => {
    const band = W.studyBand || 0;
    if (!chartIndex || chartBand !== band) {
      chartIndex = chartLandmarks(chartAtLevel(index, band, wi => W.lvl[wi]),
        k => W.D.kanji[k]?.[0], () => origin()?.ci);
      chartBand = band;
      examples.clear();
    }
    return chartIndex;
  };
  const exampleFor = family => {
    if (!family) return null;
    if (!examples.has(family)) examples.set(family, chartExample(browse(), family));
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
    word: (wi, route) => route ? W.starWordOpen(wi, route) : W.starWordOpen(wi),
  };
  const choose = (kind, id, route) => {
    if (!known[kind]?.(id) || !shown()) return;
    const bookmark = W.nightBookmark?.();
    if (flights[kind](id, route) === false) return;
    back = typeof bookmark === 'function' ? bookmark : null;
    if (kind === 'family') record(id); // a character is recorded when st.sel really changes
  };

  // The shelf can outlive the frame that offered this word. Keep the
  // flight only while the exact form, reading and memberships still agree.
  function liveExample(family) {
    if (!family || !shown() || browse().families.get(family.ci) !== family) return null;
    const example = exampleFor(family);
    if (!example) return null;
    const { word, member } = example, { star, D } = W;
    const source = D.words[word.id], letters = source?.[4];
    if (star.hid.has(word.id) || W.rdS[word.id] !== word.reading || source?.[0] !== word.text
        || (W.studyBand && W.lvl[word.id] !== W.studyBand)
        || star.con[member.id] !== family.ci || D.kanji[member.id]?.[0] !== member.text
        || !Array.isArray(letters) || letters.length !== word.members.length
        || !letters.every((k, n) => k === word.members[n] && star.words[k]?.includes(word.id)
          && D.kanji[k]?.[0] && word.text.includes(D.kanji[k][0]))) return null;
    return example;
  }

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

  // The underlined letter is the way into this exact word. The normal
  // word trail owns the camera return. No shelf visit or second bookmark.
  function previewButton(cue, region, current, family, example, line) {
    const { member, word } = example;
    const active = () => view?.preview === door && door.isConnected !== false &&
      activePins() && !grip && origin() === current &&
      (W.star.fzS >= OVERVIEW ? focused ?? hovered ?? turned ?? activeRegion() : activeRegion()) === region &&
      browse().next(region) === family.ci && liveExample(family) === example &&
      index.word(word.id, member.id)?.text === word.text;
    const door = button('nc-preview', '', e => {
      e.stopPropagation();
      const tap = press;
      press = null;
      if ((e.detail > 0 || e.pointerType) && (!tap?.up || tap.door !== door ||
          (e.pointerId > 0 && tap.id !== e.pointerId))) return;
      if (!active()) return;
      const focus = (door.getRootNode?.()?.activeElement ?? doc.activeElement) === door ? door : null;
      if (flights.word(word.id, { letter: member.id }) === false || gone) return;
      revisit = { region, current, family, example, focus };
      view.preview = null;
      drawnState = '';
    });
    door.lang = ja ? 'ja' : 'en';
    door.setAttribute('aria-label', ja ? '「' + word.text + '」（' + word.reading + '）を開く · ' + member.text
      : 'Open ' + word.text + ' · ' + word.reading + ' · ' + member.text);
    door.append(node('span', 'nc-hint', cue),line);
    door.addEventListener('focus', () => {
      if (door.matches?.(':focus-visible') !== false && active()) focused = region;
    });
    door.addEventListener('blur', () => {
      if (view?.preview === door && focused === region) focused = null;
    });
    // A native button owns keyboard and assistive activation. A finger
    // must finish on the original word before any level or layout change.
    door.addEventListener('pointerdown', e => {
      press = (!press || press.up) && e.isPrimary !== false && !e.button && active()
        ? { door, id: e.pointerId, x: e.clientX, y: e.clientY } : null;
      if (press) turned = region;
    });
    const move = e => {
      if (press?.door === door && (e.pointerId !== press.id ||
          Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8)) press = null;
    };
    door.addEventListener('pointermove', move);
    door.addEventListener('pointerup', e => {
      move(e);
      if (press?.door === door) press.up = true;
    });
    door.addEventListener('pointercancel', () => { if (press?.door === door) press = null; });
    const leave = () => { if (press?.door === door && !press.up) press = null; };
    door.addEventListener('lostpointercapture', leave);
    door.addEventListener('pointerleave', leave);
    return door;
  }

  const build = () => {
    const root = node('div', 'nc-chart');
    root.hidden = true;
    const map = button('nc-map', '', () => shelf.show(activeRegion(), map));
    const tally = node('span', 'nc-tally');
    map.lang = ja ? 'ja' : 'en';
    map.append(node('span', 'nc-compass'), node('span', 'nc-map-title', words.title), tally);
    const sign = node('strong', 'nc-origin-sign');
    const meaning = node('span', 'nc-origin-name');
    map.append(sign, meaning);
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
      const pin = button('nc-pin', '', e => {
        if (!activePins() || pin.hidden) return;
        // Only a completed press can authorise its one native pointer
        // click. Keyboard and assistive activation need no pointer.
        if ((e.detail > 0 || e.pointerType) && pendingPin !== pin) return;
        pendingPin = turned = hovered = focused = null;
        shelf.show(r.i, pin);
      });
      const letter = node('span', 'nc-summit', r.mark);
      const name = node('span', 'nc-place', regionTitles[r.i][ja ? 0 : 1]);
      letter.lang = 'ja';
      name.lang = ja ? 'ja' : 'en';
      pin.append(letter, name);
      // A touch still goes straight to the shelf. Moving a pointer over the
      // map, or tabbing across it, never moves the eye or makes a visit.
      pin.addEventListener('pointermove', e => {
        if (e.pointerType === 'mouse' && !e.buttons && activePins()) hovered = r.i;
      });
      const leave = () => { if (hovered === r.i) hovered = null; };
      pin.addEventListener('pointerleave', e => {
        // Keep the last real example while the pointer crosses to its word.
        if (e.pointerType === 'mouse' && hovered === r.i && view.preview && !grip) turned = r.i;
        leave();
      });
      pin.addEventListener('pointercancel', leave);
      pin.addEventListener('focus', () => {
        if (activePins() && pin.matches?.(':focus-visible') !== false) focused = r.i;
      });
      pin.addEventListener('blur', e => {
        if (focused === r.i && view.preview && e.relatedTarget === view.preview) turned = r.i;
        if (focused === r.i) focused = null;
      });
      return pin;
    });
    rose.append(canvas, ...pins);
    root.append(bar, caption, rose);
    const shelf = makeChartShelf(root, { index, ja, choose, browse, exampleFor: liveExample, ui });

    const style = node('style', '', nightInk + detailInk);
    ui.append(style, root);
    return { style, root, shelf, bar, map, tally, prior, caption, rose, canvas, regions, pins, sign, meaning };
  };

  const hide = () => {
    chart.heading = null;
    chart.bearing = null;
    chart.ready = chart.arriving = false;
    departure = null;
    releaseRose();
    drawnState = '';
    if (!view) return;
    view.preview = null;
    if (view.shelf.dialog.open) view.shelf.close();
    if (drawnSeat) {
      drawnSeat = '';
      view.canvas.width = view.canvas.height = 1;
    }
    if (!view.root.hidden) view.root.hidden = true;
  };

  // All eight regions at their true points, or no seat at all.
  const findSeat = () => {
    if (S.W < 252 || S.H - S.foot < 238) return null;
    // A single horizon in the renderer and in the chart. It remains
    // defined while the near projection still has points behind the eye.
    if (W.nightAxis) {
      const phase = W.nightAxis();
      if (!Number.isFinite(phase)) return null;
      return { phase, axis: true };
    }
    const points = [];
    for (const { i } of view.regions) {
      if (!W.nightPoint?.(i, out)) return null;
      points.push([out[0], out[1]]);
    }
    const seat = chartBearing(S.W, S.H, S.foot, S.px, S.py, points);
    if (seat) return seat;
    // The old circular fit can fail on a short landscape screen. Preserve
    // the actual angular evidence in a reference frame. Nothing in this
    // reference frame is drawn, clickable or used to move the labels.
    const x = 500, y = 500;
    const ref = chartBearing(1000, 1000, 0, x, y,
      points.map(([u,v]) => [x+u-S.px, y+v-S.py]));
    if (!ref) return null;
    return { ...ref, compact: true };
  };

  const writeState = ({ region, light, overview, seat, current, latest, wide, centre, destination, room, pocket, low }) => {
    const { root, map, tally, prior, caption, regions, pins } = view;
    const available = browse();
    const seen = available.count(), total = available.families.size;
    root.dataset.ground = light ? 'paper' : 'night';
    tally.textContent = `${seen}/${total}`;
    const zone = regions.find(r => r.i === region);
    const next = available.families.get(available.next(region));
    const from = current && (ja ? `出発点 ${current.sign}` : `From ${current.sign}`);
    // Preserve the original viewpoint in the accessible name of the map.
    const sense = (ja ? current?.ja : current?.en)?.trim() || '';
    const last = latest && (ja ? `最近 ${latest.sign}` : `Last ${latest.sign}`);
    // The shelf lists this exact family first. A completed region offers its
    // ordinary shelf. No view or suggestion is recorded by this code.
    const guide = cueFor(seat ? zone.mark : words.title, next, !!seat);
    const target = regions.find(r => r.i === destination) ?? zone;
    const family = available.families.get(available.next(target.i));
    const example = room && liveExample(family);
    // Name the region, not its emblem, when the pointed-out character
    // differs. Otherwise “Open 木 生活” reads like a false derivation.
    const place = regionTitles[target.i][ja ? 0 : 1];
    const cue = !example ? (seat ? cueFor(target.mark, family, true) : guide)
      : example.member.text !== target.mark ? place
      : ja ? `${target.mark}を開く` : `Open ${target.mark}`;
    const announce = example && `${example.word.text} · ${example.word.reading}`;
    // The map button always opens the true origin region, even if a different
    // pin has a keyboard preview. Its accessible name must describe that action.
    map.setAttribute('aria-label', [words.title, words.find, words.visited(seen, total),
      nameOf(zone), from, sense !== current?.sign && sense, last, guide,
      destination === region && announce].filter(Boolean).join(' · '));
    prior.hidden = !back;
    const short = (ja ? /^[ぁ-ゖー]{1,5}$/u : /^[a-z]{1,7}$/iu).test(sense) && sense !== current?.sign;
    view.sign.hidden = !(centre && current);
    view.sign.textContent = current?.sign ?? '';
    view.meaning.hidden = !(centre && short);
    view.meaning.textContent = centre && short ? sense : '';
    root.dataset.valley = seat ? '1' : '0';
    root.dataset.low = low ? '1' : '0';
    root.dataset.pocket = pocket && example ? '1' : '0';
    caption.hidden = !wide;
    const departure = current && current.sign !== family?.sign ? from : '';
    const history = latest && latest.sign !== current?.sign && latest.sign !== family?.sign ? last : '';
    press = view.preview = null;
    caption.textContent = example ? '' : seat ? cue : [departure, history, cue].filter(Boolean).join(' · ');
    if (example) {
      const { member, word } = example;
      const offset = word.text.indexOf(member.text);
      const line = node('span', 'nc-example');
      line.lang = 'ja';
      const spelling = node('span', 'nc-spelling');
      spelling.append(word.text.slice(0, offset), node('span', 'nc-member', member.text),
        word.text.slice(offset + member.text.length));
      line.append(spelling, node('span', 'nc-reading', word.reading));
      view.preview = previewButton(cue, target.i, current, family, example, line);
      caption.append(view.preview);
    }
    if (room) caption.dataset.seated = '1';
    else delete caption.dataset.seated;
    // The order comes from the index, never from the shelf's changing "next"
    // promotion. A visit changes the kind of one mark, never its location.
    view.groups = seat ? available.regions.map(r => ({
      i: r.i, items: r.families.map(ci => ({ ci, seen: index.seen(ci), next: ci === family?.ci })),
    })) : null;
    // Change the heading token only when its content can change.
    // The renderer owns layout measurements and the hit map.
    chart.heading = { bar: view.bar, caption: wide ? caption : null, origin: current };
    chart.bearing = wide ? { ci: current?.ci, seen: index.seen, overview } : null;
    regions.forEach((r, n) => {
      const visits = available.count(r.i);
      if (visits) pins[n].dataset.seen = '1';
      else delete pins[n].dataset.seen;
      pins[n].setAttribute('aria-pressed', String(r.i === region));
      const preview = seat && r.i === target.i;
      if (preview && r.i !== region) pins[n].dataset.preview = '1';
      else delete pins[n].dataset.preview;
      pins[n].setAttribute('aria-label', [`${r.mark} — ${nameOf(r)}`,
        words.visited(visits, available.regions.find(a => a.i === r.i).families.length), preview && family && cue,
        preview && announce].filter(Boolean).join(' · '));
    });
  };

  const drawSeat = ({ region, light, seat, destination, current, trail, space, overview }) => {
    const phase = seatPhase(seat);
    const landscape = landings(S, space, phase, trail);
    if (!landscape) return;
    landscape.approach = S.reduced ? 0 : Math.max(0, 1-W.star.fzS);
    for (const p of landscape.points) {
      const pin = view.pins[p.i];
      // Before the other regions are visible, only the departure region
      // accepts a touch. Bring it to its own place along the same path
      // on approach and on return. The star names never rotate on a dial.
      p.hidden = !overview && p.i !== region;
      if (pin.hidden !== p.hidden) pin.hidden = p.hidden;
      if (p.hidden) continue;
      const title = regionTitles[p.i][ja ? 0 : 1];
      const fits = ja ? p.width >= title.length * 19 : p.width >= (title.length > 10 ? 91 : 82);
      const size = p.showNames && fits ? 66 : 2 * PIN_HALF;
      p.showNames = size === 66;
      const chosen = p.i === (destination ?? region);
      p.label = Math.round(Math.min(size === 66 ? 39 : 42,
        chosen ? Math.max(p.label,36) : Math.min(p.label,28+6*p.depth)));
      if (!overview && !S.reduced) {
        const t = Math.max(0, (W.star.fzS-ORIGIN)/(OVERVIEW-ORIGIN));
        const progress = t*t*(3-2*t);
        // Keep the optical centre of the Japanese, not the outer box.
        // Named buttons have a second line below the letter and a 4px gap.
        const lift = p.showNames ? (4 + (ja ? 18*1.1 : 13*1.15))*.5 : 0;
        const startX = departure?.x ?? (S.W+landscape.left-70)*.5;
        const startY = departure ? departure.y+lift : (landscape.top + landscape.floor - 42)*.5;
        const x = Math.max(landscape.left + p.width*.5, Math.min(S.W-70-p.width*.5, startX));
        let y = Math.max(landscape.top-(S.W<314 ? 0 : 10), Math.min(space.floor-4-size*.5, startY));
        if (space.strip) {
          // In landscape the door often occupies only the far right.
          // Keep the true height if the swept hit box clears that door.
          const margin = 2 + p.width*.5;
          const from = Math.min(x,p.x)-margin, to = Math.max(x,p.x)+margin;
          const crosses = !departure || (S.clear ?? []).some(([a,b,w,h]) =>
            h>0 && b>=space.bottom/2 && b<space.bottom && a<to && a+w>from);
          y = crosses ? p.y : Math.max(space.strip.first, Math.min(space.bottom-PIN_HALF-2, startY));
        }
        p.x = x + (p.x-x)*progress;
        p.y = y + (p.y-y)*progress;
        if (departure) {
          const em = Math.max(28,Math.min(p.label,departure.size));
          p.label = Math.round(em + (p.label-em)*progress);
        }
      }
      pin.style.width = Math.round(p.width) + 'px';
      pin.style.height = size + 'px';
      pin.style.fontSize = Math.round(p.label) + 'px';
      pin.dataset.named = size === 66 ? '1' : '0';
      pin.style.transform =
        `translate3d(${quarter(p.x - p.width / 2)}px,${quarter(p.y - size / 2)}px,0)`;
    }
    paintValley(view.canvas, landscape, { dpr: S.dpr, light, groups: view.groups,
      active: destination ?? region, origin: current?.region });
  };

  const draw = () => {
    if (!view) {
      if (tried || !W.ready || !W.star?.ok) return;
      tried = true;
      index = makeNightIndex(W);
      if (!index) return;
      view = build();
      inlay = makeWordInlay({ W, S, ui, index, ja, browse, presentation:'encounter' });
      companion = makeStarWords({ W, S, ui, index, ja, browse, presentation:'encounter' });
    }
    const st = W.star;
    if (W.resumeFamilies) {
      for (const ci of W.resumeFamilies) record(ci);
      W.resumeFamilies = null;
    }
    chart.invalidateLevel(); // also covers late mounts and direct host updates
    if (st.sel !== lastSel) {
      lastSel = st.sel;
      record(index.character(lastSel)?.ci);
    }
    const allowed = !api.wall?.mode?.() && !W.web?.isOpen?.() && !introUp();
    mount.sync(allowed && W.ready);
    const live = inlay.sync(allowed);
    chart.forked = live ?? null;
    if (live) {
      if (ui.dataset.wordBranches !== 'on') ui.dataset.wordBranches = 'on';
    } else if (ui.dataset.wordBranches !== undefined) delete ui.dataset.wordBranches;
    chart.fanned = companion.sync(allowed && !live && !S.paused && W.ready && st.ok) ?? null;
    if (!shown()) {
      if (revisit && (!allowed || S.paused || st.wv?.wi !== revisit.example.word.id)) revisit = null;
      return hide();
    }

    const overview = st.fzS >= OVERVIEW;
    const trail = !!ui.querySelector?.('.trail.on');
    const space = (overview || (W.nightAxis && st.fzS > .015)) && landingSpace(S, trail);
    const seat = space && st.fzS >= ORIGIN ? findSeat() : null;
    chart.arriving = !!(space && W.nightAxis && !S.reduced && st.fzS < ORIGIN &&
      Number.isFinite(W.nightAxis()));
    const current = origin(), latest = lastOpened;
    const wide = !!seat || overview || st.fzS > 0.19 || (st.unit > 0 && st.unit < 11.5);
    const centre = !!current && !!seat && (seat.axis || seat.radius >= 68);
    const region = current?.region ?? latest?.region ?? view.regions[0].i;
    const layout = seat ? [S.W,S.H,S.foot,space.floor,space.end,trail].join() : '';
    const frame = layout ? layout + ',' + overview : '';
    if (!seat?.axis || !current || S.reduced || departure?.layout !== layout ||
        departure.ci !== current.ci || !sameBand()) departure = null;
    if (seat?.axis && !overview && !S.reduced && !chart.ready && current && sameBand()) {
      const ink = W.nightDeparture?.();
      if (ink?.ci === current.ci && Number.isFinite(ink.x+ink.y+ink.size) && ink.size > 0)
        departure = { ci: ink.ci, x:ink.x, y:ink.y, size:ink.size, layout };
    }
    if (viewport !== frame) {
      // Keep keyboard focus on its family. A pointer press belongs only to
      // the original layout, even if rotation restores the exact dimensions.
      viewport = frame;
      grip = hovered = turned = pendingPin = press = null;
      if (!overview && focused != null && focused !== region) {
        focused = null;
        view.map.focus?.({ preventScroll: true });
      }
    }
    if (!seat || view.shelf.dialog.open) releaseRose();
    else fitted = seat;
    let restoreFocus = null;
    if (revisit && (overview || (st.fzTo ?? st.fzS) < OVERVIEW || view.shelf.dialog.open)) {
      const prior = revisit;
      revisit = null;
      if (overview && fitted && current === prior.current && hovered == null && focused == null &&
          browse().next(prior.region) === prior.family.ci && liveExample(prior.family) === prior.example) {
        turned = prior.region;
        restoreFocus = prior.focus;
      }
    }
    const destination = overview ? (focused ?? hovered ?? turned ?? region) : region;
    // The example fits between the rails with the trail raised and two lines
    // of guide. A short or high seat still has its ordinary concise guide.
    const low = !!seat && (S.W < 314 || space.floor < 475 || !!seat.compact);
    const full = centre && !low && S.W >= 320 && S.H > 600 &&
      (seat.axis ? space.floor >= 510 : seat.cy - seat.radius >= 263 || seat.cx - seat.radius >= 330);
    const pocket = !full && centre && seat.axis && S.W >= 320 && S.W < 456 && S.H >= 520;
    const room = full || pocket;
    const now = { region, trail, light: S.look === 'paper', overview, seat, current, latest, wide, centre,
      destination, room, pocket, low, space };
    // Revisiting a family can change order without changing the count.
    const state = [region, now.light, overview, !!seat, !!back, index.count(), drawnCode, drawnBand,
      current?.ci, latest?.ci, wide, centre, destination, room, pocket, low].join();
    if (state !== drawnState) {
      writeState(now);
      drawnState = state;
    }
    if (seat) {
      // Absolute star motion below the landscape never causes a redraw.
      // Quantise only the camera component that actually moves a ridge.
      const phase = S.reduced ? 0 : seatPhase(seat);
      const turn = Math.round(phase * Math.max(32, S.W * .12));
      const approach = S.reduced ? 0 : Math.round(W.star.fzS*96);
      const key = [state, frame, S.dpr, S.reduced, turn, approach].join();
      if (key !== drawnSeat) {
        drawSeat(now);
        drawnSeat = key;
      }
    }
    // Release the pixel store on exit. The cached bearing is invalid
    // once the canvas has been reset, including a same-size return.
    if (!seat && drawnSeat) {
      drawnSeat = '';
      view.canvas.width = view.canvas.height = 1;
    }
    if (view.rose.hidden !== !seat) view.rose.hidden = !seat;
    if (view.root.hidden) view.root.hidden = false;
    chart.ready = !!seat; // false gives the sky its native labels back
    if (restoreFocus && view.preview) {
      const root = view.root.getRootNode?.();
      const focus = root?.activeElement ?? doc.activeElement;
      if (!focus || focus === doc.body || focus === root?.host || focus === restoreFocus || focus.isConnected === false)
        view.preview.focus?.({ preventScroll: true });
    }
  };

  const chart = {
    readFamilies: () => index?.readFamilies(),
    heading: null,
    bearing: null,
    ready: false,
    arriving: false,
    invalidateLevel(state) {
      if (gone || sameBand()) return;
      departure = null;
      releaseRose();
      revisit = null;
      if (view?.preview) { view.preview = null; drawnState = ''; }
      drawnBand = W.studyBand || 0;
      drawnCode = W.studyCode || '';
      // Rendering the new list here retires the outgoing row tokens before
      // any click can fire. The next draw leaves these new nodes intact.
      if (view?.shelf.dialog.open) view.shelf.refresh(state);
    },
    // Called only by the sky's pointer owner. A plain tap is still a native
    // button click. A drag, lost capture or second contact never opens it.
    takeRose(target, canvas, x, y, slop) {
      if (!activePins()) return null;
      press = null; // A second contact reached the sky or a pin.
      if (target === canvas && W.star.fzS < OVERVIEW) return null;
      const pin = target === canvas ? null : target;
      const n = view.pins.indexOf(pin);
      if (target !== canvas && (n < 0 || pin.hidden)) return null;
      pendingPin = null;
      const region = pin ? view.regions[n].i : null;
      // One horizontal drag turns the same camera by the same angle at
      // every depth. Keep the original x until contact clears the slop.
      const { W: width, H: height, foot } = S;
      const gain = Math.PI / Math.max(1, width);
      let lastX = x, moved = false, preview = false;
      const token = grip = {};
      const valid = () => grip === token && activePins() &&
        S.W === width && S.H === height && S.foot === foot;
      return {
        pin,
        move(u, v) {
          if (!valid() || (!moved && Math.hypot(u - x, v - y) <= slop)) return null;
          moved = true;
          const delta = (lastX - u) * gain;
          lastX = u;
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
          if (tap && pin) pendingPin = pin;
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
    letters(v) {
      return !gone && v && chart.forked===v ? inlay?.letters(v) : null;
    },
    focusLetter(wi, k) {
      const v = chart.forked;
      return !!(!gone && v && v.wi===wi && Number.isInteger(k) && inlay?.focusLetter(v,k));
    },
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
      if (inlay?.key?.(e, path[0]) || companion?.key?.(e, path[0])) return true;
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
      mount.destroy();
      if (ui.dataset.wordBranches !== undefined) delete ui.dataset.wordBranches;
      view?.shelf.destroy();
      view?.root.remove();
      view?.style.remove();
      examples.clear();
      chartIndex = index = view = intro = back = lastOpened = revisit = null;
      if (W.nightChart === chart) delete W.nightChart;
    },
  };
  W.nightChart = chart;
  return chart;
}

// The lacquer and brass live behind the same glass as the large glyph.
// Motion and pointer ownership stay entirely with the existing sky.
const detailInk = `
.nc-chart .nc-caption .nc-preview {
  appearance:none;display:block;pointer-events:auto;cursor:pointer;touch-action:manipulation;
  max-width:100%;min-width:44px;min-height:44px;margin:0;padding:0;border:0;
  background:none;color:inherit;font:inherit;text-align:start;text-shadow:inherit;
  letter-spacing:inherit;text-wrap:inherit;
}
.nc-preview > :is(.nc-example,.nc-hint){pointer-events:none}
/* The short portrait view has one clear line below the toolbar. Keep
   the complete spelling on this line at the same 28px as a full preview.
   The button's accessible name includes the reading. */
.nc-chart[data-pocket="1"][data-valley="1"] .nc-bar {
  top:calc(60px + env(safe-area-inset-top)); left:calc(12px + env(safe-area-inset-left));
  max-width:calc(100% - 145px - env(safe-area-inset-left) - env(safe-area-inset-right));
}
.nc-chart[data-pocket="1"][data-valley="1"] .nc-caption[data-seated] {
  left:auto; right:calc(17px + env(safe-area-inset-right)); top:calc(60px + env(safe-area-inset-top));
  width:auto; height:auto; padding:0; max-width:110px; clip-path:none; overflow:visible;
}
.ui:has(.trail.on) .nc-chart[data-pocket="1"][data-valley="1"] :is(.nc-bar,.nc-caption[data-seated]) {
  top:calc(98px + env(safe-area-inset-top));
}
.nc-chart[data-pocket="1"] :is(.nc-hint,.nc-reading,.nc-origin-name) { display:none; }
.nc-chart[data-pocket="1"] .nc-preview .nc-example {
  align-items:center; padding:0; margin:0; gap:6px; border:0;
}
.nc-chart .nc-preview .nc-example::after {
  content:'›'; font:500 20px/1 system-ui,sans-serif; color:var(--nc-pearl);
}
@media(min-width:366px) {
  .nc-chart[data-valley="1"][data-low="0"] .nc-map .nc-tally { display:inline; }
}
.nc-chart .nc-caption .nc-preview:is(:hover,:focus-visible) .nc-spelling{color:var(--nc-pick)}
.nc-chart .nc-caption .nc-preview:focus-visible{outline:2px solid var(--nc-focus);outline-offset:2px}
.nc-chart .nc-caption .nc-preview:active{background:var(--nc-hover)}
.ui canvas.nc-meridian {
  position:absolute;left:0;top:0;pointer-events:none;display:block;
  transform-origin:0 0;contain:strict;
}
.ui canvas.nc-meridian[hidden]{display:none}
.nc-sheet .nc-offer {
  display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;
  width:100%;min-height:48px;margin:0;padding:.3rem .45rem .65rem min(12%,2.5rem);
  column-gap:.45rem;cursor:pointer;text-align:start;color:var(--nc-sheet-ink);
  border:0;border-radius:0;border-bottom:1px solid var(--nc-sheet-line);
  background:linear-gradient(90deg,transparent,var(--nc-sheet-field),transparent);
}
.nc-offer-ink{position:relative;display:flex;align-items:baseline;flex-wrap:wrap;
  overflow-wrap:anywhere;gap:.2rem .7rem}
.nc-offer-ink::before{content:"";position:absolute;left:-.86rem;top:.25rem;
  height:1rem;width:.46rem;border:solid var(--nc-sheet-gold);border-width:0 0 1px 1px;
  border-bottom-left-radius:95%;pointer-events:none}
.nc-offer-term{font:500 max(28px,1.75rem)/1.3 "Shippori Mincho B1","Hiragino Mincho ProN",serif}
.nc-offer-member{text-decoration:underline solid var(--nc-sheet-now) 2px;
  text-underline-offset:.13em;text-decoration-skip-ink:none}
.nc-offer-reading,.nc-offer-arrow{color:var(--nc-sheet-muted);
  font:500 max(18px,1.125rem)/1.4 "Hiragino Sans",system-ui,sans-serif}
.nc-offer-arrow{color:var(--nc-sheet-now)}
.nc-sheet .nc-offer:is(:hover,:active,:focus-visible){background:var(--nc-sheet-field)}
.nc-sheet .nc-offer:focus-visible{outline-offset:-3px}
@media(forced-colors:active){
  .nc-chart .nc-caption .nc-preview{color:ButtonText;background:ButtonFace}
  .nc-chart .nc-caption .nc-preview:focus-visible{outline-color:Highlight}
  .ui canvas.nc-meridian{display:none}
  .nc-sheet .nc-offer,.nc-offer-reading,.nc-offer-arrow{color:ButtonText;background:ButtonFace}
  .nc-offer-member{text-decoration-color:Highlight}
}
`;
