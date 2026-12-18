import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLearningLevel, gradesFor, LEVELS, levelCode } from '../modules/learning-level.mjs';
import { radicalIndexFor } from '../modules/radical-room.mjs';
import { romajiToHiragana, normalizeReadingAnswer } from '../modules/romaji-kana.mjs';
import * as data from '../living-world/lw-data.mjs';

const read = key => readFileSync(new URL('../' + key, import.meta.url), 'utf8');
const json = key => JSON.parse(read('data/share_alike/' + key + '.json'));
const { kanji, radicals } = json('kanji');
const D = {
  dict: json('dict').words, words: json('words').words, kanji, radicals, strokes: json('strokes').strokes,
  radInfo: json('radicals214'), kanjiIndexes: json('kanji-indexes'), referenceExtra: json('reference-extra'),
};
D.kanjiWords = { 文: ['作文','原文'], 機: Object.keys(D.dict).filter(w => w.includes('機')) };
const table = radicalIndexFor(D);
assert.ok(table.complete && table.coverage.matchedFacts);
const app = read('corridor.js');
const tx = (_ja, en) => en;
function declaration(name) {
  const a = app.indexOf('\nfunction ' + name + '('), b = app.indexOf('\n}', a);
  assert.ok(a >= 0 && b > a, name);
  return app.slice(a, b + 2);
}
const hostScript = [
  app.slice(app.indexOf('const KANA_VOWEL_ROWS ='), app.indexOf('function kanaReadingKey(')),
  ...['kataToHira','kanaReadingKey','discoveryWordGrade','livingWorldHost','livingVisitHost'].map(declaration),
  '({ visit: livingVisitHost, grade: discoveryWordGrade })',
].join('\n');
function fixture() {
  const level = createLearningLevel();
  const api = runInNewContext(hostScript, {
    learningLevel: level, D, gradesFor, levelCode, KATA_TO_HIRA_OFFSET: 96, tx,
    currentRadicals: () => table, livingReadingLines: () => [],
  });
  return { ...api, level };
}
function choice(term) {
  const word = D.dict[term];
  return Object.freeze({ id: term, term, reading: word.r, meaning: word.m[0], identity: { kind: 'core' } });
}

