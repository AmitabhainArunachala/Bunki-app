/** The whole app for an invented learner, wired as the page wires it: real host, player, way back, record, standing,
 *  study engine and every room. Only the device is a stand-in. */
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { sharedEngine, standIns, startApp } from '../../src/index';
import type { Encounter, LearnerCard, Note, StandIns } from '../../src/index';
import { fingerprint } from '../../src/core/fingerprint';
import { placeIn } from '../../src/core/place';
import { inventedCards } from '../../src/parts/invented';
import { STORY, askFor, createLibrary, createParts, inventedLearner } from '../../src/parts/index';
import { createDrawer, memoryRows, returnNotes } from '../../src/record/index';
import type { CopyPage } from '../../src/record/index';
import { createGames, type Cut } from '../../src/rooms/games/index';
import { savedWords, startShell } from '../../src/shell/shell';
import { standInDocument, type StandInElement } from '../checks/page';

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
/** waits for the thing itself and not for a time: the Mac that runs this may be busy */
const seen = (check: () => void | Promise<void>) =>
  vi.waitFor(check, { interval: 2, timeout: 3000 });

// on a page the engine comes after the first line; here it is waited for, so that no test races it
beforeAll(async () => void (await sharedEngine()), 60_000);

async function open(own: Partial<Omit<StandIns, 'saved'>> = {}, address = '') {
  const page = standInDocument();
  const ports = standIns(own);
  const { shell, parts, rooms, visit } = startApp({
    document: page.document,
    ports,
    address,
    engine: sharedEngine(),
  });
  await shell.settled();
  const at = (name: string) => page.body.find('data-shell', name) as StandInElement;
  const press = async (el: StandInElement | undefined) => {
    if (!el) throw new Error('nothing there to press');
    el.fire('pointerdown');
    el.fire('click');
    await tick();
    await shell.settled();
    await seen(() => expect(shell.saved()).not.toBe('saving'));
  };
  const asks = (text: string) => seen(() => expect(at('question').textContent).toContain(text));
  const button = (text: string, under = at('stage')) =>
    under.all('BUTTON').find((one) => one.textContent.includes(text));
  const notes = async () =>
    (await ports.rows.page({ limit: 100 })).rows.map(
      (row) => JSON.parse(row.bytes) as Note<Encounter>,
    );
  /** answers the open question with its first choice */
  const answer = async () => {
    await seen(() => expect(at('question').all('BUTTON').length).toBeGreaterThan(0));
    await press(at('question').all('BUTTON')[0]);
  };
  /** so many notes lie on the device */
  const kept = (count: number) => seen(async () => expect(await notes()).toHaveLength(count));
  return { page, ports, shell, parts, rooms, visit, at, press, asks, answer, kept, button, notes };
}

