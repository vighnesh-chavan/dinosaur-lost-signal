#!/bin/sh
# A real race on this machine: the built page in headless Chrome against computer players, through the real server.
# Usage: sh test/race.sh <out dir> <bots 1-5> <shoot.mjs steps...>   The page has joined the room before the first step; the race starts about 8 s later.
cd "$(dirname "$0")/.." || exit 1
out=$1; bots=$2; shift 2; port=${PORT:-3931}; mkdir -p "$out"
PORT=$port node server.mjs > "$out/server.log" 2>&1 & server=$!
trap 'kill $server $party 2>/dev/null' EXIT INT TERM
for i in $(seq 60); do curl -fs "http://localhost:$port/health" >/dev/null && break; sleep .25; done
node test/bots.mjs "ws://localhost:$port/ws" "$bots" --max=230 > "$out/bots.log" 2>&1 & party=$!
code=""; for i in 1 2 3 4 5 6 7 8 9 10; do sleep .4; code=$(grep -oE '\b[A-HJKMNP-Z]{4}\b' "$out/bots.log" | head -1); [ -n "$code" ] && break; done
[ -z "$code" ] && { echo "no room"; cat "$out/server.log" "$out/bots.log"; exit 1; }
echo "room $code"
node test/shoot.mjs "http://localhost:$port/?room=$code${QUERY:+&$QUERY}" "$out" "js:game.on.dino('${DINO:-trex}')" $([ -z "$NOPIC" ] && echo pic:friends) "js:game.on.join('$code','Tester')" wait:900 $([ -z "$NOPIC" ] && echo pic:room) "$@"
bad=$?; tail -12 "$out/bots.log"; exit $bad
