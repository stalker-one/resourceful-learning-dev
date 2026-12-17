#!/usr/bin/env bash
# Validates commit messages against the repository policy (CONTRIBUTING.md §2).
#
# Usage:
#   scripts/check-commit-msg.sh <path-to-message-file>      # single message (git hook)
#   scripts/check-commit-msg.sh --range <base>..<head>       # every non-merge commit in range (CI)
#
# Policy:
#   * exactly one non-empty line, max 72 chars
#   * matches: type(scope)?: summary   with type in the allowed list
#   * no AI / tool / session attribution anywhere in the message
set -euo pipefail

TYPES='feat|fix|chore|docs|refactor|test|ci|perf|style|build|revert'
PATTERN="^(${TYPES})(\([a-z0-9][a-z0-9._-]*\))?!?: [^ ].*[^. ]$"
FORBIDDEN='co-authored-by|signed-off-by|generated[- ]with|generated[- ]by|claude|anthropic|chatgpt|copilot|claude-session|session_[0-9a-z]|noreply@anthropic|🤖'

fail() { echo "commit-policy: $1" >&2; echo "  message: $2" >&2; exit 1; }

check_message() {
  local msg="$1"
  # strip comment lines (git hook) and trailing blank lines
  msg="$(printf '%s\n' "$msg" | grep -v '^#' | sed -e :a -e '/^\n*$/{$d;N;ba' -e '}')"
  local lines
  lines="$(printf '%s\n' "$msg" | grep -c . || true)"
  local subject
  subject="$(printf '%s\n' "$msg" | head -n1)"

  [ "$lines" -eq 1 ] || fail "message must be exactly one line (found $lines non-empty lines)" "$subject"
  [ "${#subject}" -le 72 ] || fail "subject longer than 72 characters (${#subject})" "$subject"
  printf '%s' "$subject" | grep -Eq "$PATTERN" || fail "subject must match 'type(scope): summary' with type in {${TYPES}}" "$subject"
  ! printf '%s' "$msg" | grep -Eiq "$FORBIDDEN" || fail "message contains attribution/tool references, which are not allowed" "$subject"
}

if [ "${1:-}" = "--range" ]; then
  range="${2:?range required}"
  status=0
  while IFS= read -r sha; do
    [ -n "$sha" ] || continue
    body="$(git log -1 --format=%B "$sha")"
    if ! check_message "$body"; then status=1; fi
  done < <(git rev-list --no-merges "$range")
  exit $status
else
  file="${1:?commit message file required}"
  check_message "$(cat "$file")"
fi
