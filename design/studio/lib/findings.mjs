// What we read about how people raise craft, and what became of each finding. "studio findings" counts them.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, REPO, readLines } from './store.mjs';

export const STATES = {
  check: 'the tool refuses a card that breaks it, or does it by itself',
  shown: 'the tool measures it and shows the number, and a person or a judge decides',
  step: 'a required step in the skill',
  advice: 'a sentence in a guide, nothing more',
  dropped: 'tried or weighed, and left out, with why',
  open: 'not done yet',
};
export const findings = () => readLines(join(HOME, 'library/findings.jsonl'));

/** Every finding that claims to be in use must point at the line that does it. */
export function lintFindings() {
  const bad = [];
  const ids = new Set();
  for (const f of findings()) {
    if (ids.has(f.id)) bad.push(`${f._at}: "${f.id}" is there twice.`);
    ids.add(f.id);
    for (const field of ['who', 'url', 'read', 'finding', 'change', 'state']) if (!f[field]) bad.push(`${f._at}: finding "${f.id}" has no "${field}".`);
    if (!(f.state in STATES)) bad.push(`${f._at}: "state" is one of ${Object.keys(STATES).join(', ')}.`);
    if (['check', 'shown', 'step', 'advice'].includes(f.state)) {
      const [file, words] = [f.where?.split('#')[0], f.where?.split('#').slice(1).join('#')];
      const path = file && join(REPO, file);
      if (!words || !existsSync(path)) bad.push(`${f._at}: finding "${f.id}" says it is in use, but "where" points nowhere.`);
      else if (!readFileSync(path, 'utf8').includes(words)) bad.push(`${f._at}: finding "${f.id}" points to "${words}" in ${file}, and it isn't there any more.`);
    } else if (!f.why) bad.push(`${f._at}: say "why" "${f.id}" is ${f.state}.`);
  }
  return bad;
}
