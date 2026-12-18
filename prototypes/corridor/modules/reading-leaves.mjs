// Reading leaves: choose where to meet a word again, without storage or grading.
// Articles, the index, eligibility and evidence all come from the caller and stay in this call.
import { makeOccurrence, nextEncounter, resolveOccurrence } from './second-encounter.mjs';
import { findCandidates, libraryWitness, copyOriginal } from './encounter-library.mjs';
import { partnerHints, readPair } from './encounter-pairs.mjs';
import { automaticExampleLine } from './word-examples.mjs';

const MODES = new Set(['explore', 'after-attempt']);
const INTENTS = new Set(['fresh', 'compare', 'trace']);
const LEVELS = Object.freeze(['N5', 'N4', 'N3', 'N2', 'N1']);
const KINDS = Object.freeze(['seen', 'kept', 'recalled', 'confused']);
const IDENTITY = Object.freeze([
  'passage',
  'quote',
  'nth',
  'count',
  'offset',
  'surface',
  'word',
  'reading',
]);
const MAX_CHOICES = 6;

const isObject = (value) => typeof value === 'object' && value !== null;
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value : []);
const knownLevel = (value) => (LEVELS.includes(value) ? value : null);

// A deliberate comparison can still read the chosen original's peers at
// an easier rail setting. Use the same bound when reattesting on return.
const libraryLevel = (intent, source, learner) =>
  intent === 'compare' && LEVELS.indexOf(source) > LEVELS.indexOf(learner) ? source : learner;
const isAttempt = (kind) => kind === 'recalled' || kind === 'confused';
const sameIdentity = (a, b) => IDENTITY.every((field) => a?.[field] === b?.[field]);
const identityKey = (anchor) => JSON.stringify(IDENTITY.map((field) => anchor?.[field]));
const sameForm = (a, b) =>
  a.surface === b.surface && a.word === b.word && a.reading === b.reading;

// Only shape that leaves this call. Private fields on a caller's article are never copied.
function copyAnchor(anchor) {
  const { passage, quote, nth, count, offset, surface, word, reading, index } = anchor;
  return {
    passage,
    quote,
    nth,
    count,
    offset,
    surface,
    word,
    reading,
    index,
    level: knownLevel(anchor.level),
  };
}

// Same precedence as the encounter engine: latest attempt wins, otherwise strongest verb.
function strongest(events, key) {
  let best = null;
  for (const event of events) {
    if (identityKey(event.anchor) !== key) continue;
    if (best === null) {
      best = event;
      continue;
    }
    if (isAttempt(event.kind) && isAttempt(best.kind)) {
      if (event.at > best.at) best = event;
    } else if (KINDS.indexOf(event.kind) > KINDS.indexOf(best.kind)) {
      best = event;
    }
  }
  return best?.kind ?? null;
}

// An event counts only when its anchor still resolves against an article loaded in this call.
function verifiedEvents(raw, articles) {
  const events = [];
  for (const event of listOf(raw)) {
    if (
      !isObject(event) ||
      !KINDS.includes(event.kind) ||
      !Number.isFinite(event.at) ||
      event.at < 0 ||
      !isObject(event.anchor)
    ) {
      continue;
    }
    const article = articles.get(event.anchor.passage);
    if (article === undefined) continue;
    const index = resolveOccurrence(article, event.anchor);
    if (index === null) continue;
    const anchor = makeOccurrence(article, index);
    if (anchor !== null) events.push({ anchor: copyAnchor(anchor), kind: event.kind, at: event.at });
  }
  return events;
}

