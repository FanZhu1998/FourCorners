// cloud.c: grows a cumulus cloud, lights it from six sides and looks through it.
// Light that bounces around inside the cloud is worked out by letting it spread cell by cell (a diffusion solve) until it settles, which is what makes
// real clouds glow softly instead of looking like stone.
// usage: cloud W H D seed kind pitch out.raw   -> W*H*14 floats: light from right, left, top, front, back, bottom (sharp, then soft), opacity, soft opacity
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
#include <string.h>
#include <omp.h>
static inline uint32_t h3(int x, int y, int z) {
  uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)z * 2246822519u;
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
static uint32_t S;
static float R(void) {
  S = S * 1664525u + 1013904223u;
  uint32_t h = S;
  h ^= h >> 15;
  h *= 2246822519u;
  h ^= h >> 13;
  return fr(h);
}
// ---- tiling noise boxes, 128 cells a side, looked up with smooth steps ----
#define N 128
static float *WV, *PV[3];
static float gdot(uint32_t h, float x, float y, float z) {
  h &= 15;
  float u = h < 8 ? x : y, v = h < 4 ? y : (h == 12 || h == 14 ? x : z);
  return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
}
static float pnoise(float x, float y, float z, int per, int s) {
  int X = (int)floorf(x), Y = (int)floorf(y), Z = (int)floorf(z);
  x -= X;
  y -= Y;
  z -= Z;
  float u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10),
        w = z * z * z * (z * (z * 6 - 15) + 10);
