import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { corridorDeclarations } from '../../tools/corridor-declarations.mjs';

const src = fs.readFileSync('prototypes/corridor/living-world/lw-modal.mjs', 'utf8');
const helpers = corridorDeclarations('living-world/lw-modal.mjs', ['wrapJaHtml', 'escapeHtml']);
const body = ['renderPassageHtml', 'renderSettledAndSyncFsrs']
  .map((name) => {
    const match = src.match(new RegExp('^ {2}(?:async )?function ' + name + '\\([^]*?^ {2}}', 'm'));
    assert.ok(match, name);
    return match[0];
  })
  .join('\n');
const term = '晴天',
  reading = 'せいてん',
  meaning = 'fine weather';
for (const english of [false, true])
  test('Answer is available before the write settles. English ' + english, async () => {
    const nodes = {};
    const el = (n) =>
      (nodes[n] ??= {
        classList: {
          add() {},
          toggle(cls, hidden) {
            this[cls] = hidden;
          },
        },
        textContent: 'stale',
        set innerHTML(html) {
          this.html = html;
          this.textContent = html.replace(/<[^>]*>/g, '');
        },
      });
    const tx = (ja, en) => (english ? en : ja);
    let resolve;
    const wait = new Promise((r) => {
      resolve = r;
    });
    const readingPrompt = { proof: {}, text: '今日は晴天です。', english: 'It is fine today.' };
    const pending = vm.runInNewContext([helpers, body, 'renderSettledAndSyncFsrs()'].join('\n'), {
      el,
      cur: { term, reading, meaning },
      tx,
      lessonVisit: 0,
      readingPrompt,
      s3Given: new Map(),
      s3Key: () => term,
      reportToRealBunkiFsrs: () => wait,
      stillSettling: () => false,
      host: {},
    });
    assert.equal(el('s4-word').textContent, term);
    assert.equal(el('s4-reading').textContent, reading);
    assert.equal(el('s4-meaning').textContent, english ? meaning : '');
    assert.equal(el('s4-heading').textContent, tx('読めました', 'You read it'));
    assert.equal(el('s4-example').classList['lw-hidden'], false);
    assert.equal(el('s4-ja').html, '今日は<strong>晴天</strong>です。');
    assert.equal(el('s4-en').textContent, readingPrompt.english);
    assert.equal(el('s4-fsrs-badge').textContent, '');
    resolve({ write: false });
    await pending;
    assert.equal(el('s4-word').textContent, term);
    assert.equal(el('s4-fsrs-line').textContent, '');
  });