// Only the DOM operations used by the mounted controller. Full handlers, SVG paths,
// inputs and history run as authored. No paint, voice, requests, timers or storage.
function mount(relief = false, report = null) {
  let doc;
  class Element {
    constructor(tag) {
      this.tag = tag; this.children = []; this.dataset = {}; this.attrs = {}; this.events = {};
      this.ownerDocument = doc; this.style = { setProperty() {} }; this.scrollTop = this.scrollLeft = 0;
      const set = new Set();
      this.classList = {
        add: (...names) => names.forEach(name => set.add(name)),
        remove: (...names) => names.forEach(name => set.delete(name)),
        contains: name => set.has(name),
        toggle: (name, on = !set.has(name)) => { if (on) set.add(name); else set.delete(name); return on; },
      };
    }
    set className(s) { this.classList.add(...s.split(/\s+/)); }
    setAttribute(k,v) {
      this.attrs[k] = String(v);
      if (k === 'class') this.className = v;
      if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v);
    }
    getAttribute(k) { return this.attrs[k] ?? null; }
    removeAttribute(k) { delete this.attrs[k]; }
    set innerHTML(html) {
      this.replaceChildren(); this.html = html;
      if (this.tag !== 'dialog') return;
      const stack = [this];
      for (const [, end, tag, attrs] of html.matchAll(/<(\/?)([a-z][\w-]*)\b([^>]*)>/gu)) {
        if (end) { assert.equal(stack.pop().tag,tag); continue; }
        const node = new Element(tag);
        stack.at(-1).append(node);
        for (const [, k, v] of attrs.matchAll(/\s([\w-]+)(?:="([^"]*)")?/gu)) node.setAttribute(k,v || '');
        if (!['input','br','hr','img'].includes(tag) && !attrs.endsWith('/')) stack.push(node);
      }
    }
    get innerHTML() { return this.html || ''; }
    get parentElement() { return this.parentNode; }
    get childElementCount() { return this.children.length; }
    get isConnected() { return this === doc.body || !!this.parentNode?.isConnected; }
    contains(node) { return this === node || this.children.some(c => c.contains(node)); }
    matches(s) {
      if (s === '*') return true;
      const m = /^([\w-]+)?((?:\.[\w-]+)*)(?:\[([\w-]+)(?:="([^"]+)")?\])?$/.exec(s);
      assert.ok(m,s);
      const [, tag, classes, attr, val] = m;
      if (tag && tag !== this.tag) return false;
      if (!classes.split('.').slice(1).every(name => this.classList.contains(name))) return false;
      if (!attr) return true;
      const value = attr.startsWith('data-') ? this.dataset[attr.slice(5)] : this[attr] ?? this.attrs[attr];
      return val === undefined ? value !== undefined : val === value;
    }
    closest(s) { return this.matches(s) ? this : this.parentNode?.closest(s); }
    querySelectorAll(s) { return this.children.flatMap(c => [...(c.matches(s) ? [c] : []), ...c.querySelectorAll(s)]); }
    querySelector(s) { return this.querySelectorAll(s)[0] || null; }
    remove() {
      if (this.parentNode) this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1);
      this.parentNode = null;
    }
    append(...children) {
      for (let c of children) {
        if (typeof c === 'string') c = Object.assign(new Element('text'),{ textContent:c });
        c.remove(); c.parentNode = this; this.children.push(c);
      }
    }
    prepend(node) { this.append(node); this.children.unshift(this.children.pop()); }
    after(node) {
      const parent = this.parentNode;
      parent.append(node);
      parent.children.splice(parent.children.indexOf(this) + 1, 0, parent.children.pop());
    }
    replaceChildren(...nodes) { for (const c of [...this.children]) c.remove(); this.append(...nodes); }
    addEventListener(name, fn) { (this.events[name] ||= []).push(fn); }
    async fire(type = 'click', extra = {}) {
      let stop = false;
      const event = { target:this, preventDefault() {}, stopPropagation() { stop = true; }, ...extra };
      for (let node = this; node && !stop; node = node.parentNode)
        for (const fn of node.events[type] || []) await fn(event);
    }
    getContext() { return null; }
    getTotalLength() { return 80; }
    getPointAtLength(x) { return {x,y:12}; }
    showModal() { this.open = true; }
    close() { this.open = false; }
    focus() { doc.activeElement = this; }
    scrollIntoView() {}
  }
  doc = {
    createElement: tag => new Element(tag), createElementNS: (_,tag) => new Element(tag),
    querySelector: s => s === 'link[data-lw-css]' ? { sheet:true } : null,
  };
  doc.body = new Element('body'); doc.documentElement = new Element('html');
  const script = read('living-world/lw-modal.mjs').replace(/^import .+;$/gm,'')
    .replace('export async function openLivingWorld', 'async function openLivingWorld')
    .replace('import.meta.url', '"file:///offline/"');
  const ink = read('living-world/lw-strokes.mjs').replace(/^export function /gm,'function ');
  const open = runInNewContext(ink + '\n' + script + '\nopenLivingWorld', {
    ...data, romajiToHiragana, normalizeReadingAnswer, document:doc, URL, performance, setTimeout:() => 0, clearTimeout() {},
    window:{ __KAIRO_HOOKS__: { report }, innerWidth:390, innerHeight:844, addEventListener() {}, removeEventListener() {} },
    requestAnimationFrame:() => 0, cancelAnimationFrame() {},
    LwAudio:class { init() {} stopVoice() {} destroy() {} }, LwTensionOverlay:class { pluckAll() {} },
    LwReliefGL:class { ok = relief; setDynamicKanji() {} resize() {} destroy() {} }, LwBackdropGL:class {},
  });
  return async (host, term, options = {}) => {
    const word = Object.hasOwn(options,'word') ? options.word : choice(term);
    const modal = await open({text:term, word, host, ...options});
    const q = selector => modal.dialog.querySelector(selector);
    const el = name => q('[data-el="' + name + '"]');
    const act = name => q('[data-act="' + name + '"]');
    const letter = ch => q('.lw-letters')?.children.find(c => c.textContent === ch);
    const kin = ch => el('fam-rail').querySelector('[data-kin="' + ch + '"]');
    const input = () => el('ink-study').querySelector('input[type="range"]');
    const scrub = async n => { input().valueAsNumber = n; await input().fire('input'); };
    return {modal, doc, q, el, act, letter, kin, input, scrub};
  };
}

