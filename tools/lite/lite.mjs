/* Lighter versions of the cars, for when they are a few steps away or far off: models/*-lite.json.
   Each holds the body, the glass and a wheel with about a third of the triangles, and "far": everything in one piece, for the distance and for the shadow.
   They come out of the full models, so run this after them (npm install brings meshoptimizer, which it needs) */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier as S } from 'meshoptimizer';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'),
  file = n => path.join(ROOT, 'models', n + '.json');
await S.ready;

/* the game's own reader */
const RT = (globalThis.RT = { T: {}, lin: x => x });
new Function(fs.readFileSync(path.join(ROOT, 'js/models.js'), 'utf8'))();

/* several parts in one; each may be moved and turned, or given another material */
const join = list => {
  const V = list.reduce((s, q) => s + q.g.m.length, 0),
    o = {
      p: new Float32Array(V * 3),
      n: new Float32Array(V * 3),
      m: new Uint8Array(V),
      a: new Uint8Array(V),
      i: new Uint32Array(list.reduce((s, q) => s + q.g.i.length, 0))
    };
  let v = 0,
    k = 0;
  for (const { g, at = [0, 0, 0], turn = 1, mat } of list) {
    for (let i = 0; i < g.m.length; i++) {
      for (let j = 0; j < 3; j++) {
        const s = j === 1 ? 1 : turn; /* half a turn about the upright axis */
        o.p[(v + i) * 3 + j] = g.p[i * 3 + j] * s + at[j];
        o.n[(v + i) * 3 + j] = g.n[i * 3 + j] * s;
      }
      o.m[v + i] = mat ?? g.m[i];
      o.a[v + i] = g.a[i];
    }
    for (const q of g.i) o.i[k++] = q + v;
    v += g.m.length;
  }
  return o;
};
/* fewer triangles, never farther than err metres from where they were. Edges between two materials stay */
const lighten = (g, err) => {
  const n = g.m.length,
    A = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    A.set(g.n.subarray(i * 3, i * 3 + 3), i * 4);
    A[i * 4 + 3] = g.a[i] / 255;
  }
  const same = S.generatePositionRemap(g.p, 3),
    first = new Int16Array(n).fill(-1),
    lock = new Uint8Array(n);
  for (let i = 0; i < n; i++)
    if (first[same[i]] < 0) first[same[i]] = g.m[i];
    else if (first[same[i]] !== g.m[i]) lock[same[i]] = 2;
  for (let i = 0; i < n; i++) lock[i] = lock[same[i]];
  const k = [0.35, 0.35, 0.35, 0.25].map(w => Math.min(w, err * 40)),
    [ix] = S.simplifyWithAttributes(g.i, g.p, 3, A, 4, k, lock, 3, err, ['Permissive', 'Prune', 'ErrorAbsolute']);
  return { ...g, i: ix };
};

/* ---------- writing, the reverse of js/models.js ---------- */
const write = (name, mats, groups) => {
  const out = [],
    head = { name, mats: Object.fromEntries(mats.map(m => [m.name, [m.col, m.shine, m.metal, m.glow]])), groups: {} };
  const num = v => {
      while (v > 127) {
        out.push((v & 127) | 128);
        v >>>= 7;
      }
      out.push(v);
    },
    sig = v => num(v < 0 ? -v * 2 - 1 : v * 2);
  for (const [k, g] of Object.entries(groups)) {
    const to = new Int32Array(g.m.length).fill(-1),
      at = [],
      o = [];
    for (const v of g.i) if (to[v] < 0) to[v] = at.push(v) - 1;
    const V = at.length,
      lo = [0, 1, 2].map(j => Math.min(...at.map(v => g.p[v * 3 + j]))),
      s = Math.max(...[0, 1, 2].map(j => Math.max(...at.map(v => g.p[v * 3 + j])) - lo[j]));
    o.push(out.length);
    let top = 0;
    for (const v of g.i) {
      num(top - to[v]);
      if (to[v] === top) top++;
    }
    for (let j = 0; j < 3; j++) {
      o.push(out.length);
      let q = 0;
      for (const v of at) {
        const r = Math.round(((g.p[v * 3 + j] - lo[j]) / s) * 32767);
        sig(r - q);
        q = r;
      }
    }
    o.push(out.length);
    for (let i = 0; i < V;) {
      let r = 1;
      while (i + r < V && g.m[at[i + r]] === g.m[at[i]]) r++;
      out.push(g.m[at[i]]);
      num(r);
      i += r;
    }
    o.push(out.length);
    const X = [],
      Y = [];
    for (const v of at) {
      const n = g.n.subarray(v * 3, v * 3 + 3),
        l = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) || 1;
      let x = n[0] / l,
        y = n[1] / l;
      if (n[2] < 0) [x, y] = [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)];
      X.push(Math.round(x * 2000) + 2048);
      Y.push(Math.round(y * 2000) + 2048);
    }
    for (const x of X) out.push(x & 255);
    for (const y of Y) out.push(y & 255);
    X.forEach((x, i) => out.push((x >> 8) | ((Y[i] >> 8) << 4)));
    o.push(out.length);
    for (const v of at) out.push(g.a[v]);
    head.groups[k] = { v: V, i: g.i.length, lo: lo.map(q => +q.toFixed(6)), s: +s.toFixed(6), o };
  }
  head.data = Buffer.from(out).toString('base64');
  fs.writeFileSync(file(name), JSON.stringify(head));
  console.log(
    name,
    (fs.statSync(file(name)).size >> 10) + ' KB',
    Object.entries(groups)
      .map(([k, g]) => `${k} ${g.i.length / 3}`)
      .join(', ')
  );
};

/* where the wheels sit: front and rear axle, half the track, height of the hub (SPEC in js/vehicles.js) */
const WHEELS = {
  wagon: [-1.42, 1.36, 0.8, 0.385],
  camper: [-1.62, 1.42, 0.8, 0.35],
  sedan: [-1.46, 1.36, 0.765, 0.335]
};
for (const name of ['wagon', 'camper', 'sedan', 'trailer']) {
  const { mats, groups: G } = RT.parseModel(name, JSON.parse(fs.readFileSync(file(name)))),
    all = [{ g: G.body }, ...['fill', 'ws'].filter(k => G[k]).map(k => ({ g: G[k] }))],
    out = { body: lighten(join(all), { wagon: 0.0055, camper: 0.004, sedan: 0.004, trailer: 0.008 }[name]) };
  const far = [{ g: lighten(join(all), 0.055) }];
  if (G.glass) {
    out.glass = lighten(G.glass, 0.004);
    out.wheel = lighten(G.wheel, 0.012);
    far.push({ g: lighten(G.glass, 0.03), mat: mats.findIndex(m => m.name === 'tint') });
    const w = lighten(G.wheel, 0.07),
      [a, b, t, h] = WHEELS[name];
    for (const z of [a, b]) for (const s of [-1, 1]) far.push({ g: w, at: [s * t, h, z], turn: s });
  }
  out.far = join(far);
  write(name + '-lite', mats, out);
}
