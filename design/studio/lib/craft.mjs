// The plan's craft rules, checked before anything is drawn. Each comes from library/findings.jsonl or from our own trials.
// They hold for cards started with "rules": 2 or higher. Older cards keep the rules they were made under.
import { shelf } from './shelf.mjs';

export const RULES = 2;
export const LEADS = ['picture', 'picture-and-type', 'giant', 'old-writing', 'object', 'column', 'quiet'];
export const JOINS = ['runs-on', 'quiet-passage', 'phrase'];

const lower = (list) => list.slice(Math.floor(list.length / 2));
const lastThird = (list) => list.slice(-Math.max(1, Math.ceil(list.length / 3)));

/** One strip: does it read as a sequence? */
function checkStrip(strip, name) {
  const bad = [];
  const s = strip.sections ?? [];
  if (s.length < 5 || s.length > 10) bad.push(`${name} has ${s.length} sections. A page is five to ten.`);
  s.forEach((x, i) => {
    if (!LEADS.includes(x.kind)) bad.push(`${name}, ${x.id ?? i + 1}: "kind" is one of ${LEADS.join(', ')}.`);
    if (!(x.size > 0 && x.height > 0 && /^#[\da-f]{6}$/iu.test(x.ground ?? '') && x.strength >= 1 && x.strength <= 5 && x.lead))
      bad.push(`${name}, ${x.id ?? i + 1}: needs "lead", "size" and "height" in u, "ground" as #rrggbb, "strength" 1 to 5.`);
    const next = s[i + 1];
    if (!next) return;
    if (x.kind === next.kind && Math.abs(x.size - next.size) < 0.25 * Math.max(x.size, next.size))
      bad.push(`${name}: ${x.id} and ${next.id} lead with the same kind of thing at nearly the same size. Change the kind, or make one a quarter larger.`);
    if (x.strength < 3 && next.strength < 3) bad.push(`${name}: ${x.id} and ${next.id} are both under 3 in strength. Join them, or give one more to do.`);
  });
  if (s.length && s[0].strength !== 5) bad.push(`${name}: the first screen is a 5.`);
  if (s.length && !lastThird(s).some((x) => x.strength >= 4)) bad.push(`${name}: nothing in the last third is a 4 or 5.`);
  return bad;
}

export function checkCraft(card) {
  if (!(card.rules >= 2) || card.tier === 'plain') return [];
  const bad = [];
  const need = (ok, message) => ok || bad.push(message);
  const s = card.sections ?? [];
  const ids = s.map((x) => x.id);

  const strips = card.strips ?? [];
  need(strips.length >= 3, '"strips" needs three whole pages drawn small, each from a different direction, before any CSS. See them with: studio strip <word>');
  need(strips.filter((x) => x.chosen).length === 1, 'Exactly one strip has "chosen": true.');
  need(new Set(strips.map((x) => x.direction)).size === strips.length, 'Each strip starts from a different one of the "directions".');
  need(strips.every((x) => x.why?.length > 20), 'Each strip says in "why" what it does better or worse than the others, seen side by side.');
  strips.forEach((x, i) => bad.push(...checkStrip(x, `Strip ${i + 1}`)));
  const chosen = strips.find((x) => x.chosen);
  if (chosen) need((chosen.sections ?? []).map((x) => x.id).join() === ids.join(), 'The chosen strip and "sections" don’t list the same sections in the same order. Bring the strip up to date and look at it again.');

  s.forEach((x, i) => {
    need(x.feeling, `Section ${x.id}: "feeling", in a word.`);
    if (x.feeling && s[i + 1]?.feeling === x.feeling) bad.push(`Sections ${x.id} and ${s[i + 1].id} have the same feeling. Join them, or let one turn.`);
    for (const id of x.works ?? []) {
      need((card.works ?? []).includes(id), `Section ${x.id} uses ${id}, which isn't in "works".`);
      need(x.shows?.length > 15, `Section ${x.id}: "shows" says what its picture tells that the words don't.`);
    }
    need(x.ground_from, `Section ${x.id}: "ground_from" is the id of the work its colour was taken from, or "meaning: " and why the word asks for this colour.`);
    if (x.kind === 'quiet') need(x.left_behind, `Section ${x.id} is quiet: "left_behind" names the one thing in it that somebody has just used or is about to use. With no such thing, close the space.`);
  });

  if (card.tier === 'picture') {
    const at = new Map();
    for (const x of s) for (const id of x.works ?? []) at.set(id, [...(at.get(id) ?? []), x]);
    const used = [...at.keys()];
    need(used.length >= 4 && used.length <= 8, `The page stands on ${used.length} works. It takes four to seven, eight at most.`);
    need(new Set(lower(s).flatMap((x) => x.works ?? [])).size >= 2, 'Fewer than two works are in the lower half. That is where pages run out.');
    for (const [id, list] of at)
      if (list.length > 1 && new Set(list.map((x) => x.shows)).size < list.length) bad.push(`${id} is on ${list.map((x) => x.id).join(' and ')} and shows the same thing. A second crop must show something new.`);
    need(Array.isArray(card.keep_clear), '"keep_clear" lists every eye, face and flower heart that type comes near: {"section","what","box":[x,y,w,h]} in u inside the section. An empty list says you looked and there are none.');
  }
  const last = lastThird(ids);
  need(card.kept_back?.what && last.includes(card.kept_back?.until), '"kept_back" is the one thing the opening doesn’t give away: {"what","until"}, and "until" is a section in the last third.');
  const joins = card.joins ?? [];
  need(joins.length >= 2, '"joins" needs two places where something crosses from one section to the next: {"above","below","how","what"}.');
  for (const j of joins) {
    need(JOINS.includes(j.how), `Join ${j.above} to ${j.below}: "how" is ${JOINS.join(', ')}.`);
    need(ids.includes(j.above) && ids[ids.indexOf(j.above) + 1] === j.below, `Join ${j.above} to ${j.below}: these aren't neighbours, top one first.`);
  }
  need(card.breaks_habit?.section && card.breaks_habit?.habit, '"breaks_habit" names the one section that does what our pages never do, and which habit it breaks.');
  need(card.ending?.length > 20, '"ending" says how the last section comes back to the opening with one thing changed by the word.');
  // From 五つ: two blind judges kept the page made with our lessons, and both said the plainer one taught better.
  need(card.teaches?.rule?.length > 15 && ids.includes(card.teaches?.section), '"teaches" holds the one plain line on the page that says how the word is used ("rule", exactly as printed) and its "section".');
  need(card.teaches?.not?.length > 3, '"teaches.not" is what the page sets beside the word so that nobody takes one for the other: a near word, or the case where this word is wrong.');
  const far = card.refs?.far ?? [];
  const known = new Set(shelf().map((r) => r.id));
  need(far.length >= 2 && far.every((r) => known.has(r.id) && r.take && r.leave), '"refs.far" names the two far works that context gave you, each with what you "take" and what you "leave".');
  return bad;
}
