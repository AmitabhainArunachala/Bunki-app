/* global URL */
/**
 * The tests that decide in the making of a day's articles: plain functions over plain files, so that any model can be
 * exchanged for another. Each returns the faults it found, in words a writer can act on; an empty list passes.
 */
import { createHash } from 'node:crypto';

/** Programs that sites name when they tell AI to stay out. A site that shuts out one of them is left alone. */
const AI_NAMES =
  /gptbot|chatgpt|oai-searchbot|claude|anthropic|ccbot|google-extended|perplexity|applebot-extended|ai2bot|cohere/iu;

/** What a robots.txt says to us about one address: { open, why }. Read before anything else of the site is opened. */
export function robotsSays(text, path = '/') {
  if (/<html/iu.test(text.slice(0, 900))) return { open: false, why: 'its rules cannot be read' };
  const groups = [];
  let names = [];
  let rules = [];
  const close = () => {
    if (names.length) groups.push({ names, rules });
    names = [];
    rules = [];
  };
  for (const line of text.split('\n')) {
    const [, key, value] = /^\s*([\w-]+)\s*:\s*([^#]*)/u.exec(line) || [];
    const name = key?.toLowerCase();
    if (name === 'user-agent') {
      if (rules.length) close();
      names.push(value.trim());
    } else if ((name === 'disallow' || name === 'allow') && value.trim())
      rules.push({ allow: name === 'allow', at: value.trim() });
  }
  close();
  const covers = ({ at }) =>
    new RegExp(
      `^${at
        .replace(/[.+?^{}()|[\]\\]/gu, '\\$&')
        .replace(/\*/gu, '.*')
        .replace(/\$$/u, '\u0000')
        .replace(/\$/gu, '\\$')
        .replace('\u0000', '$')}`,
      'u',
    ).test(path);
  for (const { names: who, rules: said } of groups) {
    const ours = who.find((one) => AI_NAMES.test(one)) ?? who.find((one) => one === '*');
    if (!ours) continue;
    // the longest rule that covers the address decides; a tie is settled for "allow" (RFC 9309)
    const [rule] = said
      .filter(covers)
      .sort((a, b) => b.at.length - a.at.length || Number(b.allow) - Number(a.allow));
    // a site that shuts an AI program out of everything means all of them, whatever the one address
    const all = ours !== '*' && said.some((one) => !one.allow && one.at === '/');
    if (all || (rule && !rule.allow)) return { open: false, why: `it tells ${ours} to stay out` };
  }
  return { open: true, why: '' };
}

const hostOf = (address) => {
  try {
    return new URL(address).hostname;
  } catch {
    return '';
  }
};
/** Two addresses of one site are one source, with or without www. */
const siteOf = (address) => hostOf(address).replace(/^www\./u, '');
export const sourceHosts = (facts) => [
  ...new Set((facts.sources || []).map((one) => hostOf(one.url)).filter(Boolean)),
];

/** The file of facts: every claim has its source; a main one has two that are independent, or names its single one. */
export function factsFaults(facts, isOpen = () => true) {
  const faults = [];
  const sources = new Map((facts.sources || []).map((one) => [one.id, one]));
  for (const one of sources.values()) {
    if (!one.title || !one.who || !hostOf(one.url))
      faults.push(`source ${one.id}: title, publisher or address is missing`);
    else if (!isOpen(hostOf(one.url)))
      faults.push(`source ${one.id}: ${hostOf(one.url)} may not be opened by a program`);
  }
  if (new Set((facts.sources || []).map((one) => siteOf(one.url))).size < 2)
    faults.push('fewer than two independent sources');
  if (!facts.claims?.length) faults.push('no claim is written down');
  for (const claim of facts.claims || []) {
    const from = (claim.from || []).map((id) => sources.get(id));
    if (!from.length || from.includes(undefined)) faults.push(`no known source: ${claim.text}`);
    else if (claim.main && !claim.named && new Set(from.map((one) => siteOf(one.url))).size < 2)
      faults.push(`a main point with one source, which the text has to name: ${claim.text}`);
  }
  return faults;
}

const plain = (text) => String(text).normalize('NFKC').replace(/\s+/gu, '');
const numbers = (text) =>
  [
    ...plain(text)
      .replace(/(\d),(?=\d{3})/gu, '$1')
      .matchAll(/\d+(?:\.\d+)?/gu),
  ].map((one) => one[0]);

/** "日本語の文。|Its English." line by line, an empty line between paragraphs: { text, lines, english, faults }. */
export function readLines(lines) {
  const faults = [];
  const english = [];
  const printed = [];
  const paragraphs = String(lines || '')
    .trim()
    .split(/\n\s*\n/u)
    .map((part) =>
      part
        .split('\n')
        .map((line) => {
          const cut = line.split('|');
          if (cut.length !== 2 || !cut[0].trim() || !cut[1].trim())
            faults.push(`a line without its English: ${line}`);
          english.push((cut[1] || '').trim());
          printed.push(cut[0].trim());
          return cut[0].trim();
        })
        .join(''),
    );
  return { text: paragraphs.join('\n\n'), lines: printed, english, faults };
}

/** Runs of a text that a source has too, word for word. `names`: titles and names that may stand in both. */
export function sharedWording(text, pages, { names = [], length = 18 } = {}) {
  let own = plain(text);
  for (const name of names
    .map(plain)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length))
    own = own.replaceAll(name, '\n');
  const found = [];
  for (const page of pages.map(plain)) {
    for (let at = 0; at + length <= own.length; at++) {
      let run = own.slice(at, at + length);
      if (run.includes('\n') || !page.includes(run)) continue;
      while (
        at + run.length < own.length &&
        own[at + run.length] !== '\n' &&
        page.includes(run + own[at + run.length])
      )
        run += own[at + run.length];
      if (!found.includes(run)) found.push(run);
      at += run.length - 1;
    }
  }
  return found;
}

/** A draft against its facts and the pages it rests on: nothing copied, no number or quotation without its place there. */
export function draftFaults(draft, facts, pages) {
  const faults = [];
  const claims = new Set((facts.claims || []).flatMap((claim) => numbers(claim.text)));
  const said = (facts.quotes || []).map((one) => ({ ...one, ja: plain(one.ja) }));
  const sources = pages.map(plain);
  for (const one of said)
    if (!sources.some((page) => page.includes(plain(one.original))))
      faults.push(`not in a source: “${one.original}”`);
  for (const [title, lines] of [
    [draft.title, draft.lines],
    [draft.easyTitle, draft.easyLines],
  ]) {
    const { text, faults: broken } = readLines(lines);
    faults.push(...broken);
    if (!title || !text) faults.push('a title or a text is missing');
    for (const number of new Set(numbers(`${title}${text}`)))
      if (!claims.has(number)) faults.push(`the number ${number} stands in no claim`);
    for (const [, quote] of plain(text).matchAll(/「([^「」]{9,})」/gu)) {
      const known = [...said.map((one) => one.ja), ...(facts.names || []).map(plain)];
      if (!known.includes(quote) && !sources.some((page) => page.includes(quote)))
        faults.push(`a quotation no source has: 「${quote}」`);
    }
    for (const run of sharedWording(text, pages, {
      names: [...(facts.names || []), ...said.map((one) => one.ja)],
    }))
      faults.push(`word for word as in a source: ${run}`);
  }
  if (!draft.titleEn || !draft.easyTitleEn) faults.push('an English title is missing');
  return faults;
}

/** The mark of one text: a check names the text it read by it. */
export const digestOf = (draft) => createHash('sha256').update(JSON.stringify(draft)).digest('hex');

/** The reading by another model family: it is another one, and nothing it found is still open. */
export function reviewFaults(review, draft) {
  if (!review?.by || !draft?.by) return ['it is not written down who wrote and who checked'];
  if (review.by === draft.by) return ['the checker is of the writer’s own family'];
  if (review.of && review.of !== digestOf(draft)) return ['the check was of another text'];
  if (!Array.isArray(review.findings)) return ['the check left no list of findings'];
  return review.findings
    .filter((one) => one.open !== false)
    .map((one) => `${one.where || ''}: ${one.why || one}`);
}

/** The topics in the order the reader's answers put them, and why: [{ topic, score, more, not }]. */
export function topicOrder(topics, answers, topicOf) {
  const last = new Map();
  for (const one of answers)
    if (one.kind === 'more' || one.kind === 'not') last.set(one.id, one.kind);
  const count = (topic, kind) =>
    [...last].filter(([id, said]) => said === kind && topicOf(id) === topic).length;
  return topics
    .map((topic) => ({ topic, more: count(topic, 'more'), not: count(topic, 'not') }))
    .map((one) => ({ ...one, score: one.more - one.not }))
    .sort((a, b) => b.score - a.score);
}