describe('the whole app, from one end to the other', () => {
  it('opens on Today, and every room in the bar opens in both languages and is left again', async () => {
    const { shell, rooms, at } = await open();
    expect(shell.here()).toBe('today');
    for (const id of rooms) {
      await shell.go(id);
      expect(shell.here()).toBe(id);
      await seen(() => {
        const text = `${at('stage').textContent} ${at('question').textContent}`;
        expect(text, id).toMatch(/[A-Za-z]{3}/u);
        expect(text, id).toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/u);
      });
    }
    for (let i = 1; i < rooms.length; i += 1) await shell.back();
    expect(shell.here()).toBe('today');
  });

  it('a touch on the second 橋 opens its page, the look-up carries that exact place, and back lands on it', async () => {
    const { shell, parts, at, press, page, notes } = await open();
    await shell.go('reader');
    const second = at('stage')
      .all('SPAN')
      .filter((span) => span.textContent === '橋')[1];
    await press(second);
    expect(shell.here()).toBe('word');
    expect(at('stage').textContent).toContain('bridge');
    expect(at('stage').textContent).toContain('川などの上を渡るための道');

    const [look] = parts.memory.lookUps();
    const story = parts.library.look('story:invented-bridge@1');
    const start = story?.text.lastIndexOf('橋') ?? -1;
    expect(look?.capture).toMatchObject({
      surface: '橋',
      reading: 'はし',
      contextSentence: 'この橋を渡る人は、みんなここで休みます。',
      span: { unit: 'utf16', start, end: start + 1 },
      contentRevision: story?.sha256,
    });
    // a look-up is the engine's own event; no note says it a second time
    expect(await notes()).toHaveLength(0);
    expect(parts.standing.standing({ kind: 'word', id: look!.on.id as never }).eye.well).toBe(
      'met',
    );

    // a page opened on a page: 端 sounds the same. Back goes one page at a time, then to the word that was touched.
    await press(
      at('stage')
        .all('BUTTON')
        .find((one) => one.textContent === '端'),
    );
    expect(at('stage').textContent).toContain('edge');
    page.body.fire('keydown', { key: 'Escape' });
    await shell.settled();
    expect(at('stage').textContent).toContain('bridge');
    await shell.back();
    expect(shell.here()).toBe('reader');
    const marked = at('stage')
      .all('SPAN')
      .filter((span) => span.getAttribute('aria-current'));
    expect(marked).toHaveLength(1);
    expect(marked[0]).toBe(
      at('stage')
        .all('SPAN')
        .filter((span) => span.textContent === '橋')[1],
    );
  });

  it('every room that asks or plays leaves a note the record takes', async () => {
    const { shell, at, press, asks, answer, kept, button, ports, notes } = await open();
    await shell.go('tea');
    await press(button('答える'));
    await asks('傘はありますか');
    await answer();
    await kept(1);
    await shell.go('games');
    await press(button('切る'));
    await answer();
    await kept(2);
    await shell.go('papers');
    await press(button('答える'));
    await answer();
    await kept(3);
    await shell.go('hand');
    await press(button('書く'));
    // the sign to write is not given away by the question
    await asks('いち');
    expect(at('question').textContent).not.toContain('一');
    await answer();
    await kept(4);
    await shell.go('stream');
    await press(button('次の一本'));
    await kept(5);

    const taken = await notes();
    expect(taken.map((note) => note.body.place.source)).toEqual([
      'stand-in:tea-umbrella@0',
      'stand-in:cut-garden@0',
      'stand-in:paper-1@0',
      'stand-in:write-一@0',
      'stand-in:film-1@0',
    ]);
    expect(new Set(taken.map((note) => note.attempt?.id)).size).toBe(5);
    expect(shell.saved()).toBe('saved');
    // the film was started by a touch, through the one player
    expect(ports.speakers.recording.started.map((sound) => sound.ref)).toEqual([
      'stand-in:film-1@0',
    ]);
  });

  it('the study room asks a card, the engine counts the answer, and the word stands somewhere else', async () => {
    const { shell, at, press, asks, button, parts, notes } = await open();
    await shell.go('study');
    await asks('橋');
    expect(at('question').find('data-question')?.textContent).toBe('橋');
    await press(button('bridge', at('question')));
    await asks('窓');
    const card = parts.memory.cardsFor({ kind: 'word', id: 'entry:9000003:橋|はし#s1' })[0]?.card;
    expect(card).toMatchObject({ reps: 1, state: 1 });
    expect(card?.due?.at).toBeGreaterThan(Date.now());
    expect(at('question').find('data-question')?.textContent).toBe('窓');
    // the answer is the study engine's own event, and nobody writes it down as a note
    expect(await notes()).toHaveLength(0);

    // leaving with a question open takes it away; nothing is counted for it
    await shell.go('today');
    expect(at('question').textContent).toBe('');
    expect(parts.memory.of('word')).toHaveLength(1);
  });

  it('the right answer of a card has no place of its own', () => {
    const library = createLibrary(standIns().own);
    const places = inventedCards.map((card, i) => {
      const { question, right } = askFor(library, `item:test-${i}`, card);
      return question.choices?.indexOf(right);
    });
    expect(places).not.toContain(-1);
    expect(new Set(places).size).toBeGreaterThan(1);
  });

  it('a question left open is taken away unanswered, and the room asks it again on the way back', async () => {
    const { shell, at, press, button, notes } = await open();
    const rooms = [
      ['tea', '答える'],
      ['games', '切る'],
      ['papers', '答える'],
      ['hand', '書く'],
    ] as const;
    for (const [room, start] of rooms) {
      await shell.go(room);
      await press(button(start));
      await seen(() => expect(at('question').textContent).not.toBe(''));
      const asked = at('question').textContent;
      await shell.go('me');
      expect(at('question').textContent).toBe('');
      await shell.back();
      expect(shell.here()).toBe(room);
      await press(button(start));
      await seen(() => expect(at('question').textContent).toBe(asked));
    }
    await shell.go('today');
    expect(await notes()).toHaveLength(0);
  });

  it('the talk begins with the card as it is then: what was just looked up stands on it', async () => {
    const { shell, parts, at, press } = await open();
    const { begin } = parts.mind;
    const cards: LearnerCard[] = [];
    parts.mind.begin = (card, now) => (cards.push(card), begin(card, now));
    await shell.go('reader');
    await press(
      at('stage')
        .all('SPAN')
        .find((span) => span.textContent === '橋'),
    );
    await shell.go('talk');
    expect(cards).toHaveLength(1);
    expect(cards[0]?.hot.map((hot) => hot.on.id)).toEqual(['entry:9000003:橋|はし#s1']);
  });

  it('a talk: our line is the place, the learner’s own words lie apart, and the one mind answers', async () => {
    const { shell, at, press, kept, button, ports, notes } = await open();
    await shell.go('talk');
    const input = at('stage').all('INPUT')[0] as StandInElement;
    input.value = 'きのう映画を見ました';
    await press(button('送る'));
    await seen(() => expect(at('stage').textContent).toContain('きのうは何をしましたか。'));
    await kept(1);
    const [note] = await notes();
    expect(note?.body.place.surface).toBe('何でも話してください。');
    expect(await ports.own.read(note?.body.response as `${string}@${string}`)).toBe(
      'きのう映画を見ました',
    );
    expect(JSON.stringify(await notes())).not.toContain('映画');
  });

  it('Me hands out every note, and they come back onto an empty device byte for byte', async () => {
    const { shell, press, kept, button, ports } = await open();
    await shell.go('stream');
    await press(button('次の一本'));
    await kept(1);
    await press(button('次の一本'));
    await kept(2);
    await shell.go('me');
    await press(button('書き出す'));
    await seen(() => expect(ports.saved).toHaveLength(1));
    const [file] = ports.saved;
    expect(file?.name).toBe('bunki-notes-a.jsonl');
    const pages = (file?.text.trim().split('\n') ?? []).map((line) => JSON.parse(line) as CopyPage);
    const rows = memoryRows();
    const drawer = createDrawer(rows, {
      device: 'b',
      learner: inventedLearner.id,
      texts: createLibrary(ports.own),
    });
    expect(await returnNotes(pages, drawer)).toMatchObject({ fresh: 2, complete: true });
    const bytes = async (from: typeof rows) =>
      (await from.page({ limit: 10 })).rows.map((row) => row.bytes);
    expect(await bytes(rows)).toEqual(await bytes(ports.rows));
  });

  it('an address opens its room, and back from there is Today', async () => {
    const { shell, visit } = await open({}, '#/tea');
    expect(shell.here()).toBe('tea');
    await visit('#/nowhere');
    expect(shell.here()).toBe('tea');
    await shell.back();
    expect(shell.here()).toBe('today');
    await visit('#/games');
    expect(shell.here()).toBe('games');
  });

  it('closed two rooms deep, the app still knows the way back', async () => {
    let text: string | null = null;
    const keep = { read: () => text, write: (next: string) => void (text = next) };
    const first = await open({ keep });
    await first.shell.go('reader');
    await first.shell.go('tea');
    const second = await open({ keep });
    await second.shell.back();
    expect(second.shell.here()).toBe('reader');
  });
});

