#!/usr/bin/env bash
# Saves what lies unpushed in the working copies of this run, so that a replaced machine loses nothing.
#   save-unpushed.sh <folder with the working copies>
# For each copy: the commits that no branch on GitHub holds, and the files that are not committed yet, as one patch each
# in state/unpushed/. To bring one back: `git worktree add -b <branch> <folder> <base>`, then `git am commits.patch` and
# `git apply open.patch`. A copy whose work is on GitHub leaves no patch.
set -euo pipefail
copies=$1
out=$(cd "$(dirname "$0")/.." && pwd)/unpushed
rm -rf "$out" && mkdir -p "$out"
for copy in "$copies"/*/; do
  name=$(basename "$copy")
  git -C "$copy" rev-parse --git-dir > /dev/null 2>&1 || continue
  branch=$(git -C "$copy" branch --show-current)
  base=$(git -C "$copy" merge-base HEAD origin/next)
  commits=$(git -C "$copy" rev-list --count HEAD --not --remotes=origin)
  open=$(git -C "$copy" status --porcelain | wc -l)
  [ "$commits" = 0 ] && [ "$open" = 0 ] && continue
  mkdir -p "$out/$name"
  if [ "$commits" != 0 ]; then
    from=$(git -C "$copy" rev-list HEAD --not --remotes=origin | tail -1)
    git -C "$copy" format-patch --stdout "$from^..HEAD" > "$out/$name/commits.patch"
    base=$(git -C "$copy" rev-parse "$from^")
  fi
  # the joined checks also as one patch that lies on untouched `next`: a builder on another machine starts with it
  if [ "$name" = join ]; then git -C "$copy" diff --binary origin/next HEAD > "$out/$name/on-next.patch"; fi
  if [ "$open" != 0 ]; then
    # an index of its own, so that the working copy's own index stays as it is
    index=$(mktemp) && cp "$(git -C "$copy" rev-parse --absolute-git-dir)/index" "$index"
    GIT_INDEX_FILE=$index git -C "$copy" add -A
    GIT_INDEX_FILE=$index git -C "$copy" diff --cached --binary HEAD > "$out/$name/open.patch"
    rm -f "$index"
  fi
  printf '%s\tbranch %s\tbase %s\t%s commits\t%s open files\n' "$name" "$branch" "${base:0:12}" "$commits" "$open" >> "$out/LIST.tsv"
done
cat "$out/LIST.tsv"
du -sh "$out" | cut -f1
