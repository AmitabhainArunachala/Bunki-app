import { describe, expect, it } from 'vitest';
import { createTodayRoom, threeOf, todayManifest } from '../../src/rooms/today/index';
import type { Offer } from '../../src/rooms/today/index';
import { standInHost } from '../checks/host';
import { sheet } from '../checks/page';

const offer = (n: number): Offer => ({
  id: `o${n}`,
  what: { kind: 'word', id: `entry:word${n}#s1` },
  line: { en: `Read line ${n} again`, ja: `${n}行目をもう一度` },
});
const seven = [1, 2, 3, 4, 5, 6, 7].map(offer);

describe('Today', () => {
  it('says what it replaces', () => {
    expect(todayManifest.replaces).toEqual(['prototypes/corridor/modules/drift.mjs']);
  });

  it('three things, never a list: seven offers draw three doors and no word about the rest', async () => {
    const { at, root, page } = sheet();
    await createTodayRoom({ offers: async () => seven }).enter(standInHost().host, at);
    expect(root.all('BUTTON')).toHaveLength(3);
    expect(page.made.filter((tag) => ['ul', 'ol', 'li', 'table', 'tr'].includes(tag))).toEqual([]);
    expect(root.textContent).not.toMatch(/more|left|残り|あと/);
  });

  it('the same thing twice counts once', () => {
    expect(threeOf([offer(1), offer(1), offer(2), offer(3), offer(4)]).map((o) => o.id)).toEqual([
      'o1',
      'o2',
      'o3',
    ]);
  });

  it('broken on purpose: an offer that brings a red number along shows neither', async () => {
    const loud = seven.map((o) => ({ ...o, overdue: 12, colour: 'red', style: 'color:#f00' }));
    const { at, root } = sheet();
    await createTodayRoom({ offers: async () => loud }).enter(standInHost().host, at);
    expect(root.textContent).not.toMatch(/12|overdue|late|遅れ/);
    expect(root.attributes().join(' ')).not.toMatch(/red|#f00|style|class/);
  });

  it('each door speaks English and Japanese, and a press opens it through the host', async () => {
    const { host, calls, opened } = standInHost();
    const { at, root } = sheet();
    const room = createTodayRoom({ offers: async () => seven });
    await room.enter(host, at);
    const second = root.all('BUTTON')[1];
    expect(second?.children.map((c) => [c.lang, c.textContent])).toEqual([
      ['ja', '2行目をもう一度'],
      ['en', 'Read line 2 again'],
    ]);
    second?.click();
    expect(opened).toEqual([{ kind: 'word', id: 'entry:word2#s1' }]);
    expect(room.exit()).toEqual({ room: 'today', scroll: 0, phase: 'reading', focus: 'o2' });
    expect(calls).toEqual(['open']);
  });

  it('with nothing waiting it says so, calmly', async () => {
    const { at, root } = sheet();
    await createTodayRoom({ offers: async () => [] }).enter(standInHost().host, at);
    expect(root.all('BUTTON')).toHaveLength(0);
    expect(root.textContent).toContain('Nothing is waiting.');
    expect(root.textContent).toContain('好きなところへどうぞ。');
  });

  it('broken on purpose: when today cannot be worked out, no door is invented', async () => {
    const { at, root } = sheet();
    const gone = async (): Promise<Offer[]> => {
      throw new Error('the record is not open yet');
    };
    await createTodayRoom({ offers: gone }).enter(standInHost().host, at);
    expect(root.all('BUTTON')).toHaveLength(0);
    expect(root.textContent).toContain('Nothing is lost.');
  });

  it.todo(
    'step 3: the three things are worked out from the record: what is due, a line caught, a place left',
  );
  it.todo('step 3: tomorrow at least one of the three is another one');
  it.todo('step 3: Today stands where the old first screen stood, one touch from the sky');
  it.todo(
    'step 3: no colour of the three doors is the red of the word in the hand, checked on the painted page',
  );
});
