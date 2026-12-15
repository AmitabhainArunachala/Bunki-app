/** Independent expectation for one deliberate word-box opening. Do not call
 * the runtime's reducer or infer the expected key from the resulting record. */
export function afterWordBox(previous, word) {
  const memory = previous ?? { version: 1, listUsed: {}, opened: {} };
  const key = `word:${word}`;
  return {
    ...memory,
    opened: { ...memory.opened, [key]: (memory.opened[key] ?? 0) + 1 },
  };
}
