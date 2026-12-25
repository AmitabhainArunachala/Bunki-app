/** Every room of the app, and the one file that fills what each of them reads. */
import type { Id, Place, Target } from '../core/types';
import type { Room } from '../host/types';
import { STORY, inventedSky, inventedWord, storyWords } from '../parts/index';
import type { Parts } from '../parts/index';
import { createGames, standInTexts as gameTexts } from '../rooms/games/index';
import { createHand, standInTexts as handTexts } from '../rooms/hand/index';
import { createMe } from '../rooms/me/index';
import { createPapers, standInTexts as paperTexts } from '../rooms/papers/index';
import { createReader } from '../rooms/reader/index';
import { buildSkyTable, createSkyRoom } from '../rooms/sky/index';
import { createStream, standInTexts as streamTexts } from '../rooms/stream/index';
import { createStudyRoom } from '../rooms/study/index';
import { standIns as talkStandIns, talkRoom } from '../rooms/talk/index';
import { createTea, standInTexts as teaTexts } from '../rooms/tea/index';
import { createTodayRoom } from '../rooms/today/index';
import type { Offer } from '../rooms/today/index';
import { createWordRoom } from './word-room';

export interface RoomList {
  /** in the order of the bar; the first is where the app opens. A new room is one more line here. */
  list: readonly Room[];
  /** not in the bar: `open` leads here */
  word: Room;
  /** the full entry of a place or a target; gives the room to go to */
  open(what: Place | Target): Id;
}

/** Three things out of what the learner did: what was looked up last, then a word of the story. */
function offers(parts: Parts): Offer[] {
  const again = [...parts.memory.lookUps()].reverse().map(({ on, capture }) => ({
    id: on.id,
    what: on,
    line: {
      en: `Look at ${capture.surface} once more. You looked it up.`,
      ja: `${capture.surface}をもう一度見てみましょう。調べた言葉です。`,
    },
  }));
  const first = {
    id: 'offer:first-word',
    what: inventedWord('雨'),
    line: { en: 'Begin with a word: 雨.', ja: '雨という言葉から始めましょう。' },
  };
  return [...again, first];
}

export function createRoomList(parts: Parts): RoomList {
  const { library, ports, memory } = parts;
  // whoever hands a room its content hands in its texts
  for (const [source, text] of [
    ...gameTexts,
    ...handTexts,
    ...paperTexts,
    ...streamTexts,
    ...teaTexts,
  ])
    library.add(source, text);

  const word = createWordRoom(parts.pages);
  const started = ports.now();

  return {
    word: word.room,
    open(what) {
      word.turnTo(parts.open(what));
      return word.room.manifest.id;
    },
    list: [
      createTodayRoom({ offers: () => Promise.resolve(offers(parts)) }),
      createReader({ ...library.add(STORY.source, STORY.text), words: storyWords() }),
      createStudyRoom({ next: () => memory.next() }),
      // the sky's own door is joined in step 0.3 (ticket 0.3-05); until then its words stand as a list
      createSkyRoom({
        door: () => Promise.reject(new Error('no sky is joined yet')),
        table: buildSkyTable(inventedSky),
        on: () => false,
      }),
      talkRoom({
        ...talkStandIns(),
        begin: (now) => parts.mind.begin(parts.card(), now),
        device: 'phone',
        usual: 900,
        who: 'aki',
        talk: 'talk:invented@1',
        ours: (line) => library.line(line),
        passed: () => ports.now() - started,
      }),
      createTea(),
      createStream(),
      createGames(),
      createHand(),
      createPapers(),
      createMe(parts.own),
    ],
  };
}
