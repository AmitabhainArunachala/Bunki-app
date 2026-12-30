/** G04 · landing-gate-per-change. Every kanji change that landed had passed the whole gate on the very commit that landed:
 * the required check, the two "ready to show" jobs where they ran, both reading robots with a written answer to each of
 * their findings, and a line for "New in this build" on every commit that touches the app.
 *
 * A landed kanji change is a pull request that was merged into `next` after the ground and whose branch name begins with
 * `claude/kanji-`. The same judge serves by hand, before a landing:
 *
 *   node scripts/prototype/kanji-checks/G04.mjs <number of the pull request>
 *
 * It prints what stands in the way and exits 1 while something does. It then also names what the coordinator reads and this
 * row does not ask for: what the job "Node contracts" says besides its known fault, and who edited the checks. The last
 * because no test sees a check that one change weakens and the next one then passes.
 * A change from another branch that touches the kanji files is named and not judged.
 * How it could be true for nothing: with no landed change the row is false; a robot that read an older commit does not
 * count, because the commit it names is compared with the head; a robot's word below its own finding is no answer; and
 * nothing counts that was written or edited after the landing, or the row would come true by writing the answers afterwards.
 * How it could be false for nothing: a robot may read the same commit once more, and end after the landing. Codex writes
 * that over the one summary it keeps, so its earlier reading is looked for in the reviews and notes that name the commit. A
 * reading that found nothing leaves neither, unless somebody had asked for it. Then nobody can show it any more, and the
 * check says so. So the judge belongs before a landing, and not only after it.
 * What it cannot tell: whether an answer is a good one. An answer is a sentence of a person or a session below the finding,
 * written before the landing; a line to a robot, a quote or a link alone is none. A finding that stands in the text of a
 * review and on no line has no thread. Its answer is a comment that gives the link of that review (…#pullrequestreview-…)
 * and says something. */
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

/** Every file a commit touches. GitHub gives 300 at a time and no more than 3,000. */
function filesOf(t, sha) {
  const files = [];
  for (let page = 1; ; page += 1) {
    const { files: some } = t.gh(`{repo}/commits/${sha}?page=${page}`);
    files.push(...some);
    if (some.length < 300) return files;
    if (files.length >= 3000) throw new Error(`commit ${sha} has more files than GitHub lists`);
  }
}

/** Is something said here? A quote says nothing, nor does a name alone, a link alone, bare or with a label, or the line that
 * a tool puts below. A line to a robot ("@codex …", "/devin …") counts for nothing whatever it says: an order and an answer
 * cannot be told apart by their words, and a refusal shows before the landing, while an order that counts does not. */
const speaks = (text) =>
  /\p{L}{2}/u.test(
    text
      .split('\n')
      .filter((line) => !/^\s*[>/]|^[\W_]*generated (?:by|with) \[/iu.test(line))
      .filter((line) => !/@(?:chatgpt|claude|codex|devin)/iu.test(line))
      .filter((line) => !/^\P{L}*\[[^\]]*\]\([^)]*\)\P{L}*$/u.test(line))
      .join('\n')
      .replace(/https?:[!-~]+|@[\w-]+/gu, ''),
  );

/** Judges one pull request on its present head: { ok, head, problems, beside }. `problems` are the things this row asks
 * for; `beside` is what else the coordinator reads. */
