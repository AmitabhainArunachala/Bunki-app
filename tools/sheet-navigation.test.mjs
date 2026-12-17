/* global document */
import { afterAll, beforeAll, expect, test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { openCorridorSourcePage } from './corridor-source-page.mjs';

// Stop after the real sheet bar is mounted. The rest of the page and the learner's store are not needed.
const controls = corridorDeclarations('corridor.js', [
  'barBack',
  'barHome',
  'barGate',
  'paintGate',
  'placeWords',
  'savedInParts',
  'refreshWordSaveControls',
  'composePage',
]);
const end = controls.lastIndexOf('sheet.append(bar);');
if (end < 0) throw new Error('Sheet bar not found');
const mounted = controls.slice(0, end) + 'sheet.append(bar); return sheet; }';
const paint = corridorDeclarations('modules/word-entry.mjs', ['saveOne', 'paintWordSave']);
const header = (en, sentence = false) => `(() => {
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  const bi=()=>${en},tx=(ja,english)=>bi()?english:ja;
  const biLabel=(tag,cls,ja,english)=>{const n=el(tag,cls);n.append(el('span','l-ja',tx(ja,english)));return n;};
  const S={taken:[]}, NODE_KIND={word:['語','word']}, personalHost=false, SEARCH_SVG='', GINGA_SYMBOL_SVG='';
  const gateFrame=()=>true, scaleThread=()=>el('div','scale-thread'), nodeTitle=n=>n.id, goUniverse=()=>{}, sentenceSource=()=>null;
  const syncReaderTakeSeal=()=>{}, syncTrayCount=()=>{};
  let place=null;
  const savedPlace=()=>place, wordCaptureState=()=>place?'taken':'new';
  ${paint}
  ${mounted}
  const word={t:'word',id:'免許証'};
  const node=${sentence}?{t:'sent',id:'sentence',target:word.id,tokens:[{b:word.id}]}:word;
  const sheet=composePage(node,[{t:'word',id:'拝見'},node]);
  document.body.replaceChildren(sheet);
  document.documentElement.lang=bi()?'en':'ja';
  const take=sheet.querySelector('#sheet-take');
  const update=(next)=>{place=next;take.saveOnePaint();paintWordSave(take,!!next);return [take.getAttribute('aria-label'),take.getAttribute('aria-pressed')];};
  const states=[update(null),update({kind:'review'}),update({kind:'list',name:'散歩と料理の長い一覧'}),update(null)];
  const status=()=>[take.getAttribute('aria-label'),take.getAttribute('aria-pressed')];
  update({kind:'review'});
  place=null;
  refreshWordSaveControls({t:'word',id:'別'},'別');
  states.push(status());
  refreshWordSaveControls(word,word.id);
  states.push(status());
  place={kind:'review'};
  refreshWordSaveControls(word,word.id);
  states.push(status());
  return states;
})()`;

let host;
beforeAll(async () => {
  host = await openCorridorSourcePage({
    stylesheets: [
      'fonts.css',
      'corridor.css',
      'editorial.css',
      'rooms/words.css',
      'depth.css',
      'tighten.css',
    ],
  });
}, 60000);
afterAll(async () => {
  await host?.close();
});

for (const en of [true, false]) {
  const lang = en ? 'EN' : 'JA';
  test(
    lang + ' saved name follows Review, the full custom list and removal on a word and a sentence',
    async () => {
      for (const sentence of [false, true]) {
        const states = await host.page.evaluate(header(en, sentence));
        expect(states[0]).toEqual([
          sentence ? (en ? 'Save 免許証' : '「免許証」を保存') : en ? 'Save' : '保存',
          'false',
        ]);
        expect(states[1][0]).toContain(en ? 'Saved in Review' : '復習に保存済み');
        expect(states[2][0]).toContain('散歩と料理の長い一覧');
        for (const [name, pressed] of states.slice(1, 3)) {
          expect(pressed).toBe('true');
          expect(name).toContain('免許証');
        }
        expect(states[3]).toEqual(states[0]);
        expect(states[4]).toEqual(states[1]); // unrelated save
        expect(states[5]).toEqual(states[0]); // sheet remained mounted during Remove
        expect(states[6]).toEqual(states[1]); // Undo
      }
    },
  );
  test(
    lang + ' first-level gate keeps the space of the hidden Close on a 320px phone',
    async () => {
      const p = host.page;
      await p.setViewportSize({ width: 320, height: 844 });
      await p.evaluate(header(en));
      await p.locator('#sheet-close').evaluate((n) => {
        n.hidden = true;
      });
      await p.locator('#sheet-gate').click({ trial: true, timeout: 1500 });
      await p.locator('#sheet-take').click({ trial: true, timeout: 1500 });
    },
  );
  test(
    lang + ' Back and Home have distinct labels, Review fits and the bar stays 45px',
    async () => {
      const p = host.page;
      await p.evaluate(header(en));
      await p.evaluate(() => document.fonts.ready);
      for (const ear of [false, true]) {
        await p.evaluate((withEar) => {
          if (!withEar) return;
          const spot = document.createElement('span');
          spot.className = 'ear-spot';
          spot.style.cssText = 'width:44px;height:44px;';
          document.querySelector('#sheet-gate').after(spot);
        }, ear);
        for (const width of [320, 351, 375, 390, 430, 441, 520, 521, 535, 640, 720]) {
          await p.setViewportSize({ width, height: 844 });
          const layout = await p.evaluate(() => {
            const rect = (e) => e.getBoundingClientRect();
            const back = document.querySelector('#sheet-back'),
              home = document.querySelector('#sheet-home'),
              save = document.querySelector('#sheet-take');
            const label = save.querySelector('.save-place-said');
            const text = (el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              return rect(range);
            };
            const word = text(back.querySelector('.l-ja')),
              title = text(home.querySelector('.bar-home-word'));
            return {
              height: rect(back.parentNode).height,
              back: [rect(back).width, rect(back).height],
              home: [rect(home).width, rect(home).height],
              gap: title.left - word.right,
              space: rect(home).left - rect(back).right,
              text: label.innerText,
              visible: label.scrollWidth - label.clientWidth,
              open: rect(document.querySelector('#sheet-search')).left,
              gate: rect(document.querySelector('#sheet-gate')).right,
              clip: save.scrollWidth - save.clientWidth,
              end: rect(document.querySelector('#sheet-close')).right,
            };
          });
          expect(layout.height).toBe(45);
          expect(Math.min(...layout.back, ...layout.home)).toBeGreaterThanOrEqual(44);
          expect(layout.space).toBeGreaterThanOrEqual(-0.1);
          expect(layout.gap, JSON.stringify({ width, ...layout })).toBeGreaterThanOrEqual(9);
          expect(layout.visible, JSON.stringify({ width, ...layout })).toBeLessThanOrEqual(1);
          expect(layout.clip, JSON.stringify({ ear, width, ...layout })).toBeLessThanOrEqual(1);
          expect(layout.text).toContain(en ? 'Review' : '復習');
          expect(layout.open).toBeGreaterThanOrEqual(layout.gate);
          expect(layout.end, JSON.stringify({ ear, width, ...layout })).toBeLessThanOrEqual(width);
          await expect(p.locator('#sheet-back').evaluate((n) => n.textContent)).resolves.toContain(
            en ? 'Back' : '戻る',
          );
          expect(
            await p.getByRole('button', { name: en ? 'Back' : '戻る', exact: true }).count(),
          ).toBe(1);
          expect(await p.getByRole('button', { name: en ? /Home/ : /ホーム/ }).count()).toBe(1);
        }
      }
    },
    30000,
  );
}
