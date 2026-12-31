#!/bin/sh
# Rebuild the private website into site/. Look at it, then commit and push: Netlify publishes the push.
# Only for a site behind the sign-in in netlify/. It contains living people's names.
set -e
here=$(cd "$(dirname "$0")" && pwd)
export PATH="$here/.tools/node_modules/.bin:$PATH"
bun test "$here/netlify/test"
SHOW_LIVING=1 python3 "$here/build/build.py"
bun test "$here/build/tree_complete.test.ts"
(cd "$here/found" && bun run build)
python3 "$here/build/make_site.py"
