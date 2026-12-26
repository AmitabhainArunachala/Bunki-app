import { BaseSequencer } from 'vitest/node';

export interface CoreTimes {
  firstPartHeadStart: number;
  quiet: string[];
  seconds: Record<string, number>;
}
export interface RankedFile {
  name: string;
  known: boolean;
  seconds: number;
}
export function ranked(names: string[], times?: CoreTimes): RankedFile[];
export function parts(names: string[], count: number, times?: CoreTimes): string[][];
export default class CoreSequencer extends BaseSequencer {}
