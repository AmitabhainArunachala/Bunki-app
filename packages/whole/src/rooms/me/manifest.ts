import type { RoomManifest } from '../../host/types';

export const manifest: RoomManifest = {
  id: 'me',
  name: { en: 'Me', ja: 'わたし' },
  step: '9',
  replaces: ['prototypes/corridor/corridor.js: the settings pages and the export of the record'],
  plate: { firstLineKB: 6, memoryMB: 4 },
  needs: [],
};
