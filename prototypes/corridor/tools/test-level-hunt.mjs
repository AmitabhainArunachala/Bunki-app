// Offline host test. Exercise the real game, Wall hooks, pool and return,
// with synthetic DOM, dictionary arrivals, clocks and device preferences.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { createLearningLevel, gradesFor, LEVELS } from '../modules/learning-level.mjs';
import { buildPosterData } from '../poster/poster-data.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const app = read('poster/poster-app.mjs');
const games = read('poster/poster-games.mjs').replace(/^export /m, '');
function part(start, stop) {
  const i = app.indexOf(start), j = app.indexOf(stop, i + start.length);
  assert.ok(i >= 0 && j > i, start);
  return app.slice(i, j);
}
const wall = [
  ...['activePool', 'effectiveScope', 'focusedLayout', 'syncCompatFilter', 'applyStudyLevel', 'copyWordFocus',
    'makeWallSnapshot','restoreWallSnapshot','clearWordFocus','clearWordFocusDom'].map(name =>
    part('  function ' + name + '(', '\n  }') + '\n  }'),
  'function renderPoster(){ visible(focusedLayout(activePool()).renderList); }',
  '({' + part('    huntLevel() {','    onInspectKanji(ch) {') + '})',
].join('\n');

class Element {
  nodes = new Map();
  classList = { add() {}, remove() {}, toggle() {} };
  set innerHTML(html) { this.html = html; this.nodes.clear(); }
  get innerHTML() { return this.html || ''; }
  setAttribute() {}
  focus() {}
  addEventListener(event, fn) { this[event] = fn; }
  querySelector(selector) {
    if (!this.nodes.has(selector)) {
      const el = new Element();
      el.html = this.innerHTML;
      this.nodes.set(selector, el);
    }
    return this.nodes.get(selector);
  }
  querySelectorAll(sel) {
    return Array.from(this.innerHTML.matchAll(/data-(diff|hunt-scope|hord)="(\w+)"/g))
      .filter(([,k]) => sel === '[data-' + k + ']')
      .map(([attr,k,value]) => {
        const el = this.querySelector('[' + attr + ']');
        el.dataset = { [k === 'hunt-scope' ? 'huntScope' : k]: value };
        return el;
      });
  }
}
const catalog = buildPosterData({
  getAllKanji: () => JSON.parse(read('data/share_alike/kanji.json')).kanji,
  getRadInfo: () => JSON.parse(read('data/share_alike/radicals214.json')),
  getAllWords: () => ({}),
});
const fixtureRows = LEVELS.flatMap(code => catalog.items.filter(it => it.isJoyo && it.inBunki && it.radNum &&
  it.freqRank <= 1500 && gradesFor(code).includes(it.kk)).slice(0,2));
