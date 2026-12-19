import { normalizeReadingKey } from './lexical-relations.mjs';

const text = value => typeof value === 'string' && value.trim() !== '';
const termKey = value => text(value) ? value.normalize('NFKC').trim() : '';
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const safely = read => { try { return read(); } catch { return null; } };
const only = rows => rows.length === 1 ? rows[0] : null;

function sequence(...rows) {
  let seq = null;
  for (const row of rows) {
    for (const value of [row.entrySeq, row.seq]) {
      if (value == null || value === '') continue;
      if ((!text(value) && !Number.isSafeInteger(value)) || (seq !== null && seq !== String(value))) {
        throw Error('word-sequence-mismatch');
      }
      seq = String(value);
    }
  }
  return seq;
}

// A value witness, never a reference to mutable tokens. It stays with the Reader frame.
export function pinnedSourceKey(input) {
  return safely(() => {
    const { node, row, sentence, reading, passageId } = input;
    const { p, index, start, end, quote } = sentence;
    if (!text(passageId) || p.id !== passageId || !Array.isArray(p.tokens) ||
        node.t !== 'word' || row.t !== 'word' || !text(node.id) || row.id !== node.id ||
        node.from.passage !== passageId || row.ctx.p !== passageId ||
        node.from.index !== index || row.ctx.i !== index || ![start, index, end].every(Number.isSafeInteger) ||
        start < 0 || index < start || index >= end || end > p.tokens.length || !text(quote)) return null;
    const token = p.tokens[index], kana = normalizeReadingKey(reading);
    if (!kana || (token.b || token.s) !== node.id || normalizeReadingKey(token.r) !== kana) return null;
    for (const r of [node.reading, row.cueReading, row.reading]) {
      if (r != null && r !== '' && normalizeReadingKey(r) !== kana) return null;
    }
    let line = '';
    for (let i = start; i < end; i++) {
      if (typeof p.tokens[i].s !== 'string') return null;
      line += p.tokens[i].s;
    }
    if (!text(token.s) || line !== quote) return null;
    return JSON.stringify([passageId, index, start, end, quote, node.id, token.s, token.b, token.r, kana,
      sequence(node, row, token, input), node.seq, token.seq, row.entrySeq, row.cueReading, row.ctx.scope]);
  });
}

function isPinned(intent, key) {
  return Array.isArray(intent.pinnedTaskKeys) && intent.pinnedTaskKeys.filter(k => k === key).length === 1 &&
    Array.isArray(intent.excludedTaskKeys) && !intent.excludedTaskKeys.includes(key) &&
    (intent.skippedTaskKeys === undefined || (Array.isArray(intent.skippedTaskKeys) && !intent.skippedTaskKeys.includes(key))) &&
    (intent.taskStates === undefined || (intent.taskStates[key]?.state === 'pinned' && !intent.taskStates[key].satisfiedByFsrs));
}

function matches(entry, target) {
  return entry?.contractId === 'vocabulary.read.v1' && text(entry.noteGuid) && text(entry.passageId) &&
    entry.taskKey === target.taskKey && entry.taskKey === JSON.stringify([entry.noteGuid, entry.contractId, entry.passageId]) &&
    termKey(entry.term) === termKey(target.term) && normalizeReadingKey(entry.reading) === normalizeReadingKey(target.reading) &&
    entry.contentRevision === target.contentRevision && entry.module === target.module &&
    entry.player?.deckId === target.deckId && entry.player.cardId === entry.passageId && text(entry.player.wordId) &&
    entry.contentReady === true && !entry.manual && !entry.suspended && !entry.skipped && !entry.known;
}

// Uniqueness and identity must hold even before a permit puts the word in a queue.
function candidate(target, backend, catalog, intent, initialModule) {
  const { taskKey, term, reading, deckId, contentRevision } = target;
  const word = termKey(term), kana = normalizeReadingKey(reading);
  if (!text(taskKey) || !word || !kana || !text(contentRevision) || !/^[a-f0-9]{64}$/.test(contentRevision) ||
      !text(deckId) || !text(initialModule) || target.module !== initialModule ||
      !isPinned(intent, taskKey)) return null;
  const unique = entries => Array.isArray(entries) && only(entries.filter(e => e.taskKey === taskKey ||
    (e.contractId === 'vocabulary.read.v1' && termKey(e.term) === word && normalizeReadingKey(e.reading) === kana)));
  const canonical = unique(catalog), live = unique(backend.catalogEntries());
  if (!matches(canonical, target) || !matches(live, target) || live.player.wordId !== canonical.player.wordId) return null;
  const projection = backend.readProjection(), task = projection.tasks[taskKey];
  if (!record(projection.tasks) || !record(task) || task.taskKey !== taskKey || task.module !== initialModule ||
      task.contentRevision !== contentRevision || (task.head !== null && !text(task.head)) ||
      task.card !== null || task.suspended || task.known || task.skipped || task.manual || !record(projection.introductions) ||
      projection.introductions[taskKey] != null) return null;
  for (const field of ['noteGuid', 'contractId', 'passageId']) {
    if (field in task && task[field] !== canonical[field]) return null;
  }
  return { task, projection, wordId: canonical.player.wordId, seq: sequence(target, canonical, live) };
}

