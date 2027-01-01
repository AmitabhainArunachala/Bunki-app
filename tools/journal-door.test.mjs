/* global process */
// The journal's door in Chromium; what is asked stands in journal-door.mjs.
import { chromium } from 'playwright-core';
import { describe } from 'vitest';
import { doorWalks } from './journal-door.mjs';

describe
  .skipIf(!process.env.CI && !process.env.BUNKI_BROWSER)
  .each([['chromium', chromium, ['--mute-audio']]])('the door to the journal, %s', doorWalks);