export function judgeLanding(t, number) {
  const pull = t.gh(`{repo}/pulls/${number}`);
  const head = pull.head.sha;
  const problems = [];
  const beside = [];
  /** What was there when the change landed; on a change that has not landed, all there is. */
  const inTime = (when) => !pull.merged_at || Date.parse(when) <= Date.parse(pull.merged_at);

  // a job that turned green only after the landing says nothing about what landed
  const runs = checkRuns(t, head, pull.merged_at);
  const then = (name) => said(runs.get(name), pull.merged_at);
  const when = pull.merged_at ? ' at the landing' : '';
  const core = then(REQUIRED);
  if (core !== 'success') problems.push(`"${REQUIRED}" is ${core} on ${head.slice(0, 9)}${when}`);
  for (const name of checkRuns(t, head).keys())
    if (/^ready to show/u.test(name) && then(name) !== 'success')
      problems.push(`"${name}" is ${then(name)}${when}`);

  const talk = pages(t, `{repo}/issues/${number}/comments`);
  const states = talk
    .filter((one) => one.user.login === CODEX)
    .map((one) => ({
      state: /<!-- codex-review-state:v1 (\{.*?\}) -->/u.exec(one.body)?.[1],
      done: /<relative-time datetime="([^"]+)"/u.exec(one.body)?.[1],
    }))
    .filter(({ state }) => state)
    .map(({ state, done }) => ({ ...JSON.parse(state).code_review, done }));
  const codex = states.at(-1);
  // a robot's reply in a thread is a review for GitHub, one without a text; it is no reading
  const reviews = pages(t, `{repo}/pulls/${number}/reviews`).filter(
    (one) => inTime(one.submitted_at) && one.body?.trim(),
  );
  /** Codex had read the head when it landed, whatever its summary says of a reading that ended later. */
  const readBefore =
    pull.merged_at &&
    (reviews.some((one) => one.user.login === CODEX && one.commit_id === head) ||
      talk.some(
        (one) =>
          one.user.login === CODEX &&
          inTime(one.updated_at) &&
          one.body.includes(`Reviewed commit:** \`${head.slice(0, 10)}`),
      ));
  /** The summary speaks of what was there at the landing. */
  const itsOwnTime = !codex?.done || inTime(codex.done);
  if (readBefore) {
    if (!itsOwnTime)
      beside.push(`Codex ended a second reading at ${codex.done.slice(0, 16)}, after the landing`);
  } else if (!codex) problems.push('Codex has left no summary');
  else if (codex.commit_sha !== head)
    problems.push(`Codex read ${String(codex.commit_sha).slice(0, 9)}, not the head`);
  else if (codex.status !== 'completed') problems.push(`Codex is ${codex.status}`);
  else if (!itsOwnTime)
    problems.push(
      `Codex ended a reading after the landing, at ${codex.done.slice(0, 16)}, and nothing shows an earlier one`,
    );

  // a finding is answered when a person or a session wrote below it; whether its thread was closed says nothing
  const comments = pages(t, `{repo}/pulls/${number}/comments`);
  const isRobot = (one) => /\[bot\]$/u.test(one.user.login);
  const byPeople = [...comments, ...talk].filter((one) => !isRobot(one));
  const answers = byPeople.filter((one) => inTime(one.updated_at) && speaks(one.body));
  const later = byPeople.filter((one) => inTime(one.created_at) && !inTime(one.updated_at));
  if (later.length)
    beside.push(`${later.length} comments were edited after the landing and count for nothing`);
  const answered = new Set(answers.map((one) => one.in_reply_to_id));
  const told = comments.filter((one) => isRobot(one) && !one.in_reply_to_id);
  const findings = told.filter((one) => inTime(one.created_at));
  if (told.length > findings.length)
    beside.push(`${told.length - findings.length} findings came only after the landing`);
  const open = findings.filter((one) => !answered.has(one.id));
  if (open.length)
    problems.push(
      `${open.length} of ${findings.length} findings have no written answer (a line to a robot is none): ` +
        open.map((one) => `${one.user.login.split('-')[0]} on ${one.path}`).join(', '),
    );
  const read = reviews.filter((one) => one.user.login === DEVIN).map((one) => one.commit_id);
  if (!read.includes(head))
    problems.push(
      read.length ? `Devin read ${read.at(-1).slice(0, 9)}, not the head` : 'Devin has not read it',
    );

  // findings in the text of a review, which stand on no line and have no thread
  let known = findings.some((one) => one.user.login === CODEX);
  for (const review of reviews.filter((one) => [CODEX, DEVIN].includes(one.user.login))) {
    const name = review.user.login === DEVIN ? 'Devin' : 'Codex';
    const onLines = findings.filter((one) => one.pull_request_review_id === review.id).length;
    const text = review.body ?? '';
    const offLines =
      name === 'Devin'
        ? Number(/found (\d+) (?:new )?potential issue/u.exec(text)?.[1] ?? 0) - onLines
        : [...text.matchAll(/badge\/P\d/gu)].length;
    if (offLines > 0) {
      known ||= name === 'Codex';
      const link = `#pullrequestreview-${review.id}`;
      if (!answers.some((one) => one.body.includes(link)))
        problems.push(
          `findings of ${name} on no line and without a written answer: ${offLines} (the answer gives the link ${link})`,
        );
    }
    const more = /(\d+) additional finding/u.exec(text)?.[1];
    if (more) beside.push(`Devin keeps ${more} more findings on its own page`);
  }
  if (codex?.has_unresolved_findings && itsOwnTime) {
    if (known) beside.push('Codex counts its findings as open until their threads are closed');
    else problems.push('Codex counts findings as open that stand nowhere');
  }

  const commits = pages(t, `{repo}/pulls/${number}/commits`).filter(
    (one) => one.parents.length < 2,
  );
  if (!commits.length) throw new Error(`pull request ${number} has no commit`);
  if (commits.length >= 250) throw new Error(`pull request ${number} has more commits than listed`);
  let app = 0;
  for (const { sha, commit } of commits) {
    const touched = filesOf(t, sha).flatMap((one) => [one.filename, one.previous_filename ?? '']);
    if (!touched.some(touchesApp)) continue;
    app += 1;
    if (!saysWhatsNew(commit.message))
      problems.push(`commit ${sha.slice(0, 9)} touches the app without a Whats-new line`);
  }

  return { ok: !problems.length, number, head, app, problems, beside };
}

/** The job beside the required one, and the fault of `next` that keeps it red. Every other line it has would be red in the
 * full verification as well, and behind the known one nobody sees it. */
const CONTRACTS = 'next / core · Node contracts';
const KNOWN = 'scripts/ci/battery.test.mjs:767';
function whatTheContractsSay({ gh, logOf }, head) {
  const run = checkRuns({ gh }, head).get(CONTRACTS);
  if (said(run) !== 'failure') return [`"${CONTRACTS}" is ${said(run)}`];
  const log = logOf(run.id);
  // a case that is left out turns that job red as well
  const lines = [...log.matchAll(/ (FAIL|SKIP|TODO) (\S+:\S+) (.*)$/gmu)].map(
    ([, what, place, name]) => ({
      place,
      text: `"${CONTRACTS}" ${what === 'FAIL' ? 'fails in' : 'leaves out'} ${place} ${name.trim()}`,
    }),
  );
  const others = lines.filter(({ place }) => place !== KNOWN).map(({ text }) => text);
  if (!/ Node suite FAIL: /u.test(log))
    others.push(`"${CONTRACTS}" is red and did not come to the end of its tests: ${run.html_url}`);
  else if (!lines.length)
    others.push(`"${CONTRACTS}" is red and its log names no test: ${run.html_url}`);
  return others.length
    ? [...new Set(others)]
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