test('the sheet opens each letter with its exact paths, spelling and single whole-word reading', async () => {
  const {visit} = fixture(), host = visit(), term = '図書館';
  const {el, act, letter, input, scrub, q, doc, modal} = await mount()(host, term);
  assert.equal(q('.lw-letters')?.children.length, 3);
  for (const [ch,n] of [['図',1.5],['書',4.75],['館',9.25]]) {
    await letter(ch).fire();
    assert.equal(el('card-char').textContent, ch);
    assert.equal(letter(ch).getAttribute('aria-pressed'), 'true');
    assert.equal(input().max, String(D.strokes[ch].length));
    assert.equal(q('.lw-source-word').children[0].textContent, 'としょかん');
    assert.match(act('voice-kanji').getAttribute('aria-label'), /図書館/);
    await scrub(n);
    const line = letter(ch).querySelector('.lw-word-live');
    assert.equal(line.getAttribute('d'),D.strokes[ch][Math.floor(n)]);
    assert.equal(line.getAttribute('stroke-dasharray'),(n%1)+' 1');
    assert.equal(el('ink-study').querySelector('.lw-ink-current').getAttribute('d'),line.getAttribute('d'));
  }
  const old = input();
  await letter('書').fire();
  assert.equal(doc.activeElement,letter('書'));
  assert.equal(input().value,'4.75');
  old.valueAsNumber = 8; await old.fire('input');
  assert.equal(input().value,'4.75');
  await input().fire('keydown',{key:'ArrowLeft'});
  assert.equal(input().value,'4');
  await letter('館').fire();
  assert.equal(input().value,'9.25');
  assert.ok(q('.lw-source-word').children.some(c => c.textContent === choice(term).meaning));
  modal.setView('master'); modal.enterStep(3);
  assert.match(el('s3-pass').innerHTML,/図書館/);
  assert.doesNotMatch(el('s3-pass').innerHTML,/としょかん|library/);
  assert.equal(el('s3-chips').childElementCount,0);
  modal.close(true);
});

test('a repeated glyph in a nested branch cannot displace the parent’s fractional mark', async () => {
  const {level,visit} = fixture();
  level.suggest(null,{sampled:true,edge:'N4'});
  const host = visit(), word = choice('図書館');
  const skyWord = {term:word.term,reading:word.reading,letters:[...word.term],origin:'館'};
  const {modal,q,el,act,input,scrub,kin,letter,doc} = await mount()(host,word.term,{word,skyWord});
  level.choose('N1');
  const body = q('.lw-body');
  for (const [start,dest,n,scroll] of [['館','飲',3.25,74],['飲','飯',4.75,152],['飯','館',2.5,37]]) {
    assert.equal(el('card-char').textContent,start);
    await scrub(n); body.scrollTop = scroll;
    await kin(dest).fire();
  }
  assert.equal(el('card-char').textContent,'館');
  await scrub(7.25);
  for (const [ch,focus,n,scroll] of [['飯','館',2.5,37],['飲','飯',4.75,152],['館','飲',3.25,74]]) {
    await act('back').fire();
    assert.equal(el('card-char').textContent,ch);
    assert.equal(body.scrollTop,scroll);
    assert.equal(doc.activeElement,kin(focus));
    assert.equal(input().value,String(n),ch);
  }
  assert.equal(letter('館').getAttribute('aria-pressed'),'true');
  await act('toggle-drawer').fire();
  const child = el('drawer-grid').children[0], key = child.dataset.kin;
  body.scrollTop = 63; await child.fire(); await act('back').fire();
  assert.equal(doc.activeElement.dataset.kin,key);
  assert.equal(act('toggle-drawer').getAttribute('aria-expanded'),'true');
  assert.equal(body.scrollTop,63);
  assert.equal(input().value,'3.25');
  modal.close(true);
});