const noop = () => {};
function room(code = 'N5', rows = fixtureRows) {
  const writes = [], prefs = [];
  const learningLevel = createLearningLevel({ getItem: () => code, setItem: (...kv) => prefs.push(kv) });
  const state = { open:true, filters:[], filterMode:'isolate', corpusScope:'kkld', includeBeyondJoyo:true,
    orderBy:'freq', sheetMode:'grouped', relationLens:'words', fullscreen:false, selectedChar:null, wallEpoch:1 };
  const data = { ...catalog, items:rows, dictionaryState:'ready', buildForgeRounds:() => [] };
  const timers = new Map(), waits = new Map(), frames = [], nodes = new Map();
  let modal, hud, handler, visible, camera, id = 0;
  const canvasEngine = {
    setHuntHandler(fn){ handler = fn; }, setHuntRadar:noop, setSelected:noop, setRelationLens:noop,
    setElevated:noop, resize:noop, pulseBeacon:noop, getCamera:() => 'pose', setCamera(p){ camera = p; },
  };
  const root = new Element();
  root.append = el => { modal = el; };
  const context = vm.createContext({
    root, data, canvasEngine, state, learningLevel, gradesFor,
    visible(list){ visible = Array.from(list, x => x.char); },
    document:{createElement:() => new Element()}, wordButtons:new WeakMap(),
    localStorage:{getItem:() => null, setItem:(...kv) => writes.push(kv)},
    el(name){ if (!nodes.has(name)) nodes.set(name,new Element()); return nodes.get(name); },
    renderRelationBar:noop, renderElevatedBar:noop, buildWordFocusDom:noop, clearAcHits:noop, SEARCH_MODES:[],
    requestAnimationFrame:fn => frames.push(fn), performance:{now:() => 0},
    setInterval(fn){timers.set(++id,fn);return id;},clearInterval:n => timers.delete(n),
    setTimeout(fn){waits.set(++id,fn);return id;},clearTimeout:n => waits.delete(n),
  });
  const hooks = vm.runInContext(wall, context);
  const game = vm.runInContext(games + '\ncreatePosterGames', context)({
    ...hooks, data, canvasEngine, root, stageEl:{ append:el => { hud = el; } },
  });
  context.applyStudyLevel();
  const target = () => hud.innerHTML.match(/class="kp-hunt-target-k"[^>]*>([^<]+)/)?.[1];
  return { game, modal, hud, state, data, writes, prefs, learningLevel, waits, timers, target,
    get handler(){ return handler; }, get visible(){ return visible; }, get camera(){return camera;},
    flush(){ frames.splice(0).forEach(fn => fn()); },
    hunt:() => modal.querySelector('[data-start="hunt"]'),
    choose(value){ learningLevel.choose(value); context.applyStudyLevel(); },
  };
}

test('every grade uses actual visible targets across all hunt orders and restores the exact prior scope', () => {
  for (const code of LEVELS) {
    const f = room(code, catalog.items);
    const extra = fixtureRows.find(x => !gradesFor(code).includes(x.kk)).char;
    f.state.wordFocus = { word:extra, reading:'かな', meaning:'fixture', chars:[extra] };
    f.state.filters.push({type:'strokes', value:1});
    const prior = JSON.stringify(f.state.filters);
    f.game.openLauncher();
    const example = f.hunt().querySelector('[data-hunt-glyph]').textContent;
    assert.ok(gradesFor(code).includes(catalog.byChar.get(example).kk));
    assert.doesNotMatch(f.hunt().querySelector('[data-hunt-clue]').textContent, /[?]|undefined/);
    f.hunt().click();
    assert.ok(f.game.isHuntActive());
    assert.match(f.hud.innerHTML, new RegExp(code + ' · 1/5'));
    assert.equal(f.state.wordFocus,null);
    assert.equal(f.state.corpusScope,'joyo');
    assert.ok(f.visible.includes(f.target()));
    assert.ok(f.visible.every(ch => gradesFor(code).includes(catalog.byChar.get(ch).kk)));
    for (const mode of ['kkld','grade','dict']) {
      f.hud.querySelector('[data-hord="' + mode + '"]').click();
      assert.equal(f.state.orderBy,mode);
      assert.equal(f.state.filters[0].value,code);
      assert.ok(f.visible.includes(f.target()));
    }
    f.game.close();
    f.flush();
    assert.equal(f.state.wordFocus.word,extra);
    assert.equal(f.state.orderBy,'freq');
    assert.equal(f.state.corpusScope,'kkld');
    assert.equal(f.state.sheetMode,'grouped');
    assert.equal(f.state.relationLens,'words');
    assert.equal(f.camera,'pose');
    assert.equal(JSON.stringify(f.state.filters),prior);
    assert.equal(f.handler,null);
    assert.equal(f.timers.size,0);
    assert.equal(f.writes.length + f.prefs.length,0);
  }
});

