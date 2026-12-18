#!/bin/sh
set -eu
export PORT=${PORT:-1616}
export HOST=127.0.0.1
export BASE=http://$HOST:$PORT
export SAVE_DIR=$(mktemp -d)
node_modules/.bin/tsx server/main.ts --production &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -rf "$SAVE_DIR"' EXIT
for i in $(seq 1 50);do
 kill -0 "$pid"
 if curl -sf "$BASE/" >/dev/null;then break;fi
 sleep .2
done
"$@"
