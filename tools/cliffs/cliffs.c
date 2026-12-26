// cliffs.c: builds rock faces as depth fields that repeat without a seam, then works out slopes, shade and colour.
// kinds: 0 massive jointed sandstone, 1 ledgy shale slope, 2 pink limestone, 3 mountain rock.
// out: tools/out/cliffs/<kind>.{c,n,m}.u8  (c = tint rgb + height, n = slope x, slope y, open sky, m = how rough)
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
#ifndef OUT
#define OUT "tools/out/cliffs" // run from the top of the repository
#endif
typedef float F;
#define N 1024
#define IX(x, y) ((size_t)(((y) & (N - 1)) * N + ((x) & (N - 1))))
static inline F cl(F x, F a, F b) { return x < a ? a : x > b ? b : x; }
static inline F sat(F x) { return cl(x, 0, 1); }
static inline F lerp(F a, F b, F t) { return a + (b - a) * t; }
static inline F ss(F a, F b, F x) {
  x = sat((x - a) / (b - a));
  return x * x * (3 - 2 * x);
}
static inline uint32_t hs(int x, int y, int s) {
  uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)s * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  h *= 2654435761u;
  return h ^ (h >> 15);
}
static inline F rf(int x, int y, int s) { return (hs(x, y, s) & 0xffffff) / 16777216.f; }
// noise with whole numbers of waves both ways: fx cycles across, fy cycles up
static F pn(F x, F y, int fx, int fy, int s) {
  x = x / N * fx;
  y = y / N * fy;
  int X = (int)floorf(x), Y = (int)floorf(y);
  x -= X;
  y -= Y;
  F u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10);
  F r[4];
  for (int k = 0; k < 4; k++) {
    int i = ((X + (k & 1)) % fx + fx) % fx, j = ((Y + (k >> 1)) % fy + fy) % fy;
    F a = (hs(i, j, s) & 0xffff) * (6.2831853f / 65536.f);
    r[k] = cosf(a) * (x - (k & 1)) + sinf(a) * (y - (k >> 1));
  }
  return 1.45f * lerp(lerp(r[0], r[1], u), lerp(r[2], r[3], u), v);
}
static F fbm(F x, F y, int fx, int fy, int o, int s) {
  F a = 1, t = 0, n = 0;
  for (int i = 0; i < o; i++) {
    t += a * pn(x, y, fx, fy, s + i * 31);
    n += a * a;
    a *= .5f;
    fx *= 2;
    fy *= 2;
  }
  return t / sqrtf(n);
}
static F n1(F y, int f, int s) { return pn(.37f * N, y, 1, f, s) * 1.6f; }
static F z[N * N], ao[N * N], col[N * N * 3], var[N * N], ro[N * N], tmp[N * N];
static F M;                          // M = metres per dot
static void blur(F *a, F sx, F sy) { // soft both ways, sizes in dots
  for (int p = 0; p < 2; p++) {
    F s = p ? sy : sx;
    if (s < .3f) continue;
    int r = (int)(s * 2.6f) + 1;
    F w[256], t = 0;
    for (int i = -r; i <= r; i++) {
      w[i + r] = expf(-.5f * i * i / (s * s));
      t += w[i + r];
    }
#pragma omp parallel for
    for (int y = 0; y < N; y++)
      for (int x = 0; x < N; x++) {
        F v = 0;
        for (int i = -r; i <= r; i++) v += w[i + r] * a[p ? IX(x, y + i) : IX(x + i, y)];
        tmp[IX(x, y)] = v / t;
      }
    memcpy(a, tmp, sizeof(F) * N * N);
  }
}
// upright panels: widths vary, edges wander a little with height. gives the panel number and how far (in metres) to its nearest edge
static int CE[8][64], CN[8];
static void cols(int k, F wmin, F wmax, int seed) {
  int n = 0;
  F x = 0;
  CE[k][n++] = 0;
  while (1) {
    x += (wmin + (wmax - wmin) * rf(n, k, seed)) / M;
    if (x > N - wmin / M * .7f) break;
    CE[k][n++] = (int)x;
  }
  CN[k] = n;
  CE[k][n] = N;
}
static int panel(int k, F x, F *e, F *c, F *w) {
  x = fmodf(x + 4 * N, N);
  int i = 0;
  while (i < CN[k] - 1 && CE[k][i + 1] <= x) i++;
  F a = CE[k][i], b = CE[k][i + 1];
  *e = fminf(x - a, b - x) * M;
  *c = (a + b) / 2;
  *w = (b - a) * M;
  return i;
}
static void save(int k, const char *n, const uint8_t *b, size_t c) {
  char p[99];
  snprintf(p, 99, OUT "/%d.%s.u8", k, n);
  FILE *f = fopen(p, "wb");
  fwrite(b, 1, c, f);
  fclose(f);
}
static void shade(F reach) { // how much sky each spot sees, over several distances
#pragma omp parallel for
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      F h = z[IX(x, y)], s = 0;
      for (int a = 0; a < 16; a++) {
        F c = cosf(a * .392699f), q = sinf(a * .392699f), m = 0;
        for (F r = 1.3f; r < reach / M; r *= 1.45f) {
          F v = (z[IX((int)lroundf(x + c * r), (int)lroundf(y + q * r))] - h) / (r * M);
          if (v > m) m = v;
        }
        s += 1 / (1 + m * m);
      }
      ao[IX(x, y)] = s / 16;
    }
}
static void finish(int k, F str) {
  uint8_t *c = malloc(N * N * 4), *n = malloc(N * N * 3), *r = malloc(N * N);
  F lo = 1e9, hi = -1e9;
  for (int i = 0; i < N * N; i++) {
    lo = fminf(lo, z[i]);
    hi = fmaxf(hi, z[i]);
  }
  double m[3] = {0, 0, 0}, am = 0;
  for (int i = 0; i < N * N; i++) {
    for (int e = 0; e < 3; e++) m[e] += col[i * 3 + e];
    am += ao[i];
  }
  for (int e = 0; e < 3; e++) m[e] /= N * N;
  am /= N * N;
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      size_t o = IX(x, y);
      F gx = (z[IX(x + 1, y)] - z[IX(x - 1, y)]) / (2 * M) * str,
        gy = (z[IX(x, y + 1)] - z[IX(x, y - 1)]) / (2 * M) * str, l = 1 / sqrtf(1 + gx * gx + gy * gy);
      n[o * 3] = (uint8_t)(127.5f * (1 - gx * l) + .5f);
      n[o * 3 + 1] = (uint8_t)(127.5f * (1 + gy * l) + .5f); /* y counts down the picture, slopes count up the wall */
      n[o * 3 + 2] = (uint8_t)(255 * sat(ao[o]) + .5f);
      for (int e = 0; e < 3; e++) c[o * 4 + e] = (uint8_t)(255 * sat(col[o * 3 + e] / m[e] * .5f) + .5f);
      c[o * 4 + 3] = (uint8_t)(255 * (z[o] - lo) / (hi - lo) + .5f);
      r[o] = (uint8_t)(255 * sat(ro[o] + .22f * sat(.62f - ao[o])) + .5f); /* nothing rubs the cracks smooth */
    }
  save(k, "c", c, N * N * 4);
  save(k, "n", n, N * N * 3);
  save(k, "m", r, N * N);
  printf("kind %d depth %.1f m, open sky %.2f\n", k, hi - lo, am);
  free(c);
  free(n);
  free(r);
}

