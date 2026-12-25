import { describe, expect, it } from 'vitest';
import { createStream, makeSet, manifest, SET_SIZE, standInShelf } from '../../src/rooms/stream';
import type { Film } from '../../src/rooms/stream';
import { standInHost } from '../checks/host';
import { sheet } from '../checks/page';

describe('the stream', () => {
  it('a set is seven and then it is over: the eighth touch plays nothing', async () => {
    const watched = standInHost();
    const room = createStream();
    await room.enter(watched.host, sheet().at);
    for (let n = 1; n <= SET_SIZE; n += 1) expect((await room.touch()).seen).toBe(n);
    const eighth = await room.touch();
    expect(eighth).toMatchObject({ seen: 7, over: true });
    expect(watched.played).toHaveLength(7);
    expect(watched.noted).toHaveLength(7);
  });

  it('every film starts with a touch of its own, and the reason under it stands in both languages', async () => {
    const watched = standInHost();
    const { at } = sheet();
    const room = createStream();
    await room.enter(watched.host, at);
    expect(watched.played).toHaveLength(0);
    await room.touch();
    expect(watched.played).toHaveLength(1);
    expect(at.textContent).toContain('because you looked up 渡る');
    expect(at.textContent).toContain('渡るを調べたから');
  });

  it('three due, two to taste, an easy one, a surprise, and no word twice', () => {
    const set = makeSet(standInShelf.films());
    expect(set.map((film) => film.slot)).toEqual([
      'due',
      'due',
      'due',
      'taste',
      'taste',
      'easy',
      'surprise',
    ]);
    const twice: Film[] = standInShelf
      .films()
      .map((film) => (film.id === 'film-2' ? { ...film, on: set[0]!.on } : film));
    expect(() => makeSet(twice)).toThrow('too few films for the slot "due"');
  });

  it('coming back after the seventh does not start the set again', async () => {
    const watched = standInHost();
    const room = createStream();
    await room.enter(watched.host, sheet().at);
    for (let n = 0; n < SET_SIZE; n += 1) await room.touch();
    const back = room.exit();
    await room.enter(watched.host, sheet().at, back);
    expect((await room.touch()).over).toBe(true);
    expect(watched.played).toHaveLength(7);
    expect(back.room).toBe(manifest.id);
  });

  it.todo(
    'step 6: after every second or third film one small thing to do through host.ask, and it can be passed',
  );
  it.todo('step 6: "seven more" is a small link that asks the shelf for a new set');
  it.todo(
    'step 6: the shelf of the desk replaces standInShelf; a film nobody has watched is not on it',
  );
  it.todo(
    'step 6: the reason is filled in by code from an entry of the record, or the film shows none',
  );
  it.todo(
    'step 6: "talk about this one" hands the film to the talk through host.open, never by an import',
  );
  it.todo('step 6: a thin shelf says so in plain words instead of throwing');
  it.todo('step 6: nothing is kept for a film its maker calls made for children');
});
