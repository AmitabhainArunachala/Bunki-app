/** G04 · landing-gate-per-change. Every kanji change that landed had passed the whole gate on the very commit that landed:
 * the required check, both reading robots, and a line for "New in this build" on every commit that touches the app.
 *
 * A landed kanji change is a pull request that was merged into `next` after the ground and whose branch name begins with
 * `claude/kanji-`. The same judge serves by hand, before a landing:
 *
 *   node scripts/prototype/kanji-checks/G04.mjs <number of the pull request>
 *
 * It prints what stands in the way and exits 1 while something does. It then also names what the coordinator reads and this
 * row does not ask for: the "ready to show" jobs, findings on the pull request that nobody has answered, what the job
 * "Node contracts" says besides its known fault, and who edited the checks. The last because no test sees a check that one
 * change weakens and the next one then passes.
 * A change from another branch that touches the kanji files is named and not judged.
 * How it could be true for nothing: with no landed change the row is false; a robot that read an older commit does not
 * count, because the commit it names is compared with the head. */
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { besideThem, checkRuns, landedKanjiChanges, REQUIRED, said } from './landed.mjs';

const CODEX = 'chatgpt-codex-connector[bot]';
const DEVIN = 'devin-ai-integration[bot]';
const APP = 'prototypes/corridor/';
/** What scripts/prototype/whats-new.mjs counts as the app. */
const touchesApp = (path) =>
  path.startsWith(APP) &&
  !path.startsWith(`${APP}tools/`) &&
  !path.endsWith('.test.mjs') &&
  !['whats-new.mjs', 'modules/verify-seams.mjs', 'modules/seams-cycle-ratchet.json'].includes(
    path.slice(APP.length),
  );
/** The line that says which row of the list a commit belongs to, or why nobody can see it. */
const saysWhatsNew = (message) =>
  [...message.matchAll(/^whats-new:[ \t]*(\S.*)$/gimu)].some(([, line]) => {
    const none = /^none\b[\s,:.-]*(.*)$/iu.exec(line);
    return !none || none[1].trim().length >= 8;
  });

function pages(t, path) {
  const rows = [];
  for (let page = 1; ; page += 1) {
    const some = t.gh(`${path}?per_page=100&page=${page}`);
    if (!Array.isArray(some)) throw new Error(`GitHub gave no list for ${path}`);
    rows.push(...some);
    if (some.length < 100) return rows;
  }
}

/** Judges one pull request on its present head: { ok, head, problems, beside }. `problems` are the four things this row
 * asks for; `beside` is what else the coordinator reads. */
export function judgeLanding(t, number) {
  const pull = t.gh(`{repo}/pulls/${number}`);
  const head = pull.head.sha;
  const problems = [];
  const beside = [];

  const runs = checkRuns(t, head);
  const core = said(runs.get(REQUIRED));
  if (core !== 'success') problems.push(`"${REQUIRED}" is ${core} on ${head.slice(0, 9)}`);
  for (const [name, run] of runs)
    if (/^ready to show/u.test(name) && said(run) !== 'success')
      beside.push(`"${name}" is ${said(run)}`);

  const states = pages(t, `{repo}/issues/${number}/comments`)
    .filter((one) => one.user.login === CODEX)
    .map((one) => /<!-- codex-review-state:v1 (\{.*?\}) -->/u.exec(one.body)?.[1])
    .filter(Boolean)
    .map((text) => JSON.parse(text).code_review);
  const codex = states.at(-1);
  if (!codex) problems.push('Codex has left no summary');
  else if (codex.commit_sha !== head)
    problems.push(`Codex read ${String(codex.commit_sha).slice(0, 9)}, not the head`);
  else if (codex.status !== 'completed') problems.push(`Codex is ${codex.status}`);
  else if (codex.has_unresolved_findings !== false) problems.push('Codex has open findings');

  const read = pages(t, `{repo}/pulls/${number}/reviews`)
    .filter((one) => one.user.login === DEVIN)
    .map((one) => one.commit_id);
  if (!read.includes(head))
    problems.push(
      read.length ? `Devin read ${read.at(-1).slice(0, 9)}, not the head` : 'Devin has not read it',
    );

  const commits = pages(t, `{repo}/pulls/${number}/commits`).filter(
    (one) => one.parents.length < 2,
  );
  if (!commits.length) throw new Error(`pull request ${number} has no commit`);
  if (commits.length >= 250) throw new Error(`pull request ${number} has more commits than listed`);
  let app = 0;
  for (const { sha, commit } of commits) {
    const { files } = t.gh(`{repo}/commits/${sha}`);
    if (!files.some((one) => touchesApp(one.filename) || touchesApp(one.previous_filename ?? '')))
      continue;
    app += 1;
    if (!saysWhatsNew(commit.message))
      problems.push(`commit ${sha.slice(0, 9)} touches the app without a Whats-new line`);
  }

  const comments = pages(t, `{repo}/pulls/${number}/comments`);
  const answered = new Set(comments.map((one) => one.in_reply_to_id).filter(Boolean));
  const open = comments.filter(
    (one) => !one.in_reply_to_id && /\[bot\]$/u.test(one.user.login) && !answered.has(one.id),
  );
  if (open.length) beside.push(`${open.length} findings on its lines have no answer`);

  return { ok: !problems.length, number, head, app, problems, beside };
}

