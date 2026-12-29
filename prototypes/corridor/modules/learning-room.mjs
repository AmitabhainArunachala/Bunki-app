/** What lies behind the misses: the learning loop (learning-loop.mjs) at work for this learner, and the one screen where
 * it asks and teaches. It stands in the lessons room and is written like a lesson: practice rows only, never a review
 * grade, never a date. The app hands in everything it needs (corridor.js learningRoom), so this file imports only the
 * loop and its map. */
import { createLearningLoop } from './learning-loop.mjs';
import { abilityOf, createLearner, createLearningMap, itemOf, kindOf, loopRow } from './learning-map.mjs';

const SITTING = 8; // steps before the room stops by itself; going on is a choice
const asHiragana = (s) => String(s || '').replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
const plainGloss = (s) => String(s || '').normalize('NFKC').trim().toLowerCase();
const wordsOf = (s) => new Set(plainGloss(s).replace(/\([^)]*\)/gu, ' ').split(/[^a-z]+/u).filter((w) => w.length > 2));

/** One question with four answers, one of them right, or null when four different ones cannot be made.
 *   data: word(id) { r, m, readings }, kanji, words (the commonest first), soundsIn(id); roll() gives 0 up to 1 */
export function makeQuestion(node, place, data, roll) {
  const ability = abilityOf(node);
  const id = itemOf(node);
  const pick = (list) => list[Math.floor(roll() * list.length)];
  const near = data.words.slice(0, 4000);
  const options = new Map();
  let right = '';
  let face = id;
  let mark = '';
  const offer = (text, key = plainGloss(text)) => { if (text && key && !options.has(key)) options.set(key, text); };
  const fill = (make) => { for (let i = 0; i < 300 && options.size < 4; i += 1) make(); };

  if (kindOf(node) === 'kanji') {
    const [c, reading] = id.split('=');
    const rec = data.kanji[c];
    if (!rec) return null;
    mark = c;
    face = place === 'plain' ? c : place;
    if (ability === 'reading') {
      right = data.soundsIn(place)?.find((s) => s.char === c && s.as === reading)?.said || '';
      if (!right) return null;
      offer(right);
      // the wrong answers are this kanji's own other readings first: that is the mistake people make
      for (const other of [...(rec.on || []), ...(rec.kun || [])].map((r) => asHiragana(r.split('.')[0]))) if (options.size < 3 && other !== asHiragana(reading)) offer(other);
      // then the same kind of reading, as long, from other kanji: a wrong answer nobody would give tells nothing
      const kun = asHiragana(reading) === reading;
      let tries = 0;
      fill(() => {
        const other = pick(data.soundsIn(pick(near)) || []);
        tries += 1;
        if (other && (tries > 200 || ((asHiragana(other.as) === other.as) === kun && [...other.said].length === [...right].length))) offer(other.said);
      });
    } else {
      right = rec.m;
      offer(right);
      const mine = wordsOf(right);
      fill(() => {
        const other = pick([...pick(near)].filter((x) => data.kanji[x]?.m && x !== c));
        if (other && ![...wordsOf(data.kanji[other].m)].some((w) => mine.has(w))) offer(data.kanji[other].m);
      });
    }
  } else {
    const rec = data.word(id);
    if (!rec?.m?.[0]) return null;
    const senses = new Set(rec.m.flatMap((m) => [...wordsOf(m)]));
    // a wrong answer comes from a word written the same way (two kanji for two kanji), so it is not given away by its shape
    const shape = (w) => w.replace(/[^ぁ-ゖァ-ヾー]/gu, '字');
    const alike = () => { let w = pick(near); for (let i = 0; i < 40 && shape(w) !== shape(id); i += 1) w = pick(near); return data.word(w); };
    const wrongMeaning = () => {
      const other = alike()?.m?.[0];
      return other && ![...wordsOf(other)].some((w) => senses.has(w)) ? other : '';
    };
    const valid = new Set([rec.r, ...(rec.readings || [])].map(asHiragana));
    const sounds = data.soundsIn(id);
    const wrongReading = () => {
      // the same word with one kanji read the way it is read elsewhere; failing that, another word of the same length
      const at = sounds && pick(sounds);
      const other = at && pick([...(data.kanji[at.char]?.on || []), ...(data.kanji[at.char]?.kun || [])].map((r) => asHiragana(r.split('.')[0])));
      const made = other && roll() < 0.7 ? asHiragana(rec.r).replace(at.said, other) : asHiragana(alike()?.r);
      return made && !valid.has(made) && Math.abs([...made].length - [...rec.r].length) <= 1 ? made : '';
    };
    if (ability === 'reading') {
      right = asHiragana(rec.r);
      offer(right);
      fill(() => offer(wrongReading()));
    } else if (ability === 'meaning' || !rec.r || rec.r === id) {
      right = rec.m[0];
      offer(right);
      fill(() => offer(wrongMeaning()));
    } else {
      // reading and meaning together, each wrong once and both wrong once, so neither half alone gives the answer
      right = `${asHiragana(rec.r)} · ${rec.m[0]}`;
      offer(right);
      fill(() => {
        const r = wrongReading();
        const m = wrongMeaning();
        if (!r || !m) return;
        offer(`${r} · ${rec.m[0]}`);
        offer(`${asHiragana(rec.r)} · ${m}`);
        offer(`${r} · ${m}`);
      });
    }
  }
  if (options.size < 4) return null;
  const list = [...options.values()].slice(0, 4);
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return { face, mark, right, options: list };
}

