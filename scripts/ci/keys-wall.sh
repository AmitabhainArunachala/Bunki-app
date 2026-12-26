#!/usr/bin/env bash
# Fails when a commit of this change adds something that looks like a key.
#   keys-wall.sh <gitleaks program> [target branch, origin/next by default]
# The scanner must first find a key planted here, so a scanner that sees nothing cannot pass.
set -euo pipefail
gitleaks="$1"
from="${2:-origin/next}"
rules="$(dirname "$0")/keys.toml"

planted="$(printf 'private_key_hex = "%s"' "$(printf '0123456789abcdef%.0s' 1 2 3 4)")"
if printf '%s\n' "$planted" | "$gitleaks" stdin -c "$rules" --no-banner --redact >/dev/null 2>&1; then
  echo "::error title=Keys::the scanner did not find the planted key"
  exit 1
fi
if ! "$gitleaks" git . --log-opts="$from..HEAD" -c "$rules" --no-banner --redact --verbose; then
  echo "::error title=Keys::a commit of this change adds something that looks like a key. If it is real, replace the key first: once pushed, it is public."
  exit 1
fi
echo "No key found."
