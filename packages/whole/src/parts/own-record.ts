import type { Id, Words } from '../core/types';
import { exportNotes } from '../record/index';
import type { Ports } from './ports';

/** What the learner may see of their own record, set and take away. The page of it reads this and keeps nothing. */
export interface OwnRecord {
  known(): { eye: number; ear: number };
  /** what was still known when it was asked again after a week, a month, three months */
  kept(): readonly { after: 'week' | 'month' | 'quarter'; asked: number; held: number }[];
  settings(): readonly Setting[];
  choose(id: Id, value: string): void;
  exportAll(): Promise<{ name: string; notes: number; bytes: number }>;
}

interface Setting {
  id: Id;
  name: Words;
  value: string;
  choices: readonly string[];
}

const SETTINGS: readonly Setting[] = [
  {
    id: 'readings',
    name: { en: 'Readings above the signs', ja: 'ふりがな' },
    value: 'on · つける',
    choices: ['on · つける', 'off · つけない'],
  },
  {
    id: 'faces',
    name: { en: 'Faces when somebody answers', ja: '答える人の顔' },
    value: 'on · 出す',
    choices: ['on · 出す', 'off · 出さない'],
  },
];

export function createOwnRecord(
  learner: Id,
  ports: Pick<Ports, 'rows' | 'device' | 'save'>,
  known: OwnRecord['known'],
): OwnRecord {
  const chosen = new Map(SETTINGS.map((one) => [one.id, one.value]));
  return {
    known,
    // nothing has been asked again after a week yet
    kept: () => [],
    settings: () => SETTINGS.map((one) => ({ ...one, value: chosen.get(one.id) ?? one.value })),
    choose: (id, value) => void chosen.set(id, value),
    async exportAll() {
      const lines: string[] = [];
      let notes = 0;
      const left = ['answers', 'look-ups', 'own-texts'];
      for await (const page of exportNotes(ports.rows, { learner, left })) {
        notes += page.rows.length;
        lines.push(JSON.stringify(page));
      }
      const text = `${lines.join('\n')}\n`;
      const name = `bunki-notes-${ports.device}.jsonl`;
      await ports.save(name, text);
      return { name, notes, bytes: new TextEncoder().encode(text).length };
    },
  };
}
