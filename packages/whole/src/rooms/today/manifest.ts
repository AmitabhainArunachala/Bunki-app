import type { RoomManifest } from '../../host/types';

export const todayManifest: RoomManifest = {
  id: 'today',
  name: { en: 'Today', ja: '今日' },
  step: '3',
  replaces: ['prototypes/corridor/modules/drift.mjs'],
  plate: { firstLineKB: 8, memoryMB: 8 },
  needs: [],
};