// blocks of rock: tall cells with mostly upright and level sides. gives the block's number, how far to its edge (metres) and where we are in it (-1 to 1)
static F SQ = .62f;
static uint32_t block(F x, F y, int nx, int ny, int seed, F *e, F *u, F *v) {
  F X = x / N * nx, Y = y / N * ny;
  int cx = (int)floorf(X), cy = (int)floorf(Y);
  F d1 = 9, d2 = 9;
  uint32_t id = 0;
  F bu = 0, bv = 0;
  for (int b = -2; b <= 2; b++)
    for (int a = -2; a <= 2; a++) {
      int qx = ((cx + a) % nx + nx) % nx, qy = ((cy + b) % ny + ny) % ny;
      uint32_t h = hs(qx, qy, seed);
      F ox = cx + a + .5f + .86f * ((h & 1023) / 1023.f - .5f) + .5f * ((cy + b) & 1),
        oy = cy + b + .5f + .90f * ((h >> 10 & 1023) / 1023.f - .5f), dx = X - ox, dy = Y - oy, ax = fabsf(dx),
        ay = fabsf(dy), d = SQ * fmaxf(ax, ay) + (1 - SQ) * (ax + ay) - .20f * (h >> 20 & 255) / 255.f;
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = h;
        bu = dx;
        bv = dy;
      } else if (d < d2)
        d2 = d;
    }
  *e = (d2 - d1) * .62f * (N * M / nx);
  *u = bu * 1.6f;
  *v = bv * 1.6f;
  return id * 2654435761u;
}
static inline F rb(uint32_t id, int k) {
  id ^= k * 0x9e3779b9u;
  id = (id ^ (id >> 15)) * 2246822519u;
  id ^= id >> 13;
  return (id >> 8) / 16777216.f;
}
// water runs down the leaning face, cuts runnels where the rock is soft and drops what it carries
static F soft[N * N];
static void rain(long n, F tilt, F cap, F er, int rad, int seed) {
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
#pragma omp parallel for schedule(dynamic, 4000)
  for (long k = 0; k < n; k++) {
    F x = rf((int)k, 1, seed) * N, y = rf((int)k, 2, seed) * N, dx = 0, dy = 1, sed = 0, w = 1, v = 1;
    for (int t = 0; t < 420; t++) {
      int X = (int)floorf(x), Y = (int)floorf(y);
      F fx = x - X, fy = y - Y, a = z[IX(X, Y)], b = z[IX(X + 1, Y)], c = z[IX(X, Y + 1)], d = z[IX(X + 1, Y + 1)],
        gx = ((b - a) * (1 - fy) + (d - c) * fy) / M, gy = ((c - a) * (1 - fx) + (d - b) * fx) / M - tilt;
      dx = dx * .35f - gx * .65f;
      dy = dy * .35f - gy * .65f;
      F l = sqrtf(dx * dx + dy * dy);
      if (l < 1e-5f) break;
      dx /= l;
      dy /= l;
      F h0 = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy, nx = x + dx, ny = y + dy;
      int X2 = (int)floorf(nx), Y2 = (int)floorf(ny);
      F f2 = nx - X2, g2 = ny - Y2;
      F h1 = (z[IX(X2, Y2)] * (1 - f2) + z[IX(X2 + 1, Y2)] * f2) * (1 - g2) +
             (z[IX(X2, Y2 + 1)] * (1 - f2) + z[IX(X2 + 1, Y2 + 1)] * f2) * g2;
      F dh = h1 - h0 - tilt * dy * M, q = soft[IX(X, Y)], cp = fmaxf(-dh, .01f * M) * v * w * cap;
      if (sed > cp || dh > 0) {
        F am = dh > 0 ? fminf(dh, sed) : (sed - cp) * .10f;
        sed -= am;
        z[IX(X, Y)] += am * (1 - fx) * (1 - fy);
        z[IX(X + 1, Y)] += am * fx * (1 - fy);
        z[IX(X, Y + 1)] += am * (1 - fx) * fy;
        z[IX(X + 1, Y + 1)] += am * fx * fy;
      } else {
        F am = fminf((cp - sed) * er * q, -dh * .4f);
        for (int i = 0; i < nb; i++) z[IX(X + ox[i], Y + oy[i])] -= am * wt[i];
        sed += am;
      }
      v = sqrtf(fmaxf(.1f, v * v * .92f - dh * .5f / M));
      if (v > 2.5f) v = 2.5f;
      w *= .9925f;
      x = nx;
      y = ny;
      if (w < .06f) break;
    }
  }
}
// beds: a value for each level, bent a little and fading in and out along the face
static F bedat(const F *b, F yy) {
  int i = (int)floorf(yy);
  F f = yy - i;
  return lerp(b[i & (N - 1)], b[(i + 1) & (N - 1)], f);
}