/** Where a word can be read again. [] whenever the source, consent, index or intent is not usable. */
export async function readingLeaves(options) {
  try {
    const {
      origin,
      mode,
      intent = 'fresh',
      eligible,
      loadArticle,
      loadIndex,
      signal,
      level,
      getEvidence,
    } = options ?? {};

    // The mode is decided first: a test-time or unread mode may not touch a loader.
    if (!MODES.has(mode) || !INTENTS.has(intent)) return [];
    if (typeof eligible !== 'function' || typeof loadArticle !== 'function') return [];
    if (!isObject(origin) || !isText(origin.passage)) return [];

    const aborted = () => {
      try {
        return signal?.aborted === true;
      } catch {
        return true;
      }
    };
    const allowed = (id) => {
      if (!isText(id)) return false;
      try {
        if (eligible(id) !== true) return false;
        return intent !== 'fresh' || id === originId || options.freshTarget === undefined ||
          options.freshTarget(id) === true;
      } catch {
        return false;
      }
    };
    const live = (ids) => !aborted() && [...ids].every(allowed);
    const originId = origin.passage;
    if (!live([originId])) return [];

    // One load per id, for this call only. A promise also covers a concurrent second ask.
    const articles = new Map();
    const pending = new Map();
    const load = (id) => {
      if (!isText(id)) return Promise.resolve(null);
      if (!pending.has(id)) {
        pending.set(
          id,
          (async () => {
            try {
              const article = await loadArticle(id, { signal });
              if (aborted() || !isObject(article) || article.id !== id) return null;
              articles.set(id, article);
              return article;
            } catch {
              return null;
            }
          })(),
        );
      }
      return pending.get(id);
    };

    const sourceArticle = await load(originId);
    if (!live([originId]) || !isObject(sourceArticle)) return [];
    const sourceIndex = resolveOccurrence(sourceArticle, origin);
    if (sourceIndex === null) return [];
    const primary = makeOccurrence(sourceArticle, sourceIndex);
    if (primary === null) return [];

    const learner = knownLevel(level) ?? knownLevel(primary.level);
    const levelFits = (anchor) => {
      if (learner === null) return true;
      const target = knownLevel(anchor.level);
      return target === null || LEVELS.indexOf(target) - LEVELS.indexOf(learner) <= 1;
    };
    const elsewhere = (anchor) =>
      anchor.passage !== originId && anchor.quote !== primary.quote && levelFits(anchor);

    // Authored notes lead, so an authored witness wins any identity tie with the library.
    const authored = [];
    for (const hint of listOf(partnerHints(primary, mode))) {
      if (!live([originId])) return [];
      const pair = await readPair(hint?.key, {
        origin: primary,
        mode,
        eligible: allowed,
        loadArticle: load,
        signal,
      });
      if (!live([originId])) return [];
      if (
        !isObject(pair) ||
        !isObject(pair.target) ||
        !isText(pair.target.passage) ||
        !isText(pair.key) ||
        !isText(pair.relation)
      ) {
        continue;
      }
      if (intent !== 'compare' && !elsewhere(pair.target)) continue;
      if (!live([originId, pair.target.passage])) continue;
      authored.push({
        anchor: pair.target,
        authored: true,
        key: pair.key,
        relation: pair.relation,
        title: Array.isArray(pair.title) ? [...pair.title] : null,
        note: Array.isArray(pair.note) ? [...pair.note] : null,
      });
    }

    let published = [];
    try {
      published = await findCandidates(primary, {
        loadIndex,
        loadArticle: load,
        eligible: allowed,
        level: libraryLevel(intent, primary.level, learner) ?? undefined,
        preferLevel: intent === 'compare' ? learner : undefined,
        limit: 4,
        signal,
      });
    } catch {
      published = [];
    }
    if (!live([originId])) return [];

    const library = [];
    for (const anchor of listOf(published)) {
      if (!isObject(anchor) || !isText(anchor.passage)) continue;
      if (intent !== 'compare' && !elsewhere(anchor)) continue;
      if (!live([originId, anchor.passage])) continue;
      const relation = sameForm(anchor, primary)
        ? 'repeat'
        : anchor.word === primary.word
          ? 'inflection'
          : null;
      if (relation === null) continue;
      library.push({ anchor, authored: false, key: null, relation, title: null, note: null });
    }

    const byIdentity = new Map();
    for (const choice of [...authored, ...library]) {
      const key = identityKey(choice.anchor);
      if (!byIdentity.has(key)) byIdentity.set(key, choice);
    }
    let candidates = [...byIdentity.values()].filter((choice) =>
      automaticExampleLine(choice.anchor.quote, '', choice.anchor.quote.slice(choice.anchor.offset + choice.anchor.surface.length)) && live([originId, choice.anchor.passage]),
    );
    if (candidates.length === 0) return [];

    // Optional evidence is asked for only after every article is loaded, before ordering.
    let raw = [];
    if (typeof getEvidence === 'function') {
      try {
        const loaded = [...articles.entries()]
          .filter(([id]) => live([originId, id]))
          .map(([, article]) => article);
        raw = await getEvidence({
          origin: copyAnchor(primary),
          candidates: candidates.map((choice) => copyAnchor(choice.anchor)),
          articles: loaded,
        });
      } catch {
        return [];
      }
      if (!live([originId])) return [];
      candidates = candidates.filter((choice) => live([originId, choice.anchor.passage]));
    }
    const history = verifiedEvents(raw, articles);
    const evidenceFor = (anchor) => strongest(history, identityKey(anchor));

    if (intent === 'trace') {
      candidates = candidates.filter((choice) => evidenceFor(choice.anchor) !== null);
    }
    if (candidates.length === 0) return [];

    const contrasts = authored.map((choice) => choice.anchor);
    // Ask nextEncounter for the best remaining ordinary pair, repeatedly. Inflections are
    // library-only and have no nextEncounter relation, so they follow the ordinary choices.
    const rankOrdinary = (items) => {
      const rest = [...items];
      const ordered = [];
      while (rest.length > 0) {
        const found = nextEncounter({
          mode,
          origin: primary,
          candidates: rest.map((choice) => choice.anchor),
          history,
          contrasts,
          level: learner ?? undefined,
        });
        if (found === null) break;
        const at = rest.findIndex((choice) => sameIdentity(choice.anchor, found.target));
        if (at === -1) break;
        ordered.push(rest.splice(at, 1)[0]);
      }
      return [...ordered, ...rest];
    };

    const ordered =
      intent === 'compare'
        ? [
            ...candidates.filter((choice) => choice.authored),
            ...rankOrdinary(candidates.filter((choice) => !choice.authored)),
          ]
        : rankOrdinary(candidates);

    const leaves = [];
    for (const choice of ordered) {
      if (!live([originId])) return [];
      if (!live([originId, choice.anchor.passage])) continue;
      const source = articles.get(originId);
      const target = articles.get(choice.anchor.passage);
      if (!source || !target) continue;
      const currentSource = resolveOccurrence(source, primary);
      if (currentSource === null) return [];
      const currentTarget = resolveOccurrence(target, choice.anchor);
      if (currentTarget === null) continue;
      const originAnchor = makeOccurrence(source, currentSource);
      const targetAnchor = makeOccurrence(target, currentTarget);
      if (originAnchor === null || targetAnchor === null) continue;
      if (!live([originId, targetAnchor.passage])) continue;
      const sourceTitle = isText(source.title) ? source.title : null;
      const targetTitle = isText(target.title) ? target.title : null;
      if (sourceTitle === null || targetTitle === null) continue;
      leaves.push({
        origin: originAnchor,
        target: targetAnchor,
        sourceTitle,
        targetTitle,
        key: choice.authored ? choice.key : null,
        relation: choice.relation,
        title: choice.authored ? choice.title : null,
        note: choice.authored ? choice.note : null,
        evidence: {
          origin: evidenceFor(originAnchor),
          target: evidenceFor(targetAnchor),
        },
      });
      if (leaves.length === MAX_CHOICES) break;
    }
    if (!live([originId])) return [];
    return intent === 'fresh' && options.unmarked === true ? unmarkedLines(leaves, history) : leaves;
  } catch {
    return [];
  }
}