// A missing key in both queues is distinct from a duplicate, a mismatch or a partial admission.
function checkQueues(target, backend, checked) {
  if (!checked) return null;
  const byKey = entries => Array.isArray(entries) && entries.filter(e => e.taskKey === target.taskKey);
  const scoped = byKey(backend.queue({ module: target.module })), all = byKey(backend.queue());
  if (!scoped || !all) return null;
  if (!scoped.length && !all.length) return checked;
  const entry = only(scoped), ordinary = only(all);
  if (![entry, ordinary].every(e => matches(e, target) && e.player.wordId === checked.wordId)) return null;
  sequence(checked, entry, ordinary);
  return { ...checked, entry };
}

function admission(target, backend, catalog, intent, initialModule) {
  const result = checkQueues(target, backend, candidate(target, backend, catalog, intent, initialModule));
  return result?.entry ? result : null;
}

function canRequest(adapter, platform) {
  return adapter.platform === platform && platform?.storageKind === 'bunki-shared' &&
    platform.isOnline() === true && platform.isPaired() === true && platform.canRequestNewCards() === true &&
    typeof platform.requestNewCards === 'function' && typeof adapter.backend.refresh === 'function';
}

// Mirror the replica's new-card filters. A grant may fill the last place in today's budget.
function permitState(adapter, { task, projection }) {
  const { permits, permitGrants, settings, reviews, tasks } = projection;
  const at = adapter.now(), { startsAt, endsAt, limit } = adapter.backend.todayAllowance();
  if (![at, startsAt, endsAt].every(Number.isFinite) || at < startsAt || at >= endsAt ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 200 || !record(permits) || !Array.isArray(permitGrants) ||
      !record(settings.topicsOff) || !Array.isArray(reviews) || !text(task.lexicalKey) ||
      (task.group !== null && !text(task.group))) return null;
  const off = settings.topicsOff[task.module] ?? [];
  if (!Array.isArray(off) || off.includes(task.group) || reviews.some(r => !r.undoneAt &&
      r.at >= startsAt && r.at < endsAt && r.taskKey !== task.taskKey && tasks[r.taskKey].lexicalKey === task.lexicalKey)) return null;
  let allocated = 0;
  for (const grant of permitGrants) {
    if (!Number.isSafeInteger(grant.count) || grant.count < 1 || !Number.isFinite(grant.startsAt) ||
        !Number.isFinite(grant.endsAt) || grant.startsAt >= grant.endsAt) return null;
    if (grant.startsAt < endsAt && grant.endsAt > startsAt) allocated += grant.count;
  }
  if (allocated > limit) return null;
  const held = Object.values(permits).some(p => p.install === adapter.identity.installation && !p.usedBy &&
    Number.isFinite(p.startsAt) && Number.isFinite(p.endsAt) && p.startsAt <= at && at < p.endsAt);
  return held ? 'held' : allocated < limit ? 'requestable' : null;
}

function scored(attempt, task) {
  return record(attempt) && text(attempt.id) && attempt.taskKey === task.taskKey && attempt.mode === 'scored' &&
    attempt.module === task.module && attempt.contentRevision === task.contentRevision && attempt.parent === task.head &&
    attempt.learnAhead === false && attempt.session == null && Number.isSafeInteger(attempt.base) &&
    attempt.base >= 0 && record(attempt.hesitation);
}

