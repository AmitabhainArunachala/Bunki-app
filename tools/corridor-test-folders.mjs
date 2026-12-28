import { afterAll } from 'vitest';

// File scope, including failed assertions. Registered before the file so its
// own afterAll hooks can still inspect the site before this last hook runs.
const fileEnd = Symbol.for('bunki.corridor.fileEnd');
const disposers = new Set();
globalThis[fileEnd] = disposers;
afterAll(() => {
  for (const dispose of disposers) dispose();
  delete globalThis[fileEnd];
});
