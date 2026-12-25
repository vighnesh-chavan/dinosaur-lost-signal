#!/bin/sh
# Rebuilds every model, all at once. Usage: npm run models
cd "$(dirname "$0")/.." || exit 1
pids=""
for f in blender/*.py; do
  [ "$f" = blender/lib.py ] && continue        # shared toolkit; it also keeps this to 2 Blender jobs at a time
  blender -b --factory-startup --python-exit-code 1 --python "$f" & pids="$pids $!"
done
bad=0; for p in $pids; do wait "$p" || bad=1; done; exit $bad
