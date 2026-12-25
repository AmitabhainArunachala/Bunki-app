/** What every room has to do, whoever wrote it: say who it is, draw in both languages, and bring the learner back to where
 *  they stood even when the app was closed in between; and never look at a clock. What a room may import is the other
 *  half of the same law, in rings.ts. */
import type { Return } from '../../src/core/types';
import type { Room } from '../../src/host/types';
import { standInHost, type Watched } from './host';
import { sheet, type StandInElement } from './page';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** runs with a clock that tells who looks at it */
async function withoutClock<T>(seen: string[], run: () => Promise<T>): Promise<T> {
  const real = globalThis.Date;
  globalThis.Date = new Proxy(real, {
    construct(target, args: ConstructorParameters<DateConstructor>) {
      seen.push('new Date');
      return Reflect.construct(target, args) as Date;
    },
    apply(target, self, args) {
      seen.push('Date()');
      return Reflect.apply(target, self, args) as string;
    },
    get(target, key, self) {
      if (key === 'now') seen.push('Date.now');
      return Reflect.get(target, key, self) as unknown;
    },
  });
  try {
    return await run();
  } finally {
    globalThis.Date = real;
  }
}

/** A finger that knows no room: it scrolls, and it touches once whatever stood there, but not the way out. */
async function touchEverything(root: StandInElement): Promise<void> {
  root.scrollTop = 120;
  const out = (el: StandInElement | null): boolean =>
    el !== null && (el.getAttribute('data-act') === 'back' || out(el.parent));
  for (const el of root.all().filter((one) => one.tagName !== '#text' && !out(one))) {
    el.click();
    await tick();
  }
}

const same = (a: Return, b: Return): boolean => JSON.stringify(a) === JSON.stringify(b);

/** What this room does against the law; an empty list is a pass. `make` gives a new one each time, as when the app
 *  was closed and opened again. */
export async function breaches(
  make: () => Room,
  watched: Watched = standInHost(),
): Promise<string[]> {
  const found: string[] = [];
  const { id, name } = make().manifest;
  if (!id || !name.en || !name.ja)
    found.push('the manifest lacks an id or a name in both languages');
  const { host, datesRead } = watched;
  try {
    await withoutClock(datesRead, async () => {
      const untouched = make();
      await untouched.enter(host, sheet().at);
      const door = untouched.exit();
      if (door.room !== id) found.push(`the way back names "${door.room}", not "${id}"`);

      const room = make();
      const { at, root } = sheet();
      await room.enter(host, at);
      await tick();
      if (!/[A-Za-z]{3}/.test(root.textContent)) found.push('nothing on it reads in English');
      if (!/[\u3040-\u30ff\u4e00-\u9fff]/.test(root.textContent))
        found.push('nothing on it reads in Japanese');
      await touchEverything(root);
      const stood = room.exit();
      if (same(stood, door)) found.push('the way back says nothing about where the learner stood');

      // the record went through text, and the app was opened anew
      const again = make();
      await again.enter(host, sheet().at, JSON.parse(JSON.stringify(stood)) as Return);
      const back = again.exit();
      if (!same(back, stood))
        found.push(
          `came back to another place: ${JSON.stringify(back)} for ${JSON.stringify(stood)}`,
        );
    });
  } catch (error) {
    found.push(`threw: ${error instanceof Error ? error.message : String(error)}`);
  }
  for (const date of new Set(datesRead)) found.push(`saw a date: ${date}`);
  return found;
}
