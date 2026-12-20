/**
 * Offline publisher for dictionary-linked examples. Requires only Node builtins.
 * Input: the existing packed bank, its manifest, quick core and pinned v3 details.
 * Output: NEW staging directory, intended for data/share_alike/example-links/.
 * No source file, saved card, raw reading, sentence or v1 index is changed.
 *
 *   node tools/build-example-evidence.mjs --root prototypes/corridor --metrics
 *   node tools/build-example-evidence.mjs --root prototypes/corridor --create /NEW/path --review /NEW/private.jsonl
 *   node tools/build-example-evidence.mjs --root prototypes/corridor --compare /existing/path
 *
 * Optional --shelf-forms /PRIVATE/forms.json adds exact shelf owner keys.
 * Supply the --forms JSON string array from the shelf generator, or set
 * shelfForms: result.forms on createExampleIndex or buildExampleIndex.
 * No shelf text is read by this module. Missing dictionary forms stay absent.
 *
 * Optional --proof reviewed.jsonl. One object per independently reviewed occurrence:
 * {id,authority:'review'|'publisher',pin,source,jaHash,start,end,unit:'codepoint',
 *  surface,base,storedReading,action:'confirm'|'withhold',seq?,reading?,sense?,reason}
 * Offsets are zero based and end exclusive. sense is zero based in detail[3].
 * Only a confirming proof may provide sequence, lemma reading and an attested
 * sense. No change of spelling, token cut or reading is allowed. Existing rows
 * needing a correction go back through content review. Reject stale proofs.
 * Never feed --review output back as --proof. It is an audit, not authority.
 *
 * A bank row may carry a fourth field, as the app's bank reader honours it:
 * 'x' (crude) and 'w' (doubtful translation) rows are withheld; 'g' (sensitive
 * factual context) rows rank after every unflagged row. A token may carry a
 * seventh field, a pinned sequence. It is withheld; the runtime reads only
 * six-field tokens, and a pin is not a reviewed proof.
 */
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import {
  exampleBoundRoles, exampleEmbeddedNoun, exampleFit, exampleIndexShard, exampleLemma,
  exampleOccurrenceDecision, exampleReading, exampleSourceCredited, exampleTarget,
} from '../modules/example-evidence.mjs';

const check = (value, message) => { if (!value) throw new Error(message); };
const uint = value => Number.isSafeInteger(value) && value >= 0;
const nonempty = value => typeof value === 'string' && !!value.trim();
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const hex = string => createHash('sha256').update(string, 'utf8').digest('hex');
const hash = value => hex(JSON.stringify(value));
const number = n => String(n).padStart(2, '0');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const ordered = values => [...values].sort((a, b) => a - b);
const ensure = (map, key, create) => {
  if (!map.has(key)) map.set(key, create());
  return map.get(key);
};
const count = (object, key) => { object[key] = (object[key] || 0) + 1; };
const checkAbort = signal => signal?.throwIfAborted();
const han = value => (value.match(/\p{Script=Han}/gu) || []).join('');
const admits = (scope, key) => Array.isArray(scope) && (scope.includes('*') || scope.includes(key));
const ownership = (a, b) => cmp(a[0], b[0]) || cmp(a[1], b[1]);
const BANK_FLAGS = Object.freeze({ x: 'held', w: 'held', g: 'late' });

