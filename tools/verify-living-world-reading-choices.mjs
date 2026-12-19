// Node 22. Local code and synthetic fixtures only. No server, learner storage or external requests.
/* global document, window, structuredClone */
import console from 'node:console';
import { URL } from 'node:url';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';
import { dueDecision } from './support/living-world-due.mjs';

const base = new URL('../prototypes/corridor/', import.meta.url);
const origin = 'http://reading.invalid';
const pool = ['ガクゆう', 'いっこう', 'がくどう'];
const school = { kind: 'word', term: '学校', reading: 'がっこう' };

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch({
    headless: true,
    args: engine === chromium ? ['--mute-audio'] : [],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 844 },
      hasTouch: true,
      serviceWorkers: 'block',
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.setDefaultTimeout(8000);
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) {
        errors.push(url.origin);
        return route.abort();
      }
      if (url.pathname === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body></body>',
        });
      if (
        !/^\/(?:living-world|modules)\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:mjs|css)$/.test(url.pathname)
      )
        return route.abort();
      return route.fulfill({
        contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript',
        body: readFileSync(new URL(url.pathname.slice(1), base)),
      });
    });
    await page.goto(origin);
    await page.evaluate(async () => {
      window.errors = [];
      window.addEventListener('unhandledrejection', (e) => window.errors.push(String(e.reason)));
      window.openWorld = (await import('/living-world/lw-modal.mjs')).openLivingWorld;
    });

    const room = page.locator('dialog.lw-dialog[open]');
    const box = room.locator('[data-el=s3-chips]');
    const buttons = box.locator('button');
    const input = room.locator('[data-el=s3-input]');
    const show = room.locator('[data-act=s3-choices]');
    const feedback = room.locator('[data-el=s3-fb]');
    const retry = feedback.getByRole('button', { name: 'Retry choices' });
    const step = (n) => room.locator('button[data-step="' + n + '"]').tap();
    const focused = (loc) => loc.evaluate((el) => el === document.activeElement);
    const calls = () => page.evaluate(() => window.calls);
    const reports = () => page.evaluate(() => window.reports);
    const type = async (text) => {
      await input.fill(text);
      await input.press('Enter');
    };
    const settle = (index, value) =>
      page.evaluate(
        ([i, result]) => {
          const pending = window.pending[i];
          if (result === 'reject') pending.reject(new Error('dictionary unavailable'));
          else pending.resolve(result);
        },
        [index, value],
      );

    async function start(mode = 'pending', word = null) {
      await page.evaluate(
        async ({ mode, word }) => {
          window.calls = [];
          window.pending = [];
          window.reports = [];
          window.__KAIRO_HOOKS__ = {
            report: async (event, binding) => {
              window.reports.push(structuredClone({ event, binding }));
              return { write: false, reason: 'no-schedule' };
            },
          };
          const host = {
            getKanji: () => ({ on: ['ガク'], kun: ['まな.ぶ'], m: 'study', radChar: '子' }),
            getWord: (term) =>
              term === '学校' ? { reading: 'がっこう', meaning: 'school' } : null,
            findReadingDistractors(reading, count, single, entry) {
              window.calls.push([reading, count, single, entry.term]);
              if (mode === 'throw') throw new Error('host threw');
              if (mode === 'reject') return Promise.reject(new Error('host rejected'));
              if (mode === 'empty') return [];
              if (mode === 'short') return ['いっこう', 'がくどう'];
              if (mode === 'unusable') return ['ガッコウ', 'がっこう', null, {}, '', '<b>bad</b>'];
              return new Promise((resolve, reject) => window.pending.push({ resolve, reject }));
            },
          };
          if (mode === 'missing') delete host.findReadingDistractors;
          await window.openWorld({ text: word?.term || '学校', word, host });
        },
        { mode, word },
      );
      await room.locator('button.lw-tab[data-view=master]').tap();
      await step(3);
      await input.waitFor({ state: 'visible' });
      assert.equal(await buttons.count(), 0);
      assert.deepEqual(await calls(), []);
    }
    async function loading(n) {
      assert.equal(await box.getAttribute('aria-busy'), 'true');
      assert.equal(await buttons.count(), 0);
      assert.equal(await room.locator('[data-el=s3-help-row]').isVisible(), false);
      assert.match(await feedback.innerText(), /Loading choices/);
      assert.equal(await input.isEnabled(), true);
      assert.equal((await calls()).length, n);
      assert.deepEqual(await reports(), []);
    }
    async function assisted(item = school) {
      await page.waitForFunction(() => window.reports.length > 0);
      const rows = await reports();
      assert.equal(rows.length, 1);
      const [{ event, binding }] = rows;
      assert.deepEqual(event.item, item);
      assert.equal(binding.typedFirst, false);
      assert.equal(
        event.help.filter(
          (h) => h.what === 'multiple-choice-chips' && h.reveals.includes('reading'),
        ).length,
        1,
      );
      assert.equal(dueDecision(event).rating, 1);
      return binding;
    }
    async function hint() {
      await box.locator('strong').waitFor({ state: 'visible' });
      assert.equal(await buttons.count(), 0);
      assert.equal(await box.locator('strong').innerText(), 'がっこう');
      assert.equal(await box.getAttribute('aria-busy'), null);
      assert.match(await box.innerText(), /Reading hint/);
      assert.match(await feedback.innerText(), /Choices unavailable.*[Tt]ype.*assisted/);
      assert.equal(await input.inputValue(), '');
      assert.equal(await focused(input), true);
      assert.deepEqual(await reports(), []);
    }
    async function visible(labels) {
      await buttons.first().waitFor({ state: 'visible' });
      assert.deepEqual((await buttons.allTextContents()).sort(), labels.slice().sort());
      assert.equal(await box.getAttribute('aria-busy'), null);
      assert.equal(await focused(buttons.first()), true);
      assert.equal(await box.evaluate((el) => el.scrollWidth <= el.clientWidth), true);
    }

    await start();
    await show.tap();
    await show.evaluate((el) => {
      el.click();
      el.click();
    });
    await loading(1);
    assert.deepEqual(await calls(), [['がっこう', 3, false, '学校']]);
    await settle(0, pool);
    await visible(['がっこう', 'がくゆう', 'いっこう', 'がくどう']);
    await box.getByText('いっこう', { exact: true }).tap();
    assert.deepEqual(await reports(), []);
    await box.getByText('がっこう', { exact: true }).tap();
    await assisted();
    assert.match(await room.locator('[data-spanel="4"] h2').innerText(), /with help/i);
    console.log(engine.name(), 'late focus, duplicate taps, wrong then assisted right');

    for (const mode of ['throw', 'reject', 'empty', 'short', 'unusable', 'missing']) {
      await start(mode);
      await show.tap();
      await hint();
      if (mode === 'missing') assert.equal(await retry.count(), 0);
      await type('べつ');
      assert.deepEqual(await reports(), []);
      assert.equal(await box.locator('strong').innerText(), 'がっこう');
      assert.match(await box.innerText(), /Reading hint/);
      if (mode !== 'missing') {
        assert.equal(await retry.isVisible(), true, 'a typo must not lose Retry');
        assert.equal(await retry.evaluate((button) => !!button.closest('[role=status]')), false);
      }
      await type('がっこう');
      await assisted();
      console.log(engine.name(), mode, 'hint only, no automatic answer, assisted typing');
    }

    // Re-enter while request 0 is outstanding. Its completion may not clear request 1.
    await start();
    await show.tap();
    await step(2);
    await step(3);
    await loading(2);
    await settle(0, pool);
    await loading(2);
    await settle(1, 'reject');
    await hint();
    await retry.evaluate((el) => {
      el.click();
      el.click();
    });
    await loading(3);
    await settle(2, pool);
    await visible(['がっこう', 'がくゆう', 'いっこう', 'がくどう']);
    await type('がっこう');
    await assisted();
    console.log(engine.name(), 're-entry rejection, stale success, single retry and help');

    await start();
    await show.tap();
    await input.fill('がっ');
    await settle(0, pool);
    await buttons.first().waitFor({ state: 'visible' });
    assert.equal(await input.inputValue(), 'がっ');
    assert.equal(await focused(input), true);
    await type('がっこう');
    await assisted();
    await start();
    await show.tap();
    await type('がっこう');
    await assisted();
    await settle(0, 'reject');
    assert.equal(await box.textContent(), '');
    await assisted();
    console.log(engine.name(), 'draft retained, pending typing, late failure ignored after answer');

    await start();
    await show.tap();
    await step(2);
    await step(3);
    await settle(1, pool);
    await visible(['がっこう', 'がくゆう', 'いっこう', 'がくどう']);
    const fresh = await box.innerHTML();
    await settle(0, 'reject');
    assert.equal(await box.innerHTML(), fresh);
    assert.equal(await focused(buttons.first()), true);
    assert.equal(await retry.count(), 0);
    assert.deepEqual(await reports(), []);
    console.log(engine.name(), 'stale rejection cannot replace a newer set');

    const word = {
      term: 'ゲーム機',
      id: 'ゲーム機',
      reading: 'ゲームき',
      meaning: 'game console',
      seq: '90001',
      epoch: 8,
      identity: { kind: 'seq', seq: '90001', reading: 'ゲームき' },
    };
    await start('pending', word);
    await show.tap();
    await settle(0, ['げーむき', 'ゲームき', 'ケーキ', 'けーき', 'げんき', 'デンキ']);
    await visible(['げーむき', 'けーき', 'げんき', 'でんき']);
    await box.getByText('げーむき', { exact: true }).tap();
    const binding = await assisted({
      kind: 'word',
      term: word.id,
      reading: word.reading,
      seq: word.seq,
    });
    assert.deepEqual(binding.livingWord, word);
    assert.equal(binding.epoch, word.epoch);
    console.log(engine.name(), 'mixed script, raw deep identity, no standalone credit');

    await start('short', word);
    await show.tap();
    await box.locator('strong').waitFor({ state: 'visible' });
    assert.equal(await box.locator('strong').innerText(), 'げーむき');
    assert.equal(await buttons.count(), 0);
    await type('げーむき');
    const hinted = await assisted({
      kind: 'word',
      term: word.id,
      reading: word.reading,
      seq: word.seq,
    });
    assert.deepEqual(hinted.livingWord, word);

    await start();
    await show.tap();
    await room.getByRole('button', { name: 'Close and return to Bunki' }).tap();
    await settle(0, 'reject');
    await room.waitFor({ state: 'detached' });
    assert.deepEqual(await reports(), []);
    // Drive the actual question and its scheduling evidence. Only the playback result is simulated.
    const ear = room.locator('[data-act=s3-ear]');
    const status = room.locator('[data-el=voice-status]');
    await page.evaluate(async () => {
      const { LwAudio } = await import('/living-world/lw-foley.mjs');
      LwAudio.prototype.init = async function () {
        this.paired = !['stored', 'unpaired'].includes(window.playbackMode);
        this.manual = window.playbackMode === 'stored';
        return this.paired;
      };
      LwAudio.prototype.speak = async (text, options) => {
        window.spoken.push([text, options.press, options.cardKey]);
        if (window.playbackMode === 'reject') throw Error('Unavailable');
        if (window.playbackMode === 'late')
          return new Promise((resolve) => {
            window.finishSound = resolve;
          });
        return window.playbackMode === 'heard';
      };
    });
    for (const mode of ['unpaired', 'stored', 'fail', 'reject', 'late', 'heard']) {
      await page.evaluate((value) => {
        window.playbackMode = value;
        window.spoken = [];
      }, mode);
      await start();
      const disabled = mode === 'stored' || mode === 'unpaired';
      if (disabled) {
        const controls = room.locator(
          '[data-act=voice],[data-act=voice-kanji],[data-act=s2-hear],[data-act=s3-ear]',
        );
        assert.equal(await controls.count(), 4);
        assert.ok(
          await controls.evaluateAll((nodes) =>
            nodes.every((n) => n.disabled && !n.getClientRects().length),
          ),
        );
        assert.equal(await show.isEnabled(), true);
      } else {
        await input.fill('が');
        await ear.tap();
        if (mode === 'heard') {
          await ear.tap();
          await step(2);
          await step(3);
        } else {
          assert.equal(await input.inputValue(), 'が');
          if (mode !== 'late') {
            await status.waitFor({ state: 'visible' });
            assert.match(await status.innerText(), /No recording available/);
          }
        }
      }
      const plays = await page.evaluate(() => window.spoken);
      assert.equal(plays.length, disabled ? 0 : mode === 'heard' ? 2 : 1, mode);
      assert.ok(
        plays.every(([text, press, key]) => text === '学校' && press === true && key === '学校'),
      );
      await type('がっこう');
      await page.waitForFunction(() => window.reports.length === 1);
      if (mode === 'late') {
        await page.evaluate(async () => {
          window.finishSound(true);
          await Promise.resolve();
        });
        assert.equal(await status.textContent(), '');
      }
      const rows = await reports();
      assert.equal(rows.length, 1);
      const [{ event, binding }] = rows;
      assert.equal(
        event.help.filter((h) => h.what === 'audio-reading').length,
        mode === 'heard' ? 1 : 0,
        mode,
      );
      assert.equal(binding.typedFirst, mode !== 'heard', mode);
      assert.equal(dueDecision(event).rating === 1, mode === 'heard', mode);
    }
    console.log(
      engine.name(),
      'PASS, six playback outcomes, draft, first typing and review decision',
    );
    assert.deepEqual(await page.evaluate(() => window.errors), []);
    assert.deepEqual(errors, []);
    console.log(engine.name(), browser.version(), 'PASS, closed visit, no unhandled error');
  } finally {
    await browser.close();
  }
}
