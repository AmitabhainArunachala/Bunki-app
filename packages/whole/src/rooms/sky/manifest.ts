import type { RoomManifest } from '../../host/types';

export const skyManifest: RoomManifest = {
  id: 'sky',
  name: { en: 'The sky', ja: '空' },
  step: '0.3',
  // today's mount stays until the new sky has passed; then the door changes and this file goes
  replaces: ['prototypes/corridor/sky/mount.mjs'],
  plate: { firstLineKB: 48, memoryMB: 192 },
  needs: [],
};
