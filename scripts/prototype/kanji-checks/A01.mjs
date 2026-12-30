/** A01 · kanji-address-opens-the-door. A learner can keep the kanji module on the home screen or send it to a friend: the
 * address `?room=kanji` opens Bunki with the Wall standing, and nothing has to be pressed on the way.
 *
 * What a change must give this check: that address, `room` being a name the start of the app already treats as a place;
 * and a row in prototypes/corridor/whats-new.mjs whose `go` is that address, which arrives with no press
 * (`arrive: { show: true }`) and lands on the open Wall. The preview gate presses that row in Chromium and in WebKit, so
 * the row is what proves the address on an iPhone's engine; here it is opened in Chromium. Every row leaves that list
 * when a build has been shown to the owner, so a row that has been there and is gone counts as well.
 * How it could be true for nothing, and what stands against that: an address that opens the first screen or an empty
 * Wall. So the Wall has to cover the phone, and a press on it has to open a kanji. */
/* global URLSearchParams, document */
import { wallShows } from './lib.mjs';
import { APP, git, GROUND } from './source.mjs';
import { pressWall } from './wall.mjs';

export const ADDRESS = '?room=kanji';
const LIST = `${APP}whats-new.mjs`;

/** Opens the address for a new learner; says what stands there when it is not the Wall. */
export async function openAddress(t) {
  const visit = await t.open({ go: ADDRESS });
  if (await wallShows(visit.page, 12_000)) return visit;
  const place = await visit.page.evaluate(() => document.body.dataset.view);
  return { ...visit, instead: `${ADDRESS} opens no Wall; it leads to "${place}"` };
}

export const check = {
  id: 'A01',
  needs: 'browser',
  async run(t) {
    const { page, errors, instead } = await openAddress(t);
    if (instead) return { ok: false, saw: instead };
    const kanji = await pressWall(page);
    if (!kanji)
      return { ok: false, saw: `${ADDRESS} opens a Wall on which a press opens no kanji` };
    await t.shot(page);
    if (errors.length)
      return { ok: false, saw: `${ADDRESS} opens the Wall with a fault: ${errors[0]}` };
    const { ROWS } = await t.load(LIST);
    const row = ROWS.find(
      ({ go, arrive, land }) =>
        new URLSearchParams(go).get('room') === 'kanji' &&
        arrive?.show === true &&
        /#bunki-poster-root/u.test(land?.see ?? ''),
    );
    const been = row
      ? ''
      : git(t, 'log', '--format=%h', `-S${ADDRESS}`, `${GROUND}..HEAD`, '--', LIST).trim();
    const proof = row ? `"${row.en}" takes it` : "a row of What's new has taken it";
    return row || been
      ? {
          ok: true,
          saw: `${ADDRESS} opens the Wall, ${kanji} opens on it, and ${proof} to both engines`,
        }
      : {
          ok: false,
          saw: `${ADDRESS} opens the Wall, but no row of What's new takes it to WebKit`,
        };
  },
};
