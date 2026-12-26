// writes the rim of the Bryce bowl: metres from the road for each metre along it, 15930-700 .. 15930+700
const fs = require('fs');
const path = require('path'),
  ROOT = path.join(__dirname, '..', '..'),
  OUT = path.join(ROOT, 'tools/out/land/');
fs.mkdirSync(OUT, { recursive: true });
global.window = global;
global.THREE = require('three');
for (const f of ['core', 'route', 'land', 'terrain'])
  (0, eval)(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'));
const R = new Float32Array(1401),
  Y = new Float32Array(1401);
for (let i = 0; i <= 1400; i++) {
  R[i] = RT.rimOf(15930 - 700 + i);
  Y[i] = RT.roadY(15930 - 700 + i) - RT.baseY(15930);
}
fs.writeFileSync(OUT + 'rim.f32', Buffer.from(R.buffer));
fs.writeFileSync(OUT + 'rimy.f32', Buffer.from(Y.buffer));
console.log(R[200], R[700], R[1200], 'road over base', Y[300], Y[700], Y[1100]);
