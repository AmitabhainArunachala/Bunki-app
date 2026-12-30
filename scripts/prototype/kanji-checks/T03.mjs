/** T03 · seven-failing-scripts-judged. Seven test scripts for kanji fail today and nobody has said why. When this is true
 * each of them passes and runs for every change, and one paper says for each fault whether the test or the app was wrong.
 *
 * What a change must give this check:
 *   1. cases in tools/corridor-verifier-contracts.test.mjs that start the seven scripts, as for T01 and T02, with at least
 *      the cases they had at the ground;
 *   2. docs/KANJI_STUDY_SUBSYSTEM/year-end-build/judged-scripts.json: an object with the path of each script as a name and
 *      a list of lines under it. A line is { "case", "wrong", "why" }: the name of the case or the step that failed,
 *      "test" or "app", and a sentence with the reason. For an assertion that was changed the line also has "before" and
 *      "after": the whole assertion as it stood and as it stands now, copied from the two files. One line speaks for one
 *      assertion. A later change that alters the screen on purpose writes "changed" instead: then nobody was wrong.
 * `node scripts/prototype/kanji-checks/T03.mjs` prints every assertion that was changed and has no line yet.
 * How it could be true for nothing: an assertion made weaker until it passes. So every demand of the ground that is gone
 * (same-tests.mjs says what a demand is) needs its line, its successor has to stand in the file, an exact comparison may
 * not become a vague one, and no script may have fewer cases or fewer assertions than before.
 * Once the row is pinned, a change is compared with the `next` it came from and no longer with the ground: what it takes
 * away needs its line on the paper, and what others changed before it does not. T01, T02 and T04 ask the same. */
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { bare, demandsOf, LOOSE, lostDemands, STRICT } from './same-tests.mjs';
import { atGround, git, isFile, once, some } from './source.mjs';
import { heldByTheCheck } from './T01.mjs';

const PAPER = 'docs/KANJI_STUDY_SUBSYSTEM/year-end-build/judged-scripts.json';
/** The scripts and the cases they had at the ground; 0 for a plain program without cases. */
const SEVEN = [
  ['prototypes/corridor/tools/test-kanji-course-ui.mjs', 35],
  ['prototypes/corridor/tools/test-kanji-family.mjs', 8],
  ['prototypes/corridor/tools/test-kanji-family-navigation.mjs', 20],
  ['prototypes/corridor/tools/test-kanji-library-inventory.mjs', 9],
  ['prototypes/corridor/tools/verify-skip-symbols.mjs', 0],
  ['prototypes/corridor/tools/test-kanji-next-reference-ui.mjs', 33],
  ['tools/test-kanji-course-hooks.mjs', 12],
];