test('both scene anchors return to the precise story even when the focused kanji stays the same', async () => {
  const {visit} = fixture();
  for (const [term,action,focus] of [['職業','eq-left','職'],['職業','eq-right','業'],['組織','eq-right','織']]) {
    const {modal,doc,q,act,el} = await mount()(visit(),term);
    const body = q('.lw-body');
    body.scrollTop = 83;
    await act(action).fire();
    assert.equal(el('card-char').textContent,focus);
    assert.ok(el('back-btn').innerHTML.includes(term),term + ' → ' + focus);
    await act('back').fire();
    assert.equal(q('[data-pane="scene"]').classList.contains('lw-hidden'),false);
    assert.equal(el('eq-w').textContent,term);
    assert.equal(doc.activeElement,act(action));
    assert.equal(body.scrollTop,83);
    modal.close(true);
  }
});

test('story kana stays readable and inert while exact kanji retain native keyboard activation and Back', async () => {
  for (const ja of [false,true]) {
    const host = fixture().visit();
    const w = await mount()({...host,tx:ja ? j=>j : tx}, '静か');
    const kana = w.el('eq-rk'), left = w.act('eq-left');
    assert.equal(kana.textContent,'か');
    assert.ok(!kana.closest('button'));
    assert.ok(!w.act('eq-right'));
    assert.equal(kana.parentNode.getAttribute('tabindex'),null);
    assert.equal(kana.parentNode.getAttribute('title'),null);
    assert.equal(kana.parentNode.title,undefined);
    assert.equal(w.el('eq-rr').textContent,ja ? 'かな' : 'descriptive ending');
    assert.equal(w.el('eq-rd').textContent,'しずか');
    for (const key of ['Enter',' ']) await kana.fire('keydown',{key});
    await kana.fire();
    assert.equal(w.q('[data-pane="scene"]').classList.contains('lw-hidden'),false);
    assert.equal(left.tag,'button');
    assert.equal(left.type,'button');
    assert.ok(!left.disabled && left.getAttribute('tabindex') !== '-1');
    assert.equal(left.getAttribute('title'),ja ? '「静か」の「静」を見る' : 'Inspect 静 in 静か');
    assert.equal(left.getAttribute('aria-label'),ja ? '「静か」の「静」を見る' : 'Inspect 静 in 静か · still · calm');
    // Enter/Space on a native button dispatch a single click with detail 0.
    await left.fire('click',{detail:0});
    assert.equal(w.el('card-char').textContent,'静');
    await w.act('back').fire();
    assert.ok(w.doc.activeElement === w.act('eq-left'));
    assert.ok(!w.act('eq-right'));
    w.modal.close(true);
  }
});

test('an unavailable story letter never opens its neighbour, including after a change of host evidence', async () => {
  const host = fixture().visit();
  let record = null;
  const w = await mount()({...host,getKanji:ch=>ch === '業' ? record : host.getKanji(ch)}, '職業');
  assert.equal(w.el('eq-rk').textContent,'業');
  assert.ok(!w.act('eq-right'));
  record = host.getKanji('業');
  w.modal.setView('scene');
  const right = w.act('eq-right');
  assert.match(right.getAttribute('aria-label'),/^Inspect 業 in 職業/);
  record = host.getKanji('職');
  await right.fire();
  assert.equal(w.q('[data-pane="scene"]').classList.contains('lw-hidden'),false);
  assert.ok(!w.act('eq-right'));
  record = host.getKanji('業');
  w.modal.setView('scene');
  const hidden = w.act('eq-right');
  w.modal.setView('craft');
  await hidden.fire('click',{detail:0});
  assert.equal(w.el('card-char').textContent,'職');
  w.modal.setView('scene');
  await w.act('eq-right').fire();
  assert.equal(w.el('card-char').textContent,'業');
  await w.act('back').fire();
  assert.ok(w.doc.activeElement === w.act('eq-right'));
  w.modal.close(true);
});

