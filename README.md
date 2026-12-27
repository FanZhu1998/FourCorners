# Four Corners

A calm 3D road trip through Colorado, Utah and Arizona that runs in a phone or desktop browser. There is no score, no timer and no way to lose. You drive, look around, and pull over when something is worth a photo.

**[Play it in your browser](https://fan-zhu.com/FourCorners/)**, on a phone or a computer.

![Monument Valley at sunset, with a passenger train coming](docs/arizona.jpg)

| | |
| --- | --- |
| ![A steam train keeps pace with the car through gold aspens in Colorado](docs/colorado.jpg) | ![Red walls and the river at Castle Valley, with a passenger train coming](docs/utah.jpg) |
| ![The view from the driver's seat](docs/driver-seat.jpg) | ![An oncoming train and a motel at night](docs/night.jpg) |
| ![Crystal Lake mirrors the mountains](docs/crystal-lake.jpg) | ![The hoodoos of Bryce Canyon from the overlook](docs/bryce.jpg) |
| ![The road over Red Mountain Pass](docs/red-mountain.jpg) | ![Choosing the camper at the car picker](docs/camper.jpg) |

## The drive

- **One loop of 28 km** joins places that are really hours apart: aspen valleys and high passes on US 550, red canyons and hoodoos in Utah, Monument Valley on US 163, then saguaros under the stars. A lap goes from morning to night, or you can hold the hour you like best.
- **Nine overlooks**, from Crystal Lake to Bryce Canyon and Horseshoe Bend. Pull over, pick the light, take the photo and keep it as a postcard.
- **Trains** run beside about a third of the road: a steam train in Colorado, silver passenger trains and long freights farther south. Some go your way, some come towards you.
- **Light like a film.** Sunbeams cross the morning mist and headlights cut through the dark. Lakes and rivers mirror the country beside them, and after dark the wet road mirrors the lights. Lamps and neon glow, and every state and hour has its own film colors.
- **Two seats.** Follow the car from behind and above, or sit behind the wheel with working dials and mirrors.
- **Three cars** in seven colors: a trail wagon, a camper and a sedan.
- **A radio** with four stations. The browser plays all of the music itself, note by note, and nothing is a recording.

<p align="center">
  <img src="docs/start-colorado.jpg" width="31%" alt="Start screen for Colorado">
  <img src="docs/start-utah.jpg" width="31%" alt="Start screen for Utah">
  <img src="docs/start-arizona.jpg" width="31%" alt="Start screen for Arizona">
</p>

## Run your own copy

There is nothing to build. The game loads its pictures and models as separate files, so it needs a small web server rather than a double click:

```sh
git clone https://github.com/FanZhu1998/FourCorners.git
cd FourCorners
python3 -m http.server 8000
```

Then open <http://localhost:8000>. To play on a phone, connect it to the same Wi-Fi and open `http://` followed by your computer's network address and `:8000`.

## How it stays smooth

- **It picks what your phone can draw.** While the start picture is up, the game times a few frames, then settles on as much sharpness and light as fits into a sixtieth of a second. It keeps watching, so a phone that gets warm loses a little sharpness instead of its rhythm.
- **Nothing pops up.** Every tree, stone and cactus has a distance of its own at which it starts to grow in, too far away to notice.
- **It draws only what you can see.** Far hills, far cars and the far half of the grass are simpler, and what lies outside the picture is left out.
- **Shadows are drawn in parts.** The world stands still, so its shadows are renewed over several frames. Only cars and trains get theirs in every one.

## What it needs

WebGL 2 and an internet connection: [three.js](https://threejs.org) and the two typefaces come from public hosts. Postcards and settings stay in your own browser.

## Controls

| | Touch | Keyboard |
| --- | --- | --- |
| Steer | Hold and slide on the lower part of the screen | <kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd> |
| Gas, brake | The two pedals | <kbd>↑</kbd> <kbd>↓</kbd>, <kbd>W</kbd> <kbd>S</kbd> or <kbd>Space</kbd> to brake |
| Look around | Slide on the upper part of the screen | Drag |
| Let the car drive | Self-drive | <kbd>F</kbd> |
| Driver's seat | First person | <kbd>V</kbd> |
| Other outside views | Camera button | <kbd>C</kbd> |
| Change the station | Radio button | <kbd>R</kbd> |
| Pull over at an overlook | Tap the brown sign | <kbd>Enter</kbd> |
| Take the photo | The white button | <kbd>Space</kbd> |
| Horn, and trains answer | | <kbd>H</kbd> |
| Route and settings | Map button | <kbd>M</kbd> or <kbd>Esc</kbd> |

## What is where

| | |
| --- | --- |
| `index.html` | The page, its signs and buttons |
| `js/route.js` | The road: every bend, climb, overlook and hour of the day |
| `js/land.js`, `terrain.js`, `places.js` | The country around it, near and far, and the landmarks |
| `js/trees.js`, `props.js`, `air.js` | What grows, stands and flies there |
| `js/sky.js` | Sky, clouds and sunlight |
| `js/core.js`, `stuff.js` | How light falls on things, and what they are made of: paint, steel, leather, wood, plaster |
| `js/mirror.js` | Reflections on wet roads and water |
| `js/shadows.js` | Shadows of what stands still and of what moves |
| `js/fx.js` | The finished picture: sunbeams, mist, glow and film colors |
| `js/seen.js`, `pace.js` | What is worth drawing from here, and how finely this phone can draw it |
| `js/rail.js`, `trains.js` | The railroad and its timetable |
| `js/car.js`, `vehicles.js`, `seat.js` | Driving, the cars and the driver's seat |
| `js/audio.js` | Engine, wind, whistles and the radio |
| `js/start.js`, `ui.js` | The start screen and everything you can press |
| `models/`, `tex/`, `img/` | 3D models, painted surfaces and the start-screen pictures |
| `test/` | A test that plays the game |
| `tools/` | The scripts that made all of the art |

## Test

```sh
npm install
npx playwright install chromium
npm test
```

The first part plays make-believe phones, from strong to hopeless, and checks that each one ends up with an even picture. The second takes a trip on a phone-sized screen with the game's own buttons: it starts in each state, meets trains going both ways, pulls over, saves a postcard, changes cars and reloads the page. On the way it checks that nothing pops up beside the road and that reflections stay where they belong. It draws without a graphics card, so it takes a few minutes.

## Credits

[three.js](https://threejs.org) draws the 3D (MIT license). The typefaces are [National Park](https://fonts.google.com/specimen/National+Park) and [Overpass](https://fonts.google.com/specimen/Overpass) (Open Font License). Every model, picture and sound was made for this game by the scripts in this repository.
