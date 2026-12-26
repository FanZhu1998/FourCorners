// stuff.c: what things are made of. Twelve squares that repeat without a seam, each built as a height field first, then given colour, roughness and shade.
// 0 leather, 1 woven cloth, 2 lacquered walnut, 3 carpet, 4 car paint, 5 brushed steel, 6 rubber and soft plastic, 7 weathered boards, 8 sheet metal with rust,
// 9 plaster, 10 stone wall, 11 enamelled railway steel
// out: tools/out/stuff/{c,n,m}.u8: c = colour to multiply by (128 leaves it alone), n = slope across, slope up, open sky, m = how rough, how metallic
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#ifndef OUT
#define OUT "tools/out/stuff" // run from the top of the repository
#endif
typedef float F;
#define N 512
#define KINDS 12
#define IX(x, y) ((size_t)(((y) & (N - 1)) * N + ((x) & (N - 1))))
#define EACH _Pragma("omp parallel for schedule(dynamic, 16)") for (int y = 0; y < N; y++) for (int x = 0; x < N; x++)
static inline F cl(F x, F a, F b) { return x < a ? a : x > b ? b : x; }
static inline F sat(F x) { return cl(x, 0, 1); }
static inline F lerp(F a, F b, F t) { return a + (b - a) * t; }
static inline F ss(F a, F b, F x) {
  x = sat((x - a) / (b - a));
  return x * x * (3 - 2 * x);
}
static inline F sq(F x) { return x * x; }
static inline uint32_t hs(int x, int y, int s) {
  uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)s * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  h *= 2654435761u;
  return h ^ (h >> 15);
}
static inline F rf(int x, int y, int s) { return (hs(x, y, s) & 0xffffff) / 16777216.f; }
// noise with whole numbers of waves both ways: fx across, fy down
static F pn(F x, F y, int fx, int fy, int s) {
  x = x / N * fx;
  y = y / N * fy;
  int X = (int)floorf(x), Y = (int)floorf(y);
  x -= X;
  y -= Y;
  F u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), r[4];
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
// scattered cells, n across and m down: distance to the nearest middle and to the next one (in cells), and a number for the nearest
static uint32_t cells(F x, F y, int n, int m, int s, F *f1, F *f2, F *dx, F *dy) {
  F X = x / N * n, Y = y / N * m;
  int cx = (int)floorf(X), cy = (int)floorf(Y);
  F a = 9, b = 9;
  uint32_t id = 0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) {
      int qx = ((cx + i) % n + n) % n, qy = ((cy + j) % m + m) % m;
      F ox = cx + i + .5f + .8f * (rf(qx, qy, s) - .5f) - X, oy = cy + j + .5f + .8f * (rf(qx, qy, s + 1) - .5f) - Y,
        d = sqrtf(ox * ox + oy * oy);
      if (d < a) {
        b = a;
        a = d;
        id = hs(qx, qy, s + 2);
        *dx = -ox;
        *dy = -oy;
      } else if (d < b)
        b = d;
    }
  *f1 = a;
  *f2 = b;
  return id;
}
static inline F rb(uint32_t id, int k) {
  id ^= k * 0x9e3779b9u;
  id = (id ^ (id >> 15)) * 2246822519u;
  id ^= id >> 13;
  return (id >> 8) / 16777216.f;
}

