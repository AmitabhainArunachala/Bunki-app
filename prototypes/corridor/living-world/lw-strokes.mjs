// The same KanjiVG paths Bunki uses for the writing room, without guessing a radical
// boundary. This view is also available when a phone cannot create a WebGL context.
const NS = 'http://www.w3.org/2000/svg';
const clamp = (v, max) => Math.max(0, Math.min(v, max));

export function strokePaths(strokes) {
  return Array.isArray(strokes) && strokes.length && strokes.every(d =>
    typeof d === 'string' && /^\s*[Mm][-+.\d\s]/u.test(d) && !/[^MmLlHhVvCcSsQqTtAaZzEe\d\s+.,-]/u.test(d)) ? strokes : [];
}

// A finger can change direction anywhere. Keep one active stroke, with all the
// previous ones complete. The cursor and ink both follow arc length.
export function strokePosition(value, count) {
  const progress = clamp(Number.isFinite(value) ? value : 0, count);
  const index = Math.ceil(progress) - 1;
  return { index, progress, fraction: progress ? progress - index : 0 };
}

function svg(kind, attrs) {
  const node = document.createElementNS(NS, kind);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

// Show the intact character at word size with exactly the selected pen
// segment from the large copy. Zero on paper means Whole, not Stroke 1.
export function wordImpression(source) {
  const paths = strokePaths(source);
  if (!paths.length) return null;
  const field = svg('svg', { viewBox: '0 0 109 109', 'aria-hidden': 'true', focusable: 'false' });
  for (const d of paths) field.append(svg('path', { d }));
  const live = svg('path', { class: 'lw-word-live', pathLength: '1' });
  field.append(live);
  let index = -2;
  function paint(value) {
    const at = strokePosition(value, paths.length);
    if (at.index !== index) {
      index = at.index;
      live.setAttribute('visibility', index < 0 ? 'hidden' : 'visible');
      if (index >= 0) live.setAttribute('d', paths[index]);
    }
    if (index >= 0) live.setAttribute('stroke-dasharray', at.fraction + ' 1');
  }
  paint(0);
  return { field, paint };
}

export function strokeReader(mount, character, source, translate, initial = 0, onPaint = null) {
  const lines = strokePaths(source);
  const count = lines.length;
  const t = translate || ((ja, en) => en);
  const body = document.createElement('div');
  body.className = 'lw-ink-body';
  if (!count) {
    const type = document.createElement('span');
    type.className = 'lw-ink-type';
    type.lang = 'ja';
    type.textContent = character;
    body.append(type);
    mount.replaceChildren(body);
    return { count: 0, value: () => 0 };
  }
  const paper = svg('svg', { viewBox: '-6 -6 121 121', role: 'img', 'aria-label': character, lang: 'ja' });
  const grid = svg('path', { d: 'M54.5 1V108 M1 54.5H108', class: 'lw-ink-rule' });
  const guide = svg('g', { class: 'lw-ink-guide' });
  const written = svg('g', { class: 'lw-ink-written' });
  const marks = lines.map(d => {
    guide.append(svg('path', { d }));
    const mark = svg('path', { d, pathLength: '1' });
    written.append(mark);
    return mark;
  });
  const dot = svg('circle', { class: 'lw-ink-dot', r: '2.65' });
  paper.append(grid, guide, written, dot);
  body.append(paper);
  const controls = document.createElement('div');
  controls.className = 'lw-ink-controls';
  const label = document.createElement('span');
  label.className = 'lw-ink-label';
  label.setAttribute('aria-hidden','true');
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0'; slider.max = String(count); slider.step = '0.01';
  slider.setAttribute('aria-label', t('書き順', 'Stroke order'));
  const whole = document.createElement('button');
  whole.type = 'button';
  whole.className = 'lw-pill lw-ink-whole';
  whole.textContent = t('全体', 'Whole');
  const lengths = new Map();
  let value = 0;
  function paint(amount) {
    const { index, progress, fraction } = strokePosition(amount, count);
    value = progress;
    const number = index + 1;
    const text = number === 0 ? t(count+'画',count+' stroke'+(count === 1 ? '' : 's')) :
      t(number+'画目 / '+count+'画','Stroke '+number+' of '+count);
    slider.value = String(progress);
    slider.setAttribute('aria-valuetext', text);
    label.textContent = text;
    for (const [i, p] of marks.entries()) {
      p.setAttribute('visibility', number && i > index ? 'hidden' : 'visible');
      p.setAttribute('class', index === i ? 'lw-ink-current' : '');
      if (i === index && fraction < 1) p.setAttribute('stroke-dasharray', fraction+' 1');
      else p.removeAttribute('stroke-dasharray');
    }
    dot.setAttribute('visibility', number ? 'visible' : 'hidden');
    if (number) {
      const p = marks[index];
      if (!lengths.has(index)) lengths.set(index, p.getTotalLength());
      const pt = p.getPointAtLength(lengths.get(index) * fraction);
      dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y);
    }
    if (body.parentNode === mount) onPaint?.(progress);
  }
  slider.addEventListener('input', () => paint(slider.valueAsNumber));
  slider.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const keys = { ArrowRight: Math.floor(value)+1, ArrowUp: Math.floor(value)+1,
      ArrowLeft: Math.ceil(value)-1, ArrowDown: Math.ceil(value)-1, Home: 0, End: count };
    if (!Object.hasOwn(keys,e.key)) return;
    e.preventDefault(); e.stopPropagation(); paint(keys[e.key]);
  });
  whole.addEventListener('click', () => paint(0));
  // Choose a visible stroke directly, including one in the faint scaffold.
  paper.addEventListener('click', e => {
    let i = marks.indexOf(e.target);
    if (i < 0) i = Array.prototype.indexOf.call(guide.children,e.target);
    if (i >= 0) paint(i+1);
  });
  controls.append(label, slider, whole);
  mount.replaceChildren(body, controls);
  paint(initial);
  return { count, value: () => value };
}
