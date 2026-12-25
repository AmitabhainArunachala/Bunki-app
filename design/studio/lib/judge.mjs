/* global document */
// A judge gets one folder: the whole card and the whole approved page in phone screens, what the card claims, and a token
// that only an answer about this very version can bring back.
import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataUrl } from './cut.mjs';
import { APPROVED } from './opening.mjs';
import { hashOf, readRecord } from './record.mjs';
import { judgeSheets } from './shots.mjs';

const words = (v) => typeof v === 'string' && v.trim().length > 2;
const list = (v) => Array.isArray(v) && v.every(words);
const yesNo = (v) => typeof v === 'boolean';

/** What an answer holds. One judge may give both halves, or two judges one each. */
const HALVES = {
  design: { first_impression: words, could_read_word: yesNo, stronger_part: words, weaker_part: words, faults: list, holds: yesNo },
  facts: { facts_faults: list, facts_ok: yesNo },
};
const BESIDE = ['stronger_part', 'weaker_part'];
const filled = (v) => v !== undefined && v !== null && v.length !== 0;
const halvesOf = (answer) => Object.keys(HALVES).filter((half) => Object.keys(HALVES[half]).some((field) => filled(answer[field])));

export async function pack(browser, card, lib) {
  const out = join(card.dir, 'build/judge');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'approved'), { recursive: true });
  const shots = join(card.dir, 'build/shots/judge');
  for (const f of readdirSync(shots)) copyFileSync(join(shots, f), join(out, f.replace(/^(\d)/u, 'card-$1')));

  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await page.setContent(`<body style="margin:0"><img style="width:390px;display:block" src="${dataUrl(APPROVED)}">`);
  await page.waitForFunction(() => document.images[0].complete);
  const height = await page.evaluate(() => document.images[0].height);
  const screens = [];
  for (let y = 0; y < height; y += 844) {
    screens.push(`page-${String(screens.length + 1).padStart(2, '0')}.jpg`);
    await page.screenshot({ path: join(out, 'approved', screens.at(-1)), type: 'jpeg', quality: 86, fullPage: true, clip: { x: 0, y, width: 390, height: Math.min(844, height - y) } });
  }
  await page.close();
  for (const [i, f] of (await judgeSheets(browser, join(out, 'approved'), screens)).entries()) copyFileSync(join(out, 'approved', f), join(out, `approved-${i + 1}.jpg`));
  rmSync(join(out, 'approved'), { recursive: true });

  const works = (card.works ?? []).map((id) => lib.by.works.get(id));
  const hands = lib.hands.filter((h) => (card.hands ?? []).includes(h.id));
  writeFileSync(
    join(out, 'claims.md'),
    [
      `# What the page for ${card.word} claims`, '',
      ...(card.claims ?? []).map((c, i) => `${i + 1}. [${c.kind}] ${c.says}\n   Source: ${c.source}`), '',
      '## Works and hands', '',
      ...[...works, ...hands].map((w) => `- ${w.title ?? w.name}: ${w.maker_as_given ?? w.maker ?? w.work}, ${w.date}. ${w.holder}, ${w.number ?? ''}. ${w.page} Terms: ${w.terms}`), '',
      '## Not checked by the maker', '', ...(card.not_checked ?? []).map((n) => `- ${n}`), '',
      '## Machine checks the maker set aside', '', ...(card.known ?? []).map((k) => `- "${k.has}": ${k.why}`), '',
    ].join('\n'),
  );
  const token = randomBytes(6).toString('hex');
  const blank = (half) => Object.fromEntries(Object.entries(HALVES[half]).map(([field, test]) => [field, test === list ? [] : null]));
  writeFileSync(join(out, 'answer.json'), `${JSON.stringify({ token, ...blank('design'), ...blank('facts') }, null, 1)}\n`);
  return { out, token };
}

/** Why an answer can't be taken, or an empty list. */
export function refuse(card, by, answer) {
  const bad = [];
  const plain = (name) => String(name ?? '').normalize('NFKC').trim().toLowerCase();
  if (!plain(card.made_by)) bad.push('card.json has no "made_by", so nobody can tell whether the judge is the maker.');
  if (!plain(by)) bad.push('Say who judged: --by <agent name>.');
  else if (plain(by) === plain(card.made_by)) bad.push(`${by} made this card. Its maker can’t judge it.`);

  const { rows } = readRecord(card.id);
  const from = rows.find((r) => r.step === 'pack' && r.token === answer.token);
  const given = halvesOf(answer);
  if (!answer.token || !from) bad.push(`The answer has no token from a pack of this card. Run: studio judge ${card.id} --pack`);
  else if (from.state !== hashOf(card)) bad.push('The answer is about an older version of the card. Pack it again for a fresh judge.');
  for (const half of given) if (rows.some((r) => r.step === 'judge' && r.token === answer.token && halvesOf(r.answer).includes(half))) bad.push(`This token was already used for an answer on the ${half}. Pack it again for another judge.`);
  if (!given.length) bad.push('The answer is empty.');
  for (const half of given)
    for (const [field, test] of Object.entries(HALVES[half]))
      if (!test(answer[field])) bad.push(BESIDE.includes(field) ? `No comparison with the approved page: "${field}" must say where this page is ${field.split('_')[0]}.` : `"${field}" is missing, or not ${test === yesNo ? 'true or false' : test === list ? 'a list of sentences' : 'words'}.`);
  return bad;
}

/** What goes on the record: the halves that were answered, and nothing else that was in the file. */
export const answered = (answer) => Object.fromEntries(halvesOf(answer).flatMap((half) => Object.keys(HALVES[half]).map((field) => [field, answer[field]])));