// "Fresh" describes the front, never the learner's history. Missing
// evidence cannot certify a first exposure. Do not manufacture an uncued
// opportunity by deleting ink from an edition that supplies its own ruby.
export function unmarkedLines(leaves, history = [], disclosed = null) {
  // Collapsing typography is only an exclusion test. It never creates a link
  // between occurrences. An earlier tap on a neighbouring word can disqualify
  // that line, but cannot become evidence for this word.
  const key = text => text.normalize('NFKC').replace(/\s/gu, '');
  const shown = new Set(history.map(event => key(event.anchor.quote)));
  const pages = new Set();
  if (disclosed) {
    shown.add(key(disclosed.target.quote));
    pages.add(disclosed.target.passage);
  }
  return leaves.filter(({ origin, target, evidence }) => {
    const line = key(target.quote);
    if (evidence?.target !== null || origin.passage === target.passage || pages.has(target.passage) ||
        key(origin.quote) === line || shown.has(line)) return false;
    const quote = target.quote.normalize('NFKC');
    const literal = target.surface.normalize('NFKC');
    if (quote.split(literal).slice(1).some(rest =>
        /^\s*[(【《\[〈]\s*[ぁ-ゖァ-ヺー]+[\s、,・/／ぁ-ゖァ-ヺー]*[)】》\]〉]/u.test(rest))) return false;
    shown.add(line);
    pages.add(target.passage);
    return true;
  });
}

const samePair = (a, b) => !!a && !!b && sameIdentity(a.origin, b.origin) &&
  sameIdentity(a.target, b.target) && a.key === b.key && a.relation === b.relation;

