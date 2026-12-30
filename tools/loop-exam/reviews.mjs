import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createLearningLoop } from '../../prototypes/corridor/modules/learning-loop.mjs';
import {
  createLearningMap,
  createLearner,
  loopRow,
  recordEvents,
} from '../../prototypes/corridor/modules/learning-map.mjs';

const data = (name) =>
  JSON.parse(
    readFileSync(
      new URL('../../prototypes/corridor/data/share_alike/' + name + '.json', import.meta.url),
    ),
  );
const { words } = data('dict');
const map = createLearningMap({
  word: (w) => words[w],
  kanji: data('kanji').kanji,
  words: Object.keys(words),
});
const hour = 3600000,
  day = 24 * hour;
const at = (d, h = 12) => (20000 + d) * day + h * hour;
const loop = createLearningLoop({ ...map, dayOf: (t) => Math.floor((t - 4 * hour) / day) });
const card = 'word:電話',
  part = 'kanji:電=デン@reading';
const grade = (d, g = 3, h = 12) => [at(d, h), card, g];
const two = [grade(0, 1), grade(1), grade(2)];
const three = [...two, grade(3)];
function check(revlog, open, obslog = [], target = card + '@card') {
  const record = { revlog, obslog };
  const events = recordEvents(record);
  const read = createLearner(loop);
  const growing = { revlog: [], obslog: [] };
  read(growing);
  for (const row of revlog) {
    growing.revlog.push(row);
    read(growing);
  }
  for (const row of obslog) {
    growing.obslog.push(row);
    read(growing);
  }
  const states = [loop.replay(events), loop.replay([...events].reverse()), read(growing)];
  assert.deepEqual(
    states.map((s) => loop.isOpen(s, target)),
    [open, open, open],
    target + ' (chronological, reversed, appended)',
  );
}
for (const w of ['電話', '約束', '今日', '経験']) {
  const key = 'word:' + w;
  const rows = [0, 1, 3, 7, 15, 31, 63, 127, 255].map((d) => [at(d), key, d ? 3 : 1]);
  for (const n of [2, 3, 8])
    test(w + ' after ' + n + ' ordinary review days', () =>
      check(rows.slice(0, n + 1), n < 3, [], key + '@card'),
    );
}
test('03:59 is still the second day', () => check([...two, [at(3, 4) - 1, card, 3]], true));
test('04:00 is the third day', () => check([...two, grade(3, 3, 4)], false));
test('neither the miss day nor a repeated date earns another day', () =>
  check([grade(0, 1), grade(0, 3, 13), grade(1), grade(1, 3, 16), grade(2)], true));
test('a reading revealed before the third review does not count', () =>
  check(three, true, [[at(3, 9), 'tap', card, 1]]));
test('undo withdraws the third review', () => check([...three, [at(3, 13), card, 0, 3]], true));
test('a later miss starts the count again', () =>
  check([...two, grade(3, 1), grade(4), grade(5)], true));
// The first plain prompt after a review is a *new* place. Consume it up front
// to test repetition separately from genuine later transfer.
const plain = (d) => loopRow(at(d), card + '@card', true);
test('three choices in a previously visited place cannot replace reviews', () =>
  check([grade(0, 1)], true, [-1, 1, 2, 3].map(plain)));
test('a familiar place cannot supply the third day between two reviews', () =>
  check(two, true, [-1, 3].map(plain)));
test('a genuinely new place still proves on the first later unaided answer', () =>
  check([grade(0, 1)], false, [plain(1)]));
test('the word closes independently of the reading', () =>
  check(three, false, [loopRow(at(0, 11), part, false, { place: '電車' })]));
test('a part with its own miss still needs its own answer', () =>
  check(three, true, [loopRow(at(0, 11), part, false, { place: '電車' })], part));
test('another word cannot discharge the part either', () =>
  check([[at(1), 'word:電車', 3]], true, [loopRow(at(0), part, false, { place: '電話' })], part));
test('an observation is not a grade and cannot cancel review days', () =>
  check(three, false, [[at(2, 13), 'sensei', card, 1, 'form-miss', 'synthetic-turn']]));
