import type { Id, Ms } from '../core/types';

export type Kind = 'note' | 'answer';

/** What a device hands in: one note or one answer under its own letter and number. The server never reads `body`. */
export interface Handed {
  device: Id;
  n: number;
  epoch: number;
  kind: Kind;
  at: Ms;
  body: string;
}

/** The same thing once it has its place in the learner's one order. */
export interface Kept extends Handed {
  server: number;
  print: string;
  door: 'front' | 'return';
}

export type Refusal =
  | 'locked'
  | 'not-found'
  | 'taken'
  | 'unknown-device'
  | 'retired'
  | 'gap'
  | 'changed'
  | 'old-engine'
  | 'over-allowance'
  | 'too-large'
  | 'not-empty'
  | 'broken-copy'
  | 'not-local';

export const STATUS: Record<Refusal, number> = {
  locked: 401,
  'not-found': 404,
  taken: 409,
  'unknown-device': 403,
  retired: 403,
  gap: 409,
  changed: 409,
  'old-engine': 426,
  'over-allowance': 429,
  'too-large': 413,
  'not-empty': 409,
  'broken-copy': 422,
  'not-local': 403,
};

export type Taken =
  | { device: Id; n: number; ok: true; server: number; print: string; again: boolean }
  | { device: Id; n: number; ok: false; why: Refusal; expected?: number };

/** What a device may do. An old one, whose right to write is gone, may still read and bring back what it wrote before. */
export interface Rights {
  known: boolean;
  read: boolean;
  write: boolean;
  bringBack: boolean;
  epoch: number;
  /** the last number that has come in under this letter; the next one goes behind it */
  last: number;
}

export interface Page {
  items: Kept[];
  last: number;
  epoch: number;
  more: boolean;
}

/** No note is larger, in bytes: a device refuses it before it gets a number. */
export const LARGEST_BODY = 64 * 1024;

export const bytesOf = (text: string): number => new TextEncoder().encode(text).length;

/** What a device keeps of its side while the app is closed: its last number and what still waits. */
export interface Pocket {
  read(): string | null;
  write(text: string): void;
}

export interface Allowance {
  notesPerDay: number;
  bodyBytes: number;
}

export interface Spent {
  day: number;
  notes: number;
  left: number;
}

/** The nightly copy: the store's own lines in pages, with the last number and one fingerprint over all of them. */
export interface Copy {
  form: 1;
  learner: Id;
  engine: string;
  last: number;
  epoch: number;
  at: Ms;
  pages: string[][];
  print: string;
}

/** Where a store's lines lie: in memory or in a file. Lines are added, never changed. */
export interface Shelf {
  lines(): string[];
  add(line: string): void;
  clear(): void;
}

/** One request at the door, and what comes back. The same shape in memory and over 127.0.0.1. */
export interface Asked {
  path: string;
  key?: string;
  engine?: string;
  body?: unknown;
}

export interface Answered {
  status: number;
  body: unknown;
}

export type Send = (asked: Asked) => Promise<Answered>;
