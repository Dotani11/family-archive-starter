#!/bin/sh
# Rebuild and look at the archive on this computer: http://localhost:5273
# On a phone on the same Wi-Fi:  HOST=0.0.0.0 ./view.sh   then open http://<this computer's address>:5273
# Anyone on that Wi-Fi can then see it. Stop with ctrl-C.
set -e
here=$(cd "$(dirname "$0")" && pwd)
SHOW_LIVING=${SHOW_LIVING:-1} python3 "$here/build/build.py"
cd "$here/found/apps/web"
PATH="$here/.tools/node_modules/.bin:$PATH" exec bun run dev --host "${HOST:-127.0.0.1}" --port 5273 --strictPort "$@"
