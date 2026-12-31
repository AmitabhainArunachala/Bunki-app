/**
 * The articles of a day, laid beside the sealed shelf without a new build.
 *
 * A host that has day folders says so in the answer the app reads anyway (api/voice-route.json, "dayArticles": the
 * address of their list; services/day-articles/node.mjs). The page reads that one small answer at its start; where it names
 * no list, nothing else is asked for and the shelf is the shipped catalogue alone. Everything of a day lies under api/, which the service worker always hands to the
 * network, so a day needs no place in the release.
 *
 * A day is taken whole or not at all: one row that is not right leaves its day out, and the shelf opens without it.
 * What was read once is kept in a cache of this page's own and opens without a connection.
 */
import { addDayWords } from './article-words.mjs';
import { hostOffline, hostRoutes } from './host.mjs';
import { registerEnglishEditions } from './reader-english.mjs';

export const DAY_LIST = 'api/day-articles/index.json';
export const DAY_KIND = 'bunki-day-articles';
const DAY_CACHE = 'bunki-day-articles';
const DAY_WAIT_MS = 800;
const DAY_DATE = /^\d{4}-\d\d-\d\d$/u;
const DAY_FILE_NAME = /^[a-z0-9][a-z0-9_-]*\.json$/u;
const DAY_PICTURE_NAME = /^pictures\/[a-z0-9][\w-]*\.(?:webp|png|jpe?g|avif)$/u;

const dayText = (value) => typeof value === 'string' && value.trim() !== '';
const dayWeb = (value) => typeof value === 'string' && /^https?:\/\/\S+$/u.test(value);
const dayPicture = (pic) => !!pic && DAY_PICTURE_NAME.test(pic.src) && dayText(pic.alt) && pic.w > 0 && pic.h > 0;

/** Whether a row can stand on the shelf and in the reader as it is. A field of another kind than it should be throws. */
function wholeDayRow(row) {
  const { day } = row || {};
  return !!row && dayText(row.id) && dayText(row.title) && dayText(row.titleEn) && DAY_FILE_NAME.test(row.file) && dayText(row.source) &&
    dayText(row.pool) && dayText(row.licence) && dayText(row.attribution) && DAY_DATE.test(row.date) && row.chars > 0 &&
    !!row.grading && !!row.readingFacets && (!row.picture || dayPicture(row.picture)) &&
    !!day && Array.isArray(day.sources) && day.sources.length > 0 &&
    day.sources.every((one) => Array.isArray(one) && dayText(one[0]) && dayText(one[1]) && dayWeb(one[2])) &&
    (day.pictures || []).every(dayPicture) && (day.silent || []).every(dayText);
}

/** The days of a list that are whole: [{ day, articles, words, ways }]. Anything else in it is left out. */
export function wholeDays(list) {
  if (list?.schemaVersion !== 1 || list.kind !== DAY_KIND || !Array.isArray(list.days)) return [];
  return list.days.filter((one) => {
    try {
      return !!one && DAY_DATE.test(one.day) && Array.isArray(one.articles) && one.articles.length > 0 &&
        one.articles.every(wholeDayRow) && (one.words || []).every(Array.isArray) && (one.ways || []).every(Array.isArray);
    } catch { return false; } // it hides itself, never the days beside it
  });
}

const dayCache = () => globalThis.caches?.open(DAY_CACHE).catch(() => null) ?? Promise.resolve(null);

