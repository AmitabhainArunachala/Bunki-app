import { BaseSequencer } from 'vitest/node';

export interface CoreTimes {
  quiet: string[];
  seconds: Record<string, number>;
}
export interface RankedFile {
  name: string;
  known: boolean;
  seconds: number;
}
export const PARTS: number;
export function quietParts(count: number): number;
export function ranked(names: string[], times?: CoreTimes): RankedFile[];
export function parts(names: string[], count: number, times?: CoreTimes): string[][];
export default class CoreSequencer extends BaseSequencer {}
