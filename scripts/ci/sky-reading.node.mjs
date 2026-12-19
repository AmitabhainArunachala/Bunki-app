// Existing rendered room and title functions, exercised without a GL or a clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { installNightChart } from '../../prototypes/corridor/sky/star7/night-chart.mjs';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const world = read('../../prototypes/corridor/sky/star7/sky-world.js');
const web = read('../../prototypes/corridor/sky/star6/sky-web.js');
function section(source, a, b) {
  const i = source.indexOf(a),
    j = source.indexOf(b, i + a.length);
  assert.ok(i >= 0 && j > i, 'Missing fixture ' + a);
  return source.slice(i, j);
}
const clip = (a, b) => section(world, a, b);
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function field(width, half = 25, lens = 'star') {
  const W = { toolsK: 1, lens };
  const S = {
    W: width,
    H: 844,
    small: true,
    toolsBox: [width - half, 410, half, 215, 34],
    maskBoxes: [],
    clear: [],
  };
  const core = [
    clip('function maskAt(x, y)', 'function drawField(dt)'),
    clip('const YG = {', '/* how large a star'),
    clip('const clearAt =', '\n'),
    'let edgeRail;',
    'function refresh(){const Wd=S.W;{const tb=S.toolsBox;',
    clip('const list = (S.maskBoxes || []).slice();', 'S.mask = list;'),
    'S.mask=list;}ygReset();',
    clip('{ const list = S.mask;\n', '/* and the sea of clouds:'),
    '}}',
    '({refresh, clearAt, ygFree, maskAt, count:()=>YG.n})',
  ].join('\n');
  const ops = runInNewContext(core, {
    S,
    W,
    smooth,
    clamp,
    LENS: { pX: 0, pY: 0 },
    edgeK: () => 1,
    moonK: () => 1,
    reserveHeading: () => {},
  });
  ops.refresh();
  return { W, S, ...ops };
}
test('a genuine seal can reverse beside the narrow rail without bleeding through it', () => {
  for (const [width, cs, start, end] of [
    [320, 46, 172, 231],
    [390, 56, 207, 280],
  ]) {
    const { S, clearAt, ygFree, count } = field(width);
    assert.equal(S.mask.length, 1);
    assert.equal(count(), 1);
    const r = 0.69 * cs + 1;
    const forward = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    for (const x of [...forward, ...forward.reverse()]) {
      assert.equal(clearAt(x, 400, r), true);
      assert.ok(ygFree(x, 400, r, r) > 0.96);
    }
    const edge = width - 50;
    assert.equal(clearAt(edge - r + 1, 400, r), false);
    assert.equal(ygFree(edge - r + 1, 400, r, r), 0);
  }
  for (const [width, half, lens] of [
    [320, 30, 'star'],
    [320, 25, 'sound'],
    [1024, 25, 'star'],
  ]) {
    const { S, count } = field(width, half, lens);
    assert.equal(S.mask[0][4], 34);
    assert.equal(count(), 2);
  }
});
test('extra shell controls still own their real rectangle beyond the five host slots', () => {
  const f = field(320);
  f.S.clear = [
    [0, 10, 15, 15],
    [30, 10, 10, 20],
    [55, 10, 23, 20],
    [92, 10, 20, 20],
    [160, 10, 20, 20],
    [86, 115, 48, 44],
    [120, 140, 0, 12],
  ];
  f.S.maskBoxes = f.S.clear
    .slice(0, 5)
    .map(([x, y, w, h]) => [x + w / 2, y + h / 2, w / 2, h / 2, 30, 1]);
  f.refresh();
  assert.equal(f.S.mask.length, 7);
  assert.equal(f.S.mask[5][2], 25);
  assert.equal(f.maskAt(110, 137), 0);
  assert.equal(f.clearAt(110, 137, 12), false);
  assert.equal(f.ygFree(110, 137, 10, 10), 0);
  f.S.toolsBox = null;
  f.S.clear = [];
  f.S.maskBoxes = [];
  f.refresh();
  assert.equal(f.count(), 0);
  assert.equal(f.maskAt(110, 137), 1);
});
test('only the unclaimed sky invitation yields on first motion', () => {
  const body = section(web, 'let hinted = false, marginKey', '/* the line on the paper margin');
  for (const [extra, hasRiver, open, lens, expected] of [
    [{}, false, false, 'star', 1],
    [{ sel: 0 }, false, false, 'star', 0],
    [{ word: 0 }, false, false, 'star', 0],
    [{ wv: {} }, false, false, 'star', 0],
    [{}, true, false, 'star', 0],
    [{}, false, true, 'star', 0],
    [{}, false, false, 'read', 0],
  ]) {
    const W = { star: { sel: -1, word: -1, ...extra }, river: { sel: hasRiver ? 0 : -1 }, lens },
      removed = [];
    runInNewContext(body, {
      W,
      web: { cur: open },
      hand: true,
      hint: { classList: { remove: (k) => removed.push(k) } },
    });
    W.onTouch('turn');
    W.onTouch('turn');
    assert.deepEqual(removed, expected ? ['on'] : []);
  }
});
test('claim the real member, then put an honest title and its hit on the same clear baseline', () => {
  const W = { byKanji: new Map([['女', 2]]) };
  const S = { W: 320, H: 688, foot: 60, small: true, mask: [], pal: { text: [] } };
  const c = { i: 4, key: '女', ch: '女', members: [3, 2], cnt: 30, figN: 10 };
  const star = {
    seaY: 600,
    con1: 4,
    con: { 2: 4, 3: 4 },
    role: { 2: 0, 3: 0 },
    aHits: [],
    nHits: [],
  };
  const printed = [];
  const { framedMember, familyLine } = runInNewContext(
    [
      clip('function nativeSpan(', 'function cutPiece('),
      clip('function framedMember(', '// The live group'),
      '({framedMember,familyLine})',
    ].join('\n'),
    {
      W,
      S,
      star,
      opt: { lang: 'ja' },
      clamp,
      starTitle: () => ({ all: 'See all' }),
      cutPiece: (id, text, kind, size) =>
        text ? { id, text, size, w: [...text].length * size } : null,
      printPieces: (parts, w, gap, x, y) => printed.push({ parts, w, x, y }),
      ygFree: () => 1,
      ygAdd() {},
      pushLine() {},
    },
  );
  assert.equal(framedMember(c), 2);
  star.con[2] = 99;
  assert.equal(framedMember(c), 3);
  assert.equal(framedMember({ ...c, figN: 0 }), -1);
  star.con[2] = 4;
  familyLine(c, 155, 500, 1, { y: 325, half: 22 });
  const line = printed[0];
  assert.ok(line.y + 22 < 325 - 22);
  assert.ok(line.x - line.w / 2 >= 56 && line.x + line.w / 2 <= 250);
  assert.equal(line.parts[0].size, 28);
  assert.ok(line.parts.slice(1).every((p) => p.size >= 18));
  assert.equal(star.nHits[0].y, line.y);
  assert.equal(star.aHits[0].y, line.y);
  assert.ok(star.aHits[0].w >= 44 && star.aHits[0].h >= 44);
  S.mask = [[160, 290, 160, 210, 4, 1]];
  familyLine(c, 155, 500, 1, { y: 325, half: 22 });
  assert.equal(printed.length, 1);
  assert.equal(star.aHits.length, 1);
});
const chartTest = read('./night-chart.node.mjs');
const make = section(chartTest, 'class Element {', "test('Within a view");
for (const ja of [true, false])
  test(
    'one short, complete verified name belongs to the chart origin ' + (ja ? 'ja' : 'en'),
    () => {
      // Build the synthetic owner with a short name and a long name before indexing it.
      const fixture = make.replace(
        "nameJa:label+'の仲間',gloss:'Family '+label",
        "nameJa:i===6?'うかんむり':'ひらがなながい',gloss:i===6?'roof':'a much longer name'",
      );
      const arrange = runInNewContext(fixture + '\narrange', { installNightChart, assert, Set });
      const { star, ui, chart, sync } = arrange(ja);
      const find = (n) => ui.querySelector('.nc-' + n);
      star.bearingCi = 6;
      star.face = 4;
      star.far = true;
      star.fzS = 1;
      sync();
      assert.equal(find('origin-sign').textContent, '宀');
      assert.equal(find('origin-name').textContent, ja ? 'うかんむり' : 'roof');
      assert.ok(!find('origin-name').hidden);
      assert.ok(
        find('map')
          .getAttribute('aria-label')
          .includes(ja ? 'うかんむり' : 'roof'),
      );
      assert.equal(find('tally').textContent, '0/8');
      star.con1 = 3;
      sync();
      assert.ok(find('origin-name').hidden);
      assert.equal(find('origin-name').textContent, '');
      assert.ok(
        find('map')
          .getAttribute('aria-label')
          .includes(ja ? 'ひらがなながい' : 'a much longer name'),
      );
      assert.equal(find('tally').textContent, '0/8');
      chart.destroy();
    },
  );
