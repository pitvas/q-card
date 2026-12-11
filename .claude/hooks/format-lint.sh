#!/bin/bash
# PostToolUse (Edit|Write): formats the edited file with Prettier, then lints it
# with the linter of its package. Lint errors go back to Claude (exit 2).
# Does nothing until dependencies are installed.

root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
file=$(jq -r '.tool_input.file_path // empty')

[ -z "$file" ] && exit 0
[ -f "$file" ] || exit 0
case "$file" in
  "$root"/*) ;;
  *) exit 0 ;;
esac
case "$file" in
  */node_modules/* | */dist/* | */.angular/*) exit 0 ;;
esac

bin="$root/node_modules/.bin"

if [ -x "$bin/prettier" ]; then
  (cd "$root" && "$bin/prettier" --write --ignore-unknown --log-level warn "$file") >&2
fi

lint_out=""
lint_status=0
case "$file" in
  "$root"/apps/web/*.ts | "$root"/apps/web/*.html)
    if [ -x "$bin/eslint" ]; then
      lint_out=$(cd "$root/apps/web" && "$bin/eslint" "$file" 2>&1)
      lint_status=$?
    fi
    ;;
  "$root"/apps/api/*.ts)
    if [ -x "$bin/oxlint" ]; then
      lint_out=$(cd "$root/apps/api" && "$bin/oxlint" "$file" 2>&1)
      lint_status=$?
    fi
    ;;
  "$root"/packages/shared/*.ts)
    if [ -x "$bin/oxlint" ]; then
      lint_out=$(cd "$root/packages/shared" && "$bin/oxlint" "$file" 2>&1)
      lint_status=$?
    fi
    ;;
esac

if [ "$lint_status" -ne 0 ]; then
  echo "Lint errors in $file:" >&2
  echo "$lint_out" >&2
  exit 2
fi

exit 0