test('slow clues and failed retry cannot start a hidden round or reopen a dismissed launcher', async () => {
  const f = room('N2');
  let ready, retry;
  f.data.dictionaryState = 'loading';
  f.data.enrichCorpora = () => new Promise(done => { ready = done; });
  f.data.retryDictionary = () => new Promise(done => { retry = done; });
  assert.equal(f.game.startWallSpeedHunt(),false);
  const button = f.hunt();
  assert.ok(button.disabled);
  assert.match(button.querySelector('[data-hunt-note]').textContent,/Loading/);
  button.click();
  assert.equal(f.handler,undefined);
  assert.equal(f.timers.size,0);
  assert.equal(f.state.filters[0].value,'N2');
  f.data.dictionaryState = 'failed';
  ready(); await Promise.resolve();
  assert.equal(button.disabled,false);
  assert.match(button.querySelector('[data-hunt-note]').textContent,/retry/);
  button.click();
  assert.ok(button.disabled);
  retry(false); await Promise.resolve();
  assert.equal(button.disabled,false);
  button.click();
  f.game.close({silent:true});
  f.data.dictionaryState = 'ready';
  retry(true); await Promise.resolve();
  button.click();
  assert.equal(f.game.isOpen(),false);
  assert.equal(f.timers.size,0);
  assert.equal(f.writes.length + f.prefs.length,0);
  f.game.openLauncher();
  f.hunt().click();
  assert.ok(f.game.isHuntActive());
  assert.ok(f.visible.includes(f.target()));
});

test('a missing band never widens by itself; explicit wider scope lasts for this Hunt only', () => {
  const n5 = fixtureRows.filter(x => gradesFor('N5').includes(x.kk));
  const f = room('N1',[...n5, ...fixtureRows.filter(x => gradesFor('N1').includes(x.kk))
    .map((x,i) => ({...x,inWall:!!i,radNum:0}))]);
  f.game.openLauncher();
  assert.equal(f.hunt().disabled,true);
  assert.match(f.hunt().querySelector('[data-hunt-note]').textContent,/No targets/);
  assert.equal(f.game.startWallSpeedHunt(),false);
  assert.equal(f.state.filters[0].value,'N1');
  assert.equal(f.timers.size,0);
  f.modal.querySelector('[data-hunt-scope="all"]').click();
  f.hunt().click();
  assert.ok(f.visible.includes(f.target()));
  assert.ok(n5.some(it => it.char === f.target()));
  assert.match(f.hud.innerHTML,/All levels · 1\/2/);
  f.hud.querySelector('[data-hact="quit"]').click();
  assert.equal(f.state.filters[0].value,'N1');
  assert.ok(f.hunt().disabled);
  assert.equal(f.learningLevel.mode,'N1');
  assert.equal(f.writes.length + f.prefs.length,0);
});

test('silent dismissal retires the old click handler, pending advance, clock and saved map', () => {
  const f = room();
  f.game.startWallSpeedHunt();
  const staleHandler = f.handler, staleSkip = f.hud.querySelector('[data-hact="skip"]');
  const ch = f.target();
  staleHandler(ch); staleHandler(ch); staleSkip.click();
  assert.equal(f.waits.size,1);
  const staleAdvance = [...f.waits.values()][0];
  f.state.open = false;
  f.game.close({silent:true});
  assert.equal(f.state.huntSavedState,null);
  assert.equal(f.handler,null);
  assert.equal(f.waits.size + f.timers.size,0);
  f.choose('N1');
  f.state.open = true;
  f.game.startWallSpeedHunt();
  const fresh = f.target();
  staleHandler(ch); staleSkip.click(); staleAdvance();
  assert.equal(f.target(),fresh);
  assert.match(f.hud.innerHTML,/N1 · 1\/2/);
  assert.equal(f.waits.size,0);
  f.game.close();
  assert.equal(f.state.filters[0].value,'N1');
  assert.equal(f.prefs.length,1);
  assert.equal(f.writes.length,0);
});