#define UPR(u, v) (.22f + .78f * ss(-.12f, .30f, fabsf(u) - .62f * fabsf(v)))
static void massive(void) {
  M = 128.f / N;
  SQ = .86f; // 128 m square
#pragma omp parallel for schedule(dynamic, 16)
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      size_t o = IX(x, y);
      F wx = pn(x, y, 4, 5, 21) * 14 + pn(x, y, 11, 14, 22) * 5 + pn(x, y, 37, 41, 24) * 1.8f,
        wy = pn(x, y, 5, 4, 25) * 16 + pn(x, y, 15, 11, 26) * 6 + pn(x, y, 43, 35, 27) * 1.6f, e, u, v, d = 0, fr = .5f;
      uint32_t b0 = block(x + wx, y + wy, 5, 1, 31, &e, &u, &v);
      d += 6.0f * (rb(b0, 0) - .5f) - 1.8f * u * u - 2.0f * expf(-e * e / .5f) * UPR(u, v) +
           1.2f * u * (rb(b0, 1) - .5f);
      uint32_t b1 = block(x + wx * 1.1f + 41, y + wy, 13, 2, 32, &e, &u, &v);
      d += 3.2f * (rb(b1, 0) - .5f) - .5f * u * u -
           1.25f * expf(-e * e / .12f) * (.25f + .75f * rb(b1, 2)) * UPR(u, v) + .8f * u * (rb(b1, 1) - .5f);
      fr += .55f * (rb(b1, 3) - .5f);
      // an arch-roofed hollow where a slab let go
      if (rb(b1, 4) < .55f) {
        F q = v + .60f * rb(b1, 6) - .34f * (1 - sqrtf(fmaxf(0, 1 - u * u * 1.6f)));
        F k = ss(0, .02f, q) * ss(.85f, .2f, q) * ss(.80f, .62f, fabsf(u));
        d -= 2.1f * k * (.5f + rb(b1, 5));
        fr += .42f * k;
      }
      uint32_t b2 = block(x + wx * .8f, y + wy * .8f + 77, 30, 6, 33, &e, &u, &v);
      d += 1.30f * (rb(b2, 0) - .5f) - .55f * expf(-e * e / .035f) * ss(.35f, .9f, rb(b2, 2)) * UPR(u, v) +
           .45f * u * (rb(b2, 1) - .5f);
      fr += .28f * (rb(b2, 3) - .5f);
      uint32_t b3 = block(x + wx * .6f, y + wy * .6f + 19, 60, 26, 34, &e, &u, &v);
      d += .40f * (rb(b3, 0) - .5f) * ss(-.3f, .5f, pn(x, y, 5, 6, 35)) -
           .16f * expf(-e * e / .012f) * ss(.5f, .95f, rb(b3, 2));
      z[o] = d;
      var[o] = fr;
    }
  {
    F bd[N], bc[N];
    for (int y = 0; y < N; y++) {
      bd[y] = n1(y, 8, 51) + .7f * n1(y, 19, 52) + .45f * n1(y, 47, 53) + .25f * n1(y, 101, 54);
      bc[y] = n1(y, 13, 55) + .6f * n1(y, 37, 56);
    }
#pragma omp parallel for
    for (int y = 0; y < N; y++)
      for (int x = 0; x < N; x++) {
        size_t o = IX(x, y);
        F yy = y + pn(x, y, 4, 3, 57) * 16 + pn(x, y, 13, 6, 58) * 5 + pn(x, y, 40, 20, 60) * 1.6f, a = bedat(bd, yy),
          c = bedat(bc, yy), k = ss(-.15f, .75f, fbm(x, y, 5, 4, 3, 59));
        z[o] += k * (.50f * ss(.1f, .6f, a) - .62f * ss(.40f, .95f, -a));
        var[o] += .24f * c * (.4f + .6f * k);
        soft[o] = .5f + .5f * ss(.2f, -.4f, a);
      }
  }
  blur(z, .7f, .7f);
  rain(60000, 2.6f, .10f, .10f, 2, 5);