test('ordinary mixed words also keep kana as text and a single whole-word reading', async () => {
  const w = await mount()(fixture().visit(),'食べる');
  assert.equal(w.letter('食').tag,'button');
  assert.equal(w.letter('べ').tag,'span');
  assert.equal(w.letter('る').tag,'span');
  assert.equal(w.el('card-char').textContent,'食');
  await w.letter('べ').fire();
  assert.equal(w.el('card-char').textContent,'食');
  assert.equal(w.q('.lw-source-word').children[0].textContent,'たべる');
  w.modal.close(true);
});

test('組 owns 且 at the first position even when the source scene was built around 織', async () => {
  const {visit} = fixture();
  const {modal,act,el} = await mount()(visit(),'組織');
  await act('eq-left').fire();
  assert.equal(el('spine-k').textContent,'且');
  assert.deepEqual(el('fam-rail').children.map(c => c.dataset.kin),['組']);
  modal.setView('master');
  assert.doesNotMatch(el('s1-frame').innerHTML,/戠|組/);
  assert.match(el('s1-frame').innerHTML,/且.*織$/);
  modal.close(true);
  for (const char of Object.keys(data.FLAGSHIP_KANJI)) {
    const e = data.resolveLivingEntry(char,visit());
    assert.equal(e.wordSpec.slotBefore + char + e.wordSpec.slotAfter,e.term);
    assert.equal(e.wordSpec.primaryKanji,char);
    assert.equal(e.wordSpec.radical,e.kanjiSpec.radical);
    assert.equal(e.familyChars.includes('組'),char === '組');
  }
  assert.equal(data.FLAGSHIP_WORDS.組織.primaryKanji,'織');
});

test('all five stops retune 機 while discovery preview and off-level inspection keep the same lesson', () => {
  const {level,visit,grade} = fixture(), term = '飛行機', words = new Set(), rails = new Set();
  for (const code of LEVELS) {
    level.choose(code);
    level.preview(code === 'N5' ? 'N1' : 'N5');
    const host = visit(), word = choice(term);
    const base = data.resolveSheetWord(term,word,host,{inspect:true});
    const active = data.inspectLetter(base,'機',host);
    assert.equal(active.primaryKanji,'機');
    assert.equal(active.sheetWord,word);
    assert.deepEqual(data.acceptedReadings(active),['ひこうき']);
    assert.deepEqual(data.cardIdentity(active),{kind:'word',id:term});
    assert.equal(active.wordSpec.slotBefore,'飛行');
    assert.equal(active.wordSpec.slotAfter,'');
    const example = host.findBeginnerWord('機');
    assert.equal(grade(example.word,example.reading),code);
    words.add(example.word); rails.add(active.familyChars.join(''));
    const exercise = data.indexComparison(active,host);
    assert.ok(exercise && active.familyChars.includes(exercise.answer));
    for (const c of [...active.familyChars.slice(1),...exercise.choices.map(x => x.char)]) {
      assert.ok(gradesFor(code).includes(kanji[c].kk));
    }
    level.choose('all');
    assert.equal(host.findBeginnerWord('機').word,example.word);
  }
  assert.equal(words.size,LEVELS.length);
  assert.equal(rails.size,LEVELS.length);
});

