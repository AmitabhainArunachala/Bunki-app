/**
 * Resolve each expression in its complete article. An excerpt carries a
 * projection of that decision, never a fresh guess made at a clipped edge.
 * No membership, token reading or choice is written back to the learner.
 */
import { resolveCalendarReadings, calendarAllowsWord } from './calendar-readings.mjs';

const plans = new WeakMap();
const signature = t => [t.s,t.b,t.r,t.c,t.f,t.p,t.p2,t.pos2,t.rs,t.seq,t.sense];
const stream = tokens => Array.isArray(tokens) && tokens.length > 0 &&
  tokens.every(t => t && typeof t.s === 'string' && t.s.length > 0);
function resolve(tokens, text, breaks, rubySource) {
  if (!stream(tokens)) return null;
  const stamp = JSON.stringify([text,breaks,rubySource,tokens.map(signature)]);
  const prior = plans.get(tokens);
  if (prior && prior.stamp === stamp) return prior.plan;
  const plan = resolveCalendarReadings(tokens, {text,breaks,rubySource});
  plans.set(tokens,{stamp,plan});
  return plan;
}
export function calendarPlan(article) {
  if (!article || typeof article.text !== 'string') return null;
  return resolve(article.tokens, article.text, article.paras ?? [], article.rubySource);
}

// Called only with the inflated, authenticated full bank row. Do not use
// incomplete sentence fragments from a card, a phrase or a voice selection.
export function bankAllowsWord(tokens, index) {
  return calendarAllowsWord(resolve(tokens,undefined,[],undefined),index);
}

export function calendarExcerpt(example, article) {
  if (!example || !stream(example.tokens)) return null;
  const {tokens,start,passage}=example;
  if (example.bank) {
    if (passage != null || !Number.isSafeInteger(example.sid) || example.sid < 0 ||
        !Number.isSafeInteger(example.targetOffset) || example.targetOffset < 0 ||
        example.targetOffset >= tokens.length || (start != null && start !== 0)) return null;
    return resolve(tokens,undefined,[],undefined);
  }
  if (!article || !passage || article.id !== passage || !Number.isSafeInteger(start) || start < 0 ||
      !Array.isArray(article.tokens) || start + tokens.length > article.tokens.length) return null;
  const plan = calendarPlan(article);
  if (!plan?.valid) return null;
  for (let i=0; i<tokens.length; i++) {
    const a=article.tokens[start+i], b=tokens[i];
    if (a!==b && JSON.stringify(signature(a))!==JSON.stringify(signature(b))) return null;
  }
  const stop = start+tokens.length, byIndex=Array(tokens.length).fill(null);
  const spans=[], withheld=[];
  for(let i=start; i<stop;) {
    const item=plan.byIndex[i];
    if (!item) { i++; continue; }
    const left=Math.max(start,item.start), right=Math.min(stop,item.end);
    const clipped=left!==item.start || right!==item.end;
    const local=Object.freeze({
      ...item,start:left-start,end:right-start,
      ...(clipped?{
        surface:article.tokens.slice(left,right).map(t=>t.s).join(''),
        reading:null,status:'withheld',reason:'clipped-source',
      }:{}),
    });
    (local.status==='proved'?spans:withheld).push(local);
    byIndex.fill(local,local.start,local.end);
    i=right;
  }
  return Object.freeze({ valid:true,reason:null,byIndex:Object.freeze(byIndex),
    spans:Object.freeze(spans),withheld:Object.freeze(withheld) });
}
export { calendarAllowsWord };
