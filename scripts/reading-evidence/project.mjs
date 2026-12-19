// Project one reviewed, edition-bound build into existing dependency-free
// host modules. Produces unified diff text, never writes an app or calls git.
import assert from 'node:assert/strict';
import { digest } from './reading-policy.mjs';
const js = (x) =>
  JSON.stringify(x)
    .replace(/</gu, '\\u003c')
    .replace(/\u2028/gu, '\\u2028')
    .replace(/\u2029/gu, '\\u2029');
function once(source, part) {
  const i = source.indexOf(part);
  assert(
    i >= 0 && source.indexOf(part, i + part.length) < 0,
    'absent or duplicated seam ' + part.slice(0, 54),
  );
  return i;
}
function section(source, a, b) {
  const i = once(source, a),
    j = once(source, b);
  assert(i < j);
  return source.slice(i, j).trimEnd();
}
function patch(path, source, edits) {
  edits = edits.filter(([a, b]) => a !== b);
  if (!edits.length) return '';
  const lines = source.split('\n');
  let delta = 0,
    last = 0;
  const spans = edits
    .map(([before, after]) => {
      const pos = once(source, before),
        start = source.slice(0, pos).split('\n').length - 1;
      const old = before.split('\n'),
        next = after.split('\n');
      assert.deepEqual(lines.slice(start, start + old.length), old, 'non-line seam');
      return { start, end: start + old.length, old, next };
    })
    .sort((a, b) => a.start - b.start);
  const name = 'prototypes/corridor/' + path,
    out = ['diff --git a/' + name + ' b/' + name, '--- a/' + name, '+++ b/' + name];
  for (let n = 0; n < spans.length;) {
    const i = n,
      start = spans[n].start - 2;
    let end = spans[n].end + 2;
    while (n + 1 < spans.length && spans[n + 1].start - 2 <= end) end = spans[++n].end + 2;
    assert(start >= last && end <= lines.length);
    const body = [];
    let cursor = start,
      change = 0;
    for (let j = i; j <= n; j++) {
      const s = spans[j];
      assert(cursor <= s.start);
      body.push(
        ...lines.slice(cursor, s.start).map((x) => ' ' + x),
        ...s.old.map((x) => '-' + x),
        ...s.next.map((x) => '+' + x),
      );
      change += s.next.length - s.old.length;
      cursor = s.end;
    }
    body.push(...lines.slice(cursor, end).map((x) => ' ' + x));
    out.push(
      '@@ -' +
        (start + 1) +
        ',' +
        (end - start) +
        ' +' +
        (start + 1 + delta) +
        ',' +
        (end - start + change) +
        ' @@',
      ...body,
    );
    delta += change;
    last = end;
    n++;
  }
  return out.join('\n') + '\n';
}
function projected(model) {
  const variants = [],
    forms = {};
  for (const row of model.facts) {
    const form = (forms[row.formSHA] ??= [
      row.form,
      row.editor.policyVersion,
      row.editor.decisionRevisionIds,
      {},
    ]);
    const p = row.passage;
    form[3][row.itemSHA] = [
      row.item,
      row.term,
      ...(p ? [[p.article, p.token, p.start, p.end, p.from, p.to, p.title, p.text]] : []),
    ];
    for (const choice of row.proof.choices)
      if (choice.state === 'shared') {
        variants.push([row.form, row.formSHA, row.item, row.itemSHA, choice.id, row.term]);
      }
  }
  return {
    variants,
    forms,
    release: {
      edition: model.edition,
      catalog: model.catalog,
      dictionary: model.dictionary.files.map(([k, , hash]) => [k, hash]),
    },
  };
}
const controllerRuntime = String.raw`
export function assessmentListedReading(form,item,response,witness) {
  if (!form || !item || form.privatePack !== undefined || response?.kind !== 'selected') return false;
  const found = bundledListedReadings.find(([fid,fs,iid,is,option]) =>
    form.id === fid && form.sha256 === fs && form.revisionId === 'assessment-form:' + fs &&
    item.id === iid && item.sha256 === is && item.revisionId === 'assessment-item:' + is &&
    response.optionId === option);
  if (!found) return false;
  // Terminal learning summaries have sealed references only. The caller
  // can suppress a misleading weakness, never recover a key or change a grade.
  if (witness === undefined && !form.items && !item.response)
    return form.kind === 'form' && (!item.kind || item.kind === 'item');
  const admitted = record => record?.provenance?.kind === 'original-ai' &&
    record.rights?.display?.status === 'allowed' && record.rights?.adapt?.status === 'allowed';
  if (!admitted(form) || !admitted(item) || !form.items?.includes(item) ||
      item.task !== 'kanji-reading' || item.skill !== 'vocabulary' ||
      item.response?.kind !== 'selected' || item.subjects?.length !== 1 ||
      item.subjects[0] !== 'word:' + found[5] || !Array.isArray(item.response.options)) return false;
  const chosen = item.response.options.find(o => o.id === response.optionId);
  const key = item.response.options.find(o => o.id === item.response.answerOptionId);
  return !!chosen && !!key && chosen !== key && (witness === undefined ||
    (witness?.term === found[5] && witness.reading === chosen.text && witness.key === key.text));
}`;
const viewRuntime = String.raw`
function readingQuestionFact(selected, item) {
  const form = selected?.form, editorial = selected?.attempt?.editorialAtStart;
  if (!form || form.privatePack !== undefined || !item) return null;
  const row = bundledReadingQuestions[form.sha256], found = row?.[3]?.[item.sha256];
  if (!row || !Array.isArray(found) || row[0] !== form.id || found[0] !== item.id ||
      form.revisionId !== 'assessment-form:' + form.sha256 ||
      item.revisionId !== 'assessment-item:' + item.sha256 ||
      editorial?.policyVersion !== row[1] ||
      JSON.stringify(editorial?.decisionRevisionIds) !== JSON.stringify(row[2])) return null;
  return found;
}`;
const passageRuntime = String.raw`  const fact = readingQuestionFact(selected,item);
  if (!fact || fact[1] !== term || key.optionId !== item.response.answerOptionId ||
      chosen.optionId === item.response.answerOptionId) return null;
  const passage = item.subjects?.length === 1 && item.subjects[0] === 'word:' + term && fact[2];
  const example = passage && !item.prompt.replace(/[【】\s]/gu,'').includes(passage[7].replace(/\s/gu,''))
    ? { text: passage[7], title: passage[6], reading: key.text } : null;`;