/** host: tx, el, button(ja, en, onPress), record(), notYet(), save(rows) → true once kept, redraw(), leave(), epoch(), word(id),
 * kanji(), words(), sentences(id) → [{ ja, en }] as far as they are here, fetch(id) → a promise that they are, dayOf(at), now(), roll(), whenIdle(fn) */
export function createLearningRoom(host) {
  const { tx, el } = host;
  let engine = null;
  let state = null;
  let run = null;

  function ready() {
    const kanji = host.kanji();
    if (engine?.kanji === kanji) return engine;
    if (!kanji || !Object.keys(kanji).length) return null;
    const words = host.words();
    if (!words.length) return null;
    const lines = new Map();
    const sentences = (id) => {
      const found = lines.get(id) || (host.sentences(id) || []).filter((s) => s.ja.includes(id)).slice(0, 3);
      if (found.length) lines.set(id, found);
      return found;
    };
    const map = createLearningMap({ word: host.word, kanji, words, lines: (id) => sentences(id).length });
    const loop = createLearningLoop({ ...map, dayOf: host.dayOf });
    engine = { kanji, map, loop, sentences, read: createLearner(loop), data: { word: host.word, kanji, words, soundsIn: map.soundsIn } };
    return engine;
  }
  /** This learner's state, kept up with the record. */
  function current() {
    const e = ready();
    if (!e) return null;
    state = e.read(host.record(), { notYet: host.notYet() });
    return state;
  }
  let asked = false;
  /** The state if it has been worked out already; a first reading waits for a quiet moment and then draws the page again. */
  function soon(then) {
    if (state && engine?.kanji === host.kanji()) return current();
    if (!asked) {
      asked = true;
      host.whenIdle(() => { asked = false; if (current()) then?.(); });
    }
    return null;
  }

  const said = (id) => host.word(id)?.r || '';
  const listed = (nodes) => [...new Set(nodes.map(itemOf))];
  /** One kanji under several words missed lately, and probably the reason: [{ kanji, reading, words }], at most `most`. */
  function causes({ since = -Infinity, most = 2, then } = {}) {
    const s = soon(then);
    if (!s) return [];
    const rows = [];
    for (const { node, under } of engine.loop.shared(s, { since })) {
      const [kanji, reading = ''] = itemOf(node).split('=');
      if (kindOf(node) !== 'kanji' || rows.some((r) => r.kanji === kanji)) continue;
      rows.push({ kanji, reading: asHiragana(reading), words: listed(under) });
      if (rows.length >= most) break;
    }
    return rows;
  }
  /** Where a missed word stands now: 'proved' (unaided, on a later day, somewhere new), 'back' (right since), or ''. */
  function standing(key) {
    if (!state) return '';
    const nodes = ['card', 'reading', 'meaning'].map((a) => `${key}@${a}`).filter((n) => state.nodes.get(n)?.own.some((e) => !e.ok));
    if (!nodes.length) return '';
    if (nodes.every((n) => !engine.loop.isOpen(state, n))) return 'proved';
    return nodes.every((n) => state.nodes.get(n).own.at(-1).ok) ? 'back' : '';
  }
  const decide = () => {
    const s = current();
    return s ? engine.loop.next(s, host.now()) : null;
  };

  /** A word that was got back is proved somewhere new, and for a word that is a sentence. The app keeps no sentences until
   * they are asked for, so those of the words waiting to be proved, and only those, are fetched once here. */
  const fetched = new Set();
  function gather(then) {
    if (!state || !engine) return;
    const waiting = [...state.open].filter((id) => kindOf(id) === 'word' && state.nodes.get(id).own.at(-1).ok)
      .sort((a, b) => state.nodes.get(b).own.at(-1).at - state.nodes.get(a).own.at(-1).at).map(itemOf);
    const wanted = [...new Set(waiting)].filter((id) => !fetched.has(id) && !engine.sentences(id).length).slice(0, 12);
    if (!wanted.length) return;
    for (const id of wanted) fetched.add(id);
    // without a connection a word is simply not asked yet, and may be fetched another time
    Promise.all(wanted.map((id) => Promise.resolve(host.fetch(id)).catch(() => fetched.delete(id))))
      .then(() => { if (wanted.some((id) => engine.sentences(id).length)) then?.(); });
  }

  // ---- the door: one row at the head of the lessons, there only when there is something to look into
  function door() {
    const s = soon(host.redraw);
    if (!s) return null;
    gather(host.redraw);
    if (!engine.loop.next(s, host.now())) return null;
    const roots = [...s.open].map((id) => ({ id, at: s.nodes.get(id).own.findLast((e) => !e.ok).at })).filter(({ id }) => kindOf(id) !== 'pair' && engine.map.activities(id).length)
      .sort((a, b) => b.at - a.at);
    const [cause] = causes({ most: 1 });
    return { words: cause ? cause.words.slice(0, 4) : listed(roots.map((r) => r.id)).slice(0, 4), cause: cause?.kanji || '' };
  }

  // ---- a sitting
  function begin() {
    run = { epoch: host.epoch(), steps: 0, step: null, phase: '', question: null, picked: '', results: [], at: 0, saving: false };
    advance();
  }
  function advance() {
    run.step = run.steps < SITTING ? decide() : null;
    run.picked = '';
    run.question = null;
    if (!run.step) { run.phase = 'end'; return draw('cause-title'); }
    run.steps += 1;
    run.kept = false;
    const { step } = run;
    if (step.do === 'teach') {
      // taught where it went wrong: in the missed word itself, when this reading is in it
      const root = itemOf(step.path[0]);
      const places = engine.map.activities(step.node)[0]?.places || ['plain'];
      run.place = places.includes(root) ? root : engine.map.soundsIn(root)?.some((x) => itemOf(step.node) === `${x.char}=${x.as}`) ? root : places[0];
      run.phase = 'teach';
      run.shown = step.method !== 'try';
    } else {
      run.place = step.place || 'plain';
      ask();
    }
    return draw(run.phase === 'ask' ? 'cause-prompt' : 'cause-ask');
  }
  function ask() {
    run.phase = 'ask';
    run.question = makeQuestion(run.step.node, run.place, engine.data, host.roll);
    // nothing fair to ask here: the sitting ends rather than ask something odd
    if (!run.question) run.phase = 'end';
  }
  const draw = (id) => {
    host.redraw();
    document.getElementById(id)?.focus({ preventScroll: true });
  };
  function answer(option) {
    if (run.picked || run.saving) return;
    run.picked = option;
    const ok = option === run.question.right;
    const { step, place } = run;
    run.at = Math.max(host.now(), run.at + 2);
    run.row = loopRow(run.at, step.node, ok, { method: step.do === 'teach' ? step.method : '', place });
    run.results = run.results.filter((r) => r.node !== step.node).concat({ node: step.node, ok, place, taught: step.do === 'teach' });
    keep();
  }
  /** The answer is kept as soon as it is given; the next question is chosen from the kept record. */
  async function keep() {
    const mine = run;
    run.saving = true;
    draw('cause-prompt');
    const kept = await host.save([run.row]);
    if (run !== mine) return;
    run.saving = false;
    run.kept = kept;
    draw('cause-next');
  }
  function goOn() {
    if (run.saving) return;
    if (!run.kept) return void keep();
    advance();
  }

  // ---- the screen
  const line = (cls, text) => el('p', cls, text);
  /** The studied kanji stands in the one red, inside the word it is met in. */
  function front(text, mark, reading = '') {
    const box = el('div', 'review-front cause-front');
    for (const c of text) {
      const span = document.createElement('span');
      span.textContent = c;
      if (mark && c === mark && text !== mark) span.className = 'cause-mark';
      box.append(span);
    }
    if (reading) box.dataset.lessonSay = reading;
    return box;
  }
  function purpose(step) {
    const root = itemOf(step.path[0]).split('=')[0].replace('|', '・');
    if (step.do === 'ask') return step.node === step.path[0] ? tx(`「${root}」をもう一度`, `${root} once more`) : tx(`「${root}」のどこでつまずいたか`, `Finding what made you miss ${root}`);
    if (step.do === 'teach') return step.node === step.path[0] ? tx(`「${root}」を覚える`, `Learning ${root}`) : tx(`「${root}」に足りなかったもの`, `What was missing in ${root}`);
    if (step.do === 'return') return tx(`「${root}」に戻る`, `Back to ${root}`);
    return tx('前につまずいたものを、ちがう場面で', 'You missed this before. Now somewhere new');
  }
  function prompt(node, q) {
    const ability = abilityOf(node);
    if (kindOf(node) === 'kanji') {
      if (ability === 'reading') return q.face === q.mark ? tx('どう読む？', 'How is it read?') : tx(`「${q.mark}」は、ここでどう読む？`, `How is ${q.mark} read here?`);
      return tx(`「${q.mark}」の意味は？`, `What does ${q.mark} mean?`);
    }
    if (ability === 'reading') return tx('どう読む？', 'How is it read?');
    if (ability === 'meaning') return tx('意味は？', 'What does it mean?');
    return tx('読みと意味は？', 'Which reading and meaning?');
  }
  /** Everything a thing has to say for itself, shown whole. */
  function facts(node, place) {
    const out = [];
    const id = itemOf(node);
    if (kindOf(node) === 'kanji') {
      const [c, reading] = id.split('=');
      const rec = engine.data.kanji[c];
      if (reading) {
        out.push(front(place, c, said(place)), el('div', 'review-reading', said(place)));
        const here = engine.map.soundsIn(place)?.find((s) => s.char === c && s.as === reading)?.said || asHiragana(reading);
        out.push(line('review-sense', tx(`${c} は「${here}」`, `${c} is read ${here}`)));
        if (host.word(place)?.m?.[0]) out.push(line('review-sense', host.word(place).m[0]));
      } else {
        out.push(front(c, ''), line('review-sense', rec.m));
        for (const w of engine.map.places(node).slice(0, 2)) out.push(line('gloss', `${w}（${said(w)}） ${host.word(w)?.m?.[0] || ''}`));
      }
      return out;
    }
    const rec = host.word(id);
    out.push(front(id, '', rec.r));
    if (rec.r && rec.r !== id) out.push(el('div', 'review-reading', rec.r));
    const sounds = engine.map.soundsIn(id);
    if (sounds?.length > 1) out.push(line('gloss', sounds.map((s) => `${s.char} ${s.said}`).join('　')));
    for (const m of rec.m.slice(0, 3)) out.push(line('review-sense', m));
    return out;
  }
  function sentenceOf(node, place) {
    if (!/^line\d$/u.test(place) || kindOf(node) === 'kanji') return null;
    return engine.sentences(itemOf(node))[Number(place.slice(4)) - 1] || null;
  }

  function render(main) {
    if (!run) return;
    const box = el('section', 'cause-room');
    box.dataset.japaneseLookup = 'off';
    box.dataset.phase = run.phase;
    main.append(box);
    if (run.phase === 'end') return renderEnd(box);
    const { step } = run;
    box.append(line('card-kind', purpose(step)));
    const face = el('div', 'review-face');
    box.append(face);
    if (run.phase === 'teach') {
      if (!run.shown) {
        const q = kindOf(step.node) === 'kanji' && itemOf(step.node).includes('=') ? { face: run.place, mark: itemOf(step.node).split('=')[0] } : { face: itemOf(step.node).split('=')[0], mark: kindOf(step.node) === 'kanji' ? itemOf(step.node) : '' };
        face.append(front(q.face, q.mark), line('gloss', tx('まず自分で言ってみて。それから答えを見る。', 'Say it to yourself first. Then look.')));
        box.append(host.button('答えを見る', 'Show me', () => { run.shown = true; draw('cause-ask'); }, 'cause-show'));
        return;
      }
      if (step.method === 'words') {
        const [c, reading] = itemOf(step.node).split('=');
        face.append(line('review-sense', tx(`${c} を「${asHiragana(reading)}」と読むことば`, `Words where ${c} is read ${asHiragana(reading)}`)));
        for (const w of [...new Set([run.place, ...engine.map.places(step.node)])].slice(0, 3)) {
          face.append(front(w, c, said(w)), el('div', 'review-reading', said(w)), line('gloss', host.word(w)?.m?.[0] || ''));
        }
      } else face.append(...facts(step.node, run.place));
      box.append(host.button('聞いてみて', 'Now ask me', () => { ask(); draw('cause-prompt'); }, 'cause-ask'));
      return;
    }
    const q = run.question;
    const sentence = sentenceOf(step.node, run.place);
    if (sentence) {
      const at = sentence.ja.indexOf(q.face);
      const text = el('p', 'cause-sentence');
      const word = document.createElement('b');
      word.className = 'cause-mark';
      word.textContent = q.face;
      text.append(sentence.ja.slice(0, at), word, sentence.ja.slice(at + q.face.length));
      face.append(text);
      if (run.picked && sentence.en) face.append(line('gloss', sentence.en));
    } else face.append(front(q.face, q.mark, run.picked && kindOf(step.node) !== 'kanji' ? said(q.face) : ''));
    const what = el('h2', 'cause-prompt', prompt(step.node, q));
    what.id = 'cause-prompt';
    what.tabIndex = -1;
    box.append(what);
    const list = el('div', 'lesson-options');
    for (const option of q.options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lesson-option';
      b.textContent = option;
      if (run.picked) {
        b.disabled = true;
        if (option === q.right) b.classList.add('right');
        else if (option === run.picked) b.classList.add('wrong');
      } else b.addEventListener('click', () => answer(option));
      list.append(b);
    }
    box.append(list);
    if (run.picked) {
      const next = host.button('つぎへ', 'Next', goOn, 'cause-next');
      next.disabled = run.saving;
      box.append(next);
    }
  }
  function renderEnd(box) {
    const title = el('h1', 'view-title', tx('ここまで', 'That’s it for now'));
    title.id = 'cause-title';
    title.tabIndex = -1;
    box.append(title);
    const taught = run.results.filter((r) => r.taught);
    if (taught.length) box.append(line('gloss', tx('覚えたものは、別の日に、ちがう場面でもう一度出ます。', 'What you learned comes back on another day, somewhere new.')));
    const list = el('div', 'lesson-enroll');
    // one line for each thing met, however many ways it was asked: right when every last answer about it was right
    const met = new Map();
    for (const r of run.results) {
      const [id] = itemOf(r.node).split('=');
      const seen = met.get(id);
      met.set(id, { ...(abilityOf(r.node) === 'reading' ? r : seen || r), ok: r.ok && seen?.ok !== false });
    }
    for (const { node, ok, place } of met.values()) {
      const [id, reading] = itemOf(node).split('=');
      const row = el('div', 'lesson-enroll-row');
      row.append(el('span', `lesson-enroll-mark${ok ? ' right' : ' wrong'}`, ok ? '○' : '×'), el('span', 'lesson-enroll-word', id));
      const more = reading ? `${asHiragana(reading)} · ${place}` : kindOf(node) === 'kanji' ? engine.data.kanji[id]?.m : [said(id), host.word(id)?.m?.[0]].filter((x) => x && x !== id).join(' · ');
      row.append(el('span', 'cause-fact', more || ''));
      list.append(row);
    }
    if (run.results.length) box.append(list);
    if (run.steps >= SITTING && decide()) box.append(host.button('もう少し', 'A few more', begin, 'cause-more'));
    box.append(host.button('レッスン一覧へ', 'Back to lessons', () => { run = null; host.leave(); }, 'cause-done'));
  }

  return Object.freeze({ causes, standing, door, begin, render, active: () => {
    // another learner's record is open now: this sitting was not theirs
    if (run && run.epoch !== host.epoch()) run = null;
    return !!run;
  }, stop: () => { run = null; } });
}
