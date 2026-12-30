#!/usr/bin/env bash
# The local loop of the kanji climb: what a change has to pass here before it is pushed.
#
#   local-loop.sh <checkout> [--quick] [--rows D01,V01] [--base <branch it stands on>] [--every-page]
#
#   build · the walls (old file, four counts, roster, release, whats-new) · lint · format · types
#   · the unit tests that need no browser and are short (about 320 files) · those that open a browser and know something the
#   change touches (pick-units.mjs <checkout> touching <base> --why; with --every-page all 54 short ones, which take over half an hour)
#   · the files of "Node contracts" that open no browser themselves (contracts.sh; 215 of 220, eight minutes, beside the browser tests)
#   · the tests that hold the pinned rows, and the named rows of the scoreboard · the Go of each new What's-new row, at phone size and in a
#     wide window · the learner walk
# Left to GitHub: the 28 heavy test files (pick-units.mjs <checkout> heavy), the 5 contract files that open a browser
# (contracts.sh <checkout> <site> browser), WebKit, the keys wall.
#
# --quick leaves out the types and the walk (for a change of tests or papers, or while building).
# Every browser part waits for one lock, because two browser runs on one machine give each other false failures.
# The build and the reports lie outside the checkout, in ~/.dharma/kanji-loop/<name of the checkout>.
set -uo pipefail
REPO=$(cd "$1" && pwd); shift
QUICK=0; ROWS=''; BASE=origin/next; EVERY=0
while [ $# -gt 0 ]; do case "$1" in --quick) QUICK=1 ;; --rows) ROWS=$2; shift ;; --base) BASE=$2; shift ;; --every-page) EVERY=1 ;; esac; shift; done
OUT=$HOME/.dharma/kanji-loop/$(basename "$REPO"); SITE=$OUT/site; LOCK=${KANJI_LOCK:-/tmp/claude-0/kanji-browser.lock}
mkdir -p "$OUT/logs"; rm -f "$OUT"/logs/*; SUM=$OUT/summary.txt; : > "$SUM"
cd "$REPO" || exit 2
step() { local name=$1 began code; shift; began=$(date +%s); "$@" > "$OUT/logs/$name.log" 2>&1; code=$?
  echo "$([ $code = 0 ] && echo ok || echo RED) $name ($(( $(date +%s) - began )) s)" >> "$SUM"; return $code; }
alone() { flock -w 3600 "$LOCK" "$@"; }
export CI=1 RUNNER_TEMP=$OUT CORE_OUT=$OUT/next-core KAIRO_SITE_DIR=$SITE KAIRO_BROWSER=chromium KAIRO_EVIDENCE_DIR=$OUT/evidence
mkdir -p "$CORE_OUT"; rm -rf "$SITE" # its own build of last time
git fetch -q origin next 2>/dev/null
step build bash -c "node scripts/build-corridor-site.mjs --out '$SITE' > '$CORE_OUT/build.json' && node scripts/verify-release-gates.mjs --verify-artifact '$SITE' > '$CORE_OUT/artifact.json'" || { cat "$SUM"; tail -5 "$OUT/logs/build.log"; exit 1; }
KAIRO_ARTIFACT_SHA256=$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).artifactSha256)" "$CORE_OUT/artifact.json")
export KAIRO_ARTIFACT_SHA256 KAIRO_VERIFIED_ARTIFACT_SHA256=$KAIRO_ARTIFACT_SHA256
TOOLS=$(dirname "$(readlink -f "$0")")
PLAIN=$(node "$TOOLS/pick-units.mjs" "$REPO" plain); PAGES=$([ $EVERY = 1 ] && node "$TOOLS/pick-units.mjs" "$REPO" browser || node "$TOOLS/pick-units.mjs" "$REPO" touching "$BASE")
step walls bash -c 'node scripts/ci/old-file-wall.mjs origin/next && node scripts/ci/four-walls.mjs origin/next && node scripts/ci/framework-rosters.mjs && npm run -s release:verify' &
step whats-new node scripts/prototype/whats-new.mjs &
step lint npm run -s lint &
step format npm run -s format:check &
[ $QUICK = 1 ] || step types npm run -s typecheck &
step modules node "$TOOLS/module-list.mjs" "$REPO" &
wait
# battery.test.mjs:767 is red on untouched next too; any other FAIL line is the change's own
contracts() { "$TOOLS/contracts.sh" "$REPO" "$SITE" plain "$OUT/contracts"; ! grep -v 'scripts/ci/battery.test.mjs:767 ' "$OUT/contracts/fail.txt" | grep .; }
{ step unit-plain npx vitest run --maxWorkers=3 $PLAIN; step contracts contracts; } &
[ -z "$PAGES" ] || step unit-browser flock -w 3600 "$LOCK" npx vitest run --maxWorkers=1 $PAGES &
wait
# the tests that hold the pinned rows, with every variable that GitHub sets there, and then the named rows
[ -z "$(ls tools/kanji-rungs-*.test.mjs 2>/dev/null)" ] || step rungs flock -w 3600 "$LOCK" "$TOOLS/as-github.sh" "$REPO" "$SITE" npx vitest run --maxWorkers=1 tools/kanji-rungs-1.test.mjs tools/kanji-rungs-2.test.mjs tools/kanji-rungs-3.test.mjs
HELD=$(ls docs/KANJI_STUDY_SUBSYSTEM/year-end-build/held/*.json 2>/dev/null | xargs -rn1 basename -s .json)
ROWS=$(printf '%s\n' ${ROWS//,/ } | grep -vxF "${HELD:-none}" | sort -u | paste -sd,)
[ -z "$ROWS" ] || step rows bash -c "flock -w 3600 '$LOCK' node scripts/prototype/kanji-scoreboard.mjs --site '$SITE' --only $ROWS --no-github --shots '$OUT/rows'"
# the Go of every What's-new row this change adds, pressed as the preview gate presses it
GOES=$(node "$TOOLS/new-rows.mjs" "$REPO" "$BASE")
[ -z "$GOES" ] || step go bash -c "flock -w 3600 '$LOCK' node scripts/prototype/preview-gate.mjs --site '$SITE' --engine chromium --shots '$OUT/gate' --only $GOES; ! grep -q '\"pass\": false' '$OUT/gate/results.json' && grep -q '\"pass\": true' '$OUT/gate/results.json'"
# the preview layer's own check presses every Go once more in a window 1280 wide and wants its button there ("ready to show", step 7)
[ -z "$GOES" ] || step layer flock -w 3600 "$LOCK" node prototypes/corridor/tools/check-prototype-layer.mjs --site "$SITE" --engine chromium --only go --shots "$OUT/layer"
[ $QUICK = 1 ] || step walk flock -w 3600 "$LOCK" node scripts/prototype/learner-walk.mjs --site "$SITE" --shots "$CORE_OUT/walk"
cat "$SUM"
[ -z "$ROWS" ] || grep -E '^(true|false|broken|unwritten)' "$OUT/logs/rows.log"
for name in $(grep '^RED' "$SUM" | awk '{print $2}'); do echo "--- $name"; grep -E 'FAIL|Error|error|::error|✖|\[warn\]|RED' "$OUT/logs/$name.log" | head -12; done
! grep -q '^RED' "$SUM"
