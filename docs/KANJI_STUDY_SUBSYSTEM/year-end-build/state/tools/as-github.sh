#!/usr/bin/env bash
# Runs a command in a checkout with the variables that a round on GitHub sets for a pull request. A test that reads one of
# them behaves otherwise there than here: the first push of this run was red for that reason.
#   [BASE=main] as-github.sh <checkout> <built site or ''> <command…>
REPO=$(cd "$1" && pwd) || exit 2; SITE=$2; shift 2
cd "$REPO" || exit 2
BRANCH=$(git branch --show-current)
export CI=true GITHUB_ACTIONS=true GITHUB_BASE_REF=${BASE:-next} GITHUB_HEAD_REF=${BRANCH:-claude/kanji-x} GITHUB_REF=refs/pull/1/merge \
  GITHUB_REF_NAME=1/merge GITHUB_REF_TYPE=branch GITHUB_EVENT_NAME=pull_request GITHUB_SHA=$(git rev-parse HEAD) GITHUB_WORKSPACE=$REPO \
  GITHUB_JOB=unit GITHUB_WORKFLOW='next core' GITHUB_REPOSITORY=AmitabhainArunachala/Bunki-app GITHUB_RUN_ID=1 GITHUB_RUN_ATTEMPT=1 \
  GITHUB_SERVER_URL=https://github.com GITHUB_API_URL=https://api.github.com RUNNER_OS=Linux \
  RUNNER_TEMP=${RUNNER_TEMP:-$HOME/.dharma/kanji-loop/runner-temp} KAIRO_BROWSER=${KAIRO_BROWSER:-chromium}
[ -z "$SITE" ] || export KAIRO_SITE_DIR=$SITE
unset GH_TOKEN GITHUB_TOKEN
mkdir -p "$RUNNER_TEMP"
exec "$@"
