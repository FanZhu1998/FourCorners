'use strict';
/* rail.js: where the railway runs. Four stretches of track keep the road company, each from one tunnel mouth to another.
   d is trip metres, u metres right of the road's centre line; heights follow the road's own rise and fall, smoothed as a railway would have it. */
(() => {
  const { clamp, lerp, ss, mod, LOOP, roadX, roadY, roadT } = RT;
  /* hill: extra ground heaped over the tunnel mouth, metres high and across. gate: how the mouth is built. kinds: which trains run here, most likely first */
  const LINES = (RT.LINES = [
    {
      id: 'co',
      side: -1,
      kinds: ['steam'],
      pts: [
        [1376, -80],
        [1404, -64],
        [1440, -48],
        [1490, -33],
        [1550, -23],
        [1620, -18],
        [1720, -17],
        [2160, -17.5],
        [2650, -17],
        [3080, -17],
        [3190, -17.6],
        [3270, -22],
        [3340, -33],
        [3396, -48],
        [3440, -63],
        [3472, -76]
      ],
      gate: ['timber', 'timber'],
      hill: [
        [5, 26],
        [9, 30]
      ]
    },
    {
      id: 'ut',
      side: 1,
      kinds: ['liner', 'liner', 'freight'],
      pts: [
        [10238, 47],
        [10300, 46.5],
        [10400, 45],
        [10500, 44],
        [10590, 42],
        [10690, 34],
        [10780, 25],
        [10870, 19],
        [10960, 17.4],
        [11300, 17.2],
        [11540, 17.4],
        [11630, 19],
        [11690, 22.5],
        [11745, 29],
        [11792, 36.5]
      ],
      gate: ['red', 'red'],
      hill: [
        [0, 20],
        [0, 20]
      ]
    },
    {
      id: 'az',
      side: -1,
      kinds: ['freight', 'freight', 'liner'],
      pts: [
        [19388, -268],
        [19440, -236],
        [19510, -190],
        [19590, -136],
        [19680, -82],
        [19770, -45],
        [19850, -25],
        [19940, -18.5],
        [20040, -17.2],
        [20900, -17.6],
        [21700, -17.2],
        [22560, -17.2],
        [22680, -19.5],
        [22780, -28],
        [22880, -50],
        [22980, -86],
        [23080, -136],
        [23170, -190],
        [23252, -242]
      ],
      gate: ['concrete', 'concrete'],
      hill: [
        [0, 20],
        [0, 20]
      ]
    },
    {
      id: 'night',
      side: -1,
      kinds: ['liner', 'liner', 'freight'],
      pts: [
        [26046, -86],
        [26078, -70],
        [26120, -52],
        [26172, -36],
        [26230, -23],
        [26300, -18],
        [26400, -17.2],
        [27080, -17.2],
        [27170, -19.5],
        [27240, -27],
        [27300, -41],
        [27352, -56],
        [27398, -72]
      ],
      gate: ['concrete', 'concrete'],
      hill: [
        [15, 34],
        [14, 34]
      ]
    }
  ]);
  const STEP = 4,
    HEAD = 0.3; /* the rails lie a little over the road */
  for (const L of LINES) {
    const P = L.pts,
      n = P.length,
      m = [];
    L.d0 = P[0][0];
    L.d1 = P[n - 1][0];
    const dl = i => (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]);
    for (let i = 0; i < n; i++) {
      const a = dl(Math.max(0, i - 1)),
        b = dl(Math.min(n - 2, i));
      m[i] = i && i < n - 1 ? (a * b <= 0 ? 0 : (2 * a * b) / (a + b)) : i ? a : b;
    }
    L.uAt = d => {
      if (d <= L.d0) return P[0][1] + m[0] * (d - L.d0);
      if (d >= L.d1) return P[n - 1][1] + m[n - 1] * (d - L.d1);
      let i = 0;
      while (P[i + 1][0] < d) i++;
      const h = P[i + 1][0] - P[i][0],
        t = (d - P[i][0]) / h,
        t2 = t * t,
        t3 = t2 * t;
      return (
        P[i][1] * (2 * t3 - 3 * t2 + 1) +
        m[i] * h * (t3 - 2 * t2 + t) +
        P[i + 1][1] * (3 * t2 - 2 * t3) +
        m[i + 1] * h * (t3 - t2)
      );
    };
    L.yAt = d => {
      let s = 0,
        w = 0;
      for (let k = -5; k <= 5; k++) {
        const q = 1 - Math.abs(k) / 6;
        s += q * roadY(d + k * 17);
        w += q;
      }
      return s / w + HEAD;
    };
    /* kept every 4 m, because planting asks thousands of times */
    const N = (L.N = Math.ceil((L.d1 - L.d0) / STEP) + 1);
    L.U = new Float32Array(N + 1);
    L.Y = new Float32Array(N + 1);
    L.ready = false;
    L.fill = () => {
      for (let i = 0; i <= N; i++) {
        const d = L.d0 + i * STEP;
        L.U[i] = L.uAt(d);
        L.Y[i] = L.yAt(d);
      }
      L.ready = true;
    };
    /* the two tunnel mouths: where they are and which way the track points there, into the hill. a is measured from the road's direction */
    L.gates = [0, 1].map(e => {
      const d = e ? L.d1 : L.d0,
        sl = e ? m[n - 1] : m[0],
        a = Math.atan(sl);
      return {
        d,
        u: L.uAt(d),
        e,
        a,
        dir: e ? 1 : -1,
        c: Math.cos(a),
        s: Math.sin(a),
        kind: L.gate[e],
        H: L.hill[e][0],
        R: L.hill[e][1]
      };
    });
  }
  const R = { L: null, u: 0, y: 0, c: 1, d: 0 };
  /* the track beside trip metre d, or null. The answer is reused, so read it before asking again */
  RT.railAt = d => {
    const m = mod(d, LOOP);
    for (const L of LINES)
      if (m >= L.d0 && m <= L.d1) {
        if (!L.ready) L.fill();
        const f = (m - L.d0) / STEP,
          i = Math.min(L.N - 1, Math.floor(f)),
          t = f - i,
          sl = (L.U[i + 1] - L.U[i]) / STEP;
        R.L = L;
        R.u = lerp(L.U[i], L.U[i + 1], t);
        R.y = lerp(L.Y[i], L.Y[i + 1], t);
        R.c = 1 / Math.sqrt(1 + sl * sl);
        R.d = m;
        return R;
      }
    return null;
  };
  /* small things may stand here (not on the track bed) */
  RT.railClear = (d, u) => {
    const r = RT.railAt(d);
    return !r || u * r.u < 0 || Math.abs(u - r.u) * r.c > 5.4;
  };
  /* tall things may stand here: well away from the track, and not between it and the road */
  RT.railOpen = (d, u) => {
    const r = RT.railAt(d);
    return (
      !r ||
      u * r.u < 0 ||
      Math.abs(u) > Math.abs(r.u) + 8.5 / r.c ||
      (Math.abs(r.u) > 58 && Math.abs(u) < Math.abs(r.u) - 26)
    );
  };
  /* how far a point lies inside the hill past a tunnel mouth, along the track, and to its side */
  const inHill = (g, m, u) => {
    const x = (m - g.d) * g.dir,
      y = (u - g.u) * g.dir;
    return [x * g.c + y * g.s, -x * g.s + y * g.c];
  };
  /* shapes one finished row of ground on side s: a level bed for the track, and earth heaped over the tunnel mouths */
  const Q = new Float32Array(5);
  RT.railBed = (d, s, O, M, col) => {
    const m = mod(d, LOOP);
    let L = null;
    for (const q of LINES) if (q.side === s && m > q.d0 - 60 && m < q.d1 + 60) L = q;
    if (!L) return;
    if (!L.ready) L.fill();
    for (const g of L.gates)
      if (g.H && Math.abs(m - g.d) < g.R * 2.4)
        for (let j = 0; j < M; j++) {
          const [t, v] = inHill(g, m, O.u[j] * s),
            k = Math.exp(-(v * v) / (g.R * g.R)) * ss(-1, 8, t) * ss(g.R * 2.3, g.R * 0.8, t);
          if (k > 0.003) {
            O.h[j] += g.H * k;
            if (L.id === 'night') O.k[j * 3] = Math.max(O.k[j * 3], k * 0.8);
          }
        }
    const r = RT.railAt(m);
    if (!r) return;
    const ur = Math.abs(r.u),
      yb = r.y - 0.74,
      w5 = 4.4 / r.c;
    /* where the ground points stand far apart, five of them are moved to follow the track */
    {
      let a = 0;
      while (a < M - 1 && O.u[a] < ur - 12) a++;
      let b = a;
      while (b < M && O.u[b] <= ur + 12) b++;
      if (b - a < 6) {
        let i0 = clamp(Math.round((a + b) / 2) - 3, 2, M - 6);
        while (i0 > 2 && O.u[i0 - 1] > ur - w5 * 2.6) i0--;
        while (i0 < M - 6 && O.u[i0 + 5] < ur + w5 * 2.6) i0++;
        const at = [ur - w5 * 2.3, ur - w5, ur, ur + w5, ur + w5 * 2.3],
          K = i0 - 1,
          E = Math.min(M - 1, i0 + 5),
          pu = Array.from(O.u.subarray(K, E + 1)),
          ph = Array.from(O.h.subarray(K, E + 1)),
          pc = Array.from(O.c.subarray(K * 3, (E + 1) * 3)),
          pk = Array.from(O.k.subarray(K * 3, (E + 1) * 3));
        for (let q = 0; q < 5; q++) {
          const u = clamp(at[q], pu[0] + 0.3 + q * 0.05, pu[pu.length - 1] - 0.3 + q * 0.05);
          let i = 1;
          while (i < pu.length - 1 && pu[i] < u) i++;
          const t = clamp((u - pu[i - 1]) / (pu[i] - pu[i - 1] || 1)),
            j = i0 + q;
          O.u[j] = u;
          O.h[j] = lerp(ph[i - 1], ph[i], t);
          for (let e = 0; e < 3; e++) {
            O.c[j * 3 + e] = lerp(pc[(i - 1) * 3 + e], pc[i * 3 + e], t);
            O.k[j * 3 + e] = lerp(pk[(i - 1) * 3 + e], pk[i * 3 + e], t);
          }
        }
      }
    }
    for (let j = 1; j < M; j++) {
      const u = O.u[j],
        a = Math.abs(u - ur) * r.c;
      if (a > 17) continue;
      let front = 1;
      for (const g of L.gates) if (Math.abs(m - g.d) < 30) front *= ss(2.5, -1.5, inHill(g, m, u * s)[0]);
      const k = ss(15, 4.7, a) * front * ss(6.5, 10, u),
        dh = O.h[j] - yb;
      O.h[j] = lerp(O.h[j], yb, k);
      if (k > 0.02) {
        O.k[j * 3] =
          lerp(O.k[j * 3], Math.min(0.9, Math.abs(dh) * 0.12) * Math.sign(O.k[j * 3] || 1), k * ss(3, 6.5, a)) *
          (a < 5 ? 0.2 : 1);
        O.k[j * 3 + 2] *= 1 - k;
        const q = k * ss(8.5, 5, a) * 0.75;
        for (let e = 0; e < 3; e++) O.c[j * 3 + e] = lerp(O.c[j * 3 + e], col.gravel[e] * 0.86, q);
      }
    }
  };
  Object.assign(RT, { inHill });
})();
