#!/bin/sh
# Run before each deploy: gives the build a new stamp so open phones reload to it.
# Only the one line that DEFINES the build number may change; nothing else in the page.
v=$(date +%s)
# The moving-picture engine is kept in one place and copied into the page word for word.
python3 - <<'PY' || exit 1
import re
a, b = "/*film-engine*/", "/*/film-engine*/"
src = open("netlify/lib/film-engine.js").read(); page = open("public/index.html").read()
part = src[src.index(a):src.index(b)]
if page.count(a) != 1 or page.count(b) != 1: raise SystemExit("stamp failed: the engine's place in the page was not found")
open("public/index.html", "w").write(page[:page.index(a)] + part + page[page.index(b):])
PY
sed -i "s/^const BUILD=\"[0-9A-Z_]*\";\$/const BUILD=\"$v\";/" public/index.html
n=$(grep -c "^const BUILD=\"$v\";\$" public/index.html)
[ "$n" = "1" ] || { echo "stamp failed: expected exactly one BUILD line, found $n" >&2; exit 1; }
# For a quiet release, give the moment it may be announced: ./stamp.sh 2026-12-25T00:00:00Z
if [ -n "$1" ]; then printf '{"v":"%s","from":"%s"}\n' "$v" "$1" > public/version.json
else printf '{"v":"%s"}\n' "$v" > public/version.json; fi
