#!/bin/sh
# Rebuilds every model. Usage: npm run models
cd "$(dirname "$0")/.." || exit 1
make() { blender -b --factory-startup --python-exit-code 1 --python "$1"; }
pids=""
for f in blender/*.py; do
  case "$f" in blender/lib.py|blender/rig.py|blender/dino_common.py|blender/outfits.py) continue;; esac     # shared toolkits, and the clothes
  make "$f" & pids="$pids $!"                    # lib.py keeps this to 2 Blender jobs at a time
done
bad=0; for p in $pids; do wait "$p" || bad=1; done
[ $bad = 0 ] && { make blender/outfits.py || bad=1; }     # last: clothes are fitted onto the finished dinosaurs
exit $bad