/** One file of a day: from the network, and from what this page kept where there is none. */
async function dayFile(path) {
  const cache = await dayCache();
  const address = new URL(path, document.baseURI).href;
  if (hostOffline(globalThis)) {
    const kept = await cache?.match(address);
    if (kept) return kept;
    throw new TypeError('Day article unavailable offline');
  }
  try {
    const response = await fetch(address, { cache: 'no-cache' });
    if (response.ok) await cache?.put(address, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    const kept = await cache?.match(address).catch(() => null);
    if (kept) return kept;
    throw error;
  }
}

/** The host's list, or null. A host that answers and names no days takes back what was kept of them. */
async function askDayHost() {
  if (window.__CORRIDOR_BUNDLE__ || window.__CORRIDOR_STANDALONE__ === true || !/^https?:$/u.test(location.protocol)) return null;
  if (hostOffline(globalThis)) return keptDayList();
  let named = DAY_LIST;
  try {
    const answer = await hostRoutes(globalThis, new URL('api/voice-route.json', document.baseURI).href);
    named = answer?.dayArticles === DAY_LIST ? DAY_LIST : '';
  } catch (error) { /* no connection: what was kept of the days, if anything */
    if (error?.name === 'AbortError') return keptDayList();
    const cache = await dayCache();
    if (!(await cache?.match(new URL(DAY_LIST, document.baseURI).href).catch(() => null))) return null;
  }
  if (!named) {
    if (await globalThis.caches?.has(DAY_CACHE).catch(() => false)) await caches.delete(DAY_CACHE).catch(() => {});
    return null;
  }
  const response = await dayFile(named);
  return response.ok ? response.json() : null;
}

/** What the page kept of the list at an earlier visit, for a host that is slow to answer. */
async function keptDayList() {
  const kept = await (await dayCache())?.match(new URL(DAY_LIST, document.baseURI).href).catch(() => null);
  return kept ? kept.json() : null;
}

// The local preview index is about 700 KiB. Its early request, headers and body share
// one budget. Only the caller may install a result, and only before this wait ends.
export async function libraryCandidateIndex(ask, path) {
  const controller = new AbortController();
  let timer;
  try {
    const limit = new Promise((done) => {
      timer = setTimeout(() => { done(null); controller.abort(); }, 4000);
    });
    const read = async () => {
      const response = await ask(path, controller.signal);
      return response?.ok && !controller.signal.aborted ? response.json() : null;
    };
    return await Promise.race([read(), limit]);
  } finally { clearTimeout(timer); }
}

let daysAsked = null;
/** The whole days of this host, asked for once a visit, together with the boot's own first requests, so that the shelf
 * does not wait for them; their words go to the dictionary's own list on the way. */
export function dayArticles() {
  return (daysAsked ||= (async () => {
    try {
      const late = Symbol('late');
      let timer;
      const list = await Promise.race([askDayHost(), new Promise((done) => { timer = setTimeout(done, DAY_WAIT_MS, late); })]);
      clearTimeout(timer);
      const days = wholeDays(list === late ? await keptDayList() : list);
      return days.filter((day) => {
        try { addDayWords(day.words, day.ways); return true; } catch { return false; }
      });
    } catch { return []; }
  })());
}

const daySilent = new Set();
/** A line the voice will not say: it has no recording and gets none. What holds such a line cannot be heard whole and has
 * no button (voice-layer.mjs, which hands over its own rule for what of a line is spoken). */
export const neverHeard = (line, spoken) => daySilent.size > 0 && daySilent.has(spoken(line));

/** The days' rows join the catalogue the page read. An id or a file the shelf has already stays the shelf's. */
export async function installDayArticles(D) {
  const ids = new Set(D.passages.map((p) => p.id)), files = new Set(D.passages.map((p) => p.file));
  const rows = [];
  for (const { day, articles } of await dayArticles()) {
    for (const row of articles) {
      if (ids.has(row.id) || files.has(row.file)) continue;
      ids.add(row.id);
      files.add(row.file);
      const at = (path) => `api/day-articles/${day}/${path}`;
      const p = { ...row, ...(row.picture ? { picture: { ...row.picture, src: `../${at(row.picture.src)}` } } : {}),
        day: { ...row.day, pictures: (row.day.pictures || []).map((pic) => ({ ...pic, src: at(pic.src) })) } };
      // where its text and its English come from (corridor.js, bundledArticle and ensureArticleEnglish); not part of the record
      Object.defineProperties(p, {
        dayBody: { value: () => dayFile(at(row.file)).then((res) => {
          if (!res.ok) throw new Error(`${at(row.file)} → ${res.status}`);
          return res.json();
        }) },
        dayEnglish: { value: () => dayFile(at(`en/${row.file}`)) },
      });
      for (const line of row.day.silent || []) daySilent.add(line);
      rows.push(p);
    }
  }
  if (!rows.length) return;
  registerEnglishEditions(rows);
  D.passages.push(...rows);
}

/** Whose English stands beside an article: Bunki's, or the publisher's own. */
export const englishCredit = (p, tx) => (p.day?.englishBy
  ? tx(`${p.day.englishBy} の英語版`, `The publisher's own, ${p.day.englishBy}`)
  : 'Bunki');

const DAY_LOOKS = { print: ['静かな版画', 'Quiet print'], bold: ['大胆', 'Bold'] };

/** The foot of a day's article: what it rests on, and an answer that reaches its makers. Nothing for any other article. */
export function dayArticleFoot(p, { el, tx }) {
  if (!p?.day) return [];
  const { note, sources, pictures, silent = [] } = p.day;
  const foot = el('section', 'day-foot');
  foot.dataset.dayFoot = p.id;
  foot.setAttribute('aria-label', tx('出典と感想', 'Sources and your answer'));
  const said = el('p', 'day-said');
  said.setAttribute('role', 'status');
  const answer = async (kind, value) => {
    let kept = false;
    try {
      const response = await fetch(new URL('api/day-articles/answers', document.baseURI).href, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: p.adaptation?.basedOn || p.id, kind, value }),
      });
      kept = response.ok && (await response.json()).kept === true;
    } catch { /* told below */ }
    said.textContent = kept ? tx('ありがとうございます。', 'Thank you.')
      : tx('届きませんでした。もう一度押してください。', 'That did not arrive. Please press again.');
    return kept;
  };
  const button = (label) => {
    const b = el('button', 'day-button', label);
    b.type = 'button';
    return b;
  };
  /** Buttons of which one holds: it is marked only when the answer has arrived. */
  const choice = (pairs) => pairs.map(([label, kind, value]) => {
    const b = button(label);
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', async () => {
      if (!(await answer(kind, value))) return;
      for (const other of buttons.get(kind === 'picture' ? 'picture' : 'more')) other.setAttribute('aria-pressed', String(other === b));
    });
    return b;
  });
  const buttons = new Map();
  if (note) foot.append(el('p', 'day-note', note));
  if (silent.length) foot.append(el('p', 'day-note', tx(`声のサービスが読まない文が${silent.length}つあります。朗読ではとばします。`,
    `The voice service will not say ${silent.length} line${silent.length === 1 ? '' : 's'} of this article. Listen passes over them.`)));
  if (pictures.length > 1) {
    const looks = choice(pictures.map((pic) => [tx(...(DAY_LOOKS[pic.kind] || [pic.kind, pic.kind])), 'picture', pic.kind]));
    buttons.set('picture', looks);
    const row = el('div', 'day-pictures');
    pictures.forEach((pic, at) => {
      const figure = el('figure');
      const img = el('img');
      Object.assign(img, { src: pic.src, alt: pic.alt, width: pic.w, height: pic.h, loading: 'lazy' });
      figure.append(img, looks[at]);
      row.append(figure);
    });
    foot.append(el('h3', 'day-head', tx('どちらの絵が合いますか', 'Which picture suits it?')), row);
  }
  const list = el('ul', 'day-sources');
  for (const [title, who, address] of sources) {
    const link = el('a', 'inline-link', title);
    Object.assign(link, { href: address, target: '_blank', rel: 'noreferrer' });
    const item = el('li');
    item.append(link, ' ', el('small', null, who));
    list.append(item);
  }
  buttons.set('more', choice([[tx('こういう記事をもっと', 'More like this'), 'more', 'yes'], [tx('これは好みではない', 'Not for me'), 'not', 'yes']]));
  const wish = el('div', 'day-row');
  wish.append(...buttons.get('more'));
  const box = el('textarea', 'day-remark');
  box.rows = 3;
  box.placeholder = tx('ひとこと', 'Anything you want to say about it');
  box.setAttribute('aria-label', tx('ひとこと', 'Your remark'));
  const send = button(tx('送る', 'Send'));
  send.addEventListener('click', async () => {
    const words = box.value.trim();
    if (words && (await answer('remark', words)) && box.value.trim() === words) box.value = '';
  });
  foot.append(el('h3', 'day-head', tx('参考にしたもの', 'Sources')), list, wish, box, send, said);
  return [foot];
}