for (const flying of [true, false])
  for (const via of ['star', 'word']) {
    test(
      'return from ' +
        via +
        ' keeps the prior family ' +
        (flying ? 'during motion' : 'at rest') +
        ' unless dismissed',
      () => {
        const goal = clip('function eyeGoal() {', '/** (builder 4) Arrive at a star,');
        const release = clip(
          'W.starLetGo = (stay) => {',
          '/* ------------------------------------------------------------ the hand',
        );
        const snap = { E: [710, 80, 141], a: 1.45, p: 0.4, lf: 58, fz: 0 };
        for (const [stay, exists, which] of [
          [false, true, 0],
          [false, true, 1],
          [false, false, 1],
          [true, true, 1],
          [false, true, -1],
        ]) {
          const star = {
            con1: which,
            cons: exists ? [{}, {}] : [],
            word: -1,
            sel: -1,
            wv: null,
            trail: [2],
            places: [{}],
            Eto: snap.E.slice(),
            lfTo: snap.lf,
            fzTo: 0,
            fly: flying
              ? { E1: snap.E.slice(), yaw0: 1, dyaw: 0.45, p1: 0.4, lf1: 58, fz1: 0 }
              : null,
          };
          const W = {},
            visits = [],
            river = { sel: -1 };
          const capture = runInNewContext(goal + '\n' + release + '\neyeGoal', {
            star,
            W,
            river,
            cam: { a: 1, yaw: { x: 0.45 } },
            tgt: { pitch: 0.4 },
            starDrop: () => {
              star.wv = null;
              star.sel = -1;
              star.con1 = -1;
            },
            starFlyTo: (...v) => visits.push(v),
          });
          star.rest = capture();
          star.con1 = -1;
          star.Eto[0] = -5;
          if (flying) star.fly.E1[0] = -5;
          if (via === 'star') star.sel = 4;
          else star.wv = { wi: 4 };
          assert.equal(W.starLetGo(stay), true);
          assert.equal(star.con1, stay || !exists ? -1 : which);
          assert.equal(visits.length, stay ? 0 : 1);
          assert.equal(star.places.length, 0);
          assert.equal(star.rest, null);
          if (!stay)
            assert.deepEqual(visits[0].slice(0, 5), [snap.E, snap.a, snap.p, snap.lf, snap.fz]);
          assert.equal(W.starLetGo(false), !stay && exists && which >= 0);
          assert.equal(star.con1, -1);
        }
      },
    );
  }
