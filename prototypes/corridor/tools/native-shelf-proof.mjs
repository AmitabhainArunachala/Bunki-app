import assert from 'node:assert/strict';

// The heading is display copy. Only the original index row owns the cited title and translation.
export function nativeHeading(row) {
  const heading = row.editorialHeading;
  if (!heading) return { ja: row.title, en: row.titleEn };
  for (const key of ['id', 'title', 'titleEn'])
    assert.equal(heading[key], row[key], `${row.id}: display heading has the wrong ${key}`);
  for (const key of ['ja', 'en'])
    assert(typeof heading[key] === 'string' && heading[key].trim(), `${row.id}: missing ${key} heading`);
  return { ja: heading.ja, en: heading.en };
}

// The source keeps the catalogue's film identifiers. Their printed forms occupy the
// same coordinates, including empty slots where a parenthetical identifier was elided.
function printedSurfaces({ source, id, tokens }) {
  const text = tokens.map(token => token.s);
  assert(text.every(surface => typeof surface === 'string' && surface.length), 'Missing source spelling');
  if (source !== 'bunki-original-reading-catalog' || !/^bunki-essay-n[12]-/u.test(id)) return text;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== 'V' || !/^[1-5]$/u.test(text[i + 1])) continue;
    const left = tokens[i - 1]?.s ?? '', right = tokens[i + 2]?.s ?? '';
    if (/[\p{Script=Latin}\d_]$/u.test(left) || /^[\p{Script=Latin}\d_]/u.test(right)) continue;
    if (left === '（' && right === '）' && ['動画', '映像'].includes(tokens[i - 2]?.s)) {
      text.fill('', i - 1, i + 3);
    } else if (left === 'の' || left === '動画') {
      text[i] = left === 'の' ? '動画' : '';
      text[i + 1] = '';
    } else {
      text[i] = 'この';
      text[i + 1] = '映像';
    }
  }
  return text;
}

