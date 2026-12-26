// high.c: one tiling square of high cloud. red: ice cloud combed into threads by the wind; green: rows of small puffs; blue: a thin torn veil
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
#include <omp.h>
#define N 2048
static inline uint32_t h2(int x, int y, int s) {
  uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)s * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  h *= 2654435769u;
  return h ^ (h >> 15);
}
static inline float fr(uint32_t h) { return (h & 0xffffff) * (1.f / 16777216.f); }
static inline float cl(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static inline float ss(float a, float b, float x) {
  x = cl((x - a) / (b - a));
  return x * x * (3 - 2 * x);
}
static inline float mix(float a, float b, float t) { return a + (b - a) * t; }
// noise that repeats every per units
static float pn(float x, float y, int px, int py, int s) {
  int X = (int)floorf(x), Y = (int)floorf(y);
  x -= X;
  y -= Y;
  float u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10);
#define G(a, b)                                                                                                        \
  ({                                                                                                                   \
    uint32_t h = h2((((X + a) % px) + px) % px, (((Y + b) % py) + py) % py, s);                                        \
    float q = fr(h) * 6.2831853f;                                                                                      \
    cosf(q) * (x - a) + sinf(q) * (y - b);                                                                             \
  })
  return mix(mix(G(0, 0), G(1, 0), u), mix(G(0, 1), G(1, 1), u), v) * 1.5f;
}
static float fbm(float x, float y, int px, int py, int o, int s) {
  float a = 0, g = .5f;
  for (int i = 0; i < o; i++) {
    a += g * pn(x, y, px, py, s + i * 7);
    x *= 2;
    y *= 2;
    px *= 2;
    py *= 2;
    g *= .52f;
  }
  return a;
}
static float wor(float x, float y, int p, int s) {
  int X = (int)floorf(x), Y = (int)floorf(y);
  float m = 9;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) {
      uint32_t h = h2((((X + i) % p) + p) % p, (((Y + j) % p) + p) % p, s);
      float a = X + i + .1f + .8f * fr(h) - x, b = Y + j + .1f + .8f * fr(h * 16807u + 7u) - y;
      float d = a * a + b * b;
      if (d < m) m = d;
    }
  return sqrtf(m);
}
// round puffs set out in rows: every cell holds one, some are missing, sizes differ
static float puffs(float x, float y, int px, int py, int s, float miss) {
  int X = (int)floorf(x), Y = (int)floorf(y);
  float a = 0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) {
      uint32_t h = h2((((X + i) % px) + px) % px, (((Y + j) % py) + py) % py, s);
      float r1 = fr(h), r2 = fr(h * 16807u + 7u), r3 = fr(h * 48271u + 3u), r4 = fr(h * 69621u + 9u);
      if (r4 < miss) continue;
      float dx = X + i + .22f + .56f * r1 - x, dy = Y + j + .28f + .44f * r2 - y;
      float q = .23f + .17f * r3;
      a += expf(-(dx * dx + dy * dy) / (2 * q * q)) * (.7f + .5f * r3);
    }
  return a;
}
// a cobbled sheet: round cells side by side, set out in rough rows, with blue gaps between them. returns how far inside its cell a point is, and that cell's own number
static float cells(float x, float y, int px, int py, int s, float *id) {
  int X = (int)floorf(x), Y = (int)floorf(y);
  float a = 9, b = 9;
  uint32_t hb = 0;
  for (int j = -2; j <= 2; j++)
    for (int i = -2; i <= 2; i++) {
      uint32_t h = h2((((X + i) % px) + px) % px, (((Y + j) % py) + py) % py, s);
      float r1 = fr(h), r2 = fr(h * 16807u + 7u);
      float dx = X + i + .12f + .76f * r1 + .5f * ((Y + j) & 1) - x, dy = Y + j + .26f + .48f * r2 - y;
      float d = sqrtf(dx * dx + dy * dy * 1.25f);
      if (d < a) {
        b = a;
        a = d;
        hb = h;
      } else if (d < b)
        b = d;
    }
  *id = fr(hb * 48271u + 3u);
  return b - a;
}
static float *S0, *S1, *VX, *VY, *VT;
static inline float at(const float *F, float x, float y) {
  int X = (int)floorf(x), Y = (int)floorf(y);
  x -= X;
  y -= Y;
  int X1 = (X + 1) & (N - 1), Y1 = (Y + 1) & (N - 1);
  X &= N - 1;
  Y &= N - 1;
  return mix(mix(F[Y * N + X], F[Y * N + X1], x), mix(F[Y1 * N + X], F[Y1 * N + X1], x), y);
}
int main(int c, char **v) {
  size_t M = (size_t)N * N * 4;
  S0 = malloc(M);
  S1 = malloc(M);
  VX = malloc(M);
  VY = malloc(M);
  VT = malloc(M);
  float *A = malloc(M), *B = malloc(M), *C = malloc(M);
#pragma omp parallel for schedule(dynamic, 16)
  for (int j = 0; j < N; j++)
    for (int i = 0; i < N; i++) {
      float x = (float)i / N, y = (float)j / N;
      size_t o = (size_t)j * N + i;
      float th = .75f * fbm(x * 3, y * 3, 3, 3, 3, 11) + .35f * fbm(x * 9, y * 9, 9, 9, 2, 31);
      th += .10f * fbm(x * 26, y * 26, 26, 26, 2, 41);
      VX[o] = cosf(th);
      VY[o] = sinf(th);
      VT[o] = 1;
      float patch = ss(-.02f, .62f, fbm(x * 3, y * 5, 3, 5, 5, 51) + .13f * fbm(x * 14, y * 20, 14, 20, 3, 57) + .08f);
      float grain = fbm(x * 46, y * 170, 46, 170, 3, 71) + .55f * fbm(x * 18, y * 60, 18, 60, 2, 77);
      S0[o] = patch * powf(cl(.48f + 1.15f * grain), 3.0f);
      float p2 = ss(-.02f, .36f, fbm(x * 3 + .3f, y * 6, 3, 6, 4, 151));
      float g2 = fbm(x * 130, y * 330, 130, 330, 2, 171);
      S1[o] = p2 * powf(cl(.5f + 1.3f * g2), 2.2f);
    }
// comb the grain along the wind: each point gathers what blew over it, so threads start sharp and trail away
#pragma omp parallel for schedule(dynamic, 16)
  for (int j = 0; j < N; j++)
    for (int i = 0; i < N; i++) {
      size_t o = (size_t)j * N + i;
      float x = i, y = j, s = 0, w = 0, s2 = 0, w2 = 0;
      for (int k = 0; k < 300; k++) {
        int q = ((int)floorf(y) & (N - 1)) * N + ((int)floorf(x) & (N - 1));
        float g = expf(-k / 105.f);
        s += g * at(S0, x, y);
        w += g;
        if (k < 170) {
          float g2 = expf(-k / 52.f);
          s2 += g2 * at(S1, x, y);
          w2 += g2;
        }
        x -= VX[q] * 1.6f;
        y -= VY[q] * 1.6f;
      }
      A[o] = s / w;
      C[o] = s2 / w2;
    }
  float ma = 0, mc = 0;
  for (size_t o = 0; o < (size_t)N * N; o++) {
    if (A[o] > ma) ma = A[o];
    if (C[o] > mc) mc = C[o];
  }
  uint8_t *out = malloc((size_t)N * N * 3);
#pragma omp parallel for schedule(dynamic, 16)
  for (int j = 0; j < N; j++)
    for (int i = 0; i < N; i++) {
      float x = (float)i / N, y = (float)j / N;
      size_t o = (size_t)j * N + i;
      float a = A[o] / ma, cc = C[o] / mc;
      float r = cl(powf(a * 1.45f, 1.05f) * .80f + cc * .35f * cl(a * 3));
      // rows of puffs, small and close together, thinning out to nothing at the edges of each patch
      float wx = x + .016f * fbm(x * 5, y * 5, 5, 5, 3, 201) + .0022f * fbm(x * 90, y * 90, 90, 90, 3, 205),
            wy = y + .016f * fbm(x * 5, y * 5, 5, 5, 3, 221) + .0022f * fbm(x * 90, y * 90, 90, 90, 3, 225);
      float cov = fbm(x * 3 + .4f * fbm(x * 6, y * 6, 6, 6, 2, 283), y * 3, 3, 3, 4, 281) * 1.7f + .06f;
      float gate = ss(-.10f, .46f, cov);
      float c1, c2;
      float a1 = cells(wx * 52 + 1.1f * fbm(x * 12, y * 12, 12, 12, 3, 351),
                       wy * 60 + 1.1f * fbm(x * 12, y * 12, 12, 12, 3, 361), 52, 60, 251, &c1),
            a2 = cells(wx * 150 + 3 * fbm(x * 20, y * 20, 20, 20, 2, 311), wy * 160, 150, 160, 261, &c2);
      float open = .02f + .60f * (1 - gate) * (.5f + .9f * c1) + .10f * (c1 > .86f);
      float pf = ss(open - .06f, open + .50f,
                    a1 * (.80f + .5f * fbm(x * 13, y * 13, 13, 13, 3, 331)) + (a2 - .30f) * .13f +
                        .10f * fbm(x * 110, y * 110, 110, 110, 3, 341));
      pf *= .84f + .16f * ss(.0f, .5f, a2);
      pf *= ss(.0f, .34f, gate - .22f * c1);
      pf *= .80f + .30f * c1;
      float vl = ss(-.12f, 1.02f,
                    fbm(x * 4 + .4f * fbm(x * 8, y * 8, 8, 8, 3, 321), y * 8 + .7f * fbm(x * 8, y * 8, 8, 8, 3, 341), 4,
                        8, 6, 361) *
                            1.15f +
                        .30f);
      vl = cl(vl * (.66f + .55f * cc) + .10f * cc * cl(vl * 4) +
              .05f * fbm(x * 64, y * 64, 64, 64, 3, 381) * cl(vl * 3));
      uint8_t *p = out + o * 3;
      p[0] = (uint8_t)(255 * r + .5f);
      p[1] = (uint8_t)(255 * cl(pf) + .5f);
      p[2] = (uint8_t)(255 * vl + .5f);
    }
  FILE *f = fopen(v[1], "wb");
  fwrite(out, 1, (size_t)N * N * 3, f);
  fclose(f);
  return 0;
}
