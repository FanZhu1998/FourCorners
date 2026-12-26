// night.c: the Milky Way unrolled along its length (2048 x 512), and the moon (256 x 256)
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
#include <string.h>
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
static float pn(float x, float y, int px, int s) {
  int X = (int)floorf(x), Y = (int)floorf(y);
  x -= X;
  y -= Y;
  float u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10);
#define G(a, b)                                                                                                        \
  ({                                                                                                                   \
    uint32_t h = h2((((X + a) % px) + px) % px, Y + b, s);                                                             \
    float q = fr(h) * 6.2831853f;                                                                                      \
    cosf(q) * (x - a) + sinf(q) * (y - b);                                                                             \
  })
  return mix(mix(G(0, 0), G(1, 0), u), mix(G(0, 1), G(1, 1), u), v) * 1.5f;
}
static float fbm(float x, float y, int px, int o, int s) {
  float a = 0, g = .5f;
  for (int i = 0; i < o; i++) {
    a += g * pn(x, y, px, s + i * 7);
    x *= 2;
    y *= 2;
    px *= 2;
    g *= .54f;
  }
  return a;
}
static float rdg(float x, float y, int px, int o, int s) {
  float a = 0, g = .55f, w = 1;
  for (int i = 0; i < o; i++) {
    float n = 1 - fabsf(pn(x, y, px, s + i * 7)) * 1.6f;
    n = n < 0 ? 0 : n * n;
    a += n * g * w;
    w = cl(n * 1.5f);
    x *= 2;
    y *= 2;
    px *= 2;
    g *= .5f;
  }
  return a;
}
static uint32_t S = 77;
static float R(void) {
  S = S * 1664525u + 1013904223u;
  uint32_t h = S;
  h ^= h >> 15;
  h *= 2246822519u;
  h ^= h >> 13;
  return fr(h);
}
int main(int c, char **v) {
  int W = 2048, H = 512;
  const float DEG = 170.f / 2048;
  float *F = calloc((size_t)W * H * 3, 4), *D = malloc((size_t)W * H * 4), *T = malloc((size_t)W * H * 4);
// 170 degrees of the band, 42 across, the bright middle of the galaxy 38 degrees left of centre; all shapes measured in degrees so nothing is stretched
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < H; j++)
    for (int i = 0; i < W; i++) {
      float X = (i + .5f - W / 2) * DEG, Y = (H / 2 - j - .5f) * DEG;
      float dx = X + 38, yy = Y + 1.6f * sinf(X * .045f + .6f) + 2.2f * fbm(X * .035f + 60, 4.3f, 1 << 20, 3, 3);
      float bul = expf(-powf(dx / 15.f, 2) - powf(yy / 8.2f, 2)), near = expf(-powf(dx / 34.f, 2)),
            band = expf(-powf(yy / (5.4f + 3.2f * near), 2)), wide = expf(-powf(yy / (12.f + 4.f * near), 2));
      float wx = X + 2.6f * fbm(X * .10f + 50, Y * .10f + 50, 1 << 20, 4, 7),
            wy = Y + 2.0f * fbm(X * .10f + 50, Y * .10f + 90, 1 << 20, 4, 9);
      float lump = .50f + 1.0f * fbm(wx * .10f + 70, wy * .17f + 70, 1 << 20, 6, 21) +
                   .35f * fbm(wx * .42f + 70, wy * .60f + 70, 1 << 20, 4, 41);
      lump = cl(lump);
      float g = band * (.34f + .50f * near) * (.30f + 1.15f * lump) + bul * .62f * (.55f + .6f * lump) +
                wide * (.085f + .06f * near) * (.55f + .9f * lump);
      // the great rift: dust that splits the band lengthways, frayed into long fingers
      float rx = X + 1.9f * fbm(X * .22f + 30, Y * .22f + 30, 1 << 20, 5, 91) * 2.f,
            ry = Y + 1.5f * fbm(X * .22f + 30, Y * .22f + 70, 1 << 20, 5, 95) * 2.f;
      float mid = ry + 1.6f * sinf(rx * .045f + .6f) + 2.6f * fbm(rx * .05f + 20, 1.7f, 1 << 20, 3, 81) - .6f -
                  .030f * (dx > 0 ? dx : 0) * .5f;
      float lw = 1.9f + 1.5f * near + .9f * fbm(rx * .09f + 20, 5.7f, 1 << 20, 2, 83);
      float lane = expf(-powf(fabsf(mid) / lw, 2.4f));
      float tat = .5f + 1.0f * fbm(rx * .16f + 10, ry * .24f + 10, 1 << 20, 6, 101);
      float fin = .5f + 1.0f * fbm(rx * .30f + (ry) * .12f + 10, ry * .36f - (rx) * .05f + 40, 1 << 20, 6, 131);
      float str = .55f + .45f * ss(-20, 8, dx) * ss(95, 60, dx) + .5f * fbm(rx * .045f + 90, 8.2f, 1 << 20, 2, 151);
      float ds = cl(lane * (.30f + 1.0f * tat) * str * 1.25f + ss(.60f, .95f, fin) * expf(-powf(yy / 7.5f, 2)) * .75f +
                    ss(.62f, .98f, tat) * expf(-powf(yy / 9.f, 2)) * .45f);
      float t = expf(-2.7f * ds);
      D[j * W + i] = g;
      T[j * W + i] = t;
      float *p = F + ((size_t)j * W + i) * 3;
      float wm = cl(near * .95f + bul * .5f) * (.85f + .3f * lump);
      float r = mix(.66f, 1.0f, wm), gg = mix(.74f, .85f, wm), b = mix(1.0f, .66f, wm);
      float k = g * t;
      p[0] = k * r + .045f * g * (1 - t);
      p[1] = k * gg * mix(1, .92f, 1 - t) + .026f * g * (1 - t);
      p[2] = k * b * mix(1, .84f, 1 - t) + .016f * g * (1 - t);
    }
  // countless faint stars, packed where the glow is
  for (int n = 0; n < 420000; n++) {
    float x = R() * W, y = R() * H;
    int X = (int)x, Y = (int)y;
    float d = D[Y * W + X] * T[Y * W + X];
    if (R() > .035f + d * 1.3f) continue;
    float m = .030f + .34f * powf(R(), 16), w = R();
    float r = mix(.76f, 1.f, w), g = .88f, b = mix(1.f, .70f, w);
    float s = .48f + .30f * m;
    for (int j = -2; j <= 2; j++)
      for (int i = -2; i <= 2; i++) {
        int a = Y + j, q = X + i;
        if (a < 0 || a >= H || q < 0 || q >= W) continue;
        float dx = q - (x - .5f), dy = a - (y - .5f);
        float k = m * expf(-(dx * dx + dy * dy) / (2 * s * s));
        float *p = F + ((size_t)a * W + q) * 3;
        p[0] += k * r;
        p[1] += k * g;
        p[2] += k * b;
      }
  }
  // small pink clouds of glowing gas along the dust
  float NB[6][3] = {{-33, 1.2f, .55f}, {-30.5f, -1.0f, .38f}, {-26, 2.2f, .30f},
                    {-12, -.6f, .40f}, {22, 1.0f, .45f},      {41, -.8f, .6f}};
  for (int n = 0; n < 6; n++) {
    float X = NB[n][0] / DEG + W / 2, Y = H / 2 - NB[n][1] / DEG, r = NB[n][2] / DEG;
    for (int j = -30; j <= 30; j++)
      for (int i = -30; i <= 30; i++) {
        int a = (int)Y + j, q = (int)X + i;
        if (a < 0 || a >= H || q < 0 || q >= W) continue;
        float k = .26f * expf(-(i * i + j * j) / (2 * r * r)) * cl(.55f + 1.5f * fbm(q * .10f, a * .10f, 4096, 4, 331));
        float *p = F + ((size_t)a * W + q) * 3;
        p[0] += k;
        p[1] += k * .30f;
        p[2] += k * .46f;
      }
  }
  uint8_t *o = malloc((size_t)W * H * 3);
  for (int j = 0; j < H; j++) {
    float e = ss(0, .14f, (j + .5f) / H) * ss(1, .86f, (j + .5f) / H);
    for (int i = 0; i < W; i++) {
      float e2 = e * ss(0, .05f, (i + .5f) / W) * ss(1, .95f, (i + .5f) / W);
      for (int k = 0; k < 3; k++)
        o[((size_t)j * W + i) * 3 + k] =
            (uint8_t)(255 * powf(cl(F[((size_t)j * W + i) * 3 + k] * .90f * e2), .60f) + .5f);
    }
  }
  FILE *f = fopen(v[1], "wb");
  fwrite(o, 1, (size_t)W * H * 3, f);
  fclose(f);
  // ---- the moon: the seas where they really are, bright young craters with their rays ----
  int M = 256;
  uint8_t *m = malloc(M * M);
  // x, y, half-width, half-height, how dark (from their real latitudes and longitudes)
  float SEA[][5] = {
      {-.23f, .545f, .31f, .29f, 1},      {.265f, .47f, .185f, .19f, 1},     {.50f, .15f, .24f, .21f, 1.05f},
      {.82f, .292f, .075f, .115f, 1.05f}, {.76f, -.12f, .13f, .23f, .92f},   {.55f, -.26f, .09f, .10f, .85f},
      {-.27f, -.36f, .20f, .17f, .82f},   {-.575f, -.407f, .095f, .115f, 1}, {-.68f, .24f, .22f, .46f, .92f},
      {-.385f, -.17f, .13f, .11f, .85f},  {-.50f, .10f, .17f, .15f, .8f},    {.06f, .225f, .08f, .07f, .8f},
      {.03f, .03f, .06f, .05f, .5f},      {-.20f, .84f, .22f, .035f, .75f},  {.16f, .85f, .26f, .035f, .7f},
      {.38f, .32f, .13f, .10f, .9f},      {-.55f, .62f, .16f, .12f, .8f},    {-.92f, -.09f, .030f, .055f, 1},
      {-.098f, .78f, .030f, .022f, 1},    {.10f, .40f, .06f, .10f, .5f}};
  float CR[][4] = {{-.14f, -.68f, .030f, 1},   {-.337f, .167f, .030f, .8f}, {-.61f, .14f, .016f, .7f},
                   {-.67f, .40f, .016f, 1.1f}, {.50f, -.55f, .02f, .3f},    {.86f, -.16f, .022f, .4f},
                   {.30f, -.80f, .02f, .3f}};
  for (int j = 0; j < M; j++)
    for (int i = 0; i < M; i++) {
      float x = (i + .5f) / M * 2 - 1, y = 1 - (j + .5f) / M * 2;
      float r2 = x * x + y * y, z = sqrtf(fmaxf(0, 1 - r2));
      float wx = x + .10f * fbm(x * 4 + 20, y * 4 + 20, 4096, 5, 401),
            wy = y + .10f * fbm(x * 4 + 20, y * 4 + 40, 4096, 5, 421);
      float s = 0;
      for (int k = 0; k < 20; k++) {
        float a = (wx - SEA[k][0]) / SEA[k][2], b = (wy - SEA[k][1]) / SEA[k][3];
        s += SEA[k][4] * expf(-powf(a * a + b * b, 1.6f) * .8f);
      }
      s = ss(.22f, .86f, s + .22f * fbm(x * 11 + 70, y * 11 + 70, 4096, 4, 551));
      float al = .88f - .40f * s * (.88f + .35f * fbm(x * 9 + 30, y * 9 + 30, 4096, 3, 441)) +
                 .09f * fbm(x * 12 + 50, y * 12 + 50, 4096, 5, 461) +
                 .05f * fbm(x * 40 + 50, y * 40 + 50, 4096, 3, 481);
      for (int k = 0; k < 7; k++) {
        float a = x - CR[k][0], b = y - CR[k][1], d = sqrtf(a * a + b * b), an = atan2f(b, a);
        float ray = powf(cl(.5f + .9f * pn(an * 3.2f + 40, k * 9.f, 4096, 501 + k) +
                            .3f * pn(an * 9.f + 40, k * 5.f, 4096, 521 + k)),
                         2.2f) *
                    expf(-d / (CR[k][2] * 9)) * ss(CR[k][2] * .9f, CR[k][2] * 2, d);
        al += CR[k][3] * (.11f * ray + .14f * expf(-powf((d - CR[k][2]) / (CR[k][2] * .35f), 2)) -
                          .10f * ss(CR[k][2], CR[k][2] * .4f, d));
      }
      al *= .80f + .20f * powf(z, .5f);
      m[j * M + i] = (uint8_t)(255 * cl(al) + .5f);
    }
  f = fopen(v[2], "wb");
  fwrite(m, 1, M * M, f);
  fclose(f);
  return 0;
}