/** The job beside the required one, and the fault of `next` that keeps it red. Every other line it has would be red in the
 * full verification as well, and behind the known one nobody sees it. */
const CONTRACTS = 'next / core · Node contracts';
const KNOWN = 'scripts/ci/battery.test.mjs:767';
function whatTheContractsSay({ gh, logOf }, head) {
  const run = checkRuns({ gh }, head).get(CONTRACTS);
  if (said(run) !== 'failure') return [`"${CONTRACTS}" is ${said(run)}`];
  const faults = [...logOf(run.id).matchAll(/ FAIL (\S+:\d+) (.*)$/gmu)]
    .filter(([, place]) => place !== KNOWN)
    .map(([, place, name]) => `"${CONTRACTS}" fails in ${place} ${name.trim()}`);
  return faults.length
    ? [...new Set(faults)]
    : [`"${CONTRACTS}" fails in ${KNOWN} alone, as on next`];
}

const CHECKS = 'scripts/prototype/kanji-checks';
/** Which files of the scoreboard a pull request edits, and for each row it wins who edited that row's check before it. */
function whoEditedTheChecks(t, number) {
  const files = pages(t, `{repo}/pulls/${number}/files`);
  const before = (path) => {
    const [last] = t.gh(`{repo}/commits?sha=next&path=${path}&per_page=1`);
    if (!last) return 'by this change itself, which brings it in';
    const pulls = t.gh(`{repo}/commits/${last.sha}/pulls`).map((one) => `#${one.number}`);
    // the commit is exact; GitHub names every pull request that holds it, also one that has nothing to do with the row
    return `in ${last.sha.slice(0, 9)}${pulls.length ? ` (held by ${pulls.join(', ')})` : ''}`;
  };
  const edited = files
    .filter((one) =>
      [`${CHECKS}/`, 'scripts/prototype/kanji-scoreboard.mjs', 'tools/kanji-rungs-'].some((path) =>
        one.filename.startsWith(path),
      ),
    )
    .map((one) => `${one.status} ${one.filename}`);
  const won = files
    .filter((one) => one.status === 'added')
    .map((one) => /\/year-end-build\/held\/(\w+)\.json$/u.exec(one.filename)?.[1])
    .filter(Boolean);
  return [
    ...(edited.length > 12 ? [`${edited.length} files of the scoreboard are edited here`] : edited),
    ...won.map(
      (id) => `it wins ${id}, whose check was last edited ${before(`${CHECKS}/${id}.mjs`)}`,
    ),
    ...(won.length ? [`the folder of all checks was last edited ${before(CHECKS)}`] : []),
  ];
}

export const check = {
  id: 'G04',
  needs: 'github',
  async run(t) {
    const landed = landedKanjiChanges(t);
    if (!landed.length) return { ok: false, saw: `no kanji change has landed yet${besideThem(t)}` };
    const judged = landed.map((pull) => judgeLanding(t, pull.number));
    const short = judged.filter(({ ok }) => !ok);
    return {
      ok: !short.length,
      saw:
        (short.length
          ? `${short.length} of ${landed.length} landed changes missed the gate: ` +
            short.map(({ number, problems }) => `#${number}: ${problems.join('; ')}`).join(' · ')
          : `all ${landed.length} landed changes passed the gate on the landed head: ` +
            judged.map(({ number, app }) => `#${number} (${app} commits on the app)`).join(', ')) +
        besideThem(t),
    };
  },
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const number = Number(process.argv[2]);
  if (!(number > 0)) throw new Error('say which pull request');
  const ask = (path) =>
    execFileSync('gh', ['api', path.replace('{repo}', 'repos/AmitabhainArunachala/Bunki-app')], {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
    });
  const github = {
    gh: (path) => JSON.parse(ask(path)),
    logOf: (job) => ask(`{repo}/actions/jobs/${job}/logs`),
  };
  const { ok, head, app, problems, beside } = judgeLanding(github, number);
  for (const problem of problems) console.log(`IN THE WAY  ${problem}`);
  for (const one of [
    ...beside,
    ...whatTheContractsSay(github, head),
    ...whoEditedTheChecks(github, number),
  ])
    console.log(`ALSO        ${one}`);
  console.log(
    `#${number} at ${head.slice(0, 9)}, ${app} commits on the app: ${ok ? 'the gate is passed' : 'not yet'}`,
  );
  process.exitCode = ok ? 0 : 1;
}