#pragma omp parallel for
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      size_t o = IX(x, y);
      z[o] += .42f * fbm(x, y, 24, 20, 5, 61) + .13f * fbm(x, y, 90, 150, 2, 62) + .05f * pn(x, y, 250, 250, 63);
    }
  shade(26);
  // colour: fresh rock is pale orange, old faces are deeper; dark water stains hang down from the edges, pale ones beside them
  F *st = calloc(N * N, 4);
#pragma omp parallel for
  for (int x = 0; x < N; x++) {
    F s = 0;
    for (int p = 0; p < 2; p++)
      for (int y = 0; y < N; y++) {
        size_t o = IX(x, y);
        F src = ss(-.08f, .42f, fbm(x, y, 44, 5, 3, 71)) * ss(-.45f, .30f, fbm(x, y, 4, 3, 2, 75));
        F ed = ss(.15f, 1.1f, z[IX(x, y - 5)] - z[IX(x, y + 3)]);
        s = fmaxf(s * .9962f, src * (.34f + .86f * ed));
        st[o] = s;
      }
  }
  blur(st, .9f, 4);
#pragma omp parallel for
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      size_t o = IX(x, y);
      F v = var[o], a = ao[o], g = fbm(x, y, 12, 14, 4, 73),
        t = 1 + .34f * (v - .5f) + .16f * g + .06f * pn(x, y, 180, 240, 74);
      F r = .80f * t, gg = .50f * t * (1 + .16f * (v - .5f)),
        b = .33f * t * (1 + .30f * (v - .5f)); // pale beds lean pink
      F s = sat(st[o] * 1.75f * (.62f + .62f * fbm(x, y, 90, 4, 2, 78)));
      r = lerp(r, .27f, s * .80f);
      gg = lerp(gg, .19f, s * .78f);
      b = lerp(b, .17f, s * .74f);
      F pl = ss(.30f, .85f, fbm(x, y, 60, 3, 2, 76)) * (1 - s) * .34f * ss(-.2f, .5f, fbm(x, y, 3, 3, 2, 77));
      r = lerp(r, .93f, pl);
      gg = lerp(gg, .74f, pl);
      b = lerp(b, .58f, pl);
      /* desert varnish has a dull gloss; water keeps its streaks smooth; fresh breaks are as rough as sandpaper */
      ro[o] = lerp(.86f + .05f * g + .10f * (v - .5f), .36f, s * .92f) + .05f * pl;
      F k = .50f + .60f * a;
      col[o * 3] = r * k;
      col[o * 3 + 1] = gg * k;
      col[o * 3 + 2] = b * k;
    }
  free(st);
  finish(0, 1.0f);
}

