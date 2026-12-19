// One dictionary for both the finder and every detail page. Never attach
// computed membership or journey state to a saved word, review or lesson.
import { createRadicalIndex } from './radical-index.mjs';

let roomCached;
export function radicalIndexFor(data) {
  const keys = ['kanji','radInfo','kanjiIndexes','referenceExtra','radicals','partsGraph'].map(k => data?.[k]);
  if (!roomCached || keys.some((v,i) => v !== roomCached.keys[i])) {
    const index = createRadicalIndex(data || {});
    roomCached = { keys, index };
  }
  return roomCached.index;
}

export function radicalDestination(number, from, example) {
  const next = { t:'catalog', id:'classical-radical:' + number, by:'classical-radical', value:number, from };
  if (example) next.radicalExample = example;
  return next;
}

export function byStroke(chars, entries) {
  const result = new Map();
  for (const c of chars) {
    const n = entries[c].strokeCounts[0];
    if (!result.has(n)) result.set(n,[]);
    result.get(n).push(c);
  }
  return result;
}

export function presentGroup(sheet, node, { data, tx, el, go, meaning, saved }) {
  const table = radicalIndexFor(data);
  const group = table.group(node.value);
  if (!group?.complete) return false;
  const { glyph, base, chars } = group;
  const example = table.forKanji(node.radicalExample);
  const parts = byStroke(chars, data.kanjiIndexes.entries);
  const family = el('section','radical-set');
  family.dataset.classicalGroup = String(group.number);
  const head = el('header','radical-set-head');
  const seal = el('h1','radical-set-seal',glyph);
  seal.lang='ja';
  const name = el('div','radical-set-title');
  name.append(el('span','radical-set-kicker',tx('部首でたどる','Dictionary radical')),
    el('div','radical-set-ruby',base || glyph),
    el('p','radical-set-total',tx('全' + chars.length + '字',chars.length + ' kanji')));
  head.append(seal,name);
  if (example?.number === group.number && example.name && example.position && example.name !== base) {
    const step = el('button','radical-set-example');
    step.type='button';
    step.setAttribute('aria-label', tx(example.char+'の位置へ', 'Locate '+example.char+' in the list'));
    step.addEventListener('click',()=>{
      const cell=family.querySelector('[data-origin="true"]');
      if (cell) { cell.scrollIntoView({block:'center',behavior:'instant'}); cell.focus({preventScroll:true}); }
    });
    step.append(el('span','radical-set-example-char',example.char),
      el('span','radical-set-reading',example.name));
    head.append(step);
  }
  family.append(head);
  const nav = el('div','radical-set-controls');
  const jump = el('select','radical-set-jump');
  jump.setAttribute('aria-label',tx('画数へ移動','Jump to stroke count'));
  const option = (label,value) => {
    const opt=el('option','',label);
    opt.value=value;
    jump.append(opt);
  };
  option(tx('画数順','By stroke count'),'');
  const targets = new Map();
  jump.addEventListener('change',() => {
    const target=targets.get(jump.value);
    if (!target) return;
    target.scrollIntoView({block:'center',behavior:'instant'});
    target.focus({preventScroll:true});
    jump.value='';
  });
  const gloss = el('button','radical-set-gloss',tx('意味','Meanings'));
  gloss.type='button';
  function toggle(show) {
    node.radicalMeanings=show;
    family.dataset.meanings=String(show);
    gloss.setAttribute('aria-pressed',String(show));
  }
  toggle(node.radicalMeanings === true);
  gloss.addEventListener('click',()=>toggle(!node.radicalMeanings));
  nav.append(jump,gloss);
  family.append(nav);
  const keptCount = chars.filter(c=>saved?.(c)).length;
  const note = el('p','radical-set-origin',keptCount
    ? tx('保存した字 '+keptCount+'字 · KANJIDIC2',keptCount+' saved · KANJIDIC2')
    : tx('漢字の画数順 · KANJIDIC2','By total strokes · KANJIDIC2'));
  if (keptCount) note.dataset.saved='true';
  family.append(note);
  for (const [count,letters] of parts) {
    const section=el('section','radical-set-row');
    const title=el('h2','radical-set-strokes',tx(count+'画',count+(count===1?' stroke':' strokes')));
    option(title.textContent+' · '+letters.length,String(count));
    const grid=el('div','radical-set-grid');
    for (const c of letters) {
      const cell=el('button','radical-set-cell');
      cell.type='button';
      cell.id='radical-letter-'+c.codePointAt(0).toString(16);
      cell.dataset.radicalLetter=c;
      const sense=meaning(c);
      const glyph=el('span','radical-set-letter',c);
      glyph.lang='ja';
      cell.append(glyph);
      const here=example?.char===c;
      const kept=!!saved?.(c);
      if (here) cell.dataset.origin='true';
      if (kept) cell.dataset.saved='true';
      const cues=[here?tx('元の字','starting character'):'', kept?tx('保存済み','saved'):''];
      cell.setAttribute('aria-label',[c,sense,...cues].filter(Boolean).join(' · '));
      if (sense) cell.append(el('span','radical-set-meaning',sense));
      cell.addEventListener('click',()=>go({t:'kanji',id:c,from:node.from},{invoker:cell}));
      if (!targets.has(String(count))) targets.set(String(count),cell);
      grid.append(cell);
    }
    section.append(title,grid);
    family.append(section);
  }
  sheet.append(family);
  return true;
}

