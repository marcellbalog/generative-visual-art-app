#!/usr/bin/env bash
# macOS double-click launcher. If macOS refuses to open it the first time,
# right-click -> Open, or run: chmod +x run-lumadisplay.command
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "lumadisplay needs Node.js 20 or newer. Install it from https://nodejs.org/ and run this launcher again."
  echo
  read -r -p "Press Return to close this window..."
  exit 1
fi

node scripts/launch.mjs "$@"
STATUS=$?
if [ "$STATUS" -ne 0 ]; then
  echo
  echo "lumadisplay stopped with exit code $STATUS."
  read -r -p "Press Return to close this window..."
fi
exit "$STATUS"
