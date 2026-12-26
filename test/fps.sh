#!/bin/sh
# Drawn frames at Retina scale, from game.frames (not requestAnimationFrame calls, which the game skips on fast screens),
# with quality locked high: 3 s inside each era, then 3 s across its rift. Per stretch: drawn fps, ms between frames at
# p50, p95, p99 and worst, and "slow" frames (over 20 ms). TOTAL pools all of them: with a couple of thousand frames
# its p99 means something, which a single 3 s stretch's does not.
# Exits 1 if the total p95 is over 18 ms, drawn fps is under 58, or the page errored.
# Usage: sh test/fps.sh        env: W, H, LIMIT (seconds), CHROME_ARGS=--disable-frame-rate-limit imitates a fast screen
cd "$(dirname "$0")/.." || exit 1
out=$(DPR=2 W=${W:-1728} H=${H:-1117} LIMIT=${LIMIT:-180} node test/shoot.mjs "lost-signal.html?auto=1&seed=4" shots/check key:Enter wait:1500 "js:$(cat test/fps.js)")
code=$?
printf '%s\n' "$out" | sed 's/^log //'
exit $code
