/** One writer for each record (contracts, section 3), as data. */
export const WRITERS = [
  { record: 'answer', writer: 'engine-list', readers: ['replay', 'export', 'me'] },
  { record: 'look-up', writer: 'engine-list', readers: ['replay', 'export', 'me'] },
  // by way of the host's note(), nobody else. The replay never reads it.
  { record: 'note', writer: 'note-list', readers: ['me', 'sky', 'rooms', 'export'] },
  { record: 'place', writer: 'source-adapter', readers: ['reader', 'player', 'sky', 'words'] },
  { record: 'word', writer: 'language-desk', readers: ['*'] },
  { record: 'meaning', writer: 'language-desk', readers: ['*'] },
  { record: 'item', writer: 'study-registry', readers: ['planner', 'cards', 'me'] },
  { record: 'card', writer: 'study-engine', readers: ['apps', 'sky'] },
  { record: 'due', writer: 'study-engine', readers: ['apps', 'sky'] },
  { record: 'decision', writer: 'study-engine', readers: ['apps', 'sky'] },
  { record: 'return', writer: 'host', readers: ['host'] },
  { record: 'draft', writer: 'host', readers: ['host'] },
  // signed with its version; read only by the check in front of the host
  { record: 'proposal', writer: 'model', readers: ['host-check'] },
] as const;

export type RecordName = (typeof WRITERS)[number]['record'];
export type Writer = (typeof WRITERS)[number]['writer'];
export type Allowed = { ok: true } | { ok: false; why: string };

function row(record: string): (typeof WRITERS)[number] | undefined {
  return WRITERS.find((r) => r.record === record);
}

/** Refuses everybody but the one writer of a record. */
export function mayWrite(record: string, writer: string): Allowed {
  const r = row(record);
  if (!r) return { ok: false, why: `no record is called "${record}"` };
  if (r.writer !== writer)
    return { ok: false, why: `only ${r.writer} writes a ${record}; ${writer} may not` };
  return { ok: true };
}

export function mayRead(record: string, reader: string): Allowed {
  const r = row(record);
  if (!r) return { ok: false, why: `no record is called "${record}"` };
  const readers: readonly string[] = r.readers;
  if (!readers.includes('*') && !readers.includes(reader))
    return { ok: false, why: `${reader} does not read a ${record}` };
  return { ok: true };
}

export function writerOf(record: RecordName): Writer {
  return WRITERS.find((r) => r.record === record)!.writer;
}