const hostRuntime = String.raw`    readingRelease: release => !!release && release.edition === assessmentV2Module.assessmentReadingEdition &&
      (!assessmentCatalog || assessmentCatalog.revision === release.catalog) &&
      release.dictionary.every(([k,sha]) => D.manifest?.poolFileDigests?.share_alike?.[k]?.sha256 === sha),
    readingSource: (passage,term,reading) => {
      if (!passage || !Array.isArray(D.passages)) return false;
      const [id,token,start,end,from,to,title,sentence] = passage;
      const rows = D.passages.filter(p => p.id === id);
      if (rows.length !== 1) return false;
      const p = rows[0];
      if (p.file !== id + '.json' || p.title !== title || p.pool !== 'original' ||
          p.licence !== 'Bunki original' || p.truncated !== false ||
          p.libraryCandidate || p.private || p.imported || p.personal || p.personalHost ||
          p.userGenerated || p.hidden || p.published === false ||
          ![undefined,'approved'].includes(p.review) || D.libraryDiscoverable?.(p) !== true) return false;
      if (typeof p.text === 'string' && p.text.slice(from,to) !== sentence) return false;
      if (!p.tokens) return true; // self-contained, sealed excerpt from this release
      const t = p.tokens[token];
      return Array.isArray(p.tokens) && t?.s === term && t.b === term && t.r === reading && t.c === true &&
        p.tokens.slice(start,end).map(v => v.s).join('') === sentence;
    },`;

