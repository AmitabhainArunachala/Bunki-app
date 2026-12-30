/** R10a · course-door-says-kanji. Whoever looks for kanji lessons finds the kanji course by its name, in English and in
 * Japanese.
 *
 * The course has three doors: the Lessons row in Learn, whose room begins with the course, the button in the kanji
 * finder, and the button on the page of a kanji that is in the course. What a change must give this check: these doors
 * keep their ids, and the words of each say kanji and lesson or course, 漢字 and レッスン, コース, 講座, 授業 or 稽古.
 * The Learn row may name the vocabulary lessons as well. The words are what is printed, not a name for screen readers.
 * How it could be true for nothing, and what stands against that: a right name on a door that leads elsewhere. So each
 * door is pressed, and the course has to stand there. */
/* global document */
import { comes } from './lib.mjs';

const DOORS = [
  ['the Lessons row in Learn', '?room=dojo', '[data-study-door="lessons"]'],
  ['the button in the kanji finder', '?room=search', '#kanjidex-course', '#words-kanji'],
  ['the button on the page of 日', '?kanji=日', '#kanji-course-unit-door'],
];
const NAMED = {
  en: [/\bkanji\b/iu, /\b(?:lessons?|course)\b/iu],
  ja: [/漢字/u, /レッスン|コース|講座|授業|稽古/u],
};

export const check = {
  id: 'R10a',
  needs: 'browser',
  async run(t) {
    const wrong = [];
    const names = [];
    for (const lang of ['en', 'ja'])
      for (const [where, go, door, first] of DOORS) {
        const { page, press, context } = await t.open({ go, lang });
        if (first) await press(first);
        const button = page.locator(door).first();
        await button.waitFor({ state: 'visible' });
        const says = (await button.innerText()).replace(/\s+/gu, ' ').trim();
        names.push(says);
        if (!NAMED[lang].every((word) => word.test(says))) wrong.push(`${where} says "${says}"`);
        else {
          await button.tap();
          const there = await comes(
            page,
            () => document.querySelector('#kanji-course-menu, #kanji-course-title'),
            null,
            10_000,
          );
          if (!there) wrong.push(`${where} does not lead to the course`);
        }
        await t.shot(page, `${lang}-${names.length}`);
        await context.close();
      }
    return {
      ok: !wrong.length,
      saw: wrong.length
        ? `not named as kanji lessons: ${wrong.join('; ')}`
        : `the three doors of the course say kanji lessons in both languages: ${names.map((one) => `"${one}"`).join(', ')}`,
    };
  },
};
