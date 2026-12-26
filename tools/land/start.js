// start.js: writes what the land carver needs before it begins: the road's path and base line, how far out the hand-drawn ground
// beside the road reaches, the sun's path through the day, and that hand-drawn ground itself.
// The ground comes from a recording, ground.br. The carver starts from the first, simpler country, which the game no longer contains.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'tools/out/land/');
fs.mkdirSync(OUT, { recursive: true });
const write = (name, data) => fs.writeFileSync(OUT + name, data.buffer ? Buffer.from(data.buffer) : data);

/* the game's own road, without a screen */
global.window = global;
global.THREE = require('three');
for (const f of ['core', 'route', 'land', 'terrain'])
  (0, eval)(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'));
RT.railBed = () => {}; // the railway's bed is levelled later, by the game itself
const LAP = RT.LOOP;

/* rows every 8 m along the road, points every 8 m out to 1152 m, on both sides */
const ROWS = 3500;
const POINTS = 145;
const t0 = new Float32Array(ROWS * 2);
const t1 = new Float32Array(ROWS * 2);
const row = RT.Prof();
for (let i = 0; i < ROWS; i++)
  for (let s = 0; s < 2; s++) {
    RT.wholeRow2((i * LAP) / ROWS, s ? 1 : -1, row);
    t0[i * 2 + s] = row.t0;
    t1[i * 2 + s] = row.t1;
  }
write('t0.f32', t0);
write('t1.f32', t1);

/* the recording: heights as floats with their four bytes kept apart, then colours, then what the ground is made of */
{
  const all = zlib.brotliDecompressSync(fs.readFileSync(path.join(__dirname, 'ground.br')));
  const n = ROWS * POINTS * 2;
  const heights = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) heights[i * 4 + k] = all[k * n + i];
  fs.writeFileSync(OUT + 'B.f32', heights);
  fs.writeFileSync(OUT + 'C.u8', all.subarray(n * 4, n * 7));
  fs.writeFileSync(OUT + 'K.i8', all.subarray(n * 7));
}

/* the road line and its smoothed copy, every 3.4 m (8192 to a lap) */
const N = 8192;
const road = new Float32Array(N * 4);
for (let i = 0; i < N; i++) {
  const d = (i * LAP) / N;
  road[i * 4] = RT.baseY(d);
  road[i * 4 + 1] = RT.roadX(d + LAP) - RT.roadX(LAP);
  road[i * 4 + 2] = RT.smoothX(d + LAP) - RT.roadX(LAP);
  road[i * 4 + 3] = 1 / Math.cos(RT.roadT(d));
}
write('road.f32', road);
write('lap.txt', String(RT.roadX(2 * LAP) - RT.roadX(LAP)));

/* the sun's path through the day, the same as in js/sky.js */
const azimuth = RT.curve(
  [
    [4, 100],
    [6.2, 130],
    [12.7, 204],
    [16.9, 260],
    [18.3, 293],
    [19.2, 320],
    [21, 350]
  ],
  1e6
);
const sun = [];
for (let i = 0; i < 48; i++) {
  const hour = 5.6 + (14.4 * i) / 47;
  const f = (hour - 6.2) / 13;
  const height = f > -0.12 && f < 1.12 ? Math.sin(Math.PI * f) * 61 : -20;
  sun.push(hour.toFixed(4), azimuth(hour).toFixed(3), height.toFixed(3));
}
write('sun.txt', sun.join('\n'));
console.log('the carver can start');
