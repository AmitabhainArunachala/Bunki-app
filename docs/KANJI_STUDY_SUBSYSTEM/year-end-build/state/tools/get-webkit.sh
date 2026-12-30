#!/usr/bin/env bash
# get-webkit.sh <checkout with node_modules> <new empty folder>
#
# Puts the Safari engine that GitHub's machines use onto a cloud machine that only has Chromium. The usual download
# host is not open here; Microsoft's registry is, and its official Playwright image carries the same build. Only the
# layer with that engine is fetched (110 MB), its fingerprint is checked, and it is unpacked into <folder>/browsers
# beside links to the browsers that are installed already. Afterwards:
#
#   PLAYWRIGHT_BROWSERS_PATH=<folder>/browsers CI=1 npx vitest run --maxWorkers=1 tools/<a test>.test.mjs
#
# Needs Ubuntu 24.04 (the image and GitHub's machines have the same) and the right to install packages.
set -euo pipefail
REPO=$(realpath "$1"); mkdir -p "$2"; TO=$(realpath "$2"); [ -z "$(ls -A "$TO")" ] || { echo "$TO is not empty"; exit 1; }
HERE=${PLAYWRIGHT_BROWSERS_PATH:-/opt/pw-browsers}; REG=https://mcr.microsoft.com/v2/playwright
VERSION=$(node -p "require('$REPO/node_modules/playwright-core/package.json').version")
TYPES='application/vnd.oci.image.index.v1+json,application/vnd.oci.image.manifest.v1+json,application/vnd.docker.distribution.manifest.list.v2+json,application/vnd.docker.distribution.manifest.v2+json'
get() { curl -fsSL --retry 3 -H "Accept: $TYPES" "$REG/$1" -o "$2"; }
get "manifests/v$VERSION-noble" "$TO/index.json"
get "manifests/$(node -p "JSON.parse(require('fs').readFileSync('$TO/index.json')).manifests.find((m) => m.platform.architecture === 'amd64').digest")" "$TO/manifest.json"
get "blobs/$(node -p "JSON.parse(require('fs').readFileSync('$TO/manifest.json')).config.digest")" "$TO/config.json"
# the layer whose command installs webkit
LAYER=$(node -e "
const read = (f) => JSON.parse(require('fs').readFileSync('$TO/' + f));
const made = read('config.json').history.filter((h) => !h.empty_layer).findIndex((h) => /playwright-core install webkit/.test(h.created_by));
if (made < 0) throw new Error('no layer installs webkit');
console.log(read('manifest.json').layers[made].digest);")
get "blobs/$LAYER" "$TO/layer.tar.gz"
echo "${LAYER#sha256:}  $TO/layer.tar.gz" | sha256sum -c --quiet -
mkdir "$TO/unpacked" "$TO/browsers"
tar -xzf "$TO/layer.tar.gz" -C "$TO/unpacked" --no-same-owner --no-same-permissions --wildcards 'ms-playwright/webkit-*'
rm "$TO/layer.tar.gz"
for one in "$HERE"/* "$TO"/unpacked/ms-playwright/webkit-*; do ln -sfn "$one" "$TO/browsers/$(basename "$one")"; done
(cd /tmp && apt-get update -qq && DEBIAN_FRONTEND=noninteractive node "$REPO/node_modules/playwright-core/cli.js" install-deps webkit > "$TO/packages.log" 2>&1)
cd "$REPO" && PLAYWRIGHT_BROWSERS_PATH=$TO/browsers node -e "
const { webkit } = require('playwright-core');
webkit.launch().then(async (b) => { console.log('WebKit', b.version(), 'runs; PLAYWRIGHT_BROWSERS_PATH=$TO/browsers'); await b.close(); });"
