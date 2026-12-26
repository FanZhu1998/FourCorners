// land.c: carves one lap of country. Rivers cut the mountain ranges, cliffs wear back into scalloped mesas, rain cuts gullies, loose rock slides to rest.
// grid: along the road (28 km, joins up with itself) by across the road (7.3 km each way)
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#ifndef OUT
#define OUT "tools/out/land" // run from the top of the repository
#endif
#include <time.h>
#define LOOP 28000.f
#define UMAX 7296.f
typedef float F;
static double now() {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return t.tv_sec + t.tv_nsec * 1e-9;
}
static double T0_;
#define LOG(...)                                                                                                       \
  do {                                                                                                                 \
    fprintf(stderr, "%6.1fs ", now() - T0_);                                                                           \
    fprintf(stderr, __VA_ARGS__);                                                                                      \
    fputc('\n', stderr);                                                                                               \
  } while (0)
static inline F cl(F x, F a, F b) { return x < a ? a : x > b ? b : x; }
static inline F sat(F x) { return cl(x, 0, 1); }
static inline F lerp(F a, F b, F t) { return a + (b - a) * t; }
static inline F ss(F a, F b, F x) {
  x = sat((x - a) / (b - a));
  return x * x * (3 - 2 * x);
}
static inline F mod(F a, F n) {
  a = fmodf(a, n);
  return a < 0 ? a + n : a;
}
// ---- noise that repeats along the road every LOOP metres when its wavelength divides it (we round the wavelength so it does)
static inline uint32_t hs(int x, int y, int s) {
  uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)s * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  h *= 2654435769u;
  return h ^ (h >> 15);
}
static inline F gr(uint32_t h, F x, F y) {
  F a = (h & 0xffff) * (6.2831853f / 65536.f);
  return cosf(a) * x + sinf(a) * y;
}
static F GR[4096][2];
static void ginit() {
  for (int i = 0; i < 4096; i++) {
    F a = i * 6.2831853f / 4096;
    GR[i][0] = cosf(a) * 1.42f;
    GR[i][1] = sinf(a) * 1.42f;
  }
}
static F pn(F d, F u, F wl, int s) {
  int per = (int)lroundf(LOOP / wl);
  if (per < 1) per = 1;
  F x = d / LOOP * per, y = u / wl;
  int X = (int)floorf(x), Y = (int)floorf(y);
  x -= X;
  y -= Y;
  F a = x * x * x * (x * (x * 6 - 15) + 10), b = y * y * y * (y * (y * 6 - 15) + 10);
#define G(i, j)                                                                                                        \
  ({                                                                                                                   \
    uint32_t h = hs(((X + i) % per + per) % per, Y + j, s) & 4095;                                                     \
    GR[h][0] * (x - i) + GR[h][1] * (y - j);                                                                           \
  })
  F p = G(0, 0), q = G(1, 0), r = G(0, 1), t = G(1, 1);
  return lerp(lerp(p, q, a), lerp(r, t, a), b) * 1.1f;
}
static F fbm(F d, F u, F wl, int o, int s) {
  F a = 1, t = 0, n = 0;
  for (int i = 0; i < o; i++) {
    t += a * pn(d, u, wl, s + i * 17);
    n += a * a;
    a *= .5f;
    wl *= .49f;
  }
  return t / sqrtf(n);
}
// ---- what the road tells us
#define BND 3500
#define BNU 145
static F *Bn, *T0a, *T1a, *Road;
static F baseY(F d) {
  F x = mod(d, LOOP) / LOOP * 8192;
  int i = (int)x;
  F t = x - i;
  return lerp(Road[(i & 8191) * 4], Road[((i + 1) & 8191) * 4], t);
}
static F nearH(F d, F u) {
  int s = u > 0;
  F a = fminf(fabsf(u) / 8.f, BNU - 1.001f), x = mod(d, LOOP) / LOOP * BND;
  int i = (int)x, j = (int)a, i2 = (i + 1) % BND;
  i %= BND;
  F f = x - floorf(x), g = a - j;
  F *b = Bn + (size_t)s * BND * BNU;
  return lerp(lerp(b[(size_t)i * BNU + j], b[(size_t)i2 * BNU + j], f),
              lerp(b[(size_t)i * BNU + j + 1], b[(size_t)i2 * BNU + j + 1], f), g);
}
static void hand(F d, F u, F *t0, F *t1) {
  F x = mod(d, LOOP) / LOOP * BND;
  int i = (int)x, i2 = (i + 1) % BND;
  i %= BND;
  F f = x - floorf(x);
  int s = u > 0;
  *t0 = lerp(T0a[i * 2 + s], T0a[i2 * 2 + s], f);
  *t1 = lerp(T1a[i * 2 + s], T1a[i2 * 2 + s], f);
}
// ---- seven kinds of country, blended over a wider stretch the farther out you go
static const F SEG[8] = {0, 4300, 8700, 13000, 17300, 19300, 23600, 28000};
static void kinds(F d, F u, F *w) {
  F m = mod(d, LOOP), W = 330 + .42f * fmaxf(fabsf(u) - 300, 0);
  if (W > 1900) W = 1900;
  F t = 0;
  for (int k = 0; k < 7; k++) {
    F a = mod(m - SEG[k] + LOOP / 2, LOOP) - LOOP / 2, b = mod(SEG[k + 1] - m + LOOP / 2, LOOP) - LOOP / 2;
    F len = SEG[k + 1] - SEG[k];
    F c = (SEG[k] + SEG[k + 1]) / 2, q = mod(m - c + LOOP / 2, LOOP) - LOOP / 2;
    (void)a;
    (void)b;
    w[k] = ss(-W, W, q + len / 2) * ss(-W, W, len / 2 - q);
    t += w[k];
  }
  for (int k = 0; k < 7; k++) w[k] /= t;
}
typedef struct {
  F d, u, h, sd, su;
  int kind;
} Peak;
static const Peak PK[] = {
    {3900, 2250, 860, 1100, 950, 0},   {2500, 3300, 980, 1200, 1150, 0},  {5200, 3500, 980, 1200, 1150, 0},
    {4300, -2700, 940, 1300, 1150, 0}, {6200, -3100, 930, 1200, 1050, 0}, {1200, -3000, 900, 1300, 1100, 0},
    {900, 2900, 880, 1200, 1100, 0},   {6900, 1500, 560, 620, 680, 1},    {7260, 2100, 640, 640, 700, 1},
    {6350, 2350, 680, 720, 780, 1},    {9350, 3500, 1040, 1100, 1050, 0}, {10350, 2700, 800, 1000, 900, 0},
    {8500, 4500, 1150, 1150, 1150, 0}, {7600, 5600, 1100, 1500, 1100, 0}, {12900, 4700, 1350, 1700, 1600, 0},
    {20400, 4700, 560, 1700, 1400, 2}};
