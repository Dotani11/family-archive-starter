#!/bin/sh
# One time: fetch the Found viewer (MIT) at the version we tested, add our changes, install what it needs.
set -e
here=$(cd "$(dirname "$0")" && pwd)
for t in git npm python3; do command -v $t >/dev/null || { echo "Please install $t first."; exit 1; }; done
python3 -c "import PIL" 2>/dev/null || { echo "Please run:  python3 -m pip install pillow   (then ./setup.sh again)"; exit 1; }
npm install --silent --no-fund --no-audit --prefix "$here/.tools" bun@1.5.0
bun="$here/.tools/node_modules/.bin/bun"
if [ ! -d "$here/found" ]; then
  git clone -q https://github.com/0xBreadguy/found "$here/found"
  git -C "$here/found" checkout -q 1d90c52497305d3c9dedaee381a69caf9e7f1f68
  # Hebrew, right-to-left, the wider family in the tree view, and other fixes.
  git -C "$here/found" apply --whitespace=nowarn "$here/build/found.patch"
fi
(cd "$here/found" && PATH="$(dirname "$bun"):$PATH" "$bun" install --frozen-lockfile)
(cd "$here" && "$bun" install --frozen-lockfile)
echo; echo "Ready. Now run ./view.sh"
