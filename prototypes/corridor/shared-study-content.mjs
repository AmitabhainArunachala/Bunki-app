/** Bunki presentation content bound to the standalone's frozen task identities. */
export const SHARED_DECKS = Object.freeze(['n2', 'n1', 'senmon', 'kotoba-master']);
export const isSharedDeck = id => SHARED_DECKS.includes(id);
/** Nihongo Study's card factory adds personal cards to the frozen release under this deck name.
 * No Bunki pack holds them: the binding carries their text, and they study with わたしの言葉. */
export const GENERATED_DECK = 'kotoba-generated';
export function moduleForSharedDeck(id) {
  if (id === 'shared-grammar') return 'grammar';
  if (!isSharedDeck(id)) throw Error('unmapped-shared-contract');
  return id === 'kotoba-master' ? 'kotoba' : id;
}
export const isSharedStudyMode = () => !!globalThis.bunkiSharedStudyHost ||
  new URLSearchParams(globalThis.location?.search || '').get('sharedStudy') === 'preview';

export function decodeSharedContent(binding, decks, pin) {
  if (binding?.format !== 'bunki-shared-content/v1' || !Array.isArray(binding.rows)) throw Error('shared-content-format');
  const registry = {tasks:[],notes:[],passages:[]}, catalog = [], seen = new Set(), seenNotes = new Set();
  const cards = new Map();
  for (const id of SHARED_DECKS) {
    const deck = decks[id];
    if (!deck || deck.id !== id) throw Error('shared-pack-missing');
    for (const word of deck.words) for (const card of word.cards) {
      const key = JSON.stringify([id,card.id]);
      if (cards.has(key)) throw Error('shared-pack-duplicate');
      cards.set(key,{word,card});
    }
  }
  if (binding.generated !== undefined) {
    if (binding.generated?.id !== GENERATED_DECK || !Array.isArray(binding.generated.words)) throw Error('shared-generated-pack');
    for (const word of binding.generated.words) for (const card of word.cards) {
      const key = JSON.stringify([GENERATED_DECK,card.id]);
      if (cards.has(key)) throw Error('shared-pack-duplicate');
      cards.set(key,{word,card});
    }
  }
  const grammar = new Map(binding.grammar.map(entry => [entry.taskKey,entry]));
  let vocabularyIndex=0;
  for (const row of binding.rows) {
    const [noteGuid,contractId,passageId,lexemeId,module,contentRevision,deckId,wordId,cardId] = row;
    if (![6,9].includes(row.length) || typeof contentRevision !== 'string' || !/^[a-f0-9]{64}$/.test(contentRevision)) throw Error('shared-binding-row');
    const taskKey = JSON.stringify([noteGuid,contractId,passageId]);
    if (seen.has(taskKey)) throw Error('shared-task-duplicate');
    seen.add(taskKey);
    const player = deckId ? {deckId,wordId,cardId} : null;
    const task = {taskKey,noteGuid,contractId,passageId,lexemeId,player};
    registry.tasks.push(task);
    registry.passages.push({passageId,sourceJaSha256:contentRevision});
    if (!seenNotes.has(noteGuid)) { registry.notes.push({noteGuid,module}); seenNotes.add(noteGuid); }
    let fields;
    if (contractId === 'vocabulary.read.v1') {
      const hit = cards.get(JSON.stringify([deckId,cardId]));
      if (!hit || hit.word.id !== wordId || passageId !== cardId) throw Error('shared-card-identity');
      const {word,card} = hit;
      fields = {...binding.presentation[vocabularyIndex++],term:word.term,reading:word.reading,form:card.form,ja:card.ja,en:card.en,rubySegments:card.ruby};
      // a generated card is a personal card and says so; nothing else may claim to be one
      if ((deckId === GENERATED_DECK) !== (fields.factoryGenerated === true) || (deckId === GENERATED_DECK && module !== 'kotoba')) throw Error('shared-generated-card');
    } else {
      fields = grammar.get(taskKey);
      if (!fields || player || !['grammar.meaning.v1','grammar.cloze.v1'].includes(contractId)) throw Error('shared-contract-unmapped');
      if ('factoryGenerated' in fields) throw Error('shared-generated-card');
    }
    if (![fields.ja,fields.en].every(v=>typeof v==='string'&&v.trim())) throw Error('shared-content-incomplete');
    catalog.push({...task,...fields,module,contentRevision,contentReady:true});
  }
  if (catalog.length !== binding.counts.tasks || catalog.filter(e=>e.player).length !== cards.size) throw Error('shared-inventory-mismatch');
  return {registry,catalog,pin};
}