// summits scattered over a range: the highest of the cones standing nearby, 0 to about 1.1
static F tops(F d, F u, F c, int s) {
  int per = (int)lroundf(LOOP / c);
  F x = d / LOOP * per, y = u / c;
  int X = (int)floorf(x), Y = (int)floorf(y);
  F m = 0;
  for (int i = -2; i <= 2; i++)
    for (int j = -2; j <= 2; j++) {
      uint32_t h = hs(((X + i) % per + per) % per, Y + j, s);
      F a = X + i + .5f + .72f * ((h & 255) / 255.f - .5f) - x,
        b = Y + j + .5f + .72f * ((h >> 8 & 255) / 255.f - .5f) - y, r = .80f + .50f * (h >> 16 & 255) / 255.f,
        t = .62f + .48f * (h >> 24 & 255) / 255.f;
      F k = 1 - sqrtf(a * a + b * b) / r;
      if (k > 0) {
        k = k * (1.18f - .18f * k);
        m = fmaxf(m, t * k);
      }
    }
  return m;
}
static F warp(F d, F u) {
  return d + ss(250, 1600, fabsf(u)) * (620 * pn(d, u, 3100, 350) + 230 * pn(d, u, 1100, 351));
}
static F wide(F d, F u) {
  F m = mod(d, LOOP);
  return u > 0 ? ss(7300, 7800, m) * ss(9600, 9000, m) : 0;
}
// summit height of the ranges, and how much this spot belongs to the ranges at all
static void ranges(F d, F u, const F *w, F *E, F *wF) {
  F a = fabsf(u), m = mod(d, LOOP);
  int s = u > 0;
  F n = pn(d, u, 3400, s ? 11 : 12), e = 0,
    tp = .40f + .68f * tops(d + 260 * pn(d, u, 1400, 360), u + 260 * pn(d, u, 1400, 361), 1750, 370),
    tq = .34f + .76f * tops(d + 200 * pn(d, u, 900, 362), u + 200 * pn(d, u, 900, 363), 1300, 371);
  m = mod(warp(d, u), LOOP);
  F q0 = ss(420, 2500, a) * (.30f + .70f * ss(0, 2700, m > LOOP / 2 ? 0 : m)),
    e0 = 170 * ss(60, 700, a) + q0 * (960 + 210 * n) * tp;
  F wd = wide(warp(d, u), u), q1 = lerp(ss(150, 1700, a), ss(1500, 4200, a), wd),
    e1 = lerp(150 * ss(60, 600, a), -60, wd) + q1 * (1010 + 220 * n) * tp;
  F q6 = ss(900, 2700, a) * (m > 14000 ? ss(24000, 26000, m) : 1),
    e6 = 16 + 34 * ss(400, 1200, a) + q6 * (640 + 190 * n) * tq;
  F W = w[0] + w[1] + w[6];
  e = W > 1e-4f ? (w[0] * e0 + w[1] * e1 + w[6] * e6) / W * ss(0, .45f, W) : 0;
  F pk = 0;
  m = mod(d, LOOP);
  for (unsigned i = 0; i < sizeof(PK) / sizeof(PK[0]); i++) {
    if (PK[i].u * u < 0) continue;
    F x = (mod(m - PK[i].d + LOOP / 2, LOOP) - LOOP / 2) / PK[i].sd, y = (a - fabsf(PK[i].u)) / PK[i].su,
      g = x * x + y * y;
    if (g > 7) continue;
    {
      F q = 1 + .30f * pn(d, u, 2100, 301 + i) + .16f * pn(d, u, 900, 331 + i);
      g *= q * q;
    }
    F k = sat(1 - sqrtf(g) * .46f);
    k = k * k * (1.35f - .35f * k);
    if (PK[i].kind == 2) k = ss(0, 1, sat(1 - g * .24f));
    F h = PK[i].h * k;
    pk = fmaxf(pk, h);
  }
  F t = .5f * (e + pk + sqrtf((e - pk) * (e - pk) + 90 * 90));
  *E = t;
  *wF = 1 - (1 - W) * (1 - ss(25, 170, pk));
}
// ---- grids
typedef struct {
  int nd, nu;
  F dx;
  size_t n;
} Grid;
static Grid mk(F dx) {
  Grid g;
  g.dx = dx;
  g.nd = (int)lroundf(LOOP / dx);
  g.nu = 2 * (int)lroundf(UMAX / dx) + 1;
  g.n = (size_t)g.nd * g.nu;
  return g;
}
#define DD(g, i) ((i) * LOOP / (g).nd)
#define UU(g, j) (((j) - (g).nu / 2) * (g).dx)
static F *fa(size_t n) {
  F *p = calloc(n, 4);
  if (!p) {
    fprintf(stderr, "memory\n");
    exit(1);
  }
  return p;
}
static F samp(Grid g, const F *h, F d, F u) {
  F x = mod(d, LOOP) / LOOP * g.nd, y = cl(u / g.dx + g.nu / 2, 0, g.nu - 1.001f);
  int i = (int)x, j = (int)y;
  F f = x - i, k = y - j;
  i %= g.nd;
  int i2 = (i + 1) % g.nd;
  return lerp(lerp(h[(size_t)i * g.nu + j], h[(size_t)i * g.nu + j + 1], k),
              lerp(h[(size_t)i2 * g.nu + j], h[(size_t)i2 * g.nu + j + 1], k), f);
}
static inline F crv(F a, F b, F c, F d, F t) {
  return b + .5f * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
static F sampc(Grid g, const F *h, F d, F u) {
  F x = mod(d, LOOP) / LOOP * g.nd, y = cl(u / g.dx + g.nu / 2, 1, g.nu - 2.001f);
  int i = (int)x, j = (int)y;
  F f = x - i, k = y - j;
  F r[4];
  for (int a = 0; a < 4; a++) {
    int q = ((i + a - 1) % g.nd + g.nd) % g.nd;
    const F *p = h + (size_t)q * g.nu + j;
    r[a] = crv(p[-1], p[0], p[1], p[2], k);
  }
  return crv(r[0], r[1], r[2], r[3], f);
}
// ---- squared distance to the nearest marked cell (exact), row by row then column by column
static void edt1(const F *f, F *d, int n, int *v, F *z) {
  int k = 0;
  v[0] = 0;
  z[0] = -1e20f;
  z[1] = 1e20f;
  for (int q = 1; q < n; q++) {
    F s;
    while (1) {
      int p = v[k];
      s = ((f[q] + (F)q * q) - (f[p] + (F)p * p)) / (2.f * (q - p));
      if (s <= z[k] && k > 0)
        k--;
      else
        break;
    }
    if (s <= z[k]) {
      v[k] = q;
    } else {
      k++;
      v[k] = q;
      z[k] = s;
    }
    z[k + 1] = 1e20f;
  }
  k = 0;
  for (int q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    F t = q - v[k];
    d[q] = t * t + f[v[k]];
  }
}
static void edt(Grid g, const uint8_t *m, int val, F *out) { // metres
#pragma omp parallel
  {
    int n = g.nd > g.nu ? g.nd : g.nu;
    F *f = malloc(n * 4), *d = malloc(n * 4), *z = malloc((n + 1) * 4);
    int *v = malloc(n * 4);
#pragma omp for schedule(static)
    for (int i = 0; i < g.nd; i++) {
      for (int j = 0; j < g.nu; j++) f[j] = m[(size_t)i * g.nu + j] == val ? 0 : 1e12f;
      edt1(f, d, g.nu, v, z);
      for (int j = 0; j < g.nu; j++) out[(size_t)i * g.nu + j] = fminf(d[j], 1e12f);
    }
#pragma omp for schedule(static)
    for (int j = 0; j < g.nu; j++) {
      for (int i = 0; i < g.nd; i++) f[i] = out[(size_t)i * g.nu + j];
      edt1(f, d, g.nd, v, z);
      for (int i = 0; i < g.nd; i++) out[(size_t)i * g.nu + j] = sqrtf(d[i]) * g.dx;
    }
    free(f);
    free(d);
    free(z);
    free(v);
  }
}
static void signedd(Grid g, uint8_t *m, F *sd) {
  F *a = fa(g.n), *b = fa(g.n);
  edt(g, m, 1, a);
  edt(g, m, 0, b);
#pragma omp parallel for
  for (size_t i = 0; i < g.n; i++) sd[i] = b[i] - a[i] + (m[i] ? -g.dx * .5f : g.dx * .5f);
  free(a);
  free(b);
}
// ---- a mesa edge seen from the side: sheer cap, ledge, second cliff, apron of broken rock, long gentle foot. x is metres out from the rim
static F edge(F x, F dh, F cap, F jag) {
  if (x <= 0) {
    return dh * (1 - .03f * exp(x / 26.f));
  }
  F hc = dh * cap, wc = 5 + hc * .075f, h = dh * .97f;
  F a = ss(0, wc, x);
  h -= hc * .62f * a;
  F b0 = wc + 5 + jag * 5, b1 = b0 + 3 + hc * .05f;
  h -= hc * .06f * ss(wc, b0, x) + hc * .32f * ss(b0, b1, x);
  F ht = dh * .97f - hc, lt = ht / .60f, t = sat((x - b1) / lt);
  h -= ht * (1 - powf(1 - t, 1.45f)) * .90f;
  h -= ht * .10f * (1 - expf(-fmaxf(x - b1 - lt * .55f, 0) / 170.f));
  return h;
}
static void mesas(Grid g, F *H) { // height of the mesa country over the base line
  F *sd = fa(g.n), *Hk = fa(g.n), *W = fa(g.n);
  uint8_t *m = malloc(g.n);
  // the ground it all stands on: carry on from the hand-drawn ground, then settle to each country's own level
  F *eb = fa((size_t)g.nd * 2), *et = fa((size_t)g.nd * 2);
  for (int i = 0; i < g.nd; i++)
    for (int s = 0; s < 2; s++) {
      F t0, t1;
      hand(DD(g, i), s ? 1 : -1, &t0, &t1);
      et[i * 2 + s] = t1;
      F a = 0, k = 0;
      for (int q = -90; q <= 90; q++) {
        F d = DD(g, i) + q * 8.f, w = expf(-q * q / 2200.f);
        F a0, a1;
        hand(d, s ? 1 : -1, &a0, &a1);
        a += w * nearH(d, (s ? 1 : -1) * fminf(a1, 1120));
        k += w;
      }
      eb[i * 2 + s] = a / k;
    }
  for (int k = 2; k <= 5; k++) {
    int lv = k == 5 ? 2 : k == 4 ? 2 : 3;
    for (size_t i = 0; i < g.n; i++) Hk[i] = 0;
    for (int l = 0; l < lv; l++) {
#pragma omp parallel for schedule(dynamic, 16)
      for (int i = 0; i < g.nd; i++) {
        F d = DD(g, i);
        for (int j = 0; j < g.nu; j++) {
          F u = UU(g, j), a = fabsf(u);
          int s = u > 0;
          F v, m0 = mod(d, LOOP);
          if (k == 2) {
            v = .50f + .62f * pn(d, u, 2300, 40 + s) + .20f * pn(d, u, 900, 43 + s) - (l + .42f) / 3.f;
            v -= .6f * ss(1750, 1150, a);
          } else if (k == 3) {
            v = .40f + .70f * pn(d, u, 2600, 50 + s) + .18f * pn(d, u, 1000, 53 + s) - (l + .45f) / 3.f;
            v -= .6f * ss(1500, 600, a);
            if (s) {
              F q = ss(13700, 14600, m0) * ss(18300, 17500, m0);
              F e = (a -
                     (l == 0   ? 2950
                      : l == 1 ? 3420
                               : 4300) -
                     420 * pn(d, u, 2100, 61 + l) - 170 * pn(d, u, 800, 64 + l)) /
                    1000.f;
              v = lerp(v, e, q);
            }
          } else if (k == 4) {
            v = s ? (a + 380 * pn(d, u, 1500, 60) - 3700 - l * 1000) / 2000.f
                  : (a + 300 * pn(d, u, 1300, 61) - 1650 - l * 1300) / 2000.f;
          } else {
            v = .9f * pn(d, u, 2500, 70 + s) + .35f * pn(d, u, 1050, 73 + s) - .20f - l * .20f -
                1.6f * ss(3000, 2000, a);
          }
          m[(size_t)i * g.nu + j] = v > 0;
        }
      }
      signedd(g, m, sd);
#pragma omp parallel for schedule(dynamic, 16)
      for (int i = 0; i < g.nd; i++) {
        F d = DD(g, i);
        for (int j = 0; j < g.nu; j++) {
          F u = UU(g, j);
          size_t o = (size_t)i * g.nu + j;
          F q = sd[o];
          if (fabsf(q) < 700) {
            q += 150 * (fabsf(pn(d, u, 1500, 80 + k * 7 + l)) * 2 - .55f) -
                 130 * (fabsf(pn(d, u, 640, 81 + k * 7 + l)) * 2 - .6f) -
                 62 * (fabsf(pn(d, u, 270, 82 + k * 7 + l)) * 2 - .6f) -
                 24 * (fabsf(pn(d, u, 115, 83 + k * 7 + l)) * 2 - .6f) -
                 9 * (fabsf(pn(d, u, 48, 84 + k * 7 + l)) * 2 - .6f);
          }
          m[o] = q > 0;
        }
      }
      signedd(g, m, sd);
#pragma omp parallel for schedule(dynamic, 16)
      for (int i = 0; i < g.nd; i++) {
        F d = DD(g, i);
        for (int j = 0; j < g.nu; j++) {
          F u = UU(g, j);
          size_t o = (size_t)i * g.nu + j;
          F dh = k == 2   ? (l == 0   ? 120
                             : l == 1 ? 130
                                      : 110)
                 : k == 3 ? (l == 0   ? 150
                             : l == 1 ? 170
                                      : 110)
                 : k == 4 ? (l == 0 ? 265 : 150)
                          : (l == 0 ? 195 : 85);
          dh *= 1 + .16f * pn(d, u, 2600, 90 + l);
          F cap = k == 5 ? .60f : k == 4 ? .52f : .56f;
          cap *= 1 + .22f * pn(d, u, 700, 95 + l);
          Hk[o] += edge(-sd[o] + 3.5f * pn(d, u, 30, 99), dh, sat(cap), .5f + pn(d, u, 160, 97));
        }
      }
      LOG("mesa country %d level %d", k, l + 1);
    }
#pragma omp parallel for schedule(dynamic, 16)
    for (int i = 0; i < g.nd; i++) {
      F d = DD(g, i), w[7];
      for (int j = 0; j < g.nu; j++) {
        F u = UU(g, j), a = fabsf(u);
        int s = u > 0;
        size_t o = (size_t)i * g.nu + j;
        kinds(warp(d, u), u, w);
        F lvl = k == 2   ? 140
                : k == 3 ? (s ? -96 : 12)
                : k == 4 ? -6
                         : -12,
          n = pn(d, u, 1200, 30) * 10 + pn(d, u, 420, 31) * 6 + pn(d, u, 150, 33) * 2.2f;
        if (k == 4) n *= 1.7f;
        if (k == 5) n *= .5f;
        F b = lerp(eb[i * 2 + s], lvl + n, ss(1050, 2300, a));
        H[o] += w[k] * (b + Hk[o] * ss(1130, 1500, a));
        W[o] += w[k];
      }
    }
  }
#pragma omp parallel for
  for (size_t i = 0; i < g.n; i++) H[i] = W[i] > 1e-4f ? H[i] / W[i] : 0;
  free(sd);
  free(Hk);
  free(W);
  free(m);
  free(eb);
  free(et);
}
// ---- rivers: fill hollows so every drop finds a way out, add up the water, let it cut. Works from the mouth of each river upwards
typedef struct {
  F k;
  uint32_t i;
} HN;
static HN *hp;
static size_t hc;
static inline void hpush(F k, uint32_t i) {
  size_t c = hc++;
  while (c) {
    size_t p = (c - 1) >> 1;
    if (hp[p].k <= k) break;
    hp[c] = hp[p];
    c = p;
  }
  hp[c].k = k;
  hp[c].i = i;
}
static inline HN hpop() {
  HN t = hp[0], l = hp[--hc];
  size_t c = 0;
  while (1) {
    size_t q = 2 * c + 1;
    if (q >= hc) break;
    if (q + 1 < hc && hp[q + 1].k < hp[q].k) q++;
    if (hp[q].k >= l.k) break;
    hp[c] = hp[q];
    c = q;
  }
  hp[c] = l;
  return t;
}
#define IX(a, b) ((size_t)(((a) % g.nd + g.nd) % g.nd) * g.nu + (b))
static const int DI[8] = {-1, -1, -1, 0, 0, 1, 1, 1}, DJ[8] = {-1, 0, 1, -1, 1, -1, 0, 1};
static void flow(Grid g, const F *h, const uint8_t *out, uint32_t *rcv, uint32_t *ord, F *A,
                 uint32_t seed) { // order from low to high; rcv is where each cell drains to
  uint8_t *seen = calloc(g.n, 1);
  hc = 0;
  size_t c = 0;
  F *fl = malloc(g.n * 4);
  for (size_t i = 0; i < g.n; i++)
    if (out[i]) {
      seen[i] = 1;
      fl[i] = h[i];
      rcv[i] = i;
      hpush(h[i], i);
    }
  while (hc) {
    HN t = hpop();
    uint32_t o = t.i;
    ord[c++] = o;
    int i = o / g.nu, j = o % g.nu;
    uint32_t r = (o * 2654435761u) ^ seed;
    for (int q0 = 0; q0 < 8; q0++) {
      int q = (q0 + (r >> 9)) & 7;
      int a = i + DI[q], b = j + DJ[q];
      if (b < 0 || b >= g.nu) continue;
      if (a < 0)
        a += g.nd;
      else if (a >= g.nd)
        a -= g.nd;
      uint32_t p = (uint32_t)a * g.nu + b;
      if (seen[p]) continue;
      seen[p] = 1;
      fl[p] = fmaxf(h[p], fl[o] + 1e-3f);
      rcv[p] = o;
      hpush(fl[p], p);
    }
  }
// steepest way down on the filled ground, with a little chance in it so rivers do not follow the grid
#pragma omp parallel for schedule(static)
  for (size_t o = 0; o < g.n; o++) {
    if (out[o]) continue;
    int i = o / g.nu, j = o % g.nu;
    F bs = 0;
    uint32_t br = rcv[o];
    uint32_t r = hs((int)o, (int)(o >> 16), (int)seed);
    for (int q = 0; q < 8; q++) {
      int a = i + DI[q], b = j + DJ[q];
      if (b < 0 || b >= g.nu) continue;
      if (a < 0)
        a += g.nd;
      else if (a >= g.nd)
        a -= g.nd;
      uint32_t p = (uint32_t)a * g.nu + b;
      F s = (fl[o] - fl[p]) * ((DI[q] && DJ[q]) ? .70710678f : 1.f);
      if (s <= 0) continue;
      r = r * 1664525u + 1013904223u;
      s *= .45f + 1.1f * ((r >> 16) * (1.f / 65536.f));
      if (s > bs) {
        bs = s;
        br = p;
      }
    }
    rcv[o] = br;
  }
  // the order must put a receiver before what drains into it: sort by filled height is what the heap gave us, and receivers are always lower
  F c0 = g.dx * g.dx;
  for (size_t i = 0; i < g.n; i++) A[i] = c0;
  for (size_t q = c; q-- > 0;) {
    uint32_t o = ord[q];
    if (rcv[o] != o) A[rcv[o]] += A[o];
  }
  free(seen);
  free(fl);
}
static void slide(Grid g, F *h, const F *Sc, const F *hold, int n) { // loose rock above its resting angle slides down
  F *dh = fa(g.n);
  for (int it = 0; it < n; it++) {
    memset(dh, 0, g.n * 4);
#pragma omp parallel for schedule(static)
    for (int i = 0; i < g.nd; i++)
      for (int j = 0; j < g.nu; j++) {
        size_t o = (size_t)i * g.nu + j;
        F s = 0;
        for (int q = 0; q < 8; q++) {
          int a = i + DI[q], b = j + DJ[q];
          if (b < 0 || b >= g.nu) continue;
          if (a < 0)
            a += g.nd;
          else if (a >= g.nd)
            a -= g.nd;
          size_t p = (size_t)a * g.nu + b;
          F ds = g.dx * ((DI[q] && DJ[q]) ? 1.41421356f : 1.f), df = h[o] - h[p], m = .5f * (Sc[o] + Sc[p]) * ds;
          if (df > m)
            s -= (df - m) * .10f;
          else if (df < -m)
            s -= (df + m) * .10f;
        }
        dh[o] = s;
      }
#pragma omp parallel for
    for (size_t o = 0; o < g.n; o++) h[o] += dh[o] * (1 - hold[o]);
  }
  free(dh);
}
static void creep(Grid g, F *h, const F *hold, F k) {
  F *t = malloc(g.n * 4);
  memcpy(t, h, g.n * 4);
#pragma omp parallel for schedule(static)
  for (int i = 0; i < g.nd; i++) {
    int a = (i + g.nd - 1) % g.nd, b = (i + 1) % g.nd;
    for (int j = 1; j < g.nu - 1; j++) {
      size_t o = (size_t)i * g.nu + j;
      h[o] += k * (1 - hold[o]) * (t[(size_t)a * g.nu + j] + t[(size_t)b * g.nu + j] + t[o - 1] + t[o + 1] - 4 * t[o]);
    }
  }
  free(t);
}
// ice once filled the big valleys and left them broad and round-bottomed
static void ice(Grid g, F *h, const F *hold, const uint8_t *out, F wmax) {
  uint32_t *rcv = malloc(g.n * 4), *ord = malloc(g.n * 4);
  F *A = fa(g.n), *n = malloc(g.n * 4);
  hp = malloc((g.n + 8) * sizeof(HN));
  flow(g, h, out, rcv, ord, A, 99);
  memcpy(n, h, g.n * 4);
  for (size_t o = 0; o < g.n; o++) {
    if (A[o] < 1.2e5f || hold[o] > .6f) continue;
    F W = fminf(.30f * powf(A[o], .40f), wmax) *
          (.72f + .5f * sat(.5f + 1.1f * pn(DD(g, o / g.nu), UU(g, o % g.nu), 900, 610)));
    int r = (int)(W / g.dx) + 1, i = o / g.nu, j = o % g.nu;
    for (int a = -r; a <= r; a++)
      for (int b = -r; b <= r; b++) {
        int y = j + b;
        if (y < 0 || y >= g.nu) continue;
        F ds = sqrtf((F)(a * a + b * b)) * g.dx;
        if (ds > W * 1.05f) continue;
        size_t p = IX(i + a, y);
        F t = ds / W, lim = h[o] + W * (.06f * t + 1.15f * t * t * t);
        if (n[p] > lim) n[p] = lerp(lim, n[p], fmaxf(hold[p], ss(.8f, 1.05f, t)));
      }
  }
  memcpy(h, n, g.n * 4);
  free(rcv);
  free(ord);
  free(A);
  free(n);
  free(hp);
}
static void carve(Grid g, F *h, const F *env, const F *hold, const F *K, const F *Sc, const uint8_t *out, int its, F dt,
                  F K0, F me, F al, F Ac, F Df) {
  uint32_t *rcv = malloc(g.n * 4), *ord = malloc(g.n * 4);
  F *A = fa(g.n);
  hp = malloc((g.n + 8) * sizeof(HN));
  for (int it = 0; it < its; it++) {
    flow(g, h, out, rcv, ord, A, it * 7919u + 13u);
    for (size_t c = 0; c < g.n; c++) {
      uint32_t o = ord[c];
      if (out[o]) continue;
      uint32_t r = rcv[o];
      int di = abs((int)(o / g.nu) - (int)(r / g.nu)), dj = abs((int)(o % g.nu) - (int)(r % g.nu));
      if (di > 1) di = 1;
      F ds = g.dx * (di && dj ? 1.41421356f : 1.f);
      F f = K0 * K[o] * dt * powf(A[o], me) * (A[o] / (A[o] + Ac)) / ds;
      F hn = h[o] + dt * al * (env[o] - h[o]);
      hn = (hn + f * h[r]) / (1 + f);
      {
        F mx = h[r] + Sc[o] * ds * (1 + (g.dx < 9 ? .05f : .28f) * ((hs((int)o, it, 5) & 255) / 255.f - .5f));
        if (hn > mx) hn = mx;
      }
      h[o] = lerp(hn, h[o], hold[o]);
    }
    slide(g, h, Sc, hold, 2);
    if (Df > 0) creep(g, h, hold, Df);
    if (it % 10 == 9) LOG("  rivers %d/%d", it + 1, its);
  }
  free(rcv);
  free(ord);
  free(A);
  free(hp);
}
// ---- rain: single drops run down, pick up soil where it is steep and drop it where it is not
static void rain(Grid g, F *h, const F *soft, long n, F cap, F er, int rad, uint32_t seed, F wmin) {
  int ox[80], oy[80], nb = 0;
  F wt[80], ws = 0;
  for (int a = -rad; a <= rad; a++)
    for (int b = -rad; b <= rad; b++) {
      F r = sqrtf(a * a + b * b);
      if (r < rad) {
        ox[nb] = a;
        oy[nb] = b;
        wt[nb] = 1 - r / rad;
        ws += wt[nb];
        nb++;
      }
    }
  for (int i = 0; i < nb; i++) wt[i] /= ws;
#pragma omp parallel
  {
#pragma omp for schedule(dynamic, 20000)
    for (long k = 0; k < n; k++) {
      uint32_t s = hs((int)k, (int)(k >> 20), (int)seed);
#define RN (s = s * 1664525u + 1013904223u, (hs(s, 7, 3) & 0xffffff) / 16777216.f)
      F x = RN * g.nd, y = (rad + 2) + RN * (g.nu - 2 * rad - 5);
      if (soft[IX((int)x, (int)y)] < wmin) continue;
      F dx = 0, dy = 0, v = 1, w = 1, sed = 0;
      for (int t = 0; t < 72; t++) {
        int X = (int)floorf(x), Y = (int)y;
        F fx = x - X, fy = y - Y;
        F a = h[IX(X, Y)], b = h[IX(X, Y + 1)], c = h[IX(X + 1, Y)], d = h[IX(X + 1, Y + 1)];
        F gx = (c - a) * (1 - fy) + (d - b) * fy, gy = (b - a) * (1 - fx) + (d - c) * fx;
        F h0 = a * (1 - fx) * (1 - fy) + c * fx * (1 - fy) + b * (1 - fx) * fy + d * fx * fy;
        dx = dx * .12f - gx * .88f;
        dy = dy * .12f - gy * .88f;
        F l = sqrtf(dx * dx + dy * dy);
        if (l < 1e-5f) break;
        dx /= l;
        dy /= l;
        F nx = x + dx, ny = y + dy;
        if (ny < rad + 1 || ny >= g.nu - rad - 2) break;
        int X2 = (int)floorf(nx), Y2 = (int)ny;
        F f2 = nx - X2, g2 = ny - Y2;
        F h1 = h[IX(X2, Y2)] * (1 - f2) * (1 - g2) + h[IX(X2 + 1, Y2)] * f2 * (1 - g2) +
               h[IX(X2, Y2 + 1)] * (1 - f2) * g2 + h[IX(X2 + 1, Y2 + 1)] * f2 * g2;
        F dh = h1 - h0;
        F q = soft[IX(X, Y)];
        F cp = fmaxf(-dh, .02f * g.dx * .1f) * v * w * cap;
        if (sed > cp || dh > 0) {
          F am = dh > 0 ? fminf(dh, sed) : (sed - cp) * .12f;
          sed -= am;
          h[IX(X, Y)] += am * (1 - fx) * (1 - fy);
          h[IX(X + 1, Y)] += am * fx * (1 - fy);
          h[IX(X, Y + 1)] += am * (1 - fx) * fy;
          h[IX(X + 1, Y + 1)] += am * fx * fy;
        } else {
          F am = fminf((cp - sed) * er * q, -dh * .5f);
          for (int i = 0; i < nb; i++) h[IX(X + ox[i], Y + oy[i])] -= am * wt[i];
          sed += am;
        }
        v = sqrtf(fmaxf(.05f, v * v - dh * .35f / g.dx * 8));
        if (v > 3) v = 3;
        w *= .975f;
        x = nx;
        y = ny;
      }
    }
  }
}
static void save(const char *n, const F *a, size_t c) {
  char p[200];
  snprintf(p, 200, OUT "/%s.f32", n);
  FILE *f = fopen(p, "wb");
  fwrite(a, 4, c, f);
  fclose(f);
}
static F *load(const char *n, size_t c) {
  char p[200];
  snprintf(p, 200, OUT "/%s.f32", n);
  F *a = malloc(c * 4);
  FILE *f = fopen(p, "rb");
  if (!f || fread(a, 4, c, f) != c) {
    fprintf(stderr, "cannot read %s\n", n);
    exit(1);
  }
  fclose(f);
  return a;
}
int main(int argc, char **v) {
  T0_ = now();
  ginit();
  Bn = load("B", (size_t)BND * BNU * 2);
  T0a = load("t0", BND * 2);
  T1a = load("t1", BND * 2);
  Road = load("road", 8192 * 4);
  int quick = argc > 1 && !strcmp(v[1], "quick");
  // how fast rivers cut, how much faster big ones do, how much they lay down again, the land it takes to feed a river (m2),
  // how fast slopes creep, the widest valley ice leaves (m). The country in the game was carved with settings very close to these
  F P[6] = {.19f, .6f, .5f, 9000, .05f, 170};
  for (int i = 2; i < argc && i < 8; i++) P[i - 2] = atof(v[i]);
  Grid G1 = mk(8);
  int fin = argc > 1 && !strcmp(v[1], "finish");
  F *Hm = NULL;
  F *h = NULL;
  Grid gp = G1;
  if (fin)
    h = load("rivers2", G1.n);
  else {
    Hm = fa(G1.n);
    mesas(G1, Hm);
    save("mesa", Hm, G1.n);
  }
  int lv = fin ? 0 : quick ? 2 : 3;
  for (int L = 0; L < lv; L++) {
    Grid g = mk(L == 0 ? 32 : L == 1 ? 16 : 8);
    F *env = fa(g.n), *hold = fa(g.n), *K = fa(g.n), *Sc = fa(g.n), *hn = fa(g.n);
    uint8_t *out = calloc(g.n, 1);
#pragma omp parallel for schedule(dynamic, 8)
    for (int i = 0; i < g.nd; i++) {
      F d = DD(g, i), y0 = baseY(d), w[7];
      for (int j = 0; j < g.nu; j++) {
        size_t o = (size_t)i * g.nu + j;
        F u = UU(g, j), a = fabsf(u), E, wF, t0, t1;
        kinds(warp(d, u), u, w);
        ranges(d, u, w, &E, &wF);
        hand(d, u, &t0, &t1);
        F fx = 1 - ss(t0 * .72f, t1 * .95f, a), nb = nearH(d, u);
        F e = lerp(nb * 1.12f + 14, E, ss(420, 1350, a));
        F mm = samp(G1, Hm, d, u);
        e = lerp(mm, e + mm * (1 - wF) * .6f, wF);
        env[o] = y0 + e * lerp(1, 1.24f + .24f * fbm(d, u, 820, 4, 240), wF * ss(120, 500, e) * ss(350, 900, a));
        hold[o] = fmaxf(fx, 1 - ss(.02f, .5f, wF));
        F r = fbm(d, u, 1500, 3, 200), q = fbm(d, u, 420, 3, 210);
        K[o] = expf(.75f * r + .45f * q);
        F hard = ss(.15f, .75f, fbm(d, u, 1900, 3, 220) + .35f * q);
        Sc[o] = lerp(.60f, .86f, ss(-.5f, .5f, q + .3f * r)) + .55f * hard * ss(380, 900, E);
        if (w[6] > .5f) Sc[o] *= .95f;
        F st = h ? sampc(gp, h, d, u) : y0 + lerp(nb, e * (.55f + .42f * fbm(d, u, 900, 5, 230)), ss(60, 900, a));
        if (h && L == 1) st += 3 * pn(d, u, 60, 231);
        if (h && L == 2) st += 1.6f * pn(d, u, 30, 232);
        F fixh = y0 + (wF < .5f && a > t1 ? mm : nb);
        hn[o] = lerp(st, fixh, hold[o]);
        out[o] = j == 0 || j == g.nu - 1 || hold[o] > .985f;
      }
    }
    if (h) free(h);
    h = hn;
    gp = g;
    LOG("grid %d x %d", g.nd, g.nu);
    carve(g, h, env, hold, K, Sc, out,
          L == 0   ? (quick ? 110 : 170)
          : L == 1 ? (quick ? 25 : 45)
                   : 12,
          .16f, P[0], P[1], P[2], P[3], L == 2 ? P[4] * .4f : P[4]);
    if (L < 2) ice(g, h, hold, out, P[5]);
    char nm[32];
    snprintf(nm, 32, "rivers%d", L);
    save(nm, h, g.n);
    free(env);
    free(hold);
    free(K);
    free(Sc);
    free(out);
  }
  LOG("rivers done");
  if (quick) return 0;
  // ---- finishing: hard and soft beds, loose rock, then rain
  {
    Grid g = G1;
    F *hold = fa(g.n), *soft = fa(g.n), *Sc = fa(g.n);
    if (gp.dx != g.dx) {
      F *n = fa(g.n);
#pragma omp parallel for schedule(dynamic, 16)
      for (int i = 0; i < g.nd; i++)
        for (int j = 0; j < g.nu; j++) n[(size_t)i * g.nu + j] = sampc(gp, h, DD(g, i), UU(g, j));
      free(h);
      h = n;
    }
    F *sl = fa(g.n), *one = fa(g.n);
    uint8_t *ou = calloc(g.n, 1);
#pragma omp parallel for schedule(dynamic, 16)
    for (int i = 0; i < g.nd; i++) {
      F d = DD(g, i), w[7];
      for (int j = 0; j < g.nu; j++) {
        size_t o = (size_t)i * g.nu + j;
        F u = UU(g, j), t0, t1, E, wF;
        kinds(warp(d, u), u, w);
        ranges(d, u, w, &E, &wF);
        hand(d, u, &t0, &t1);
        hold[o] = fmaxf(1 - ss(t0, t1, fabsf(u)), 1 - ss(.02f, .5f, wF));
        ou[o] = j == 0 || j == g.nu - 1 || hold[o] > .985f;
        one[o] = .6f + .8f * sat(.5f + fbm(d, u, 300, 2, 409));
      }
    }
    ice(g, h, hold, ou, 115);
    LOG("valley floors");
#pragma omp parallel for schedule(static)
    for (int i = 0; i < g.nd; i++)
      for (int j = 0; j < g.nu; j++) {
        int a = (i + g.nd - 1) % g.nd, b = (i + 1) % g.nd, p = j > 0 ? j - 1 : 0, q = j < g.nu - 1 ? j + 1 : j;
        F x = (h[(size_t)b * g.nu + j] - h[(size_t)a * g.nu + j]) / (2 * g.dx),
          y = (h[(size_t)i * g.nu + q] - h[(size_t)i * g.nu + p]) / ((q - p) * g.dx);
        sl[(size_t)i * g.nu + j] = sqrtf(x * x + y * y);
      }
#pragma omp parallel for schedule(dynamic, 16)
    for (int i = 0; i < g.nd; i++) {
      F d = DD(g, i), y0 = baseY(d), w[7];
      for (int j = 0; j < g.nu; j++) {
        size_t o = (size_t)i * g.nu + j;
        F u = UU(g, j), a = fabsf(u), t0, t1, E, wF;
        kinds(warp(d, u), u, w);
        ranges(d, u, w, &E, &wF);
        hand(d, u, &t0, &t1);
        F fx = 1 - ss(t0, t1, a);
        hold[o] = fx;
        F mt = wF * (1 - w[6] * .65f);
        // beds of old lava stand out as bands of cliff with ledges between
        F per = 58 + 14 * pn(d, u, 5200, 401), x = (h[o] + 17 * pn(d, u, 1500, 402) + 6 * pn(d, u, 380, 403)) / per,
          fr = x - floorf(x), st = (floorf(x) + ss(.30f, .74f, fr) - x) * per;
        F lay = ss(-.25f, .45f, fbm(d, u, 2300, 2, 404) + .2f);
        h[o] += (1 - fx) * mt * lay * ss(.42f, .95f, sl[o]) * ss(200, 420, h[o]) * st * .40f;
        F x2 = (h[o] + 5 * pn(d, u, 260, 406)) / 13.f, f2 = x2 - floorf(x2),
          s2 = (floorf(x2) + ss(.28f, .76f, f2) - x2) * 13;
        (void)s2;
        Sc[o] = lerp(1.35f, 2.6f, ss(-.1f, .6f, fbm(d, u, 620, 3, 407)));
        soft[o] = (1 - fx) * (wF > .5f ? lerp(.75f, 1.f, mt) : .30f + .55f * ss(.12f, .4f, sl[o])) *
                  (.55f + .9f * ss(-.6f, .6f, fbm(d, u, 500, 3, 408)));
      }
    }
    slide(g, h, Sc, hold, 3);
    LOG("beds and loose rock");
    {
      F *hh = fa(g.n);
      for (size_t o = 0; o < g.n; o++) hh[o] = fmaxf(hold[o], ou[o] ? 1 : 0);
#pragma omp parallel for schedule(dynamic, 16)
      for (int i = 0; i < g.nd; i++) {
        F d = DD(g, i);
        for (int j = 0; j < g.nu; j++) {
          size_t o = (size_t)i * g.nu + j;
          h[o] += (1 - hh[o]) * 1.4f * pn(d, UU(g, j), 27, 410);
        }
      }
      carve(g, h, h, hh, one, Sc, ou, 4, .16f, P[0], P[1], 0, 2500, .02f);
      free(hh);
    }
    LOG("gullies");
#pragma omp parallel for
    for (size_t o = 0; o < g.n; o++) Sc[o] *= .92f;
    slide(g, h, Sc, hold, 2);
#pragma omp parallel for schedule(static)
    for (int i = 0; i < g.nd; i++) {
      F d = DD(g, i), y0 = baseY(d);
      for (int j = 0; j < g.nu; j++) {
        size_t o = (size_t)i * g.nu + j;
        if (hold[o] > 0) h[o] = lerp(h[o], y0 + nearH(d, UU(g, j)), hold[o]);
      }
    }
    save("H8", h, g.n);
    // ---- the strip nearest the road again at 4 m, with rock steps, humps and fine gullies
    {
      Grid n;
      n.dx = 4;
      n.nd = 7000;
      n.nu = 701;
      n.n = (size_t)n.nd * n.nu;
      F *k = fa(n.n), *so = fa(n.n), *hd = fa(n.n), *sc = fa(n.n);
#pragma omp parallel for schedule(dynamic, 16)
      for (int i = 0; i < n.nd; i++) {
        F d = DD(n, i), y0 = baseY(d), w[7];
        for (int j = 0; j < n.nu; j++) {
          size_t o = (size_t)i * n.nu + j;
          F u = UU(n, j), a = fabsf(u), t0, t1, E, wF;
          kinds(warp(d, u), u, w);
          ranges(d, u, w, &E, &wF);
          hand(d, u, &t0, &t1);
          F fx = 1 - ss(t0 * .80f, t1 * .8f, a), z = sampc(g, h, d, u),
            gx = (samp(g, h, d + 10, u) - samp(g, h, d - 10, u)) / 20,
            gy = (samp(g, h, d, u + 10) - samp(g, h, d, u - 10)) / 20, q = sqrtf(gx * gx + gy * gy);
          z += (1 - fx) * (.9f * fbm(d, u, 46, 3, 501) * (.35f + 1.3f * ss(.1f, .7f, q)));
          F alp = wF * (1 - w[6] * .5f), x = (z + 2.6f * pn(d, u, 120, 502) + 1.1f * pn(d, u, 41, 503)) / 7.5f,
            f = x - floorf(x), s1 = (floorf(x) + ss(.25f, .72f, f) - x) * 7.5f,
            crag = ss(.05f, .5f, fbm(d, u, 260, 3, 504) + .15f);
          z += (1 - fx) * alp * crag * crag * ss(.5f, .9f, q) * s1 * .45f;
          k[o] = z;
          hd[o] = fx;
          so[o] = (1 - fx) * (.35f + .65f * ss(.08f, .45f, q));
          sc[o] = lerp(1.3f, 3.f, crag);
        }
      }
      {
        uint8_t *o4 = calloc(n.n, 1);
        F *hh = fa(n.n), *kk = fa(n.n);
#pragma omp parallel for schedule(dynamic, 16)
        for (int i = 0; i < n.nd; i++) {
          F d = DD(n, i), w[7];
          for (int j = 0; j < n.nu; j++) {
            size_t o = (size_t)i * n.nu + j;
            F u = UU(n, j), E, wF;
            kinds(warp(d, u), u, w);
            ranges(d, u, w, &E, &wF);
            hh[o] = fmaxf(hd[o], 1 - ss(.02f, .5f, wF));
            o4[o] = j == 0 || j == n.nu - 1 || hh[o] > .985f;
            kk[o] = .5f + 1.f * sat(.5f + fbm(d, u, 170, 2, 509));
            k[o] += (1 - hh[o]) * .8f * pn(d, u, 15, 510);
          }
        }
        carve(n, k, k, hh, kk, sc, o4, 5, .16f, P[2], P[1], 0, 900, .02f);
        free(o4);
        free(hh);
        free(kk);
      }
      slide(n, k, sc, hd, 2);
#pragma omp parallel for schedule(static)
      for (int i = 0; i < n.nd; i++) {
        F d = DD(n, i), y0 = baseY(d);
        for (int j = 0; j < n.nu; j++) {
          size_t o = (size_t)i * n.nu + j;
          F u = UU(n, j), t0, t1;
          hand(d, u, &t0, &t1);
          F fx = 1 - ss(t0, t1, fabsf(u));
          if (fx > 0) k[o] = lerp(k[o], y0 + nearH(d, u), fx);
        }
      }
      save("H4", k, n.n);
      LOG("near strip");
    }
  }
  return 0;
}