static F z[N * N], ao[N * N], C[N * N][3], ro[N * N], me[N * N];
static uint8_t Bc[KINDS][N * N][3], Bn[KINDS][N * N][3], Bm[KINDS][N * N][3];
static inline void tint(size_t o, F r, F g, F b) {
  C[o][0] = r;
  C[o][1] = g;
  C[o][2] = b;
}
// M: metres per dot; str: how strongly the shape shows; reach: how far away things still throw shade, in metres
static void finish(int k, F M, F str, F reach, const char *name) {
  EACH {
    F h = z[IX(x, y)], s = 0;
    for (int a = 0; a < 12; a++) {
      F c = cosf(a * .5235988f), q = sinf(a * .5235988f), m = 0;
      for (F r = 1.2f; r < reach / M; r *= 1.5f) {
        F v = (z[IX((int)lroundf(x + c * r), (int)lroundf(y + q * r))] - h) / (r * M);
        if (v > m) m = v;
      }
      s += 1 / (1 + m * m);
    }
    ao[IX(x, y)] = s / 12;
  }
  double mean[3] = {0, 0, 0}, mr = 0;
  for (int o = 0; o < N * N; o++) {
    for (int e = 0; e < 3; e++) mean[e] += C[o][e] / (N * N);
    mr += ro[o] / (N * N);
  }
  EACH {
    size_t o = IX(x, y);
    F gx = (z[IX(x + 1, y)] - z[IX(x - 1, y)]) / (2 * M) * str,
      gy = (z[IX(x, y + 1)] - z[IX(x, y - 1)]) / (2 * M) * str, l = 1 / sqrtf(1 + gx * gx + gy * gy);
    Bn[k][o][0] = (uint8_t)(127.5f * (1 - gx * l) + .5f);
    Bn[k][o][1] = (uint8_t)(127.5f * (1 + gy * l) + .5f);
    Bn[k][o][2] = (uint8_t)(255 * sat(ao[o]) + .5f);
    for (int e = 0; e < 3; e++) Bc[k][o][e] = (uint8_t)(255 * sat(C[o][e] / mean[e] * .5f) + .5f);
    Bm[k][o][0] = (uint8_t)(255 * sat(ro[o]) + .5f);
    Bm[k][o][1] = (uint8_t)(255 * sat(me[o]) + .5f);
    Bm[k][o][2] = 0;
  }
  printf("%2d %-8s rough %.2f\n", k, name, mr);
}