export function project(model, controller, view, host) {
  const { edition, ...body } = model;
  assert.equal(edition, digest(body));
  const { variants, forms, release } = projected(model);
  const engineBody =
    '// Generated reading facts. One catalogue, dictionary and article edition.\n' +
    'export const assessmentReadingEdition = ' +
    js(edition) +
    ';\nconst bundledListedReadings = ' +
    js(variants) +
    ';\n' +
    controllerRuntime;
  const uiBody =
    '// Generated reading facts. Only sealed question identity and admitted excerpts.\n' +
    'const bundledReadingRelease = ' +
    js(release) +
    ';\nconst bundledReadingQuestions = ' +
    js(forms) +
    ';\n' +
    viewRuntime;
  const seal = (kind, content) =>
    '// BEGIN reading-facts/' + kind + '\n' + content + '\n// END reading-facts/' + kind;
  const engine = seal('controller', engineBody),
    ui = seal('view', uiBody);
  const hostGuard = seal(
    'host',
    '    // Host and both reading projections must agree on the same edition.\n' +
      hostRuntime.replace(
        '!!release &&',
        '!!release && release.edition === ' + js(edition) + ' &&',
      ),
  );
  const listed =
    '    return host.listedReading?.(form, question, response, witness) ? witness : null;';
  const cut = '    const contrast = assessmentReadingContrast(selected, item, explanation);';
  const active =
    "    const variant = explanation.verdict === 'incorrect' && explanation.itemId === question.id &&";
  const gate =
    "    if (!example || typeof document.createElement('dialog').showModal !== 'function') return;";
  const alive =
    '      if (!sheet.isConnected || !alive(generation) || host.pending() || whyOpenItemId !== item.id) return false;';
  const eligible =
    '      !READING_PRACTICE_FORMS.has(form?.sha256) || attempt.form?.sha256 !== form.sha256 ||';
  const bridge =
    '    listedReading: (form, item, response, witness) => assessmentV2Module.assessmentListedReading(form, item, response, witness),';
  const summary = '          host.listedReading?.(followup.form, row.item, row.response)).length;';
  const summaryGuard = '          host.readingRelease?.(bundledReadingRelease) &&\n' + summary;
  const gateGuard =
    gate +
    '\n    const proof = readingQuestionFact(selected,item)?.[2];\n' +
    '    const trusted = () => host.readingRelease?.(bundledReadingRelease) && host.readingSource?.(proof,term,example.reading);\n' +
    '    if (!trusted()) return;';
  if ([controller, view, host].some((x) => x.includes('// BEGIN reading-facts/'))) {
    function replaceBlock(path, source, kind, after) {
      const a = '// BEGIN reading-facts/' + kind,
        b = '// END reading-facts/' + kind;
      const i = once(source, a),
        j = once(source, b);
      assert(i < j);
      return patch(path, source, [[source.slice(i, j + b.length), after]]);
    }
    for (const part of [
      summaryGuard,
      gateGuard,
      '      if (!trusted()) return false;',
      passageRuntime,
      '    if (!host.readingRelease?.(bundledReadingRelease)) return null;\n' + listed,
      '    if (!host.readingRelease?.(bundledReadingRelease)) return;\n' + cut,
    ])
      once(view, part);
    once(host, bridge);
    return {
      'reading-facts.patch':
        replaceBlock('assessment-v2-controller.mjs', controller, 'controller', engine) +
        replaceBlock('assessment-view.mjs', view, 'view', ui) +
        replaceBlock('corridor.js', host, 'host', hostGuard),
    };
  }
  const c = patch('assessment-v2-controller.mjs', controller, [
    [
      section(
        controller,
        '// Ambiguous distractors in the retained authored written set.',
        '/** The why-sheet for one item.',
      ),
      engine,
    ],
  ]);
  const v = patch('assessment-view.mjs', view, [
    [
      section(view, '// Current bundled, public written forms only.', 'function kanaBeats(kana)'),
      ui,
    ],
    [
      eligible,
      '      !readingQuestionFact(selected,item) || attempt.form?.sha256 !== form.sha256 ||',
    ],
    [
      section(
        view,
        '  const passage = item.subjects?.length === 1',
        '  return { term, ...change, example };',
      ),
      passageRuntime,
    ],
    [listed, '    if (!host.readingRelease?.(bundledReadingRelease)) return null;\n' + listed],
    [
      active,
      '    const variant = !!assessmentReadingContrast(selected,question,explanation) &&\n' +
        active.replace('    const variant = ', '      '),
    ],
    [cut, '    if (!host.readingRelease?.(bundledReadingRelease)) return;\n' + cut],
    [summary, summaryGuard],
    [gate, gateGuard],
    [alive, alive + '\n      if (!trusted()) return false;'],
  ]);
  const h = patch('corridor.js', host, [[bridge, bridge + '\n' + hostGuard]]);
  return { 'reading-facts.patch': c + v + h };
}
