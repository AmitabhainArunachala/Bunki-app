/** Planted offenders: a room that knows another room, and looks into the study engine. */
import type { FixtureCall } from '../../host/types';
import { name } from '../b/room';
import { dueAt } from '../../study/engine';

export const call: FixtureCall = { id: `${name}:${dueAt()}` };
