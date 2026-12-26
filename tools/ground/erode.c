// erode.c: rain running down a tilted seamless square of rock, cutting branching gullies. usage: erode in.f32 out.f32 flow.f32 N drops tilt
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
static uint32_t s = 12345;
static float R() {
  s ^= s << 13;
  s ^= s >> 17;
  s ^= s << 5;
  return (s & 0xffffff) / 16777216.f;
}
int main(int c, char **v) {
  int N = atoi(v[4]);
  int drops = atoi(v[5]);
  float tilt = atof(v[6]);
  float *h = malloc(N * N * 4), *fl = calloc(N * N, 4);
  FILE *f = fopen(v[1], "rb");
  fread(h, 4, N * N, f);
  fclose(f);
#define I(x, y) ((((y) % N + N) % N) * N + (((x) % N + N) % N))
  int rad = 3;
  float w[64];
  int ox[64], oy[64], nb = 0;
  float ws = 0;
  for (int j = -rad; j <= rad; j++)
    for (int i = -rad; i <= rad; i++) {
      float d = sqrtf(i * i + j * j);
      if (d < rad) {
        w[nb] = 1 - d / rad;
        ox[nb] = i;
        oy[nb] = j;
        ws += w[nb];
        nb++;
      }
    }
  for (int i = 0; i < nb; i++) w[i] /= ws;
  for (int k = 0; k < drops; k++) {
    float x = R() * N, y = R() * N, dx = 0, dy = 0, sp = 1, wa = 1, sed = 0;
    for (int t = 0; t < 110; t++) {
      int X = floorf(x), Y = floorf(y);
      float u = x - X, q = y - Y;
      float a = h[I(X, Y)], b = h[I(X + 1, Y)], c2 = h[I(X, Y + 1)], d = h[I(X + 1, Y + 1)];
      float gx = (b - a) * (1 - q) + (d - c2) * q, gy = (c2 - a) * (1 - u) + (d - b) * u - tilt;
      float h0 = a * (1 - u) * (1 - q) + b * u * (1 - q) + c2 * (1 - u) * q + d * u * q - tilt * y;
      dx = dx * .28f - gx * .72f;
      dy = dy * .28f - gy * .72f;
      float l = sqrtf(dx * dx + dy * dy);
      if (l < 1e-6f) break;
      dx /= l;
      dy /= l;
      float nx = x + dx, ny = y + dy;
      int X2 = floorf(nx), Y2 = floorf(ny);
      float u2 = nx - X2, q2 = ny - Y2;
      float h1 = h[I(X2, Y2)] * (1 - u2) * (1 - q2) + h[I(X2 + 1, Y2)] * u2 * (1 - q2) +
                 h[I(X2, Y2 + 1)] * (1 - u2) * q2 + h[I(X2 + 1, Y2 + 1)] * u2 * q2 - tilt * ny;
      float dh = h1 - h0, cap = fmaxf(-dh, .01f) * sp * wa * 3.2f;
      fl[I(X, Y)] += wa;
      if (sed > cap || dh > 0) {
        float am = dh > 0 ? fminf(dh, sed) : (sed - cap) * .25f;
        sed -= am;
        h[I(X, Y)] += am * (1 - u) * (1 - q);
        h[I(X + 1, Y)] += am * u * (1 - q);
        h[I(X, Y + 1)] += am * (1 - u) * q;
        h[I(X + 1, Y + 1)] += am * u * q;
      } else {
        float am = fminf((cap - sed) * .24f, -dh);
        for (int i = 0; i < nb; i++) h[I(X + ox[i], Y + oy[i])] -= am * w[i];
        sed += am;
      }
      sp = sqrtf(fmaxf(0, sp * sp - dh * .9f));
      if (sp > 4) sp = 4;
      wa *= .985f;
      x = nx;
      y = ny;
    }
  }
  f = fopen(v[2], "wb");
  fwrite(h, 4, N * N, f);
  fclose(f);
  f = fopen(v[3], "wb");
  fwrite(fl, 4, N * N, f);
  fclose(f);
  return 0;
}
