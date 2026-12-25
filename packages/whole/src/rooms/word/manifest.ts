import type { RoomManifest } from '../../host/types';

export const manifest: RoomManifest = {
  id: 'word',
  name: { en: 'Word', ja: 'ことば' },
  step: '3',
  replaces: [
    'prototypes/corridor/modules/word-sheet.mjs',
    'prototypes/corridor/corridor.js: the twenty-two functions that each open one kind of page',
  ],
  plate: { firstLineKB: 10, memoryMB: 6 },
  needs: [],
};

export const SIX = {
  am: 'What am I? · 私は何？',
  madeOf: 'What am I made of? · 何でできている？',
  inside: "What's inside me? · 中に何がある？",
  like: "Who's like me? · 似ているのは？",
  livesIn: 'Where do I live? · どこにいる？',
  met: 'Have you met me? · 会ったことは？',
} as const;

export const WELL = {
  new: 'not yet · まだ',
  met: 'met · 会った',
  learning: 'learning · 学習中',
  known: 'known · 覚えた',
  resting: 'set aside · 休み中',
} as const;
