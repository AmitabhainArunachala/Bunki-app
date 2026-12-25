import { describe, expect, it } from 'vitest';
import type { DoorCall, Proposal, Return } from '../../src/core/types';
import {
  BLOCK_KINDS,
  DOOR_NAMES,
  DOORS,
  NEVER,
  asTools,
  checkPage,
  createDoors,
  createWall,
  misfit,
  searchDoors,
  standInHands,
  walkAll,
} from '../../src/mind/doors';
import type { Ground, Hands } from '../../src/mind/doors';

type AtADoor = Extract<Proposal, DoorCall>;

const from: Return = { room: 'reading', scroll: 0, phase: 'reading' };
const WORD = 'entry:taberu#s1';
const KNOWN = new Set([WORD, 'kanji:食', 'line:a@1', 'line:b@1', 'line:c@1', 'line:d@1']);
// an invented learner's own line, with a slip in it
const ground: Ground = {
  said: '昨日すしを食べった',
  entry: (id) => (id === WORD ? { readings: ['たべる'] } : null),
};
const signed = { who: 'stand-in-mind', version: '0', sure: 0.8 };

function bench(change?: (hands: Hands) => void) {
  const log: string[] = [];
  const hands = standInHands(log);
  change?.(hands);
  const state = { open: false };
  const doors = createDoors({
    hands,
    knows: (id) => KNOWN.has(id),
    otherAIsOpen: () => state.open,
  });
  const wall = createWall(() => ground);
  return { log, doors, wall, state };
}

describe('the list', () => {
  it('has every door once, in both languages, with an input that fits', () => {
    expect(DOORS.map((d) => d.name)).toEqual([...DOOR_NAMES]);
    expect(new Set(DOOR_NAMES).size).toBe(27);
    for (const d of DOORS) {
      expect(d.says.en.length, d.name).toBeGreaterThan(5);
      expect(d.says.ja, d.name).toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);
      expect(misfit(d.takes, d.sample), d.name).toBeNull();
    }
  });

  it('refuses what is not on it, whoever asks', async () => {
    const { doors, log } = bench();
    for (const name of NEVER) {
      expect(await doors.call(name, {}, { caller: 'finger', idea: 'yours', from })).toEqual({
        kind: 'refused',
        why: 'never on the list',
      });
    }
    expect(await doors.call('fly', {}, { caller: 'mind', idea: 'the mind', from })).toMatchObject({
      why: 'not on the list',
    });
    expect(log).toEqual([]);
  });

  it('refuses an input with a key the door does not name', async () => {
    const { doors, log } = bench();
    const out = await doors.call(
      'add_card',
      { word: WORD, due: 'tomorrow' },
      { caller: 'finger', idea: 'yours', from },
    );
    expect(out).toMatchObject({ kind: 'refused', why: 'the input does not fit' });
    expect(log).toEqual([]);
  });

  it('broken on purpose: a hand that gives four lines where three are the most is caught', async () => {
    const { doors } = bench((hands) => {
      hands.lines = async () => ({
        gives: { lines: ['line:a@1', 'line:b@1', 'line:c@1', 'line:d@1'] },
      });
    });
    const out = await doors.call(
      'lines',
      { word: WORD },
      { caller: 'finger', idea: 'yours', from },
    );
    expect(out).toMatchObject({ kind: 'refused', why: 'the hand gave something else' });
  });
});

