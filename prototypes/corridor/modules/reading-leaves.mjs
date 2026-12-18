// Reading leaves: choose where to meet a word again, without storage or grading.
// Articles, the index, eligibility and evidence all come from the caller and stay in this call.
import { makeOccurrence, nextEncounter, resolveOccurrence } from './second-encounter.mjs';
import { findCandidates } from './encounter-library.mjs';
import { partnerHints, readPair } from './encounter-pairs.mjs';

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
const isAttempt = (kind) => kind === 'recalled' || kind === 'confused';
const sameIdentity = (a, b) => IDENTITY.every((field) => a?.[field] === b?.[field]);
const identityKey = (anchor) => JSON.stringify(IDENTITY.map((field) => anchor?.[field]));
const sameForm = (a, b) =>
  a.surface === b.surface && a.word === b.word && a.reading === b.reading;

// Keep the printed ending in the highlight. Only the exact quote can supply
// extra characters. Its occurrence, dictionary reading and voice never change.
function printedPhrase(article, anchor) {
  const { index, word, surface, quote, offset } = anchor;
  const { tokens } = article;
  const part = tokens[index].p;
  const next = tokens[index + 1];
  if (part === '名詞' && surface === word) {
    if (next?.p !== '助詞' || next.s !== next.r || tokens[index + 2]?.p === '助詞' ||
        !/^(?:を|に|で|が|の|は|へ|から|まで)$/u.test(next.s)) return null;
    return quote.startsWith(surface + next.s, offset) ? surface + next.s : null;
  }
  if (surface === word || (part !== '動詞' && part !== '形容詞')) return null;
  let phrase = surface;
  // Four tokens suffice even for 読ん・で・い・まし・た.
  for (const t of tokens.slice(index + 1, index + 5)) {
    if (!t?.s || t.s !== t.r || !/^[ぁ-ゖ]+$/u.test(t.s)) break;
    if ((t.p === '助動詞' && t.s !== 'で') ||
        (t.p === '助詞' && /^(?:て|で|ば|ながら|たり|だり)$/u.test(t.s)) ||
        (t.p === '動詞' && t.b === 'いる' && /[てで]$/u.test(phrase)) ||
        (t.p === '形容詞' && t.s === 'ない' && phrase.endsWith('く'))) phrase += t.s;
    else break;
  }
  return phrase !== surface && quote.startsWith(phrase, offset) ? phrase : null;
}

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
        return eligible(id) === true;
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
        eligible,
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
        phrases: pair.phrases,
        title: Array.isArray(pair.title) ? [...pair.title] : null,
        note: Array.isArray(pair.note) ? [...pair.note] : null,
      });
    }

    let published = [];
    try {
      published = await findCandidates(primary, {
        loadIndex,
        loadArticle: load,
        eligible,
        level: learner ?? undefined,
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
      live([originId, choice.anchor.passage]),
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
      let phrases = choice.phrases;
      if (intent === 'compare' && !choice.authored) {
        const left = printedPhrase(source, originAnchor);
        const right = printedPhrase(target, targetAnchor);
        // Only pair particles when both are present and different, as in 本を and 本の.
        if (left !== right && (choice.relation === 'inflection' || (left && right))) phrases = [left, right];
      }
      leaves.push({
        origin: originAnchor,
        target: targetAnchor,
        sourceTitle,
        targetTitle,
        key: choice.authored ? choice.key : null,
        relation: choice.relation,
        ...(intent === 'compare' && phrases ? { phrases } : {}),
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
    return leaves;
  } catch {
    return [];
  }
}