// The engine keeps whichever card stood last. Its record (savePendingAttempt) does not say whether the learner opened
// that front or it moved up after a grade, so a clean, ordinary scored front yields only to the learner's own second
// press. Any other record of another card is never replaced: its answer shown, a lookup bound to the attempt, practice,
// a step ahead, a card that has moved on since, a field missing, a time or a place in the record that is yet to come.
function otherCard(raw, taskKey, backend, at) {
  return safely(() => {
    const saved = JSON.parse(raw), { attempt } = saved, { captures, tasks, appliedSeq } = backend.readProjection();
    if (saved.v !== 1 || !text(saved.taskKey) || saved.taskKey === taskKey || attempt.taskKey !== saved.taskKey) return null;
    const clean = saved.revealed === false && saved.thinkMs === null && saved.practice === false && saved.learnAhead === false &&
      Number.isSafeInteger(saved.savedAt) && saved.savedAt <= at && scored(attempt, tasks[saved.taskKey]) &&
      attempt.base <= appliedSeq && captures.every(c => c.attemptId !== attempt.id);
    return clean ? 'front' : 'begun';
  });
}
// A word given on one button covers one press on that button, in that visit, for that learner and that exact front.
const LEAVE_MS = 15000;
const told = new WeakMap();
function agreedToLeave(invoker, terms) {
  const last = told.get(invoker), at = Date.now();
  told.delete(invoker);
  if (last && at - last.at >= 0 && at - last.at < LEAVE_MS && last.terms.every((value, i) => value === terms[i])) return true;
  told.set(invoker, { at, terms });
  return false;
}
const free = (raw, taskKey, backend, at) => raw === null || raw === '' || otherCard(raw, taskKey, backend, at) === 'front';
const heldCard = (invoker, { learner, installation }) => invoker.ownerDocument.defaultView.localStorage.getItem(
  `bunki-shared-study:appearance:nihongo.pregrade-attempt.v1:${learner}:${installation}`);

// The app owns the slot. Only a free slot or its own restorable scored attempt is safe to open.
function pendingId({ backend, preferences, now, pinnedStudy }, { task, projection }) {
  const learner = backend.learner || backend.status?.().learner;
  const install = backend.installation || backend.status?.().installation;
  if (!text(learner) || !text(install)) return false;
  const raw = preferences.getItem(`nihongo.pregrade-attempt.v1:${learner}:${install}`);
  if (free(raw, task.taskKey, backend, now())) return null;
  if (typeof raw !== 'string') return false;
  const saved = JSON.parse(raw), a = saved.attempt;
  if (saved.v !== 1 || saved.taskKey !== task.taskKey || saved.practice !== false || saved.learnAhead !== false ||
      typeof saved.revealed !== 'boolean' || (saved.thinkMs !== null &&
        (!saved.revealed || !Number.isFinite(saved.thinkMs) || saved.thinkMs < 0)) ||
      !Number.isSafeInteger(saved.savedAt) || !scored(a, task) || a.base > projection.appliedSeq) return false;
  const at = now(), { startsAt, endsAt } = backend.todayAllowance();
  if (![at, startsAt, endsAt].every(Number.isFinite) || saved.savedAt < startsAt ||
      saved.savedAt >= endsAt || saved.savedAt > at || at >= endsAt) return false;
  if (pinnedStudy.isCurrent() !== true) return false;
  const { id, base } = a;
  const restored = backend.restoreAttempt(a, { practice: false, learnAhead: false, taskKey: task.taskKey, session: null });
  return scored(restored, task) && restored.id === id && restored.base === base ? id : false;
}

export function startPinnedStudy(options) {
  return safely(() => {
    const { pinnedStudy, backend, catalog, intent, initialModule, app } = options;
    if (typeof app.showTask !== 'function' || typeof options.now !== 'function' || pinnedStudy.isCurrent() !== true) return false;
    const fresh = state => ['today', 'home'].includes(state.screen) && !state.busy && state.current === null &&
      !state.pendingIntent && !state.practiceOnceOpen && (state.module == null || state.module === initialModule);
    if (!fresh(app.read())) return false;
    const admitted = admission(pinnedStudy, backend, catalog, intent, initialModule);
    if (!admitted) return false;
    const { entry, task } = admitted;
    const id = pendingId(options, admitted);
    if (id === false || !fresh(app.read()) || pinnedStudy.isCurrent() !== true) return false;
    app.showTask(entry, false, false, null);
    const { screen, current } = app.read();
    return screen === 'study' && current?.entry === entry && !current.committed && !current.stale && matches(current.entry, pinnedStudy) &&
      scored(current.attempt, task) && (id === null ? !current.revealed : current.attempt.id === id);
  }) === true;
}

