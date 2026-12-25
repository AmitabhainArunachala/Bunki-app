import type { Return } from '../../core/types';
import type { Doors } from './doors';
import { DOORS } from './list';
import type { Door, DoorName, Hands, Outcome } from './types';

/** The search field: the same list, found by a word in either language. What it runs was the learner's idea. */
export function searchDoors(query: string): Door[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return DOORS.filter(
    (d) =>
      d.name.includes(q) || d.says.en.toLowerCase().includes(q) || d.says.ja.includes(query.trim()),
  );
}

/** The test walk: every door once, with the input the list itself gives. */
export async function walkAll(doors: Doors, from: Return): Promise<Record<DoorName, Outcome>> {
  const seen = {} as Record<DoorName, Outcome>;
  for (const d of doors.list)
    seen[d.name] = await doors.call(d.name, d.sample, { caller: 'walk', idea: 'yours', from });
  return seen;
}

/** What the mind is told: the same list for every room, as names, one sentence and the shape of the input. */
export function asTools(): { name: DoorName; description: string; input_schema: Door['takes'] }[] {
  return DOORS.map((d) => ({
    name: d.name,
    description: `${d.says.en} ${d.says.ja}`,
    input_schema: d.takes,
  }));
}

/** Stand-in hands until the shell wires the host: each gives the smallest thing that fits, and writes down what it did. */
export function standInHands(log: string[] = []): Hands {
  const gives: Partial<Record<DoorName, unknown>> = {
    lines: { lines: [] },
    find_clip: { clips: [] },
    next_reading: { readings: [] },
    how_much: { known: 0, of: 0 },
    look_back: { days: [] },
    what_stays: { enough: false, shares: [] },
    how_we_learn: { entry: 'learning:spacing' },
    play: { ready: 'sound:stand-in@0' },
    write_line: { line: 'line:stand-in@0', writtenByAI: true },
  };
  const hands = {} as Hands;
  for (const d of DOORS) {
    hands[d.name] = async () => {
      log.push(d.name);
      const out = gives[d.name] ?? {};
      if (!d.undo) return { gives: out };
      return {
        gives: out,
        undo: async () => {
          log.push(`undo ${d.name}`);
        },
      };
    };
  }
  return hands;
}