// Read each detail shard exactly once. Retain compact restrictions, never the
// full gloss records. A spelling shared between sequences stays ambiguous even
// if the tokenizer selected a reading belonging to only one of the sequences.
function lexicon(entries, core, signal) {
  const byForm = new Map(), families = new Map(), seqs = new Set(), spoken = new Map();
  for (const [id, written, kana, senses] of entries) {
    checkAbort(signal);
    const seq = String(id);
    check(/^[1-9][0-9]*$/u.test(seq) && !seqs.has(seq), 'duplicate or invalid sequence ' + seq);
    seqs.add(seq);
    check(Array.isArray(written) && Array.isArray(kana) && Array.isArray(senses), 'invalid detail ' + seq);
    const forms = written.map(value => value[0]);
    const add = (form, spelling, scopes) => {
      const reading = exampleReading(spelling);
      if (!nonempty(form) || !reading || !scopes.length) return;
      const owners = ensure(byForm, form, () => []);
      const prior = owners.find(row => row[0] === seq && row[1] === reading);
      if (prior) prior[2] = ordered(new Set([...prior[2], ...scopes]));
      else owners.push([seq, reading, scopes]);
    };
    for (const [spelling, , , applies] of kana) {
      const voice = exampleReading(spelling);
      if (!voice) continue;
      const legal = new Set();
      for (const form of forms.length ? forms : [spelling]) {
        if (forms.length && !admits(applies, form)) continue;
        const scopes = [];
        for (let k = 0; k < senses.length; k++) {
          const sense = senses[k];
          if ((!forms.length || admits(sense[1], form)) && admits(sense[2], spelling)) scopes.push(k);
        }
        add(form, spelling, scopes);
        for (const k of scopes) legal.add(k);
      }
      if (!legal.size) continue;
      // A quick-core alt cannot erase a different dictionary entry sharing
      // this kana reading. Collect only restrictions, not text or glosses.
      const tags = [];
      for (const k of legal) {
        const pos = senses[k][0];
        if (Array.isArray(pos) && pos.length) tags.push(...pos);
        else tags.push(null);
      }
      const candidates = ensure(spoken, voice, () => []);
      const prior = candidates.find(x => x[0] === seq);
      if (prior) prior[1] = prior[1] && exampleBoundRoles([...prior[1], ...tags]);
      else candidates.push([seq, exampleBoundRoles(tags)]);
    }
    // Written variants stay within this sequence. Never grant every member
    // of a set of homophones to the first entry for its kana spelling.
    const family = forms.length ? forms : [...new Set(kana.map(k => k[0]))];
    if (family.length > 1) families.set(seq, family);
  }
  const aliases = new Map();
  for (const [key, record] of Object.entries(core)) {
    if (!record.alt || !exampleReading(key) || !han(record.alt)) continue;
    const options = (byForm.get(record.alt) || []).filter(a => a[1] === exampleReading(record.r) && a[1] === exampleReading(key));
    if (options.length !== 1) continue;
    // The quick core can explicitly map a kana key to a written spelling.
    // Consumers must still supply that spelling in their allowed form set.
    const owner = options[0];
    const available = ensure(byForm, key, () => []);
    if (!available.some(a => ownership(a, owner) === 0)) available.push(owner);
    ensure(aliases, record.alt, () => []).push([key, owner[0], owner[1]]);
  }
  const kanaBlocks = new Map();
  for (const [form, owners] of byForm) {
    owners.sort(ownership);
    const voice = exampleReading(form);
    if (!voice) continue;
    const candidates = spoken.get(voice);
    if (candidates && (candidates.length > 1 || candidates[0]?.[1])) {
      kanaBlocks.set(form, candidates.sort((a, b) => cmp(a[0], b[0])));
    }
  }
  spoken.clear();
  function linksFor(base, owner) {
    const links = [[base, owner[2]]];
    for (const alias of families.get(owner[0]) || []) {
      if (alias === base || (han(base) ? han(alias) !== han(base) : exampleReading(alias) !== exampleReading(base))) continue;
      const other = byForm.get(alias)?.find(a => ownership(a, owner) === 0);
      // An alias admitting fewer senses could be a different use. Require
      // every sense of this occurrence to survive before counting that alias.
      if (other && owner[2].every(k => other[2].includes(k))) links.push([alias, owner[2]]);
    }
    for (const [alias, seq, reading] of aliases.get(base) || []) {
      if (seq === owner[0] && reading === owner[1]) links.push([alias, owner[2]]);
    }
    return links;
  }
  return { byForm, kanaBlocks, linksFor, totalSequences: seqs.size };
}