static void ledges(void) {
  M = 64.f / N;
  SQ = .95f; // 64 m square: thin hard beds stepping out of a soft, rubbly slope
  F bd[N], bh[N], bc[N];
  {
    int y = 0, i = 0;
    while (y < N) {
      F hard = rf(i, 1, 101);
      int t = (int)((hard > .52f ? (.4f + 2.0f * rf(i, 2, 102)) : (1.0f + 3.8f * rf(i, 2, 102))) / M);
      for (int q = 0; q < t && y < N; q++, y++) {
        F f = (F)q / t;
        bh[y] = hard > .52f ? hard : 0;
        bd[y] = hard > .52f ? (.45f + .9f * hard) * (1 - .25f * f) : -.25f - .55f * f;
        bc[y] = rf(i, 3, 103);
      }
      i++;
    }
  }
#pragma omp parallel for schedule(dynamic, 16)
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      size_t o = IX(x, y);
      F yy = y + pn(x, y, 3, 2, 110) * 16 + pn(x, y, 11, 6, 111) * 6 + pn(x, y, 37, 18, 109) * 2, a = bedat(bd, yy),
        h = bedat(bh, yy), k = ss(-.65f, .25f, fbm(x, y, 7, 5, 3, 112)), e, u, v;
      uint32_t b = block(x + pn(x, y, 20, 20, 113) * 3, yy + pn(x, y, 18, 18, 114) * 1.5f, 34, 24, 115, &e, &u, &v);
      F d = (h > .3f ? a * (.45f + .95f * rb(b, 0)) - .55f * expf(-e * e / .02f) : a) * k * 1.25f +
            .55f * fbm(x, y, 9, 7, 3, 116);
      z[o] = d;
      var[o] = .5f + .5f * (bedat(bc, yy) - .5f) + .25f * (h > .3f) * (rb(b, 1) - .3f);
      soft[o] = h > .3f ? .12f : 1;
    }
  blur(z, .8f, .8f);
  rain(150000, 1.15f, .30f, .22f, 2, 7);
