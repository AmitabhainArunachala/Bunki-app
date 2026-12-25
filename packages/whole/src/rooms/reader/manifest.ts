import type { RoomManifest } from '../../host/types';

export const manifest: RoomManifest = {
  id: 'reader',
  name: { en: 'Reader', ja: '読む' },
  step: '1',
  replaces: [
    'prototypes/corridor/reading-position.mjs',
    'prototypes/corridor/corridor.js: enterWord, recede, keepNavigationReturn, returnFromNavigation',
  ],
  plate: { firstLineKB: 12, memoryMB: 8 },
  needs: [],
};