function proofKey(x) {
  return JSON.stringify([x.source, x.jaHash, x.start, x.end, x.surface, x.base, x.storedReading]);
}

function ledger(proofs, pin, sourceCount) {
  const records = new Map(), ids = new Set();
  for (const row of proofs) {
    check(row && row.pin === pin && ['review', 'publisher'].includes(row.authority) &&
      nonempty(row.id) && !ids.has(row.id) && nonempty(row.reason) && row.unit === 'codepoint' &&
      uint(row.source) && row.source < sourceCount && /^[0-9a-f]{64}$/u.test(row.jaHash) &&
      uint(row.start) && uint(row.end) && row.end > row.start && nonempty(row.surface) &&
      row.end - row.start === [...row.surface].length && nonempty(row.base) && nonempty(row.storedReading) &&
      ['confirm', 'withhold'].includes(row.action), 'malformed proof or stale pin');
    if (row.action === 'confirm') {
      check(typeof row.seq === 'string' && /^[1-9][0-9]*$/u.test(row.seq) && exampleReading(row.reading) &&
        (row.sense === undefined || row.sense === null || uint(row.sense)) &&
        (row.senseBase === undefined || row.senseBase === 0), 'invalid reading or sense in ' + row.id);
    } else check(row.seq == null && row.reading == null && row.sense == null, 'withhold cannot assert identity');
    const key = proofKey(row);
    check(!records.has(key), 'duplicate or conflicting occurrence proofs');
    records.set(key, row);
    ids.add(row.id);
  }
  return {
    take(binding) {
      const key = proofKey(binding), proof = records.get(key);
      if (proof) records.delete(key);
      return proof;
    },
    done() { check(!records.size, 'stale or unmatched occurrence proofs: ' + records.size); },
  };
}

function census() {
  return {
    links: 0,
    forms: new Set(),
    entries: new Set(),
    readings: new Set(),
    possibleSenses: new Set(),
    attestedSenses: new Set(),
    occurrences: new Set(),
    inflectedOccurrences: new Set(),
    sentences: new Set(),
    core: new Map(),
  };
}
function record(tally, key, item, core, inflected) {
  const [sid, offset, , seq, reading, senses, sense] = item;
  tally.links++;
  tally.forms.add(key);
  tally.entries.add(seq);
  tally.readings.add(seq + ':' + reading);
  for (const k of senses) tally.possibleSenses.add(seq + ':' + k);
  if (sense !== null) tally.attestedSenses.add(seq + ':' + sense);
  tally.occurrences.add(sid + ':' + offset);
  if (inflected) tally.inflectedOccurrences.add(sid + ':' + offset);
  tally.sentences.add(sid);
  if (Object.hasOwn(core, key) && exampleReading(core[key].r) === reading)
    ensure(tally.core, key, () => new Set()).add(sid);
}
const dimensions = ['forms', 'entries', 'readings', 'possibleSenses', 'attestedSenses', 'occurrences', 'inflectedOccurrences', 'sentences'];
function measure(tally, coreSize, retrievable) {
  function distribution(values) {
    return { fourPlus: values.filter(n => n >= 4).length, oneToThree: values.filter(n => n < 4).length,
      none: coreSize - values.length };
  }
  const entries = [...tally.core];
  return { links: tally.links, ...Object.fromEntries(dimensions.map(k => [k, tally[k].size])),
    byCoreReading: distribution(entries.map(([, s]) => s.size)),
    byUnambiguousCoreReading: distribution(entries.filter(([key]) => retrievable.has(key)).map(([, s]) => s.size)) };
}
function difference(before, after) {
  return Object.fromEntries(dimensions.map(key => {
    let retained = 0;
    for (const item of before[key]) if (after[key].has(item)) retained++;
    return [key, { retained, added: after[key].size - retained, removed: before[key].size - retained }];
  }));
}

