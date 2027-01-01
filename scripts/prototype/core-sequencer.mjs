// Splits the unit test files between the parts of `next / core` by how long each took there
// (core-test-times.json), and runs the longest first. With --shard=i/n every file goes to exactly
// one part. The last three eighths of the parts get the quiet files: they measure real seconds, so they
// run away from the heavy ones. Every file is placed, longest first, on the part of its kind with
// the least work so far. A file missing from the times counts as a few seconds and is run first in
// its part, so a new slow file does not start last. tools/core-sequencer.test.mjs holds that no file
// is lost or run twice.
import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { URL } from 'node:url';
import { BaseSequencer } from 'vitest/node';

const TIMES = JSON.parse(readFileSync(new URL('./core-test-times.json', import.meta.url), 'utf8'));
const NEW_FILE_SECONDS = 2;

/** The parts of `next / core`. The workflow names each of them; the test compares the two. */
export const PARTS = 16;

/** How many of the parts, the last ones, run the quiet files and nothing else. */
export function quietParts(count) {
  return count > 1 ? Math.max(1, Math.floor((count * 3) / 8)) : 0;
}

/** The names, longest first. */
export function ranked(names, times = TIMES) {
  return names
    .map((name) => {
      const known = Object.hasOwn(times.seconds, name);
      return { name, known, seconds: known ? times.seconds[name] : NEW_FILE_SECONDS };
    })
    .sort((a, b) => b.seconds - a.seconds || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** All parts at once: an array of `count` lists of names. */
export function parts(names, count, times = TIMES) {
  const split = Array.from({ length: count }, () => []);
  const heavy = count - quietParts(count);
  const load = split.map(() => 0);
  for (const { name, seconds } of ranked(names, times)) {
    const quiet = heavy < count && times.quiet.includes(name);
    const [first, end] = quiet ? [heavy, count] : [0, heavy];
    const part = load.indexOf(Math.min(...load.slice(first, end)), first);
    load[part] += seconds;
    split[part].push(name);
  }
  return split;
}

export default class CoreSequencer extends BaseSequencer {
  #name(spec) {
    return relative(this.ctx.config.root, spec.moduleId).split(sep).join('/');
  }

  async shard(files) {
    const { index, count } = this.ctx.config.shard;
    const mine = new Set(parts([...new Set(files.map((f) => this.#name(f)))], count)[index - 1]);
    return files.filter((f) => mine.has(this.#name(f)));
  }

  async sort(files) {
    const order = ranked([...new Set(files.map((f) => this.#name(f)))]);
    const names = [...order.filter((f) => !f.known), ...order.filter((f) => f.known)].map(
      (f) => f.name,
    );
    const place = new Map(names.map((name, i) => [name, i]));
    return [...files].sort((a, b) => place.get(this.#name(a)) - place.get(this.#name(b)));
  }
}
