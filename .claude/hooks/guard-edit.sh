#!/bin/bash
# PreToolUse (Edit|Write): blocks edits that the project rules forbid.
# Exit 2 blocks the tool call and shows stderr to Claude.

file=$(jq -r '.tool_input.file_path // empty')
[ -z "$file" ] && exit 0

name=$(basename "$file")

# Secrets live in GitHub Actions and Render; only .env.example is in the repo.
case "$name" in
  .env | .env.local | .env.production)
    echo "Blocked: $name holds secrets. Edit .env.example instead, or ask the user to change the secret." >&2
    exit 2
    ;;
  package-lock.json)
    echo "Blocked: package-lock.json is written by npm. Run npm install instead of editing it." >&2
    exit 2
    ;;
esac

# Applied Drizzle migrations are immutable: changing one desyncs prod from the repo.
# Creating a new migration file is allowed.
case "$file" in
  */drizzle/*.sql | */migrations/*.sql | */drizzle/meta/* | */migrations/meta/* | */drizzle/*/snapshot.json)
    if [ -e "$file" ]; then
      echo "Blocked: $file is an existing migration. Generate a new migration instead of editing this one. If it was never applied anywhere, ask the user to confirm." >&2
      exit 2
    fi
    ;;
esac

exit 0