// Reserve one actual inflected use, if present, within this identity. Never
// displace stronger evidence, a direct form with an alias, or a translated
// line with an untranslated one. A repeated SID may change token offset
// in place, never occupy a second slot. Sorting keeps the choice stable.
function chooseUses(candidates, key, rank, stats) {
  stats.groups++;
  const chosen = [], positions = new Map();
  for (const use of candidates) {
    const sid = use.item[0];
    if (positions.has(sid)) continue;
    positions.set(sid, chosen.length);
    chosen.push(use);
    if (chosen.length === 6) break;
  }
  if (!candidates.some(use => use.inflected)) return chosen;
  stats.eligible++;
  if (chosen.some(use => use.inflected)) {
    stats.retained++;
    return chosen;
  }
  for (const use of candidates) {
    if (!use.inflected) continue;
    const same = positions.get(use.item[0]);
    for (let i = chosen.length - 1; i >= 0; i--) {
      if (same !== undefined && i !== same) continue;
      const prior = chosen[i];
      if ((prior.confirmed && !use.confirmed) ||
          (prior.item[2] === key && use.item[2] !== key) ||
          rank[prior.item[0]][0] < rank[use.item[0]][0]) continue;
      chosen[i] = use;
      stats.restored++;
      stats.retained++;
      return chosen;
    }
  }
  stats.protected++;
  // Bounded diagnostics only. A discarded candidate has no emitted row, so
  // expose the key, exact source offsets and reason for the strongest one.
  if (stats.protectedDetails.length < 12) {
    const use = candidates.find(candidate => candidate.inflected);
    const [sid, , , seq, reading, , sense] = use.item;
    const same = positions.get(sid);
    const blockers = same === undefined ? chosen : [chosen[same]];
    const describe = row => ({ sid: row.item[0], offset: row.item[1], base: row.item[2],
      confirmed: row.confirmed, translated: rank[row.item[0]][0] % 2 === 0 });
    const reasons = new Set();
    for (const prior of blockers) {
      if (prior.confirmed && !use.confirmed) reasons.add('preserve-review');
      if (prior.item[2] === key && use.item[2] !== key) reasons.add('preserve-direct-spelling');
      if (rank[prior.item[0]][0] < rank[use.item[0]][0]) reasons.add('preserve-translation');
    }
    stats.protectedDetails.push({ key, seq, reading, sense, reasons: [...reasons],
      bestInflection: describe(use), blockers: blockers.map(describe) });
  }
  return chosen;
}

/**
 * Pure data stage with iterables, usable on fixtures and the complete corpus.
 * oldIndex is measured only. It cannot admit, rank, suppress or repair a row.
 */
