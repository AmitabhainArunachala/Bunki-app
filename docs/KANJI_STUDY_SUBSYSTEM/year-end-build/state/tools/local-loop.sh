#!/usr/bin/env bash
# The local loop of the kanji climb: what a change has to pass here before it is pushed.
#
#   local-loop.sh <checkout> [--quick] [--rows D01,V01]
#
#   build · the walls (old file, four counts, roster, release, whats-new) · lint · format · types
#   · the kanji subset of the unit tests with the pinned rows · the named rows of the scoreboard · the learner walk
#
# --quick leaves out the types and the walk (for a change of tests or papers, or while building).
# Every browser part waits for one lock, because two browser runs on one machine give each other false failures.
# The build and the reports lie outside the checkout, in ~/.dharma/kanji-loop/<name of the checkout>.
set -uo pipefail
REPO=$(cd "$1" && pwd); shift
QUICK=0; ROWS=''
while [ $# -gt 0 ]; do case "$1" in --quick) QUICK=1 ;; --rows) ROWS=$2; shift ;; esac; shift; done
OUT=$HOME/.dharma/kanji-loop/$(basename "$REPO"); SITE=$OUT/site; LOCK=${KANJI_LOCK:-/tmp/claude-0/kanji-browser.lock}
mkdir -p "$OUT/logs"; rm -f "$OUT"/logs/*; SUM=$OUT/summary.txt; : > "$SUM"
cd "$REPO" || exit 2
step() { local name=$1 began code; shift; began=$(date +%s); "$@" > "$OUT/logs/$name.log" 2>&1; code=$?
  echo "$([ $code = 0 ] && echo ok || echo RED) $name ($(( $(date +%s) - began )) s)" >> "$SUM"; return $code; }
alone() { flock -w 3600 "$LOCK" "$@"; }
export CI=1 RUNNER_TEMP=$OUT CORE_OUT=$OUT/next-core KAIRO_SITE_DIR=$SITE KAIRO_BROWSER=chromium KAIRO_EVIDENCE_DIR=$OUT/evidence
mkdir -p "$CORE_OUT"
git fetch -q origin next 2>/dev/null
step build bash -c "node scripts/build-corridor-site.mjs --out '$SITE' > '$CORE_OUT/build.json' && node scripts/verify-release-gates.mjs --verify-artifact '$SITE' > '$CORE_OUT/artifact.json'" || { cat "$SUM"; tail -5 "$OUT/logs/build.log"; exit 1; }
KAIRO_ARTIFACT_SHA256=$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).artifactSha256)" "$CORE_OUT/artifact.json")
export KAIRO_ARTIFACT_SHA256 KAIRO_VERIFIED_ARTIFACT_SHA256=$KAIRO_ARTIFACT_SHA256
SUBSET=$(ls tools/srs-one-engine.test.mjs tools/sw-shell.test.mjs tools/page-addresses.test.mjs tools/old-file-wall.test.mjs \
  tools/musts.test.mjs tools/whats-new.test.mjs tools/level-window.test.mjs tools/word-first.test.mjs tools/poster-*.test.mjs \
  tools/kanji-*.test.mjs tools/kodansha-map.test.mjs tools/word-web-kanji-order.test.mjs tools/back-one-step.test.mjs \
  tools/lesson-choices-bounded.test.mjs tools/today-word-pick.test.mjs tools/pending-review-cloze.test.mjs \
  tools/pending-review-restore.test.mjs tools/record-port.test.mjs tools/one-clock.test.mjs tools/srs-core.test.mjs \
  tools/srs-anki-parity.test.mjs tools/journey-after-restore.test.mjs tools/joyo-dial-note.test.mjs \
  tools/authored-corridor-source.test.mjs tools/verify-canonical-sheets-independent.test.mjs tools/core-sequencer.test.mjs \
  tools/annotated-review-controls.test.mjs tools/owed-3-search-map-city.test.mjs tools/design-target.test.mjs 2>/dev/null)
step walls bash -c 'node scripts/ci/old-file-wall.mjs origin/next && node scripts/ci/four-walls.mjs origin/next && node scripts/ci/framework-rosters.mjs && npm run -s release:verify' &
step whats-new node scripts/prototype/whats-new.mjs &
step lint npm run -s lint &
step format npm run -s format:check &
[ $QUICK = 1 ] || step types npm run -s typecheck &
step unit flock -w 3600 "$LOCK" npx vitest run --maxWorkers=2 $SUBSET &
wait
[ -z "$ROWS" ] || step rows bash -c "flock -w 3600 '$LOCK' node scripts/prototype/kanji-scoreboard.mjs --site '$SITE' --only $ROWS --no-github --shots '$OUT/rows'"
[ $QUICK = 1 ] || step walk flock -w 3600 "$LOCK" node scripts/prototype/learner-walk.mjs --site "$SITE" --shots "$CORE_OUT/walk"
cat "$SUM"
[ -z "$ROWS" ] || grep -E '^(true|false|broken|unwritten)' "$OUT/logs/rows.log"
for name in $(grep '^RED' "$SUM" | awk '{print $2}'); do echo "--- $name"; grep -E 'FAIL|Error|error|::error|✖|\[warn\]|RED' "$OUT/logs/$name.log" | head -12; done
! grep -q '^RED' "$SUM"