// The caller owns a short immutable list of prior choices, never a new
// query. A closed visit is unresumable. A withdrawn selection has no
// substitute, even if its neighbors are still perfectly readable.
export async function resumeReadingLeaves(options, bookmark) {
  try {
    const { mode, intent, eligible, loadArticle, loadIndex, getEvidence, signal, level } = options;
    if (mode !== 'explore' || !['fresh', 'compare'].includes(intent) || bookmark?.intent !== intent) return [];
    const { choices, active, personalized, revealed } = bookmark;
    if (!Array.isArray(choices) || !choices.length || choices.length > MAX_CHOICES ||
        typeof personalized !== 'boolean' || typeof revealed !== 'boolean') return [];
    const hits = choices.filter(c => samePair(c, active));
    if (hits.length !== 1 || !choices.every(c => sameIdentity(c.origin, active.origin))) return [];
    const selected = hits[0], fresh = intent === 'fresh';
    const remaining = fresh ? choices.slice(choices.indexOf(selected)) : choices;
    const sourceId = selected.origin.passage;
    // Returning to a disclosed pair stays possible after finishing its
    // article. The exemption never overrides source permission.
    const available = id => signal?.aborted !== true && eligible(id) === true &&
      (!fresh || id === sourceId || (revealed && id === selected.target.passage) ||
       options.freshTarget === undefined || options.freshTarget(id) === true);
    const okay = id => available(sourceId) && available(id);
    if (!okay(selected.target.passage)) return [];
    const source = await loadArticle(sourceId);
    if (!source || !okay(selected.target.passage)) return [];
    const originIndex = resolveOccurrence(source, selected.origin);
    if (originIndex === null) return [];
    const origin = makeOccurrence(source, originIndex);
    if (!origin || !isText(source.title)) return [];

    const articles = new Map([[sourceId, source]]);
    const editions = new Map();
    const stamp = article => {
      const copy = copyOriginal(article);
      return copy && JSON.stringify([article.title, copy]);
    };
    const witness = libraryWitness();
    const stable = article => available(article.id) && isText(article.title) &&
      !!editions.get(article.id) && stamp(article) === editions.get(article.id);
    editions.set(sourceId, stamp(source));
    const approved = [];
    for (const c of remaining) {
      const id = c.target.passage;
      if (!okay(selected.target.passage)) return [];
      if (!okay(id)) continue;
      const body = articles.has(id) ? articles.get(id) : await loadArticle(id);
      if (!body || !okay(id) || body.id !== id) continue;
      articles.set(id, body);
      if (!editions.has(id)) editions.set(id, stamp(body));
      const i = resolveOccurrence(body, c.target);
      if (i === null) continue;
      const target = makeOccurrence(body, i);
      if (!target || !isText(body.title)) continue;
      const learner = knownLevel(level) ?? origin.level;
      if (fresh && (id === sourceId || origin.quote === target.quote || (learner && target.level &&
        LEVELS.indexOf(target.level) - LEVELS.indexOf(learner) > 1))) continue;
      let title = null, note = null;
      if (isText(c.key)) {
        const pair = await readPair(c.key, { mode, origin, signal,
          eligible: pid => articles.has(pid) && okay(pid), loadArticle: pid => articles.get(pid) });
        if (!pair || !samePair(pair, c)) continue;
        title = pair.title;
        note = pair.note;
      } else if (c.key === null && typeof loadIndex === 'function') {
        const index = await loadIndex();
        if (!okay(id)) continue;
        const relation = await witness({ index, origin, target, source, other: body,
          level: libraryLevel(intent, origin.level, learner),
          current: () => okay(id) });
        if (!relation || relation !== c.relation) continue;
      } else continue;
      if (okay(id)) approved.push({ origin, target, sourceTitle: source.title, targetTitle: body.title,
        key: c.key, relation: c.relation, title, note });
    }
    const present = leaf => stable(source) && stable(articles.get(leaf.target.passage));
    const eligibleLeaves = approved.filter(present);
    if (!eligibleLeaves.some(leaf => samePair(leaf, selected))) return [];
    const now = new Map([...articles].filter(([, article]) => stable(article)));
    const raw = typeof getEvidence === 'function' ? await getEvidence({
      origin: copyAnchor(origin), candidates: eligibleLeaves.map(l => copyAnchor(l.target)), articles: [...now.values()],
    }) : [];
    if (!okay(selected.target.passage) || !Array.isArray(raw)) return [];
    const history = verifiedEvents(raw, now);
    const reason = strongest(history, identityKey(origin));
    if (personalized && !reason) return [];
    if (personalized && bookmark.reason && (reason !== bookmark.reason.kind ||
        !history.some(event => event.kind === reason && event.at === bookmark.reason.at &&
          sameIdentity(event.anchor, origin)))) return [];
    const leaves = eligibleLeaves.filter(present).map(leaf => ({ ...leaf,
      evidence: { origin: reason, target: strongest(history, identityKey(leaf.target)) } }));
    const current = leaves.find(leaf => samePair(leaf, selected));
    if (!current || !okay(current.target.passage)) return [];
    if (!fresh) return leaves;
    // A lookup during a requested detour is allowed to confirm the line
    // already shown. Never present it as another unmarked opportunity.
    if (revealed) return [current, ...unmarkedLines(leaves.filter(leaf => leaf !== current), history, current)];
    const fronts = unmarkedLines(leaves, history);
    return fronts[0] === current ? fronts : [];
  } catch { return []; }
}
