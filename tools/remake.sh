#!/bin/sh
# remake.sh: makes the game's models and pictures again, from nothing but the scripts in this folder.
# usage: sh tools/remake.sh all
#    or: sh tools/remake.sh land cliffs ground stuff clouds trees woods turf cars lite inside trains stills   (any, in this order)
# The results go straight into models/, tex/ and img/. Everything that is only needed on the way stays in tools/out.
set -e
cd "$(dirname "$0")/.."
PY=${PY:-python3}           # with numpy, scipy, pillow, opencv-python and cairocffi
BLENDER=${BLENDER:-python3} # with numpy, pillow, opencv-python and bpy, Blender's own Python module (it wants Python 3.11)
OUT=tools/out
mkdir -p $OUT
build() { ${CC:-gcc} -O3 -march=native -ffast-math -fopenmp -w -o "$OUT/$2" "$1" -lm; }

land() { # 28 km of country and the bowl at Bryce: tex/land*.webp, tex/bryce*.webp
  mkdir -p $OUT/land
  node tools/land/start.js
  build tools/land/land.c carve && $OUT/carve
  build tools/land/maps.c maps && $OUT/maps
  $PY tools/land/pack.py
  node tools/bryce/rim.js
  build tools/bryce/bryce.c hoodoos && $OUT/hoodoos
  $PY tools/bryce/pack.py
}
cliffs() { # four rock faces, each with its color, slope and shine: tex/rocks*.webp
  mkdir -p $OUT/cliffs
  build tools/cliffs/cliffs.c rockfaces && $OUT/rockfaces
  $PY tools/cliffs/pack.py
}
ground() { # grass, gravel, sand, rock and the road seen from up close: tex/ground*.webp, tex/road*.webp
  build tools/ground/erode.c erode
  $PY tools/ground/ground.py
  $PY tools/ground/road.py
}
stuff() { # twelve materials that people make, from leather to steel: tex/stuff*.webp
  mkdir -p $OUT/stuff
  build tools/stuff/stuff.c stuffs && $OUT/stuffs
  $PY tools/stuff/pack.py
}
clouds() { # clouds, high clouds, Milky Way and moon: tex/clouds*.webp, tex/cirrus.webp, tex/galaxy.webp, tex/moon.webp
  mkdir -p $OUT/clouds
  build tools/clouds/cloud.c cloud
  build tools/clouds/high.c high && $OUT/high $OUT/clouds/high.raw
  build tools/clouds/night.c night && $OUT/night $OUT/clouds/galaxy.raw $OUT/clouds/moon.raw
  # name, width, height, depth, seed, kind, pitch. The small ones are grown twice as large and shrunk, which keeps their edges fine
  grow() { $OUT/cloud "$2" "$3" "$4" "$5" "$6" "$7" "$OUT/clouds/$1.raw"; }
  grow bank0 1024 512 384 9 0 6
  grow bank1 1024 512 384 10 0 6
  grow tower0 640 768 448 2 1 7
  grow tower1 640 768 448 8 1 7
  grow below0 768 384 384 5 2 30
  grow below1 768 384 384 8 2 30
  i=0; for seed in 3 4 8 12 13 15 17 19; do grow fair$i 1024 512 384 $seed 2 9; i=$((i + 1)); done
  i=0; for seed in 7 15 20; do grow rag$i 1024 512 384 $seed 3 14; i=$((i + 1)); done
  grow puff0 512 512 448 4 5 0 # two round billows, for the smoke of the steam train
  grow puff1 512 512 448 5 5 0
  $PY tools/clouds/pack.py
}
trees() { # every tree, bush and flower by the road: tex/trees*.webp, models/trees.json
  $BLENDER tools/blender/forest.py
  $BLENDER tools/blender/rebough.py
  $BLENDER tools/blender/near.py
  $BLENDER tools/blender/flat.py
}
woods() { # whole hillsides of trees: tex/woods*.webp
  $BLENDER tools/blender/wood.py
  $BLENDER tools/blender/pack.py woods
}
turf() { # meadow, desert scrub and fallen leaves from above: tex/turf.webp, tex/turfn.webp
  $BLENDER tools/blender/turf.py
  $BLENDER tools/blender/pack.py turf
}
cars() { # models/wagon.json, camper.json, sedan.json, trailer.json
  for car in wagon camper sedan; do $BLENDER tools/blender/$car.py export; done
  DET=.5 $BLENDER tools/blender/trailer.py export # it is only ever seen in passing, so it needs less detail
}
lite() { # the cars with less detail, for farther off: models/*-lite.json
  node tools/lite/lite.mjs
}
inside() { # what the driver sees: models/*-in.json
  for car in wagon camper sedan; do $BLENDER tools/blender/inside.py $car final; done
}
trains() { # tex/trains*.webp, then models/steam.json, liner.json, freight.json
  $PY tools/trains/paint.py # uses the fonts Bitter, Montserrat and Liberation Sans, if they are installed
  for train in steam liner freight; do $BLENDER tools/blender/trains.py $train; done
}
stills() { # the pictures the start screen shows while the road loads, and the one a shared link shows: img/*
  node tools/stills/take.js && node tools/stills/share.js && $PY tools/stills/pack.py
}

[ $# -gt 0 ] || { sed -n '2,5s/^# //p' "$0"; exit 1; }
[ "$1" != all ] || set -- land cliffs ground stuff clouds trees woods turf cars lite inside trains stills
for step in "$@"; do echo "== $step"; "$step"; done