test('unread words, kana, exact variants and restricted sky postings keep their original boundaries', async () => {
  const host = fixture().visit(), word = choice('取り出す');
  const {letter,modal} = await mount()(host,word.term);
  assert.equal(letter('り')?.tag,'span');
  assert.equal(letter('出')?.tag,'button');
  modal.close(true);
  const silent = { ...word, reading:'', meaning:'' };
  const base = data.resolveSheetWord(word.term,silent,host,{inspect:true});
  const next = data.inspectLetter(base,'出',host);
  assert.equal(next.primaryKanji,'出');
  assert.deepEqual(data.acceptedReadings(next),[]);
  assert.equal(data.plainReadingPrompt(next,host).proof,null);
  const other = { ...word, term:'取出す', seq:'fixture', identity:{kind:'seq',seq:'fixture'} };
  const selected = data.inspectLetter(data.resolveSheetWord(other.term,other,host,{inspect:true}),'出',host);
  assert.equal(selected.sheetWord,other);
  assert.equal(selected.term,other.term);
  assert.equal(selected.wordSpec.slotBefore,'取');
  assert.deepEqual(data.cardIdentity(selected),{kind:'word',id:other.id});
  const skyWord = {term:word.term,reading:word.reading,letters:['出'],origin:'出'};
  const restricted = await mount()(host,word.term,{word,skyWord});
  assert.equal(restricted.letter('取').tag,'span');
  assert.equal(restricted.letter('出').tag,'button');
  restricted.modal.close(true);
});

test('relief, paper and the selected stroke survive a return even after revisiting that letter', async () => {
  const {level,visit} = fixture();
  level.choose('N4');
  const word = choice('図書館');
  const skyWord = {term:word.term,reading:word.reading,letters:[...word.term],origin:'館'};
  const {modal,act,el,input,scrub,kin,letter} = await mount(true)(visit(),word.term,{word,skyWord});
  assert.equal(input(),null);
  await el('ink-toggle').fire();
  await scrub(3.25);
  await kin('飲').fire();
  await kin('館').fire();
  assert.equal(input().value,'3.25');
  await scrub(5.75); await el('ink-toggle').fire();
  assert.equal(input(),null);
  await act('back').fire();
  assert.equal(input(),null);
  await act('back').fire();
  assert.equal(input()?.value,'3.25');
  const line = letter('館').querySelector('.lw-word-live');
  assert.equal(line.getAttribute('d'),D.strokes.館[3]);
  assert.equal(line.getAttribute('stroke-dasharray'),'0.25 1');
  modal.close(true);
});

test('index siblings distinguish exact shapes by attested stroke counts while the selected glyph teaches a word', async () => {
  for (const [code, word, reading] of [['N5','作文','さくぶん'],['N1','原文','げんぶん']]) {
    const {level,visit} = fixture();
    level.choose(code);
    const host = visit(), w = await mount()(host, '文', { word:null });
    if (code === 'N5') assert.equal(w.kin('斉'),null);
    assert.equal(w.el('card-mean').textContent, 'Sentence');
    assert.equal(w.el('in-use').querySelector('rt').textContent, reading);
    assert.equal(w.el('in-use').querySelector('button').getAttribute('aria-label'), 'Hear ' + word);
    w.modal.close(true);
  }
  const host = fixture().visit();
  const all = await mount()(host, '文', {word:null});
  assert.equal(all.kin('斉').getAttribute('aria-label'), '斉, 8 strokes');
  assert.match(all.kin('斉').innerHTML, /8 strokes/);
  assert.doesNotMatch(all.kin('斉').innerHTML, /Adjusted/);
  all.modal.switchEntry('館','craft');
  assert.equal(all.kin('飲').getAttribute('aria-label'), '飲, 12 strokes');
  all.modal.close(true);
  assert.equal(data.familyStrokeCount('一',host),1);
  const ja = await mount()({...host,tx:j=>j}, '文', {word:null});
  assert.equal(ja.kin('斉').getAttribute('aria-label'), '斉、8画');
  ja.modal.close(true);
  for (const missing of [
    { getKanji:ch=>ch === '斉' ? {...host.getKanji(ch), c:'齊'} : host.getKanji(ch) },
    { getStrokes:ch=>ch === '斉' ? [] : host.getStrokes(ch) },
    { getStrokes:ch=>ch === '斉' ? Array(8).fill('unknown') : host.getStrokes(ch) },
    { getKanji:ch=>ch === '斉' ? {...host.getKanji(ch), st:9} : host.getKanji(ch) },
  ]) {
    const w = await mount()({...host,...missing}, '文', {word:null});
    assert.equal(w.kin('斉').getAttribute('aria-label'), '斉');
    assert.doesNotMatch(w.kin('斉').innerHTML, /stroke|Adjusted/);
    w.modal.close(true);
  }
});

