import type { RoomManifest } from '../../host/types';

export const studyManifest: RoomManifest = {
  id: 'study',
  name: { en: 'Study Room', ja: '学習室' },
  step: '2',
  replaces: ['prototypes/corridor/modules/study-host.mjs'],
  plate: { firstLineKB: 16, memoryMB: 16 },
  needs: [],
};