export function validPinnedReturn(frame) {
  return safely(() => !Object.hasOwn(frame, 'pinnedReturn') || frame.pinnedReturn()) === true;
}

// The journal can repaint before requestNewCards resolves, and openDeck can defer
// depart to a view transition. Hold this one button until departure or failure.
async function requestStudy({ deps, invoker, adapter, platform, target, held, live, read, open }) {
  const { sheet, node } = deps, { backend } = adapter;
  const label = invoker.textContent, deadline = Date.now() + 8000;
  let finished = false, cancelled = false, timer;
  const guard = Object.freeze(candidate => candidate === node && !finished && invoker.bunkiPinnedVisit === guard &&
    safely(() => live() && isPinned(adapter.intentJournal.readProjection(), target.taskKey)) === true);
  const finish = (reason = 'failed') => {
    if (finished || (cancelled && reason !== 'cancelled')) return;
    finished = true;
    clearTimeout(timer);
    sheet.removeEventListener?.('click', cancel, true);
    if (invoker.bunkiPinnedVisit !== guard) return;
    delete invoker.bunkiPinnedVisit;
    invoker.removeAttribute('aria-busy');
    invoker.textContent = label;
    if (reason === 'departed' || !safely(live)) return;
    deps.settled?.();
    if (reason === 'failed') deps.unavailable();
  };
  const cancel = event => {
    const button = event.target?.closest?.('button');
    if (finished || cancelled || !button || button === invoker || invoker.contains?.(event.target)) return;
    // Keep both synchronous paints behind the guard while the other handler runs.
    cancelled = true;
    queueMicrotask(() => finish('cancelled'));
  };
  const current = () => {
    if (cancelled || Date.now() >= deadline || !guard(node) || !canRequest(adapter, platform)) return null;
    return heldCard(invoker, adapter.identity) === held && free(held, target.taskKey, backend, adapter.now()) && read();
  };
  const ready = () => {
    const result = checkQueues(target, backend, current());
    return result?.entry && permitState(adapter, result) === 'held';
  };
  try {
    Object.defineProperty(invoker, 'bunkiPinnedVisit', { value: guard, configurable: true });
    invoker.setAttribute('aria-busy', 'true');
    invoker.textContent = label + '…';
    sheet.addEventListener?.('click', cancel, true);
    timer = setTimeout(finish, 8000);
    const before = checkQueues(target, backend, current());
    if (!before || before.entry || permitState(adapter, before) !== 'requestable') return finish();
    const reply = await platform.requestNewCards();
    if (!record(reply) || reply.state !== 'up-to-date' || reply.error !== null || reply.catchUp != null || !current()) return finish();
    await backend.refresh();
    if (!ready()) return finish();
    await open(ready, finish);
  } catch { finish(); }
}

