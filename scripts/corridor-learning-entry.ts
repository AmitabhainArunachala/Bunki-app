/** Source practice & unified mastery projection use kernel contracts; no native IO. */
export * from '../packages/domain/src/contracts/source-practice.ts';
export * from '../packages/domain/src/projections/mastery-view.ts';
export { parseEvent } from '../packages/domain/src/events/parse.ts';
export { sha256Hex } from '../packages/persistence/src/hash.ts';
export * as identityContract from '../prototypes/corridor/contracts/identity/identity.mjs';
export * as learnerProjectionContract from '../prototypes/corridor/contracts/learner-projection/projection.mjs';
