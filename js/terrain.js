'use strict';
/* terrain.js: the ground. Each kind of country is a cross-section on both sides of the road; the sections are swept
   along the road and blended where two kinds of country meet. Heights are metres over the road unless noted. */
(() => {
  const {
    T,
    clamp,
    lerp,
    ss,
    mod,
    n2,
    n1,
    ridge,
    lin,
    mixc,
    U,
    SEAM,
    LOOP,
    KIND,
    STOPS,
    TUNNELS,
    biome,
    baseY,
    roadX,
    roadY,
    roadT,
    roadBank,
    smoothX,
    near,
    rng
  } = RT;
  const M = 44,
    R = 24,
    CL = 128,
    RS = CL / R;
  const BU = new Float32Array(M),
    EDGE = 90; /* the near ground reaches EDGE metres past where the recorded land has fully taken over */
  const spread = end => {
    const k = Math.log(end / 4.5) / (M - 1);
    for (let j = 0; j < M; j++) BU[j] = 4.5 * Math.exp(k * j);
  };
  const sat = x => (x < 0 ? 0 : x > 1 ? 1 : x);

  const col = {};
  for (const [k, h] of Object.entries({
    meadow: 0x93974a,
    straw: 0xc3a75a,
    forest: 0x34492d,
    gold: 0xd9981f,
    goldRed: 0xb9661c,
    rock: 0x86807d,
    gravel: 0x9c8b76,
    tundra: 0x938b4d,
    tundra2: 0xb08a4a,
    rust: 0xb0512b,
    rust2: 0xc9793f,
    scree: 0x9b938c,
    dirt: 0xb96a40,
    talus: 0xa9552f,
    cliff: 0xb8502a,
    cliff2: 0xcf7340,
    cream: 0xe0bd90,
    river: 0x7f8c47,
    sand: 0xc9875a,
    varnish: 0x5e2c20,
    bryce: 0xd9713c,
    bryce2: 0xf0a978,
    bryceW: 0xf4d9bd,
    soil: 0xb5764a,
    pine: 0x4a5a34,
    slick: 0xd08a58,
    slick2: 0xe6b98a,
    slickR: 0xb9592f,
    mvSand: 0xc05f33,
    mvSand2: 0xd07f4d,
    sage: 0x90885a,
    desert: 0xb58d5f,
    desert2: 0xcaa878,
    palo: 0x8c8a4e,
    range: 0x7a5f5e,
    range2: 0x9a7060,
    peak: 0x77717e,
    peak2: 0x948c94
  }))
    col[k] = lin(h);

  /* ---------- the lake beside US 550 ---------- */
  const LAKE = { d: 2745, u: 182, rd: 270, ru: 156, drop: 2.5 };
  const lakeE = (d, u) => {
    const a = (mod(d - LAKE.d + LOOP / 2, LOOP) - LOOP / 2) / LAKE.rd,
      b = (u - LAKE.u) / LAKE.ru;
    return a * a + b * b;
  };
  const lakeY = d => roadY(RT.nearest(2650, d)) - LAKE.drop;
  /* ---------- the river gorge at Horseshoe Bend is its own piece of ground, so the plain ground stops at its rim ---------- */
  const BEND_D = 18350,
    BEND_CUT = 58,
    BEND_R = 560;
  let whole = false; // set while carving the gorge, to read the ground as if it were not there
  const bendCut = (d, s) => !whole && s > 0 && Math.abs(mod(d - BEND_D + LOOP / 2, LOOP) - LOOP / 2) < BEND_R;

  /* one side of one row: u across, h over the road, colour, and k = rockiness, snow, tree cover */
  /* t0..t1: how far from the road the drawn-by-hand profile gives way to the recorded land */
  const Prof = () => ({
    t0: 80,
    t1: 200,
    u: new Float32Array(M),
    h: new Float32Array(M),
    c: new Float32Array(M * 3),
    k: new Float32Array(M * 3)
  });
  const set = (P, j, u, h, c, r, sn, cn) => {
    P.u[j] = u;
    P.h[j] = h;
    const a = j * 3;
    P.c[a] = c[0];
    P.c[a + 1] = c[1];
    P.c[a + 2] = c[2];
    P.k[a] = r;
    P.k[a + 1] = sn;
    P.k[a + 2] = cn;
  };
  const goldAt = (x, z) =>
    ss(0.5, 0.66, RT.tex(x * 0.0021, z * 0.0021, 1) * 0.62 + RT.tex(x * 0.0071, z * 0.0071, 0) * 0.38);
  /* fades out bumps too small for the spacing of the ground points, which widens away from the road */
  const fq = (l, u) => ss(l * 4.4, l * 1.3, u);

  /* a cliff line: columns j0.. climb [offset, height] steps from uB, then a plateau runs out to the far country */
  const cliffs = (P, j0, uB, steps, topH, topC, rockC, d, s, k = 1) => {
    {
      const u1 = uB + steps[steps.length - 1][0];
      P.t0 = Math.min(u1 + 40, 860);
      P.t1 = Math.min(u1 + 230, 1090);
    }
    let j = j0,
      h = 0;
    for (const [du, dh] of steps) {
      h = dh;
      set(P, j, uB + du, dh, rockC(dh, j), k, 0, 0);
      j++;
    }
    const u0 = uB + steps[steps.length - 1][0],
      n = M - j,
      q = (P.t1 + EDGE) / (u0 + 14);
    for (let i = 0; j < M; j++, i++) {
      const u = (u0 + 14) * Math.pow(q, (i + 0.2) / (n - 0.8)),
        e = sat((u - u0) / 160);
      set(P, j, u, h + topH(u, e), topC(u), 0.75, 0, 0);
    }
  };

  const pAspen = (d, s, P) => {
    const m = mod(d, LOOP),
      lk = s > 0 ? ss(2380, 2520, m) * ss(3120, 2960, m) : 0,
      mw0 = 46 + 26 * n1(d / 310 + s * 11.3),
      mw = mw0 + lk * 300,
      ly = lk ? lakeY(d) - roadY(d) : 0;
    P.t0 = lerp(Math.max(60, mw0 + 8), 400, lk);
    P.t1 = P.t0 + 130 + 40 * lk;
    spread(P.t1 + EDGE);
    for (let j = 0; j < M; j++) {
      const u = BU[j],
        e = sat((u - 6) / 9),
        t = Math.max(0, u - mw);
      let h =
        -0.3 * e +
        (1.4 * n2(d / 52, u / 52 + s * 40) * fq(52, u) + 0.5 * n2(d / 17, u / 17 + s * 9) * fq(17, u)) *
          e *
          (1 - lk * 0.6);
      h +=
        t * (0.36 + 0.13 * n2(d / 300 + 4, u / 420 + s * 5)) +
        34 * n2(d / 150, u / 150 + s * 21) * sat(t / 170) * fq(150, u) +
        11 * n2(d / 48, u / 48 + s * 2) * sat(t / 60) * fq(48, u) +
        44 * n2(d / 420 + 2, u / 380 + s) * sat(t / 260);
      if (lk) {
        const q = lakeE(d, u) + 0.12 * n2(d / 70, u / 70);
        h = lerp(h, ly + lerp(-3.4, 1.3, ss(0.8, 1.28, q)), lk * ss(1.75, 1.15, q));
      }
      const n = 0.5 + 0.6 * n2(d / 31, u / 31 + s * 7),
        g = mixc(col.meadow, col.straw, sat(n)),
        f = col.forest,
        w = ss(4, 70, t);
      let c = mixc(g, f, w);
      if (u < 7.5) c = mixc(col.gravel, c, sat((u - 5.2) / 2.4));
      const rk = ss(0.3, 0.55, n2(d / 95 + 8, u / 80 + s * 4)) * ss(60, 200, t);
      c = mixc(c, col.rock, rk);
      set(P, j, u, h, c, -rk * 0.9, 0, -w * (1 - rk));
    }
  };

  const dropSide = (d, s) => {
    // which side falls away; over the passes it is always the right
    const m = mod(d, LOOP),
      f = ss(4700, 5600, m) * ss(9000, 8300, m);
    return ss(-0.5, 0.5, lerp(s * n1(d / 1700 + 9.7), s * 0.6, f));
  };
  const wide = (d, s) => (s > 0 ? ss(7300, 7800, mod(d, LOOP)) * ss(9600, 9000, mod(d, LOOP)) : 0); // the long view south from Molas Pass
  const pAlpine = (d, s, P) => {
    const t = dropSide(d, s);
    P.t0 = 46;
    P.t1 = 170;
    spread(P.t1 + EDGE);
    for (let j = 0; j < M; j++) {
      const u = BU[j],
        q = Math.max(0, u - 7.5),
        e = sat(q / 10),
        a = n2(d / 170, u / 170 + s * 17) * fq(170, u) + 0.6 * n2(d / 460, u / 420 + s * 3),
        b = n2(d / 44, u / 44 + s * 5) * fq(44, u),
        c0 = n2(d / 15, u / 15 + s) * fq(15, u);
      const up = q * (0.56 + 0.22 * a) * (1 - 0.3 * sat(q / 700)) + (12 * b * sat(q / 50) + 2.4 * c0) * e;
      const dn =
        -0.2 -
        Math.min(q * (0.5 + 0.1 * a), 128 + 24 * a) -
        1.5 * c0 * e +
        8 * b * sat(q / 70) +
        Math.max(0, u - 430) * 0.34 * (1 - wide(d, s));
      const h = lerp(up, dn, t),
        abs = baseY(d) + h;
      const ir = ss(-0.02, 0.3, n2(d / 260 + 40, u / 210 + s * 8) + 0.25 * b),
        n = sat(0.5 + 0.7 * c0);
      let c = mixc(mixc(col.tundra, col.tundra2, n), col.scree, ss(0.05, 0.4, b + 0.2 * a));
      c = mixc(c, mixc(col.rust, col.rust2, n), ir * 0.85);
      const tr = ss(168, 120, abs + 20 * a) * sat(q / 24);
      c = mixc(c, col.forest, tr);
      if (u < 7.5) c = mixc(col.gravel, c, sat((u - 5.4) / 2.2));
      set(P, j, u, h, c, -0.85 * e * (1 - tr), ss(215, 330, abs + 46 * b), -tr);
    }
  };

  /* red rock colours by height: dark talus, orange walls, cream caps */
  const redRock = (h, top, v) =>
    mixc(mixc(col.cliff, col.cliff2, sat(0.5 + v)), col.cream, ss(top * 0.86, top * 1.02, h) * 0.8);
  const pCanyon = (d, s, P) => {
    const wob = 15 * n1(d / 190 + s * 3) + 7 * n1(d / 61 + s * 5) + 3.2 * n1(d / 19 + s * 8),
      open = ss(0.12, 0.5, n1(d / 820 + (s > 0 ? 4.4 : 8.1)));
    const m = mod(d, LOOP),
      vista =
        s > 0 ? Math.max(ss(10250, 10480, m) * ss(11500, 11200, m), ss(12220, 12380, m) * ss(13100, 12800, m)) : 0,
      op = Math.max(open, vista);
    const H = (104 + 34 * n1(d / 390 + s * 6)) * (1 - 0.25 * op),
      v = n1(d / 23 + s) * 0.5,
      rc = h => redRock(h, H * 1.32, v);
    const steps = [
      [0, 0],
      [1.6, 0.3],
      [2.8, 0.55],
      [6.5, 0.6],
      [8, 0.86],
      [9.4, 1],
      [21, 1.03],
      [23, 1.2],
      [25, 1.3]
    ];
    if (s > 0) {
      const uB = 47 + wob + Math.max(open * 430, vista * 880),
        tH = 17 + 5 * n1(d / 80) + op * 24;
      for (let j = 0; j < 12; j++) {
        const f = j / 11,
          u = j < 5 ? [4.5, 6, 7.8, 10.5, 14][j] : lerp(14, uB - 1, Math.pow((j - 4) / 8, 0.9)),
          g = sat((u - 13) / Math.max(4, uB - 14)),
          r = n2(d / 24, u / 24),
          z = op > 0.4 ? g * g * g : g * g;
        set(
          P,
          j,
          u,
          -0.25 * sat((u - 5) / 3) + z * tH + (r * 2.1 + n2(d / 9, u / 9) * 0.8) * sat((u - 7) / 9),
          mixc(mixc(col.dirt, col.sand, sat(0.5 + r)), col.talus, g),
          0.15 + 0.7 * g,
          0,
          0
        );
      }
      cliffs(
        P,
        12,
        uB,
        steps.map(q => [q[0] * 1.4, tH + q[1] * H]),
        (u, e) => 26 * e + 15 * n2(d / 90, u / 90) * e,
        () => mixc(col.cream, col.cliff2, 0.45),
        h => rc(h - tH),
        d,
        s
      );
    } else {
      const b0 = Math.max(15.5, 18.5 + 5 * n1(d / 230)),
        w = 60 + 12 * n1(d / 340 + 5),
        b1 = b0 + w,
        uT = b1 + 34 + 14 * n1(d / 210),
        uB = uT + 64 + wob * 1.6 + op * 420,
        tH = 40 + 8 * n1(d / 120),
        L = -5.2;
      const us = [
          4.5,
          6,
          8,
          b0 - 6,
          b0 - 2.5,
          b0,
          b0 + 7,
          b1 - 7,
          b1,
          b1 + 5,
          b1 + 18,
          uT,
          uT + (uB - uT) * 0.4,
          uT + (uB - uT) * 0.75
        ],
        hs = [
          0,
          -0.2,
          -0.4,
          -0.9 + n2(d / 14, 3) * 0.5,
          -2.6,
          L + 0.1,
          L - 3,
          L - 3,
          L + 0.1,
          L + 1.6,
          L + 2.4,
          L + 4,
          L + 4 + (tH - L) * 0.3,
          L + 4 + (tH - L) * 0.7
        ];
      for (let j = 0; j < 14; j++) {
        const g = sat((j - 10) / 3),
          r = n2(d / 22, us[j] / 22 + 8),
          wet = j >= 4 && j <= 11 ? 1 : 0;
        set(
          P,
          j,
          us[j],
          hs[j] + (j > 9 ? r * 1.6 : 0),
          mixc(mixc(mixc(col.dirt, col.sand, sat(0.5 + r)), col.river, wet * 0.85), col.talus, g),
          0.15 + 0.6 * g,
          0,
          0
        );
      }
      cliffs(
        P,
        14,
        uB,
        steps.map(q => [q[0] * 1.6, tH + q[1] * H * 1.3]),
        (u, e) => 30 * e + 16 * n2(d / 100, u / 100 + 4) * e,
        () => mixc(col.cream, col.cliff2, 0.5),
        h => redRock(h - tH, H * 1.72, v),
        d,
        s
      );
    }
  };

  const pinkRock = (h, v) => {
    const b = n2(h / 9 + 3, 4.2) + 0.5 * n2(h / 3.4, 9.1);
    return mixc(mixc(col.bryce, col.bryce2, sat(0.45 + b)), col.bryceW, ss(0.18, 0.5, b + v * 0.4));
  };
  /* Bryce is a wide bowl bitten out of the edge of the plateau. rimOf is how far its rim stands from the road, close by the overlook and curving away on
   both sides; rimG is how much the rim runs across the road there, so that slopes keep their steepness all the way round */
  const BRY = 15930,
    bryX = d => (mod(d - BRY + LOOP / 2, LOOP) - LOOP / 2) / 560;
  const rimOf = d => {
    const e = Math.max(0, Math.abs(bryX(d)) - 0.2) / 0.8;
    return 29 + 1250 * Math.pow(Math.min(e, 1.25), 1.9) + (15 * n1(d / 43 + 3) + 7 * n1(d / 17)) * ss(0.02, 0.2, e);
  };
  const rimG = d => {
    const e = Math.max(0, Math.abs(bryX(d)) - 0.2) / 0.8,
      r = (1250 * 1.9 * Math.pow(Math.min(e, 1.25), 0.9)) / 448;
    return Math.sqrt(1 + r * r);
  };
  const bryceIn = (d, s) => (s > 0 ? ss(1.17, 1.02, Math.abs(bryX(d))) : 0);
  /* fins run downhill from the rim, with gullies between them */
  const finAt = (d, q) => Math.abs(n1(d / 17 + n2(q / 70, 3) * 0.7));
  const bryceH = (d, q) =>
    q <= 0
      ? -0.3
      : -0.3 -
        17 * ss(0, 7, q) -
        88 * (1 - Math.exp(-Math.max(0, q - 6) / 120)) +
        ((finAt(d, q) - 0.36) * 25 * ss(6, 40, q) * ss(330, 190, q)) / Math.sqrt(rimG(d)) +
        (5 * n2(d / 60, q / 60) + 9 * n2(d / 170, q / 170)) * ss(60, 300, q);
  const bowlAt = (d, s) => !whole && s > 0 && RT.BOWL.ready && Math.abs(mod(d - BRY + LOOP / 2, LOOP) - LOOP / 2) < 466;
  const pBryce = (d, s, P) => {
    {
      const g = rimG(d),
        r = Math.min(rimOf(d), 1138);
      P.t0 = Math.min(r + g * 330, 900);
      P.t1 = Math.min(r + g * 470, 1100);
    }
    const rim = Math.min(rimOf(d), 1138),
      g = rimG(d),
      v = n1(d / 17 + s),
      y = baseY(d),
      far = Math.max(40, P.t1 + EDGE - rim),
      cutOff = bowlAt(d, s);
    for (let j = 0; j < M; j++) {
      const u =
          j < 6
            ? [4.5, 6, 8, 12, 18, 26][j]
            : j < 9
              ? lerp(26, rim - 0.3, [0.4, 0.8, 1][j - 6])
              : rim + (cutOff ? (j - 8) * 0.002 : far * Math.pow((j - 8) / (M - 9), 1.75)),
        q = (u - rim) / g,
        f = ss(270, 400, q),
        n = n2(d / 26, u / 26);
      const top = mixc(
          u < 7 ? col.gravel : mixc(col.soil, col.straw, sat(0.3 + n) * 0.5),
          col.pine,
          ss(40, 90, u) * 0.7
        ),
        sage = mixc(col.pine, col.sage, ss(0.02, 0.3, n2(d / 210, u / 210 + 3)) * 0.75);
      const h = q <= 0.4 ? -0.3 * sat((u - 5) / 3) + n * 1.4 * ss(30, 80, u) : bryceH(d, q);
      set(
        P,
        j,
        u,
        h,
        q <= 0.4 ? mixc(top, col.bryce, ss(-6, 0, q) * 0.8) : mixc(pinkRock(h + y, v), sage, f),
        q <= 0.4 ? 0.5 * ss(-8, 0, q) : 0.95 * (1 - f),
        0,
        q <= 0.4 ? 0.5 * ss(60, 120, u) * ss(0, -20, q) : f * 0.8
      );
    }
  };
  const Pc = Prof();
  const pHoodoo = (d, s, P) => {
    const bw = bryceIn(d, s);
    if (bw === 1) return pBryce(d, s, P);
    plainHoodoo(d, s, P);
    if (bw === 0) return;
    pBryce(d, s, Pc);
    P.t0 = lerp(P.t0, Pc.t0, bw);
    P.t1 = lerp(P.t1, Pc.t1, bw);
    for (let j = 0; j < M; j++) {
      P.u[j] = lerp(P.u[j], Pc.u[j], bw);
      P.h[j] = lerp(P.h[j], Pc.h[j], bw);
      for (let i = j * 3; i < j * 3 + 3; i++) {
        P.c[i] = lerp(P.c[i], Pc.c[i], bw);
        P.k[i] = lerp(P.k[i], Pc.k[i], bw);
      }
    }
  };
  const plainHoodoo = (d, s, P) => {
    const m = mod(d, LOOP),
      tun = Math.max(near(d, TUNNELS[0], 46), near(d, TUNNELS[1], 46)),
      hog = ss(14760, 14950, m) * ss(15480, 15300, m),
      fins = ss(14780, 14500, m);
    const spire = 0.5 + 0.5 * n1(d / 21 + s * 4) + 0.28 * n1(d / 8.2 + s * 9),
      H = Math.max(tun * 27, (22 + 20 * n1(d / 210 + s * 7)) * (0.35 + 0.8 * sat(spire)) * fins + (1 - fins) * 5),
      uB = lerp(54 + 26 * n1(d / 260 + s * 2) + 9 * n1(d / 39 + s) + (1 - fins) * 60, 13, tun),
      v = n1(d / 17 + s);
    const tH = 3 + 6 * fins * (1 - tun);
    for (let j = 0; j < 12; j++) {
      const u = j < 5 ? [4.5, 6, 7.6, 9.6, 12][j] : lerp(12, uB - 0.6, (j - 4) / 8),
        g = sat((u - 9) / Math.max(3, uB - 9)),
        r = n2(d / 21, u / 21 + s * 6);
      const drop = hog * -Math.max(0, u - 9) * 0.42;
      set(
        P,
        j,
        u,
        -0.2 * sat((u - 5) / 3) + g * g * tH + r * 1.7 * sat((u - 7) / 8) * (1 - tun) + drop,
        mixc(u < 7 ? col.gravel : mixc(col.soil, col.straw, sat(0.3 + r) * 0.6), col.bryce, g * fins),
        g * 0.7 * fins + 0.1,
        0,
        0
      );
    }
    const h0 = hog * -Math.max(0, uB - 9) * 0.42;
    cliffs(
      P,
      12,
      uB,
      [
        [0, 0],
        [0.8, 0.3],
        [1.5, 0.55],
        [2.6, 0.62],
        [3.3, 0.85],
        [4.6, 1],
        [9, 0.96]
      ].map(q => [q[0] * (1 + 0.4 * fins), tH + q[1] * H + h0]),
      (u, e) => 24 * n2(d / 120, u / 120 + s * 3) * e + e * 10 - hog * e * 40,
      u => mixc(col.pine, col.soil, sat(0.45 + n2(d / 40, u / 40))),
      h => pinkRock(h + baseY(d), v),
      d,
      s
    );
  };

  const dome = (x, y) => Math.sqrt(Math.abs(n2(x, y)) + 0.0001);
  const pPage = (d, s, P) => {
    P.t0 = 120;
    P.t1 = 340;
    spread(P.t1 + EDGE);
    for (let j = 0; j < M; j++) {
      let u = BU[j];
      const cut = bendCut(d, s);
      if (cut && u > BEND_CUT) u = BEND_CUT + j * 0.001;
      const e = sat((u - 9) / 60),
        far = sat((u - 30) / 200),
        n = n2(d / 26, u / 26 + s),
        D = dome(d / 88 + 2, u / 74 + s * 12) - 0.35;
      let h =
        -0.25 * sat((u - 5) / 3) +
        n * 0.7 * sat((u - 8) / 10) +
        D * 21 * e * (0.35 + far) +
        7 * n2(d / 300, u / 300 + s * 4) * far;
      if (cut) h = lerp(h, 1.2, ss(10, 30, u));
      const r = sat(0.25 + D * 2.2) * sat((u - 9) / 14);
      let c = mixc(
        mixc(col.sand, col.mvSand2, sat(0.5 + n)),
        mixc(col.slick, col.slick2, sat(0.5 + n2(d / 60, u / 60 + 6) * 1.4)),
        r
      );
      c = mixc(c, col.slickR, ss(0.1, 0.5, n2(d / 130, u / 130 + 5)) * 0.6 * r);
      if (u < 7) c = mixc(col.gravel, c, 0.5);
      if (cut) c = mixc(c, col.slick, ss(14, 34, u));
      set(P, j, u, h, c, r * 0.8, 0, 0);
    }
  };
  const pValley = (d, s, P) => {
    P.t0 = 150;
    P.t1 = 420;
    spread(P.t1 + EDGE);
    for (let j = 0; j < M; j++) {
      const u = BU[j],
        n = n2(d / 40, u / 40 + s * 7),
        l = n2(d / 260, u / 260 + s * 3),
        e = sat((u - 7) / 14);
      const h =
        -0.35 * sat((u - 5) / 3) + (n * 0.8 + n2(d / 13, u / 13) * 0.3) * e + l * 5 * sat(u / 260) - 3 * sat(u / 500);
      let c = mixc(
        mixc(col.mvSand, col.mvSand2, sat(0.5 + n * 1.1)),
        col.sage,
        ss(-0.05, 0.35, n2(d / 75 + 6, u / 60 + s)) * 0.55
      );
      if (u < 7) c = mixc(col.gravel, c, 0.6);
      set(P, j, u, h, c, 0.12, 0, 0);
    }
  };
  const pSonoran = (d, s, P) => {
    P.t0 = 120;
    P.t1 = 360;
    spread(P.t1 + EDGE);
    for (let j = 0; j < M; j++) {
      const u = BU[j],
        n = n2(d / 58, u / 58 + s * 3),
        f = n2(d / 16, u / 16 + s),
        e = sat((u - 7) / 14);
      const h =
        -0.4 * sat((u - 5) / 3) +
        (n * 2.8 + f * 0.6) * e +
        10 * n2(d / 280, u / 280 + s * 8) * sat(u / 240) +
        Math.max(0, u - 420) * 0.05;
      let c = mixc(mixc(col.desert, col.desert2, sat(0.5 + f)), col.palo, ss(-0.1, 0.4, n) * 0.5);
      if (u < 7) c = mixc(col.gravel, c, 0.6);
      set(P, j, u, h, c, 0.1 + 0.3 * ss(0.25, 0.45, n), 0, 0);
    }
  };
  const PF = [pAspen, pAlpine, pCanyon, pHoodoo, pPage, pValley, pSonoran];

  /* past where the hand-drawn ground ends, the recorded land (land.js) carries on */
  const LAND = RT.LAND,
    landH = RT.landH,
    far = (d, u, s) => landH(d, u * s) + baseY(d);

  /* ---------- one finished row side: blended, flattened at pull-outs, joined to the far country ---------- */
  const Pa = Prof(),
    Pb = Prof(),
    bt2 = {};
  const pull = d => {
    let p = 0;
    for (const s of STOPS)
      p = Math.max(
        p,
        near(d, s.d, 1) > 0 || Math.abs(mod(d - s.d + LOOP / 2, LOOP) - LOOP / 2) < 90
          ? 1 - ss(34, 62, Math.abs(mod(d - s.d + LOOP / 2, LOOP) - LOOP / 2))
          : 0
      );
    return p;
  };
  const row1 = (d, s, O) => {
    biome(d, bt2);
    const t = bt2.t,
      a = bt2.a,
      b = bt2.b,
      Y = roadY(d),
      bank = roadBank(d) * s,
      pl = s > 0 ? pull(d) : 0,
      cut = bendCut(d, s);
    PF[a](d, s, Pa);
    if (t > 0) PF[b](d, s, Pb);
    const du = mixc(dustC[a], dustC[b], t);
    O.cut = cut || bowlAt(d, s);
    O.t0 = t > 0 ? lerp(Pa.t0, Pb.t0, t) : Pa.t0;
    O.t1 = t > 0 ? lerp(Pa.t1, Pb.t1, t) : Pa.t1;
    const y0 = baseY(d);
    for (let j = 0; j < M; j++) {
      let u = Pa.u[j],
        h = Pa.h[j];
      const q = j * 3;
      for (let i = 0; i < 3; i++) {
        O.c[q + i] = t > 0 ? lerp(Pa.c[q + i], Pb.c[q + i], t) : Pa.c[q + i];
        O.k[q + i] = t > 0 ? lerp(Pa.k[q + i], Pb.k[q + i], t) : Pa.k[q + i];
      }
      if (t > 0) {
        u = lerp(u, Pb.u[j], t);
        h = lerp(h, Pb.h[j], t);
      }
      if (pl > 0 && u < 34) {
        const w = pl * ss(30, 17, u);
        h = lerp(h, -0.22, w);
        for (let i = 0; i < 3; i++) O.c[q + i] = lerp(O.c[q + i], col.gravel[i] * 0.95, w * 0.8 * ss(19, 15, u));
        O.k[q] *= 1 - w;
      }
      if (j === 0) {
        u = 4.4;
        h = -0.55;
      } else if (j === 1) {
        h = Math.min(h, -0.3) * 0.4 - 0.16;
      }
      h += Y - bank * u * ss(30, 6, u);
      if (u > O.t0 && !O.cut && LAND.H) h = lerp(h, landH(d, u * s) + y0, ss(O.t0, O.t1, u));
      if (u < 10) {
        const w = ss(9.8, 6.5, u);
        for (let i = 0; i < 3; i++) O.c[q + i] = lerp(O.c[q + i], du[i], w);
      }
      O.u[j] = u;
      O.h[j] = h;
    }
    RT.railBed(d, s, O, M, col); /* a level bed where the railway runs */
    return O;
  };
  /* the end of a lap eases into the start of the next one */
  const Pz = Prof(),
    row = (d, s, O) => {
      const m = mod(d, LOOP),
        w = ss(LOOP - SEAM, LOOP, m);
      row1(m, s, O);
      if (w > 0) {
        row1(m - LOOP, s, Pz);
        for (const k of ['u', 'h', 'c', 'k'])
          for (let i = 0, a = O[k], b = Pz[k]; i < a.length; i++) a[i] = lerp(a[i], b[i], w);
        O.t0 = lerp(O.t0, Pz.t0, w);
        O.t1 = lerp(O.t1, Pz.t1, w);
      }
      return O;
    };
  /* ground height at any trip distance and offset, near or far, without needing a built piece */
  const pr = Prof();
  const across = (P, u) => {
    let q = M - 1;
    while (q > 1 && P.u[q - 1] > u) q--;
    return lerp(P.h[q - 1], P.h[q], clamp((u - P.u[q - 1]) / (P.u[q] - P.u[q - 1] || 1)));
  };
  RT.plainH = (d, u) => {
    const a = Math.abs(u),
      s = u < 0 ? -1 : 1,
      in_ = u > 25 ? RT.bowlY(d, u) : null;
    if (in_ !== null) return in_;
    if (a > 1140) return far(d, a, s);
    row(d, s, pr);
    return a > pr.u[M - 1] ? far(d, a, s) : across(pr, a);
  };
  RT.wholeRow = (d, P) => {
    whole = true;
    row(d, 1, P);
    whole = false;
    return P;
  };
  RT.wholeRow2 = (d, s, P) => {
    whole = true;
    row(d, s, P);
    whole = false;
    return P;
  };
  RT.across = across;
  RT.Prof = Prof;
  /* metres across the road to metres along world x: roads that run at an angle need more */
  const lat = (u, sec, sx) => u * (1 + (sec - 1) * ss(170, 14, u)) + sx * ss(320, 900, u);
  /* and back again, for places past 170 m */
  const unlat = (w, d, side) => {
    const sx = (smoothX(d) - roadX(d)) * (side ? 1 : -1);
    let u = w;
    for (let i = 0; i < 4; i++) u = w - sx * ss(320, 900, u);
    return u;
  };

  /* ---------- the ground material ---------- */
  /* six painted squares: 0 grass, 1 gravel, 2 sand, 3 rock face, 4 forest from above, 5 asphalt. uGA is colour and how rough (tex/ground.webp, groundm.webp),
     uGN slope, height and how open each spot is to the sky (tex/groundn.webp, groundm.webp) */
  /* three larger painted squares, 7 m across, seen from straight above: 0 meadow, 1 dry scrub, 2 fallen leaves. uTF is the root of a quarter of colour over average
     (tex/turf.webp), uTN is slope and how rough (tex/turfn.webp) */
  const uGA = { value: null },
    uGN = { value: null },
    uTF = { value: null },
    uTN = { value: null },
    uRD = { value: null };
  RT.loadGround = async () => {
    const [a, b, m, c, d, im, iw] = await Promise.all(
      ['ground', 'groundn', 'groundm', 'turf', 'turfn', 'road', 'roadw'].map(k => RT.image('tex/' + k + '.webp'))
    );
    uGA.value = RT.stack(a, m);
    uGN.value = RT.stack(b, m, 1);
    uTF.value = RT.stack(c);
    uTN.value = RT.stack(d);
    for (const u of [uGA, uGN, uTF, uTN]) u.value.anisotropy = 4;
    /* 76 m of old road seen from above: how far the nearest crack is, wear and stains (left and right half of tex/road.webp), and where rain stands (tex/roadw.webp) */
    const px = RT.pixels(im),
      pw = RT.pixels(iw),
      w = im.width / 2,
      h = im.height,
      o = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = (y * w + x) * 4,
          q = (y * w * 2 + x) * 4;
        o[k] = px[q];
        o[k + 1] = px[q + w * 4];
        o[k + 2] = pw[k];
        o[k + 3] = 255;
      }
    const t = (uRD.value = new T.DataTexture(o, w, h, T.RGBAFormat));
    t.wrapT = T.RepeatWrapping;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
  };
  const ROCKFN = `/* the beds of pink, orange and white limestone at Bryce, by height */
  vec3 rtPink(float y,float n){ y+=(n-.5)*5.; float a=texture2D(uNoise,vec2(y*.0117,.37)).r,b=texture2D(uNoise,vec2(y*.045,.71)).g,c=texture2D(uNoise,vec2(y*.13,.13)).r; vec3 o=mix(vec3(.72,.20,.062),vec3(.90,.44,.21),smoothstep(.36,.62,a*.5+b*.5)); return mix(o,vec3(.95,.76,.58),smoothstep(.52,.66,b*.55+c*.45+smoothstep(118.,168.,y)*.13)*.9); }
  /* a painted rock face laid on from the two sides, blended by which way the wall looks. adds slope, colour with roughness, and openness */
  uniform highp sampler2DArray uKA,uKN;
  void rtFace(vec3 p,vec2 w,float s,float k,float m,inout vec3 n,inout vec4 c,inout float o){
    if(m*w.x>.02){ vec2 q=vec2(p.z,-p.y)*s; vec3 a=texture(uKN,vec3(q,k)).xyz; float t=m*w.x; n+=vec3(0.,a.y*2.-1.,a.x*2.-1.)*t; o+=a.z*t; c+=texture(uKA,vec3(q,k))*t; }
    if(m*w.y>.02){ vec2 q=vec2(p.x+31.,-p.y)*s; vec3 a=texture(uKN,vec3(q,k)).xyz; float t=m*w.y; n+=vec3(a.x*2.-1.,a.y*2.-1.,0.)*t; o+=a.z*t; c+=texture(uKA,vec3(q,k))*t; } }
  /* the rock picture laid on from the two sides, blended by which way the face looks: x y z slope, w height */
  vec4 rtRock(vec3 p,vec2 w,float s){ vec3 a=texture(uGN,vec3(p.z*s,-p.y*s,3.)).xyz, b=texture(uGN,vec3(p.x*s,-p.y*s,3.)).xyz; a.xy=a.xy*2.-1.; b.xy=b.xy*2.-1.; return vec4(b.x*w.y,a.y*w.x+b.y*w.y,a.x*w.x,a.z*w.x+b.z*w.y); }`;
  /* the versions of the ground near the road and of the far ground: rows and columns skipped, and how far off each begins. The distance is along the road or away from it,
     whichever is more */
  const NEAR = {
      skip: [
        [1, 1],
        [2, 1],
        [4, 2],
        [8, 4]
      ],
      from: [0, 200, 640, 1500]
    },
    FAR = {
      skip: [
        [1, 1],
        [2, 2],
        [4, 4]
      ],
      from: [0, 2200, 6600]
    };
  const BOWL = [330, 170].map(m => ({
    skip: FAR.skip,
    from: [0, m, m * 2.6]
  })); /* the two sheets of the bowl at Bryce, by distance from the camera */
  /* the same in the shader: every point is on its way to the next version while it is still some way short of where that begins */
  const SLIDE = (V, u) => {
    const at = i => 'aM.' + 'xyz'[i];
    return (
      `float rd=max(abs(ah),abs(${u})*.9)/uStep; transformed.y+=` +
      V.from
        .slice(1)
        .map((m, i) => `(${at(i)}${i ? '-' + at(i - 1) : ''})*smoothstep(${(m * 0.72).toFixed(1)},${m.toFixed(1)},rd)`)
        .join('+') +
      ';'
    );
  };
  /* LAND: this surface may lie on the recorded land. vL.x is metres from the road, vL.y how far the recorded land has taken over (1 everywhere on the far pieces).
   vK is rockiness (plus for red layered rock, minus for grey), snow, and tree cover (minus where aspens may grow) */
  /* kind 0: rock models. 1: ground near the road. 2: far ground. 3: the bowl at Bryce */
  const groundShader = (kind, bowl = 0) => ({
    uniforms: Object.assign(
      { uGA, uGN, uTF, uTN },
      RT.rockU,
      kind ? RT.landU : {},
      kind === 3 ? RT.BOWL.parts[bowl].u : {}
    ),
    vpars:
      kind === 2
        ? 'attribute float aU,aIn; attribute vec2 aM; varying vec2 vL; uniform float uCarD,uStep; uniform vec2 uNearEnd;'
        : 'attribute vec3 aK; varying vec3 vK;' +
          (kind ? ' attribute vec2 aL; varying vec2 vL;' : '') +
          (kind === 1 ? ' attribute vec3 aM; uniform float uCarD,uStep;' : '') +
          (kind === 3 ? ' attribute vec2 aM; uniform float uStep;' : ''),
    vnormal: kind === 2 ? 'objectNormal=vec3(0.,1.,0.);' : '',
    vmain:
      kind === 2
        ? `vL=vec2(aU,1.); { float ah=-(modelMatrix*vec4(position,1.)).z-uCarD; ${SLIDE(FAR, 'aU')} transformed.y-=aIn*90.*(1.-smoothstep(uNearEnd.x-160.,uNearEnd.x+40.,ah))*smoothstep(uNearEnd.y-40.,uNearEnd.y+160.,ah); }`
        : 'vK = aK;' +
          (kind ? ' vL = aL;' : '') +
          (kind === 1
            ? ` if(aM!=vec3(0.)){ float ah=-(modelMatrix*vec4(position,1.)).z-uCarD; ${SLIDE(NEAR, 'aL.x')} }`
            : '') +
          (kind === 3
            ? ` { float ah=distance((modelMatrix*vec4(position,1.)).xz,cameraPosition.xz); ${SLIDE(BOWL[bowl], '0.')} }`
            : ''),
    fpars: `${kind === 2 ? 'const vec3 vK=vec3(0.);' : 'varying vec3 vK;'} ${kind ? 'varying vec2 vL; ' + LAND.pars : ''} ${kind === 3 ? 'uniform sampler2D uBN,uBS;' : ''} uniform highp sampler2DArray uGA,uGN,uTF,uTN; vec3 gN,uN; ${kind === 1 ? RT.RAIN : ''}
  /* a painted square laid out two ways, so that it does not repeat. m says which of the two lies here; both are read only where one runs into the other */
  vec3 rtTurf(vec2 p,float k,float m){ vec3 a=vec3(0.),b=a; if(m<.99) a=texture(uTF,vec3(p/7.,k)).rgb; if(m>.01) b=texture(uTF,vec3(vec2(p.x*.8+p.y*.6,p.y*.8-p.x*.6)/9.7+.37,k)).rgb; a=mix(a,b,m); return a*a*4.; }
  /* its shape: which way it leans (east, south) and how rough it is */
  vec3 rtTurfN(vec2 p,float k,float m){ vec3 a=vec3(.5),b=a; if(m<.99) a=texture(uTN,vec3(p/7.,k)).rgb; if(m>.01) b=texture(uTN,vec3(vec2(p.x*.8+p.y*.6,p.y*.8-p.x*.6)/9.7+.37,k)).rgb; vec2 n=vec2(a.x*2.-1.,1.-a.y*2.),q=vec2(b.x*2.-1.,1.-b.y*2.); return vec3(mix(n,vec2(q.x*.8-q.y*.6,q.y*.8+q.x*.6),m),mix(a.z,b.z,m)); }
  float lSun,lOpen,lGlow; ${ROCKFN}`,
    fcolor: `
  vec3 wp=vFogW+cameraPosition; float dist=length(vFogW); gN=vec3(0.); lSun=1.; lOpen=1.; lGlow=0.; gRo=.90; gSp=.7;
  vec4 nA=texture2D(uNoise,wp.xz*.0023); vec4 nB=texture2D(uNoise,wp.xz*.029); vec4 nC=texture2D(uNoise,wp.xz*.23);
  vec3 dc=diffuseColor.rgb; float rk=clamp(abs(vK.x),0.,1.), ly=smoothstep(.02,.3,vK.x), sn=vK.y, cv=min(abs(vK.z),1.), dry=0.;
  float gd=0.; if(vK.z<-.001) gd=rtSs(.50,.66,texture2D(uNoise,wp.xz*.0021).g*.62+texture2D(uNoise,wp.xz*.0071).r*.38);
  ${kind === 2 ? '' : `vec3 fN=rtUnit(cross(dFdx(vFogW),dFdy(vFogW))); if(dot(fN,-vFogW)<0.) fN=-fN; uN=normalize(mix(inverseTransformDirection(normalize(vNormal),viewMatrix),fN,ly*.30));`}
  ${
    kind === 3
      ? `{ /* pictures taken from above say little about a wall seen from the side, so there the shape itself and a blurred shade take over */ float wl=rtSs(.86,.50,uN.y); vec3 r=texture2D(uBN,vL).rgb*255.,ls=texture2D(uBS,vL,wl*5.6).rgb; vec2 n=vec2(r.r-128.,(r.b-r.r)*.9405)*.01; vec3 lN=vec3(n.x,sqrt(max(.03,1.-dot(n,n))),n.y); { vec2 h=ls.rb*16.+5.; vec2 e=vec2(.45,.45)+wl*1.1; lSun=mix(1.,smoothstep(h.x-e.x,h.x+e.y,uHour)*(1.-smoothstep(h.y-e.y,h.y+e.x,uHour)),uSunUp); lSun=mix(lSun,1.,wl*.35); } lOpen=ls.g; uN=normalize(mix(uN,lN,.8-.72*wl)); ly=1.; dry=1.; float fl=rtSs(.70,.90,uN.y+(nB.g-.5)*.22); rk=1.-fl*.85; cv=0.; gd=0.;
    dc=mix(rtPink(wp.y,nB.g),mix(vec3(.50,.17,.066),vec3(.30,.235,.095),smoothstep(110.,86.,wp.y+(nB.r-.5)*26.)),fl); }`
      : kind
        ? `{ float W=vL.y; if(W>.002){ vec2 m=rtMap(wp,vL.x), r=texture2D(uLR,m).rg*2.-1.; vec3 so=texture2D(uLC,m).rgb, lw=texture2D(uLW,m).rgb, ls=texture2D(uLS,m).rgb; vec3 lN=vec3(r.x,sqrt(max(.03,1.-dot(r,r))),r.y);
    float lap=fract(m.x), red=rtSs(.300,.330,lap)*rtSs(.855,.830,lap), cl=rtSs(.80,1.22,length(r)/lN.y+(nB.g-.5)*.3);
    dc=mix(dc,so,W); rk=mix(rk,cl,W); ly=mix(ly,red,W); sn=mix(sn,lw.g,W); cv=mix(cv,lw.r,W); gd=mix(gd,lw.b,W); dry=red; lSun=mix(1.,rtLit(ls.rb),W); lOpen=mix(1.,ls.g,W); uN=${kind === 2 ? 'lN' : 'normalize(mix(uN,lN,W))'}; } }`
        : ''
  }
  float steep=rtSs(.93,.62,uN.y);
  vec3 gc=dc*(.74+.30*nB.r+.22*nC.g*rtSs(260.,30.,dist)+.12*nA.g);
  /* close by: blades of grass, stones and sand */
  if(dist<260.&&rk*steep<.98){ float nf=(1.-smoothstep(150.,260.,dist))*(1.-rk*steep), mx=smoothstep(.45,.55,nB.r), sh=${kind === 1 ? 'rtSs(9.6,6.4,abs(vL.x)+(nC.r-.5)*3.4+(nB.g-.5)*3.)' : '0.'}; vec2 g=wp.xz*.34; float gw=smoothstep(.55,.86,dc.g/dc.r)*(1.-smoothstep(.30,.47,dc.b/dc.g))*(1.-sh);
    float sw=max(sh,smoothstep(.40,.60,nB.g+(nC.r-.5)*.3+(.5-smoothstep(.10,.30,dc.r-dc.b))*.35)); vec4 c=vec4(0.),n=vec4(0.); vec3 tn=vec3(0.,0.,.8); float hs=0.,tuft=0.;
    if(gw<.97){ if(sw<.98){ c=texture(uGA,vec3(g,2.))*(1.-sw); n=texture(uGN,vec3(g,2.))*(1.-sw); } if(sw>.02){ vec2 g1=g*.83; c+=texture(uGA,vec3(g1,1.))*sw; n+=texture(uGN,vec3(g1,1.))*sw; } hs=n.z; if(sh<.98){ vec3 tt=rtTurf(wp.xz,1.,mx); tuft=(1.-smoothstep(.18,.52,dot(tt,vec3(.3,.6,.1))))*(1.-sh); c.rgb*=mix(vec3(1.),tt,.9*(1.-sh)); tn=rtTurfN(wp.xz,1.,mx)*vec3(vec2(1.-sh),1.); c.a=mix(c.a,min(c.a,tn.z),1.-sh); } }
    if(gw>.03){ vec2 g2=mat2(.8,.6,-.6,.8)*g*.93; vec4 ga=texture(uGA,vec3(g2,0.)),a=vec4(rtTurf(wp.xz,0.,mx)*.5*mix(1.,ga.g*2.,.35),ga.a),b=texture(uGN,vec3(g2,0.)); vec3 t2=rtTurfN(wp.xz,0.,mx); a.a=mix(a.a,t2.z,.6); float w=smoothstep(.22,.66,gw+(b.z-.45)*.4-(hs-.5)*.35); c=mix(c,a,w); n=mix(n,b,w); tn=mix(tn,t2,w); tuft*=1.-w; }
    gc*=mix(vec3(1.),c.rgb*2.,nf*.94); /* little desert grasses are the colour of straw, whatever colour the soil is */ gc=mix(gc,mix(vec3(.21,.195,.095),vec3(.36,.27,.12),nB.b)*(.62+.8*n.a),tuft*nf*.72);
    gN=vec3(n.x*2.-1.,0.,1.-n.y*2.)*nf*.85+vec3(tn.x,0.,tn.y)*nf*1.05; gRo=mix(gRo,c.a,nf); gAo=mix(1.,n.a,nf); }
  float hr=.5;
  if(rk>.01){ float y=wp.y+(nA.r-.5)*22.+(nB.g-.5)*2.6, s1=texture2D(uNoise,vec2(y*.0105,.37)).r, s2=texture2D(uNoise,vec2(y*.047,.71)).g, s3=texture2D(uNoise,vec2(y*.15,.13)).r;
    /* rock: grey broken faces in the mountains, tall jointed walls and ledgy slopes in the red country, banded pink stone around Bryce */
    vec2 w=abs(uN.xz)+.02; w*=w; w*=w; w/=w.x+w.y; float mt=1.-ly, lp=fract(-wp.z/28000.), pk=ly*rtSs(.462,.474,lp)*rtSs(.624,.612,lp), wall=rtSs(.70,.48,uN.y); vec3 rn=vec3(0.); vec4 t=vec4(0.); float op=0.; ${kind === 3 ? '' : 'if(pk>.01) dc=mix(dc,rtPink(wp.y,nB.g)*mix(1.,dot(dc,vec3(.6,.9,.6)),.35),pk*steep*.9*rtSs(3600.,1300.,dist));'}
    rtFace(wp,w,1./160.,3.,mt,rn,t,op); rtFace(wp,w,1./128.,0.,(ly-pk)*wall,rn,t,op); rtFace(wp,w,1./64.,1.,(ly-pk)*(1.-wall),rn,t,op); rtFace(wp,w,1./48.,2.,pk,rn,t,op);
    if(dist<${kind === 2 ? '1400.' : '700.'}){ float nr=rtSs(${kind === 2 ? '1400.,500.' : '700.,120.'},dist)*.55; vec3 n2=vec3(0.); vec4 t2=vec4(0.); float o2=0.; rtFace(wp+57.,w,mix(1./23.,1./37.,mt),mt>.5?3.:pk>.5?2.:wall>.5?0.:1.,1.,n2,t2,o2); rn+=n2*nr; t.rgb*=mix(vec3(1.),t2.rgb*2.,nr); t.a=mix(t.a,min(t.a,t2.a)+.06,nr); op*=mix(1.,o2*1.25,nr); }
    hr=op; gN=mix(gN,rn*1.15,rk*(.45+.55*steep)); float st=mix((nA.g-.5)*.9,(s1-.5)*1.7+(s2-.5)*.9+(s3-.5)*.5*rtSs(500.,60.,dist),ly);
    vec3 rc=dc*(1.04+st*.42)*t.rgb*2.; rc=mix(rc,rc*mix(vec3(.86,.85,.88),vec3(.90,.76,.70),ly),clamp(-st*1.1,0.,.7)); lOpen*=mix(1.,.35+.75*op,rk);
    gc=mix(gc,mix(gc,rc,.35+.65*steep),rk); gRo=mix(gRo,t.a,rk*(.35+.65*steep)); gSp=mix(gSp,1.,rk); }
  /* snow lies on the gentler faces, fills the gullies and thins out lower down */
  if(sn>.01){ vec3 tN=normalize(uN+gN*.45); float snw=smoothstep(.36,.60,sn*1.22+(nB.g-.5)*.40+(nA.g-.5)*.18+(.5-hr)*.60)*smoothstep(.42,.68,tN.y+(.5-hr)*.36+(nC.r-.5)*.10*rtSs(700.,200.,dist)); gc=mix(gc,vec3(.83,.88,.97),snw); gN*=1.-.62*snw; gRo=mix(gRo,.48+.3*nC.b,snw); gSp=mix(gSp,1.,snw); gGl=snw*.6; }
  /* woods: leaf litter underfoot, and past the last single trees whole hillsides of them, each tree gold or green on its own */
  if(cv>.01){ float tr=texture2D(uNoise,wp.xz*.052+vec2(wp.y*.01)).b, far=smoothstep(250.,480.,dist);
    vec3 leaf=mix(vec3(.50,.29,.05),vec3(.40,.17,.04),smoothstep(.35,.8,nB.r)); vec3 fl=mix(gc,leaf*(.55+.9*nC.g),gd*.75)*(.42+1.1*tr); float ck=cv;
    if(dist<260.){ vec3 lt=rtTurf(wp.xz,2.,smoothstep(.45,.55,nB.r))*mix(vec3(.085,.060,.032),vec3(.33,.175,.030),gd)*(.62+.8*tr); fl=mix(fl,lt,(1.-smoothstep(150.,260.,dist))*.9); }
    ${
      kind
        ? `if(far>.01){ /* the pictures show trees standing up as seen from the side. Lay them square to the line of sight, turned in steps, each clump of trees on its own */
      vec3 dx=dFdx(vFogW)/128., dy=dFdy(vFogW)/128., q=wp/128.; float hl=length(vFogW.xz), aq=(floor(atan(vFogW.x,-vFogW.z)*2.8648+tr*1.3)-.15)*.34907, tl=(floor(-vFogW.y/hl*6.+nB.r*1.3)-.15)/6.; vec2 rt=vec2(cos(aq),sin(aq)), fw=vec2(sin(aq),-cos(aq));
      vec2 p=vec2(dot(q.xz,rt),-q.y-tl*dot(q.xz,fw)), gx=vec2(dot(dx.xz,rt),-dx.y-tl*dot(dx.xz,fw)), gy=vec2(dot(dy.xz,rt),-dy.y-tl*dot(dy.xz,fw));
      float lo=.5*log2(max(max(dot(gx,gx),dot(gy,gy))*1048576.,1.)), wd=mix(.07,.55,clamp(lo*.19,0.,1.)); vec2 p2=p+vec2(.37,.21); float k2=dry>.5&&gd<.02?2.:0.;
      vec4 t=vec4(0.); float ag=0.; if(gd>.02){ t=textureGrad(uWA,vec3(p,1.),gx,gy); ag=smoothstep(-wd,wd,gd*1.16-(1.-t.a)-.08); } if(ag<.99) t=mix(textureGrad(uWA,vec3(p2,k2),gx,gy),t,ag);
      vec3 n=vec3(0.); if(ag>.01) n=textureGrad(uWN,vec3(p,1.),gx,gy).rgb; if(ag<.99) n=mix(textureGrad(uWN,vec3(p2,k2),gx,gy).rgb,n,ag); float here=smoothstep(-wd,wd,cv*1.22-t.a-.10);
      n.xy=n.xy*2.-1.; float nz=sqrt(max(.05,1.-dot(n.xy,n.xy))); vec3 tN=vec3(rt.x*n.x-fw.x*nz,n.y,rt.y*n.x-fw.y*nz);
      vec3 c=t.rgb*t.rgb; c*=mix(vec3(.80,.88,.84)*(.80+.44*nB.r),mix(vec3(1.20,1.08,.95),vec3(1.25,.80,.55),smoothstep(.50,.74,nA.g+(nB.g-.5)*.4))*(.86+.30*nB.r),ag); c*=.20+.98*n.z;
      fl=mix(fl,c,far); ck=mix(cv,here,far); gN=mix(gN,mix(tN-uN,vec3(0.),.32),far*here); lGlow=ag*far*here; gRo=mix(gRo,.78,far*here); }`
        : ''
    }
    gc=mix(gc,fl,ck); gAo*=mix(1.,.55+.45*tr,ck*(1.-far)); }
  ${kind === 1 ? '/* rain soaks the verge: darker, and the stones shine */\n  { float wt=rtWet(wp.z); if(wt>.01){ wt*=rtSs(26.,7.,abs(vL.x)+(nC.r-.5)*6.); gc*=mix(1.,.62,wt); gRo=mix(gRo,max(gRo*.8,.52),wt); gSp=mix(gSp,1.,wt); } }' : ''}
  diffuseColor.rgb=gc;`,
    fnormal: `
  { vec3 q=normalize(uN+gN); q=normalize(q+(vec3(nB.r,nC.r,nB.g)-.5)*.16*(1.-lGlow)); normal=normalize((viewMatrix*vec4(q,0.)).xyz); }`,
    flight: `reflectedLight.directDiffuse*=lSun; gSh*=lSun; gAo*=lOpen; reflectedLight.indirectDiffuse*=(.24+.76*lOpen)*(.3+.7*gAo/max(lOpen,.05));`,
    fend: `if(lGlow>.01) outgoingLight+=diffuseColor.rgb*uGlow*pow(max(dot(normalize(vFogW),uSun),0.),3.)*lGlow*lSun*.9;`
  });
  const GROUND = groundShader(0),
    ground = RT.lit('ground', groundShader(1)),
    rockMat = RT.lit('rockface', GROUND),
    groundFar = RT.lit('groundfar', Object.assign({ vc: false }, groundShader(2))),
    bowlMat = [0, 1].map(k => RT.lit('bowl', Object.assign({ vc: false }, groundShader(3, k))));
  bowlMat.forEach(RT.sample);

  /* ---------- the road surface: asphalt, wear, tar seams and paint are all drawn by the shader ---------- */
  const road = RT.lit('road', {
    vpars: 'attribute vec4 aR; varying vec4 vR;',
    vmain: 'vR = aR;',
    uniforms: { uGA, uGN, uRD },
    fpars: `${RT.RAIN}
${RT.MIRROR}
varying vec4 vR; uniform highp sampler2DArray uGA,uGN; uniform sampler2D uRD; vec3 gN; float gDamp,gPool,gEd; float rtLine(float x,float w){float f=fwidth(x);return clamp((w-abs(x))/f+.5,0.,1.)*min(1.,2.4*w/f);}`,
    fcolor: `
  float u=vR.x,s=vR.y; float dist=length(vFogW); float dk=rtSs(180.,20.,dist);
  vec4 a1=texture2D(uNoise,vec2(u*.09,s*.045)), a2=texture2D(uNoise,vec2(u*.7,s*.7)), a3=texture2D(uNoise,vec2(u*.02,s*.0045));
  vec3 dust=diffuseColor.rgb; gN=vec3(0.); vec4 tA=vec4(.5,.5,.5,.70),tG=vec4(.5,.5,.5,.85); float gh=.4; vec2 gq=vec2(u,s)*.31; float on=abs(u);
  if(dk>.01&&on>3.9){ gh=mix(gh,texture(uGN,vec3(gq,1.)).z,dk); }
  /* the edge crumbles: stones lie over the tar where they are tall enough */
  float e0=on+(a1.b-.5)*.62+(a2.r-.5)*.26-4.5+(gh-.4)*.9*dk, ed=smoothstep(-.10,.10,e0);
  if(dk>.01){ if(ed<.99){ vec2 q=vec2(u,s)*.625; tA=mix(tA,texture(uGA,vec3(q,5.)),dk); vec4 n=texture(uGN,vec3(q,5.)); n.xy=n.xy*2.-1.; gN=vec3(n.x,0.,-n.y)*(1.-ed)*dk*.7; gAo=mix(1.,n.a,dk*(1.-ed)); } if(ed>.01){ tG=mix(tG,texture(uGA,vec3(gq,1.)),dk); vec4 n=texture(uGN,vec3(gq,1.)); n.xy=n.xy*2.-1.; gN+=vec3(n.x,0.,-n.y)*ed*dk*.9; gAo*=mix(1.,n.a,dk*ed); } }
  /* each length of the painted strip is laid one of four ways round, and some are more cracked than others, so it is a long time before the same stretch comes back */
  float sk=s/76.25; vec3 sh=fract(sin((floor(sk)+vec3(1.,31.,67.))*12.9898)*43758.5453); vec2 sg=vec2(u/9.6,sk); vec3 rd=textureGrad(uRD,vec2(clamp(u*(step(.5,sh.x)*2.-1.)/9.6+.5,.003,.997),sh.y>.5?fract(sk):1.-fract(sk)),dFdx(sg),dFdy(sg)).rgb;
  vec3 asph=mix(vec3(.150,.143,.134),vec3(.228,.212,.192),vR.z)*(.95+.07*a3.r+.03*a1.g)*(1.+(rd.y-.5)*1.7)*mix(vec3(1.),tA.rgb*2.,.62);
  gRo=clamp(tA.a+(rd.y-.5)*.7,.5,.95); gSp=.6;
  float solid=smoothstep(.45,.55,vR.w); float dash=step(mod(s,12.),3.4);
  float yl=max(rtLine(u-.16,.055)*mix(dash,1.,solid),rtLine(u+.16,.055)*solid);
  float wear=(.70+.45*smoothstep(.25,.6,a1.g+a2.b*.3))*(.70+.60*tA.g)*(.55+.9*rd.y);
  float pt=clamp(yl*wear,0.,1.)*.94; asph=mix(asph,vec3(.78,.50,.05),pt);
  float wh=rtLine(on-3.62,.06); float pw=clamp(wh*wear,0.,1.)*.92; asph=mix(asph,vec3(.74,.74,.70),pw); pt=max(pt,pw); gRo=mix(gRo,.55,pt); gRt=pt*1.6; /* glass beads in the paint */
  /* cracks, most of them filled with tar */
  float cd=rd.x*rd.x*.32-.02,cf=max(fwidth(cd),.003),ck=clamp((.024-cd)/cf+.5,0.,1.)*min(1.,.052/cf); float jt=rtLine((fract(sk+.5)-.5)*76.25+(a2.g-.5)*.10,.016)*.7;
  float tr=max(ck*smoothstep(-.15,.75,sh.z),jt)*mix(.42,.86,vR.z)*(.8+.4*a1.r); asph=mix(asph,vec3(.026,.025,.026)+.02*a2.b,tr); gRo=mix(gRo,.34,clamp(tr,0.,1.)); gN*=1.-.7*clamp(tr,0.,1.);
  vec3 grv=dust*(.72+.34*a2.b+.22*a1.r)*tG.rgb*2.; float drift=smoothstep(3.1,4.6,on+(a3.g-.5)*2.2)*.55;
  gRo=mix(mix(gRo,.92,drift*vR.z),tG.a,ed); gEd=ed; gDamp=gPool=0.;
  diffuseColor.rgb=mix(mix(asph,dust*.8*mix(1.,tG.g*2.,.5),drift*vR.z),grv,ed);
  /* after rain: dark damp asphalt, and pools where the road dips. The farther you look the more they run together */
  { float wt=rtWet(vFogW.z+cameraPosition.z); if(wt>.01){ float lv=.86-.33*wt,dp=rd.z+(a2.r-.5)*.05+(gh-.4)*.12*ed,sf=.012+fwidth(rd.z)*.7; gPool=smoothstep(lv-sf,lv+sf,dp)*(1.-ed*.55)*min(1.,wt*2.); gDamp=min(1.,wt*1.6)*mix(1.,.55+.45*smoothstep(lv-.34,lv-.04,dp),.55)*(1.-.45*ed);
    diffuseColor.rgb*=mix(1.,.46,gDamp); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.72,.74,.78),gPool); gRo=mix(mix(gRo,.40,gDamp),.09,gPool); gN*=1.-.35*gDamp-.63*gPool; gRt*=1.-.8*gPool; gAo=mix(gAo,1.,gPool); } }`,
    fnormal: `normal=normalize(normal+(texture2D(uNoise,vR.xy*.5).rgb-.5)*.035*(1.-gPool)+(viewMatrix*vec4(gN,0.)).xyz);`,
    flight: 'gSh*=1.-.8*uNight*gDamp; /* the pools show the moon itself */',
    fend: `{ vec3 vd=normalize(vFogW),up=inverseTransformDirection(normalize(vNormal),viewMatrix),rf=reflect(vd,up); float gz=clamp(1.+dot(vd,up),0.,1.),g2=gz*gz,g4=g2*g2;
    /* a low sun lies along a dry road as a soft sheen */
    float dry=(1.-gEd)*(1.-gDamp); outgoingLight+=(uGlow*pow(max(dot(rf,uSun),0.),22.)*.34*g4*g2+rtHaze(rf)*g4*g4*.09)*dry;
    /* the film of water on top shows the world upside down: clear in the pools, broken up by the stones where it is only damp */
    if(gDamp>.01){ float D=length(vFogW); vec3 wn=inverseTransformDirection(normal,viewMatrix)-up; vec2 bump=vec2(dot(wn,normalize(vec3(-vd.z,0.,vd.x))),0.); vec3 rp=texture2D(uNoise,vR.xy*.33+uTime*.02).rgb-.5; bump+=rp.xy*.012*gPool;
      float bl=mix(mix(.62,.40,g4),.03,gPool); vec3 sk=rtSky(normalize(vec3(rf.x,abs(rf.y)+.03,rf.z))); if(uMirK.w>.001) sk=mix(sk,rtMirror(vFogW+cameraPosition,(bump*.10+vec2(0.,dot(wn,vd)*-.22))*rtSs(140.,10.,D),bl),uMirK.w);
      float fr=(.022+.978*g4*gz)*mix(.82,1.,gPool)*mix(.62,1.,max(gPool,g4)); outgoingLight=outgoingLight*(1.-fr*gDamp)+sk*sk*fr*gDamp*1.12; } }`
  });

  /* ---------- near ground, one piece per 128 m ---------- */
  const RU = [-6.6, -5, -4.2, -2, 0, 2, 4.2, 5, 6.6],
    RN = RU.length;
  const dustC = [
      lin(0xa08d72),
      lin(0x9a8a7c),
      lin(0xb9764c),
      lin(0xbd8055),
      lin(0xc99066),
      lin(0xc4703f),
      lin(0xb89468)
    ],
    sunC = [0.05, 0.1, 0.55, 0.5, 0.7, 0.9, 0.75];
  const mkIndex = (rows, cols, flip, base, out) => {
    for (let r = 0; r < rows; r++)
      for (let j = 0; j < cols; j++) {
        const a = base + r * (cols + 1) + j,
          b = a + 1,
          c = a + cols + 1,
          e = c + 1;
        flip ? out.push(a, b, c, b, e, c) : out.push(a, c, b, b, c, e);
      }
  };
  /* ---------- how finely the ground is drawn ---------- */
  /* Every sheet of ground can also be drawn in plainer versions, which use only every sr-th row and sc-th column of its points. Along the rim they still use every one,
     so that sheets of different fineness meet without a gap. id gives the number of the point in row r, column c.
     Before a sheet changes to its next version, the points that version leaves out have slid onto it (aM and uStep in the shader), so the change itself cannot be seen */
  const plain = (rows, cols, [sr, sc], flip, id, out = []) => {
    const lines = (n, s) => {
        const o = [];
        for (let i = 0; i < n; i += s) o.push(i);
        o.push(n);
        return o;
      },
      A = lines(rows, sr),
      B = lines(cols, sc),
      a = A.length - 2,
      b = B.length - 2;
    /* all triangles the same way round */
    const tri = (p, q, t) => {
      const k = (q[0] - p[0]) * (t[1] - p[1]) - (q[1] - p[1]) * (t[0] - p[0]);
      if (k) k > 0 !== flip ? out.push(id(...p), id(...q), id(...t)) : out.push(id(...p), id(...t), id(...q));
    };
    const cell = (r0, r1, c0, c1) => {
      tri([r0, c0], [r1, c0], [r0, c1]);
      tri([r0, c1], [r1, c0], [r1, c1]);
    };
    if (sr * sc === 1) {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cell(r, r + 1, c, c + 1);
      return out;
    }
    for (let i = 1; i < a; i++) for (let j = 1; j < b; j++) cell(A[i], A[i + 1], B[j], B[j + 1]);
    /* the seam between the rim, point by point, and the first line inside it */
    const zip = (P, Q, k) => {
      let i = 0,
        j = 0;
      while (i < P.length - 1 || j < Q.length - 1)
        if (j === Q.length - 1 || (i < P.length - 1 && P[i][k] + P[i + 1][k] <= Q[j][k] + Q[j + 1][k]))
          tri(P[i], P[++i], Q[j]);
        else tri(P[i], Q[j], Q[++j]);
    };
    const all = n => Array.from({ length: n + 1 }, (_, i) => i),
      inR = A.slice(1, -1),
      inC = B.slice(1, -1);
    for (const [r, q] of [
      [0, A[1]],
      [rows, A[a]]
    ])
      zip(
        all(cols).map(c => [r, c]),
        inC.map(c => [q, c]),
        1
      );
    for (const [c, q] of [
      [0, B[1]],
      [cols, B[b]]
    ])
      zip(
        all(rows).map(r => [r, c]),
        inR.map(r => [r, q]),
        0
      );
    return out;
  };
  /* how far each point has to move, up or down, to lie on every plainer version */
  const slide = function* (rows, cols, V, h, u, put) {
    for (let l = 1; l < V.skip.length; l++) {
      const [sr, sc] = V.skip[l];
      for (let r = 0; r <= rows; r++) {
        const r0 = r - (r % sr),
          r1 = Math.min(rows, r0 + sr),
          f = r1 > r0 ? (r - r0) / (r1 - r0) : 0;
        for (let c = 0; c <= cols; c++) {
          const c0 = c - (c % sc),
            c1 = Math.min(cols, c0 + sc),
            u0 = u(r, c0),
            g = c0 === c ? 0 : (u(r, c) - u0) / (u(r, c1) - u0 || 1);
          put(
            r,
            c,
            l - 1,
            f || g ? lerp(lerp(h(r0, c0), h(r0, c1), g), lerp(h(r1, c0), h(r1, c1), g), f) - h(r, c) : 0
          );
        }
      }
      yield;
    }
  };
  const version = (V, dist) => {
    let l = V.from.length - 1;
    while (V.from[l] * U.uStep.value > dist) l--;
    return l;
  };
  const u16 = a => new T.BufferAttribute(new Uint16Array(a), 1);
  const groundIndex = NEAR.skip.map(s => {
    const o = [],
      N = (R + 1) * M;
    plain(R, M - 1, s, false, (r, c) => r * M + c, o);
    plain(R, M - 1, s, true, (r, c) => N + r * M + c, o);
    return u16(o);
  });
  const roadIndex = (() => {
    const o = [];
    mkIndex(R, RN - 1, true, 0, o);
    return new T.BufferAttribute(new Uint16Array(o), 1);
  })();
  const rowsBuf = [0, 1].map(() => Array.from({ length: R + 3 }, Prof)),
    tmpX = [new Float32Array((R + 3) * M), new Float32Array((R + 3) * M)],
    tmpH = [new Float32Array((R + 3) * M), new Float32Array((R + 3) * M)];

  class Chunk {
    constructor() {
      const n = (R + 1) * M * 2,
        g = (this.g = new T.BufferGeometry()),
        r = (this.r = new T.BufferGeometry());
      for (const [k, s] of [
        ['position', 3],
        ['normal', 3],
        ['color', 3],
        ['aK', 3],
        ['aL', 2],
        ['aM', 3]
      ])
        g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * s), s).setUsage(T.DynamicDrawUsage));
      for (const [k, s] of [
        ['position', 3],
        ['normal', 3],
        ['color', 3],
        ['aR', 4]
      ])
        r.setAttribute(k, new T.BufferAttribute(new Float32Array((R + 1) * RN * s), s).setUsage(T.DynamicDrawUsage));
      g.setIndex(groundIndex[(this.l = 0)]);
      r.setIndex(roadIndex);
      this.mesh = new T.Mesh(g, ground);
      this.road = RT.unseen(new T.Mesh(r, road));
      this.mesh.receiveShadow = this.road.receiveShadow = true;
      this.mesh.frustumCulled = this.road.frustumCulled = false;
      this.group = new T.Group();
      this.group.add(this.mesh, this.road);
      this.group.matrixAutoUpdate = false;
      this.W = [new Float32Array((R + 1) * M), new Float32Array((R + 1) * M)];
      this.H = [new Float32Array((R + 1) * M), new Float32Array((R + 1) * M)];
      this.live = [];
    }
    *build(i) {
      this.i = i;
      const d0 = (this.d0 = i * CL),
        x0 = (this.x0 = roadX(d0)),
        G = this.g.attributes,
        p = G.position.array,
        nn = G.normal.array,
        c = G.color.array,
        k = G.aK.array,
        l2 = G.aL.array;
      for (let side = 0; side < 2; side++) {
        const s = side ? 1 : -1,
          X = tmpX[side],
          H = tmpH[side],
          W = this.W[side],
          HH = this.H[side];
        for (let r = 0; r < R + 3; r++) {
          const d = d0 + (r - 1) * RS,
            o = row(d, s, rowsBuf[side][r]),
            x = roadX(d),
            sec = 1 / Math.cos(roadT(d)),
            sx = (smoothX(d) - x) * s;
          for (let j = 0; j < M; j++) {
            const w = lat(o.u[j], sec, sx);
            X[r * M + j] = x + s * w - x0;
            H[r * M + j] = o.h[j];
            if (r > 0 && r < R + 2) {
              W[(r - 1) * M + j] = w;
              HH[(r - 1) * M + j] = o.h[j];
            }
          }
          if (r % 5 === 4) yield;
        }
        const base = side * (R + 1) * M;
        for (let r = 1; r < R + 2; r++) {
          const o = rowsBuf[side][r];
          for (let j = 0; j < M; j++) {
            const q = r * M + j,
              v = (base + (r - 1) * M + j) * 3,
              h = H[q];
            p[v] = X[q];
            p[v + 1] = h;
            p[v + 2] = -(r - 1) * RS;
            const ax = X[q + M] - X[q - M],
              ay = H[q + M] - H[q - M],
              az = -2 * RS,
              l = q - (j > 0 ? 1 : 0),
              m = q + (j < M - 1 ? 1 : 0),
              bx = X[m] - X[l],
              by = H[m] - H[l];
            let nx = ay * 0 - az * by,
              ny = az * bx - ax * 0,
              nz = ax * by - ay * bx;
            if (ny < 0) {
              nx = -nx;
              ny = -ny;
              nz = -nz;
            }
            const L = Math.hypot(nx, ny, nz) || 1;
            nn[v] = nx / L;
            nn[v + 1] = ny / L;
            nn[v + 2] = nz / L;
            for (let e = 0; e < 3; e++) {
              c[v + e] = o.c[j * 3 + e];
              k[v + e] = o.k[j * 3 + e];
            }
            const z = (v / 3) * 2;
            l2[z] = s * o.u[j];
            l2[z + 1] = o.cut ? 0 : ss(o.t0, o.t1, o.u[j]);
          }
        }
        yield;
      }
      for (let side = 0; side < 2; side++) {
        const N = side * (R + 1) * M,
          m = G.aM.array;
        yield* slide(
          R,
          M - 1,
          NEAR,
          (r, c) => p[(N + r * M + c) * 3 + 1],
          (r, c) => rowsBuf[side][r + 1].u[c],
          (r, c, l, y) => (m[(N + r * M + c) * 3 + l] = y)
        );
      }
      for (const a of ['position', 'normal', 'color', 'aK', 'aL', 'aM']) G[a].needsUpdate = true;
      this.xa = this.ra = 1e9;
      this.xb = this.rb = -1e9;
      for (let v = 0; v < p.length; v += 3) {
        if (p[v] < this.xa) this.xa = p[v];
        if (p[v] > this.xb) this.xb = p[v];
      }
      /* road ribbon */
      const Q = this.r.attributes,
        rp = Q.position.array,
        rn = Q.normal.array,
        rc = Q.color.array,
        ra = Q.aR.array,
        b = {};
      for (let r = 0; r <= R; r++) {
        const d = d0 + r * RS,
          x = roadX(d),
          y = roadY(d),
          sec = 1 / Math.cos(roadT(d)),
          bk = roadBank(d),
          S = RT.roadS(d);
        biome(d, b);
        const dc = mixc(dustC[b.a], dustC[b.b], b.t),
          su = lerp(sunC[b.a], sunC[b.b], b.t);
        const solid = ss(0.0016, 0.003, Math.abs(RT.roadC(d)) + Math.abs(RT.roadC(d + 60)) * 0.5);
        const gy = ((roadY(d + 3) - roadY(d - 3)) / 6) * Math.cos(roadT(d));
        for (let j = 0; j < RN; j++) {
          const u = RU[j],
            v = r * RN + j,
            a = Math.abs(u),
            h = y - bk * u - (a > 4.9 ? (a > 6 ? 0.34 : 0.05) : 0.012 * a);
          rp[v * 3] = x + u * sec - x0;
          this.ra = Math.min(this.ra, rp[v * 3]);
          this.rb = Math.max(this.rb, rp[v * 3]);
          rp[v * 3 + 1] = h;
          rp[v * 3 + 2] = -r * RS;
          const L = Math.hypot(bk, 1, gy);
          rn[v * 3] = bk / L;
          rn[v * 3 + 1] = 1 / L;
          rn[v * 3 + 2] = gy / L;
          rc[v * 3] = dc[0];
          rc[v * 3 + 1] = dc[1];
          rc[v * 3 + 2] = dc[2];
          ra[v * 4] = u;
          ra[v * 4 + 1] = S % 7320;
          ra[v * 4 + 2] = su;
          ra[v * 4 + 3] = solid;
        }
      }
      /* keep the running length continuous inside a piece when it wraps */
      if (ra[1] > ra[R * RN * 4 + 1])
        for (let v = 0; v < (R + 1) * RN; v++) if (ra[v * 4 + 1] < 3660) ra[v * 4 + 1] += 7320;
      for (const a of ['position', 'normal', 'color', 'aR']) Q[a].needsUpdate = true;
      this.group.position.set(x0, 0, -d0);
      this.group.updateMatrix();
      this.group.matrixWorldNeedsUpdate = true;
    }
    /* colour of the ground at trip distance d, u metres from the road */
    shade(d, side, u, o) {
      const r = clamp(Math.round((d - this.d0) / RS), 0, R),
        b = side * (R + 1) * M + r * M,
        L = this.g.attributes.aL.array,
        C = this.g.attributes.color.array;
      let j = 0;
      while (j < M - 1 && Math.abs(L[(b + j) * 2]) < u) j++;
      const v = (b + j) * 3;
      o[0] = C[v];
      o[1] = C[v + 1];
      o[2] = C[v + 2];
      return o;
    }
    /* height of the ground at trip distance d, w metres of world x from the centre line on side 0 (left) or 1 (right) */
    height(d, side, w) {
      const f = clamp((d - this.d0) / RS, 0, R - 0.0001),
        r = Math.floor(f),
        t = f - r,
        W = this.W[side],
        H = this.H[side];
      const g = r => {
        let lo = r * M,
          hi = lo + M - 1;
        if (w <= W[lo]) return H[lo];
        if (w >= W[hi]) {
          const e = d - this.d0,
            q = this.d0 + e,
            y = side ? RT.bowlY(q, unlat(w, q, side)) : null;
          if (y !== null) return y;
          return landH(q, (side ? 1 : -1) * unlat(w, q, side)) + baseY(q);
        }
        while (hi - lo > 1) {
          const c = (lo + hi) >> 1;
          if (W[c] <= w) lo = c;
          else hi = c;
        }
        return lerp(H[lo], H[hi], (w - W[lo]) / (W[hi] - W[lo] || 1));
      };
      return lerp(g(r), g(r + 1), t);
    }
  }

  /* ---------- far ground, one piece per 768 m, all from the recorded land ---------- */
  /* each piece is cut into three strips a side, so that only what the camera can see is drawn. Farther off each side is one strip */
  const FL = 768,
    FR = 48,
    FS = FL / FR,
    FU = [3, 14, 30, 50, 75, 105];
  {
    const n = 115,
      q = Math.log(7300 / 140) / (n - 1);
    for (let i = 0; i < n; i++) FU.push(140 * Math.exp(q * i));
  }
  const FM = FU.length,
    FN = (FR + 1) * FM,
    BANDS = [
      [0, 56],
      [56, 88],
      [88, 120],
      [0, 120]
    ],
    ONE = 2160; /* farther than this a side is one strip */
  /* farIndex[side][strip][version] */
  const farIndex = [0, 1].map(sd =>
    BANDS.map(([a, b]) =>
      FAR.skip.map(s => {
        const o = plain(FR, b - a, s, !!sd, (r, c) => sd * FN + r * FM + a + c);
        /* the ground under the road joins the two sides */
        if (sd && !a)
          for (let r = 0; r < FR; r++) {
            const p = r * FM,
              q = FN + r * FM;
            o.push(p, q, p + FM, q, q + FM, p + FM);
          }
        return u16(o);
      })
    )
  );
  class FarChunk {
    constructor() {
      const n = FN * 2;
      this.at = {
        position: new T.BufferAttribute(new Float32Array(n * 3), 3),
        aU: new T.BufferAttribute(new Float32Array(n), 1),
        aIn: new T.BufferAttribute(new Float32Array(n), 1),
        aM: new T.BufferAttribute(new Float32Array(n * 2), 2)
      };
      for (const a of Object.values(this.at)) a.setUsage(T.DynamicDrawUsage);
      {
        const U1 = this.at.aU.array;
        for (let v = 0; v < n; v++) U1[v] = FU[v % FM] * (v < FN ? -1 : 1);
      }
      this.group = new T.Group();
      this.group.matrixAutoUpdate = false;
      this.parts = farIndex.flatMap(side =>
        side.map(ix => {
          const g = new T.BufferGeometry();
          for (const k in this.at) g.setAttribute(k, this.at[k]);
          g.setIndex(ix[0]);
          const m = new T.Mesh(g, groundFar);
          m.matrixAutoUpdate = m.frustumCulled = false;
          this.group.add(m);
          return { m, ix, l: 0 };
        })
      );
    }
    *build(i) {
      this.i = i;
      const d0 = (this.d0 = i * FL),
        x0 = smoothX(d0),
        p = this.at.position.array,
        inn = this.at.aIn.array;
      for (let sd = 0; sd < 2; sd++) {
        const s = sd ? 1 : -1,
          part = BANDS.map((_, k) => Object.assign(this.parts[sd * 4 + k], { xa: 1e9, xb: -1e9 }));
        for (let r = 0; r <= FR; r++) {
          const d = d0 + r * FS,
            X = smoothX(d),
            x = roadX(d),
            sec = 1 / Math.cos(roadT(d)),
            y0 = baseY(d),
            end = LAND.edge(d, s) + EDGE,
            gone = bendCut(d, s),
            bowl = bowlAt(d, s) ? RT.rimOf(d) + 3 : 1e9;
          for (let j = 0, v = sd * FN + r * FM; j < FM; j++, v++) {
            const u = FU[j],
              w = x + s * lat(u, sec, (X - x) * s) - x0,
              h = landH(d, u * s) + y0 - (u < 14 ? 2 : 0);
            p[v * 3] = w;
            p[v * 3 + 1] = h;
            p[v * 3 + 2] = -r * FS;
            /* how far to sink out of the way of finer ground: under the ground near the road, and deep down where the gorge or the bowl at Bryce has its own */
            inn[v] = (gone && u < 1120) || (u > bowl && u < 845) ? 6.7 : 1 - ss(end - 75, end - 15, u);
            for (let k = 0; k < 4; k++)
              if (j >= BANDS[k][0] && j <= BANDS[k][1]) {
                part[k].xa = Math.min(part[k].xa, w);
                part[k].xb = Math.max(part[k].xb, w);
              }
          }
          if (r % 6 === 5) yield;
        }
        yield;
        const N = sd * FN,
          m = this.at.aM.array;
        yield* slide(
          FR,
          FM - 1,
          FAR,
          (r, c) => p[(N + r * FM + c) * 3 + 1],
          (r, c) => FU[c],
          (r, c, l, y) => (m[(N + r * FM + c) * 2 + l] = y)
        );
      }
      for (const k of ['position', 'aIn', 'aM']) this.at[k].needsUpdate = true;
      this.group.position.set(x0, 0, -d0);
      this.group.updateMatrix();
      this.group.matrixWorldNeedsUpdate = true;
    }
  }

  /* ---------- keeps the right pieces alive around the car ---------- */
  const AHEAD = 27,
    BEHIND = 3,
    FAHEAD = 10,
    FBEHIND = 2;
  const world = (RT.world = {
    chunks: new Map(),
    pool: [],
    fars: new Map(),
    fpool: [],
    scene: null,
    plant: null,
    offChunk: null
  });
  /* long work is written as generators and run for a few milliseconds at a time, so driving stays smooth */
  let job = null;
  const now = () => performance.now();
  const spin = (it, end) => {
    do {
      if (it.next().done) return true;
    } while (now() < end);
    return false;
  };
  RT.updateGround = (d, ms = 2) => {
    const c = Math.floor(d / CL),
      f = Math.floor(d / FL),
      end = now() + ms;
    let all = false;
    for (const [i, k] of world.chunks)
      if (i < c - BEHIND || i > c + AHEAD) {
        world.chunks.delete(i);
        world.scene.remove(k.group);
        world.offChunk(k);
        world.pool.push(k);
      }
    for (const [i, k] of world.fars)
      if (i < f - FBEHIND || i > f + FAHEAD) {
        world.fars.delete(i);
        world.scene.remove(k.group);
        world.fpool.push(k);
      }
    if (job && (job.near ? job.i < c - BEHIND || job.i > c + AHEAD : job.i < f - FBEHIND || job.i > f + FAHEAD)) {
      if (job.near) {
        world.offChunk(job.k);
        world.pool.push(job.k);
      } else world.fpool.push(job.k);
      job = null;
    }
    do {
      if (!job) {
        let i = c;
        while (i <= c + AHEAD && world.chunks.has(i)) i++;
        if (i > c + AHEAD) {
          i = c - 1;
          while (i >= c - BEHIND && world.chunks.has(i)) i--;
          if (i < c - BEHIND) i = null;
        }
        let j = f - FBEHIND;
        while (j <= f + FAHEAD && world.fars.has(j)) j++;
        if (j > f + FAHEAD) j = null;
        if (j !== null && (i === null || i > c + 6)) {
          const k = world.fpool.pop() || new FarChunk();
          job = { i: j, k, it: k.build(j) };
        } else if (i !== null) {
          const k = world.pool.pop() || new Chunk();
          job = {
            near: true,
            i,
            k,
            it: (function* () {
              yield* k.build(i);
              yield* world.plant(k, false);
            })()
          };
        } else {
          all = true;
          break;
        }
      }
      if (spin(job.it, end)) {
        const { k, i, near } = job;
        job = null;
        (near ? world.chunks : world.fars).set(i, k);
        world.scene.add(k.group);
      }
    } while (now() < end);
    U.uCarD.value = d;
    let e = c;
    while (world.chunks.has(e + 1)) e++;
    let b = c;
    while (world.chunks.has(b - 1)) b--;
    U.uNearEnd.value.set((e + 1) * CL - d, b * CL - d);
    return all ? 0 : 1; /* 1: there is more to build */
  };
  /* before every picture (seen.js): which sheets are in it, and each in the version for its distance */
  let look = 1;
  RT.seenGround = force => {
    /* at an overlook there is time to look closely */
    const want = RT.camState && RT.camState.vista ? 2.6 : 1;
    look = force ? want : look + (want - look) * 0.05;
    const d = U.uCarD.value,
      fine = look / RT.wedge.lens,
      away = (k, L) => Math.max(0, k.d0 - d, d - k.d0 - L);
    U.uStep.value = fine;
    for (const k of world.chunks.values()) {
      const z = k.group.position.z;
      k.mesh.visible = RT.inView(k.x0 + k.xa, k.x0 + k.xb, z - CL, z);
      k.road.visible = RT.inView(k.x0 + k.ra, k.x0 + k.rb, z - CL, z);
      const l = version(NEAR, away(k, CL));
      if (l !== k.l) k.g.setIndex(groundIndex[(k.l = l)]);
    }
    for (const k of world.fars.values()) {
      const a = away(k, FL),
        one = a > ONE * fine,
        x = k.group.position.x,
        z = k.group.position.z;
      k.parts.forEach((q, i) => {
        q.m.visible = (i % 4 === 3) === one && RT.inView(x + q.xa, x + q.xb, z - FL, z);
        if (!q.m.visible) return;
        const l = version(FAR, Math.max(a, FU[BANDS[i % 4][0]] * 0.9));
        if (l !== q.l) q.m.geometry.setIndex(q.ix[(q.l = l)]);
      });
    }
  };
  /* other long jobs, such as carving the gorge */
  const jobs = [];
  RT.addJob = it => jobs.push(it);
  RT.runJobs = ms => {
    const end = now() + ms;
    while (jobs.length && now() < end) if (spin(jobs[0], end)) jobs.shift();
    return jobs.length;
  };
  /* ground height at trip distance d and u metres right of the centre line, measured square to the road */
  RT.groundAt = (d, u) => {
    const k = world.chunks.get(Math.floor(d / CL));
    if (!k) return roadY(d);
    const a = Math.abs(u);
    if (a < 4.9) return roadY(d) - roadBank(d) * u;
    const s = u > 0 ? 1 : 0,
      sec = 1 / Math.cos(roadT(d)),
      w = lat(a, sec, (smoothX(d) - roadX(d)) * (s ? 1 : -1)),
      g = k.height(d, s, w);
    return a < 6.4 ? lerp(roadY(d) - roadBank(d) * u, g, (a - 4.9) / 1.5) : g;
  };
  RT.worldX = (d, u) => {
    const s = u < 0 ? -1 : 1,
      a = Math.abs(u),
      x = roadX(d);
    return x + s * lat(a, 1 / Math.cos(roadT(d)), (smoothX(d) - x) * s);
  };

  Object.assign(RT, {
    Chunk,
    CL,
    RS,
    R,
    M,
    lakeE,
    lakeY,
    LAKE,
    BEND_D,
    BEND_CUT,
    BEND_R,
    far,
    ground: rockMat,
    landMat: ground,
    bowlMat,
    GROUND,
    col,
    pull,
    goldAt,
    redRock,
    pinkRock,
    lat,
    mkIndex,
    plain,
    slide,
    version,
    BOWL_AT: BOWL,
    dropSide,
    dustC,
    rimOf,
    rimG,
    finAt,
    bryceIn
  });
})();
