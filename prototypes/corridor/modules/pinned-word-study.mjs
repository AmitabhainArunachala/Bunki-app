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
    // A resegmentation can move a different occurrence into the same token
    // position without changing any of the fields below. Compare locations
    // in the original text as well, without moving the learner's anchor.
    let article = '', offset = 0, inQuote = 0;
    for (let i = 0; i < p.tokens.length; i++) {
      const s = p.tokens[i].s;
      if (typeof s !== 'string') return null;
      if (i < start) offset += s.length;
      else if (i < index) inQuote += s.length;
      article += s;
    }
    let occurrence = 0, count = 0;
    for (let i = article.indexOf(quote); i !== -1; i = article.indexOf(quote, i + 1)) {
      count++;
      if (i === offset) occurrence = count;
    }
    if (!occurrence) return null;
    // A context can be deliberately moved from the original Keep. Bind both
    // coordinates and the save time so a later Keep cannot inherit this visit.
    const from = row.from;
    if ((from != null && (!record(from) || !text(from.passage) || !Number.isSafeInteger(from.index) || from.index < 0)) ||
        (row.ts != null && !Number.isFinite(row.ts)) || !['sent', 'para'].includes(row.ctx.scope)) return null;
    // A contextual sense can contradict an explicit entry. Check its claims
    // without promoting a core answer to a dictionary selection or task ID.
    const named = [node, row, token].map(item => item.sense).filter(sense => sense != null);
    if (named.some(sense => !record(sense) || !/^[1-9]\d*$/.test(String(sense.seq)) ||
        !Number.isSafeInteger(sense.k) || sense.k < 0 || sense.k !== named[0].k)) return null;
    const senses = [node, row, token].map(item => [item.sense?.seq, item.sense?.k]);
    return JSON.stringify([passageId, index, start, end, quote, node.id, token.s, token.b, token.r, kana,
      sequence(node, row, token, input, ...named), node.seq, token.seq, row.entrySeq, row.cueReading, row.ctx.scope,
      offset, inQuote, occurrence, count, senses, node.reading, row.reading, row.ts, from?.passage, from?.index,
      row.sourceContextRef, row.by, node.entrySeq, row.seq, token.entrySeq]);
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
  const projection = backend.readProjection(), task = currentTask(target, canonical, projection);
  return task && { task, projection, wordId: canonical.player.wordId, seq: sequence(target, canonical, live) };
}

