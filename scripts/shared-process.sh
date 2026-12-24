#!/bin/bash
# shared-process.sh compare|copy [--small] <folder>...
#
# Compares the shared process files of this repository with the copies in other repositories, or
# copies them there (docs/processes/project.md#copies-of-the-shared-pages). "copy" changes only
# the working copy; it commits nothing. Exits with 1 when "compare" finds a difference.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)

both=(
  .claude/agents/reviewer.md
  .claude/skills/pr-pictures/SKILL.md
  .claude/skills/pr-pictures/push.sh
  .github/workflows/pull-request.yml
  scripts/check-pr.sh
)
full=(
  docs/processes/development.md
  docs/processes/git.md
  docs/processes/code-review.md
  docs/processes/pictures.md
  docs/processes/documentation.md
)
template=.github/pull_request_template.md
template_mark='<!-- Sections of this repository -->'
page_mark='## This repository'

usage() {
  sed -n '2,6s/^# \{0,1\}//p' "$0" >&2
  exit 2
}

# The part of a file that is shared: everything before the line $2.
shared() { awk -v mark="$2" '$0 == mark { exit } { print }' "$1"; }
# The part of a file that belongs to the repository: from the line $2 on.
own() { awk -v mark="$2" '$0 == mark { on = 1 } on { print }' "$1"; }

# one <source file> <target file> [<mark>]
one() {
  local from=$1 to=$2 mark=${3:-} name=${2#"$folder"/}
  if [ "$mode" = compare ]; then
    if [ ! -f "$to" ]; then
      echo "  missing  $name"
      different=1
    elif [ -n "$mark" ]; then
      if ! cmp -s <(shared "$from" "$mark") <(shared "$to" "$mark"); then
        echo "  differs  $name"
        different=1
      fi
    elif ! cmp -s "$from" "$to"; then
      echo "  differs  $name"
      different=1
    fi
    return
  fi
  mkdir -p "$(dirname "$to")"
  if [ -n "$mark" ] && [ -f "$to" ] && grep -qxF -- "$mark" "$to"; then
    local joined
    joined=$(mktemp)
    { shared "$from" "$mark"; own "$to" "$mark"; } >"$joined"
    cat "$joined" >"$to"
    rm -f "$joined"
  else
    cp -p "$from" "$to"
  fi
}

mode=${1:-}
[ "$mode" = compare ] || [ "$mode" = copy ] || usage
shift
small=0
if [ "${1:-}" = --small ]; then
  small=1
  shift
fi
[ $# -gt 0 ] || usage

found=0
for folder in "$@"; do
  folder=${folder%/}
  [ -d "$folder" ] || { echo "Not a folder: $folder" >&2; exit 2; }
  different=0
  echo "$folder"
  for file in "${both[@]}"; do one "$here/$file" "$folder/$file"; done
  one "$here/$template" "$folder/$template" "$template_mark"
  if [ "$small" = 1 ]; then
    one "$here/docs/processes/small-repository.md" "$folder/docs/process.md" "$page_mark"
  else
    for file in "${full[@]}"; do one "$here/$file" "$folder/$file"; done
  fi
  if [ "$mode" = copy ]; then
    echo "  copied"
  elif [ "$different" = 0 ]; then
    echo "  the same"
  else
    found=1
  fi
done
exit "$found"
