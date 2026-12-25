import type { Id, Return, Words } from '../../core/types';

export const DOOR_NAMES = [
  'open',
  'point',
  'strokes',
  'parts',
  'family',
  'compare',
  'how_to',
  'lines',
  'find_clip',
  'next_reading',
  'how_much',
  'look_back',
  'what_stays',
  'how_we_learn',
  'play',
  'drill',
  'make_page',
  'write_line',
  'mend',
  'set',
  'keep',
  'add_card',
  'set_aside',
  'study_next',
  'remember',
  'forget',
  'report',
] as const;
export type DoorName = (typeof DOOR_NAMES)[number];

/** Not on the list, and so impossible, whoever asks. */
export const NEVER = ['grade', 'date', 'delete_record', 'send_out', 'buy'] as const;

/** The ten blocks a page is built from on the spot. */
export const BLOCK_KINDS = [
  'word',
  'lines',
  'strokes',
  'parts',
  'clip',
  'drill',
  'text',
  'compare',
  'family',
  'sound',
] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

export type Effect = 'looks' | 'opens' | 'notes' | 'asks first';
/** When a call becomes a button and waits for a touch. */
export type Asks = 'never' | 'if the mind thought of it' | 'always';
export type Caller = 'finger' | 'walk' | 'search' | 'mind' | 'browser-helper' | 'other-ai';
export type Idea = 'yours' | 'the mind';

/** The small part of JSON Schema the list uses. Nothing a key isn't named for gets through. */
export type Schema =
  | { type: 'string'; maxLength: number; enum?: readonly string[] }
  | { type: 'integer'; minimum: number; maximum: number }
  | { type: 'boolean' }
  | { type: 'array'; items: Schema; maxItems: number }
  | { type: 'object'; properties: Record<string, Schema>; required: readonly string[] };

export interface Door {
  name: DoorName;
  says: Words;
  takes: Schema;
  gives: Schema;
  effect: Effect;
  asks: Asks;
  /** one touch takes it back */
  undo: boolean;
  where: 'page' | 'server';
  /** an input that fits, for the test walk and the guide */
  sample: unknown;
}

/** What really does it. The same function a finger calls; the shell wires it to the host. */
export type Hand = (
  input: unknown,
  from: Return,
) => Promise<{ gives: unknown; undo?: () => Promise<void> }>;
export type Hands = Record<DoorName, Hand>;

export interface Asked {
  caller: Caller;
  idea: Idea;
  from: Return;
}

export type Why =
  | 'not on the list'
  | 'never on the list'
  | 'the input does not fit'
  | 'the page does not fit'
  | 'this door is shut for other AIs'
  | 'other AIs only look'
  | 'the hand gave something else'
  | 'no such button'
  | 'nothing to undo';

export type Outcome =
  | { kind: 'done'; door: DoorName; gives: unknown; undo: boolean }
  | { kind: 'button'; door: DoorName; button: Id; says: Words }
  | { kind: 'refused'; why: Why; detail?: string };