// broken rock lies about on it
#pragma omp parallel for
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      size_t o = IX(x, y);
      F bl = 0, k2 = ss(-.5f, .5f, fbm(x, y, 6, 6, 3, 119));
      for (int s = 0; s < 3; s++) {
        F c = 15.f / (1 << s);
        int n = (int)(N / c);
        F X = (F)x / N * n, Y = (F)y / N * n;
        int cx = (int)X, cy = (int)Y;
        for (int a = -1; a <= 1; a++)
          for (int b = -1; b <= 1; b++) {
            int q = ((cx + a) % n + n) % n, w = ((cy + b) % n + n) % n;
            if (rf(q, w, 120 + s) > .10f + .24f * k2) continue;
            F an = rf(q, w, 160 + s) * 3.14f, dx0 = X - (cx + a + .2f + .6f * rf(q, w, 130 + s)),
              dy0 = Y - (cy + b + .2f + .6f * rf(q, w, 140 + s)), dx = dx0 * cosf(an) + dy0 * sinf(an),
              dy = (-dx0 * sinf(an) + dy0 * cosf(an)) * 1.4f, r = .20f + .34f * rf(q, w, 150 + s),
              m = fmaxf(fabsf(dx), fabsf(dy)) * .7f + .3f * (fabsf(dx) + fabsf(dy)), k = 1 - m / r;
            if (k > 0) bl = fmaxf(bl, fminf(k * 2.2f, 1) * r * c * M * .75f);
          }
      }
      z[o] += bl;
      if (bl > .02f) var[o] += .10f;
      z[o] += .12f * fbm(x, y, 40, 40, 4, 118);
    }
  shade(9);
#pragma omp parallel for
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      size_t o = IX(x, y);
      F v = var[o], g = fbm(x, y, 10, 16, 4, 160), t = 1 + .42f * (v - .5f) + .16f * g + .07f * pn(x, y, 200, 200, 161),
        bdv = n1(y + pn(x, y, 3, 2, 110) * 16, 11, 162);
      F r = .72f * t, gg = .42f * t * (1 + .12f * bdv), b = .30f * t * (1 + .26f * bdv);
      ro[o] = .90f + .05f * g - .16f * ss(.35f, .9f, v) -
              .20f * ss(.35f, .9f, fbm(x, y, 34, 5, 3, 165)) * ss(.5f, .9f, ao[o]);
      F k = .40f + .74f * ao[o];
      col[o * 3] = r * k;
      col[o * 3 + 1] = gg * k;
      col[o * 3 + 2] = b * k;
    }
  finish(1, 1.0f);
}

