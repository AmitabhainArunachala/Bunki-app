import type { Id, Place, Return, Target } from '../core/types';
import { createHost, createRooms, createWayBack } from '../host/index';
import type { HostSide } from '../host/index';
import type { Given, Met, Question, Room, Sound } from '../host/types';
import type { Learner, Parts } from '../parts/index';
import { createPlayer } from '../player/index';
import { createAsker } from './asker';
import { addressOf, moveForKey, type Move } from './way';

export type SavedState = 'idle' | 'saving' | 'saved' | 'waiting' | 'failed';

/** What the learner reads under every room, in both languages. */
export const savedWords: Record<SavedState, string> = {
  idle: '',
  saving: 'Saving… · 保存中…',
  saved: 'Saved · 保存しました',
  waiting:
    'Saved on this device. It goes on when the network is back. · この端末に保存しました。通信が戻ったら送ります。',
  failed: 'Not saved. Touch it again. · 保存できませんでした。もう一度触れてください。',
};

const NOT_OPEN =
  'This room did not open. Go anywhere else. · この部屋は開きませんでした。ほかの部屋へどうぞ。';

export interface ShellOptions {
  document: Document;
  parts: Pick<Parts, 'learner' | 'ports' | 'library' | 'keep' | 'answered'>;
  /** in the order of the bar; the way back ends in the first */
  rooms: readonly Room[];
  /** where the app opens; the first room when it's left out */
  start?: Id;
  /** rooms nobody finds in the bar: a call leads there */
  behind?: readonly Room[];
  /** readies the full entry of a place or a target and says in which room it stands */
  open?(what: Place | Target): Id;
  /** called with the address of the room that was entered */
  onAddress?(address: string): void;
}

export interface Shell {
  learner: Learner;
  here(): Id | null;
  saved(): SavedState;
  playing(): { id: Id; sound: Sound; paused: boolean } | null;
  go(room: Id): Promise<void>;
  back(): Promise<void>;
  move(move: Move): Promise<void>;
  /** the last move has finished */
  settled(): Promise<void>;
}

/** The bar, the stage and the asker, with the host in the middle: the one place where rooms and parts meet. */
export function startShell(options: ShellOptions): Shell {
  const { document: doc, parts } = options;
  const { ports, learner } = parts;
  const order = options.rooms.map((room) => room.manifest.id);
  const buttons = new Map<Id, HTMLElement>();
  let state: SavedState = 'idle';

  const make = (tag: string, name: string): HTMLElement => {
    const el = doc.createElement(tag);
    el.setAttribute('data-shell', name);
    return el;
  };
  const who = make('p', 'learner');
  who.textContent = `${learner.name.en} · ${learner.name.ja}`;
  const stage = make('main', 'stage');
  const asked = make('section', 'question');
  const status = make('p', 'saved');
  status.setAttribute('role', 'status');
  const bar = make('nav', 'way');
  bar.setAttribute('aria-label', 'Rooms · 部屋');
  const backButton = make('button', 'back');
  backButton.textContent = 'Back · 戻る';
  backButton.addEventListener('click', () => void shell.back());
  bar.append(backButton);
  for (const { manifest } of options.rooms) {
    const button = doc.createElement('button');
    button.setAttribute('data-room', manifest.id);
    button.textContent = `${manifest.name.en} · ${manifest.name.ja}`;
    button.addEventListener('click', () => void shell.go(manifest.id));
    buttons.set(manifest.id, button);
    bar.append(button);
  }
  doc.body.append(who, stage, asked, status, bar);

  function show(next: SavedState): void {
    state = next;
    status.setAttribute('data-state', next);
    status.textContent = savedWords[next];
  }

  const player = createPlayer({ speakers: ports.speakers, clock: ports.now });
  // a sound needs a learner's own touch; the touch comes before the click it ends in
  for (const touch of ['pointerdown', 'keydown']) doc.addEventListener(touch, () => player.press());

  const asker = createAsker({
    at: asked,
    words: (ref) => parts.library.look(ref)?.text ?? null,
    now: ports.now,
    newId: ports.newId,
  });

  let writing = 0;
  let lost = false;
  /** the line speaks for every note on its way: one that was lost is not covered up by one that was kept */
  async function write(met: Met) {
    if (writing === 0) lost = false;
    writing += 1;
    show('saving');
    try {
      return await parts.keep(met);
    } catch (error) {
      lost = true;
      throw error;
    } finally {
      writing -= 1;
      show(lost ? 'failed' : writing > 0 ? 'saving' : ports.online() ? 'saved' : 'waiting');
    }
  }

  async function ask(question: Question): Promise<Given> {
    const given = await asker.show(question);
    parts.answered(question, given);
    return given;
  }

  /** every room finds an empty stage, and the bar and the address say where the learner is */
  function dressed(room: Room): Room {
    return {
      manifest: room.manifest,
      exit: () => room.exit(),
      async enter(host, at, back?: Return) {
        const { id } = room.manifest;
        at.replaceChildren();
        at.setAttribute('data-here', id);
        for (const [key, button] of buttons) {
          if (key === id) button.setAttribute('aria-current', 'page');
          else button.removeAttribute('aria-current');
        }
        try {
          await room.enter(host, at, back);
        } catch (error) {
          at.replaceChildren();
          at.textContent = NOT_OPEN;
          throw error;
        }
        options.onAddress?.(addressOf(id));
      },
    };
  }

  const rooms = createRooms();
  for (const room of [...options.rooms, ...(options.behind ?? [])]) rooms.add(dressed(room));
  const side: HostSide = createHost({
    rooms,
    way: createWayBack(ports.keep),
    player,
    at: stage,
    ...(order[0] === undefined ? {} : { first: order[0] }),
    show: ask,
    write,
    async entry(what) {
      const to = options.open?.(what);
      if (to === undefined) throw new RangeError('nobody opens entries here');
      asker.drop();
      await side.go(to);
    },
  });

  // a room that failed has said so on the stage; the way goes on
  const quietly = (move: Promise<unknown>): Promise<void> =>
    move.then(
      () => undefined,
      () => undefined,
    );
  const shell: Shell = {
    learner,
    here: () => rooms.current(),
    saved: () => state,
    playing: () => player.playing(),
    settled: () => side.settled(),
    go(id) {
      if (!rooms.ids().includes(id) || rooms.current() === id) return side.settled();
      asker.drop();
      return quietly(side.go(id));
    },
    back() {
      asker.drop();
      return quietly(side.back());
    },
    move: (move) => ('to' in move ? shell.go(move.to) : shell.back()),
  };

  doc.addEventListener('keydown', (event) => {
    const target = event.target as { tagName?: string; isContentEditable?: boolean } | null;
    const typing =
      target?.isContentEditable === true || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName ?? '');
    const move = moveForKey(
      { key: event.key, code: event.code, altKey: event.altKey, typing },
      order,
    );
    if (!move) return;
    event.preventDefault();
    void shell.move(move);
  });

  show('idle');
  const start = options.start ?? order[0];
  if (start !== undefined) void shell.go(start);
  return shell;
}