test('a short round counts only available targets, returns to the same grade, and replays on request', () => {
  const f = room('N3');
  f.game.startWallSpeedHunt();
  f.hud.querySelector('[data-hact="skip"]').click();
  assert.match(f.hud.innerHTML,/N3 · 2\/2/);
  f.hud.querySelector('[data-hact="skip"]').click();
  assert.equal(f.handler,null);
  assert.equal(f.timers.size,0);
  assert.ok(f.game.isOpen());
  assert.equal(f.game.isHuntActive(),false);
  assert.match(f.modal.innerHTML,/ROUND COMPLETE/);
  assert.match(f.modal.innerHTML,/2 kanji/);
  assert.equal(f.state.filters[0].value,'N3');
  f.modal.querySelector('[data-gact="replay"]').click();
  assert.ok(f.game.isHuntActive());
  assert.match(f.hud.innerHTML,/N3 · 1\/2/);
  assert.equal(f.writes.length + f.prefs.length,0);
});

test('reopening during an index retry reuses the pending request and still requires an explicit start', async () => {
  const f = room('N1');
  let settle, pending, attempts = 0;
  f.data.dictionaryState = 'failed';
  f.data.enrichCorpora = async () => {};
  f.data.retryDictionary = () => {
    if (!pending) {
      attempts++;
      f.data.dictionaryState = 'loading';
      pending = new Promise(done => { settle = done; });
    }
    return pending;
  };
  f.game.openLauncher();
  const previous = f.hunt();
  previous.click();
  f.game.close();
  f.game.openLauncher();
  const live = f.hunt();
  await Promise.resolve();
  assert.ok(live.disabled);
  f.data.dictionaryState = 'ready';
  settle(true); await Promise.resolve();
  assert.equal(attempts,1);
  assert.equal(live.disabled,false);
  previous.click();
  assert.equal(f.game.isHuntActive(),false);
  assert.equal(f.timers.size,0);
  live.click();
  assert.ok(f.game.isHuntActive());
  assert.match(f.hud.innerHTML,/N1 · 1\/2/);
});

test('Auto, explicit All and elementary difficulty obey both the map and available clues', () => {
  const f = room('auto');
  f.learningLevel.suggest({level:'N1'});
  f.game.openLauncher();
  f.modal.querySelector('[data-diff="elem"]').click();
  assert.ok(f.hunt().disabled);
  f.modal.querySelector('[data-diff="joyo"]').click();
  f.hunt().click();
  assert.match(f.hud.innerHTML,/N1 · 1\/2/);
  assert.equal(f.learningLevel.mode,'auto');
  f.game.close();
  assert.equal(f.prefs.length,0);
  f.choose('all');
  f.data.items = fixtureRows.map((x,i) => ({...x, inWall:i === 0 || i === 1, inBunki:i !== 1}));
  f.data.hasFullKanken = true;
  f.game.openLauncher();
  f.hunt().click();
  assert.equal(f.target(),fixtureRows[0].char);
  assert.ok(f.visible.includes(f.target()));
  assert.match(f.hud.innerHTML,/All levels · 1\/1/);
  f.handler(f.target());
  const [timer,advance] = [...f.waits.entries()][0];
  f.waits.delete(timer);
  advance();
  assert.equal(f.game.isHuntActive(),false);
  assert.equal(f.timers.size,0);
  assert.deepEqual(f.writes.map(([key]) => key),['bunki.poster.games.best.v1']);
  assert.equal(f.learningLevel.mode,'all');
  assert.equal(f.prefs.length,1);
});

test('an existing slice drill and its unanswered card are never replaced by Hunt', () => {
  const f = room();
  const pending = Object.freeze({idx:1, queue:Object.freeze(['A','B']), answered:Object.freeze(['A'])});
  f.state.drill = pending;
  assert.equal(f.game.startWallSpeedHunt(),false);
  assert.equal(f.game.isHuntActive(),false);
  assert.equal(f.state.drill,pending);
  assert.equal(f.state.filters[0].value,'N5');
  assert.equal(f.timers.size + f.waits.size + f.writes.length + f.prefs.length,0);
});