const { one, arrange } = runInNewContext(make + '\n({one,arrange})', {
  installNightChart,
  assert,
  Set,
});

test('the chart offers only the current bar and caption to the renderer', () => {
  const { W, star, ui, chart, sync } = arrange();
  const first = chart.heading;
  assert.equal(first.bar, one(ui, 'nc-bar'));
  assert.equal(first.caption, null);
  sync();
  assert.equal(chart.heading, first);
  star.far = true;
  star.fzS = 1;
  sync();
  assert.notEqual(chart.heading, first);
  assert.equal(chart.heading.caption, one(ui, 'nc-caption'));
  star.sel = 4;
  sync();
  assert.equal(chart.heading, null);
  star.sel = -1;
  sync();
  assert.equal(chart.heading.bar, first.bar);
  W.lens = 'sound';
  sync();
  assert.equal(chart.heading, null);
  W.lens = 'star';
  sync();
  assert.ok(chart.heading);
  chart.destroy();
  assert.equal(chart.heading, null);
});
test('the renderer reserves a moving chart heading once per change, in local CSS pixels', async () => {
  const { runInNewContext } = await import('node:vm');
  const source = readFileSync(
    new URL('../../prototypes/corridor/sky/star7/sky-world.js', import.meta.url),
    'utf8',
  );
  const start = source.indexOf('const headingBounds = []');
  const end = source.indexOf('// Typography arrives between animation frames.', start);
  assert.ok(start >= 0 && end > start);
  let raised = false,
    reads = 0;
  const trail = { isConnected: true, classList: { contains: () => raised } };
  const wrap = { querySelector: () => trail, getBoundingClientRect: () => ({ left: 32, top: 11 }) };
  const bar = {
    isConnected: true,
    getBoundingClientRect() {
      reads++;
      return { left: 44, top: (raised ? 98 : 68) + 11, width: 180, height: 46 };
    },
  };
  const caption = {
    isConnected: true,
    getBoundingClientRect() {
      reads++;
      return { left: 44, top: 157, width: 220, height: 48 };
    },
  };
  const S = { W: 320, H: 688, maskBoxes: [] };
  const chart = { heading: { bar, caption: null } };
  const W = { lens: 'star', nightChart: chart };
  const reserve = runInNewContext(source.slice(start, end) + '\nreserveHeading', { W, S, wrap });
  const take = () => {
    const list = [];
    reserve(list);
    return list.map((v) => Array.from(v));
  };
  assert.deepEqual(take(), [[102, 91, 90, 23, 5, 1]]);
  for (let i = 0; i < 100; ++i) take();
  assert.equal(reads, 1);
  raised = true;
  assert.deepEqual(take(), [[102, 121, 90, 23, 5, 1]]);
  assert.equal(reads, 2);
  chart.heading = { bar, caption };
  assert.deepEqual(take(), [
    [102, 121, 90, 23, 5, 1],
    [122, 170, 110, 24, 5, 1],
  ]);
  assert.equal(reads, 4);
  S.maskBoxes = [];
  take();
  assert.equal(reads, 6);
  S.W = 390;
  take();
  assert.equal(reads, 8);
  W.fonts = true;
  take();
  assert.equal(reads, 10);
  chart.heading = null;
  assert.deepEqual(take(), []);
  chart.heading = { bar, caption };
  caption.hidden = true;
  assert.equal(take().length, 1);
  delete W.nightChart;
  assert.deepEqual(take(), []);
});
import { makeStarWords } from '../../prototypes/corridor/sky/star7/star-words.mjs';
const wordTest = read('./star-words.node.mjs');
const fixture = runInNewContext(
  section(wordTest, 'const labels=', "test('The word of arrival") +
    '\n' +
    section(wordTest, 'class Node {', "test('Page changes") +
    '\nfixture',
  { makeStarWords, assert, Set, Map },
);