function currentTask({ taskKey, module, contentRevision }, canonical, projection) {
  const task = projection.tasks[taskKey];
  if (!record(projection.tasks) || !record(task) || task.taskKey !== taskKey || task.module !== module ||
      task.contentRevision !== contentRevision || (task.head !== null && !text(task.head)) ||
      task.card !== null || task.suspended || task.known || task.skipped || task.manual || !record(projection.introductions) ||
      projection.introductions[taskKey] != null) return null;
  for (const field of ['noteGuid', 'contractId', 'passageId']) {
    if (field in task && task[field] !== canonical[field]) return null;
  }
  return task;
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
    const saved = JSON.parse(raw), { attempt } = saved, { captures, tasks, appliedSeq, attempts } = backend.readProjection();
    if (saved.v !== 1 || !text(saved.taskKey) || saved.taskKey === taskKey || attempt.taskKey !== saved.taskKey) return null;
    const { startsAt, endsAt } = backend.todayAllowance();
    const consumed = Object.keys(attempts ?? {}).some(key =>
      key.includes('|') && key.slice(key.indexOf('|') + 1) === attempt.id);
    const clean = saved.revealed === false && saved.thinkMs === null && saved.practice === false && saved.learnAhead === false &&
      !consumed && saved.session == null && saved.heldQuestion === undefined &&
      [at, startsAt, endsAt].every(Number.isFinite) && startsAt <= saved.savedAt && at < endsAt &&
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
const keyOf = (learner, installation) => `nihongo.pregrade-attempt.v1:${learner}:${installation}`;
// Only a successful Storage read can witness an empty slot. The native
// shell owns its window's session record, not the web appearance store.
function slotRaw(storage, key) {
  const raw = storage.getItem(key);
  if (raw !== null && typeof raw !== 'string') throw Error('unreadable-pending-slot');
  return raw ?? '';
}
function heldCard(invoker, { learner, installation }) {
  const view = invoker.ownerDocument.defaultView;
  const native = view.nihongoAppearancePreferences != null;
  const key = keyOf(learner, installation);
  const raw = native ? slotRaw(view.sessionStorage, key) : slotRaw(view.localStorage, 'bunki-shared-study:appearance:' + key);
  return { key, raw, native };
}
const sameSlot = (a, b) => !!a && !!b && a.key === b.key && a.raw === b.raw && a.native === b.native;

// The app owns the slot. Only a free slot or its own restorable scored attempt is safe to open.
function pendingChoice(backend, { task, projection }, raw, at) {
  if (free(raw, task.taskKey, backend, at)) return null;
  if (typeof raw !== 'string') return false;
  const saved = JSON.parse(raw), a = saved.attempt;
  if (saved.v !== 1 || saved.taskKey !== task.taskKey || saved.session != null || saved.practice !== false || saved.learnAhead !== false ||
      typeof saved.revealed !== 'boolean' || (saved.thinkMs !== null &&
        (!saved.revealed || !Number.isFinite(saved.thinkMs) || saved.thinkMs < 0)) ||
      !Number.isSafeInteger(saved.savedAt) || !scored(a, task) || a.base > projection.appliedSeq) return false;
  const { startsAt, endsAt } = backend.todayAllowance();
  if (![at, startsAt, endsAt].every(Number.isFinite) || saved.savedAt < startsAt ||
      saved.savedAt >= endsAt || saved.savedAt > at || at >= endsAt) return false;
  return saved;
}

// A reported start is not a receipt. Read the precise persisted attempt
// after the synchronous player call, including its side and time.
function confirmed(raw, current, task, previous) {
  const saved = JSON.parse(raw);
  return saved?.v === 1 && saved.taskKey === task.taskKey && saved.practice === false &&
    saved.learnAhead === false && scored(saved.attempt, task) && saved.attempt.id === current.attempt.id &&
    JSON.stringify(saved.attempt) === JSON.stringify(current.attempt) && saved.revealed === current.revealed &&
    Number.isSafeInteger(saved.savedAt) && (saved.revealed ? saved.thinkMs ?? 0 : saved.thinkMs) === current.thinkMs &&
    (previous ? previous.attempt.id === current.attempt.id : !current.revealed && saved.thinkMs === null);
}

export function startPinnedStudy(options) {
  return safely(() => {
    const { pinnedStudy, backend, catalog, intent, initialModule, app } = options;
    // A cached older player ignores the ownership callbacks. Decline it
    // before a restore, snapshot, render or write can occur.
    if (Object.getOwnPropertyDescriptor(app, 'pinnedRequestVersion')?.value !== 1 ||
        pinnedStudy.pinnedRequestVersion !== 1 || typeof app.showTask !== 'function' ||
        typeof options.now !== 'function' || pinnedStudy.isCurrent() !== true) return false;
    const fresh = state => ['today', 'home'].includes(state.screen) && !state.busy && state.current === null &&
      !state.pendingIntent && !state.practiceOnceOpen && (state.module == null || state.module === initialModule);
    if (!fresh(app.read())) return false;
    const admitted = admission(pinnedStudy, backend, catalog, intent, initialModule);
    if (!admitted) return false;
    const { entry, task } = admitted;
    const learner = backend.learner || backend.status?.().learner;
    const install = backend.installation || backend.status?.().installation;
    if (!text(learner) || !text(install)) return false;
    const key = keyOf(learner, install), raw = slotRaw(options.preferences, key);
    const offered = { key, raw, native: options.nativePending === true };
    const at = options.now();
    if (!Number.isFinite(at) || pinnedStudy.isCurrent(offered) !== true) return false;
    const previous = pendingChoice(backend, admitted, raw, at);
    if (previous === false) return false;
    if (previous) {
      const a = previous.attempt, { id, base } = a;
      const restored = backend.restoreAttempt(a, { practice: false, learnAhead: false, taskKey: task.taskKey, session: null });
      if (!scored(restored, task) || restored.id !== id || restored.base !== base) return false;
    }
    if (!fresh(app.read()) || pinnedStudy.isCurrent(offered) !== true) return false;
    // Only NT owns persistence. Its approval expires with this one call.
    let entering = true, approved;
    const authorize = () => {
      if (!entering || pinnedStudy.isCurrent() !== true) return false;
      // The player's last call is after its verified save, or immediately
      // before restoring a held side. Retain only that exact envelope.
      approved = slotRaw(options.preferences, key);
      return true;
    };
    try {
      app.showTask(entry, false, false, null, {
        expectedSlot: { key, raw }, pendingAt: previous ? at : null,
        isCurrent: authorize,
        ownsFrame: () => pinnedStudy.isCurrent() === true,
      });
    } finally { entering = false; }
    const { screen, current } = app.read();
    if (screen !== 'study' || current?.entry !== entry || current.committed || current.stale ||
        !matches(current.entry, pinnedStudy) || !scored(current.attempt, task)) return false;
    const after = slotRaw(options.preferences, key);
    return after === approved && (!previous || after === raw) && confirmed(after, current, task, previous) &&
      pinnedStudy.isCurrent() === true && after === slotRaw(options.preferences, key);
  }) === true;
}

export function validPinnedReturn(frame) {
  return safely(() => !Object.hasOwn(frame, 'pinnedReturn') || frame.pinnedReturn()) === true;
}

// The journal can repaint before requestNewCards resolves, and openDeck can defer
// depart to a view transition. Hold this one button until departure or failure.
async function requestStudy({ deps, invoker, adapter, platform, target, held, live, read, open, admitted }) {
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
    if (cancelled || Date.now() >= deadline || !guard(node) || (!admitted && !canRequest(adapter, platform))) return null;
    if (!sameSlot(heldCard(invoker, adapter.identity), held)) return null;
    return (admitted || free(held.raw, target.taskKey, backend, adapter.now())) && read();
  };
  const ready = () => {
    const result = checkQueues(target, backend, current());
    return !!result?.entry && (admitted || permitState(adapter, result) === 'held') &&
      pendingChoice(backend, result, held.raw, adapter.now()) !== false &&
      live() && sameSlot(heldCard(invoker, adapter.identity), held);
  };
  try {
    Object.defineProperty(invoker, 'bunkiPinnedVisit', { value: guard, configurable: true });
    invoker.setAttribute('aria-busy', 'true');
    invoker.textContent = label + '…';
    sheet.addEventListener?.('click', cancel, true);
    timer = setTimeout(finish, 8000);
    if (admitted) {
      if (!ready()) return finish();
      await open(ready, finish);
      return;
    }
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
      if (!held) return deps.unavailable();
      const undisturbed = offered => {
        const slot = heldCard(invoker, identity);
        if (sameSlot(slot, held) && other === 'front' &&
            otherCard(slot.raw, taskKey, backend, adapter.now()) !== 'front') return false;
        if (offered !== undefined) return sameSlot(offered, held) && sameSlot(slot, held);
        // After an approved start the newly written attempt replaces the
        // consented front. It must still be this task in this store.
        if (sameSlot(slot, held)) return true;
        if (slot.native !== held.native || slot.key !== held.key) return false;
        const saved = JSON.parse(slot.raw);
        return saved?.taskKey === taskKey && saved.attempt?.taskKey === taskKey;
      };
      const unchanged = value => value && value.wordId === wordId && value.seq === seq && value.task.head === head &&
        value.task.group === group && value.task.lexicalKey === lexicalKey && value;
      // Departure and admission each check both complete queues. Rendering,
      // scroll and reveal must not sort the catalog on every owner probe.
      const ownsTask = () => {
        if (!isPinned(intentJournal.readProjection(), taskKey) || !matches(entry, target)) return false;
        const projection = backend.readProjection(), task = currentTask(target, entry, projection);
        return !!task && !!unchanged({ task, wordId: entry.player.wordId, seq: sequence({ entrySeq: seq }, target, entry) }) &&
          permitState(adapter, { task, projection }) === 'held';
      };
      const isCurrent = (mounted, offered) => safely(() => mounted === adapter && bound() && adapter.platform === platform &&
        canReturn() && ownsTask() && undisturbed(offered));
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
        return deps.openDeck(target.deckId, { pinnedStudy: Object.freeze({ ...target, depart, isCurrent, pinnedRequestVersion: 1 }) });
      };
      const read = () => unchanged(inspect());
      const live = () => connected() && adapter.platform === platform && sameWord();
      if (!live()) return;
      const other = otherCard(held.raw, taskKey, backend, adapter.now());
      if (other === 'begun') return deps.unavailable('card-begun');
      if (other === 'front' && !agreedToLeave(invoker, [taskKey, held.key, held.native, held.raw, saved.key, adapter, backend.learner, backend.installation,
        stack, node, wordEntrySerial, navigationDepartures])) return deps.unavailable('card-waiting');
      const eligible = () => safely(() => checkQueues(target, backend, read()));
      const now = eligible();
      if (now?.entry || !first.entry) {
        void requestStudy({ deps, invoker, adapter, platform, target, held, live, read, open, admitted: !!now?.entry });
      } else deps.unavailable();
    });
  });
}