#define HH(a, b, c)                                                                                                    \
  h3((((X + a) % per) + per) % per + s * 131, (((Y + b) % per) + per) % per + s * 17,                                  \
     (((Z + c) % per) + per) % per + s * 71)
  float a = mix(gdot(HH(0, 0, 0), x, y, z), gdot(HH(1, 0, 0), x - 1, y, z), u),
        b = mix(gdot(HH(0, 1, 0), x, y - 1, z), gdot(HH(1, 1, 0), x - 1, y - 1, z), u),
        c = mix(gdot(HH(0, 0, 1), x, y, z - 1), gdot(HH(1, 0, 1), x - 1, y, z - 1), u),
        d = mix(gdot(HH(0, 1, 1), x, y - 1, z - 1), gdot(HH(1, 1, 1), x - 1, y - 1, z - 1), u);
  return mix(mix(a, b, v), mix(c, d, v), w);
}
static float wnoise(float x, float y, float z, int per) {
  int X = (int)floorf(x), Y = (int)floorf(y), Z = (int)floorf(z);
  float m = 9;
  for (int k = -1; k <= 1; k++)
    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        int a = X + i, b = Y + j, c = Z + k;
        uint32_t h = h3(((a % per) + per) % per + 901, ((b % per) + per) % per + 77, ((c % per) + per) % per + 55);
        float p = a + fr(h) - x, q = b + fr(h * 16807u + 7u) - y, r = c + fr(h * 48271u + 11u) - z;
        float d = p * p + q * q + r * r;
        if (d < m) m = d;
      }
  return sqrtf(m);
}
static void boxes(void) {
  WV = malloc(N * N * N * 4);
  for (int c = 0; c < 3; c++) PV[c] = malloc(N * N * N * 4);
#pragma omp parallel for schedule(dynamic)
  for (int k = 0; k < N; k++)
    for (int j = 0; j < N; j++)
      for (int i = 0; i < N; i++) {
        size_t o = ((size_t)k * N + j) * N + i;
        float x = i * 8.f / N, y = j * 8.f / N, z = k * 8.f / N;
        WV[o] = wnoise(x, y, z, 8);
        for (int c = 0; c < 3; c++) PV[c][o] = pnoise(x, y, z, 8, c);
      }
}
static inline float look(const float *V, float x, float y, float z) {
  x *= N / 8.f;
  y *= N / 8.f;
  z *= N / 8.f;
  int X = (int)floorf(x), Y = (int)floorf(y), Z = (int)floorf(z);
  x -= X;
  y -= Y;
  z -= Z;
  int X1 = (X + 1) & (N - 1), Y1 = (Y + 1) & (N - 1), Z1 = (Z + 1) & (N - 1);
  X &= N - 1;
  Y &= N - 1;
  Z &= N - 1;
#define A(a, b, c) V[((size_t)(c) * N + (b)) * N + (a)]
  float a = mix(A(X, Y, Z), A(X1, Y, Z), x), b = mix(A(X, Y1, Z), A(X1, Y1, Z), x),
        c = mix(A(X, Y, Z1), A(X1, Y, Z1), x), d = mix(A(X, Y1, Z1), A(X1, Y1, Z1), x);
  return mix(mix(a, b, y), mix(c, d, y), z);
}
typedef struct {
  float x, y, z, r, k;
  int lv;
} Ball;
static Ball *B;
static int nB = 0, cB = 0;
static void ball(float x, float y, float z, float r, float k, int lv) {
  if (nB == cB) {
    cB = cB ? cB * 2 : 4096;
    B = realloc(B, cB * sizeof(Ball));
  }
  B[nB++] = (Ball){x, y, z, r, k, lv};
}
static float base, asp, dz, limx = .44f, anv = 9;
static int mainB = 0;
// a rising column with a rounded head
static void turret(float x, float z, float y0, float top, float rad, float lean, float leanz) {
  float y = y0, h = top - y0;
  int n = 0;
  while (n < 60) {
    float t = (y - y0) / h;
    float r = rad * (1.10f - .34f * t + .16f * sinf(t * 7 + x * 40)) * (.84f + .32f * R());
    if (y + r > top) {
      r = fmaxf(rad * .45f, fminf(r, (top - y)));
      ball(x + lean * t, top - r, z + leanz * t, r, .5f, 0);
      break;
    }
    int m = 2 + (int)(R() * 2);
    for (int k = 0; k < m; k++)
      ball(x + lean * t + (R() - .5f) * rad * .95f, y + (R() - .4f) * r * .5f, z + leanz * t + (R() - .5f) * rad * .95f,
           r * (.72f + .36f * R()), .5f, 0);
    y += r * .62f;
    n++;
  }
}
static void sprout(int from, int to, int cnt, float lo, float hi, float up, int lv) {
  for (int i = from; i < to; i++) {
    Ball b = B[i];
    int m = cnt + (int)(R() * 3) - 1;
    for (int k = 0; k < m; k++) {
      float e = -.35f + (1.35f - .0f) * powf(R(), up), a = R() * 6.2831853f;
      if (e > 1) e = 1;
      float q = sqrtf(fmaxf(0, 1 - e * e)), r = b.r * mix(lo, hi, R() * R());
      float d = b.r * (.95f - .50f * r / b.r);
      float x = b.x + q * cosf(a) * d, y = b.y + e * d, z = b.z + q * sinf(a) * d;
      if (y - r * .4f < base) continue;
      ball(x, y, z, r, .35f, lv);
    }
  }
}
int main(int c, char **v) {
  int W = atoi(v[1]), H = atoi(v[2]), D = atoi(v[3]);
  S = atoi(v[4]) * 7919u + 13u;
  int kind = atoi(v[5]);
  float pitch = atof(v[6]) * 3.14159265f / 180.f;
  float px = 1.f / W;
  asp = (float)H / W;
  dz = .5f * D * px;
  boxes();
  for (int i = 0; i < 9; i++) R();
  float sd = atoi(v[4]) * 3.713f;
  float cp = cosf(pitch), sp = sinf(pitch);
  base = asp * .10f + fmaxf(0, sp - .12f) * dz * .80f;
  float soft = 1, wisp = 1, lump = 1, sigma = .55f;
  float X0 = limx - .02f;
  if (kind == 0) { // a broad bank with several towers
    float top = asp * .90f;
    int n = 9 + (int)(R() * 4);
    float pk = (R() - .5f) * .5f, pk2 = pk > 0 ? pk - .42f : pk + .42f;
    for (int i = 0; i < n; i++) {
      float q = (i + .5f + (R() - .5f) * .7f) / n, x = (q - .5f) * 2 * X0 * .90f;
      float e = expf(-powf((x - pk) / .17f, 2)) + .62f * expf(-powf((x - pk2) / .12f, 2));
      float t = base + (top - base) * (.24f + .76f * fminf(1, e)) * (.80f + .20f * R());
      float r = .050f + .045f * R() + .02f * e;
      turret(x, (R() - .5f) * dz * .95f, base, t, r, (R() - .5f) * .09f, (R() - .5f) * .05f);
    }
    for (int i = 0; i < 26; i++) {
      float x = (R() - .5f) * 2 * X0;
      ball(x, base + .02f + .03f * R(), (R() - .5f) * dz * 1.1f, .028f + .034f * R(), .5f, 0);
    }
  } else if (kind == 1) { // a tower building into the high air
    float top = asp * .92f;
    int n = 7;
    for (int i = 0; i < n; i++) {
      float q = (i + .5f) / n, x = (q - .5f) * .56f + (R() - .5f) * .05f, e = sinf(q * 3.14159f);
      turret(x, (R() - .5f) * dz * .9f, base, base + (top - base) * (.26f + .74f * e * e) * (.80f + .20f * R()),
             .066f + .05f * R(), (R() - .5f) * .14f, (R() - .5f) * .05f);
    }
    for (int i = 0; i < 18; i++) {
      float x = (R() - .5f) * .82f;
      ball(x, base + .02f + .03f * R(), (R() - .5f) * dz, .034f + .040f * R(), .5f, 0);
    }
  } else if (kind == 2) { // fair-weather cloud, wider than tall
    float top = asp * .80f;
    int n = 5 + (int)(R() * 3);
    for (int i = 0; i < n; i++) {
      float q = (i + .5f + (R() - .5f) * .6f) / n, x = (q - .5f) * 2 * X0 * .80f, e = sinf(q * 3.14159f);
      turret(x, (R() - .5f) * dz * .8f, base, base + (top - base) * (.30f + .70f * e * (.45f + .55f * R())),
             .055f + .045f * R(), (R() - .5f) * .07f, 0);
    }
    for (int i = 0; i < 16; i++) {
      float x = (R() - .5f) * 2 * X0 * .96f;
      ball(x, base + .016f + .02f * R(), (R() - .5f) * dz * .9f, .026f + .026f * R(), .5f, 0);
    }
    soft = 1.3f;
    wisp = 1.35f;
  } else if (kind == 3) { // a small ragged one, coming apart
    float top = base + (asp * .90f - base) * .80f;
    int n = 7 + (int)(R() * 5);
    float cx = (R() - .5f) * .16f;
    for (int i = 0; i < n; i++) {
      float q = (i + .5f + (R() - .5f) * .9f) / n, x = cx + (q - .5f) * .66f,
            e = expf(-powf((q - .5f + .1f * (R() - .5f)) / .30f, 2));
      float r = .026f + .052f * R() * e + .02f * e;
      turret(x, (R() - .5f) * dz * .7f, base + .02f * R(), base + r * 1.2f + (top - base) * (.12f + .80f * e * R()), r,
             (R() - .5f) * .12f, 0);
    }
    for (int i = 0; i < 9; i++) {
      float x = cx + (R() - .5f) * .78f;
      ball(x, base + .02f + .05f * R(), (R() - .5f) * dz * .6f, .014f + .022f * R(), .5f, 0);
    }
    soft = 2.6f;
    wisp = 2.5f;
    lump = .85f;
    sigma = .40f;
  } else if (kind == 5) { // a round billow of smoke or steam, with no flat base
    base = -1.f;
    ball(0, asp * .5f, 0, .185f, .5f, 0);
    for (int i = 0; i < 15; i++) {
      float a = R() * 6.2832f, q = 2 * R() - 1, m = sqrtf(1 - q * q), l = .12f + .10f * R();
      ball(l * m * cosf(a), asp * .5f + l * q * .92f, l * m * sinf(a), .075f + .065f * R(), .5f, 0);
    }
    soft = 2.1f;
    wisp = 1.7f;
    lump = 1.05f;
    sigma = .42f;
  } else if (kind == 4) { // a thunderhead: a tower that has hit the ceiling and spread out flat
    float top = asp * .80f;
    int n = 7;
    anv = asp * .765f;
    for (int i = 0; i < n; i++) {
      float q = (i + .5f) / n, x = (q - .5f) * .50f + (R() - .5f) * .05f - .02f, e = sinf(q * 3.14159f);
      turret(x, (R() - .5f) * dz * .7f, base, base + (top - base) * (.22f + .84f * e * e * e) * (.86f + .14f * R()),
             .064f + .05f * R(), (R() - .5f) * .10f + .03f, (R() - .5f) * .05f);
    }
    for (int i = 0; i < 18; i++) {
      float x = (R() - .5f) * .72f;
      ball(x, base + .02f + .03f * R(), (R() - .5f) * dz, .034f + .036f * R(), .5f, 0);
    }
    mainB = nB;
    for (int i = 0; i < 420; i++) {
      float a = R() * 6.2832f, q = sqrtf(R());
      float x = .03f + .445f * q * cosf(a), z = dz * .80f * q * sinf(a);
      float r = .040f - .024f * q + .008f * R();
      ball(x, asp * .862f - .020f * q * q + (R() - .5f) * .012f - (q > .8f ? .006f : 0), z, r, .8f, 0);
    }
  }
  int a0 = 0, a1 = mainB ? mainB : nB;
  if (mainB) {
    Ball *t = malloc((nB - mainB) * sizeof(Ball));
    int tn = nB - mainB;
    memcpy(t, B + mainB, tn * sizeof(Ball));
    nB = mainB;
    sprout(a0, a1, 7, .34f, .60f, .8f, 1);
    int a2 = nB;
    sprout(a1, a2, 5, .34f, .58f, .7f, 2);
    for (int i = 0; i < tn; i++) ball(t[i].x, t[i].y, t[i].z, t[i].r, t[i].k, 0);
    free(t);
  } else {
    sprout(a0, a1, 7, .34f, .60f, .8f, 1);
    int a2 = nB;
    sprout(a1, a2, 5, .34f, .58f, .7f, 2);
    int a3 = nB;
    if (px < .0016f) sprout(a2, a3, 3, .36f, .56f, .7f, 3);
  }
  for (int i = 0; i < nB; i++) {
    Ball *b = &B[i];
    float m = dz - b->r - .012f;
    if (m < 0) {
      b->r = dz * .8f;
      m = dz * .15f;
    }
    b->z = fmaxf(-m, fminf(m, b->z));
    float q = .492f - b->r;
    b->x = fmaxf(-q, fminf(q, b->x));
    float t = asp * .985f - b->r;
    if (b->y > t) b->y = t;
  }
  size_t NN = (size_t)W * H * D;
  float *s = malloc(NN * 4);
#pragma omp parallel for
  for (size_t i = 0; i < NN; i++) s[i] = 1.f;
  float marg = .030f * lump + .02f;
// the union of all balls, each slice on its own
#pragma omp parallel for schedule(dynamic, 2)
  for (int k = 0; k < D; k++) {
    float zz = -dz + (k + .5f) * px;
    float *o = s + (size_t)k * W * H;
    for (int b = 0; b < nB; b++) {
      Ball q = B[b];
      float yc = (q.y - base) * cp - q.z * sp + base, zc = (q.y - base) * sp + q.z * cp;
      float e = zz - zc, rm = q.r + marg;
      if (e * e >= rm * rm) continue;
      float rr = sqrtf(rm * rm - e * e);
      int j0 = (int)((yc - rr) * W), j1 = (int)((yc + rr) * W) + 1, i0 = (int)((q.x - rr + .5f) * W),
          i1 = (int)((q.x + rr + .5f) * W) + 1;
      if (j0 < 0) j0 = 0;
      if (j1 > H - 1) j1 = H - 1;
      if (i0 < 0) i0 = 0;
      if (i1 > W - 1) i1 = W - 1;
      float kk = q.k * q.r * .5f + 1e-5f;
      for (int j = j0; j <= j1; j++) {
        float d = (j + .5f) * px - yc;
        float *p = o + (size_t)j * W;
        for (int i = i0; i <= i1; i++) {
          float a = -.5f + (i + .5f) * px - q.x;
          float l2 = a * a + d * d + e * e;
          if (l2 > rm * rm) continue;
          float l = sqrtf(l2) - q.r;
          float h = cl(.5f + .5f * (p[i] - l) / kk);
          float m = mix(p[i], l, h) - kk * h * (1 - h);
          if (m < p[i]) p[i] = m;
        }
      }
    }
  }
  // from shape to vapour: lumps on lumps, ragged where it dries out, crisp where it is still growing
  uint8_t *den = malloc(NN);
#define SAMP(X, Y, Z)                                                                                                  \
  ({                                                                                                                   \
    float _x = ((X) + .5f) * W - .5f, _y = (Y) * W - .5f, _z = ((Z) + dz) * W - .5f;                                   \
    int i_ = (int)floorf(_x), j_ = (int)floorf(_y), k_ = (int)floorf(_z);                                              \
    float r_ = 1.f;                                                                                                    \
    if (i_ >= 0 && j_ >= 0 && k_ >= 0 && i_ < W - 1 && j_ < H - 1 && k_ < D - 1) {                                     \
      _x -= i_;                                                                                                        \
      _y -= j_;                                                                                                        \
      _z -= k_;                                                                                                        \
      const float *p_ = s + ((size_t)k_ * H + j_) * W + i_;                                                            \
      size_t WH = (size_t)W * H;                                                                                       \
      r_ = mix(mix(mix(p_[0], p_[1], _x), mix(p_[W], p_[W + 1], _x), _y),                                              \
               mix(mix(p_[WH], p_[WH + 1], _x), mix(p_[WH + W], p_[WH + W + 1], _x), _y), _z);                         \
    }                                                                                                                  \
    r_;                                                                                                                \
  })
#pragma omp parallel for schedule(dynamic, 2)
  for (int k = 0; k < D; k++) {
    float zz = -dz + (k + .5f) * px;
    uint8_t *o = den + (size_t)k * W * H;
    for (int j = 0; j < H; j++) {
      float yy = (j + .5f) * px;
      float y = (yy - base) * cp + zz * sp + base, z = -(yy - base) * sp + zz * cp;
      for (int i = 0; i < W; i++) {
        float x = -.5f + (i + .5f) * px;
        float s0 = s[((size_t)k * H + j) * W + i];
        if (s0 > marg || y < base - .05f) {
          o[(size_t)j * W + i] = 0;
          continue;
        }
        if (s0 < -.06f && y > base + .05f) {
          o[(size_t)j * W + i] = 255;
          continue;
        }
        // how dry the air is here: low sides and thin parts fray, tops stay sharp
        float dry = .5f + 1.3f * look(PV[0], x * 3.1f + sd, y * 3.1f, z * 3.1f + 2) +
                    .5f * look(PV[1], x * 7.3f, y * 7.3f + sd, z * 7.3f);
        float hgt = ss(base, base + .24f * asp + .06f, y);
        dry = cl(dry * 1.15f - .45f * hgt + .12f) * wisp;
        float wa = (.0045f + .021f * dry);
        float q1x = look(PV[0], x * 17 + sd, y * 17, z * 17), q1y = look(PV[1], x * 17, y * 17 + sd, z * 17),
              q1z = look(PV[2], x * 17, y * 17, z * 17 + sd), q2x = look(PV[1], x * 41 + sd, y * 41, z * 41),
              q2y = look(PV[2], x * 41, y * 41 + sd, z * 41), q2z = look(PV[0], x * 41, y * 41, z * 41 + sd);
        float ox = (q1y - q1z) + .5f * (q2y - q2z), oy = (q1z - q1x) + .5f * (q2z - q2x),
              oz = (q1x - q1y) + .5f * (q2x - q2y);
        float X = x + ox * wa, Y = yy + oy * wa * .8f, Z = zz + oz * wa;
        float s1 = SAMP(X, Y, Z);
        if (s1 > marg) continue;
        float X2 = x + ox * wa * .6f, Y2 = y + oy * wa * .6f, Z2 = z + oz * wa * .6f;
        float w1 = .55f - look(WV, X2 * 15 + sd, Y2 * 15, Z2 * 15),
              w2 = .55f - look(WV, X2 * 34 + 3, Y2 * 34 + sd, Z2 * 34),
              w3 = .55f - look(WV, X2 * 77, Y2 * 77 + 5, Z2 * 77 + sd),
              w4 = fabsf(look(PV[2], X2 * 120 + sd, Y2 * 120, Z2 * 120));
        float ice = ss(anv - .02f, anv + .05f, y);
        float g = .6f + .8f * cl(.5f + w1);
        float disp =
            lump * (1 - .88f * ice) * (w1 * .030f + w2 * .0150f * g + w3 * .0070f * g + (w4 - .2f) * .006f * g);
        float fz = look(PV[0], x * 150 + ox * 2, y * 150 + oy * 2, z * 150 + oz * 2 + sd) * .0035f +
                   look(PV[1], x * 290 + sd, y * 290, z * 290) * .0018f;
        if (ice > 0)
          disp +=
              ice * (look(PV[0], x * 5 + sd, y * 46, z * 5) * .022f + look(PV[1], x * 13 + sd, y * 90, z * 13) * .010f +
                     look(PV[2], x * 34, y * 120 + sd, z * 34) * .005f);
        float e = -(s1 - disp + .006f) + fz * (1 + 2.f * dry);
        float th = (.0022f + .020f * dry * dry) * soft + .026f * ice;
        th = fminf(th, .034f);
        float dn = 1.f - expf(-fmaxf(0, e) / th);
        dn = mix(dn, 1.f, ss(.014f, .058f, -s0));
        float bl = base + look(PV[0], x * 9 + sd, 1.3f, z * 9) * .012f + look(PV[1], x * 27 + sd, 2.3f, z * 27) * .006f;
        float bb = ss(bl - .010f, bl + .030f, y + look(PV[2], x * 60, y * 60, z * 60 + sd) * .012f);
        dn *= bb;
        dn *= .62f + .38f * ss(base, base + .12f, y);
        o[(size_t)j * W + i] = (uint8_t)(255.f * cl(dn) + .5f);
      }
    }
  }
  free(s);
  // ---- light spreading inside, on a grid four times coarser ----
  int Q = 4, w = W / Q, h = H / Q, d = D / Q;
  size_t nn = (size_t)w * h * d;
  float *rc = calloc(nn, 4);
#pragma omp parallel for
  for (int k = 0; k < d; k++)
    for (int j = 0; j < h; j++)
      for (int i = 0; i < w; i++) {
        int t = 0;
        for (int a = 0; a < Q; a++)
          for (int b = 0; b < Q; b++)
            for (int e = 0; e < Q; e++) t += den[((size_t)(k * Q + a) * H + (j * Q + b)) * W + i * Q + e];
        rc[((size_t)k * h + j) * w + i] = t / (255.f * Q * Q * Q);
      }
  float gg = .84f, str = sigma * (1 - gg) * Q;
  float *phi[6];
#pragma omp parallel for schedule(dynamic, 1)
  for (int L = 0; L < 6; L++) {
    float *f = phi[L] = calloc(nn, 4), *q = calloc(nn, 4);
    size_t sx = 1, sy = w, sz = (size_t)w * h;
    for (int u = 0; u < (L < 2 ? h * d : L == 2 || L == 5 ? w * d : w * h); u++) {
      size_t st;
      long step;
      int len;
      if (L < 2) {
        int j = u % h, k = u / h;
        st = ((size_t)k * h + j) * w;
        step = 1;
        len = w;
        if (L == 0) {
          st += w - 1;
          step = -1;
        }
      } else if (L == 2 || L == 5) {
        int i = u % w, k = u / w;
        st = (size_t)k * sz + i;
        step = sy;
        len = h;
        if (L == 2) {
          st += (size_t)(h - 1) * sy;
          step = -step;
        }
      } else {
        int i = u % w, j = u / w;
        st = (size_t)j * w + i;
        step = sz;
        len = d;
        if (L == 4) {
          st += (size_t)(d - 1) * sz;
          step = -step;
        }
      }
      float t = 0;
      size_t p = st;
      for (int n = 0; n < len; n++, p += step) {
        float a = rc[p] * str;
        t += a * .5f;
        q[p] = a * expf(-t);
        t += a * .5f;
      }
    }
    // successive over-relaxation; empty air lets the light go for good
    float om = 1.86f;
    for (int it = 0; it < 130; it++)
      for (int col = 0; col < 2; col++)
        for (int k = 1; k < d - 1; k++)
          for (int j = 1; j < h - 1; j++)
            for (int i = 1 + ((j + k + col) & 1); i < w - 1; i += 2) {
              size_t p = ((size_t)k * h + j) * w + i;
              float r = rc[p];
              if (r < .02f) continue;
              float A0 = 0, Bq = q[p];
              const long nb[6] = {1, -1, (long)sy, -(long)sy, (long)sz, -(long)sz};
              for (int n = 0; n < 6; n++) {
                float r2 = rc[p + nb[n]];
                if (r2 < .02f) {
                  A0 += .42f;
                } else {
                  float g = 1.f / (3.f * str * .5f * (r + r2) + .30f);
                  A0 += g;
                  Bq += g * f[p + nb[n]];
                }
              }
              float nv = Bq / A0;
              f[p] += om * (nv - f[p]);
              if (f[p] < 0) f[p] = 0;
            }
    free(q);
  }
  // ---- look through it ----
  float *im = calloc((size_t)W * H * 14, 4);
  float *tot = calloc((size_t)W * H, 4);
#pragma omp parallel for schedule(static)
  for (int j = 0; j < H; j++)
    for (int k = 0; k < D; k++) {
      const uint8_t *p = den + ((size_t)k * H + j) * W;
      float *t = tot + (size_t)j * W;
      for (int i = 0; i < W; i++) t[i] += p[i] * (sigma / 255.f);
    }
  float *tv = calloc((size_t)W * H, 4);
#define LOW(t) (.46f * expf(-(t)) + .32f * expf(-(t) * .36f) + .22f * expf(-(t) * .11f))
  for (int k = 0; k < D; k++) {
    const uint8_t *p = den + (size_t)k * W * H;
    float *tr = malloc((size_t)W * H * 4 * 4), *tl = tr + (size_t)W * H, *tt = tl + (size_t)W * H,
          *tb = tt + (size_t)W * H;
#pragma omp parallel for schedule(static)
    for (int j = 0; j < H; j++) {
      float t = 0;
      for (int i = W - 1; i >= 0; i--) {
        float a = p[(size_t)j * W + i] * (sigma / 255.f);
        t += a * .5f;
        tr[(size_t)j * W + i] = t;
        t += a * .5f;
      }
      t = 0;
      for (int i = 0; i < W; i++) {
        float a = p[(size_t)j * W + i] * (sigma / 255.f);
        t += a * .5f;
        tl[(size_t)j * W + i] = t;
        t += a * .5f;
      }
    }
#pragma omp parallel for schedule(static)
    for (int q = 0; q < 8; q++) {
      int i0 = W * q / 8, i1 = W * (q + 1) / 8;
      float t[4096];
      memset(t, 0, sizeof t);
      for (int j = H - 1; j >= 0; j--)
        for (int i = i0; i < i1; i++) {
          float a = p[(size_t)j * W + i] * (sigma / 255.f);
          t[i] += a * .5f;
          tt[(size_t)j * W + i] = t[i];
          t[i] += a * .5f;
        }
      memset(t, 0, sizeof t);
      for (int j = 0; j < H; j++)
        for (int i = i0; i < i1; i++) {
          float a = p[(size_t)j * W + i] * (sigma / 255.f);
          t[i] += a * .5f;
          tb[(size_t)j * W + i] = t[i];
          t[i] += a * .5f;
        }
    }
#pragma omp parallel for schedule(static)
    for (int j = 0; j < H; j++)
      for (int i = 0; i < W; i++) {
        size_t o = (size_t)j * W + i;
        float a = p[o] * (sigma / 255.f);
        if (a <= 0) continue;
        float t0 = tv[o];
        if (t0 > 42) {
          continue;
        }
        float al = 1 - expf(-a), T = expf(-t0) * al, Td = expf(-t0 * .22f) * (1 - expf(-a * .22f));
        float *m = im + o * 14;
        float back = tot[o] - t0 - a * .5f;
        if (T > 1e-4f) {
          m[0] += T * LOW(tr[o]);
          m[1] += T * LOW(tl[o]);
          m[2] += T * LOW(tt[o]);
          m[3] += T * LOW(t0 * .8f);
          m[4] += T * (.75f * expf(-back * .55f) + .25f * expf(-back * .12f));
          m[5] += T * LOW(tb[o]);
        }
        // the soft light, read between the coarse cells
        float x = (i + .5f) / Q - .5f, y = (j + .5f) / Q - .5f, z = (k + .5f) / Q - .5f;
        int X = (int)x, Y = (int)y, Z = (int)z;
        if (X < 0) X = 0;
        if (Y < 0) Y = 0;
        if (Z < 0) Z = 0;
        if (X > w - 2) X = w - 2;
        if (Y > h - 2) Y = h - 2;
        if (Z > d - 2) Z = d - 2;
        x -= X;
        y -= Y;
        z -= Z;
        size_t b0 = ((size_t)Z * h + Y) * w + X, sy = w, sz = (size_t)w * h;
        const size_t of[8] = {0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1};
        const float wt[8] = {(1 - x) * (1 - y) * (1 - z), x * (1 - y) * (1 - z), (1 - x) * y * (1 - z), x * y * (1 - z),
                             (1 - x) * (1 - y) * z,       x * (1 - y) * z,       (1 - x) * y * z,       x * y * z};
        float V[6] = {0}, ws = 1e-5f;
        for (int n = 0; n < 8; n++) {
          if (rc[b0 + of[n]] < .02f) continue;
          ws += wt[n];
          for (int L = 0; L < 6; L++) V[L] += wt[n] * phi[L][b0 + of[n]];
        }
        for (int L = 0; L < 6; L++) m[6 + L] += Td * V[L] / ws;
        m[12] += T;
        m[13] += Td;
        tv[o] = t0 + a;
      }
    free(tr);
  }
  // top row first; every pixel: six sharp lights, six soft lights, opacity, soft opacity
  float *out = malloc((size_t)W * H * 14 * 4);
  for (int j = 0; j < H; j++) memcpy(out + (size_t)(H - 1 - j) * W * 14, im + (size_t)j * W * 14, (size_t)W * 14 * 4);
  FILE *f = fopen(v[7], "wb");
  fwrite(out, 4, (size_t)W * H * 14, f);
  fclose(f);
  fprintf(stderr, "%d balls\n", nB);
  return 0;
}
