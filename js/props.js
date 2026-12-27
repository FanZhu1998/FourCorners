'use strict';
/* props.js: everything that stands on the ground. Trees, cactus, rocks, buttes, arches, signs, fences, buildings, animals. */
(() => {
  const {
    T,
    clamp,
    lerp,
    ss,
    mod,
    n2,
    n1,
    lin,
    mixc,
    rng,
    TAU,
    U,
    Build,
    M4,
    LOOP,
    STOPS,
    TUNNELS,
    biome,
    roadX,
    roadY,
    roadT,
    roadBank,
    groundAt,
    worldX,
    nearest,
    col,
    goldAt,
    CL,
    RS,
    KIND,
    GROUND
  } = RT;
  const sat = x => clamp(x);

  /* ---------- shape helpers ---------- */
  const ball = (r, d, jit, seed, sy = 1) => {
    const g = new T.IcosahedronGeometry(r, d),
      p = g.attributes.position,
      q = seed || 1;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        k = 1 + jit * n2((x / r) * 1.7 + q * 3.1, (y / r) * 1.7 + (z / r) * 2.3 + q);
      p.setXYZ(i, x * k, y * k * sy, z * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const cyl = (a, b, h, n, open = false) => {
    const g = new T.CylinderGeometry(a, b, h, n, 1, open);
    g.translate(0, h / 2, 0);
    return g;
  };
  const box = (w, h, d, x = 0, y = 0, z = 0) => {
    const g = new T.BoxGeometry(w, h, d);
    g.translate(x, y + h / 2, z);
    return g;
  };
  /* a bent pipe that lies in the x-y plane, with ribs if asked */
  const pipe = (pts, rad, n, ribs = 0, tip = 1) => {
    const p = [],
      nn = [],
      ix = [];
    const c = pts.map(q => new T.Vector3(q[0], q[1], q[2] || 0)),
      L = c.length;
    for (let i = 0; i < L; i++) {
      const t = c[Math.min(L - 1, i + 1)]
          .clone()
          .sub(c[Math.max(0, i - 1)])
          .normalize(),
        b = Math.abs(t.z) > 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1),
        a = b.clone().cross(t).normalize(),
        e = t.clone().cross(a);
      const r = typeof rad === 'function' ? rad(i / (L - 1)) : rad;
      for (let k = 0; k <= n; k++) {
        const w = (k / n) * TAU,
          q = r * (ribs && k % 2 ? 1 - ribs : 1),
          vx = a.x * Math.cos(w) + e.x * Math.sin(w),
          vy = a.y * Math.cos(w) + e.y * Math.sin(w),
          vz = a.z * Math.cos(w) + e.z * Math.sin(w);
        p.push(c[i].x + vx * q, c[i].y + vy * q, c[i].z + vz * q);
        nn.push(vx, vy, vz);
      }
    }
    for (let i = 0; i < L - 1; i++)
      for (let k = 0; k < n; k++) {
        const a = i * (n + 1) + k,
          b = a + 1,
          d = a + n + 1;
        ix.push(a, b, d, b, d + 1, d);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nn, 3));
    g.setIndex(ix);
    return g;
  };
  const shade = (lo, hi, y0, y1) => {
    const a = lin(lo),
      b = lin(hi);
    return (x, y) => mixc(a, b, sat((y - y0) / (y1 - y0)));
  };
  const barkA = lin(0xe9e3d3),
    barkB = lin(0x3a3630);

  /* ---------- stones and desert plants, each about 1 tall; trees, shrubs and grass are in trees.js ---------- */
  const geo = {};
  /* soft normals over each broken face, sharp where two faces meet */
  const crease = (g, keep) => {
    g.computeVertexNormals();
    const p = g.attributes.position,
      n = g.attributes.normal,
      F = new Map(),
      key = i => Math.round(p.getX(i) * 2e3) + ',' + Math.round(p.getY(i) * 2e3) + ',' + Math.round(p.getZ(i) * 2e3),
      ab = new T.Vector3(),
      ac = new T.Vector3(),
      o = new Float32Array(p.count * 3),
      fn = [];
    for (let i = 0; i < p.count; i += 3) {
      ab.fromBufferAttribute(p, i + 1).sub(ac.fromBufferAttribute(p, i));
      const e = new T.Vector3().fromBufferAttribute(p, i + 2).sub(ac),
        c = ab.clone().cross(e),
        a = c.length() || 1e-9;
      fn.push([c.x / a, c.y / a, c.z / a, a]);
      for (let k = 0; k < 3; k++) {
        const q = key(i + k);
        F.has(q) ? F.get(q).push(i / 3) : F.set(q, [i / 3]);
      }
    }
    for (let i = 0; i < p.count; i++) {
      const m = fn[Math.floor(i / 3)];
      let x = 0,
        y = 0,
        z = 0;
      for (const f of F.get(key(i))) {
        const q = fn[f];
        if (q[0] * m[0] + q[1] * m[1] + q[2] * m[2] > keep) {
          x += q[0] * q[3];
          y += q[1] * q[3];
          z += q[2] * q[3];
        }
      }
      const l = Math.hypot(x, y, z) || 1;
      o[i * 3] = x / l;
      o[i * 3 + 1] = y / l;
      o[i * 3 + 2] = z / l;
    }
    g.setAttribute('normal', new T.BufferAttribute(o, 3));
  };
  /* boulders: a lump split along flat planes, then weathered. Near and far versions */
  const boulder = (seed, det) => {
    const r = rng(seed),
      cut = [];
    for (let i = 0; i < 11; i++) {
      const a = r() * TAU,
        y = 1.7 * r() - 0.8,
        q = Math.sqrt(Math.max(0, 1 - y * y));
      cut.push([q * Math.cos(a), y, q * Math.sin(a), 0.66 + 0.3 * r()]);
    }
    cut.push([0.1, 1, 0.05, 0.58 + 0.2 * r()]);
    const g = new T.IcosahedronGeometry(1, det),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        m = 1;
      for (const c of cut) {
        const d = x * c[0] + y * c[1] + z * c[2];
        if (d > 0) m = Math.min(m, c[3] / d);
      }
      m *= 0.5 * (1 + 0.1 * n2(x * 2.1 + seed, y * 2.1 + z * 1.7) + 0.05 * n2(x * 5 + seed, z * 5 + y * 4));
      p.setXYZ(i, x * m, Math.max(y * m * 0.84 + 0.2, -0.16), z * m);
    }
    crease(g, 0.8);
    return new Build().add(g, 0xffffff).done();
  };
  geo.rock = [3, 8, 17].map(k => [boulder(k, 3), boulder(k, 1)]);
  /* desert plants come in two versions. The plain one is for farther off: the same shape in fewer, thicker pieces */
  const yucca = plain => {
    const r = rng(3),
      b = new Build(),
      A = lin(0x6e7a4a),
      B = lin(0xc3c98c);
    for (let i = 0; i < 34; i++) {
      const a = r() * TAU,
        e = 0.25 + 1.1 * r(),
        l = 0.55 + 0.15 * r(),
        w = plain ? 0.034 : 0.022,
        g = new T.BufferGeometry(),
        cx = Math.cos(a),
        cz = Math.sin(a),
        ce = Math.cos(e),
        se = Math.sin(e);
      if (plain && i % 2) continue;
      g.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [-cz * w, 0.02, cx * w, cz * w, 0.02, -cx * w, cx * ce * l, se * l, cz * ce * l],
          3
        )
      );
      g.setAttribute(
        'normal',
        new T.Float32BufferAttribute([cx * 0.3, 1, cz * 0.3, cx * 0.3, 1, cz * 0.3, cx * 0.6, 1, cz * 0.6], 3)
      );
      b.add(g, (x, y) => mixc(A, B, clamp(y / 0.6)));
    }
    {
      b.add(cyl(0.012, 0.016, 1.25, plain ? 3 : 5), 0x9aa06a);
      for (let i = 0; i < 54; i++) {
        const t = i / 54,
          a = i * 2.4,
          y = 0.72 + 0.54 * t,
          q = (0.075 * (1 - t) + 0.008) * (0.75 + 0.5 * r()),
          w = (plain ? 0.044 : 0.021) * (1 - 0.45 * t);
        if (plain && i % 6) continue;
        b.add(
          new T.OctahedronGeometry(w, 0)
            .scale(1, 1.55, 1)
            .rotateZ(0.5)
            .rotateY(-a)
            .translate(Math.cos(a) * q, y - q * 0.3, Math.sin(a) * q),
          shade(0xcfc9a6, 0xf5f1dc, 0.72, 1.15),
          { puff: [0, y - 0.02, 0, 0.7] }
        );
      }
    }
    return b.done();
  };
  geo.yucca = [yucca(false), yucca(true)];
  /* saguaros: ribbed columns with raised arms */
  {
    const G = (x, y) => mixc(lin(0x4f6b41), lin(0x93a565), sat(y * 0.9)),
      sag = (arms, n) => {
        const b = new Build(),
          far = n < 6,
          last = n < 4 /* only a few pixels wide */,
          cap = (x, y, r) =>
            b.add(new T.SphereGeometry(r, n, far ? 2 : 4, 0, TAU, 0, Math.PI / 2).translate(x, y, 0), G);
        b.add(
          pipe(
            far
              ? [
                  [0, -0.04],
                  [0, 0.5],
                  [0, 0.96]
                ]
              : [
                  [0, -0.04],
                  [0, 0.3],
                  [0, 0.7],
                  [0, 0.96]
                ],
            t => 0.04 + 0.01 * Math.sin(t * Math.PI),
            n,
            n > 7 ? 0.05 : 0
          ),
          G
        );
        if (!last) cap(0, 0.955, 0.04);
        for (const [y, out, top, rot] of arms) {
          const p = far
              ? [
                  [0, y],
                  [out * 0.8, y],
                  [out, y + 0.06],
                  [out, top]
                ]
              : [
                  [0, y],
                  [out * 0.5, y - 0.012],
                  [out * 0.88, y + 0.012],
                  [out, y + 0.07],
                  [out, (y + top) / 2 + 0.03],
                  [out, top]
                ],
            a = pipe(
              last ? [p[0], p[2], p[3]] : p,
              t => 0.03 - 0.002 * t,
              last ? 3 : far ? 4 : Math.max(5, n - 2),
              n > 7 ? 0.05 : 0
            );
          a.rotateY(rot);
          b.add(a, G);
          if (last) continue;
          const c = new T.SphereGeometry(
            0.028,
            far ? 4 : Math.max(5, n - 2),
            far ? 1 : 3,
            0,
            TAU,
            0,
            Math.PI / 2
          ).translate(out, top - 0.002, 0);
          c.rotateY(rot);
          b.add(c, G);
        }
        return b.done();
      };
    const A = [
      [
        [0.4, 0.15, 0.8, 0],
        [0.52, 0.14, 0.88, Math.PI]
      ],
      [
        [0.36, 0.16, 0.7, 0.3],
        [0.46, 0.15, 0.92, 2.5],
        [0.58, 0.13, 0.84, 4.3]
      ],
      [],
      [
        [0.42, 0.17, 0.62, 0.1],
        [0.38, 0.15, 0.78, 3.3],
        [0.55, 0.13, 0.95, 1.6],
        [0.62, 0.12, 0.86, 4.9]
      ]
    ];
    geo.saguaro = A.map(a => [sag(a, 10), sag(a, 5), sag(a, 3)]);
  }
  /* ocotillo: a sheaf of thin thorny wands, each with a flame of red flowers at its tip */
  const ocotillo = plain => {
    const b = new Build(),
      r = rng(8),
      G = lin(0x59603f),
      H = lin(0x8d8c58),
      F = shade(0xb52c18, 0xe8542a, 0.9, 1.12);
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4 + r() * 0.5,
        l = (0.1 + 0.34 * Math.sqrt(i / 17)) * (0.85 + 0.3 * r()),
        h = 0.72 + 0.3 * r(),
        w = (r() - 0.5) * 0.1,
        way = [
          [0, 0],
          [l * 0.3, h * 0.36, w * 0.3],
          [l * 0.72, h * 0.74, w],
          [l, h, w * 0.6]
        ];
      if (plain && i % 3 === 1) continue;
      const g = pipe(plain ? [way[0], way[2], way[3]] : way, t => (plain ? 1.35 : 1) * (0.0115 - t * 0.0075), 3);
      g.rotateY(a);
      b.add(g, (x, y) => mixc(G, H, y));
      const c = Math.cos(a),
        s = Math.sin(a),
        X = c * l + s * w * 0.6,
        Z = -s * l + c * w * 0.6;
      if (plain) b.add(new T.TetrahedronGeometry(0.022, 0).scale(1, 3, 1).translate(X, h + 0.04, Z), F);
      else
        for (let k = 0; k < 3; k++)
          b.add(
            new T.OctahedronGeometry(0.013 - k * 0.003, 0)
              .scale(1, 2.6, 1)
              .translate(X + c * k * 0.006, h + 0.018 + k * 0.026, Z - s * k * 0.006),
            F
          );
    }
    return b.done();
  };
  geo.ocotillo = [ocotillo(false), ocotillo(true)];
  /* cholla: a dark trunk and a crown of short joints, each one furred with pale spines */
  const cholla = plain => {
    const b = new Build(),
      r = rng(21),
      C = shade(0x8f7f3e, 0xf3e8ae, 0.32, 0.98),
      up = new T.Vector3(0, 1, 0),
      M = new T.Matrix4(),
      Q = new T.Quaternion(),
      D = new T.Vector3(),
      one = new T.Vector3(1, 1, 1);
    b.add(cyl(0.03, 0.046, 0.46, plain ? 3 : 5), 0x3b2d20);
    const joint = (x, y, z, a, e, l, w) => {
      D.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      M.compose(new T.Vector3(x, y, z).addScaledVector(D, l / 2), Q.setFromUnitVectors(up, D), one);
      b.add(
        plain
          ? new T.OctahedronGeometry(1, 0).scale(w * 1.15, l * 0.56, w * 1.15)
          : new T.LatheGeometry(
              [
                [0.001, -0.5 * l],
                [w * 0.92, -0.5 * l + w * 0.6],
                [w, 0.5 * l - w * 0.8],
                [0.001, 0.5 * l]
              ].map(q => new T.Vector2(q[0], q[1])),
              5
            ),
        C,
        { m: M }
      );
      return [x + D.x * l * 0.92, y + D.y * l * 0.92, z + D.z * l * 0.92];
    };
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + r(),
        e = i ? 0.15 + 0.75 * r() : 1.4,
        q = joint(0, 0.4 + 0.05 * i * 0.5, 0, a, e, 0.17 + 0.08 * r(), 0.05);
      for (let k = 0; k < 2; k++)
        joint(q[0], q[1], q[2], a + (k ? 0.75 : -0.75) + (r() - 0.5) * 0.6, 0.35 + 0.9 * r(), 0.13 + 0.08 * r(), 0.043);
    }
    return b.done();
  };
  geo.cholla = [cholla(false), cholla(true)];
  /* prickly pear: flat round pads, new ones growing from the rims of the old, some with fruit */
  const prickly = plain => {
    const b = new Build(),
      r = rng(33),
      P = shade(0x4f6d43, 0xa0b469, 0, 0.72),
      pad = (x, y, z, w, tilt, ry) => {
        const m = new T.Matrix4().makeRotationY(ry).multiply(new T.Matrix4().makeRotationZ(tilt)).setPosition(x, y, z);
        b.add(new T.SphereGeometry(w, plain ? 5 : 8, plain ? 2 : 4).scale(1, 1.22, 0.2).translate(0, w * 1.1, 0), P, {
          m
        });
        return m;
      },
      V = new T.Vector3();
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + r(),
        ry = r() * 3,
        m = pad(Math.cos(a) * 0.15, -0.02, Math.sin(a) * 0.15, 0.15 + 0.03 * r(), (r() - 0.5) * 0.5, ry);
      for (let k = 0; k < 2; k++) {
        const t = (k ? 0.7 : -0.6) + (r() - 0.5) * 0.5,
          w = 0.15;
        V.set(Math.sin(t) * w, w * 1.1 + Math.cos(t) * w * 1.16, 0).applyMatrix4(m);
        if (V.y < 0.5) pad(V.x, V.y, V.z, 0.105 + 0.035 * r(), -t * 0.8, ry + (r() - 0.5) * 0.9);
        if (r() < 0.5 && !plain)
          b.add(new T.OctahedronGeometry(0.022, 0).scale(1, 1.6, 1).translate(V.x, V.y + 0.24, V.z), 0xa8324a);
      }
    }
    return b.done();
  };
  geo.prickly = [prickly(false), prickly(true)];

  /* ---------- red rock forms ---------- */
  const K = (r, s = 0, c = 0) => [r, s, c];
  /* turns a grid of points into a mesh with soft normals; f(i,j) gives [x,y,z], c(i,j,x,y,z) gives colour */
  const grid = (ni, nj, f, c, wrap, kk, flip) => {
    const p = [],
      cc = [],
      k = [],
      ix = [];
    for (let i = 0; i <= ni; i++)
      for (let j = 0; j <= nj; j++) {
        const q = f(wrap && i === ni ? 0 : i, j),
          e = c(i, j, q[0], q[1], q[2]);
        p.push(q[0], q[1], q[2]);
        cc.push(e[0], e[1], e[2]);
        const m = kk ? kk(i, j, q[1]) : K(1);
        k.push(m[0], m[1], m[2]);
      }
    for (let i = 0; i < ni; i++)
      for (let j = 0; j < nj; j++) {
        const a = i * (nj + 1) + j,
          b = a + 1,
          d = a + nj + 1;
        flip ? ix.push(a, d, b, b, d, d + 1) : ix.push(a, b, d, b, d + 1, d);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(cc, 3));
    g.setAttribute('aK', new T.Float32BufferAttribute(k, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    if (wrap) {
      const n = g.attributes.normal;
      for (let j = 0; j <= nj; j++) {
        const a = j,
          b = ni * (nj + 1) + j,
          x = n.getX(a) + n.getX(b),
          y = n.getY(a) + n.getY(b),
          z = n.getZ(a) + n.getZ(b),
          l = Math.hypot(x, y, z) || 1;
        n.setXYZ(a, x / l, y / l, z / l);
        n.setXYZ(b, x / l, y / l, z / l);
      }
    }
    g.computeBoundingSphere();
    return g;
  };
  /* a butte: a skirt of broken rock cut by gullies, a cliff made of upright columns that stand out or have fallen away, a flat cap. w and l are half sizes of the cap */
  const butte = (w, l, h, o = {}) => {
    const s = o.seed || 1,
      tal = o.talus ?? 0.42,
      sk = o.skirt ?? 1.15,
      notch = o.notch || (() => 0),
      P = Math.PI * (3 * (w + l) - Math.sqrt((3 * w + l) * (w + 3 * l))),
      A = o.seg || clamp(Math.round(P / 4.4), 40, 230),
      r = rng(s * 977 + 5),
      sz = Math.min(w, l),
      n = Math.max(7, Math.round(P / clamp(sz * 0.3, 9, 26))),
      C = [];
    {
      let t = 0;
      const W = Array.from({ length: n }, () => 0.45 + 1.2 * r()),
        S = W.reduce((x, y) => x + y);
      for (const q of W) {
        C.push([
          t,
          t + q / S,
          (r() - 0.5) * 2,
          r() < 0.34 ? 0.55 + 0.4 * r() : 2,
          r() < 0.4 ? 0.25 + 0.4 * r() : 2,
          r()
        ]);
        t += q / S;
      }
    }
    const col = t => {
        let i = 0;
        while (i < n - 1 && C[i][1] <= t) i++;
        return C[i];
      },
      out = Math.min(5.5, sz * 0.085) / sz,
      low = Math.min(1, sz / 60);
    /* [how far out, how high]: the skirt steepens towards the cliff and has one hard ledge in it */
    const R = [];
    for (let j = 0; j <= 9; j++) {
      const t = j / 9;
      R.push([
        0,
        1.055 + sk * Math.pow(1 - t, 1.62),
        tal * (t < 0.72 ? t * 0.93 : t < 0.8 ? 0.67 + (t - 0.72) * 1.9 : 0.822 + (t - 0.8) * 0.89) - (j ? 0 : 0.06),
        t
      ]);
    }
    for (let j = 0; j <= 10; j++) {
      const t = j / 10;
      R.push([
        1,
        1.02 - 0.045 * t - 0.03 * ss(0.42, 0.5, t) - (j === 10 ? 0.022 : 0),
        tal + (1 - tal) * Math.min(t, 0.985),
        t
      ]);
    }
    R.push([2, 0.84, 1.006, 0], [2, 0.5, 1.014, 0], [2, 0, 1.018, 0]);
    const [T1, T2, C1, C2] = (o.cols || [0x9c4628, 0xb9603a, 0xc2572f, 0xd27a48]).map(lin),
      KT = o.kt || K(0.82),
      PU = lin(0x8a5148);
    return grid(
      A,
      R.length - 1,
      (i, j) => {
        const f = i / A,
          a = f * TAU,
          ca = Math.cos(a),
          sa = Math.sin(a),
          e = Math.pow(Math.pow(Math.abs(ca), 2.7) + Math.pow(Math.abs(sa), 2.7), -1 / 2.7),
          [k, r0, y0, t] = R[j];
        let rr = r0,
          y = y0;
        const big = n2(ca * 1.5 + s * 5, sa * 1.5 + s) * 0.2 + n2(ca * 4.2 + s, sa * 4.2 + 9) * 0.1 * low;
        if (k === 1 || (k === 2 && r0 > 0.6)) {
          const c = col(f),
            q = Math.min(f - c[0], c[1] - f) * P,
            ed = Math.exp((-q * q) / 5);
          rr +=
            big +
            c[2] * out * (t > c[3] ? 0.2 : 1) -
            (t > c[3] ? out * 1.9 * (0.4 + 0.6 * c[5]) : 0) -
            (t < c[4] && c[4] < 1 ? out * 0.9 * c[5] : 0) -
            ed * out * 1.1;
          if (k === 2) rr = Math.min(rr, r0 + big);
          if (k === 1 && t > 0.9) y -= (c[5] * 0.045 + 0.02 * ed) * (1 - tal);
        } else if (k === 0) {
          const g = Math.abs(n1(f * n * 0.9 + s * 3)) + 0.5 * Math.abs(n1(f * n * 2.3 + s)),
            m = Math.sin(Math.PI * Math.min(1, t * 1.05));
          rr += big * (0.4 + 0.6 * t) + (g - 0.5) * sk * 0.16 * m + n2(f * n * 1.7, t * 4 + s) * 0.03 * m;
          y += (g - 0.5) * -0.035 * m * tal;
        }
        const q = e * rr,
          x = ca * q * w,
          z = sa * q * l,
          top = k ? 1 + 0.035 * n2((x / w) * 2 + s, (z / l) * 2) - notch(x / w, z / l) : 1;
        return [x, y * h * top, z];
      },
      (i, j) => {
        const [k, , y, t] = R[j],
          n = 0.5 + 0.5 * n2(i * 0.23 + s, j * 0.9),
          c =
            k === 0
              ? mixc(mixc(T1, T2, n), PU, o.cols ? 0 : 0.55 * ss(0.25, 0.5, t) * ss(0.9, 0.6, t))
              : k === 1
                ? mixc(C1, C2, n)
                : mixc(C2, T2, 0.4);
        return o.bare ? mixc(c, k ? lin(0xc8673c) : lin(0xb5623a), o.bare(Math.sin((i / A) * TAU))) : c;
      },
      true,
      (i, j) => (R[j][0] === 0 ? (o.bare ? mixc(KT, K(0.82), o.bare(Math.sin((i / A) * TAU))) : KT) : K(1))
    );
  };
  /* a free-standing or road-crossing arch: a ring of rock swept from foot to foot */
  const arch = (inW, inH, th, dp, o = {}) => {
    const A = 40,
      B = 12,
      s = o.seed || 1,
      C1 = lin(0xc65f33),
      C2 = lin(0xe08a52);
    return grid(
      A,
      B,
      (i, j) => {
        const a = -0.1 + ((Math.PI + 0.2) * i) / A,
          ca = Math.cos(a),
          sa = Math.sin(a),
          w = (j / B) * TAU,
          foot = Math.pow(Math.abs(ca), 3),
          t =
            (th * (1 + (o.foot || 0.8) * foot) + (o.top || 0) * Math.pow(Math.max(0, sa), 2)) *
            (1 + 0.22 * n2(i * 0.33 + s, 2)),
          d = dp * (1 + 0.5 * foot) * (1 + 0.2 * n2(i * 0.28 + 7, s));
        const cw = Math.cos(w),
          sw = Math.sin(w),
          sq = Math.pow(Math.pow(Math.abs(cw), 4) + Math.pow(Math.abs(sw), 4), -0.25),
          n = 1 + (o.rough ?? 0.11) * n2(i * 0.37 + s, j * 0.6),
          rad = t * 0.5 * cw * sq * n,
          z = d * 0.5 * sw * sq * n;
        const bx = inW / 2 + t / 2 + rad,
          by = inH + t / 2 + rad;
        return [ca * bx, Math.max(-6, sa * by) + (sa < 0 ? sa * 30 : 0), z];
      },
      (i, j) => mixc(C1, C2, 0.5 + 0.5 * n2(i * 0.4, j * 0.5 + s)),
      false,
      () => K(1),
      true
    );
  };
  /* hoodoos: knobbly pillars with a hard cap; colour comes from height so neighbours line up */
  const hoodoo = (s, A, N, fine) => {
    const C = [lin(0xd86f3c), lin(0xf0a878), lin(0xf6dcc0)];
    return grid(
      A,
      N,
      (i, j) => {
        const y = j / N,
          a = (i / A) * TAU,
          ca = Math.cos(a),
          sa = Math.sin(a),
          band = 0.5 + 0.5 * n1(y * 7.5 + s * 9);
        let r =
          (0.3 - 0.17 * Math.pow(y, 0.8)) * (0.62 + 0.62 * band) * (y > 0.96 ? 0.35 : 1) +
          (y > 0.8 && y < 0.95 ? 0.035 : 0);
        if (fine) {
          const lg = n1(y * 21 + s * 5);
          r *=
            1 +
            0.1 * ss(-0.2, 0.5, lg) -
            0.05 +
            0.07 * n2(ca * 3.1 + s * 2, sa * 3.1 + y * 14) +
            0.04 * n2(ca * 7 + s, sa * 7 + y * 26);
        }
        const q = r * (1 + 0.3 * n2(ca * 1.3 + s, sa * 1.3 + y * 5)) * (j === N ? 0 : 1);
        return [ca * q, y - 0.06, sa * q * (s === 3 ? 1.7 : 1)];
      },
      (i, j) => {
        const y = (j / N) * 15,
          b = 0.5 + 0.5 * n1(y * 0.55 + s * 3);
        return mixc(mixc(C[0], C[1], b), C[2], ss(0.62, 0.9, b) * 0.8 + ss(0.72, 1, j / N) * 0.35);
      },
      true,
      () => K(1)
    );
  };
  geo.hoodoo = [0, 1, 2, 3].map(s => [hoodoo(s, 14, 26, true), hoodoo(s, 6, 9)]);
  /* the same pillars for places nobody gets close to */

  /* ---------- materials ---------- */
  const SWAY = `#ifdef USE_INSTANCING
 { vec2 wo=(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xz; float ph=wo.x*.21+wo.y*.13; float q=transformed.y*transformed.y; float w=sin(uTime*1.25+ph)*.018+sin(uTime*2.9+ph*2.1)*.007; transformed.x+=w*q; transformed.z+=w*.6*q; }
#endif`;
  const grassy = RT.lit('grassy', {
    ro: 0.55,
    sp: 0.7,
    vpars: 'uniform float uTime;',
    vmain: SWAY.replace('.018', '.11').replace('.007', '.05'),
    side: T.DoubleSide,
    fnormal: 'normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);',
    fend: `{ float bk=pow(max(dot(normalize(vFogW),uSun),0.),2.); outgoingLight+=diffuseColor.rgb*uGlow*bk*1.2; }`
  });
  const stiff = RT.lit('stiff', {
    ro: 0.6,
    fcolor: `{ vec3 wq=vFogW+cameraPosition; diffuseColor.rgb*=.78+.46*texture2D(uNoise,vec2(wq.x+wq.z,wq.y)*.23).b; }`
  });
  /* built things: aK.x is how much the vertex lights up after dark; aK.z is what it is made of: 1 upright boards, 2 lapped siding, 3 ribbed metal, 4 plaster, 5 cut stone */
  const built = RT.lit('built', {
    uniforms: RT.stuffU,
    vpars: 'attribute vec3 aK; varying vec3 vK,vP,vQ;',
    vmain: 'vK=aK; vP=position; vQ=normal;',
    fpars: 'varying vec3 vK,vP,vQ;' + RT.STUFF,
    fcolor: `gRo=.62; { vec3 wq=vFogW+cameraPosition; diffuseColor.rgb*=.88+.24*texture2D(uNoise,vec2(wq.x+wq.z,wq.y)*.17).r;
  if(vK.z>.5){ vec2 q=rtFlat(vP,vQ); vec3 c=diffuseColor.rgb; float lum=dot(c,vec3(.3,.6,.1)); vec4 m;
    if(vK.z<1.5){ m=rtLay(7.,q/2.,1.,c); gRo=m.x; }
    /* boards lying down, each lapped over the one below, under old paint */
    else if(vK.z<2.5){ m=rtLay(7.,vec2(q.y*.46,q.x*.5),.6,c); float f=fract(q.y*4.6); c=mix(diffuseColor.rgb*(.72+.28*m.z),c,.35)*(1.-.42*smoothstep(.80,1.,f)*smoothstep(170.,40.,length(vFogW))); gRo=mix(.55,m.x,.5); }
    else if(vK.z<3.5){ m=rtLay(8.,vP.xz/2.,1.,c); float b=vP.z*2.7,f=abs(fract(b)-.5); c*=mix(1.,.80+.42*smoothstep(.36,.47,f),smoothstep(170.,40.,length(vFogW))); gRo=m.x; gMt=m.y*.85; gBn+=0.; }
    else if(vK.z<4.5){ m=rtLay(9.,q/3.,1.,c); c*=.76+.24*smoothstep(-.2,1.3,vP.y); gRo=m.x; }
    else { m=rtLay(10.,q/2.4,1.,c); gRo=m.x; }
    diffuseColor.rgb=c; } }`,
    fnormal: 'normal=normalize(normal+gBn);',
    /* lit windows, bulbs and pump globes: k over 1 is a lamp that shows by day too */
    fend: 'outgoingLight+=diffuseColor.rgb*diffuseColor.rgb*vK.x*2.6*(vK.y+(1.-vK.y)*smoothstep(.05,.6,uNight))+diffuseColor.rgb*vK.x*.35*smoothstep(.05,.6,uNight);',
    side: T.DoubleSide
  });
  const rockI = RT.lit('rockI', GROUND);
  /* prickly pear skin: rows of small spiny dots */
  const pads = RT.lit('pads', {
    ro: 0.46,
    vpars: 'varying vec3 vP0;',
    vmain: 'vP0=position;',
    fpars: 'varying vec3 vP0;',
    fcolor: `{ vec2 q=vec2(vP0.x+vP0.z*.7,vP0.y)*24.; q.x+=.5*mod(floor(q.y),2.); float w=max(fwidth(q.x),fwidth(q.y)); diffuseColor.rgb*=.84+.32*texture2D(uNoise,q*.02).b; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.74,.50),(1.-smoothstep(.10,.20+w,length(fract(q)-.5)))*(1.-smoothstep(.3,.9,w))*.75); }`
  });
  /* saguaro skin: deep pleats all round, a line of pale spines along each ridge */
  const pleat = RT.lit('pleat', {
    ro: 0.5,
    vpars: 'varying vec3 vN0;',
    vmain: 'vN0=normal;',
    fpars: 'varying vec3 vN0;',
    fcolor: `{ vec3 wq=vFogW+cameraPosition; float a=atan(vN0.z,vN0.x)*2.5465,f=abs(fract(a)-.5)*2.,k=(1.-smoothstep(.22,.75,min(fwidth(a),fwidth(fract(a+.5)))))*smoothstep(.95,.6,abs(vN0.y)); diffuseColor.rgb*=(.80+.40*texture2D(uNoise,vec2(wq.x+wq.z,wq.y)*.23).b)*mix(1.,mix(1.22,.50,smoothstep(.15,1.,f)),k);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.70,.50),(1.-smoothstep(.05,.20,f))*k*(.30+.45*step(.45,fract(wq.y*7.+floor(a)*.37)))); }`
  });
  /* spines catch the light all round the edge, most of all with the sun behind them */
  const furry = RT.lit('furry', {
    fcolor: `{ vec3 wq=vFogW+cameraPosition; diffuseColor.rgb*=.70+.60*texture2D(uNoise,vec2(wq.x+wq.z,wq.y)*.9).b; }`,
    fnormal:
      'float fz=pow(max(1.-abs(dot(normal,normalize(vViewPosition))),0.),1.5); diffuseColor.rgb=mix(diffuseColor.rgb*.82,vec3(.90,.83,.55),fz*.85);',
    fend: '{ float bk=pow(max(dot(normalize(vFogW),uSun),0.),2.); outgoingLight+=vec3(.95,.85,.55)*uGlow*bk*fz*1.1; }'
  });
  /* loose stones carry the same painted rock, laid on from three sides */
  const stone = RT.lit('stone', {
    uniforms: GROUND.uniforms,
    vpars: 'varying float vPy;',
    vmain: 'vPy=position.y;',
    fpars: 'uniform highp sampler2DArray uKA,uKN; vec3 gN; varying float vPy;',
    fcolor: `{ vec3 wq=vFogW+cameraPosition,wn=inverseTransformDirection(normalize(vNormal),viewMatrix),w=abs(wn)+.02; w*=w; w*=w; w/=w.x+w.y+w.z; float red=step(.12,diffuseColor.r-diffuseColor.b),k=mix(3.,1.,red),s=mix(.040,.070,red);
  vec3 qa=vec3(vec2(wq.z,-wq.y)*s,k),qb=vec3(vec2(wq.x,wq.z)*s+.31,k),qc=vec3(vec2(wq.x,-wq.y)*s+.62,k); vec3 a=texture(uKN,qa).xyz,b=texture(uKN,qb).xyz,c=texture(uKN,qc).xyz; vec4 t=texture(uKA,qa)*w.x+texture(uKA,qb)*w.y+texture(uKA,qc)*w.z; gRo=t.a; float o=a.z*w.x+b.z*w.y+c.z*w.z; a.xy=a.xy*2.-1.; b.xy=b.xy*2.-1.; c.xy=c.xy*2.-1.; gN=vec3(b.x*w.y+c.x*w.z,a.y*w.x+c.y*w.z,a.x*w.x-b.y*w.y)*1.25;
  /* darker where it meets the ground, paler on top where sun and dust lie */
  gAo=o; diffuseColor.rgb*=t.rgb*2.*(.42+.80*o)*(.46+.54*smoothstep(-.14,.34,vPy+wn.y*.10))*mix(.94,1.24,smoothstep(.25,.85,wn.y+gN.y*.4))*(.86+.28*texture2D(uNoise,wq.xz*.19+wq.y*.13).g); }`,
    fnormal: 'normal=normalize(normal+(viewMatrix*vec4(gN,0.)).xyz);'
  });
  RT.mats = { grassy, stiff, built, rockI, stone };

  /* ---------- stones, cacti, posts and poles ---------- */
  /* cap: how many one piece of ground may have. near: from here on it is the plainer model, and then the plainest. gone: past this it is not drawn. most: how many can be in sight at once */
  const SP = {
    rock: { cap: 70, mat: stone, near: [34], gone: 640, vary: 3, cast: 1, most: 260 },
    saguaro: { cap: 26, mat: pleat, near: [40, 170], gone: 1700, vary: 4, cast: 1, most: 420 },
    ocotillo: { cap: 26, mat: stiff, near: [30], gone: 620, cast: 1, most: 110 },
    cholla: { cap: 44, mat: furry, near: [24], gone: 380, cast: 1, most: 170 },
    prickly: { cap: 44, mat: pads, near: [20], gone: 260, most: 130 },
    yucca: { cap: 60, mat: grassy, near: [20], gone: 330, most: 240 },
    hoodoo: { cap: 70, mat: rockI, near: [70], gone: 2800, vary: 4, cast: 1, most: 260 },
    post: { cap: 60, mat: built, gone: 470, cast: 1, most: 380, tall: 1 },
    rail: { cap: 26, mat: built, gone: 800, cast: 1, most: 220, tall: 1 },
    pole: { cap: 4, mat: built, gone: 2100, cast: 1, most: 90, tall: 1 },
    refl: { cap: 12, mat: built, gone: 420, most: 90, tall: 1 },
    grass: { cap: 1500, patch: 1, vary: 3 },
    flower: { cap: 190, patch: 1, vary: 4 }
  };
  {
    const wood = 0x8d7b66;
    geo.post = [new Build().add(cyl(0.05, 0.065, 1.25, 5).translate(0, -0.1, 0), wood).done(true)];
    geo.refl = [
      new Build()
        .add(box(0.09, 1.05, 0.03), 0xe9e6dc)
        .add(box(0.075, 0.12, 0.036, 0, 0.86, 0), 0xffb52e, { k: [0.9, 0, 0] })
        .done(true)
    ];
    const r = new Build(),
      S = 0x9aa0a4;
    for (const [y, z] of [
      [0.46, 0.02],
      [0.54, -0.05],
      [0.62, 0.02],
      [0.7, -0.05],
      [0.78, 0.02]
    ])
      r.add(box(0.05, 0.085, RS + 0.02, z, y, -RS / 2), y === 0.54 || y === 0.7 ? 0x7f858a : S);
    r.add(box(0.12, 0.9, 0.14, 0.1, -0.1, -RS / 2), 0x6b5a49);
    geo.rail = [r.done(true)];
    geo.pole = [
      new Build()
        .add(cyl(0.11, 0.16, 9.4, 7).translate(0, -0.4, 0), 0x6f5b49)
        .add(box(2.6, 0.13, 0.11, 0, 8.25, 0), 0x65523f)
        .add(box(0.09, 0.17, 0.09, -1.15, 8.4, 0), 0x4d6a72)
        .add(box(0.09, 0.17, 0.09, 1.15, 8.4, 0), 0x4d6a72)
        .add(box(0.09, 0.17, 0.09, 0, 9.0, 0), 0x4d6a72)
        .done(true)
    ];
  }
  /* grass and flowers are cut from the painted picture once it has arrived. The second version of the grass is for farther off and has two leaves out of three */
  RT.readyTufts = () => {
    geo.grass = ['grass0', 'grass1', 'grass2'].map(k => {
      const g = RT.tuftGeo(k, 4, 1.15),
        o = new T.BufferGeometry();
      for (const a in g.attributes) o.setAttribute(a, g.attributes[a]);
      o.setIndex(new T.BufferAttribute(g.index.array.slice(0, g.index.count / 1.5), 1));
      return [g, o];
    });
    geo.flower = ['paint', 'lupine', 'daisy', 'aster'].map(k => [RT.tuftGeo(k, 9, 1.7, 1.15, 0.72, 2)]);
    SP.grass.mat = SP.flower.mat = RT.forest.tuftMat;
  };
  const pools = {};
  const variants = k => {
    const g = geo[k];
    return SP[k].vary ? g.map(q => (Array.isArray(q) ? q : [q])) : [g];
  };
  const many = (g, mat, n) => {
    const m = new T.InstancedMesh(g, mat, n);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3).setUsage(T.DynamicDrawUsage);
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    m.renderOrder = -3; /* before the ground behind it (seen.js) */
    return m;
  };
  /* what stands on one piece of ground: for grass a mesh of its own, for the rest just a list */
  const take = (k, v = 0) => {
    const p = pools[k + v] || (pools[k + v] = []),
      s = SP[k];
    let o = p.pop();
    if (!o) {
      o = { k, v };
      if (s.patch) {
        const [a, b] = variants(k)[v];
        o.hi = RT.unseen(many(a, s.mat, s.cap));
        if (b) {
          o.lo = RT.unseen(new T.InstancedMesh(b, s.mat, s.cap));
          o.lo.instanceMatrix = o.hi.instanceMatrix;
          o.lo.instanceColor = o.hi.instanceColor;
          o.lo.matrixAutoUpdate = false;
          o.lo.receiveShadow = true;
          o.lo.renderOrder = -3;
        }
        o.M = o.hi.instanceMatrix.array;
        o.C = o.hi.instanceColor.array;
      } else {
        o.M = new Float32Array(s.cap * 16);
        o.C = new Float32Array(s.cap * 3).fill(1);
      }
    }
    o.n = 0;
    return o;
  };
  const give = o => {
    pools[o.k + o.v].push(o);
  };
  const MX = new Float32Array(16);
  const put = (o, x, y, z, sx, sy, sz, ry, r = 1, g = 1, b = 1, lx = 0, lz = 0) => {
    if (o.n >= SP[o.k].cap) return;
    const c = Math.cos(ry),
      s = Math.sin(ry);
    MX[0] = c * sx;
    MX[1] = lx * sx;
    MX[2] = -s * sx;
    MX[4] = lx * -sy * 0.6;
    MX[5] = sy;
    MX[6] = lz * -sy * 0.6;
    MX[8] = s * sz;
    MX[9] = lz * sz;
    MX[10] = c * sz;
    MX[12] = x;
    MX[13] = y;
    MX[14] = z;
    MX[15] = 1;
    o.M.set(MX, o.n * 16);
    const q = o.C,
      i = o.n * 3;
    q[i] = r;
    q[i + 1] = g;
    q[i + 2] = b;
    o.n++;
  };

  /* wires between the poles: every piece keeps its own points, and all of those near enough are drawn together */
  const WIRES = 1050,
    WP = 3 * 3 * 8 * 2,
    wires = (() => {
      const g = new T.BufferGeometry(),
        m = new T.LineBasicMaterial({ color: 0x2a2523, transparent: true, opacity: 0.62 });
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(WP * 3 * 13), 3).setUsage(T.DynamicDrawUsage));
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <opaque_fragment>',
          `diffuseColor.a*=1.-smoothstep(${WIRES - 450}.,${WIRES - 50}.,length(vFogW));\n#include <opaque_fragment>`
        );
      };
      m.customProgramCacheKey = () => 'wire';
      const o = new T.LineSegments(g, m);
      o.frustumCulled = false;
      o.matrixAutoUpdate = false;
      return o;
    })();

  const b0 = {},
    W = [0, 0, 0, 0, 0, 0, 0],
    Z = [0, 0, 0, 0, 0, 0, 0];
  const rockTint = [
    [0.6, 0.58, 0.56],
    [0.56, 0.5, 0.47],
    [0.66, 0.33, 0.2],
    [0.8, 0.47, 0.3],
    [0.78, 0.5, 0.33],
    [0.66, 0.3, 0.17],
    [0.6, 0.46, 0.35]
  ];
  /* open ground around buildings, pull-outs and grazing animals: trip metres, metres right, how far */
  const OPEN = [
    [930, -58, 34],
    [1080, -46, 9],
    [3480, 34, 44],
    [3700, -40, 34],
    [5320, -30, 20],
    [20180, 33, 26],
    [20860, -54, 34],
    [22050, 42, 32],
    [26760, 34, 34]
  ];
  const clearOf = (d, u) => {
    const p = RT.pull(d);
    if (u > 0 && p > 0 && u < 26) return false;
    const q = mod(d, LOOP);
    for (const o of OPEN) {
      const a = q - o[0];
      if (a < o[2] && a > -o[2]) {
        const b = u - o[1];
        if (a * a + b * b < o[2] * o[2]) return false;
      }
    }
    return RT.railClear(d, u);
  };
  /* hillside woods: each tree asks the recorded land whether trees grow there, and whether that one is gold */
  const cv0 = [0, 0, 0],
    sh0 = [0, 0, 0];
  const hills = function* (c, r, d0, x0) {
    const F = RT.forest;
    F.rest();
    if (!RT.LAND.cover) return;
    const m0 = mod(d0, LOOP),
      n = m0 > 27800 || m0 < 8900 ? 6200 : 2600;
    for (let i = 0; i < n; i++) {
      if (i % 90 === 89) yield;
      const d = d0 + r() * CL,
        s = r() < 0.5 ? -1 : 1,
        e = RT.LAND.edge(d, s) - 50,
        u = e + (760 - Math.min(e, 500)) * Math.pow(r(), 1.45);
      RT.landCover(d, u * s, cv0);
      const f = (cv0[0] / 255) * 1.22 - 0.1;
      if (r() > f) continue;
      RT.landShade(d, u * s, sh0);
      const gold = r() < (cv0[2] / 255) * 1.16 - 0.08,
        w = RT.lat(u, 1 / Math.cos(roadT(d)), (RT.smoothX(d) - roadX(d)) * s),
        y = c.height(d, s > 0 ? 1 : 0, w),
        j = 0.86 + 0.28 * r(),
        v = r(),
        dry = m0 > 8900 && m0 < 23600;
      let k, h;
      if (gold) {
        k = v < 0.34 ? 0 : v < 0.58 ? 1 : v < 0.87 ? 2 : 3;
        h = 8.5 + 7 * r();
      } else if (dry) {
        if (v < 0.45) {
          k = 7 + (v < 0.22 ? 0 : 1);
          h = 7 + 8 * r();
        } else {
          k = v < 0.72 ? 12 : 13;
          h = 2.6 + 2.6 * r();
        }
      } else {
        k = v < 0.42 ? 4 : v < 0.72 ? 5 : 6;
        h = 9 + 12 * r() * r() + 3 * r();
      }
      F.add(k, roadX(d) + s * w - x0, y - h * 0.02, d0 - d, h, j, j, j, sh0);
    }
  };
  const plant = function* (c, near) {
    const r = rng(c.i * 7919 + (near ? 31 : 7)),
      d0 = c.d0,
      x0 = c.x0,
      list = near ? c.near : c.live,
      got = {},
      m0 = mod(d0, LOOP);
    biome(d0 + CL / 2, b0);
    W.fill(0);
    W[b0.a] += 1 - b0.t;
    W[b0.b] += b0.t;
    /* Z is for trees and cacti: one country's stop before the next one's begin, so no saguaro stands among aspens */
    for (let k = 0; k < 7; k++) Z[k] = W[k];
    if (b0.t > 0 && b0.b !== 1) {
      Z[b0.a] = Math.max(0, 1 - 2 * b0.t);
      Z[b0.b] = Math.max(0, 2 * b0.t - 1);
    }
    const G = (k, v = 0) => {
      const q = k + v;
      if (!got[q]) {
        got[q] = take(k, v);
        list.push(got[q]);
      }
      return got[q];
    };
    const spot = (u0, u1, pw, side) => {
      const d = d0 + r() * CL,
        s = side ?? (r() < 0.5 ? -1 : 1),
        u = u0 + (u1 - u0) * Math.pow(r(), pw),
        w = RT.lat(u, 1 / Math.cos(roadT(d)), (RT.smoothX(d) - roadX(d)) * s);
      return { d, s, u, x: roadX(d) + s * w, y: c.height(d, s > 0 ? 1 : 0, w), w };
    };
    const slope = p => {
      const a = c.height(p.d, p.s > 0 ? 1 : 0, p.w + 4),
        b = c.height(p.d, p.s > 0 ? 1 : 0, Math.max(5, p.w - 4));
      return Math.abs(a - b) / 8;
    };
    const m = d => mod(d, LOOP);
    const wet = p => p.s > 0 && m(p.d) > 2380 && m(p.d) < 3120 && RT.lakeE(p.d, p.u) < 1.22;
    if (near) {
      // grass and flowers only close to the car
      if (!RT.forest.ready) return;
      const gr = [2300, 1300, 620, 560, 300, 620, 520],
        own = [
          [0.2, 0.185, 0.046],
          [0.34, 0.265, 0.11],
          [0.235, 0.19, 0.066]
        ],
        gc = [0, 0, 0],
        sort = [
          [0.86, 0.12],
          [0.55, 0.45],
          [0.1, 0.7],
          [0.15, 0.7],
          [0.05, 0.45],
          [0.08, 0.55],
          [0.05, 0.5]
        ],
        tint = [
          [1, 1, 0.95],
          [1.02, 0.95, 0.85],
          [1.02, 0.92, 0.8],
          [1, 0.95, 0.84],
          [1.05, 0.98, 0.85],
          [1.04, 0.92, 0.78],
          [1, 0.96, 0.82]
        ];
      for (let k = 0; k < 7; k++)
        for (let i = 0, n = gr[k] * W[k]; i < n; i++) {
          if (i % 110 === 109) yield;
          const p = spot(5.7, 44, 1.9);
          if (!clearOf(p.d, p.s * p.u) || wet(p)) continue;
          const f = n2(p.d / 23 + 3, p.u / 11 + p.s * 5);
          if (f < -0.28 + (k > 1 ? 0.12 : 0) && r() < 0.8) continue;
          const h = (0.3 + 0.36 * r() + 0.16 * f) * (p.u < 8 ? 0.72 : 1),
            t = tint[k],
            j = 0.84 + 0.32 * r(),
            q = r(),
            v = q < sort[k][0] ? 0 : q < sort[k][0] + sort[k][1] ? 1 : 2;
          c.shade(p.d, p.s > 0 ? 1 : 0, p.u, gc);
          const m = k < 2 ? 0.8 : 0.35,
            e = i => t[i] * j * lerp(1, clamp(gc[i] / own[v][i], 0.4, 1.8) * 1.04, m);
          put(G('grass', v), p.x - x0, p.y - 0.03, d0 - p.d, h * 1.35, h, h * 1.35, r() * 6, e(0), e(1), e(2));
        }
      const fl = [170, 130, 16, 12, 0, 10, 50];
      for (let k = 0; k < 7; k++)
        for (let i = 0, n = fl[k] * W[k]; i < n; i++) {
          const p = spot(6.2, 40, 1.5);
          if (!clearOf(p.d, p.s * p.u) || wet(p)) continue;
          const f = n2(p.d / 19, p.u / 12 + p.s * 9);
          if (f < -0.02) continue;
          const v = k === 6 ? 2 : k === 2 || k === 3 ? 0 : Math.floor(mod(f * 9 + r() * 0.9, 4)),
            h = 0.42 + 0.22 * r(),
            j = 0.82 + 0.2 * r();
          put(G('flower', v), p.x - x0, p.y - 0.02, d0 - p.d, h, h, h, r() * 6, j, j, j);
        }
    } else {
      const bysign = (p, w) => p.s > 0 && p.u < w && RT.SIGNS.some(q => m(p.d) > q - 80 && m(p.d) < q + 10);
      const FO = RT.forest;
      FO.begin();
      const KN = {
        aspen: [0, 0.34, 1, 0.58, 2, 0.87, 3, 1],
        spruce: [4, 0.42, 5, 0.72, 6, 1],
        pine: [7, 0.5, 8, 1],
        snag: [9, 1],
        cotton: [10, 0.55, 11, 1],
        juniper: [12, 0.5, 13, 1],
        palo: [14, 0.5, 15, 1],
        sage: [16, 0.5, 17, 1],
        brush: [18, 1]
      };
      const tree = (k, p, h, t) => {
        const j = 0.86 + 0.28 * r(),
          v = r();
        if (h > 1.8 && (bysign(p, h > 5 ? 24 : 15) || !RT.railOpen(p.d, p.s * p.u))) return;
        if (k === 'ocotillo' || k === 'cholla' || k === 'prickly' || k === 'yucca') {
          const w = k === 'yucca' ? 1.15 : k === 'prickly' ? 1.25 : 1;
          put(G(k), p.x - x0, p.y - h * 0.03, d0 - p.d, h * w, h, h * w, v * 6.28, j, j, j);
          return;
        }
        const q = KN[k];
        let e = 0;
        while (v > q[e + 1]) e += 2;
        FO.add(
          q[e],
          p.x - x0,
          p.y - h * 0.015,
          d0 - p.d,
          h,
          j * (t ? t[0] : 1),
          j * (t ? t[1] : 1),
          j * (t ? t[2] : 1)
        );
      };
      if (Z[0] + Z[1] > 0) {
        const al = W[1] > 0.5;
        const one = (p, near) => {
          const g = goldAt(p.x, -p.d),
            q = r();
          if (q < (near ? 0.4 + g * 0.55 : g * 0.94 + 0.02)) tree('aspen', p, 9 + 8.5 * r());
          else if (al && q > 0.985) tree('snag', p, 8 + 9 * r());
          else tree('spruce', p, (al ? 8 : 11) + 13 * r() * r() + 3 * r());
        };
        for (let i = 0, n = 900 * Z[0] + 700 * Z[1]; i < n; i++) {
          if (i % 80 === 79) yield;
          const p = spot(12, 230, 1.15);
          if (p.u > RT.LAND.edge(p.d, p.s) - 50 || wet(p) || !clearOf(p.d, p.s * p.u)) continue;
          if (al && r() > ss(186, 118, p.y + 16 * n2(p.d / 60, p.u / 60))) continue;
          if (!al && ss(0.24, 0.46, n2(p.d / 95 + 8, p.u / 80 + p.s * 4)) * ss(80, 220, p.u) > r()) continue;
          const near = p.u < 70 + (p.s > 0 && m(p.d) > 2300 && m(p.d) < 3200 ? 300 : 0);
          if (near && n2(p.d / 46 + 5, p.u / 34 + p.s * 8) < (al ? 0.16 : 0.1)) continue;
          if (slope(p) > 1.35) continue;
          one(p, near);
        }
        /* groves of aspen beside the road, and all around the lake */
        if (W[0] > 0.5)
          for (let i = 0; i < 150; i++) {
            const p = spot(11, 46, 1.2, m0 > 2200 && m0 < 3200 ? -1 : undefined);
            if (n2(p.d / 70 + 2, p.s * 4) > 0.08 && !wet(p) && clearOf(p.d, p.s * p.u)) tree('aspen', p, 8 + 7 * r());
          }
        if (m0 > 2200 && m0 < 3200 && W[0] > 0.5)
          for (let i = 0; i < 260; i++) {
            if (i % 90 === 89) yield;
            const p = spot(20, 420, 1, 1),
              e = RT.lakeE(p.d, p.u);
            if ((e > 1.25 && e < 1.9 && Math.abs(m(p.d) - 2650) > 26) || (e > 1.9 && e < 2.4)) {
              if (p.u < 40 && Math.abs(m(p.d) - 2690) < 90) continue;
              r() < 0.62 ? tree('aspen', p, 9 + 6 * r()) : tree('spruce', p, 12 + 9 * r());
            }
          }
      }
      yield;
      if (Z[2] > 0) {
        for (let i = 0; i < 90 * Z[2]; i++) {
          const p = spot(12, 150, 1, -1),
            rel = p.y - roadY(p.d);
          if ((rel < -3.6 && rel > -5.05) || (rel > -3.4 && rel < 2 && p.u > 60)) tree('cotton', p, 6 + 6 * r());
        }
        for (let i = 0; i < 90 * Z[2]; i++) {
          const p = spot(12, 420, 1.3);
          if (p.y - roadY(p.d) > -1 && slope(p) < 0.8) tree('juniper', p, 2 + 2.2 * r());
        }
        for (let i = 0; i < 60 * Z[2]; i++) {
          const p = spot(8, 70, 1.3);
          if (p.y - roadY(p.d) > -3 && clearOf(p.d, p.s * p.u)) tree('brush', p, 0.7 + 0.6 * r());
        }
      }
      if (Z[3] > 0) {
        const A = RT.bryceIn(d0 + CL / 2, 1) > 0.5;
        for (let i = 0; i < 420 * Z[3]; i++) {
          if (i % 90 === 89) yield;
          const p = spot(15, 1000, 1.5);
          if (!clearOf(p.d, p.s * p.u) || slope(p) > 0.7) continue;
          if (A && p.s > 0 && p.u > RT.rimOf(p.d) - 7) continue;
          if (n2(p.d / 60, p.u / 50 + p.s * 3) > -0.12)
            r() < 0.72 ? tree('pine', p, 9 + 10 * r()) : tree('juniper', p, 2.5 + 2 * r());
        }
        for (let i = 0; i < 46 * Z[3]; i++) {
          const p = spot(8, 60, 1.3);
          if (clearOf(p.d, p.s * p.u) && slope(p) < 0.7 && !(A && p.s > 0 && p.u > RT.rimOf(p.d) - 7))
            tree('brush', p, 0.6 + 0.6 * r());
        }
        /* the bowl at Bryce: hoodoos stand along the fins below the rim, then pines take over on the valley floor */
        if (A)
          for (let i = 0; i < 1500; i++) {
            if (i % 90 === 89) yield;
            const q = 150 + 620 * Math.pow(r(), 0.9),
              d = d0 + r() * CL,
              u = RT.rimOf(d) + RT.rimG(d) * q,
              z = r();
            if (u > 1000 || (q < 330 && z > 0.16 * ss(140, 330, q))) continue;
            const w = RT.lat(u, 1 / Math.cos(roadT(d)), RT.smoothX(d) - roadX(d)),
              y = c.height(d, 1, w);
            if (n2(d / 90, u / 90 + 5) + z * 0.5 < 0.02 || y > RT.baseY(d) - 58) continue;
            tree(r() < 0.8 ? 'pine' : 'juniper', { d, u, s: 1, w, x: roadX(d) + w, y }, 6 + 8 * r());
          }
        else if (m0 < 14700)
          for (let i = 0; i < 26 * Z[3]; i++) {
            const p = spot(16, 56, 1);
            if (Math.min(Math.abs(m(p.d) - TUNNELS[0]), Math.abs(m(p.d) - TUNNELS[1])) < 60) continue;
            const h = 6 + 15 * r() * r() + 3;
            put(
              G('hoodoo', Math.floor(r() * 4)),
              p.x - x0,
              p.y - 0.8,
              d0 - p.d,
              h * (0.6 + 0.3 * r()),
              h,
              h * (0.6 + 0.3 * r()),
              r() * 6,
              0.96,
              0.9,
              0.86
            );
          }
      }
      if (Z[4] > 0)
        for (let i = 0; i < 70 * Z[4]; i++) {
          const p = spot(12, 420, 1.3);
          if (clearOf(p.d, p.s * p.u) && !(p.s > 0 && RT.bendNear(p.d) && p.u > 30))
            r() < 0.55 ? tree('juniper', p, 1.8 + 1.8 * r()) : tree('brush', p, 0.6 + 0.5 * r());
        }
      if (Z[6] > 0) {
        const den = Math.abs(m0 - 25700) < 420 ? 1.7 : 1;
        for (let i = 0; i < 60 * Z[6] * den; i++) {
          const p = spot(9.5, 260, 1.35);
          if (!clearOf(p.d, p.s * p.u)) continue;
          const v = Math.floor(r() * 4),
            h = v === 2 ? 2 + 3 * r() : 5.4 + 4.6 * r(),
            j = 0.85 + 0.3 * r(),
            a = r() * 6;
          if (bysign(p, 15) || !RT.railOpen(p.d, p.s * p.u)) continue;
          put(
            G('saguaro', v),
            p.x - x0,
            p.y - 0.1,
            d0 - p.d,
            h * (v === 2 ? 1.15 : 1),
            h,
            h * (v === 2 ? 1.15 : 1),
            a,
            j,
            j,
            j
          );
        }
        for (let i = 0; i < 24 * Z[6]; i++) {
          const p = spot(9, 150, 1.3);
          if (clearOf(p.d, p.s * p.u)) tree('ocotillo', p, 2.6 + 1.9 * r());
        }
        for (let i = 0; i < 110 * Z[6]; i++) {
          const p = spot(12, 620, 1.35);
          if (clearOf(p.d, p.s * p.u)) tree('palo', p, 3 + 2.6 * r());
        }
        for (let i = 0; i < 54 * Z[6]; i++) {
          const p = spot(7.5, 110, 1.4);
          if (clearOf(p.d, p.s * p.u)) tree('cholla', p, 1.1 + 0.9 * r());
        }
        for (let i = 0; i < 40 * Z[6]; i++) {
          const p = spot(7.2, 80, 1.3);
          if (clearOf(p.d, p.s * p.u)) tree('prickly', p, 0.8 + 0.7 * r());
        }
      }
      yield;
      const sg = [0, 40, 260, 230, 260, 460, 240],
        st = [
          [1, 1, 1],
          [0.95, 0.92, 0.8],
          [1, 1, 0.95],
          [0.95, 0.98, 0.88],
          [1, 1, 0.95],
          [1.02, 0.98, 0.86],
          [0.95, 0.95, 0.78]
        ];
      for (let k = 0; k < 7; k++)
        for (let i = 0, n = sg[k] * W[k]; i < n; i++) {
          if (i % 90 === 89) yield;
          const p = spot(7.6, 330, 1.6);
          if (
            !clearOf(p.d, p.s * p.u) ||
            (p.y - roadY(p.d) < -4 && k === 2) ||
            (k === 3 && RT.bryceIn(p.d, p.s) > 0.5 && p.u > RT.rimOf(p.d) - 5) ||
            (k === 4 && p.s > 0 && RT.bendNear(p.d) && p.u > 34) ||
            (k > 1 && k < 4 && slope(p) > 0.75)
          )
            continue;
          tree('sage', p, 0.5 + 0.75 * r(), st[k]);
        }
      for (let i = 0, n = 48 * Z[4] + 42 * Z[5] + 20 * Z[6] + 26 * Z[2]; i < n; i++) {
        const p = spot(7.4, 70, 1.4);
        if (clearOf(p.d, p.s * p.u) && p.y - roadY(p.d) > -3) tree('yucca', p, 0.7 + 0.6 * r());
      }
      const rk = [12, 46, 54, 34, 20, 16, 34];
      for (let k = 0; k < 7; k++)
        for (let i = 0, n = rk[k] * W[k]; i < n; i++) {
          const p = spot(7.8, 150, 1.5);
          if (!clearOf(p.d, p.s * p.u) || wet(p) || (k === 4 && p.s > 0 && RT.bendNear(p.d) && p.u > 34)) continue;
          const z = (0.35 + 2.6 * Math.pow(r(), 4)) * (p.u < 10 ? 0.6 : 1) * (k === 2 ? 1.5 : 1),
            t = rockTint[k],
            j = 0.8 + 0.4 * r();
          put(
            G('rock', Math.floor(r() * 3)),
            p.x - x0,
            p.y - z * 0.12,
            d0 - p.d,
            z * (1 + r()),
            z * (0.8 + 0.6 * r()),
            z * (1 + r()),
            r() * 6,
            t[0] * j,
            t[1] * j,
            t[2] * j
          );
        }
      yield;
      /* roadside furniture that repeats */
      const side = (d, u) => {
        const s = u < 0 ? -1 : 1,
          w = RT.lat(Math.abs(u), 1 / Math.cos(roadT(d)), 0);
        return [
          roadX(d) + s * w - x0,
          Math.abs(u) < 6 ? roadY(d) - roadBank(d) * u : c.height(d, u > 0 ? 1 : 0, w),
          d0 - d
        ];
      };
      for (let k = 0; k < RT.R; k++) {
        const d = d0 + k * RS;
        biome(d, b0);
        const kd = b0.t > 0.5 ? b0.b : b0.a,
          md = m(d),
          th = roadT(d + RS / 2);
        if (kd === 5 || (kd === 0 && md > 500 && md < 1900))
          for (const s of [-1, 1]) {
            const rl = RT.railAt(d);
            if (rl && s * rl.u > 0 && Math.abs(rl.u) < 60) continue;
            const q = side(d, s * 15);
            put(G('post'), q[0], q[1], q[2], 1 + r() * 0.3, 1 + r() * 0.12, 1, r() * 6);
          }
        if (kd === 1 && RT.dropSide(d, 1) > 0.7 && n1(d / 190 + 3) > -0.1 && RT.pull(d) === 0) {
          const e = Math.atan((roadY(d + RS) - roadY(d)) / RS),
            q = side(d, 5.45),
            o = G('rail'),
            a = q[1] - 0.1;
          if (o.n < SP.rail.cap) {
            const X1 = side(d + RS, 5.45),
              dx = X1[0] - q[0],
              dy = roadY(d + RS) - roadY(d),
              dz = X1[2] - q[2],
              L = Math.hypot(dx, dy, dz),
              M = o.M,
              i = o.n * 16,
              sc = L / RS;
            const zx = -dx / L,
              zy = -dy / L,
              zz = -dz / L,
              xl = Math.hypot(zz, zx),
              xx = zz / xl,
              xz = -zx / xl;
            M.set(
              [
                xx,
                0,
                xz,
                0,
                0,
                1,
                0,
                0,
                zx * sc,
                zy * sc,
                zz * sc,
                0,
                q[0],
                roadY(d) - roadBank(d) * 5.45 - 0.08,
                q[2],
                1
              ],
              i
            );
            o.n++;
          }
        } else if ((kd === 1 || kd === 3) && k % 5 === 0)
          for (const s of [-1, 1])
            if (RT.pull(d) === 0 || s < 0) {
              const q = side(d, s * 5.4);
              put(G('refl'), q[0], q[1] - 0.1, q[2], 1, 1, 1, -th + (s > 0 ? 0 : 0));
            }
      }
      /* telephone poles with sagging wires */
      if (W[4] + W[5] + W[6] > 0.5) {
        const n = 3,
          gap = CL / n,
          at = k => {
            const d = d0 + k * gap,
              rl = RT.railAt(d),
              q = side(Math.min(d, d0 + CL - 0.01), rl && rl.u < 0 && rl.u > -24 ? -25.5 : -19);
            return [q[0], q[1], q[2], roadT(d)];
          };
        const P = c.wire || (c.wire = new Float32Array(WP * 3));
        let v = 0;
        const ps = [0, 1, 2, 3].map(at);
        for (let k = 0; k < 3; k++) {
          put(G('pole'), ps[k][0], ps[k][1], ps[k][2], 1, 1, 1, -ps[k][3]);
          for (const [ox, oy] of [
            [-1.15, 8.55],
            [1.15, 8.55],
            [0, 9.15]
          ]) {
            const a = ps[k],
              b = ps[k + 1],
              pa = [a[0] + Math.cos(a[3]) * ox, a[1] + oy, a[2] + Math.sin(a[3]) * ox],
              pb = [b[0] + Math.cos(b[3]) * ox, b[1] + oy, b[2] + Math.sin(b[3]) * ox];
            let q = pa;
            for (let e = 1; e <= 8; e++) {
              const t = e / 8,
                z = [lerp(pa[0], pb[0], t), lerp(pa[1], pb[1], t) - 4 * 0.75 * t * (1 - t), lerp(pa[2], pb[2], t)];
              P.set(q, v);
              P.set(z, v + 3);
              v += 6;
              q = z;
            }
          }
        }
        c.wired = true;
      }
    }
    if (!near) {
      yield* hills(c, r, d0, x0);
      RT.forest.finish(c);
    } else
      for (const o of list) {
        o.hi.instanceMatrix.needsUpdate = true;
        o.hi.instanceColor.needsUpdate = true;
        for (const m of [o.hi, o.lo])
          if (m) {
            m.visible = m.frustumCulled = false;
            c.group.add(m);
          }
      }
    stale = true;
  };
  RT.bendNear = d => Math.abs(mod(d - RT.BEND_D + LOOP / 2, LOOP) - LOOP / 2) < RT.BEND_R + 70;
  const drop = (c, l) => {
    for (const o of l) {
      if (o.hi) c.group.remove(o.hi);
      if (o.lo) c.group.remove(o.lo);
      give(o);
    }
    l.length = 0;
  };
  RT.world.plant = (c, near) => {
    c.live = c.live || [];
    c.near = c.near || [];
    if (!near) c.hasNear = c.wired = false;
    return plant(c, near);
  };
  RT.world.offChunk = c => {
    if (nj && nj.c === c) nj = null;
    drop(c, c.live || []);
    drop(c, c.near || []);
    RT.forest.drop(c);
    c.wired = false;
    stale = true;
  };
  RT.detail = 1;
  let nj = null;
  const away = (c, d) => {
    const a = c.d0 - d;
    return a > 0 ? a : Math.max(0, -a - CL);
  };
  /* grass and flowers for the pieces close to the car. They are ready well before they grow in, which happens this many metres off */
  const lawn = () => 155 * RT.detail;
  RT.updatePlants = (d, ms = 2) => {
    const end = performance.now() + ms;
    for (const c of RT.world.chunks.values())
      if (c.hasNear && away(c, d) > 240) {
        drop(c, c.near);
        c.hasNear = false;
      }
    do {
      if (!nj) {
        let b = null,
          bd = lawn() + 50;
        for (const c of RT.world.chunks.values())
          if (!c.hasNear) {
            const a = away(c, d);
            if (a < bd) {
              bd = a;
              b = c;
            }
          }
        if (!b) return 0;
        b.hasNear = true;
        nj = { c: b, it: plant(b, true) };
      }
      if (nj.it.next().done) nj = null;
    } while (performance.now() < end);
    return 1;
  };

  /* ---------- what is worth drawing from here ---------- */
  /* One mesh for each shape and size of detail holds all those in sight, from every piece of ground. It is filled again whenever the camera has moved a little:
     each thing by its own distance, and each one grows out of the ground as it comes into range, so nothing ever switches on */
  const crowds = {},
    herd = new T.Group();
  herd.matrixAutoUpdate = false;
  const crowd = (k, v) => {
    const s = SP[k],
      g = variants(k)[v],
      small = s.gone < 440,
      o = { s, lv: g.map(q => many(q, s.mat, s.most)), n: g.map(() => 0), cast: 0 };
    /* its shadow only needs the plainest version */
    if (s.cast) o.sh = RT.casts(o.lv[0], { geo: g[g.length - 1], own: 120, on: () => true });
    for (const m of o.lv) {
      m.frustumCulled = false;
      if (small) RT.unseen(m);
      herd.add(m);
    }
    return o;
  };
  let stale = true;
  const at = new T.Vector3(1e9, 0, 0),
    was = [0, 0];
  RT.seenThings = (cam, force) => {
    RT.forest.uLawn.value.set(0.66 * lawn(), lawn());
    const P = cam.position,
      { lens, fx, fz, spread } = RT.wedge;
    if (!stale && !force && P.distanceToSquared(at) < 6 && fx * was[0] + fz * was[1] > 0.9976) return;
    stale = false;
    at.copy(P);
    was[0] = fx;
    was[1] = fz;
    if (!herd.parent) {
      for (const k in SP)
        variants(k).forEach((g, v) => {
          if (SP[k].patch) RT.sample(many(g[0], SP[k].mat, 1));
          else crowds[k + v] = crowd(k, v);
        });
      RT.world.scene.add(herd, wires);
    }
    const ox = Math.round(P.x),
      oz = Math.round(P.z),
      px = P.x - ox,
      pz = P.z - oz,
      cs = RT.wedge.all ? -2 : Math.cos(Math.min(1.5, Math.atan(spread) + 0.1)),
      W = wires.geometry.attributes.position.array;
    let w = 0;
    for (const k in crowds) {
      crowds[k].n.fill(0);
      crowds[k].cast = 0;
    }
    for (const c of RT.world.chunks.values()) {
      const gx = c.group.position.x - ox,
        gz = c.group.position.z - oz,
        edge = Math.max(0, gz - CL - pz, pz - gz);
      if (c.wired && edge < WIRES && w + WP * 3 <= W.length)
        for (let i = 0, L = c.wire; i < L.length; i += 3) {
          W[w++] = L[i] + gx;
          W[w++] = L[i + 1];
          W[w++] = L[i + 2] + gz;
        }
      for (const o of c.live) {
        const q = crowds[o.k + o.v],
          s = q.s,
          G = s.gone / lens;
        if (edge > G) continue;
        for (let i = 0, e = 0; i < o.n; i++, e += 16) {
          const x = o.M[e + 12] + gx,
            z = o.M[e + 14] + gz,
            dx = x - px,
            dz = z - pz,
            d = Math.sqrt(dx * dx + dz * dz);
          if (d > G) continue;
          let far = 0;
          while (s.near && far < s.near.length && d * lens > s.near[far]) far++;
          const into = (m, j) => {
            const A = m.instanceMatrix.array,
              g = Math.min(1, (G - d) / (0.22 * G)),
              a = j * 16;
            for (let b = 0; b < 12; b++) A[a + b] = o.M[e + b] * (s.tall && (b < 4 || b > 7) ? 1 : g);
            A[a + 12] = x;
            A[a + 13] = o.M[e + 13];
            A[a + 14] = z;
            A[a + 15] = 1;
          };
          if (q.sh && d < 105 && q.cast < 120) into(q.sh, q.cast++);
          if ((d > 30 && dx * fx + dz * fz < cs * d) || q.n[far] >= s.most) continue;
          const m = q.lv[far],
            j = q.n[far]++;
          into(m, j);
          m.instanceColor.array.set(o.C.subarray(i * 3, i * 3 + 3), j * 3);
        }
      }
      /* grass thins out with distance: the shader lets the last ones in each list go, and here only as much of the list is drawn */
      const lawnHere = edge < lawn() && RT.inView(c.x0 + c.ra - 45, c.x0 + c.rb + 45, gz + oz - CL, gz + oz);
      for (const o of c.near) {
        const n = Math.min(o.n, Math.ceil(RT.GRASS * 1.2 * Math.pow(Math.min(1, 45 / Math.max(1, edge - 3)), 1.4))),
          far = o.lo && edge > 55;
        o.hi.count = n;
        o.hi.visible = !far && lawnHere;
        if (o.lo) {
          o.lo.count = n;
          o.lo.visible = far && lawnHere;
        }
      }
    }
    for (const k in crowds) {
      const q = crowds[k];
      q.lv.forEach((m, i) => {
        m.count = q.n[i];
        m.visible = m.count > 0;
        if (m.visible) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      });
      if (q.sh) {
        q.sh.count = q.cast;
        if (q.cast) q.sh.instanceMatrix.needsUpdate = true;
      }
    }
    wires.visible = w > 0;
    wires.geometry.setDrawRange(0, w / 3);
    wires.geometry.attributes.position.needsUpdate = true;
    for (const o of [herd, wires]) {
      o.position.set(ox, 0, oz);
      o.updateMatrix();
      o.updateMatrixWorld(true);
    }
  };
  Object.assign(RT, { geo, ball, cyl, box, pipe, shade, grid, butte, arch, K });
})();
