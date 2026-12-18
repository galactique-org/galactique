#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'const [major,minor]=process.versions.node.split(".").map(Number);process.exit(major>24||major===24&&minor>=12?0:1)'; then
  echo 'Install Node.js 24.12 or newer to start the server.'
  exit 1
fi
if [ ! -d node_modules ]; then npm ci; fi
npm run build
if [ -z "${GALACTIQUE_OPENAI_KEY_FILE:-}" ] && [ -z "${OPENAI_API_KEY:-}" ]; then
  if sh scripts/keychain.sh check; then export GALACTIQUE_OPENAI_KEYCHAIN=1
  else echo 'Starting with local commands. OpenAI is unavailable.'; fi
fi
export GALACTIQUE_OPEN_BROWSER=1
exec node server/main.ts
