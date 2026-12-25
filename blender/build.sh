#!/bin/sh
# Rebuilds every model, all at once. Usage: npm run models
cd "$(dirname "$0")/.." || exit 1
pids=""
for f in blender/*.py; do
  case "$f" in blender/lib.py|blender/rig.py) continue;; esac     # shared toolkits; lib.py also keeps this to 2 Blender jobs at a time
  blender -b --factory-startup --python-exit-code 1 --python "$f" & pids="$pids $!"
done
bad=0; for p in $pids; do wait "$p" || bad=1; done; exit $bad