// Derive every expected reader span from the article and the core dictionary, without
// asking the DOM which pieces to join. No span can consume a paragraph boundary.
export function nativeReadingPlan(body, dictionary, articleSenses = {}) {
  const { tokens } = body;
  const text = printedSurfaces(body);
  const breaks = new Set(body.paras);
  const kana = s => s.replace(/[ァ-ヶ]/gu, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  const number = i => /^[0-9０-９〇一二三四五六七八九十百千万億兆]+$/u.test(text[i]);
  const katakana = i => tokens[i]?.p === '名詞' && /^[\p{Script=Katakana}ー]{2,}$/u.test(text[i]);
  const readings = text.map((s, i) => s === tokens[i].s ? tokens[i].r : ({ 動画: 'どうが', 映像: 'えいぞう' })[s]);
  // 265c856 extends a written compound to hiragana affixes (お茶, お父さん).
  // A kana noun or particle remains separate, and a kana-only run is never joined.
  const written = i => /^[\p{Script=Han}々〆ヶ]+$/u.test(text[i]);
  const affix = i => ['接頭辞', '接尾辞'].includes(tokens[i].p) && /^\p{Script=Hiragana}+$/u.test(text[i]);
  const piece = i => readings[i] && !number(i) && (affix(i) || (written(i) &&
    (text[i] !== tokens[i].s || ['名詞', '接頭辞', '接尾辞', '形状詞'].includes(tokens[i].p))));
  const spans = [];
  let prefix = false;
  for (let i = 0; i < tokens.length; i++) {
    if (breaks.has(i) || !piece(i)) prefix = false;
    if (!text[i]) continue;
    let end = i;
    if (katakana(i)) {
      let last = i;
      while (!breaks.has(last + 1) && katakana(last + 1)) last++;
      if (tokens.slice(i, last + 1).some(token => !token.c)) end = last;
    } else if (piece(i) && !prefix) {
      const counter = !breaks.has(i) && number(i - 1);
      for (let j = i + 1; j < i + 4 && !breaks.has(j) && piece(j); j++) {
        if (counter && j === i + 1) continue;
        if (!text.slice(i, j + 1).some((_, offset) => written(i + offset))) continue;
        const entry = dictionary[text.slice(i, j + 1).join('')];
        if (entry?.r && kana(entry.r) === kana(readings.slice(i, j + 1).join(''))) end = j;
      }
      prefix = end === i && written(i) && tokens[i].p === '接頭辞';
    }
    // A source position with an article-specific sense must keep its own lookup target.
    // Derive these boundaries from the sidecar, independently of the runtime offset table.
    if (end > i && text.slice(i, end + 1).some((_, k) => Object.hasOwn(articleSenses, i + k))) {
      for (let at = i; at <= end; at++) spans.push({ start: at, end: at, text: text[at] });
    } else spans.push({ start: i, end, text: text.slice(i, end + 1).join('') });
    i = end;
  }
  return spans;
}

export function checkNativeReading(expected, actual) {
  assert.equal(actual.length, expected.length, 'Wrong number of printed reader words');
  for (const [index, span] of expected.entries())
    assert.deepEqual(actual[index], span, `Reader word at source positions ${span.start}–${span.end}`);
}

// The first English observation pins the source position and each ruby segment of the
// printed word. Keep those exact segments through the slip, the full entry and Back.
export function nativeStageMatches(state, expected) {
  return state.index === expected.occurrenceIndex && state.surface === expected.surface &&
    state.ruby.length === expected.readingSegments.length &&
    state.ruby.every((row, index) => row.visible && row.text === expected.readingSegments[index]);
}

// A daily recommendation shares a row's markup and owns a separate section.
export function storyVariant({ className, today }) {
  const classes = className.split(/\s+/u);
  const lead = classes.includes('story-lead');
  const row = classes.includes('story-row');
  if (lead === row || (lead && today)) return null;
  return today ? 'today' : lead ? 'lead' : 'row';
}

// A matching total alone cannot detect a duplicate replacing a missing story. A candidate
// is a separate, labelled row after all of the curated readings, including today's picks.
export function nativeShelfIssues(cards, { stories, candidates, day, picks, label }) {
  const issues = [];
  const expected = new Map();
  for (const [ids, candidate] of [[stories, false], [candidates, true]]) {
    for (const id of ids) {
      if (!id || expected.has(id)) issues.push(`invalid or repeated catalog id ${id}`);
      expected.set(id, candidate);
    }
  }
  if (cards.filter((card) => card.today).length !== picks) issues.push('wrong number of daily picks');
  if (cards.filter((card) => storyVariant(card) === 'lead').length !== 1) issues.push('expected one lead');
  let reachedCandidates = false;
  for (const card of cards) {
    const { id, candidate, labels } = card;
    if (!storyVariant(card)) issues.push(`unknown card variant ${id}`);
    if (card.today ? card.day !== day || candidate : card.day !== null)
      issues.push(`wrong daily section for ${id}`);
    if (candidate && (labels.length !== 1 || labels[0] !== label))
      issues.push(`expected a single ${label} label for ${id}`);
    if (!expected.has(id)) issues.push(`extra or repeated ${id}`);
    else if (expected.get(id) !== candidate) issues.push(`wrong ${label} label for ${id}`);
    if (reachedCandidates && !candidate) issues.push(`curated story ${id} follows a 候補 card`);
    reachedCandidates ||= candidate;
    expected.delete(id);
  }
  for (const [id, candidate] of expected) issues.push(`missing ${candidate ? '候補 ' : ''}${id}`);
  return issues;
}

// The app reads just the head. Count what its reader received, without cloning or draining the body.
function watchIdentity(url) {
  const fetch = window.fetch.bind(window), reads = [];
  window.__nativeIdentityReads = reads;
  window.fetch = (input, ...options) => {
    const answer = fetch(input, ...options);
    if (new URL(input?.url ?? input, document.baseURI).href !== url) return answer;
    const seen = { received: 0, cancelled: 0 };
    reads.push(seen);
    return answer.then(response => {
      seen.status = response.status;
      if (response.url !== url || response.status !== 200 || !response.body) return response;
      const body = response.body, open = body.getReader.bind(body);
      body.getReader = (...args) => {
        const reader = open(...args), read = reader.read.bind(reader), cancel = reader.cancel.bind(reader);
        let head = '';
        const decoder = new TextDecoder();
        reader.read = async (...args) => {
          const part = await read(...args);
          if (!part.done) {
            seen.received += part.value.byteLength;
            if (head.length < 65536) head += decoder.decode(part.value.subarray(0, 65536 - head.length), { stream: true });
          }
          return part;
        };
        reader.cancel = (...args) => {
          seen.gitSha = /"gitSha":\s*"([a-f0-9]{40})"/u.exec(head)?.[1];
          seen.artifactSha256 = /"artifactSha256":\s*"([a-f0-9]{64})"/u.exec(head)?.[1];
          seen.cancelled++;
          return cancel(...args);
        };
        return reader;
      };
      return response;
    });
  };
}

// maintenanceServedBuild stops a stream after its two fields, which may leave a
// failed fetch in Chromium even after an HTTP 200. Keep the failure unless it
// is that exact request. Prove that the app received both fields on each page.
export async function attachIdentityAudit(page, base, expected, noise) {
  const url = base + '/build-identity.json';
  const responses = new Set();
  const aborts = new Map();
  await page.addInitScript(watchIdentity, url);
  page.on('response', (response) => {
    const request = response.request();
    if (response.status() === 200 && request.url() === url && request.method() === 'GET' &&
        request.resourceType() === 'fetch' && request.frame() === page.mainFrame())
      responses.add(request);
  });
  page.on('requestfailed', (request) => {
    const text = request.failure()?.errorText ?? '';
    if (text === 'net::ERR_ABORTED' && responses.has(request)) {
      aborts.set(request, (aborts.get(request) ?? 0) + 1);
      console.log('Identity stream cancelled', text, request.url());
      return;
    }
    noise.push({kind:'requestfailed',text:request.url()+' '+text});
  });
  return async function prove(documentNumber) {
    await page.waitForFunction(
      () => window.__nativeIdentityReads?.some(read => read.cancelled > 0),
      null,
      {timeout: 15000}
    );
    const reads = await page.evaluate(()=>window.__nativeIdentityReads);
    assert.equal(responses.size, documentNumber, 'identity response count mismatch');
    assert.equal(reads.length, 1, 'identity read count mismatch');
    const [read] = reads;
    assert.equal(read.status, 200, 'identity status mismatch');
    assert(read.received > 0, 'identity bytes received missing');
    assert.equal(read.cancelled, 1, 'identity cancellation count mismatch');
    for (const count of aborts.values())
      assert.equal(count, 1, 'duplicate identity abort notification');
    assert(/^[a-f0-9]{40}$/u.test(expected.gitSha), 'identity expected git SHA malformed');
    assert(/^[a-f0-9]{64}$/u.test(expected.artifactSha256), 'identity expected artifact SHA malformed');
    assert.equal(read.gitSha, expected.gitSha, 'identity git SHA mismatch');
    assert.equal(read.artifactSha256, expected.artifactSha256, 'identity artifact SHA mismatch');
    console.log('identity proof', {responses: responses.size, aborts: aborts.size, read});
    return reads;
  };
}