// The SVG belongs to the words. Its tips must be under the actual matching
// character, including when that character is last or inside a longer label.
function fanWithInk(width, chosen, rows, paper) {
  const { ui, st, W, S } = fixture();
  const doc = ui.ownerDocument;
  const words = rows.map(([text, reading], id) => ({ id, text, reading, members: [7] }));
  st.lay = { k: 7, cs: 70, items: words.map(({ id: wi }) => ({ wi })) };
  st.cs[7] = 70;
  st.sx[7] = width / 2;
  S.W = width;
  S.H = width === 320 ? 688 : 844;
  S.look = paper ? 'paper' : 'night';
  S.py = st.sy[7] = Math.round(S.H * 0.56);
  const data = {
    character: (k) => (k === 7 ? { text: chosen, ci: 4, words: words.map((w) => w.id) } : null),
    word: (i) => words[i],
    families: new Map([[4, { sign: chosen, members: [7] }]]),
  };
  const advance = (ch) => (ch === chosen ? 23.5 : ch === 'お' ? 21.25 : 24.25);
  // Unequal advances catch solutions that divide the whole row by letter count.
  function slot(element) {
    if (element.tag === 'section') return { left: 0, top: 0, width: S.W, height: S.H };
    const glyph = element.className === 'nc-star-same';
    const label = glyph ? element.parent : element,
      btn = label.parent;
    const x = parseFloat(btn.style.left) + parseFloat(btn.style.width) / 2;
    const y = parseFloat(btn.style.top);
    if (label.className === 'nc-star-sound') {
      const w = [...label.textContent].length * 13.85;
      return { left: x - w / 2, top: y + 1, width: w, height: 15.4 };
    }
    const widths = label.children.map((el) => advance(el.textContent));
    const w = widths.reduce((n, v) => n + v, 0);
    const i = glyph ? label.children.indexOf(element) : 0;
    return {
      left: x - w / 2 + widths.slice(0, i).reduce((n, v) => n + v, 0),
      top: y + 18,
      width: glyph ? widths[i] : w,
      height: 29.2,
    };
  }
  let reads = 0;
  const create = doc.createElement;
  doc.createElement = (tag) => {
    const node = create(tag);
    node.getBoundingClientRect = () => {
      reads++;
      const b = slot(node);
      // Synthetic translated and scaled shadow host. The SVG uses local CSS px.
      return {
        left: 27 + b.left * 1.25,
        top: 43 + b.top * 1.25,
        width: b.width * 1.25,
        height: b.height * 1.25,
      };
    };
    return node;
  };
  const view = makeStarWords({ W, S, ui, index: data, ja: paper });
  const section = () => ui.children.find((e) => e.tag === 'section');
  return { view, section, st, slot, reads: () => reads };
}
function pointsOfThread(path) {
  const d = path.attrs.d;
  assert.equal(d.match(/[Mm]/g)?.length, 1, 'a stem vanished through a full-width row');
  const token = d.match(/[MLC]|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi);
  assert.equal(token.shift(), 'M');
  const val = () => Number(token.shift());
  const next = () => [val(), val()];
  const points = [next()];
  const blend = (a, b, c, d, t) =>
    a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
  while (token.length) {
    const op = token.shift();
    assert.ok(['C', 'L'].includes(op));
    const a = points.at(-1),
      b = op === 'C' ? next() : a,
      c = op === 'C' ? next() : null,
      d = next();
    for (let i = 1; i <= 160; i++)
      points.push([0, 1].map((k) => blend(a[k], b[k], (c || d)[k], d[k], i / 160)));
  }
  assert.ok(points.flat().every(Number.isFinite));
  return points;
}
function requireThreadOwnership(f) {
  const all = f.section().children,
    svg = all.find((n) => n.tag === 'svg');
  const buttons = all.filter((n) => n.className === 'nc-star-word');
  const paths = svg.children.filter((n) => n.tag === 'path');
  const sparks = svg.children.filter((n) => n.tag === 'circle');
  assert.ok(buttons.length);
  assert.equal(paths.length, buttons.length);
  assert.equal(sparks.length, buttons.length);
  const boxes = buttons.flatMap((b) => b.children.map(f.slot));
  for (const [i, b] of buttons.entries()) {
    const mark = b.children[1].children.find((e) => e.className === 'nc-star-same');
    const rect = f.slot(mark);
    const points = pointsOfThread(paths[i]);
    const [[x, y]] = points;
    assert.ok(
      Math.abs(x - rect.left - rect.width / 2) < 1,
      'tip displaced from the actual highlighted sign',
    );
    assert.ok(y >= rect.top + rect.height && y <= rect.top + rect.height + 5);
    assert.equal(+sparks[i].attrs.cx, x);
    assert.equal(+sparks[i].attrs.cy, y);
    assert.deepEqual(points.at(-1), [
      Math.round(f.st.sx[7] + f.st.dx[7]),
      Math.round(f.st.sy[7] + f.st.dy[7] - 0.47 * f.st.cs[7]),
    ]);
    for (const [px, py] of points) {
      assert.ok(
        !boxes.some(
          (r) => px > r.left && px < r.left + r.width && py > r.top && py < r.top + r.height,
        ),
        'line inside a word or its reading',
      );
    }
  }
}
for (const width of [320, 390])
  for (const paper of [true, false]) {
    test('each word owns a continuous stem on ' + width + (paper ? ' paper' : ' night'), () => {
      for (const [ch, rows] of [
        [
          '父',
          [
            ['父', 'ちち'],
            ['お父さん', 'おとうさん'],
            ['祖父', 'そふ'],
            ['父親', 'ちちおや'],
            ['父母', 'ふぼ'],
            ['父の日', 'ちちのひ'],
          ],
        ],
        [
          '女',
          [
            ['女', 'おんな'],
            ['女性', 'じょせい'],
            ['女の子', 'おんなのこ'],
            ['彼女', 'かのじょ'],
            ['女子', 'じょし'],
            ['女王', 'じょおう'],
            ['長女', 'ちょうじょ'],
          ],
        ],
      ]) {
        const f = fanWithInk(width, ch, rows, paper);
        const first = f.view.sync(true);
        requireThreadOwnership(f);
        const reads = f.reads();
        f.st.dx[7] = 11.3;
        f.st.dy[7] = 1.2;
        assert.equal(f.view.sync(true), first);
        assert.equal(f.reads(), reads, 'geometry re-read while the star moved');
        requireThreadOwnership(f);
        assert.equal(first.next(), true);
        requireThreadOwnership(f);
        f.view.destroy();
      }
    });
  }