static void leather(
    int k) { // 24 cm of hide: pebbles two to three millimetres wide with creases wandering between them, rubbed shiny on top
  EACH {
    size_t o = IX(x, y);
    F f1, f2, a, b, wx = pn(x, y, 9, 9, 1) * 9 + pn(x, y, 31, 31, 2) * 2.5f,
                    wy = pn(x, y, 9, 9, 3) * 9 + pn(x, y, 31, 31, 4) * 2.5f;
    uint32_t id = cells(x + wx, y + wy, 88, 88, 11, &f1, &f2, &a, &b);
    F p = ss(.02f, .42f, f2 - f1), big = fbm(x, y, 3, 3, 4, 21), c1 = fabsf(pn(x + wx, y + wy, 6, 4, 31)),
      c2 = fabsf(pn(x + wx, y + wy, 4, 9, 37)),
      cr = fmaxf(expf(-sq(c1 / .022f)) * ss(.0f, .5f, pn(x, y, 4, 4, 41)),
                 .7f * expf(-sq(c2 / .018f)) * ss(.05f, .5f, pn(x, y, 5, 4, 43)));
    z[o] = .00026f * p * (.7f + .6f * rb(id, 1)) + .00006f * fbm(x, y, 60, 60, 2, 51) - .00030f * cr;
    F t = 1 + .13f * big + .12f * (p - .6f) + .10f * (rb(id, 2) - .5f) - .30f * cr;
    tint(o, t * 1.02f, t, t * (.98f - .03f * big));
    ro[o] = sat(lerp(.74f, .43f, p) + .06f * big + .14f * cr);
    me[o] = 0;
  }
  finish(k, .24f / N, 1.0f, .003f, "leather");
}
static void
cloth(int k) { // 5 cm of twill, forty threads each way, every one twisted from fibres of slightly different colours
  EACH {
    size_t o = IX(x, y);
    int n = 40;
    F u = (F)x / N * n + .10f * pn(x, y, 7, 7, 3), v = (F)y / N * n + .10f * pn(x, y, 7, 7, 5);
    int i = (int)floorf(u), j = (int)floorf(v), I = (i % n + n) % n, J = (j % n + n) % n;
    F fu = u - i - .5f, fv = v - j - .5f;
    int over = ((I + J) & 3) < 2;
    // where along its float are we: two crossings over, two under
    F wa = sqrtf(fmaxf(0, 1 - sq(fu / .56f))), we = sqrtf(fmaxf(0, 1 - sq(fv / .56f)));
    F pa = ((J + I) & 3) + fv + .5f, pe = ((I + J + 2) & 3) + fu + .5f; // 0..2 on top
    F ha = wa * (.55f + .5f * sinf(3.14159f * cl(pa / 2, 0, 1))),
      he = we * (.55f + .5f * sinf(3.14159f * cl(pe / 2, 0, 1)));
    int top = over ? ha >= he * .7f : ha * .7f > he;
    F tw = top ? pn(x * 1.f + y * .5f, y, 160, 20, 61) : pn(x, y * 1.f + x * .5f, 20, 160, 63),
      yarn = top ? rf(I, 7, 71) : rf(J, 9, 73), h = top ? ha : he;
    z[o] = .00042f * h + .00005f * tw;
    F t = 1 + .22f * (yarn - .5f) + .14f * tw + (top ? .06f : -.06f) - .45f * (1 - ss(.1f, .75f, h));
    tint(o, t, t * (1 - .03f * (yarn - .5f)), t * (1 + .06f * (yarn - .5f)));
    ro[o] = .93f - .06f * h;
    me[o] = 0;
  }
  finish(k, .05f / N, .8f, .002f, "cloth");
}
static void walnut(
    int k) { // half a metre of wood, grain running across. The rings show as soft bands, the pores as short dark dashes under the lacquer
  EACH {
    size_t o = IX(x, y);
    F bend = pn(x, y, 1, 3, 1) * 1.7f + pn(x, y, 2, 5, 2) * .9f + pn(x, y, 5, 11, 3) * .22f, r = (F)y / N * 19 + bend,
      t = r - floorf(r),
      late = ss(.25f, .92f, t) * ss(1.f, .93f, t) * (.45f + .55f * sat(.5f + pn(x, y, 1, 19, 4) * 1.4f)),
      fine = pn(x, y, 2, 150, 5) * .45f + pn(x, y, 6, 256, 6) * .55f + pn(x, y, 3, 74, 10) * .4f,
      po = ss(.22f, .62f, pn(x, y, 20, 230, 7) + .25f * pn(x, y, 60, 128, 8)) * (.55f + .45f * (1 - t)),
      fig = fbm(x, y, 9, 4, 3, 9);
    z[o] = -.00004f * po + .000012f * fine;
    F v = 1.14f - .40f * late - .34f * po + .20f * fine + .13f * fig;
    tint(o, v * 1.03f, v * (.98f - .09f * late), v * (.92f - .17f * late));
    ro[o] = .24f + .30f * po + .04f * fbm(x, y, 6, 6, 3, 11);
    me[o] = 0;
  }
  finish(k, .5f / N, .9f, .002f, "walnut");
}
static void carpet(int k) { // 12 cm of cut loops
  EACH {
    size_t o = IX(x, y);
    F f1, f2, a, b;
    uint32_t id = cells(x + pn(x, y, 24, 24, 1) * 3, y + pn(x, y, 24, 24, 2) * 3, 46, 46, 5, &f1, &f2, &a, &b);
    F d = sqrtf(fmaxf(0, 1 - sq(f1 / .72f))), th = pn(a * 90 + rb(id, 1) * 300, b * 90 + rb(id, 2) * 300, 128, 128, 7);
    z[o] = .0022f * d * (.6f + .6f * rb(id, 3)) + .0003f * th + .0006f * fbm(x, y, 5, 5, 3, 9);
    F t = (.45f + .75f * d) * (1 + .30f * (rb(id, 4) - .5f)) * (1 + .15f * th);
    tint(o, t, t, t);
    ro[o] = .97f;
    me[o] = 0;
  }
  finish(k, .12f / N, .8f, .01f, "carpet");
}
static void paint(
    int k) { // 40 cm of car body: not quite flat, like the skin of an orange, with fine dust and swirls from years of washing
  EACH {
    size_t o = IX(x, y);
    F du = ss(.32f, .75f, pn(x, y, 150, 150, 1)) * ss(-.3f, .6f, fbm(x, y, 5, 5, 4, 3)), sw = 0;
    for (int q = 0; q < 5; q++) { // long arcs
      F a = q * .9f + .3f, l = (x * cosf(a) + y * sinf(a)) + 40 * pn(x, y, 1 + (q & 1), 2, 11 + q);
      F s = l * .37f;
      sw = fmaxf(sw, (1 - ss(.0f, .10f, fabsf(s - floorf(s) - .5f))) * ss(.2f, .6f, pn(x, y, 6, 6, 21 + q)));
    }
    z[o] = .0000040f * fbm(x, y, 46, 46, 2, 5) + .0000016f * pn(x, y, 120, 120, 6);
    F t = 1 + .03f * fbm(x, y, 4, 4, 3, 7);
    tint(o, lerp(t, 1.10f, .12f * du), lerp(t, 1.05f, .12f * du), lerp(t, .96f, .12f * du));
    ro[o] = .10f + .34f * du + .07f * sw + .05f * ss(-.2f, .8f, fbm(x, y, 3, 3, 4, 9));
    me[o] = 0;
  }
  finish(k, .4f / N, 90.f, .0001f,
         "paint"); // far too strong, or it would be lost in the rounding; the game divides it again
}
static void steel(int k) { // 30 cm, brushed from side to side
  EACH {
    size_t o = IX(x, y);
    F l1 = pn(x, y, 2, 190, 1), l2 = pn(x, y, 5, 256, 2), l3 = pn(x, y, 1, 90, 3),
      sm = ss(-.1f, .8f, fbm(x, y, 4, 4, 4, 5));
    z[o] = .0000095f * l1 + .000007f * l2 + .00001f * l3;
    F t = 1 + .05f * l1 + .04f * l3 - .08f * sm;
    tint(o, t * (1 + .015f * sm), t, t * (1 - .02f * sm));
    ro[o] = .27f + .06f * l1 + .05f * l3 + .17f * sm;
    me[o] = 1;
  }
  finish(k, .3f / N, 6.f, .0002f, "steel"); // the same here
}
static void rubber(int k) { // 9 cm of stippled skin
  EACH {
    size_t o = IX(x, y);
    F f1, f2, a, b;
    uint32_t id = cells(x, y, 74, 74, 5, &f1, &f2, &a, &b);
    F d = ss(.62f, .15f, f1), g = fbm(x, y, 5, 5, 4, 9);
    z[o] = .00008f * d * (.7f + .5f * rb(id, 1));
    F t = 1 + .09f * g + .07f * (d - .5f);
    tint(o, t, t, t);
    ro[o] = .80f - .16f * d + .07f * g;
    me[o] = 0;
  }
  finish(k, .09f / N, 1.f, .001f, "rubber");
}
static void boards(int k) { // 2 m of barn wall, ten boards wide: silver grain, knots, splits, rusty nails
  int n = 10;
  EACH {
    size_t o = IX(x, y);
    F X = (F)x / N * n;
    int i = (int)X;
    F f = X - i, e = fminf(f, 1 - f) * .2f, tone = rf(i, 1, 3), yy = y + rf(i, 2, 3) * N;
    F end = fmodf(rf(i, 3, 3) * N + y, N), ej = fminf(end, N - end) * 2.f / N; // where two lengths meet
    F kx = 9, ky = 0, kd = 9;
    for (int q = 0; q < 3; q++) { // knots push the grain aside
      if (rf(i, 10 + q, 5) > .62f) continue;
      F cx = .25f + .5f * rf(i, 20 + q, 5), cy = rf(i, 30 + q, 5) * N, dy = y - cy;
      dy -= N * roundf(dy / N);
      F a = (f - cx) * .2f, b = dy * 2.f / N * .5f, d = sqrtf(a * a + b * b);
      if (d < kd) {
        kd = d;
        kx = a;
        ky = b;
      }
    }
    F push = .030f * expf(-sq(kd / .035f)) * (kx > 0 ? 1 : -1), gx = (f * .2f + push) / 2.f * N + i * 51;
    F g1 = pn(gx, yy, 60, 3, 7), g2 = pn(gx, yy, 160, 5, 8), g3 = pn(gx, yy, 256, 9, 9), knot = ss(.016f, .009f, kd),
      ring = .5f + .5f * sinf(kd * 1500);
    F sp = expf(-sq(pn(gx, yy, 26, 2, 11) / .035f)) * ss(.1f, .5f, pn(x, y, 10, 4, 13)), gap = ss(.0052f, .0022f, e),
      but = ss(.004f, .0018f, ej);
    F nl = 0, st = 0;
    for (int q = 0; q < 2; q++)
      for (int s = 0; s < 2; s++) {
        F cx = s ? .8f : .2f, cy = (q ? .77f : .27f) * N + 5 * rf(i, 50 + q * 2 + s, 5), dx = (f - cx) * .2f,
          dy = y - cy;
        dy -= N * roundf(dy / N);
        dy *= 2.f / N;
        nl = fmaxf(nl, ss(.0052f, .0036f, sqrtf(dx * dx + dy * dy)));
        if (dy > 0) st = fmaxf(st, expf(-sq(dx / .004f)) * expf(-dy / .09f));
      }
    z[o] = .0016f * (1 - sq(2 * f - 1)) + .0010f * g1 + .0006f * g2 - .0045f * sp - .016f * fmaxf(gap, .7f * but) +
           .0012f * knot * ring + .0016f * nl + .002f * tone;
    F t = (.80f + .42f * tone) * (1 + .20f * g1 + .16f * g2 + .10f * g3) * (1 - .45f * sp) *
          (1 - .30f * knot * (.6f + .4f * ring)),
      wm = .10f * (rf(i, 4, 3) - .5f) + .12f * knot;
    t *= 1 - .75f * fmaxf(gap, but);
    F r = t * (1.02f + wm), g = t, b = t * (.96f - wm);
    r = lerp(r, .55f, .55f * st);
    g = lerp(g, .28f, .60f * st);
    b = lerp(b, .15f, .62f * st);
    if (nl > 0) {
      r = lerp(r, .34f, nl);
      g = lerp(g, .20f, nl);
      b = lerp(b, .14f, nl);
    }
    tint(o, r, g, b);
    ro[o] = sat(.90f - .10f * g2 + .06f * sp - .12f * knot);
    me[o] = 0;
  }
  finish(k, 2.f / N, .8f, .05f, "boards");
}
static void
sheet(int k) { // 2 m of roofing: dull zinc in flakes, screws in rows, rust creeping from the screws and running down
  static F ru[N * N];
#pragma omp parallel for
  for (int x = 0; x < N; x++) {
    F s = 0;
    for (int p = 0; p < 2; p++)
      for (int y = 0; y < N; y++) {
        F src = ss(.22f, .62f, fbm(x, y, 7, 6, 5, 3)), sx = fabsf((x % 64) - 32.f), sy = fabsf((y % 128) - 64.f);
        src = fmaxf(src, ss(5, 2, sqrtf(sx * sx + sy * sy)) * rf(x / 64, y / 128, 5));
        s = fmaxf(s * .982f, src * (.55f + .45f * ss(-.2f, .5f, pn(x, y, 60, 6, 7))));
        ru[IX(x, y)] = s;
      }
  }
  EACH {
    size_t o = IX(x, y);
    F f1, f2, a, b, r = sat(ru[o] * 1.1f - .08f + .25f * (fbm(x, y, 40, 40, 3, 11)) * ru[o]);
    uint32_t id = cells(x, y, 40, 40, 13, &f1, &f2, &a, &b);
    F sx = fabsf((x % 64) - 32.f), sy = fabsf((y % 128) - 64.f), sc = ss(3.4f, 2.2f, sqrtf(sx * sx + sy * sy)),
      pit = fbm(x, y, 90, 90, 2, 15);
    z[o] = .0030f * sc + .0012f * r * pit + .0008f * fbm(x, y, 4, 4, 3, 17);
    F t = 1 + .16f * (rb(id, 1) - .5f) + .05f * pit;
    F q = .85f + .35f * pit;
    tint(o, lerp(t, 1.02f * q, r), lerp(t * 1.01f, .50f * q, r), lerp(t * 1.03f, .24f * q, r));
    ro[o] = lerp(.40f + .16f * rb(id, 2), .95f, ss(.05f, .5f, r));
    me[o] = 1 - ss(.10f, .55f, r);
  }
  finish(k, 2.f / N, .8f, .01f, "sheet");
}
static void plaster(int k) { // 3 m of adobe wall: lumps from the trowel, sand, hair cracks, a stain here and there
  EACH {
    size_t o = IX(x, y);
    F wx = pn(x, y, 5, 5, 1) * 40, wy = pn(x, y, 5, 5, 2) * 40, big = fbm(x, y, 4, 4, 4, 3),
      tr = fbm(x + wx, y + wy, 9, 22, 3, 5), gr = pn(x, y, 220, 220, 7),
      c1 = fabsf(fbm(x + wx * .3f, y + wy * .3f, 5, 4, 4, 9)),
      cr = expf(-sq(c1 / .010f)) * ss(.12f, .55f, pn(x, y, 4, 3, 11));
    z[o] = .006f * big + .0035f * tr + .0010f * gr - .008f * cr;
    F st = ss(.2f, .9f, fbm(x, y, 12, 2, 4, 13)), t = 1 + .07f * big + .06f * tr + .05f * gr - .35f * cr - .10f * st;
    tint(o, t, t * (1 - .015f * st), t * (1 - .05f * st));
    ro[o] = sat(.92f + .04f * gr - .06f * tr);
    me[o] = 0;
  }
  finish(k, 3.f / N, .9f, .08f, "plaster");
}
static void wall(int k) { // 2.4 m of field stone laid in rough courses
  EACH {
    size_t o = IX(x, y);
    int nx = 6, ny = 11;
    F X = (x + pn(x, y, 7, 7, 1) * 16 + pn(x, y, 23, 23, 2) * 5) / N * nx,
      Y = (y + pn(x, y, 6, 6, 3) * 13 + pn(x, y, 21, 21, 4) * 4) / N * ny;
    int cx = (int)floorf(X), cy = (int)floorf(Y);
    F d1 = 9, d2 = 9;
    uint32_t id = 0;
    for (int b = -2; b <= 2; b++)
      for (int a = -2; a <= 2; a++) {
        int qx = ((cx + a) % nx + nx) % nx, qy = ((cy + b) % ny + ny) % ny;
        uint32_t h = hs(qx, qy, 21);
        F ox = cx + a + .5f + .62f * (rb(h, 1) - .5f) + .5f * (qy & 1), oy = cy + b + .5f + .34f * (rb(h, 2) - .5f),
          dx = fabsf(X - ox), dy = fabsf(Y - oy), d = .72f * fmaxf(dx, dy) + .28f * (dx + dy) - .16f * rb(h, 3);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = h;
        } else if (d < d2)
          d2 = d;
      }
    F e = d2 - d1, st = ss(.06f, .17f, e), rd = ss(.05f, .5f, e),
      g = fbm(x + rb(id, 5) * 200, y + rb(id, 6) * 200, 14, 14, 5, 31), sand = pn(x, y, 200, 200, 33);
    z[o] = st * (.020f + .022f * rd + .010f * rb(id, 7) + .007f * g) + .0015f * sand;
    F t = (.74f + .50f * rb(id, 8)) * (1 + .20f * g + .05f * sand), w = .16f * (rb(id, 9) - .5f),
      m = 1.02f + .06f * sand;
    tint(o, lerp(m, t * (1 + w), st), lerp(m * .97f, t, st), lerp(m * .92f, t * (1 - w), st));
    ro[o] = lerp(.95f, .80f + .08f * g, st);
    me[o] = 0;
  }
  finish(k, 2.4f / N, .8f, .10f, "wall");
}
static void enamel(int k) { // 2.6 m of railway carriage: plates that are not quite flat, rain streaks, soot and dust
  EACH {
    size_t o = IX(x, y);
    F dent = fbm(x, y, 4, 5, 3, 1), str = ss(-.15f, .75f, fbm(x, y, 46, 3, 3, 3) + .35f * pn(x, y, 9, 2, 5)),
      so = ss(-.1f, .9f, fbm(x, y, 5, 4, 5, 7)),
      ch = ss(.60f, .72f, pn(x, y, 64, 64, 9)) * ss(.25f, .6f, pn(x, y, 6, 6, 11)), g = sat(.55f * str + .55f * so);
    z[o] = .0011f * dent + .00006f * fbm(x, y, 60, 60, 2, 13) - .0003f * ch;
    F t = 1.04f - .22f * g;
    tint(o, lerp(t * 1.01f, .52f, ch), lerp(t, .33f, ch), lerp(t * .97f, .24f, ch));
    ro[o] = lerp(.25f, .72f, g) + .15f * ch;
    me[o] = 0;
  }
  finish(k, 2.6f / N, 1.f, .02f, "enamel");
}
static void save(const char *n, const void *b) {
  char p[99];
  snprintf(p, 99, OUT "/%s.u8", n);
  FILE *f = fopen(p, "wb");
  fwrite(b, 1, (size_t)KINDS * N * N * 3, f);
  fclose(f);
}
int main(void) {
  void (*make[KINDS])(int) = {leather, cloth,  walnut, carpet,  paint, steel,
                              rubber,  boards, sheet,  plaster, wall,  enamel};
  for (int k = 0; k < KINDS; k++) make[k](k);
  save("c", Bc);
  save("n", Bn);
  save("m", Bm);
  return 0;
}