// Revision 22 of Study delivered four personal cards with repeated, equally readable
// targets and no primary mark. The offsets below are editorial choices in UTF-16,
// keyed to the exact unmarked inputs, shared with Nihongo's occurrence review.
// A re-tokenization, changed reading, new task or already marked delivery cannot
// inherit a choice. The Study engine still decides eligibility and owns scheduling.
const REVIEWED_TARGETS = {
  // The equipment's function is introduced here: 温度を自動で調整する装置.
  '8aa27dbd61973cbd9c96873046aa69191414ec0dde65aa146bc640016c1cddc4': 17,
  // The scale is named independently of a number: 温度を摂氏で表す.
  '2d5d4b565aa1549eff8f9fec2c27457b4a9a3a95113c0714498473e1e0b6e616': 7,
  // The second occurrence, 周囲の人々, makes the people sense explicit.
  'dfe392e65287d1213e822c226ad4fbc009fa78ff0737d6b0b48b0bdacf54e430': 69,
  // The first mention defines the booklet: 地域の名所を紹介する冊子.
  '683431f53619935624c8ec2746c5f3818b688c5de8104615ef19dd939ac7017f': 20,
};

function withReviewedTarget(entry, sha256) {
  if (entry.factoryGenerated !== true || entry.manual || entry.module !== 'kotoba' ||
      entry.player?.deckId !== GENERATED_DECK || entry.player.cardId !== entry.passageId ||
      entry.contractId !== 'vocabulary.read.v1' ||
      entry.taskKey !== JSON.stringify([entry.noteGuid,entry.contractId,entry.passageId]) ||
      typeof entry.ja !== 'string' || sha256(entry.ja) !== entry.contentRevision) return entry;
  const digest = sha256(JSON.stringify([entry.taskKey,entry.player.wordId,entry.term,entry.form,
    entry.reading,entry.contentRevision,entry.rubySegments]));
  if (!Object.hasOwn(REVIEWED_TARGETS, digest)) return entry;
  const start = REVIEWED_TARGETS[digest];
  let offset = 0;
  const rubySegments = entry.rubySegments.map(row => {
    const primary = offset === start && row[0] === entry.form && row[1] === entry.reading;
    offset += row[0].length;
    return primary ? [...row,1] : row;
  });
  return {...entry,rubySegments};
}

/** Give the frame and queue the same marks without rewriting the import or any learner row.
 * The study adapter passes the engine's sha256: ordinary routes load this module, so it imports nothing. */
export function withReviewedTargets(content, sha256) {
  let reviewedCatalog;
  content.catalog.forEach((entry,index) => {
    const reviewed = withReviewedTarget(entry, sha256);
    if (reviewed === entry) return;
    reviewedCatalog ??= content.catalog.slice();
    reviewedCatalog[index] = reviewed;
  });
  return reviewedCatalog ? {...content,catalog:reviewedCatalog} : content;
}

/** The release's frozen identities inside decoded content: what a study record held before any factory delivery. */
export function frozenRegistry({registry,catalog}) {
  const added = new Set(catalog.filter(entry=>entry.factoryGenerated===true).map(entry=>entry.taskKey));
  if (!added.size) return registry;
  const tasks = registry.tasks.filter(task=>!added.has(task.taskKey));
  const notes = new Set(tasks.map(task=>task.noteGuid)), passages = new Set(tasks.map(task=>task.passageId));
  return {tasks,notes:registry.notes.filter(note=>notes.has(note.noteGuid)),passages:registry.passages.filter(passage=>passages.has(passage.passageId))};
}

