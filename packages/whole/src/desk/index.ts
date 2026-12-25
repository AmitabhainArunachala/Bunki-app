export * from './types';
export { SLIPS } from './slips';
export {
  byExample,
  deskRules,
  judge,
  kinBeforeSan,
  peopleCount,
  personAfterCountry,
  proveRules,
  weekdayInBrackets,
} from './rules';
export type { RuleFailure } from './rules';
export { DeskError, askBoth, pair, question, standInChecker } from './checkers';
export { orderOfWork, plant, runBatch } from './batch';
export type { Planted, Run } from './batch';
export { CORRECTION_WORDS, correct } from './corrections';