export function createExampleIndex({
  manifest, dictionaryPin, core, entries, packs, oldIndex = new Map(), proofs = [], shelfForms = [], onReview, signal,
}) {
  checkAbort(signal);
  const pin = dictionaryPin?.release, sources = manifest?.sources;
  const { sentsPerShard: per, sentenceShards: packCount } = manifest?.sharding || {};
  const total = manifest?.coverage?.sentences;
  check(nonempty(pin) && nonempty(dictionaryPin.licence) && nonempty(dictionaryPin.edrdgLicenceUrl), 'missing dictionary pin/credit');
  check(manifest.v === 1 && Array.isArray(sources) && sources.length > 0 &&
    sources.every(s => nonempty(s?.name) && exampleSourceCredited(s)) &&
    uint(per) && per && uint(total) && total && packCount === Math.ceil(total / per), 'unsupported example manifest');
  check(Array.isArray(shelfForms) || shelfForms instanceof Set, 'shelf forms must be an array or set');
  const shelf = new Set(shelfForms);
  for (const key of shelf) check(nonempty(key), 'invalid shelf form');
  const { byForm, kanaBlocks, linksFor, totalSequences } = lexicon(entries, core, signal);
  const approved = ledger(proofs, pin, sources.length);
  const groups = new Map(), rank = [], packHashes = [];
  const prior = census(), available = census(), selected = census();
  const rejected = Object.create(null), sourceRows = sources.map(() => 0), sourceHits = sources.map(() => 0);
  const flaggedRows = Object.create(null);
  let seen = 0, content = 0, positive = 0, withheld = 0, confirmed = 0, kanaResolvedByPOS = 0;
  for (const rows of packs) {
    checkAbort(signal);
    check(Array.isArray(rows) && rows.length === Math.min(per, total - seen) && rows.length > 0, 'short or excess sentence pack');
    packHashes.push(hash(rows));
    for (const row of rows) {
      checkAbort(signal);
      const sid = seen++;
      check(Array.isArray(row) && (row.length === 3 || (row.length === 4 && Object.hasOwn(BANK_FLAGS, row[3]))) &&
        Array.isArray(row[0]) && row[0].length &&
        typeof row[1] === 'string' && uint(row[2]) && row[2] < sources.length, 'malformed bank row ' + sid);
      const [tokens, english, source, flag] = row;
      const held = BANK_FLAGS[flag] === 'held';
      sourceRows[source]++;
      if (flag) count(flaggedRows, flag);
      const ja = tokens.map(token => {
        check(Array.isArray(token) && (token.length === 6 || (token.length === 7 && /^[1-9][0-9]*$/u.test(token[6]))) &&
          typeof token[0] === 'string' &&
          typeof token[1] === 'string' && typeof token[2] === 'string' && (token[3] === 0 || token[3] === 1), 'bad token at ' + sid);
        return token[0];
      }).join('');
      const jaHash = hex(ja);
      rank.push([(BANK_FLAGS[flag] === 'late' ? 2 : 0) + (english.trim() ? 0 : 1), [...ja].length, tokens.length, sid]);
      let cursor = 0;
      for (let offset = 0; offset < tokens.length; offset++) {
        const token = tokens[offset];
        const [surface, base, storedReading, active] = token;
        const start = cursor;
        cursor += [...surface].length;
        if (!active) continue;
        content++;
        const binding = { source, jaHash, start, end: cursor, unit: 'codepoint', surface, base, storedReading };
        const proof = approved.take(binding);
        const options = byForm.get(base) || [];
        const contenders = kanaBlocks.get(base);
        const reading = exampleLemma(token);
        const reject = reason => {
          withheld++;
          count(rejected, reason);
          if (onReview) onReview({ sid, offset, reason, pin, ...binding, ja, english,
            candidateReading: reading || null, candidates: options, pos: token[4], kanaContenders: contenders, proofId: proof?.id || null });
          checkAbort(signal);
        };
        if (proof?.action === 'withhold') { reject('reviewed-withhold'); continue; }
        if (held) { reject('bank-withheld'); continue; }
        if (token.length === 7) {
          check(!proof, 'a proof cannot yet index a token with a pinned sequence: ' + proof?.id);
          reject('pinned-sequence');
          continue;
        }
        const { owner, sense, reason } = exampleOccurrenceDecision(options, contenders, {
          reading, pos: token[4], proof,
          embeddedNoun: exampleEmbeddedNoun(token[4], tokens[offset - 1]?.[4], tokens[offset + 1]?.[4]),
        });
        if (proof) {
          check(owner, 'proof would change or contradict a row: ' + proof.id);
          confirmed++;
        }
        if (!owner) { reject(reason); continue; }
        if (!proof && contenders?.length > 1) kanaResolvedByPOS++;
        positive++;
        sourceHits[source]++;
        const [seq] = owner;
        for (const [key, permitted] of linksFor(base, owner)) {
          const item = [sid, offset, base, seq, reading, permitted, sense, source];
          const occurrence = { form: base, seq, reading, senses: permitted, sense };
          check(exampleFit(occurrence, occurrence, 'reading') === 'exact', 'inconsistent occurrence');
          record(available, key, item, core, surface !== base);
          if (oldIndex.get(key)?.includes(sid)) record(prior, key, item, core, surface !== base);
          const variants = ensure(groups, key, () => new Map());
          const slot = seq + ':' + reading + ':' + (sense === null ? '-' : sense);
          ensure(variants, slot, () => []).push({ item, confirmed: !!proof, inflected: surface !== base });
        }
      }
    }
  }
  checkAbort(signal);
  check(seen === total && packHashes.length === packCount && positive + withheld === content, 'incomplete occurrence census');
  approved.done();
  const bankHash = hash([manifest, packHashes]);
  const books = Array.from({ length: 16 }, (_, shard) => ({
    v: 1, pin, bankHash, shard, per, count: total, packs: packHashes, owners: Object.create(null),
    kanaBlocks: Object.create(null), rows: Object.create(null),
  }));
  // Emit dictionary identity even for a core key with no bank examples. A
  // shelf occurrence can use the same owner without warming the deep index.
  const shelfCoverage = { requested: shelf.size, owners: 0, additionalOwners: 0, kanaConstrained: 0, withRows: 0 };
  for (const form of [...byForm.keys()].sort(cmp)) {
    checkAbort(signal);
    const existing = groups.has(form) || Object.hasOwn(core, form) || oldIndex.has(form);
    if (!existing && !shelf.has(form)) continue;
    if (shelf.has(form)) {
      shelfCoverage.owners++;
      if (!existing) shelfCoverage.additionalOwners++;
      if (groups.has(form)) shelfCoverage.withRows++;
      if (kanaBlocks.has(form)) shelfCoverage.kanaConstrained++;
    }
    const book = books[exampleIndexShard(form)];
    book.owners[form] = byForm.get(form);
    if (kanaBlocks.has(form)) book.kanaBlocks[form] = kanaBlocks.get(form);
  }
  shelfCoverage.unmapped = shelf.size - shelfCoverage.owners;
  const inflections = { groups: 0, eligible: 0, retained: 0, restored: 0, protected: 0, protectedDetails: [] };
  for (const [key, variants] of groups) {
    checkAbort(signal);
    const book = books[exampleIndexShard(key)];
    const compare = (a, b) => {
      const direct = Number(a.item[2] !== key) - Number(b.item[2] !== key);
      const explicit = Number(b.confirmed) - Number(a.confirmed);
      if (explicit || direct) return explicit || direct;
      const translated = rank[a.item[0]][0] - rank[b.item[0]][0];
      if (translated) return translated;
      const plain = Number(a.inflected) - Number(b.inflected);
      if (plain) return plain;
      const x = rank[a.item[0]], y = rank[b.item[0]];
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
      return a.item[1] - b.item[1];
    };
    const winners = [];
    // No cap has been applied before this point. Each attested sense retains
    // its own supply. Untagged occurrences never consume an attested slot.
    for (const candidates of variants.values()) {
      const chosen = chooseUses(candidates.sort(compare), key, rank, inflections);
      for (const use of chosen) {
        winners.push(use);
        record(selected, key, use.item, core, use.inflected);
      }
    }
    book.rows[key] = winners.sort(compare).map(candidate => candidate.item);
  }
  const n = Object.keys(core).length, retrievable = new Set();
  for (const [form, row] of Object.entries(core)) {
    if (exampleTarget(books[exampleIndexShard(form)], form, { reading: row.r })) retrievable.add(form);
  }
  const metrics = {
    scanned: { rows: seen, sourceRows, flaggedRows, content, positive, confirmed, withheld, rejected, sourceHits, totalSequences, kanaResolvedByPOS },
    shelfCoverage, inflections,
    oldNominal: { forms: oldIndex.size, links: [...oldIndex.values()].reduce((sum, sids) => sum + sids.length, 0) },
    oldEligible: measure(prior, n, retrievable), allEligible: measure(available, n, retrievable),
    selected: measure(selected, n, retrievable),
    changeAfterCap: difference(prior, selected), lostToCap: difference(available, selected),
    definitions: {
      readings: 'distinct sequence + normalized lemma reading',
      possibleSenses: 'distinct sequence + permitted detail index, no contextual claim',
      attestedSenses: 'distinct sequence + independently attested zero-based detail index',
      occurrences: 'distinct original SID and token offset, aliases count once',
      inflectedOccurrences: 'accepted lexical uses whose observed surface differs from the stored lemma',
      inflections: 'per form, sequence, reading and attested sense, protected preserves proof, spelling and translation quality',
      byUnambiguousCoreReading: 'core spelling with its reading and no supplied sequence or POS can identify one owner',
      links: 'lookup-form to accepted occurrence, including written variants',
      oldEligible: 'old links expanded to actual occurrences under exactly the new evidence policy',
      flaggedRows: 'bank rows by fourth field: x and w withheld, g ranked after unflagged rows',
      sourceOrder: sources.map(s => s.name),
    },
  };
  const metadata = {
    v: 1, evidenceVersion: 2, pin, bankHash, per, count: total, packs: packHashes, shelfDigest: hash([...shelf].sort(cmp)),
    dictionary: { name: 'JMdict', attribution: 'Electronic Dictionary Research and Development Group (EDRDG)',
      licence: dictionaryPin.licence, url: dictionaryPin.edrdgLicenceUrl, licenceUrl: dictionaryPin.licenceUrl,
      assets: dictionaryPin.assets },
    sources, proofDigest: hash([...proofs].sort((a, b) => cmp(a.id, b.id))), oldManifestDigest: hash(manifest),
  };
  return { books, metadata, metrics };
}