const kindOf = (assertion) => {
  const names = [...String(assertion).matchAll(/\.(\w+)\(/gu)].map(([, name]) => name);
  if (names.some((name) => STRICT.test(name))) return 'exact';
  return names.some((name) => LOOSE.test(name)) ? 'vague' : 'other';
};

/** The file as it was before: at the ground, or, for a pinned row, where this change left `next`. */
function earlier(t, file) {
  if (!t.held) return atGround(t, file);
  const from = once(t, 'where this change began', () => {
    for (const next of ['origin/next', 'HEAD^1'])
      try {
        return git(t, 'merge-base', next, 'HEAD').trim();
      } catch {
        // a copy without that name: ask the other
      }
    throw new Error('nothing says where this change began');
  });
  try {
    return git(t, 'show', `${from}:${file}`);
  } catch {
    return null;
  }
}

/** Whether a piece of a file holds one whole demand, as same-tests.mjs names it. */
function holds(piece, what) {
  const demand = what.replace(/ \(\d+ times\)$/u, '');
  try {
    if (demandsOf(piece).counts.has(demand)) return true;
  } catch {
    // no program of its own: compared as text
  }
  const text = bare(demand.replace(/^(?:assertion|entry|case [\w.]+(?:\([\s\S]*\))?) /u, ''));
  return text.length > 0 && bare(piece).includes(text);
}

/** The demands of a file that are gone and that no line of the paper explains: a list of faults in plain words. */
export function unexplained(t, file, lines = []) {
  const name = file.split('/').at(-1);
  const before = earlier(t, file);
  if (before === null) return [];
  const { lost, old, today } = lostDemands(before, t.read(file));
  const faults = [];
  const sum = ({ loose, strict }) => loose + strict;
  if (today.cases < old.cases) faults.push(`${name}: ${today.cases} cases, ${old.cases} before`);
  if (sum(today) < sum(old)) faults.push(`${name}: ${sum(today)} assertions, ${sum(old)} before`);
  const spoken = new Set();
  for (const what of lost) {
    const said = what.slice(0, 160);
    if (/^\d+ cases switched off$/u.test(what)) {
      faults.push(`${name}: ${what}`);
      continue;
    }
    const entry = what.startsWith('entry '); // a line speaks for its assertion and for every entry of its lists
    const about = lines.filter(({ before: one }) => holds(String(one ?? ''), what));
    const line = about.find((one) => entry || !spoken.has(one));
    if (!line) {
      faults.push(
        about.length
          ? `${name}: its line speaks for another change already: ${said}`
          : `${name}: changed without a line: ${said}`,
      );
      continue;
    }
    if (!entry) spoken.add(line);
    const after = String(line.after ?? '');
    const whole = [...today.counts.keys()].some(
      (one) => (entry || !one.startsWith('entry ')) && holds(after, one),
    );
    if (bare(after).length < 8 || !today.text.includes(bare(after)) || !whole)
      faults.push(`${name}: "after" is no whole demand of the file for ${said}`);
    else if (kindOf(line.before) === 'exact' && kindOf(after) === 'vague')
      faults.push(`${name}: an exact comparison became a vague one: ${said}`);
  }
  return faults;
}

/** What the paper says of each script, or nothing when there is none. */
export const paperOf = (t) => (isFile(t, PAPER) ? t.json(PAPER) : {});

/** What the paper owes for one script that failed: a list of faults in plain words. */
export function judged(t, file, lines) {
  const name = file.split('/').at(-1);
  if (!Array.isArray(lines) || !lines.length) return [`${name} has no line on the paper`];
  const faults = [];
  for (const line of lines)
    if (
      !['test', 'app', 'changed'].includes(line.wrong) ||
      String(line.case ?? '').trim().length < 4 ||
      String(line.why ?? '').trim().length < 20
    )
      faults.push(`${name}: a line does not say what failed, who was wrong and why`);
  if (lines.every(({ wrong }) => wrong === 'changed'))
    faults.push(`${name}: no line says who was wrong when it failed`);
  return [...faults, ...unexplained(t, file, lines)];
}

export const check = {
  id: 'T03',
  needs: 'source',
  async run(t) {
    const paper = paperOf(t);
    const faults = SEVEN.flatMap(([file]) => judged(t, file, paper[file]));
    const { ok, saw } = await heldByTheCheck(t, SEVEN, { judge: false });
    const lines = SEVEN.reduce((sum, [file]) => sum + (paper[file]?.length ?? 0), 0);
    return {
      ok: ok && !faults.length,
      saw:
        `${saw}; ` +
        (isFile(t, PAPER)
          ? `the paper has ${lines} lines${faults.length ? `, and ${faults.length} faults: ${some(faults, 3)}` : ' and covers every changed assertion'}`
          : 'no paper judges them'),
    };
  },
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { readFileSync, existsSync, statSync } = await import('node:fs');
  const t = {
    root: process.cwd(),
    file: (path) => path,
    read: (path) => readFileSync(path, 'utf8'),
    run: (command, args, options) =>
      execFileSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options }),
  };
  const paper = existsSync(PAPER) && statSync(PAPER).isFile() ? JSON.parse(t.read(PAPER)) : {};
  for (const [file] of SEVEN) {
    const { cases, loose, strict } = demandsOf(t.read(file));
    console.log(`${file}: ${cases} cases, ${loose + strict} assertions`);
    for (const fault of judged(t, file, paper[file])) console.log(`  ${fault}`);
  }
}