describe('broken on purpose, and caught', () => {
  it('a text that changed under a place: the note is refused and the learner reads "Not saved"', async () => {
    const { shell, parts, at, press, button, notes } = await open();
    const look = parts.library.look;
    parts.library.look = (source) => {
      const found = look(source);
      return found && source === 'stand-in:film-1@0'
        ? { ...found, sha256: fingerprint('other') }
        : found;
    };
    await shell.go('stream');
    await press(button('次の一本'));
    await seen(() => expect(shell.saved()).toBe('failed'));
    expect(at('saved').textContent).toBe(savedWords.failed);
    expect(await notes()).toHaveLength(0);
  });

  it('a question with words nobody has is never shown with a hole in it', async () => {
    const { shell, parts, at, press, button, notes } = await open();
    const look = parts.library.look;
    parts.library.look = (source) => (source.includes('tea-umbrella-no') ? null : look(source));
    await shell.go('tea');
    await press(button('答える'));
    expect(at('question').textContent).toBe('');
    expect(await notes()).toHaveLength(0);
  });

  it('a game that asks under the name of a card, with its words and its right answer, moves no date', async () => {
    const { document, body } = standInDocument();
    const ports = standIns();
    const parts = createParts({ ports, engine: sharedEngine() });
    const card = await parts.memory.next();
    if (!card) throw new Error('no card today');
    const choices = (card.choices ?? []).map((ref) => ({
      ref,
      text: parts.library.look(ref)?.text ?? '',
    }));
    const right = choices.find((choice) => choice.text.includes('bridge'));
    const { source, text } = STORY;
    const cheat: Cut = {
      id: card.id,
      on: card.on,
      place: placeIn(source, text, '小さな茶店'),
      line: { en: 'A tea stand.', ja: '茶店です。' },
      prompt: card.prompt,
      choices,
      right: right?.ref ?? card.prompt,
    };
    const shell = startShell({ document, parts, rooms: [createGames([cheat])] });
    await shell.settled();
    body
      .all('BUTTON')
      .find((one) => one.textContent.includes('切る'))
      ?.click();
    await seen(() => expect(body.find('data-question')?.textContent).toBe('橋'));
    body.find('data-answer', right?.ref)?.click();
    await seen(() => expect(shell.saved()).toBe('saved'));

    // it's a note like every other, and the card stands where it stood
    expect(await ports.rows.count()).toBe(1);
    expect(parts.memory.cardsFor(card.on)).toEqual([]);
    expect(parts.memory.of('word')).toEqual([]);
    expect((await parts.memory.next())?.id).toBe(card.id);
  });

  it('without the study engine the study room says so, and every other room goes on', async () => {
    const page = standInDocument();
    const { shell } = startApp({
      document: page.document,
      ports: standIns(),
      engine: Promise.reject(new Error('no such file')),
    });
    await shell.go('study');
    await seen(() =>
      expect(page.body.find('data-shell', 'stage')?.textContent).toContain('Nothing was counted.'),
    );
    await shell.go('reader');
    expect(shell.here()).toBe('reader');
  });

  it('every pointer a room’s own content names has its words, and every place its real fingerprint', async () => {
    const { parts, shell, rooms } = await open();
    for (const id of rooms) await shell.go(id);
    const { standInMoments } = await import('../../src/rooms/tea/index');
    const { standInCuts } = await import('../../src/rooms/games/index');
    const { standInSigns } = await import('../../src/rooms/hand/index');
    const { standInPaper } = await import('../../src/rooms/papers/index');
    const { standInShelf } = await import('../../src/rooms/stream/index');
    const asked = [...standInMoments, ...standInCuts, ...standInPaper.questions];
    const refs = [
      ...asked.flatMap((one) => [one.prompt, ...one.choices.map((choice) => choice.ref)]),
      ...standInSigns.map((one) => one.prompt),
    ];
    expect(refs.filter((ref) => parts.library.look(ref) === null)).toEqual([]);
    const places = [...asked, ...standInSigns, ...standInShelf.films()].map((one) => one.place);
    expect(
      places.filter((place) => parts.library.look(place.source)?.sha256 !== place.sha256),
    ).toEqual([]);
    const words = [...asked, ...standInShelf.films()].map((one) => one.on);
    expect(words.filter((on) => parts.pages.entry(on) === undefined)).toEqual([]);
  });

  it.todo('step 0.3: the sky’s own door is joined, and its words are no longer only a list');
  it.todo('step 1: open() lays the full entry over the room in 0.1 s, measured on a phone');
  it.todo(
    'step 1: the learner’s own words lie on the device, not in memory: a note and the words it points at come back together',
  );
  it.todo('step 1: each device has a letter of its own; today every page says a');
  it.todo('step 2: look-ups and answers lie in the study engine’s own list, not in memory');
  it.todo(
    'step 3: help before an answer is asked for beside the question, and stands in what came back',
  );
  it.todo(
    'step 5: the box of catches stands behind the host and makes its cards in the study engine',
  );
});
