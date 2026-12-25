// The shelf: open-licence Japanese works from four museums' own published catalogues. wall.mjs holds the ones somebody has looked at.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME } from './store.mjs';

export const HOLDERS = {
  cma: {
    name: 'Cleveland Museum of Art',
    terms: 'CC0 in the museum’s Open Access data',
    page: (n) => `https://www.clevelandart.org/art/${n}`,
    image: (n) => `https://openaccess-cdn.clevelandart.org/${n}/${n}_print.jpg`,
  },
  nmaa: {
    name: 'National Museum of Asian Art, Smithsonian',
    terms: 'CC0 in Smithsonian Open Access',
    page: (n) => `https://asia.si.edu/object/${n}/`,
    image: (_n, key) => `https://smithsonian-open-access.s3-us-west-2.amazonaws.com/media/fs/${key}.jpg`,
  },
  chsdm: {
    name: 'Cooper Hewitt, Smithsonian Design Museum',
    terms: 'CC0 in Smithsonian Open Access',
    page: (_n, key) => `https://collection.cooperhewitt.org/view/objects/asitem/id/${key.split(' ')[1]}`,
    image: (_n, key) => `https://smithsonian-open-access.s3-us-west-2.amazonaws.com/media/chsdm/${key.split(' ')[0]}.jpg`,
  },
  met: {
    name: 'The Metropolitan Museum of Art',
    terms: 'marked public domain (CC0) in the museum’s Open Access data',
    page: (n) => `https://www.metmuseum.org/art/collection/search/${n}`,
    image: null, // ask https://collectionapi.metmuseum.org/public/collection/v1/objects/<number> for primaryImage
  },
};

let rows;
export function shelf() {
  rows ??= readFileSync(join(HOME, 'shelf/works.tsv'), 'utf8')
    .split('\n')
    .slice(1)
    .filter(Boolean)
    .map((line) => {
      const [id, title, maker, date, kind, subjects, width, key] = line.split('\t');
      return { id, title, maker, date, kind, subjects, width, key };
    });
  return rows;
}

export function place(row) {
  const cut = row.id.indexOf('-');
  const holder = HOLDERS[row.id.slice(0, cut)];
  const number = row.id.slice(cut + 1).replaceAll('_', '/'); // a slash can't stand in a file name
  return {
    holder: holder.name,
    number,
    terms: holder.terms,
    page: holder.page(number, row.key),
    image: holder.image?.(number, row.key) ?? null,
  };
}

const STOP = new Set('a an and by for from in of on or the to with de no'.split(' '));
const stem = (t) => t.toLowerCase().replace(/(?:ies)$/u, 'y').replace(/(?<=[a-z]{3})(?:s|es)$/u, '');
const terms = (text) =>
  (text.normalize('NFKD').replace(/\p{M}/gu, '').match(/[a-z0-9]+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/giu) ?? [])
    .map(stem)
    .filter((t) => t.length > 1 && !STOP.has(t));

// The catalogues use their own words. Add a line when a search misses something you know is there.
const ALSO = {
  letter: ['correspondence'], shower: ['rain', 'storm'], indigo: ['blue', 'aizome', 'asa'], warp: ['weave', 'textile'], boro: ['patchwork', 'asa'],
  ghost: ['spirit', 'yurei'], monster: ['yokai', 'demon', 'oni'], lantern: ['lamp'], cherry: ['blossom'], harvest: ['rice', 'field'],
};

let index;
function built() {
  if (index) return index;
  const docs = shelf().map((row) => ({
    row,
    t: terms(row.title),
    s: terms(`${row.subjects} ${row.kind}`),
    m: terms(row.maker),
    ja: `${row.title}${row.maker}`,
  }));
  const df = new Map();
  for (const doc of docs)
    for (const t of new Set([...doc.t, ...doc.s, ...doc.m])) df.set(t, (df.get(t) ?? 0) + 1);
  index = { docs, df };
  return index;
}

/** Ranked word search. Rare words count more, a title counts more than a subject line. Pictures before fragments. */
export function find(query, limit = 12) {
  const { docs, df } = built();
  const wanted = [...new Set(terms(query).flatMap((t) => [t, ...(ALSO[t] ?? [])]))];
  const han = query.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{1,}/gu) ?? [];
  const weight = (t) => Math.log(1 + docs.length / ((df.get(t) ?? 0) + 1));
  const seen = new Set();
  return docs
    .map((doc) => {
      let score = 0;
      for (const t of wanted) {
        if (doc.t.includes(t)) score += 2 * weight(t);
        else if (doc.s.includes(t)) score += weight(t);
        if (doc.m.includes(t)) score += 1.5 * weight(t);
      }
      for (const h of han) if (doc.ja.includes(h)) score += 6;
      if (score && /print|painting|screen|scroll|book|mask|album|calligraphy|drawing/iu.test(doc.row.kind)) score *= 1.15;
      return { ...doc.row, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || Number(b.width) - Number(a.width))
    .filter((row) => {
      const key = `${row.title}|${row.maker}`; // the same print held twice shows once
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}