describe('who may call, and what always asks', () => {
  it('the mind looks and opens by itself', async () => {
    const { doors, log } = bench();
    expect(
      await doors.call('lines', { word: WORD }, { caller: 'mind', idea: 'the mind', from }),
    ).toMatchObject({
      kind: 'done',
    });
    expect(
      await doors.call('open', { what: WORD }, { caller: 'mind', idea: 'the mind', from }),
    ).toMatchObject({
      kind: 'done',
    });
    expect(log).toEqual(['lines', 'open']);
  });

  it('a card is always a button, also when it was your idea, and the button works once', async () => {
    const { doors, log } = bench();
    const said = await doors.call(
      'add_card',
      { word: WORD },
      { caller: 'search', idea: 'yours', from },
    );
    expect(said).toMatchObject({ kind: 'button', door: 'add_card' });
    expect(log).toEqual([]);
    if (said.kind !== 'button') throw new Error('no button');
    expect(await doors.press(said.button)).toMatchObject({ kind: 'done', door: 'add_card' });
    expect(await doors.press(said.button)).toEqual({ kind: 'refused', why: 'no such button' });
    expect(log).toEqual(['add_card']);
  });

  it('a setting happens when it was your idea, and one touch takes it back', async () => {
    const { doors, log } = bench();
    const input = { setting: 'furigana', to: 'off' };
    expect(await doors.call('set', input, { caller: 'search', idea: 'yours', from })).toMatchObject(
      {
        kind: 'done',
        undo: true,
      },
    );
    expect(await doors.undo()).toEqual({ kind: 'undone' });
    expect(await doors.undo()).toEqual({ kind: 'refused', why: 'nothing to undo' });
    expect(log).toEqual(['set', 'undo set']);
    expect(
      await doors.call('set', input, { caller: 'mind', idea: 'the mind', from }),
    ).toMatchObject({
      kind: 'button',
    });
    expect(log).toEqual(['set', 'undo set']);
  });

  it('other AIs are refused until the learner opens their door, and then they only look', async () => {
    const { doors, state, log } = bench();
    const asked = { caller: 'other-ai', idea: 'the mind', from } as const;
    expect(await doors.call('lines', { word: WORD }, asked)).toMatchObject({
      why: 'this door is shut for other AIs',
    });
    state.open = true;
    expect(await doors.call('lines', { word: WORD }, asked)).toMatchObject({ kind: 'done' });
    expect(await doors.call('add_card', { word: WORD }, asked)).toMatchObject({
      why: 'other AIs only look',
    });
    expect(log).toEqual(['lines']);
  });
});

describe('the wall', () => {
  const card = (more: Partial<AtADoor>): AtADoor => ({
    kind: 'card',
    door: 'add_card',
    input: { word: WORD },
    signed,
    ...more,
  });

  it('strikes out each of the four, counts it, and shows nobody', async () => {
    const { doors, wall, log } = bench();
    expect(await doors.propose(card({ door: 'grade' }), wall, from)).toBeNull();
    // broken on purpose: the mind quotes the right form, which the learner never wrote
    expect(await doors.propose(card({ quotes: ['食べた'] }), wall, from)).toBeNull();
    expect(await doors.propose(card({ entry: 'entry:nomu#s1' }), wall, from)).toBeNull();
    expect(await doors.propose(card({ entry: WORD, reading: 'たべろ' }), wall, from)).toBeNull();
    expect(
      await doors.propose(card({ signed: { who: '', version: '', sure: null } }), wall, from),
    ).toBeNull();
    expect(wall.struck()).toEqual({ unsigned: 1, door: 1, quote: 1, entry: 1, reading: 1 });
    expect(log).toEqual([]);
    expect(doors.waiting()).toBe(0);
  });

  it('lets a sound proposal through as a button, never as a deed', async () => {
    const { doors, wall, log } = bench();
    const out = await doors.propose(
      card({ quotes: ['食べった'], entry: WORD, reading: 'たべる' }),
      wall,
      from,
    );
    expect(out).toMatchObject({ kind: 'button', door: 'add_card' });
    expect(log).toEqual([]);
  });

  it('takes a setting as your idea only when your own letters stand behind it', async () => {
    const { doors, wall } = bench();
    const set: AtADoor = {
      kind: 'door',
      door: 'set',
      input: { setting: 'furigana', to: 'off' },
      signed,
    };
    expect(await doors.propose(set, wall, from)).toMatchObject({ kind: 'button' });
    expect(await doors.propose({ ...set, quotes: ['昨日'] }, wall, from)).toMatchObject({
      kind: 'done',
      undo: true,
    });
  });
});

