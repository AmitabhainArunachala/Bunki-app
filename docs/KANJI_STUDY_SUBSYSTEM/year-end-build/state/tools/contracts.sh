#!/usr/bin/env bash
# The job "Node contracts" of a pull request, on this machine: prints every FAIL line.
#
#   contracts.sh <checkout> <built site> plain|browser|all [<folder for the report>]
#
# "plain" are the files that open no browser themselves: 215 of 220. The job is not part of the required check, but the full
# verification runs the same files, so a fault here is a fault of the change. scripts/ci/battery.test.mjs:767 is red on
# `next` too. Files that need Safari's engine fail on a machine without it: compare with a run on untouched `next`.
# The site has to be built from the checkout's own commit, or scripts/ci/kotoba-standalone-parity.test.mjs fails.
set -u
dir=$(cd "$1" && pwd); site=$2; which=$3; out=${4:-$(mktemp -d)}
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$out"; cd "$dir" || exit 2
node -e "
import('./scripts/ci/supplemental.mjs').then(({ supplementalGates }) => {
  const { readFileSync } = require('node:fs');
  const all = supplementalGates('out').find(({ name }) => name === 'ci-contracts').args.slice(1);
  const opens = (file) => /\.launch\(/u.test(readFileSync(file, 'utf8'));
  console.log(all.filter((file) => '$which' === 'all' || opens(file) === ('$which' === 'browser')).join('\n'));
})" > "$out/files.txt"
mapfile -t files < "$out/files.txt"
"$here/as-github.sh" "$dir" "$site" node scripts/ci/run-node-suite.mjs --out "$out/suite.json" -- "${files[@]}" > "$out/log.txt" 2>&1
code=$?
grep -E '^FAIL ' "$out/log.txt" | sort -u | tee "$out/fail.txt"
tail -1 "$out/log.txt" | cut -c1-160
exit $code
