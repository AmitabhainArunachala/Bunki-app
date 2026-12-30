/* global URL, document, getComputedStyle */
/** The small line over the answers on a test question's card in Review reads on the card, in every look (2026-12-28).
 * "Choose your answer", "Choose the words in order" and "Your answer" wore the dark room's pale text on the card's
 * paper: one rule gave that text to every such line, and only the sentence card's line stands on the room's dark
 * ground, under the card. The three on the card wear the card's own quiet ink; the one under it stays as it was. */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { openCorridorSourcePage } from './corridor-source-page.mjs';

const read = (file) =>
  readFileSync(new URL(`../prototypes/corridor/${file}`, import.meta.url), 'utf8');
const stylesheets = [...read('index.html').matchAll(/<link rel="stylesheet" href="([^"]+)"/gu)].map(
  (match) => match[1],
);
const LINE = 'sentence-recall-label';

describe('where the line over the answers is drawn', () => {
  const app = read('corridor.js');
  /** the text of one of the app's functions, up to the next one */
  const body = (head) => {
    const from = app.indexOf(head);
    expect(from, head).toBeGreaterThan(-1);
    return app.slice(from, app.indexOf('\nfunction ', from + 1));
  };

  test('a test question draws its three lines inside the card', () => {
    const view = read('assessment-question-view.mjs');
    expect(
      [...view.matchAll(new RegExp(`element\\('(\\w+)', '${LINE}'`, 'gu'))].map(
        (found) => found[1],
      ),
    ).toEqual(['legend', 'p', 'label']);
    // the view is mounted in one place: on a surface that the card itself holds
    expect(app.match(/\.view\.mount\(/gu)).toHaveLength(1);
    const card = body('function renderAssessmentQuestionRecall(face, rv, item)');
    expect(card).toMatch(
      /const surface = el\('section', 'assessment-question-surface'\); face\.append\(surface\);\s*assessmentQuestionReviewOwner\.view\.mount\(surface,/u,
    );
    expect(app).toMatch(/const face = el\('div', 'review-face'\);/u);
    expect(app).toMatch(/renderAssessmentQuestionRecall\(face, rv, item\);/u);
  });

  test('a sentence card draws its line on the page, under the card', () => {
    expect(app.match(new RegExp(`'${LINE}'`, 'gu'))).toHaveLength(1);
    const controls = body('function renderSentenceRecallControls(main, rv, item)');
    expect(controls).toMatch(new RegExp(`const label = el\\('label', '${LINE}'`, 'u'));
    expect(controls).toMatch(/main\.append\(label, field, actions\);/u);
  });

  test('the sheets give the card its own rule for the line, and name no look for it', () => {
    const rules = stylesheets
      .map(read)
      .filter((css) => css.includes(LINE))
      .flatMap((css) => [
        ...css
          .replace(/\/\*[\s\S]*?\*\//gu, ' ')
          .matchAll(new RegExp(`([^{}]*\\.${LINE}[^{}]*)\\{([^{}]*)\\}`, 'gu')),
      ])
      .map((found) => ({ selector: found[1].trim(), does: found[2].trim() }));
    expect(
      rules.filter((rule) => /\.review-face\b/u.test(rule.selector)).map((rule) => rule.does),
    ).toEqual(['color: var(--card-ink-2, #4a453a);']);
    for (const rule of rules) expect(rule.selector).not.toMatch(/data-theme|data-tint/u);
  });
});

const LOOKS = [
  'hokusai',
  'sumi',
  'shu',
  'akafuji',
  'iwa',
  'keyblock',
  'rokusho',
  'yoru',
  'nami',
  'hakuu',
  'kaku',
];
/** A card of each kind of answer at once, and the sentence card's line under it, as the app draws them in Review. */
const PAGE =
  '<div id="app"><main>' +
  '<div class="review-face" data-card-face="question"><section class="assessment-question-surface assessment-question-review">' +
  '<p class="eyebrow">Review a test question</p>' +
  '<p class="assessment-question-prompt" lang="ja">（　）に入る最もよいものを選んでください。</p>' +
  `<fieldset class="assessment-question-options"><legend class="${LINE}">Choose your answer</legend>` +
  '<label class="assessment-question-option"><input type="radio" name="assessment-question-answer">1　そのため</label></fieldset>' +
  `<p class="${LINE}">Choose the words in order</p>` +
  `<label class="${LINE}" for="assessment-question-written">Your answer</label>` +
  '<textarea class="sentence-response" id="assessment-question-written" lang="ja"></textarea>' +
  '</section></div>' +
  `<label class="${LINE}" for="sentence-recall-answer">The missing phrase</label>` +
  '<textarea class="sentence-response" id="sentence-recall-answer" lang="ja"></textarea>' +
  '</main></div>';

/** In one look: the ink of each line on the card against the card's ground, and the ink of the line under it. */
const measure = ({ look, html, line }) => {
  const root = document.documentElement;
  root.dataset.room = 'review';
  root.dataset.register = 'hall';
  root.dataset.liveDepth = '1';
  // as the app marks its page: 北斎 is the bare default and gets an empty attribute, and the body carries the
  // contrast it starts with
  root.dataset.theme = look === 'hokusai' ? '' : look;
  document.body.className = 'v-contrast-wcag v-depth-layered ui-bi zen';
  document.body.dataset.view = 'review';
  document.body.innerHTML = html;
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (colour) => {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = colour;
    pen.fillRect(0, 0, 1, 1);
    return [...pen.getImageData(0, 0, 1, 1).data];
  };
  const light = ([r, g, b]) => {
    const part = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
  };
  // ink that lets its ground through is read as it lies on that ground
  const laid = (ink, ground) =>
    ink.slice(0, 3).map((v, i) => (v * ink[3] + ground[i] * (255 - ink[3])) / 255);
  const ratio = (ink, ground) => {
    const [hi, lo] = [light(laid(ink, ground)), light(ground)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const inkOf = (element) => rgba(getComputedStyle(element).color);
  /** what a custom property is worth as an ink, where `host` stands */
  const worth = (host, name) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    host.append(probe);
    const ink = inkOf(probe);
    probe.remove();
    return ink;
  };
  const face = document.querySelector('.review-face');
  const style = getComputedStyle(face);
  const ground = (
    `${style.backgroundImage.replace(/url\([^)]*\)/gu, '')} ${style.backgroundColor}`.match(
      /(?:rgba?|oklab|oklch|color|lab|lch)\([^()]*\)/gu,
    ) || []
  )
    .map(rgba)
    .filter((colour) => colour[3] === 255);
  const under = document.querySelector(`main > .${line}`);
  return {
    ground: ground.length,
    onCard: [...face.querySelectorAll(`.${line}`)].map((element) => ({
      tag: element.tagName.toLowerCase(),
      ink: inkOf(element).join(' '),
      worst: Math.min(...ground.map((colour) => ratio(inkOf(element), colour))),
    })),
    cardQuiet: worth(face.firstElementChild, '--card-ink-2').join(' '),
    under: inkOf(under).join(' '),
    room: worth(under.parentElement, '--zen-text').join(' '),
  };
};

for (const width of [390, 1728]) {
  describe(`the line over the answers at ${width} px`, () => {
    let host;
    beforeAll(async () => {
      host = await openCorridorSourcePage({ stylesheets, viewport: { width, height: 900 } });
    }, 60000);
    afterAll(async () => {
      await host?.close();
    });

    test('on a test question’s card it wears the card’s quiet ink and reads, in every look', async () => {
      for (const look of LOOKS) {
        const seen = await host.page.evaluate(measure, { look, html: PAGE, line: LINE });
        expect(seen.ground, `${look}: the card has a ground`).toBeGreaterThan(0);
        expect(seen.onCard.map((one) => one.tag)).toEqual(['legend', 'p', 'label']);
        for (const one of seen.onCard) {
          expect
            .soft(one.worst, `${look}: the ${one.tag} reads on the card`)
            .toBeGreaterThanOrEqual(4.5);
          expect
            .soft(one.ink, `${look}: the ${one.tag} wears the card’s quiet ink`)
            .toBe(seen.cardQuiet);
        }
      }
    }, 60000);

    test('学習中 and ひとつ戻す wear the room’s text on the dark ground, in every look', async () => {
      const html =
        '<div id="app"><main><p class="review-step">学習中</p><div class="anki-undo-slot">' +
        '<button type="button" class="chip review-undo">ひとつ戻す</button></div>' +
        `<div class="review-face"><p class="${LINE}">card</p></div><p class="${LINE}">under</p></main></div>`;
      for (const look of LOOKS) {
        const seen = await host.page.evaluate(measure, { look, html, line: LINE });
        const inks = await host.page.evaluate(() =>
          ['.review-step', '.review-undo'].map((one) => {
            const pen = document.createElement('canvas').getContext('2d');
            pen.fillStyle = getComputedStyle(document.querySelector(one)).color;
            pen.fillRect(0, 0, 1, 1);
            return [...pen.getImageData(0, 0, 1, 1).data].join(' ');
          }),
        );
        expect.soft(inks, `${look}: the step and the way back`).toEqual([seen.room, seen.room]);
      }
    }, 60000);

    test('the reading on a card’s answer carries no ring, a word beside it does', async () => {
      const word =
        '<span class="japanese-lookup-word" data-kept data-depth="met">でんりょく</span>';
      const html = `<div id="app"><main><div class="review-face"><div class="review-reading">${word}</div><p>${word}</p></div></main></div>`;
      const shown = await host.page.evaluate((page) => {
        document.body.className = 'zen';
        document.body.innerHTML = page;
        return [...document.querySelectorAll('.japanese-lookup-word')].map(
          (one) => getComputedStyle(one, '::after').display !== 'none',
        );
      }, html);
      expect(shown).toEqual([false, true]);
    }, 60000);

    test('under a sentence card, on the room’s ground, it keeps the room’s text', async () => {
      for (const look of LOOKS) {
        const seen = await host.page.evaluate(measure, { look, html: PAGE, line: LINE });
        expect.soft(seen.under, `${look}: the line under the card`).toBe(seen.room);
      }
    }, 60000);
  });
}