function* readEntries(directory, pin) {
  for (let i = 0; i < 16; i++) {
    const details = json(join(directory, i.toString(16).padStart(2, '0') + '.json'));
    check(details.sourcePin === pin && details.schemaVersion === 3 && details.shard === i &&
      details.shardCount === 16 && details.entries?.length === details.counts?.entries, 'invalid dictionary detail shard ' + i);
    yield* details.entries;
  }
}

function* readPacks(directory, manifest) {
  for (let i = 0; i < manifest.sharding.sentenceShards; i++) yield json(join(directory, 's-' + number(i) + '.json'));
}

export function packagedInputs(root) {
  const data = join(root, 'data'), bank = join(data, 'proprietary_safe/examples');
  const manifest = json(join(bank, 'manifest.json'));
  const dictionaryPin = json(join(data, 'jmdict-pin.json'));
  const core = json(join(data, 'share_alike/dict.json')).words;
  check(manifest.sharding.indexShards === 16 && manifest.sharding.id === 'fnv1a32-utf8-mask15', 'unknown bank sharding');
  const oldIndex = new Map();
  for (let i = 0; i < 16; i++) {
    const index = json(join(bank, 'ex-' + number(i) + '.json'));
    for (const [form, ids] of Object.entries(index)) {
      check(exampleIndexShard(form) === i && !oldIndex.has(form) && Array.isArray(ids) &&
        ids.every(id => uint(id) && id < manifest.coverage.sentences), 'invalid old index in ' + i);
      oldIndex.set(form, ids);
    }
  }
  check(oldIndex.size === manifest.coverage.indexed_forms, 'wrong input coverage');
  return { manifest, dictionaryPin, core, oldIndex, packs: readPacks(bank, manifest),
    entries: readEntries(join(data, 'share_alike/dict-v2'), dictionaryPin.release) };
}

