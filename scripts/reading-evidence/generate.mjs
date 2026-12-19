// Offline only. Read a clean, admitted Corridor stage and a reviewed witness
// file. Emit deterministic private proposals. Never change a stage or app.
import assert from 'node:assert/strict';
import {
  readFileSync,
  writeFileSync,
  lstatSync,
  realpathSync,
  mkdirSync,
  existsSync,
} from 'node:fs';
import { join, resolve, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  sha,
  digest,
  cmp,
  unique,
  hex,
  usable,
  question,
  attest,
  windows,
  exact,
  pinMatches,
  strictCandidate,
  choose,
} from './reading-policy.mjs';
import { project } from './project.mjs';

const pinnedRef = (kind, ref, obj) =>
  ref?.kind === kind &&
  ref.id === obj.id &&
  ref.revisionId === obj.revisionId &&
  ref.sha256 === obj.sha256;
const expected = (kind, obj) =>
  hex(obj?.sha256) && obj.revisionId === 'assessment-' + kind + ':' + obj.sha256;
const root = (p) => realpathSync(resolve(p));
const outside = (a, b) => relative(a, b).startsWith('..' + sep);
const snapshots = new Map();
function pinSite(site) {
  const manifest = load(site, 'build-identity.json');
  assert(hex(manifest.artifactSha256) && Array.isArray(manifest.files) && manifest.files.length);
  const files = new Map(manifest.files.map((row) => [row.path, row]));
  assert.equal(files.size, manifest.files.length);
  snapshots.set(site, files);
  for (const name of ['modules/second-encounter.mjs', 'modules/calendar-readings.mjs'])
    input(site, name);
}
function input(site, name) {
  assert(
    /^[a-zA-Z0-9_-][a-zA-Z0-9._/-]*$/u.test(name) &&
      !name.split('/').some((t) => !t || t === '.' || t === '..'),
  );
  const file = join(site, name);
  assert.equal(realpathSync(file), file, 'nonlocal input');
  assert(lstatSync(file).isFile());
  const bytes = readFileSync(file);
  if (snapshots.has(site) && name !== 'build-identity.json') {
    const row = snapshots.get(site).get(name);
    assert(row && row.bytes === bytes.length && row.sha256 === sha(bytes), 'mixed stage: ' + name);
  }
  return bytes;
}
const load = (site, name) => JSON.parse(input(site, name).toString('utf8'));
const moduleAt = (site, name) => {
  input(site, name);
  return import(pathToFileURL(join(site, name)).href);
};
const sorted = (xs) => [...xs].sort((a, b) => cmp(a.id, b.id));
const yes = (entry) =>
  entry?.availability?.ready === true &&
  entry.sourceClass === 'original-ai' &&
  entry.privatePack === undefined &&
  ['section', 'written'].includes(entry.mode) &&
  entry.skillCounts?.listening === 0 &&
  entry.officialScoreCalibrated === false &&
  entry.editorialAtStart?.status === 'ai-reviewed-practice' &&
  Array.isArray(entry.mediaAssets) &&
  entry.mediaAssets.length === 0;