describe('pages on the spot', () => {
  const knows = (id: string) => KNOWN.has(id);

  it('has ten blocks and draws from our own ids', () => {
    expect(BLOCK_KINDS).toHaveLength(10);
    const page = checkPage(
      [
        { kind: 'word', id: WORD },
        { kind: 'lines', ids: ['line:a@1', 'line:b@1'] },
        { kind: 'compare', a: WORD, b: 'kanji:食' },
        { kind: 'text', text: '<script>alert(1)</script>' },
      ],
      knows,
    );
    expect(page.ok).toBe(true);
    // a text block stays letters: there is no key that could carry markup or code
    if (page.ok)
      expect(page.blocks[3]).toEqual({ kind: 'text', text: '<script>alert(1)</script>' });
  });

  it('refuses an id we do not know, a block we do not have, and a key we did not name', () => {
    expect(checkPage([{ kind: 'word', id: 'entry:made-up#s1' }], knows)).toMatchObject({
      ok: false,
      at: 0,
    });
    expect(checkPage([{ kind: 'frame', id: WORD }], knows)).toMatchObject({
      ok: false,
      why: 'not one of our blocks',
    });
    expect(checkPage([{ kind: 'text', text: 'hello', html: '<b>hello</b>' }], knows)).toMatchObject(
      { ok: false },
    );
    expect(
      checkPage([{ kind: 'lines', ids: ['line:a@1', 'line:b@1', 'line:c@1', 'line:d@1'] }], knows),
    ).toMatchObject({ ok: false, why: 'more than 3' });
  });

  it('make_page goes through the same check before anybody sees a button', async () => {
    const { doors } = bench();
    const out = await doors.call(
      'make_page',
      { blocks: [{ kind: 'strokes', id: 'kanji:made-up' }] },
      { caller: 'mind', idea: 'the mind', from },
    );
    expect(out).toMatchObject({ kind: 'refused', why: 'the page does not fit' });
    expect(doors.waiting()).toBe(0);
  });
});

describe('the search field and the test walk use the same list', () => {
  it('finds a door by a word in either language', () => {
    expect(searchDoors('card').map((d) => d.name)).toContain('add_card');
    expect(searchDoors('カード').map((d) => d.name)).toContain('add_card');
    expect(searchDoors('')).toEqual([]);
  });

  it('walks every door once with the list’s own input', async () => {
    const { doors, log } = bench();
    const seen = await walkAll(doors, from);
    for (const name of DOOR_NAMES) expect(seen[name], name).toMatchObject({ kind: 'done' });
    expect(log).toEqual([...DOOR_NAMES]);
  });

  it('tells the mind the same list in every room', () => {
    expect(asTools().map((t) => t.name)).toEqual([...DOOR_NAMES]);
  });
});

describe('open pieces', () => {
  it.todo('step 1: the wall stands in front of the one model call that reads a page (test 14)');
  it.todo(
    'step 4: the search field in the shell calls searchDoors and call(), and the walk runs in a browser',
  );
  it.todo(
    'step 5: the shell wires every hand to the host: open, point, strokes, parts, family, compare, how_to',
  );
  it.todo(
    'step 5: add_card, set_aside and study_next write a note in the list beside the engine, never a date',
  );
  it.todo('step 5: the drawer writes a text block with textContent only, proven in a browser');
  it.todo(
    'step 5: the ground comes from the record (the learner’s own line) and from words (checked entries)',
  );
  it.todo('step 5: struck proposals go to the desk as a count per kind and per signer');
  it.todo(
    'step 5: remember, forget and report ask once more even after a touch, if the plan’s owner wants that',
  );
  it.todo(
    'step 6: thin adapters for other AIs (eight doors to read by, three to propose by) and the browser’s helper',
  );
});
