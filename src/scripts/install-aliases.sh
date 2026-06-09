#!/usr/bin/env bash
# scripts/install-aliases.sh
# Adds stash shell functions to your rc file.
# Safe to run multiple times — idempotent.

set -euo pipefail

# ─── Detect RC file ───────────────────────────────────────────────────────────

RC_FILE=""
if [ -f "$HOME/.zshrc" ]; then
  RC_FILE="$HOME/.zshrc"
elif [ -f "$HOME/.bashrc" ]; then
  RC_FILE="$HOME/.bashrc"
else
  echo "Could not find ~/.zshrc or ~/.bashrc. Please add the functions manually."
  exit 1
fi

# ─── Guard: already installed? ────────────────────────────────────────────────

MARKER="# stash-shell-functions"

if grep -qF "$MARKER" "$RC_FILE"; then
  echo "stash shell functions already present in $RC_FILE — nothing to do."
  echo "To reinstall, remove the block between the stash markers and run again."
  exit 0
fi

# ─── The functions to append ──────────────────────────────────────────────────

read -r -d '' BLOCK << 'SHELLBLOCK'

# stash-shell-functions
# Added by stash install-aliases.sh — remove this whole block to uninstall.

# lock: stash lock <name> from anywhere, or stash lock --path $(pwd) if no args.
lock() {
  if [ $# -eq 0 ]; then
    stash lock --path "$(pwd)"
  else
    stash lock "$@"
  fi
}

# release: stash release <name> from anywhere, or --path $(pwd) if no args.
release() {
  if [ $# -eq 0 ]; then
    stash release --path "$(pwd)"
  else
    stash release "$@"
  fi
}

# stash-add: shorthand for the add-project TUI flow.
stash-add() {
  stash add "$@"
}

# stash-shell-functions-end

SHELLBLOCK

# ─── Append ───────────────────────────────────────────────────────────────────

printf '%s\n' "$BLOCK" >> "$RC_FILE"

echo ""
echo "✔  Shell functions added to $RC_FILE"
echo ""
echo "   lock    — stash lock (passes --path \$(pwd) when called with no args)"
echo "   release — stash release (same pattern)"
echo "   stash-add — shorthand for 'stash add'"
echo ""
echo "   Run:  source $RC_FILE"
echo "   or open a new terminal to activate."
echo ""