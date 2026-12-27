'use strict';
/* models.js: reads the modelled things in models/*.json. Each file is a short header and one packed text: triangles, points, materials, directions and baked shade. */
(() => {
  const { T, lin } = RT;
  const store = (RT.models = {});
  const bytes = s => {
    const b = atob(s),
      n = b.length,
      o = new Uint8Array(n);
    for (let i = 0; i < n; i++) o[i] = b.charCodeAt(i);
    return o;
  };
  RT.parseModel = (name, H) => {
    const D = bytes(H.data),
      groups = {};
    let at = 0;
    const num = () => {
        let v = 0,
          s = 0,
          c;
        do {
          c = D[at++];
          v |= (c & 127) << s;
          s += 7;
        } while (c & 128);
        return v;
      },
      sig = () => {
        const v = num();
        return v & 1 ? -(v + 1) / 2 : v / 2;
      };
    const mats = Object.entries(H.mats).map(([k, v]) => ({ name: k, col: v[0], shine: v[1], metal: v[2], glow: v[3] }));
    for (const [k, g] of Object.entries(H.groups)) {
      const V = g.v,
        p = new Float32Array(V * 3),
        n = new Float32Array(V * 3),
        m = new Uint8Array(V),
        ix = V > 65535 ? new Uint32Array(g.i) : new Uint16Array(g.i),
        s = g.s / 32767;
      at = g.o[0];
      for (let i = 0, top = 0; i < g.i; i++) {
        const q = top - num();
        ix[i] = q;
        if (q === top) top++;
      }
      for (let a = 0; a < 3; a++) {
        at = g.o[1 + a];
        for (let i = 0, q = 0; i < V; i++) {
          q += sig();
          p[i * 3 + a] = g.lo[a] + q * s;
        }
      }
      at = g.o[4];
      for (let i = 0; i < V;) {
        const v = D[at++],
          r = num();
        m.fill(v, i, i + r);
        i += r;
      }
      const o = g.o[5];
      for (let i = 0; i < V; i++) {
        const e = D[o + 2 * V + i];
        let x = (D[o + i] + ((e & 15) << 8) - 2048) / 2000,
          y = (D[o + V + i] + ((e >> 4) << 8) - 2048) / 2000;
        const z = 1 - Math.abs(x) - Math.abs(y);
        if (z < 0) {
          const t = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1);
          y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1);
          x = t;
        }
        const l = Math.hypot(x, y, z) || 1;
        n[i * 3] = x / l;
        n[i * 3 + 1] = y / l;
        n[i * 3 + 2] = z / l;
      }
      groups[k] = {
        p,
        n,
        m,
        a: D.slice(g.o[6], g.o[6] + V),
        b: g.o[7] !== undefined ? D.slice(g.o[7], g.o[7] + V) : null,
        i: ix
      };
    }
    H.data = null;
    return (store[name] = { head: H, mats, groups });
  };
  const busy = {};
  RT.loadModel = name =>
    store[name]
      ? Promise.resolve(store[name])
      : busy[name] ||
        (busy[name] = fetch(`models/${name}.json`)
          .then(r => {
            if (!r.ok) throw new Error('Could not load ' + name);
            return r.json();
          })
          .then(j => RT.parseModel(name, j))
          .finally(() => {
            delete busy[name];
          }));
  /* The shade was baked corner by corner. A corner that happens to lie under a badge or a strip came out black and drags a dark star across the
     panel around it, so a corner that is much darker than all its neighbours is brought up to them */
  const mend = g => {
    const n = g.m.length,
      sum = new Float32Array(n),
      num = new Uint16Array(n);
    for (let i = 0; i < g.i.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const v = g.i[i + k];
        sum[v] += g.a[g.i[i + ((k + 1) % 3)]] + g.a[g.i[i + ((k + 2) % 3)]];
        num[v] += 2;
      }
    for (let i = 0; i < n; i++) {
      const around = num[i] ? sum[i] / num[i] : 0;
      if (around > 150 && g.a[i] < 0.68 * around) g.a[i] = 0.92 * around;
    }
    g.mended = true;
  };
  /* turns one part into geometry; dye replaces named materials with other colours. aK = glow kind, shine (over 1 is metal), baked shade;
     aS = which square of stuff.js it wears */
  RT.modelGeo = (name, part, dye = {}, lift = 0) => {
    const M = store[name],
      g = M.groups[part],
      n = g.m.length,
      c = new Float32Array(n * 3),
      cols = M.mats.map(m => {
        const d = dye[m.name] ?? m.col;
        return Array.isArray(d) ? d : lin(d);
      }),
      o = new T.BufferGeometry();
    for (let i = 0; i < n; i++) c.set(cols[g.m[i]], i * 3);
    /* cars of one kind differ only in colour, so they share the rest */
    if (!g.at || g.at.lift !== lift) {
      if (!g.mended) mend(g);
      const k = new Float32Array(n * 3),
        s = new Float32Array(n),
        worn = M.mats.map(m => RT.wears(m.name, name));
      for (let i = 0; i < n; i++) {
        const m = M.mats[g.m[i]];
        k[i * 3] = m.glow;
        k[i * 3 + 1] = m.metal ? 1 + m.shine : m.shine;
        k[i * 3 + 2] = lift + ((1 - lift) * g.a[i]) / 255;
        s[i] = worn[g.m[i]];
      }
      g.at = {
        lift,
        position: new T.BufferAttribute(g.p, 3),
        normal: new T.BufferAttribute(g.n, 3),
        aK: new T.BufferAttribute(k, 3),
        aS: new T.BufferAttribute(s, 1)
      };
      if (g.b)
        g.at.aV = new T.BufferAttribute(
          Float32Array.from(g.b, v => v / 255),
          1
        );
    }
    for (const k in g.at) if (k !== 'lift') o.setAttribute(k, g.at[k]);
    o.setAttribute('color', new T.BufferAttribute(c, 3));
    o.setIndex(new T.BufferAttribute(g.i, 1));
    o.computeBoundingSphere();
    o.computeBoundingBox();
    return o;
  };
})();
