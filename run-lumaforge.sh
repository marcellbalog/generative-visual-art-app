#!/usr/bin/env bash
# One-click / one-command launcher for LumaForge (macOS / Linux).
# Double-click run-lumaforge.command on macOS, run ./run-lumaforge.sh here,
# or run `npm run launch` from any terminal.
set -u
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "LumaForge needs Node.js 20 or newer. Install it from https://nodejs.org/ and run this launcher again."
  exit 1
fi

exec node scripts/launch.mjs "$@"
