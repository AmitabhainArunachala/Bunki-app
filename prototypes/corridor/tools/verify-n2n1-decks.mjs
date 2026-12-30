/** Tour the built N2/N1 decks on a phone, including first-use and offline answers. */
/* global navigator, caches, location, URL, window, isSecureContext */
import assert from 'node:assert/strict';
import console from 'node:console';
import process from 'node:process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { CORRIDOR_DIR, startCorridorServer } from './verify-corridor.mjs';
import { resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';
import { cardTokens, defTokens, validateDeck } from '../decks/player/engine.js';

const ids = ['n2', 'n1', 'senmon', 'kotoba-master'];
const chromeTitles = ['N2 words · in short passages', 'N1 words · in short passages', 'Your fields · master\'s level', 'My own words'];
const titles = ['N2の語・短い文章で', 'N1の語・短い文章で', '専門・あなたの分野', 'わたしの言葉'];
const out = resolveCorridorEvidence();
// Since bebe3939 the desktop host remains reachable with Wi-Fi off. Use a
// secure Chromium test origin outside the app's exact list of desktop hosts.
// A .localhost subdomain stays on this machine and needs no test certificate.
const { server, base } = await startCorridorServer();
const domain = 'bunki-decks.localhost';
const origin = `http://${domain}:${new URL(base).port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const report = { viewport: { width: 390, height: 844 }, site: CORRIDOR_DIR, decks: [], tours: [] };
const errors = [];

try {
  for (const [i, id] of ids.entries()) {
    const deck = JSON.parse(readFileSync(join(CORRIDOR_DIR, `decks/${id}/deck.json`), 'utf8'));
    const side = JSON.parse(readFileSync(join(CORRIDOR_DIR, `decks/${id}/tokens.json`), 'utf8'));
    assert.equal(deck.id, id);
    assert.equal(deck.titleJa, titles[i]);
    assert.deepEqual(validateDeck(deck), []);
    assert.equal(side.deck, id);
    const cards = deck.words.flatMap((w) => w.cards);
    assert(cards.length > 0);
    assert.deepEqual(Object.keys(side.cards).sort(), cards.map((c) => c.id).sort());
    for (const word of deck.words) {
      assert(word.defJa, `${id}/${word.id}: Japanese definition`);
      assert.equal(defTokens(word, side)?.map((t) => t.s).join(''), word.defJa);
      for (const card of word.cards) {
        assert.equal(card.ruby.map((s) => s[0]).join(''), card.ja);
        assert.equal(card.ruby.filter((s) => s[2] === 1).length, 1);
        assert.equal(cardTokens(card, side)?.map((t) => t.s).join(''), card.ja);
      }
    }
    report.decks.push({ id, words: deck.words.length, cards: cards.length });
  }

  for (const world of ['hokusai', 'yoru']) {
    for (const [i, id] of ids.entries()) {
      const context = await browser.newContext({ viewport: report.viewport });
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      console.log(`Tour ${id} / ${world}`);
      let offline = false;
      const probes = [];
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.pathname === '/api/voice-route.json') {
          probes.push({ origin: url.origin, offline, method: request.method(), body: request.postDataBuffer() !== null, query: !!url.search });
        }
      });
      page.on('pageerror', (error) => errors.push(`${id}/${world}: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`${id}/${world}: ${message.text()} ${message.location().url?.split('?')[0] || ''}`);
      });
      page.on('response', (response) => {
        if (response.status() >= 400) console.log(`HTTP ${response.status()} ${response.url()}`);
      });
      // Install from an inert release page, then exercise the first controlled
      // app visit so first-use resources pass through the installed worker.
      await page.goto(`${origin}/build-identity.json`, { waitUntil: 'load' });
      assert.equal(await page.evaluate(() => location.hostname), domain);
      assert.equal(await page.evaluate(() => isSecureContext && navigator.onLine), true);
      // the world this tour walks in (one material: the deck wears it)
      await page.evaluate((w) => localStorage.setItem('kairo-theme', w), world);
      // The production entry registers on HTTPS. Loopback is also a secure
      // context, so install the same built worker explicitly for this tour.
      await page.evaluate(() => navigator.serviceWorker.register('sw.js'));
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await page.goto(`${origin}/index.html`, { waitUntil: 'load' });
      await page.locator('#ginga-symbol').click();
      await page.locator('.nav-dojo').click();
      await page.locator('.dojo-decks').waitFor();
      const moreSummary = page.locator('.dojo-more:not([open]) > summary');
      if (await moreSummary.count()) await moreSummary.first().click();
      await page.locator(`[data-deck="${id}"]`).waitFor();
      const rows = await page.locator('.dojo-deck').evaluateAll((nodes) => nodes.map((n) => n.dataset.deck));
      assert.deepEqual(rows, ['personal', ...ids, 'kotoba-mcd', 'kotoba-mine', 'context', 'mine']);
      assert.equal(await page.locator(`[data-deck="${id}"] .dojo-deck-t`).textContent(), chromeTitles[i]);
      await page.locator(`[data-deck="${id}"]`).click();
      await page.locator('#kp-start').waitFor();
      // one material (the one-hand pass): the deck stands on the world's own page and carries no look of its own
      assert.equal(await page.locator('.kp').getAttribute('data-look'), null, `${id}/${world}: no deck look`);
      assert.equal(
        await page.evaluate(() => { const kp = document.querySelector('.kp'); const p = document.createElement('i'); document.body.append(p); p.style.color = 'var(--color-page)'; const page = getComputedStyle(p).color; p.remove(); return getComputedStyle(kp).backgroundColor === page; }),
        true,
        `${id}/${world}: the deck's page is the world's page`,
      );
      await page.screenshot({ path: join(out, `${id}-home-${world}.png`) });
      await page.locator('#kp-start').click();
      await page.locator('#kp-card .kp-target').waitFor();
      assert.equal(await page.locator('#kp-card rt, #kp-card details, #kp-card .kp-answer').count(), 0);
      await page.screenshot({ path: join(out, `${id}-front-${world}.png`), fullPage: true });
      await page.locator('#kp-reveal').click();
      await page.locator('#kp-grade-good').waitFor();
      assert(await page.locator('#kp-card rt').count() > 0, `${id}: furigana`);
      assert((await page.locator('#kp-card .kp-def').textContent()).trim(), `${id}: defJa`);
      for (const [fold, content] of [['.kp-f-gloss', '.kp-gloss'], ['.kp-f-en', '.kp-en']]) {
        assert.equal(await page.locator(`#kp-card ${fold}`).getAttribute('open'), null);
        assert.equal(await page.locator(`#kp-card ${content}`).isVisible(), false);
        await page.locator(`#kp-card ${fold} > summary`).click();
        assert.equal(await page.locator(`#kp-card ${content}`).isVisible(), true);
        assert((await page.locator(`#kp-card ${content}`).textContent()).trim());
        await page.locator(`#kp-card ${fold} > summary`).click();
      }
      await page.locator('#kp-card .kp-tok').first().waitFor();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: join(out, `${id}-back-${world}.png`), fullPage: true });
      // one slip everywhere (the one-hand pass): a word of the passage opens the app's slip beside it, from the deck
      await page.locator('#kp-card .kp-sentence .kp-tok:not([data-deck-word])').first().click();
      await page.locator('#mini[data-from="deck"]').waitFor();
      assert((await page.locator('#mini .mini-word').textContent()).trim());
      await page.keyboard.press('Escape');
      await page.locator('#mini').waitFor({ state: 'detached' });
      await page.waitForFunction(async (deckId) => {
        const response = await caches.match(new URL(`decks/${deckId}/tokens.json`, location.href).href);
        return !!response;
      }, id);
      console.log(`${id} / ${world}: online answer and cached tokens passed`);
      // Leave the app before cutting the network. Boot keeps prefetching the
      // shelf's articles in the background; one still in flight at the switch
      // fails with the worker's 503 and the browser logs it as a console error,
      // so whether this tour passed depended on timing. The offline visit below
      // is still a fresh navigation under the installed worker.
      await page.goto('about:blank');
      offline = true;
      await context.setOffline(true);
      await page.goto(`${origin}/index.html?deck=${id}`, { waitUntil: 'load' });
      assert.equal(await page.evaluate(() => navigator.onLine), false);
      assert.equal(await page.evaluate(() => !!navigator.serviceWorker.controller), true);
      await page.locator('#kp-start').waitFor();
      await page.locator('#kp-start').click();
      await page.locator('#kp-reveal').click();
      await page.locator('#kp-card .kp-tok').first().waitFor();
      assert(await page.locator('#kp-card rt').count() > 0);
      assert((await page.locator('#kp-card .kp-def').textContent()).trim());
      assert.deepEqual(probes, [{ origin, offline: false, method: 'GET', body: false, query: false }],
        `${id}/${world}: discover the host once online and never offline`);
      report.tours.push({ id, world, furigana: true, defJa: true, englishFolds: true, tapToDefine: true, offline: true });
      await context.close();
    }
  }
  assert.deepEqual(errors, []);
  report.status = 'passed';
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.status = 'failed';
  report.error = error.stack;
  report.consoleErrors = errors;
  throw error;
} finally {
  writeFileSync(join(out, 'n2n1-tour.json'), JSON.stringify(report, null, 2) + '\n');
  await browser.close();
  server.close();
  server.closeAllConnections();
}
