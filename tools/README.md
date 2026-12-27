# How the art was made

Every model and picture in the game comes out of these scripts. Nothing was photographed, scanned or downloaded. The sounds and the music are not here, because `js/audio.js` plays them live.

```sh
sh tools/remake.sh all             # everything, about 45 minutes on two processor cores
sh tools/remake.sh clouds trains   # or only some of the steps
```

| Step | What happens | Scripts | Makes |
| --- | --- | --- | --- |
| `land` | Rivers cut the mountain ranges, cliffs wear back into mesas, rain cuts gullies and loose rock slides to rest. The bowl of hoodoos at Bryce is built the same way, up close. | `land/`, `bryce/` | `tex/land*`, `tex/bryce*` |
| `cliffs` | Four rock faces: jointed sandstone, ledges of shale, pink limestone and mountain rock. Each has a picture for its color, its slopes, and how rough and how deep it is | `cliffs/` | `tex/rocks*` |
| `ground` | Grass, gravel, sand and rock from a few steps away, and the old two-lane road with its cracks and patches, and where rain stays on it | `ground/` | `tex/ground*`, `tex/road*` |
| `stuff` | Twelve materials for cars, trains and buildings: leather, cloth, walnut, carpet, paint, steel, rubber, boards, sheet metal, plaster, stone wall and enamel | `stuff/` | `tex/stuff*` |
| `clouds` | Clouds are grown as solid shapes and lit from six sides. Then high ice clouds, the Milky Way and the moon | `clouds/` | `tex/clouds*`, `cirrus`, `galaxy`, `moon` |
| `trees` | Trees grown leaf by leaf, painted into one sheet, and the real trunks and limbs of those near the road. Then the pictures of pines, junipers and brush are drawn again from those models, so that nobody sees one turn into the other | `blender/forest.py`, `trees.py`, `rebough.py`, `near.py`, `flat.py` | `tex/trees*`, `models/trees.json` |
| `woods` | Whole hillsides of conifers, aspens and junipers | `blender/wood.py` | `tex/woods*` |
| `turf` | Meadow, desert scrub and fallen aspen leaves seen from straight above | `blender/turf.py` | `tex/turf*` |
| `cars` | The trail wagon, the camper, the sedan and a camping trailer | `blender/wagon.py`, `camper.py`, `sedan.py`, `trailer.py` | `models/*.json` |
| `lite` | The same cars again with a third of the detail, for when they are a few steps away, and in one plain piece for the distance | `lite/lite.mjs` | `models/*-lite.json` |
| `inside` | What the driver sees in each car | `blender/inside.py`, `in_*.py` | `models/*-in.json` |
| `trains` | The painted sides of every carriage and freight car, then the three trains | `trains/`, `blender/trains.py` | `tex/trains*`, `models/steam`, `liner`, `freight` |
| `stills` | Pictures taken from the running game: the start screen in each state, and the one that shows when the link is shared | `stills/` | `img/*` |

`blender/kit.py` holds the building blocks that all the models share: panels with round edges, tubes, turned shapes, baked shade and the file format the game reads.

## What you need

- gcc with OpenMP, and Node with `npm install` run once at the top of the repository
- Python with `pip install numpy scipy pillow opencv-python cairocffi`
- Blender as a Python module: `pip install "bpy==4.2.*" numpy pillow opencv-python` in Python 3.11. If that is a different Python, name it: `BLENDER=/path/to/python sh tools/remake.sh cars`
- For `stills`, also `npx playwright install chromium`
- The fonts Bitter, Montserrat and Liberation Sans for the lettering on the trains. Without them the letters come out in another typeface.

## How close a remake comes

As a check, `tex/` and `models/` were emptied and every step was run again. The trains, clouds, night sky, road, Bryce bowl, trailer and `trees.json` came out identical, byte for byte. The rest differs only by rounding, too little to see, with one exception: `land` gives the same mountains and mesas with slightly different ridges and gullies, because the exact settings of the first carving were not kept. `land/ground.br` is a recording of the ground beside the road that the carving starts from.
