// No floating button over another button: the walk in Safari's engine (see bars-floats-clear.mjs).
import { webkit } from 'playwright-core';
import { describe } from 'vitest';
import { BROWSERS, floatWalks } from './bars-floats-clear.mjs';

describe.skipIf(!BROWSERS).each([['webkit', webkit]])(
  'no floating button takes another button’s tap · %s',
  floatWalks,
);