function outputPlan(result) {
  const files = result.books.map(book => {
    const text = JSON.stringify(book);
    return { file: 'lex-' + number(book.shard) + '.json', bytes: Buffer.byteLength(text), sha256: hex(text) };
  });
  const manifest = JSON.stringify({ ...result.metadata, files });
  return { files, manifest, bytes: { total: files.reduce((sum, f) => sum + f.bytes, Buffer.byteLength(manifest)),
    maxLookup: Math.max(...files.map(f => f.bytes)), manifest: Buffer.byteLength(manifest) } };
}

/**
 * Create into a fresh private staging directory only. A completed manifest is
 * written last. Compare is read-only, byte exact, and includes the file set.
 * Abort before creation leaves no index. Interrupted writes cannot become a
 * complete artifact because the completion manifest is last.
 */
export function emitExampleIndex(result, { create, compare, signal } = {}) {
  check(!(create && compare), 'choose one output operation');
  checkAbort(signal);
  const plan = outputPlan(result);
  const summary = { ...plan.bytes, manifestSha256: hex(plan.manifest) };
  if (!create && !compare) return summary;
  const dir = resolve(create || compare);
  checkAbort(signal);
  if (create) mkdirSync(dir, { mode: 0o700 });
  const put = (name, text) => {
    checkAbort(signal);
    const path = join(dir, name);
    if (create) writeFileSync(path, text, { flag: 'wx', mode: 0o600 });
    else check(readFileSync(path, 'utf8') === text, 'index content differs: ' + name);
  };
  for (const [i, descriptor] of plan.files.entries()) put(descriptor.file, JSON.stringify(result.books[i]));
  put('lex-manifest.json', plan.manifest);
  if (compare) {
    const expected = [...plan.files.map(f => f.file), 'lex-manifest.json'].sort(cmp);
    check(JSON.stringify(readdirSync(dir).sort(cmp)) === JSON.stringify(expected), 'different index file set');
  }
  return summary;
}

