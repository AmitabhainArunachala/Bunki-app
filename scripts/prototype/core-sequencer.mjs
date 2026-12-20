// Splits the unit test files between the parts of `next / core` by how long each took there
// (core-test-times.json), and runs the longest first. With --shard=i/n every file goes to exactly
// one part: each is placed, longest first, on the part with the least work so far; part 1 starts
// with the shared-study verifiers' time, since it runs them first. A file missing from the times
// counts as a few seconds and is run first in its part, so a new slow file does not start last.
import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { URL } from 'node:url';
import { BaseSequencer } from 'vitest/node';

const TIMES = JSON.parse(readFileSync(new URL('./core-test-times.json', import.meta.url), 'utf8'));
const NEW_FILE_SECONDS = 2;

export default class CoreSequencer extends BaseSequencer {
  #key(spec) {
    return relative(this.ctx.config.root, spec.moduleId).split(sep).join('/');
  }

  #ranked(files) {
    return files
      .map((spec) => {
        const key = this.#key(spec);
        const known = Object.hasOwn(TIMES.seconds, key);
        return { spec, key, known, seconds: known ? TIMES.seconds[key] : NEW_FILE_SECONDS };
      })
      .sort((a, b) => b.seconds - a.seconds || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  }

  async shard(files) {
    const { index, count } = this.ctx.config.shard;
    const load = Array.from({ length: count }, (_, i) => (i === 0 ? TIMES.firstPartHeadStart : 0));
    const mine = [];
    for (const f of this.#ranked(files)) {
      let part = 0;
      for (let i = 1; i < count; i++) if (load[i] < load[part]) part = i;
      load[part] += f.seconds;
      if (part === index - 1) mine.push(f.spec);
    }
    return mine;
  }

  async sort(files) {
    const ranked = this.#ranked(files);
    return [...ranked.filter((f) => !f.known), ...ranked.filter((f) => f.known)].map((f) => f.spec);
  }
}