test('visible parts remain distinct from meanings and on-readings require evidence for the entire family', async () => {
  const host = fixture().visit(), w = await mount()(host, '静', {word:null});
  w.modal.setView('scene');
  await w.act('watch').fire();
  assert.match(w.el('form-cap').innerHTML, /争.*right/);
  assert.doesNotMatch(w.el('form-cap').innerHTML, /hold still|means/i);
  w.modal.setView('craft');
  assert.match(w.el('fam-label').innerHTML, /青.*せい/);
  assert.equal(w.kin('静').getAttribute('aria-label'), '静, 争 on the right');
  assert.equal(w.kin('晴').getAttribute('aria-label'), '晴, 日 on the left');
  assert.equal(data.radicalMeta('争').name, 'Contend');
  for (const ch of [...'清晴情精静織職識組']) {
    const entry = data.resolveLivingEntry(ch,host);
    assert.equal(data.sharedFamilyOn(entry,host), '清晴情精静'.includes(ch) ? 'せい' : '', ch);
  }
  const entry = data.resolveLivingEntry('静',host);
  assert.equal(data.sharedFamilyOn(entry,{...host,getKanji:ch=>ch === '情' ? null : host.getKanji(ch)}), '');
  for (const patch of [{parts:[]},{on:['ジョウ']},{c:'別'}]) {
    const edited = {...host,getKanji:ch=>ch === '情' ? {...host.getKanji(ch), ...patch} : host.getKanji(ch)};
    assert.equal(data.sharedFamilyOn(entry,edited), '');
  }
  w.modal.switchEntry('職','craft');
  assert.match(w.el('fam-label').innerHTML, /Shared part.*戠/);
  assert.doesNotMatch(w.el('fam-label').innerHTML, /しき|しょく|Sound family/);
  w.modal.close(true);
});

test('bare character feedback repeats the accepted kana without assigning a headword sense or changing the card', async () => {
  const host = fixture().visit(), reports = [];
  const open = mount(false, e => { reports.push(e); return {write:false}; });
  for (const [ch, typed, reading] of [['文','ブン','ぶん'], ['食','たべる','たべる'], ['館','かん','かん']]) {
    const w = await open(host, ch, {word:null});
    w.modal.setView('master'); w.modal.enterStep(3);
    assert.equal(w.el('s3-chips').childElementCount,0);
    assert.ok(!w.el('s3-pass').innerHTML.includes(reading));
    w.el('s3-input').value = typed;
    await w.el('s3-form').fire('submit');
    assert.equal(w.el('s4-reading').textContent, reading);
    assert.equal(w.el('s4-meaning').textContent, '');
    assert.deepEqual({...reports.at(-1).item}, {kind:'kanji',literal:ch});
    w.modal.close(true);
  }
  const word = choice('文'), w = await open(host,'文',{word});
  w.modal.setView('master'); w.modal.enterStep(3);
  w.el('s3-input').value = 'ぶん';
  await w.el('s3-form').fire('submit');
  assert.equal(reports.length,3);
  w.el('s3-input').value = word.reading;
  await w.el('s3-form').fire('submit');
  assert.equal(w.el('s4-reading').textContent,word.reading);
  assert.equal(w.el('s4-meaning').textContent,word.meaning);
  assert.deepEqual({...reports.at(-1).item},{kind:'word',term:'文',reading:word.reading});
  assert.equal(reports.length,4);
  w.modal.close(true);
});