static void lime(void) {
  M = 48.f / N;
  SQ = .62f; // 48 m square: pink and white beds worn round, cut by upright runnels
  F bd[N], hd[N];
  for (int y = 0; y < N; y++) {
    bd[y] = n1(y, 7, 201) + .8f * n1(y, 17, 202) + .5f * n1(y, 41, 203) + .25f * n1(y, 90, 204);
    hd[y] = n1(y, 5, 205) + .7f * n1(y, 14, 206) + .3f * n1(y, 40, 207);
  }
#pragma omp parallel for
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      size_t o = IX(x, y);
      F yy = y + pn(x, y, 3, 2, 210) * 14 + pn(x, y, 9, 5, 211) * 6 + pn(x, y, 31, 14, 208) * 2, a = bedat(bd, yy),
        k = .55f + .6f * sat(.5f + fbm(x, y, 6, 5, 3, 209)), e, u, v;
      uint32_t b = block(x + pn(x, y, 9, 9, 212) * 16, y + pn(x, y, 9, 9, 213) * 20, 9, 2, 214, &e, &u, &v);
      z[o] = k * 1.35f * tanhf(a * 1.3f) + 1.7f * (rb(b, 0) - .5f) - 1.3f * u * u - 1.0f * expf(-e * e / .5f) +
             .50f * fbm(x, y, 14, 14, 4, 217);
      soft[o] = lerp(1.0f, .18f, ss(-.3f, .6f, a));
    }
  blur(z, 1.2f, 1.2f);
  rain(260000, 1.9f, .34f, .26f, 3, 8);
  rain(120000, 1.9f, .22f, .18f, 2, 9);
  blur(z, .7f, .7f);
#pragma omp parallel for
  for (size_t o = 0; o < N * N; o++) z[o] += .10f * fbm(o % N, o / N, 70, 90, 3, 218);
  shade(8);
#pragma omp parallel for
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      size_t o = IX(x, y);
      F yy = y + pn(x, y, 3, 2, 210) * 14 + pn(x, y, 9, 5, 211) * 6 + pn(x, y, 31, 14, 208) * 2;
      F c = bedat(hd, yy), w = ss(.20f, .95f, c + .30f * fbm(x, y, 24, 8, 3, 220)), g = fbm(x, y, 14, 18, 4, 221),
        t = 1 + .17f * g + .06f * pn(x, y, 210, 210, 222);
      F r = lerp(.86f, .97f, w) * t, gg = lerp(.47f, .79f, w) * t, b = lerp(.27f, .64f, w) * t;
      F dr = ss(.1f, .8f, fbm(x, y, 48, 3, 2, 223)) * .42f * (1 - w);
      r = lerp(r, .95f, dr);
      gg = lerp(gg, .68f, dr);
      b = lerp(b, .50f, dr);
      ro[o] = lerp(.93f, .80f, w) + .04f * g - .22f * dr;
      F k = .40f + .72f * ao[o];
      col[o * 3] = r * k;
      col[o * 3 + 1] = gg * k * (.98f);
      col[o * 3 + 2] = b * k;
    }
  finish(2, 1.0f);
}

