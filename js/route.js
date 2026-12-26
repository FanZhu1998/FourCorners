'use strict';
/* route.js: the drive itself. Where the road goes, how it climbs, which country it crosses and where the overlooks are.
   d is metres along the trip. World z is -d, world x is roadX(d). The whole trip loops every LOOP metres. */
(() => {
  const { clamp, lerp, ss, mod, DEG, n1 } = RT;
  const LOOP = 28000,
    HW = 330;

  /* seven kinds of country, in order */
  const KIND = { ASPEN: 0, ALPINE: 1, CANYON: 2, HOODOO: 3, PAGE: 4, VALLEY: 5, SONORAN: 6 };
  const SEG = [0, 4300, 8700, 13000, 17300, 19300, 23600, LOOP];
  /* how the road bends in each: swing in degrees, wavelength in metres, steady lean in degrees */
  const BEND = [
    [44, 430, 0],
    [62, 350, 0],
    [42, 470, 0],
    [46, 400, 0],
    [20, 720, -3],
    [7, 1500, -13],
    [28, 580, 0]
  ];

  const LEGS = [
    {
      id: 'CO',
      state: 'Colorado',
      road: '550',
      shield: 'us',
      roadName: 'US 550',
      start: 350,
      blurb: 'Gold aspens and high passes'
    },
    {
      id: 'UT',
      state: 'Utah',
      road: '12',
      shield: 'ut',
      roadName: 'Byway 12',
      start: 8960,
      blurb: 'Red canyons, arches, hoodoos'
    },
    {
      id: 'AZ',
      state: 'Arizona',
      road: '163',
      shield: 'us',
      roadName: 'US 163',
      start: 17500,
      blurb: 'Buttes at sunset, desert stars'
    }
  ];
  /* yaw is degrees to the right of straight ahead, up is eye height over the road, u is metres right of the centre line */
  const STOPS = [
    {
      id: 'crystal',
      leg: 0,
      d: 2650,
      name: 'Crystal Lake',
      road: 'US 550',
      note: 'A roadside lake near the old townsite of Ironton. On a still morning the aspens double.',
      view: { u: 19, up: 2.3, yaw: 47, pitch: 1, fov: 62 }
    },
    {
      id: 'redmtn',
      leg: 0,
      d: 6050,
      name: 'Red Mountain Pass',
      road: 'US 550',
      note: 'The top of the Million Dollar Highway, 11,018 feet up. Iron in the rock turns the peaks red.',
      view: { u: 15, up: 3.2, yaw: 38, pitch: 4, fov: 62 }
    },
    {
      id: 'molas',
      leg: 0,
      d: 7900,
      name: 'Molas Pass',
      road: 'US 550',
      note: '10,910 feet, with range after range of the San Juans falling away to the south.',
      view: { u: 15, up: 3.4, yaw: 52, pitch: -2, fov: 64 }
    },
    {
      id: 'castle',
      leg: 1,
      d: 10500,
      name: 'Castle Valley',
      road: 'Utah 128',
      note: 'Sandstone towers stand over the road beside the Colorado River, outside Moab.',
      view: { u: 14, up: 3, yaw: 40, pitch: 5, fov: 60 }
    },
    {
      id: 'arch',
      leg: 1,
      d: 12450,
      name: 'Delicate Arch',
      road: 'Arches National Park',
      note: 'The opening is 46 feet high and 32 feet wide, the largest of any free-standing arch in the park.',
      view: { u: 17, up: 2.6, yaw: 37, pitch: 6, fov: 56 }
    },
    {
      id: 'bryce',
      leg: 1,
      d: 15900,
      name: 'Bryce Canyon',
      road: 'Byway 12',
      note: 'The largest collection of hoodoos in the world, best when the light comes in low.',
      view: { u: 27, up: 5, yaw: 62, pitch: -11, fov: 66 }
    },
    {
      id: 'horseshoe',
      leg: 2,
      d: 18350,
      name: 'Horseshoe Bend',
      road: 'US 89, near Page',
      note: 'The Colorado River swings 270 degrees around the rock, about 1,000 feet below the rim.',
      view: { u: 151, up: 20, yaw: 90, pitch: -33, fov: 84, tall: { u: 158, up: 96, pitch: -41 } }
    },
    {
      id: 'mittens',
      leg: 2,
      d: 21500,
      name: 'Monument Valley',
      road: 'US 163',
      note: 'West Mitten, East Mitten and Merrick Butte. On Navajo land, at the Arizona and Utah line.',
      view: { u: 16, up: 3.4, yaw: 35, pitch: 4, fov: 58 }
    },
    {
      id: 'saguaro',
      leg: 2,
      d: 25700,
      name: 'Saguaro country',
      road: 'Sonoran Desert',
      note: 'Saguaros grow wild only in the Sonoran Desert. Most are past 50 before they grow an arm.',
      view: { u: 13, up: 2.4, yaw: -28, pitch: 6, fov: 60 }
    }
  ];
  const TUNNELS = [13760, 14190];
  /* where the big signs stand, so that nothing tall grows in front of them */
  const WELCOME = [475, 9075, 17620],
    SIGNS = STOPS.flatMap(s => [s.d - 400, s.d - 72]).concat(WELCOME);

  /* ---------- which country are we in ---------- */
  const biome = (d, o) => {
    const m = mod(d, LOOP);
    let i = 0;
    while (m >= SEG[i + 1]) i++;
    o = o || {};
    if (m > SEG[i + 1] - HW) {
      o.a = i;
      o.b = (i + 1) % 7;
      o.t = ss(SEG[i + 1] - HW, SEG[i + 1] + HW, m);
    } else if (m < SEG[i] + HW) {
      o.a = (i + 6) % 7;
      o.b = i;
      o.t = ss(SEG[i] - HW, SEG[i] + HW, m);
    } else {
      o.a = i;
      o.b = i;
      o.t = 0;
    }
    return o;
  };
  const weight = (d, kind) => {
    const b = biome(d, wtmp);
    return (b.a === kind ? 1 - b.t : 0) + (b.b === kind ? b.t : 0) * (b.a === b.b ? 0 : 1);
  };
  const wtmp = {};
  const legAt = d => {
    const m = mod(d, LOOP);
    return m < SEG[2] ? 0 : m < SEG[4] ? 1 : 2;
  };

  /* ---------- curves through points ---------- */
  const curve = (pts, period, gain = 0) => {
    // monotone cubic; repeats every period, adding gain each time
    const n = pts.length,
      x = pts.map(p => p[0]),
      y = pts.map(p => p[1]),
      m = [];
    const dl = i => (y[i + 1] - y[i]) / (x[i + 1] - x[i]);
    for (let i = 0; i < n; i++) {
      const a = i ? dl(i - 1) : dl(n - 2),
        b = i < n - 1 ? dl(i) : dl(0);
      m[i] = a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    }
    return d => {
      const k = Math.floor(d / period),
        q = d - k * period;
      let lo = 0,
        hi = n - 1;
      while (hi - lo > 1) {
        const c = (lo + hi) >> 1;
        if (x[c] <= q) lo = c;
        else hi = c;
      }
      const h = x[hi] - x[lo],
        t = (q - x[lo]) / h,
        t2 = t * t,
        t3 = t2 * t;
      return (
        y[lo] * (2 * t3 - 3 * t2 + 1) +
        m[lo] * h * (t3 - 2 * t2 + t) +
        y[hi] * (3 * t2 - 2 * t3) +
        m[hi] * h * (t3 - t2) +
        k * gain
      );
    };
  };
  /* smooth height of the country the road crosses */
  const baseY = curve(
    [
      [0, 20],
      [1400, 30],
      [2350, 47],
      [3000, 48],
      [4300, 92],
      [6000, 205],
      [6250, 206],
      [7100, 172],
      [7800, 188],
      [8050, 187],
      [9900, 60],
      [13000, 54],
      [14700, 150],
      [15600, 168],
      [16200, 166],
      [17300, 138],
      [18600, 130],
      [20100, 86],
      [21300, 92],
      [23600, 68],
      [25500, 86],
      [27200, 50],
      [28000, 20]
    ],
    LOOP
  );
  /* the day passes as you drive */
  const hourAt = curve(
    [
      [0, 7.1],
      [2650, 8.6],
      [4300, 10],
      [6050, 11.4],
      [7900, 13],
      [8700, 13.4],
      [10500, 14.4],
      [12450, 15.4],
      [13900, 16],
      [15900, 16.7],
      [17300, 17.6],
      [18350, 18.2],
      [20300, 18.62],
      [21500, 18.85],
      [23000, 19.25],
      [24300, 19.5],
      [25700, 19.78],
      [26900, 22],
      [27500, 28.3],
      [28000, 31.1]
    ],
    LOOP,
    24
  );

  /* ---------- the road, worked out every 4 m and kept ---------- */
  const DS = 4,
    D0 = -2400,
    A = 100;
  const tX = [],
    tY = [],
    tT = [],
    tS = [],
    tC = [];
  const near = (d, c, w) => {
    const q = mod(d - c + LOOP / 2, LOOP) - LOOP / 2;
    return Math.exp(-(q * q) / (w * w));
  };
  const calm = d => {
    let c = 1;
    for (const s of STOPS) c *= 1 - 0.82 * near(d, s.d, 190);
    for (const t of TUNNELS) c *= 1 - 0.8 * near(d, t, 110);
    return c;
  };
  const bt = {};
  /* anything drawn with noise is worked out inside one lap; over the last stretch it eases into how the lap begins, so laps join up */
  const SEAM = 500,
    lap = f => d => {
      const m = mod(d, LOOP),
        w = ss(LOOP - SEAM, LOOP, m);
      return w > 0 ? lerp(f(m), f(m - LOOP), w) : f(m);
    };
  const heading = lap(d => {
    biome(d, bt);
    const f = i => {
      const q = BEND[i];
      return (q[0] * (n1(d / q[1] + i * 13.7) + 0.3 * n1(d / (q[1] * 0.42) + i * 5.1)) * calmNow + q[2]) * DEG;
    };
    const calmNow = calm(d);
    return clamp(bt.t ? lerp(f(bt.a), f(bt.b), bt.t) : f(bt.a), -1.02, 1.02);
  });
  const BUMP = [
    [4.5, 330],
    [4, 260],
    [2.2, 380],
    [5, 300],
    [5, 420],
    [11, 900],
    [6, 360]
  ];
  const height = lap(d => {
    biome(d, bt);
    const f = i => BUMP[i][0] * n1(d / BUMP[i][1] + i * 3.3);
    let c = 1;
    for (const s of STOPS) c *= 1 - 0.9 * near(d, s.d, 210);
    return baseY(d) + (bt.t ? lerp(f(bt.a), f(bt.b), bt.t) : f(bt.a)) * c;
  });
  const grow = i => {
    while (tX.length <= i) {
      const k = tX.length,
        d = D0 + k * DS,
        h = heading(d);
      if (!k) {
        tX.push(0);
        tS.push(D0);
      } else {
        const m = heading(d - DS / 2),
          p = tT[k - 1],
          w = (Math.tan(p) + 4 * Math.tan(m) + Math.tan(h)) / 6;
        tX.push(tX[k - 1] + w * DS);
        tS.push(tS[k - 1] + Math.hypot(w, 1) * DS);
      }
      tT.push(h);
      tY.push(height(d));
      tC.push(k ? (h - tT[k - 1]) / (tS[k] - tS[k - 1]) : 0);
    }
  };
  const at = d => {
    const f = (d - D0) / DS,
      i = Math.max(0, Math.floor(f));
    grow(i + 3);
    return i;
  };
  const roadX = d => {
    const i = at(d),
      t = (d - D0) / DS - i,
      a = tX[i],
      b = tX[i + 1],
      m = Math.tan(tT[i]) * DS,
      n = Math.tan(tT[i + 1]) * DS,
      u = 1 - t;
    return u * u * (1 + 2 * t) * a + t * u * u * m + t * t * (3 - 2 * t) * b - t * t * u * n;
  };
  const roadY = d => {
    const i = at(d),
      t = (d - D0) / DS - i,
      a = tY[i],
      b = tY[i + 1],
      m = (tY[i + 1] - tY[Math.max(0, i - 1)]) / 2,
      n = (tY[i + 2] - a) / 2,
      u = 1 - t;
    return u * u * (1 + 2 * t) * a + t * u * u * m + t * t * (3 - 2 * t) * b - t * t * u * n;
  };
  const roadT = d => {
    const i = at(d),
      t = (d - D0) / DS - i;
    return lerp(tT[i], tT[i + 1], t);
  };
  const roadC = d => {
    const i = at(d),
      t = (d - D0) / DS - i;
    return lerp(tC[i], tC[i + 1], t);
  };
  const roadS = d => {
    const i = at(d),
      t = (d - D0) / DS - i;
    return lerp(tS[i], tS[i + 1], t);
  };
  /* the road tilts into its bends */
  const roadBank = d => {
    let s = 0;
    for (let k = -2; k <= 2; k++) s += roadC(d + k * 9);
    return clamp((s / 5) * 7, -0.055, 0.055);
  };
  /* a straighter line that the far country follows */
  const cum = [0];
  const smoothX = d => {
    const i = Math.max(A, Math.floor((d - D0) / DS));
    grow(i + A + 2);
    while (cum.length <= i + A + 1) cum.push(cum[cum.length - 1] + tX[cum.length - 1]);
    const f = j => (cum[j + A] - cum[j - A]) / (2 * A);
    const t = (d - D0) / DS - i;
    return lerp(f(i), f(i + 1 < cum.length - A ? i + 1 : i), clamp(t));
  };

  /* nearest copy of a trip position to where you are now */
  const nearest = (d, here) => d + Math.round((here - d) / LOOP) * LOOP;
  const nextStop = d => {
    let best = null,
      bd = 1e9;
    for (const s of STOPS) {
      let q = mod(s.d - d, LOOP);
      if (q < bd) {
        bd = q;
        best = s;
      }
    }
    return { stop: best, dist: bd };
  };

  Object.assign(RT, {
    curve,
    SEAM,
    LOOP,
    KIND,
    SEG,
    LEGS,
    STOPS,
    TUNNELS,
    WELCOME,
    SIGNS,
    biome,
    weight,
    legAt,
    baseY,
    hourAt,
    roadX,
    roadY,
    roadT,
    roadC,
    roadS,
    roadBank,
    smoothX,
    near,
    nearest,
    nextStop
  });
})();
