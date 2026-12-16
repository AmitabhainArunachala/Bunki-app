import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const P="prototypes/corridor/";
const mod=await import(resolve(P,'modules/reader-pocket.mjs'));
const word='組織';
function pair(articleId,obsArticle=undefined,priorHistory=[],t=1) {
 let state=mod.createArticleBreakState({articleId,totalParagraphs:2,priorHistory});
 for(let i=0;i<2;i++)state=mod.recordReaderReveal(state,{observationId:'x'+(t+5*i),at:t+5*i,word,paragraphIndex:i,...(obsArticle===undefined?{}:{articleId:obsArticle})});
 return state;
}
const offer=(state,src='B',extra={})=>mod.evaluateArticleBreakOffer(state,{atArticleEnd:true,paragraphIndex:1,unreadParagraphsRemaining:0,freshSentences:[{id:'f-1',word,text:'新しい組織を作った。',sourceId:src}],...extra}).offer;
const a=pair('A');
const id=offer(a)?.offerId;
const skip=mod.skipArticleBreakOffer(a,{offerId:id,word,at:7});
test('positive and negative end control',()=>{assert.ok(id);assert.equal(offer(a,'A'),null);assert.equal(offer(a,'B',{atArticleEnd:false}),null);assert.equal(offer(a,'B',{unreadParagraphsRemaining:1}),null)});
test('same reading remains dismissed, independent article not suppressed',()=>{assert.equal(offer(skip.state),null);assert.ok(offer(pair('C',undefined,skip.history,1001)))});
test('fresh reading A with new observation IDs and prior-only history',()=>assert.ok(offer(pair('A',undefined,skip.history,1001))));
test('unknown current article cannot establish distinct source',()=>assert.equal(offer(pair(null)),null));
test('foreign observations cannot pay for article A',()=>assert.equal(offer(pair('A','B')),null));
test('genuine distinct replays accepted when explicitly attributed',()=>assert.ok(offer(pair('A','A'))));
test('negative contradictory last index',()=>assert.equal(offer(a,'B',{paragraphIndex:-1}),null));
test('blind stale skip after article change',()=>assert.ok(offer(mod.skipArticleBreakOffer(pair('C'),{offerId:id,word,at:10}).state)));