// Only a genuine one-step pop of this exact frame may resume its caller.
// No keys, callbacks, DOM nodes or route handles go into persistable S.stack.
export function createRadicalVisits({ read, index, push, accepts }) {
  const visits = new Map();
  function same(a, b) {
    return a.stack === b.stack && a.room === b.room && a.owner === b.owner &&
      a.lang === b.lang && a.departures === b.departures &&
      a.prefix.every((frame, i) => b.stack[i] === frame);
  }
  function settle(v, returning) {
    if (!visits.delete(v.frame)) return;
    if (returning) {
      try { if (v.origin.resume() !== false) return; } catch { /* retire it */ }
    }
    try { v.origin.discard(); } catch { /* do not strand older visits */ }
  }
  function sync() {
    if (!visits.size) return;
    const now = read();
    for (const v of [...visits.values()].reverse()) {
      const depth = v.base.prefix.length;
      if (!same(v.base, now) || (v.returning
        ? now.stack.length !== depth || now.serial !== v.serial
        : now.stack[depth] !== v.frame)) settle(v, false);
    }
  }
  function openRadical(number, example, origin) {
    if (!origin?.invoker || !['park','resume','discard'].every(k => typeof origin[k] === 'function') ||
        !Number.isInteger(number) || !accepts(origin.invoker)) return false;
    const book = index();
    if (!book?.complete || !book.group(number)?.complete ||
        (example != null && book.forKanji(example)?.number !== number)) return false;
    const base = read();
    base.prefix = base.stack.slice();
    const depth = base.prefix.length;
    const request = radicalDestination(number, base.prefix.at(-1)?.from, example);
    push(request, origin);
    const now = read(), frame = now.stack[depth];
    if (!same(base,now) || now.stack.length !== depth + 1 || frame?.t !== 'catalog' ||
        frame.by !== 'classical-radical' || frame.value !== number ||
        frame.radicalExample !== request.radicalExample || visits.has(frame)) return false;
    const v = {frame, base, origin};
    visits.set(frame, v);
    try { origin.park(); } catch { settle(v,false); }
    return true;
  }
  // Call immediately before pop, after advancing the entry serial. Invoke
  // the returned finisher only after mounting and queuing normal page focus.
  function depart(frame) {
    const v = visits.get(frame);
    if (!v || v.returning) return;
    const now = read();
    if (!same(v.base,now) || now.stack.at(-1) !== frame) { settle(v,false); return; }
    v.returning = true;
    v.serial = now.serial;
    return () => queueMicrotask(() => {
      sync();
      if (visits.get(frame) === v) settle(v, accepts(null));
    });
  }
  function discard() {
    for (const v of [...visits.values()].reverse()) settle(v, false);
  }
  return {openRadical, depart, sync, discard};
}
