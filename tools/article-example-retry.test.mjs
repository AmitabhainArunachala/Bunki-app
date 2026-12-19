import { afterAll, beforeAll, expect, test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { openCorridorSourcePage } from './corridor-source-page.mjs';

// Exercise the actual word example loading pass, row renderer and sentence page.
// Hold the response at the fetch boundary so Back and a second tap are deterministic.
const source = corridorDeclarations(
  'corridor.js',
  ['ensureArticleEnglish', 'articleEnglish', 'completeExampleEnglish'],
  ['completeExampleEnglish'],
);
const worlds = corridorDeclarations('modules/worlds.mjs', [
  'sentenceSource',
  'sentenceEnding',
  'renderSentenceEnding',
  'renderSentenceNode',
  'sentenceDoor',
]);
const word = corridorDeclarations('corridor.js', ['renderWordNode']);
const load = word.slice(
  word.indexOf('const untranslated ='),
  word.indexOf(
    'if (leadExamples.length || moreExamples.length || sensitive.length || alternateExamples.length)',
  ),
);
const line = word.slice(
  word.indexOf('const exampleLine ='),
  word.indexOf('for (const ex of leadExamples) sheet.append'),
);
if (!load.includes('ensureArticleEnglish') || !line.includes('return line;'))
  throw new Error('Word examples missing');
let host;
beforeAll(async () => {
  host = await openCorridorSourcePage({ viewport: { width: 320, height: 844 } });
}, 60000);
afterAll(async () => {
  await host?.close();
});

const run = (scenario) =>
  host.page.evaluate(`(async () => {
  const p = { id: 'test', file: 'archive/test.json', tokens: [{s:'前'},{s:'。'},{s:'参拝',b:'参拝'},{s:'。'}] };
  const D = { passages: [p] }, S = { stack: [] }, entry = { t:'word', id:'参拝' };
  const example = { passage:p.id, start:2, tokens:p.tokens.slice(2) };
  const rows = [[0,2,'Previous.'],[2,4,'A shrine visit.']];
  const calls = [], waiting = [];
  const fetch = file => { calls.push(file); return new Promise(resolve => waiting.push(resolve)); };
  async function reply(status, data=rows) {
    waiting.shift()({status, ok:status===200, json:async()=>({rows:data})});
    await new Promise(resolve => setTimeout(resolve,0));
  }
  const window = { __CORRIDOR_STANDALONE__: false };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className=cls;
    if (text != null) n.textContent=text;
    return n;
  };
  const tx = (ja,en) => en, biLabel = (t,c,j,e) => el(t,c,e);
  const renderSentenceTokens = (n,ts) => n.append(ts.map(t=>t.s).join(''));
  const creditSources = () => {}, exampleCredits = () => [], renderSentenceWords = () => {};
  ${source}
  ${worlds}
  let sheet;
  function go(node) {
    S.stack=[node];
    sheet=el('div','sheet');
    sheet.id='sheet';
    document.body.replaceChildren(sheet);
    if (node.t === 'sent') { renderSentenceNode(sheet,node); return; }
    const leadExamples=[{...example,en:articleEnglish(p,example.start,example.tokens.length)}];
    const moreExamples=[];
    // the joined word page also loads English for the example desk's alternates; this page has none
    const alternateExamples=[];
    ${load}
    ${line}
    sheet.append(exampleLine(leadExamples[0]));
  }
  const refreshWordSheet = node => { if (S.stack.at(-1)===node) go(node); };
  const retry = () => sheet.querySelector('.english-retry');
  const english = () => sheet.querySelector('.example-en,.sent-reader-en')?.textContent || '';
  const open = () => sheet.querySelector('.sent-door').click();
  ${scenario}
})()`);

test('a failed word example has one retry, a repeat miss stays actionable, and success paints only its own tokens', async () => {
  const result = await run(`
    go(entry); await reply(503);
    const first=retry()?.textContent;
    retry()?.click(); retry()?.click();
    if (waiting.length) await reply(503);
    const second=retry()?.textContent;
    retry()?.click();
    if (waiting.length) await reply(200);
    const word=english(); open();
    return {first,second,calls,word,sentence:english(),retry:!!retry()};
  `);
  expect(result).toEqual({
    first: 'Retry English',
    second: 'English didn’t load. Try again',
    calls: Array(3).fill('data/articles/en/archive/test.json'),
    word: 'A shrine visit.',
    sentence: 'A shrine visit.',
    retry: false,
  });
});

test('Word by word can recover in place and Back reuses the translation without another request', async () => {
  const result = await run(`
    go(entry); await reply(503); open(); await reply(503);
    const button=retry();
    button?.focus(); button?.click();
    if (waiting.length) await reply(200);
    const sentence=english(), focus=document.activeElement.className, clear=!retry();
    go(entry);
    return [sentence,focus,clear,english(),!!retry(),calls.length];
  `);
  expect(result).toEqual(['A shrine visit.', 'sent-reader-en', true, 'A shrine visit.', false, 3]);
});

test('Back while retrying joins the pending request and the departed sentence cannot repaint', async () => {
  const result = await run(`
    go({t:'sent',...example}); await reply(503);
    const old=sheet.querySelector('.sent-reader-en');
    retry()?.click(); go(entry);
    if(waiting.length) await reply(200);
    return [old.textContent,english(),!!retry(),calls.length];
  `);
  expect(result).toEqual(['', 'A shrine visit.', false, 2]);
});

test('an old owner or changed source cannot receive a late retry, even with the same mounted element', async () => {
  for (const change of [
    'S.stack=[{...S.stack[0]}]',
    "p.file='replaced.json'",
    'D.passages=[{...p}]',
    'S.stack[0].start=0',
  ]) {
    const result = await run(`
      go({t:'sent',...example}); await reply(503); retry()?.click();
      ${change};
      if (waiting.length) await reply(200);
      return [english(),calls.length];
    `);
    expect(result).toEqual(['', 2]);
  }
});

test('standalone, missing assets, empty translations and independent bank items never advertise a retry', async () => {
  for (const [setup, status, requests] of [
    ['window.__CORRIDOR_STANDALONE__=true', 503, 0],
    ["p.file=''", 503, 0],
    ['', 404, 1],
    ['', 410, 1],
    ['', 200, 1],
  ]) {
    const result = await run(`
      ${setup};
      go({t:'sent',...example});
      if (waiting.length) await reply(${status},[]);
      const before=!!retry();
      go(entry);
      const after=!!retry();
      go({t:'sent',tokens:example.tokens,en:'Bank translation.'});
      return [before,after,english(),!!retry(),!!sheet.querySelector('#sent-home'),calls.length];
    `);
    expect(result).toEqual([false, false, 'Bank translation.', false, false, requests]);
  }
});

test('Reader shares one failure notice across English toggles and ignores departed views', async () => {
  const result = await run(`
    const render = () => {
      const reader=el('div'); reader.id='reader'; document.body.replaceChildren(reader);
      return reader;
    };
    let on=true;
    S.passageId=p.id;
    const readerEnglishOn=()=>on;
    ${corridorDeclarations('corridor.js', ['paintReaderEnglish'])}
    const first=render();
    const retryCount = root => root.querySelectorAll('.para-en-missed button').length;
    const toggle = value => { on=value; paintReaderEnglish(p); };
    toggle(true); toggle(false); toggle(true); await reply(503);
    const count=retryCount(first);
    first.querySelector('.para-en-missed button')?.click();
    const reader=render();
    toggle(true); await reply(503);
    const stale=retryCount(first), active=retryCount(reader);
    reader.querySelector('.para-en-missed button')?.click();
    toggle(false); await reply(200);
    const off=reader.querySelectorAll('.para-en').length;
    toggle(true);
    return {count,stale,active,off,retries:retryCount(reader),requests:calls.length,
      text:[...reader.querySelectorAll('.para-en-s')].map(line=>line.textContent)};
  `);
  expect(result).toEqual({
    count: 1,
    stale: 0,
    active: 1,
    off: 0,
    retries: 0,
    requests: 3,
    text: ['Previous.', 'A shrine visit.'],
  });
});