export async function loadSharedContent({fetcher=globalThis.fetch}={}) {
  const json = async (path, expected) => {
    const response = await fetcher(new URL(path,import.meta.url));
    if (!response.ok) throw Error('shared-content-unavailable');
    const bytes = await response.arrayBuffer();
    if (expected) {
      const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
      if (digest !== expected) throw Error('shared-pack-hash-mismatch');
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  };
  const binding = await json('./data/shared-study-content.json');
  const [pin,...packs] = await Promise.all([json('./vendor/shared-study-engine/client/vendor/fsrs-pin.json'),
    ...SHARED_DECKS.map(id=>json(`./decks/${id}/deck.json`,binding.packs[id]?.sha256))]);
  return {content:decodeSharedContent(binding,Object.fromEntries(SHARED_DECKS.map((id,i)=>[id,packs[i]])),pin),binding};
}

/** Connect the engine so that its queue answers at once. Over the whole catalog the engine puts the learner's "study next"
 * and "skip" marks on complete cards and then walks through every part of each one: most of the wait between two cards.
 * Here the engine still selects and sorts the cards, and its own ordering rule (`order`) runs over their names alone:
 * the same cards in the same order. Within one step of the page the list of cards being learned is read once. */
export async function connectQuickQueue(engine, options, order) {
  const marks = options.getIntentProjection;
  let selecting = false, learning = null;
  const connected = await engine.connect({...options,getIntentProjection:()=>selecting?null:marks()});
  const select = asked => { selecting = true; try { return connected.queue(asked); } finally { selecting = false; } };
  function queue(asked = {}) {
    const projection = connected.readProjection();
    if (asked.learningOnly) {
      const scope = asked.module ?? 'all';
      if (learning?.projection !== projection || learning.scope !== scope) {
        const kept = learning = {projection,scope,entries:select(asked)};
        queueMicrotask(()=>{ if (learning === kept) learning = null; });
      }
      return [...learning.entries];
    }
    const ready = select(asked), intents = marks();
    if (!intents) return ready;
    const begun = entry => !!projection.tasks[entry.taskKey]?.card || !!projection.introductions[entry.taskKey];
    const unseen = new Map(ready.filter(entry=>!begun(entry)).map(entry=>[entry.taskKey,entry]));
    return [...ready.filter(begun),...order([...unseen.keys()],intents,projection).ordered.map(key=>unseen.get(key))];
  }
  // The frame parses the file. The engine checks plain JSON objects in this window.
  return Object.freeze({...connected,queue,
    importBackup: backup => connected.importBackup(structuredClone(backup)),
  });
}

/** Bind the canonical loader to this exact reviewed catalog and build artifact.
 * This validates metadata only; the canonical loader authenticates gzip/JSON,
 * and prepareOfflineDictionary authenticates each actual passage/token source. */
export function sharedDictionaryBuild(binding,build) {
  const d=binding?.dictionary,hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
  if(d?.format==='bunki-shared-dictionary/v2-sharded') {
    if(!hash(d.buildSha256)||d.manifestPath!=='dictionary-v2/manifest.json'||!hash(d.manifestSha256)||
        !Number.isSafeInteger(d.manifestBytes)||d.manifestBytes<1||d.manifestBytes>4*1024*1024||
        !hash(d.contentHash)||
        !Number.isSafeInteger(d.coreChunkCount)||d.coreChunkCount<1||d.coreChunkCount>64||
        !Number.isSafeInteger(d.coreMaxChunkJsonBytes)||d.coreMaxChunkJsonBytes<512||d.coreMaxChunkJsonBytes>1200000||
        !Number.isSafeInteger(d.coreTotalGzipBytes)||d.coreTotalGzipBytes<1||d.coreTotalGzipBytes>16*1024*1024||
        !Number.isSafeInteger(d.coreJsonBytes)||d.coreJsonBytes<1||d.coreJsonBytes>16*1024*1024||
        !Number.isSafeInteger(d.shardCount)||d.shardCount<1||d.shardCount>4096||
        !Number.isSafeInteger(d.maxShardJsonBytes)||d.maxShardJsonBytes<512||d.maxShardJsonBytes>1500000||
        !Number.isSafeInteger(d.totalGzipBytes)||d.totalGzipBytes<1||d.totalGzipBytes>64*1024*1024||
        !Number.isSafeInteger(d.totalJsonBytes)||d.totalJsonBytes<1||d.totalJsonBytes>256*1024*1024)
      throw Error('shared-dictionary-binding-required');
    if(!hash(binding.source?.catalogSha256)||!hash(binding.source?.registrySha256)||build?.release3FullCorpus!==true||
        build.files?.['catalog.json']!==binding.source.catalogSha256||build.files?.['registry.json']!==binding.source.registrySha256)
      throw Error('shared-dictionary-source-mismatch');
    if(build.dictionaryFormat!=='nsrs-offline-dictionary/v2-sharded'||
        build.dictionaryManifestPath!==d.manifestPath||
        build.dictionaryManifestSha256!==d.manifestSha256||
        build.files?.[d.manifestPath]!==d.manifestSha256||
        build.dictionaryManifestBytes!==d.manifestBytes||
        build.dictionaryContentHash!==d.contentHash||
        build.dictionaryCoreChunkCount!==d.coreChunkCount||
        build.dictionaryCoreMaxChunkJSONBytes!==d.coreMaxChunkJsonBytes||
        build.dictionaryCoreTotalGzipBytes!==d.coreTotalGzipBytes||
        build.dictionaryCoreJSONBytes!==d.coreJsonBytes||
        build.dictionaryShardCount!==d.shardCount||
        build.dictionaryMaxShardJSONBytes!==d.maxShardJsonBytes||
        // Nihongo Study's build record no longer states the gzip total; the manifest it pins by digest does.
        (build.dictionaryTotalGzipBytes!==undefined&&build.dictionaryTotalGzipBytes!==d.totalGzipBytes)||
        build.dictionaryJSONBytes!==d.totalJsonBytes)
      throw Error('shared-dictionary-build-mismatch');
    return build;
  }
  if(d?.format!=='bunki-shared-dictionary/v1'||!hash(d.buildSha256)||!hash(d.sha256)||!hash(d.jsonSha256)||
      !Number.isSafeInteger(d.bytes)||d.bytes<1||d.bytes>64*1024*1024||
      !Number.isSafeInteger(d.jsonBytes)||d.jsonBytes<1||d.jsonBytes>256*1024*1024)throw Error('shared-dictionary-binding-required');
  if(!hash(binding.source?.catalogSha256)||!hash(binding.source?.registrySha256)||build?.release3FullCorpus!==true||
      build.files?.['catalog.json']!==binding.source.catalogSha256||build.files?.['registry.json']!==binding.source.registrySha256)
    throw Error('shared-dictionary-source-mismatch');
  if(build.dictionarySha256!==d.sha256||build.files?.['dictionary.json.gz']!==d.sha256||
      build.dictionaryJSONSha256!==d.jsonSha256||build.dictionaryJSONBytes!==d.jsonBytes)
    throw Error('shared-dictionary-build-mismatch');
  return build;
}

/** Validate a stored pre-grade revealed scored attempt using the exact learner-day and
 *  midnight-rollover rules of Study app.mjs (validPendingAttempt L1283-1312). */
export function readRestorableRevealedPending({ storage, key, backend, projection, learner, installation, at, dayAllowance }) {
  if (!storage?.getItem || !key || !backend || typeof backend.restoreAttempt !== 'function' || typeof dayAllowance !== 'function') return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const saved = JSON.parse(raw), a = saved?.attempt, task = projection?.tasks?.[saved?.taskKey];
    if (!saved || typeof saved !== 'object' || Array.isArray(saved) || saved.v !== 1 ||
        saved.revealed !== true || saved.practice !== false || saved.learnAhead !== false ||
        (saved.thinkMs !== null && (!Number.isFinite(saved.thinkMs) || saved.thinkMs < 0)) ||
        !Number.isSafeInteger(saved.savedAt) || saved.savedAt > at || !a || !task ||
        typeof a !== 'object' || Array.isArray(a) || typeof a.id !== 'string' || !a.id.trim() ||
        a.taskKey !== saved.taskKey || a.mode !== 'scored' || a.module !== task.module ||
        a.contentRevision !== task.contentRevision || a.parent !== task.head ||
        a.learnAhead !== false || saved.session != null || a.session != null ||
        !Number.isSafeInteger(a.base) || a.base < 0 || a.base > projection.appliedSeq ||
        !a.hesitation || typeof a.hesitation !== 'object' || Array.isArray(a.hesitation)) return null;
    const today = dayAllowance(at);
    if (!today || !Number.isFinite(today.startsAt) || !Number.isFinite(today.endsAt) || saved.savedAt >= today.endsAt) return null;
    if (saved.savedAt < today.startsAt) {
      // Exact parity with Study app.mjs:1302-1310: only a revealed review already due at save
      // can bridge <= 5 min across learner midnight (never a brand-new unintroduced card).
      if (at - saved.savedAt > 300000) return null;
      const ctx = saved.reviewContext;
      if (!ctx?.learner || ctx.learner !== learner || !ctx.installation || ctx.installation !== installation) return null;
      if (!ctx.timezone || ctx.timezone !== today.timezone) return null;
      const prev = dayAllowance(saved.savedAt);
      if (!prev || prev.endsAt !== today.startsAt || prev.day !== ctx.day) return null;
      const card = task.card, due = Date.parse(card?.due);
      if (!projection.introductions?.[saved.taskKey] || !card || card.state === 0 || !Number.isFinite(due) || due > saved.savedAt) return null;
    }
    if (!backend.queue().some((entry) => entry.taskKey === saved.taskKey)) return null;
    const restored = backend.restoreAttempt(a, { practice: false, learnAhead: false, taskKey: saved.taskKey, session: null });
    return restored && restored.id === a.id && restored.base === a.base ? saved : null;
  } catch { return null; }
}