// Only the parent knows the article, sheet, invoker and record owner. Back checks
// these independently of admission, since a real review may have consumed the pin.
export function readerPinnedAction(deps) {
  return safely(() => {
    const { S, node, sheet, reading, entrySeq, taskKey, bridge } = deps;
    if (S.view !== 'reader' || S.stack.at(-1) !== node || !bridge.adapter || !taskKey) return null;
    const { adapter, intentJournal } = bridge;
    const { backend, catalog, identity, platform } = adapter;
    const { learner, installation, environment } = identity;
    const bound = () => deps.sharedStudyActive() && deps.getCorridorStudyBridge() === bridge &&
      deps.currentAdapter() === adapter && bridge.adapter === adapter && adapter.backend === backend &&
      bridge.intentJournal === intentJournal && adapter.intentJournal === intentJournal &&
      adapter.catalog === catalog && adapter.identity === identity && text(learner) && text(installation) &&
      learner === identity.learner && installation === identity.installation && environment === identity.environment &&
      learner === backend.learner && installation === backend.installation;
    if (!bound() || !isPinned(intentJournal.readProjection(), taskKey)) return null;
    const owner = deps.readerTicketOwner(), { passageId } = S;
    const source = frame => {
      if (frame.view !== 'reader' || frame.stack.at(-1) !== node || frame.passageId !== passageId ||
          S.passageId !== passageId || deps.readerTicketOwns(owner) !== true || deps.wordCaptureState(node) !== 'taken') return null;
      const row = only(S.taken.filter(r => r.t === 'word' && r.id === node.id));
      const sentence = deps.teacherSentence(node);
      const key = pinnedSourceKey({ node, row, sentence, reading, entrySeq, passageId });
      return key && { key, seq: sequence({ entrySeq }, node, row, sentence.p.tokens[sentence.index]) };
    };
    const saved = source(S);
    if (!saved) return null;
    const entry = only(catalog.filter(e => e.taskKey === taskKey));
    if (!entry?.player || termKey(entry.term) !== termKey(node.id) ||
        normalizeReadingKey(entry.reading) !== normalizeReadingKey(reading)) return null;
    const target = Object.freeze({ taskKey, term: entry.term, reading: entry.reading, entrySeq: saved.seq,
      module: entry.module, deckId: entry.player.deckId, contentRevision: entry.contentRevision });
    const sameWord = () => bound() && source(S)?.key === saved.key && (!node.targetTaskKey || node.targetTaskKey === taskKey) &&
      deps.isSharedDeck(target.deckId) && deps.moduleForSharedDeck(target.deckId) === target.module;
    const inspect = () => sameWord() && candidate(target, backend, catalog, intentJournal.readProjection(), target.module);
    const first = checkQueues(target, backend, inspect());
    if (!first || (!first.entry && (!canRequest(adapter, platform) || permitState(adapter, first) !== 'requestable'))) return null;
    const { wordId, seq, task: { head, group, lexicalKey } } = first;
    return click => safely(() => {
      // Prebuilt pages use a temporary stack. Capture the live visit only when the button is pressed.
      const { stack, wordEntrySerial, navigationDepartures } = S;
      const { invoker } = click, doc = invoker.ownerDocument, path = stack.slice();
      const connected = () => S.stack === stack && S.wordEntrySerial === wordEntrySerial && S.navigationDepartures === navigationDepartures &&
        stack.length === path.length && path.every((item, i) => stack[i] === item) && invoker.isConnected && sheet.contains(invoker) &&
        invoker.ownerDocument === doc && sheet.ownerDocument === doc && (!doc?.getElementById || doc.getElementById('word-study-pinned') === invoker);
      if (click.taskKey !== taskKey || Object.hasOwn(invoker, 'bunkiPinnedVisit') || !connected()) return;
      let home;
      const canReturn = () => S.navigationReturns.at(-1) === home && home.stack === stack && home.destination === 'deckplay' &&
        S.view === 'deckplay' && S.deckPlay === target.deckId && source(home)?.key === saved.key;
      // The unfinished card as it stood at the press. Another tab may open one while this visit is on its way.
      // Once opened, the slot holds this word's own card: a frame drawn again finds its visit still current.
      const held = safely(() => heldCard(invoker, identity));
      const undisturbed = () => {
        const raw = heldCard(invoker, identity);
        return raw === held || JSON.parse(raw).taskKey === taskKey;
      };
      const isCurrent = mounted => safely(() => mounted === adapter && bound() && canReturn() &&
        undisturbed() && isPinned(intentJournal.readProjection(), taskKey));
      const open = (ready, finish) => {
        const depart = id => {
          if (home) return false;
          const ok = safely(() => {
            if (id !== target.deckId || !ready()) return false;
            deps.keepNavigationReturn('deckplay', invoker);
            home = S.navigationReturns.at(-1);
            Object.defineProperty(home, 'pinnedReturn', { value: canReturn });
            return true;
          }) === true;
          finish?.(ok ? 'departed' : 'failed');
          return ok;
        };
        return deps.openDeck(target.deckId, { pinnedStudy: Object.freeze({ ...target, depart, isCurrent }) });
      };
      const read = () => {
        const value = inspect();
        return value && value.wordId === wordId && value.seq === seq && value.task.head === head &&
          value.task.group === group && value.task.lexicalKey === lexicalKey && value;
      };
      const live = () => connected() && adapter.platform === platform && sameWord();
      if (!live()) return;
      const other = otherCard(held, taskKey, backend, adapter.now());
      if (other === 'begun') return deps.unavailable('card-begun');
      if (other === 'front' && !agreedToLeave(invoker, [taskKey, held, adapter, backend.learner, backend.installation,
        stack, node, wordEntrySerial, navigationDepartures])) return deps.unavailable('card-waiting');
      const eligible = () => safely(() => checkQueues(target, backend, read()));
      const now = eligible();
      if (now?.entry) {
        open(() => {
          if (!connected()) return false;
          if (eligible()?.entry) return true;
          deps.unavailable();
          return false;
        });
      } else if (!first.entry) {
        void requestStudy({ deps, invoker, adapter, platform, target, held, live, read, open });
      } else deps.unavailable();
    });
  });
}
