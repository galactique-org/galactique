#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")/.."
if [ "$(uname -s)" != Darwin ]; then echo "This helper requires macOS." >&2; exit 1; fi
case "${1:-store}" in store|check) ;; *) echo "Choose store or check." >&2; exit 1;; esac
mkdir -p .data/bin
bin=.data/bin/servicetomorrow-keychain
if [ ! -x "$bin" ] || [ scripts/keychain.m -nt "$bin" ]; then
  /usr/bin/clang -fobjc-arc -framework Security -framework AppKit scripts/keychain.m -o "$bin"
fi
exec "$bin" "${1:-store}"
