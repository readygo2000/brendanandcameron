#!/bin/zsh
# Run on the Mac. Only committed GitHub history travels over SSH.
set -euo pipefail
umask 077
(( $# == 5 )) || { echo 'Usage: zsh sync-source-hp.zsh HOST USER OWNER REPO BRANCH'; exit 2; }
target=$1 account=$2 owner=$3 project=$4 ref=$5
[[ $target =~ '^[A-Za-z0-9][A-Za-z0-9-]*$' && $account =~ '^[a-z_][a-z0-9_-]*$' &&
   $owner =~ '^[A-Za-z0-9][A-Za-z0-9-]*$' && $project =~ '^[A-Za-z0-9][A-Za-z0-9_.-]*$' &&
   $ref =~ '^[a-zA-Z0-9][a-zA-Z0-9_./-]*$' ]] || exit 2
cd "${0:A:h}"
tools="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/native/git"
if [[ -x "$tools/bin/git" ]]; then
  export PATH="$tools/bin:$PATH" GIT_EXEC_PATH="$tools/libexec/git-core"
fi
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
receiver=$(cat <<'REMOTE'
set -eu
umask 077
test "$(hostname -s)" = "$target"
test "$(id -un)" = "$account"
command -v git >/dev/null || { echo 'Install Git on the server first with sudo apt install git' >&2; exit 1; }
mkdir -p "$HOME/src"
cd "$HOME/src"
test "$(pwd -P)" = "$HOME/src"
dest="$PWD/$repo"
tmp=$(mktemp -d "$PWD/.sync.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
cat > "$tmp/source.bundle"
url="https://github.com/$owner/$repo.git"
if test -e "$dest" || test -L "$dest"; then
  cd "$dest"
  test "$(pwd -P)" = "$dest"
  test "$(git rev-parse --show-toplevel)" = "$dest"
  test "$(git remote get-url origin)" = "$url"
  test "$(git branch --show-current)" = "$branch"
  test -z "$(git status --porcelain --ignored)" || {
    echo "Stopped: local files in $repo. Keep this mirror clean and use a separate worktree for edits." >&2
    exit 1
  }
  git fetch --no-tags "$tmp/source.bundle" "refs/heads/$branch"
  test "$(git rev-parse FETCH_HEAD)" = "$sha"
  git merge-base --is-ancestor HEAD "$sha" || { echo "Stopped: $repo has independent commits." >&2; exit 1; }
  git merge --ff-only "$sha"
  git update-ref "refs/remotes/origin/$branch" "$sha"
else
  git clone --single-branch -b "$branch" "$tmp/source.bundle" "$tmp/new"
  git -C "$tmp/new" remote set-url origin "$url"
  test "$(git -C "$tmp/new" rev-parse HEAD)" = "$sha"
  mv -Tn "$tmp/new" "$dest"
  test ! -d "$tmp/new"
  cd "$dest"
fi
test "$(git rev-parse HEAD)" = "$sha"
echo "Verified $dest ($branch) $sha"
REMOTE
)
sync_project() {
  local folder=$1 repo=$2 branch=$3 sha
  local url="https://github.com/$owner/$repo.git"
  [[ "$(git -C "$folder" remote get-url origin)" == "$url" ]] || { echo "Unexpected origin for $repo"; return 1; }
  git -C "$folder" fetch --no-tags origin "refs/heads/${branch}:refs/remotes/origin/$branch"
  sha=$(git -C "$folder" rev-parse "refs/remotes/origin/$branch")
  [[ "$(git -C "$folder" rev-parse "refs/heads/$branch")" == "$sha" ]] || { echo "Local and GitHub branches differ for $repo"; return 1; }
  git -C "$folder" bundle create "$scratch/$repo.bundle" "refs/heads/$branch"
  ssh -o StrictHostKeyChecking=yes "$target" "target=$target; account=$account; owner=$owner; repo=$repo; branch=$branch; sha=$sha; $receiver" < "$scratch/$repo.bundle"
}
git check-ref-format --branch "$ref" >/dev/null
sync_project . "$project" "$ref"