export function publicEntries(catalog, admitted) {
  assert.equal(catalog.schema, 'kairo-assessment-catalog/1');
  assert.equal(
    catalog.revision,
    digest({ entries: catalog.entries, archivedEntries: catalog.archivedEntries ?? [] }),
  );
  assert(unique(catalog.entries.map((e) => e.id)));
  return sorted(catalog.entries.filter((e) => yes(e) && admitted(e)));
}
export function authorizedSource(entry, registered, record) {
  return (
    entry.sourceIds?.length === 1 &&
    registered?.id === entry.sourceIds[0] &&
    registered.sourceClass === 'original-ai' &&
    registered.distribution === 'public-candidate' &&
    !!registered.processRef &&
    !!registered.rightsBasis &&
    usable(record) &&
    record.provenance.processRef === registered.processRef &&
    ['display', 'adapt'].every((op) => record.rights[op].basisRef === registered.rightsBasis)
  );
}
function formBundle(e, site, api, registered) {
  const { parseFormVersion, encodeLocalJson, machineCheckedEntry } = api;
  const get = (path, kind) => {
    assert(new RegExp('^' + kind + '/[a-z0-9-]+-[a-f0-9]{64}\\.json$').test(path));
    return load(site, 'data/assessment/' + path);
  };
  const form = parseFormVersion(get(e.formPath, 'forms'));
  assert(
    authorizedSource(e, registered, form) &&
      form.items.every((i) => authorizedSource(e, registered, i)),
  );
  assert(
    usable(form) &&
      expected('form', form) &&
      form.exam.family === 'jlpt' &&
      form.exam.track === e.level,
  );
  assert.equal(form.scope, 'section-practice');
  assert.equal(form.media.length, 0);
  assert.equal(form.id, e.id);
  assert.equal(form.sha256, e.formSha256);
  assert(e.formPath.endsWith('-' + form.sha256 + '.json'));
  assert.equal(form.items.length, e.questionCount);
  assert(unique(form.items.map((i) => i.id)));
  assert(form.items.every((i) => expected('item', i)));
  const delivery = get(e.deliveryPath, 'delivery');
  assert.equal(delivery.schema, 'kairo-assessment-bank-delivery/1');
  assert.equal(encodeLocalJson(delivery).sha256, e.deliverySha256);
  assert(e.deliveryPath.endsWith('-' + e.deliverySha256 + '.json'));
  assert(
    pinnedRef('form', delivery.form, form) &&
      delivery.assets.length === 0 &&
      delivery.units.length === 0,
  );
  const review = get(e.review.evidencePath, 'reviews'),
    seal = encodeLocalJson(review).sha256;
  assert(e.review.evidencePath.endsWith('-' + seal + '.json'));
  assert(pinnedRef('form', review.form, form) && review.officialScoreCalibrated === false);
  const editor = e.editorialAtStart,
    decisions = editor.decisionRevisionIds;
  assert(Array.isArray(decisions) && decisions.length && unique(decisions));
  if (machineCheckedEntry(e)) {
    assert.equal(review.schema, 'bunki-machine-check-review/1');
    assert.equal(review.policy, editor.policyVersion);
    assert.equal(review.status, 'machine-checked');
    assert.equal(e.review.acceptance, 'awaiting-john');
    assert.deepEqual(decisions, ['machine-check-v1:' + seal]);
    assert.equal(review.route, e.publicationRoute);
    assert.equal(review.acceptance, e.review.acceptance);
    assert.equal(review.label, e.review.label);
    assert.equal(review.items.length, form.items.length);
    assert.deepEqual(
      delivery.itemChecks.map((row) => row.itemId),
      form.items.map((i) => i.id),
    );
    const author = review.author?.family;
    assert(author && author === e.machineCheck.authorFamily);
    for (const [n, item] of form.items.entries()) {
      const detail = review.items[n],
        check = delivery.itemChecks[n];
      const key = item.response.options.findIndex((o) => o.id === item.response.answerOptionId) + 1;
      assert(
        key && detail.itemId === item.id && detail.itemSha256 === item.sha256 && detail.key === key,
      );
      const families = detail.verdicts.map((v) => v.family);
      assert(
        unique(families) &&
          !families.includes(author) &&
          families.length >= 2 &&
          detail.status === (families.length >= 3 ? 'kept' : 'kept-degraded'),
      );
      assert(detail.verdicts.every((v) => v.choice === key && v.flags.length === 0));
      assert(
        check.author === author &&
          check.agreed === families.length &&
          check.verifiers.length === families.length,
      );
    }
  } else {
    assert.equal(e.publicationRoute, 'exact-reviewed-written-section/1');
    assert.equal(e.review.status, 'ai-reviewed');
    assert.equal(review.status, editor.status);
    assert.equal(review.authorityPolicyVersion, editor.policyVersion);
    assert.deepEqual(review.decisionRevisionIds, decisions);
  }
  return form;
}
export function route(seq) {
  assert(/^\d+$/u.test(seq));
  let n = 2166136261;
  for (const c of seq) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0;
  return n & 15;
}
// Scan detail shards in sequence. Retain only rows whose written form is in
// the admitted prompts. No summary gloss or inferred sense enters a decision.
export function dictionary(site, terms) {
  const manifest = load(site, 'data/manifest.json').poolFileDigests.share_alike;
  const hashes = [];
  function file(name) {
    const k = 'dict-v2/' + name + '.json',
      b = input(site, 'data/share_alike/' + k);
    assert.equal(manifest[k].bytes, b.length, k);
    assert.equal(manifest[k].sha256, sha(b), k);
    hashes.push([k, b.length, manifest[k].sha256]);
    return JSON.parse(b);
  }
  const index = file('index');
  assert.equal(index.schemaVersion, 3);
  assert.equal(index.shardCount, 16);
  assert.equal(index.sharding.id, 'fnv1a32-ascii-seq-mask15');
  assert.equal(index.pool, 'share_alike');
  assert(hex(index.source.jmdict.sha256));
  assert.equal(index.counts.selectedEntries, index.entries.length);
  const rows = new Map(index.entries.map((r) => [r[0], r]));
  assert.equal(rows.size, index.entries.length);
  const details = new Map([...terms].map((t) => [t, []]));
  let total = 0,
    senseCount = 0;
  for (let id = 0; id < 16; id++) {
    const s = file(id.toString(16).padStart(2, '0'));
    assert.equal(s.sourcePin, index.source.pin);
    assert.equal(s.schemaVersion, index.schemaVersion);
    assert.equal(s.shardCount, 16);
    assert.equal(s.shard, id);
    assert.equal(s.pool, 'share_alike');
    assert.equal(s.entries.length, index.sharding.entryCounts[id]);
    assert.equal(s.entries.length, s.counts.entries);
    assert.deepEqual(s.layout, index.layout);
    for (const row of s.entries) {
      const [seq, w, k, senses] = row;
      assert.equal(route(seq), id);
      const summary = rows.get(seq);
      assert(summary && row.length === 4 && Array.isArray(senses) && senses.length);
      assert.deepEqual(
        w.map((x) => x[0]),
        summary[4],
      );
      assert.deepEqual(
        k.map((x) => x[0]),
        summary[5],
      );
      rows.delete(seq);
      total++;
      senseCount += senses.length;
      for (const ch of new Set(w.map((x) => x[0]))) details.get(ch)?.push(row);
    }
  }
  assert.equal(rows.size, 0);
  assert.equal(senseCount, index.counts.selectedSenses);
  return {
    details,
    edition: {
      pin: index.source.pin,
      entries: total,
      senses: senseCount,
      files: hashes,
      bytes: hashes.reduce((n, x) => n + x[1], 0),
    },
  };
}
function visibility(v) {
  if (v == null) return new Set();
  const list = (a) => Array.isArray(a) && a.every((s) => typeof s === 'string' && s) && unique(a);
  assert(
    v.schema === 1 &&
      v.kind === 'bunki-library-visibility' &&
      v.id === 'library-20261003-apply-cuts' &&
      typeof v.active === 'boolean' &&
      ['hideIds', 'keepIds', 'laterIds', 'alreadyAbsentIds'].every((k) => list(v[k])),
  );
  assert(
    !v.hideIds.some(
      (id) => v.keepIds.includes(id) || v.laterIds.includes(id) || v.alreadyAbsentIds.includes(id),
    ),
  );
  if (!v.active) return new Set();
  const a = v.activationDecision;
  assert(
    a?.authority === 'John' &&
      a.synthetic === false &&
      a.policyId === v.id &&
      hex(a.evidenceSha256) &&
      /^[a-f0-9]{40}$/u.test(a.sourceParent) &&
      list(a.selectedIds) &&
      JSON.stringify(a.hideIds) === JSON.stringify(v.hideIds) &&
      a.textHashes &&
      Object.keys(a.textHashes).length === a.selectedIds.length &&
      a.selectedIds.every((id) => hex(a.textHashes[id])),
  );
  return new Set(v.hideIds);
}
export function publicSource(row, hidden, api) {
  return !!(
    api.publicArticle(row) &&
    !row.libraryCandidate &&
    !row.privatePack &&
    !hidden.has(row.id) &&
    /^[a-zA-Z0-9_-]+\.json$/u.test(row.file) &&
    typeof row.title === 'string' &&
    row.title.trim() &&
    ['original', 'share_alike', 'proprietary_safe'].includes(row.pool)
  );
}
const count = (bag, key) => (bag[key] = (bag[key] || 0) + 1);
export function articleScan(site, questions, pins, api) {
  const source = input(site, 'data/articles/index.json'),
    index = JSON.parse(source);
  const hidden = visibility(index.libraryVisibility),
    rows = index.articles;
  assert(unique(rows.map((r) => r.id)));
  assert(unique(rows.map((r) => r.file)));
  const byTerm = new Map();
  for (const q of questions) {
    if (!byTerm.has(q.term)) byTerm.set(q.term, []);
    byTerm.get(q.term).push(q);
  }
  const sources = [],
    stats = { catalog: rows.length, public: 0, originals: 0, aligned: 0, exact: 0, otherPool: 0 };
  for (const entry of sorted(rows)) {
    if (!publicSource(entry, hidden, api)) continue;
    const bytes = input(site, 'data/articles/' + entry.file),
      body = JSON.parse(bytes);
    assert(
      publicSource(body, hidden, api) && api.articlePointer(body) === api.articlePointer(entry),
      'article identity drift',
    );
    assert(Array.isArray(body.tokens) && typeof body.text === 'string');
    const hash = sha(bytes);
    sources.push([entry.file, hash]);
    stats.public++;
    const original =
      api.isAdmitted(entry) &&
      api.isAdmitted(body) &&
      api.hasSameMetadata(entry, body) &&
      !!api.copyOriginal(body);
    if (original) stats.originals++;
    const plan = api.calendarPlan(body);
    if (!plan?.valid) continue;
    stats.aligned++;
    const spans = windows(body, (i) => api.calendarAllowsWord(plan, i));
    for (const w of spans) {
      const target = body.tokens[w.token];
      for (const q of byTerm.get(target.s) || []) {
        if (!exact(q, body, w)) continue;
        stats.exact++;
        if (!original) {
          stats.otherPool++;
          continue;
        }
        q.seen++;
        const pinned = pins.some((p) => pinMatches(p, q, { body, hash }, w));
        const automatic = strictCandidate(q, q.proof, body, w);
        if (!pinned && !automatic) continue;
        // A publisher may choose an existing exact window. Never silently
        // replace a withdrawn or stale reviewed window with another sentence.
        if (q.hadPin && !pinned) continue;
        q.candidates.push({
          pinned,
          article: entry.id,
          hash,
          title: entry.title,
          text: w.sentence,
          token: w.token,
          start: w.start,
          end: w.end,
          from: w.from,
          to: w.to,
          distance: Math.abs(Number(entry.authorLevel[1]) - Number(q.entry.level[1])),
        });
      }
    }
  }
  return { index: sha(source), bodies: digest(sources), stats };
}
export async function build(site, pins) {
  pinSite(site);
  const api = Object.assign(
    {},
    ...(await Promise.all(
      [
        'modules/assessment-core.mjs',
        'modules/record-core.mjs',
        'assessment-delivery.mjs',
        'modules/article-source.mjs',
        'modules/encounter-library.mjs',
        'modules/calendar-context.mjs',
      ].map((name) => moduleAt(site, name)),
    )),
  );
  const catalog = load(site, 'data/assessment/catalog.json');
  const sources = load(site, 'data/assessment/sources.json');
  assert.equal(sources.schema, 'kairo-assessment-sources/1');
  assert(unique(sources.sources.map((row) => row.id)));
  const active = publicEntries(catalog, api.assessmentEntryAdmitted),
    questions = [],
    skip = {};
  let items = 0;
  assert(active.length > 0);
  for (const entry of active) {
    const form = formBundle(
      entry,
      site,
      api,
      sources.sources.find((r) => r.id === entry.sourceIds?.[0]),
    );
    for (const item of form.items) {
      items++;
      if (item.task !== 'kanji-reading') continue;
      const clean = question(item);
      if (!clean) {
        count(skip, 'outOfScope');
        continue;
      }
      const matched = pins.filter(
        (p) => p.formSha256 === form.sha256 && p.itemRevision === item.revisionId,
      );
      assert(matched.length <= 1, 'duplicate reviewed passage');
      questions.push({
        ...clean,
        entry,
        form,
        hadPin: matched.length === 1,
        seen: 0,
        candidates: [],
      });
    }
  }
  assert(questions.length);
  const dict = dictionary(site, new Set(questions.map((q) => q.term)));
  for (const q of questions) q.proof = attest(q, dict.details.get(q.term));
  const articles = articleScan(site, questions, pins, api);
  const facts = [],
    counts = {
      forms: active.length,
      items,
      questions: questions.length,
      options: 0,
      choices: {},
      exactSubjects: 0,
      dictKeys: 0,
      articleSubjects: 0,
      reviewed: 0,
      auto: 0,
      unavailable: 0,
      stale: 0,
    };
  for (const q of questions) {
    const row = choose(q.candidates);
    if (q.literal) counts.exactSubjects++;
    if (q.proof.keyEntries) counts.dictKeys++;
    if (q.seen) counts.articleSubjects++;
    if (!row) {
      counts.unavailable++;
      if (q.hadPin) counts.stale++;
    } else if (row.pinned) counts.reviewed++;
    else counts.auto++;
    for (const c of q.proof.choices) {
      counts.options++;
      count(counts.choices, c.state);
    }
    facts.push({
      form: q.form.id,
      formSHA: q.form.sha256,
      editor: q.entry.editorialAtStart,
      item: q.item.id,
      itemSHA: q.item.sha256,
      term: q.term,
      proof: q.proof,
      seen: q.seen,
      pin: q.hadPin,
      passage: row,
    });
  }
  const material = {
    version: 1,
    catalog: catalog.revision,
    sources: digest(sources),
    dictionary: dict.edition,
    articles,
    counts,
    skip,
    facts,
  };
  return { ...material, edition: digest(material) };
}
function cli(argv) {
  assert(
    argv.length === 3,
    'node generate.mjs <clean-built-corridor> <review-evidence.json> <fresh-output>',
  );
  const site = root(argv[0]),
    pins = JSON.parse(readFileSync(argv[1], 'utf8')).witnesses;
  assert(Array.isArray(pins) && pins.length > 0);
  const dest = resolve(argv[2]);
  assert(root(resolve(dest, '..')) === resolve(dest, '..'));
  assert(!existsSync(dest) && outside(site, dest) && outside(dest, site));
  return build(site, pins).then((material) => {
    const projected = project(
      material,
      input(site, 'assessment-v2-controller.mjs').toString(),
      input(site, 'assessment-view.mjs').toString(),
      input(site, 'corridor.js').toString(),
    );
    const { facts, ...report } = material;
    const deltas = Object.create(null);
    let name;
    for (const line of projected['reading-facts.patch'].split('\n')) {
      if (line.startsWith('diff --git ')) {
        name = line.split(' ').at(-1).split('/').at(-1);
        deltas[name] = { added: 0, removed: 0, net: 0 };
      } else if (name && /^[+-]/.test(line) && !/^([+]{3}|[-]{3}) /.test(line)) {
        const n = Buffer.byteLength(line.slice(1) + '\n'),
          add = line[0] === '+';
        deltas[name][add ? 'added' : 'removed'] += n;
        deltas[name].net += add ? n : -n;
      }
    }
    const privateReport = {
      ...report,
      deltas,
      bytes: Object.fromEntries(
        Object.entries(projected).map(([k, v]) => [k, Buffer.byteLength(v)]),
      ),
      decisions: facts.map(({ formSHA, itemSHA, proof, seen, pin, passage }) => ({
        formSHA,
        itemSHA,
        proof,
        seen,
        pin,
        source: passage && {
          article: passage.article,
          sha: passage.hash,
          token: passage.token,
          range: [passage.start, passage.end],
          utf16: [passage.from, passage.to],
          excerpt: digest([passage.text, passage.title]),
          reviewed: passage.pinned,
        },
      })),
    };
    mkdirSync(dest, { mode: 0o700 });
    for (const [name, s] of Object.entries({
      ...projected,
      'audit.json': JSON.stringify(privateReport, null, 2) + '\n',
    }))
      writeFileSync(join(dest, name), s, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    console.log(
      JSON.stringify({
        edition: material.edition,
        counts: material.counts,
        bytes: privateReport.bytes,
      }),
    );
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  await cli(process.argv.slice(2));