static void alpine(void) {
  M = 160.f / N;
  SQ = .7f; // 160 m square: ribs, chimneys and ledges of old lava
  F bd[N];
  for (int y = 0; y < N; y++) bd[y] = n1(y, 6, 303) + .7f * n1(y, 15, 304) + .4f * n1(y, 37, 305);
#pragma omp parallel for schedule(dynamic, 16)
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      size_t o = IX(x, y);
      F wx = pn(x, y, 3, 4, 310) * 46 + pn(x, y, 9, 12, 311) * 20 + pn(x, y, 26, 30, 312) * 7,
        wy = pn(x, y, 4, 3, 313) * 40 + pn(x, y, 11, 9, 314) * 18 + pn(x, y, 30, 26, 307) * 6, e, u, v, d = 0, fr = .5f;
      F a1 = 1 - fabsf(pn(x + wx, y + wy * .4f, 5, 2, 331)) * 2.1f,
        a2 = 1 - fabsf(pn(x + wx * .9f + 31, y + wy * .5f, 12, 4, 332)) * 2.1f,
        a3 = 1 - fabsf(pn(x + wx * .7f + 77, y + wy * .6f, 29, 11, 333)) * 2.1f,
        a4 = 1 - fabsf(pn(x + wx * .5f + 7, y + wy * .6f, 63, 30, 334)) * 2.1f;
      d += 6.5f * a1 + 3.6f * a2 * (.5f + .5f * sat(a1)) + 1.7f * a3 + .7f * a4;
      fr += .12f * a2;
      uint32_t b2 = block(x + wx * .6f, y + wy * .6f, 30, 20, 33, &e, &u, &v);
      d += 1.6f * (rb(b2, 0) - .5f) + .9f * u * (rb(b2, 1) - .5f);
      fr += .34f * (rb(b2, 3) - .5f);
      F a = bedat(bd, y + wy * .6f);
      d += 2.4f * tanhf(a * 1.5f) * ss(-.7f, .3f, fbm(x, y, 5, 4, 2, 309));
      z[o] = d + 1.3f * fbm(x, y, 20, 22, 5, 320);
      var[o] = fr + .12f * a;
      soft[o] = .35f + .65f * ss(.3f, -.4f, a);
    }
  blur(z, .8f, .8f);
  rain(220000, 1.5f, .34f, .24f, 2, 11);
#pragma omp parallel for
  for (size_t o = 0; o < N * N; o++) z[o] += .22f * fbm(o % N, o / N, 110, 110, 3, 321);
  shade(24);
#pragma omp parallel for
  for (int y = 0; y < N; y++)
    for (int x = 0; x < N; x++) {
      size_t o = IX(x, y);
      F g = fbm(x, y, 12, 12, 5, 330), t = 1 + .42f * (var[o] - .5f) + .20f * g + .06f * pn(x, y, 220, 220, 331),
        w = ss(.1f, .6f, fbm(x, y, 6, 8, 3, 332));
      F r = .60f * t, gg = .565f * t, b = .545f * t;
      r *= 1 + .10f * w;
      b *= 1 - .12f * w;
      F li = ss(.35f, .75f, fbm(x, y, 40, 44, 3, 333)) * .22f;
      r = lerp(r, .70f, li * .8f);
      gg = lerp(gg, .70f, li);
      b = lerp(b, .60f, li * .8f);
      F wt = ss(.25f, .85f, fbm(x, y, 38, 6, 3, 335)) *
             ss(-.2f, .5f, fbm(x, y, 5, 4, 2, 336)); /* snow melt trickles down it */
      ro[o] = lerp(.80f + .06f * g + .10f * (var[o] - .5f), .34f, wt * .85f) + .14f * li;
      F k = .40f + .76f * ao[o];
      col[o * 3] = r * k;
      col[o * 3 + 1] = gg * k;
      col[o * 3 + 2] = b * k;
    }
  finish(3, 1.0f);
}
int main(int c, char **v) {
  int k = c > 1 ? atoi(v[1]) : -1;
  if (k < 0 || k == 0) massive();
  if (k < 0 || k == 1) ledges();
  if (k < 0 || k == 2) lime();
  if (k < 0 || k == 3) alpine();
  return 0;
}