export function buildExampleIndex({ root, create, compare, review, proof, shelfForms = [], signal }) {
  checkAbort(signal);
  check(root && !(create && compare), 'expected a corridor root and a single output operation');
  if (review) {
    check(!compare, 'comparison is read-only');
    const out = create && resolve(create);
    check(!out || (resolve(review) !== out && !resolve(review).startsWith(out + '/')), 'keep review outside the index');
    check(!resolve(review).startsWith(resolve(root) + '/'), 'keep review outside the app');
  }
  const proofs = proof ? readFileSync(proof, 'utf8').split(/\r?\n/u).filter(line => line.trim()).map(line => JSON.parse(line)) : [];
  const forms = typeof shelfForms === 'string' ? json(shelfForms) : shelfForms;
  const data = packagedInputs(root);
  const fd = review ? openSync(review, 'wx', 0o600) : null;
  let buffer = '';
  try {
    const onReview = fd === null ? null : row => {
      buffer += JSON.stringify(row) + '\n';
      if (buffer.length >= 65536) { writeFileSync(fd, buffer); buffer = ''; }
    };
    const result = createExampleIndex({ ...data, proofs, shelfForms: forms, onReview, signal });
    if (fd !== null && buffer) writeFileSync(fd, buffer);
    const { manifestSha256, ...bytes } = emitExampleIndex(result, { create, compare, signal });
    return { pin: result.metadata.pin, bankHash: result.metadata.bankHash, manifestSha256, bytes, ...result.metrics };
  } finally {
    if (fd !== null) closeSync(fd);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: {
    root: { type: 'string' }, create: { type: 'string' }, compare: { type: 'string' }, metrics: { type: 'boolean' },
    proof: { type: 'string' }, review: { type: 'string' }, 'shelf-forms': { type: 'string' },
  } });
  check(values.root && [values.create, values.compare, values.metrics].filter(Boolean).length === 1,
    '--root DIR and one of --metrics, --create NEW_DIR, --compare EXISTING_DIR required');
  console.log(JSON.stringify(buildExampleIndex({ ...values, shelfForms: values['shelf-forms'] }), null, 2));
}
