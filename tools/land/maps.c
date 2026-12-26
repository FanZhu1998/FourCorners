// maps.c: turns the carved land into the pictures the game reads. Slopes, shade, hours of sunshine, snow, woods and ground colour.
#define main land_main
#include "land.c"
#undef main
#define LA 260.f
#define LU 7300.f
static F LK;
static inline F uAt(F v) {
  return LA * sinhf((v - .5f) * 2 * LK);
} // same stretch as the game: fine near the road, coarser far out
static Grid G8, G4;
static F *H8, *H4, Lap;
static F hgt(F d, F u) {
  F a = fabsf(u);
  if (a > 1380) return sampc(G8, H8, d, u);
  F n = sampc(G4, H4, d, u);
  if (a < 1150) return n;
  return lerp(n, sampc(G8, H8, d, u), ss(1150, 1380, a));
}
static F road(F d, int c) {
  F k = floorf(d / LOOP), x = (d - k * LOOP) / LOOP * 8192;
  int i = (int)x;
  F t = x - i;
  F a = Road[(i & 8191) * 4 + c], b = Road[((i + 1) & 8191) * 4 + c];
  if (c == 1 || c == 2) {
    if (i + 1 >= 8192) b += Lap;
    return lerp(a, b, t) + k * Lap;
  }
  return lerp(a, b, t);
}
static F worldX(F d, F u) {
  F a = fabsf(u), s = u < 0 ? -1 : 1, x = road(d, 1), X = road(d, 2), sc = road(d, 3);
  return x + s * a * (1 + (sc - 1) * (1 - ss(14, 170, a))) + (X - x) * ss(320, 900, a);
}
#define IX8(a, b) ((size_t)((((a) % G8.nd) + G8.nd) % G8.nd) * G8.nu + (b))
static void put(const char *n, const uint8_t *b, size_t c) {
  char p[200];
  snprintf(p, 200, OUT "/%s.u8", n);
  FILE *f = fopen(p, "wb");
  fwrite(b, 1, c, f);
  fclose(f);
}
static inline uint8_t q8(F x) { return (uint8_t)(255 * sat(x) + .5f); }
typedef struct {
  F r, g, b;
} RGB;
static inline RGB hex(uint32_t h) { return (RGB){(h >> 16 & 255) / 255.f, (h >> 8 & 255) / 255.f, (h & 255) / 255.f}; }
static inline RGB mix(RGB a, RGB b, F t) { return (RGB){lerp(a.r, b.r, t), lerp(a.g, b.g, t), lerp(a.b, b.b, t)}; }
static inline RGB mul(RGB a, F k) { return (RGB){a.r * k, a.g * k, a.b * k}; }
#ifndef MAPS_MAIN
#define MAPS_MAIN main // bryce.c borrows this file and calls it something else
#endif
int MAPS_MAIN(void) {
  T0_ = now();
  ginit();
  LK = asinhf(LU / LA);
  Bn = load("B", (size_t)BND * BNU * 2);
  T0a = load("t0", BND * 2);
  T1a = load("t1", BND * 2);
  Road = load("road", 8192 * 4);
  {
    FILE *f = fopen(OUT "/lap.txt", "r");
    double x;
    if (fscanf(f, "%lf", &x) != 1) return 1;
    Lap = x;
    fclose(f);
  }
  uint8_t *Cn = malloc((size_t)BND * BNU * 6);
  int8_t *Kn = malloc((size_t)BND * BNU * 6);
  {
    FILE *f = fopen(OUT "/C.u8", "rb");
    if (fread(Cn, 1, (size_t)BND * BNU * 6, f) < 1) return 1;
    fclose(f);
    f = fopen(OUT "/K.i8", "rb");
    if (fread(Kn, 1, (size_t)BND * BNU * 6, f) < 1) return 1;
    fclose(f);
  }
  G8 = mk(8);
  H8 = load("H8", G8.n);
  G4.dx = 4;
  G4.nd = 7000;
  G4.nu = 701;
  G4.n = (size_t)7000 * 701;
  H4 = load("H4", G4.n);
  LOG("read");
  // ---- heights for the game's own geometry, over the base line, to about 3 cm
  {
    int W = 2048, N = 512;
    uint8_t *b = malloc((size_t)W * N * 3);
    for (int j = 0; j < N; j++)
      for (int i = 0; i < W; i++) {
        F d = (i + .5f) * LOOP / W, u = uAt((j + .5f) / N);
        F du = 4.03f * 2 * sqrtf(u * u + LA * LA) / N * .5f;
        F h = .4f * hgt(d, u) + .15f * (hgt(d - 5, u) + hgt(d + 5, u) + hgt(d, u - du * .6f) + hgt(d, u + du * .6f));
        int q = (int)lroundf(cl((h - baseY(d) + 400) * 28, 0, 65535));
        size_t o = ((size_t)j * W + i) * 3;
        b[o] = q >> 8;
        b[o + 1] = q & 255;
        b[o + 2] = 0;
        if (j < 2) {
          F t0, t1;
          hand(d, j ? 1 : -1, &t0, &t1);
          b[o + 2] = (uint8_t)cl(ceilf(t1 / 5), 0, 255);
        }
      }
    put("height", b, (size_t)W * N * 3);
    free(b);
    LOG("heights");
  }
  // ---- slopes, as the world sees them
  {
    int W = 8192, N = 2048;
    uint8_t *b = malloc((size_t)W * N * 3);
#pragma omp parallel for schedule(dynamic, 16)
    for (int j = 0; j < N; j++) {
      F u = uAt((j + .5f) / N), e = fmaxf(3.4f, .55f * 4.03f * 2 * sqrtf(u * u + LA * LA) / N);
      for (int i = 0; i < W; i++) {
        F d = (i + .5f) * LOOP / W;
        F xu = worldX(d, u + e) - worldX(d, u - e), hu = hgt(d, u + e) - hgt(d, u - e),
          xd = worldX(d + 3.4f, u) - worldX(d - 3.4f, u), hd = hgt(d + 3.4f, u) - hgt(d - 3.4f, u), zd = -6.8f;
        F nx = -hu * -zd, ny = xu * -zd, nz = xu * hd - hu * xd; /* T_u x T_d */
        if (ny < 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
        }
        F l = 1 / sqrtf(nx * nx + ny * ny + nz * nz);
        nx *= l;
        nz *= l;
        size_t o = ((size_t)j * W + i) * 3;
        F Y = 128 + 100 * nx, Cb = 60 * nz;
        b[o] = q8(Y / 255);
        b[o + 1] = q8((Y - .344136f * Cb) / 255);
        b[o + 2] = q8((Y + 1.772f * Cb) / 255);
      }
    }
    put("relief", b, (size_t)W * N * 3);
    free(b);
    LOG("slopes");
  }
  // ---- how much sky each place sees
  F *ao = fa(G8.n);
  {
    static const F R[11] = {9, 18, 32, 54, 90, 150, 250, 420, 700, 1200, 2100};
#pragma omp parallel for schedule(dynamic, 16)
    for (int i = 0; i < G8.nd; i++)
      for (int j = 0; j < G8.nu; j++) {
        size_t o = (size_t)i * G8.nu + j;
        F h = H8[o], s = 0;
        for (int a = 0; a < 12; a++) {
          F c = cosf(a * .5235988f) / 8, q = sinf(a * .5235988f) / 8, m = 0;
          for (int r = 0; r < 11; r++) {
            int y = j + (int)lroundf(q * R[r]);
            if (y < 0 || y >= G8.nu) break;
            F t = (H8[IX8(i + (int)lroundf(c * R[r]), y)] - h) / R[r];
            if (t > m) m = t;
          }
          s += 1 / (1 + m * m);
        }
        ao[o] = s / 12;
      }
    LOG("open sky");
  }
  // ---- the hour the sun first reaches each place and the hour it leaves
  int NT = 0;
  F th[64], ta[64], te[64];
  {
    FILE *f = fopen(OUT "/sun.txt", "r");
    while (NT < 64 && fscanf(f, "%f\n%f\n%f\n", th + NT, ta + NT, te + NT) == 3) NT++;
    fclose(f);
  }
  Grid gs = mk(16);
  F *dawn = fa(gs.n), *dusk = fa(gs.n);
  {
    F *L = fa(gs.n);
#pragma omp parallel for
    for (int i = 0; i < gs.nd; i++)
      for (int j = 0; j < gs.nu; j++) L[(size_t)i * gs.nu + j] = H8[(size_t)(i * 2) * G8.nu + j * 2];
#pragma omp parallel for schedule(dynamic, 8)
    for (int i = 0; i < gs.nd; i++) {
      F d0 = DD(gs, i), X0 = road(d0, 2);
      for (int j = 0; j < gs.nu; j++) {
        size_t o = (size_t)i * gs.nu + j;
        F u0 = UU(gs, j), h0 = L[o] + 1.5f, pg = 0, rise = -1, set = -1;
        for (int t = 0; t < NT; t++) {
          F az = ta[t] * .01745329f, sx = sinf(az), sd = cosf(az), tn = tanf(fmaxf(te[t], -15) * .01745329f), mh = -1;
          for (F r = 20; r < 6500; r *= 1.24f) {
            F d = d0 + sd * r, u = X0 + u0 + sx * r - road(d, 2);
            if (fabsf(u) > UMAX) break;
            F q = (samp(gs, L, d, u) - h0) / r;
            if (q > mh) mh = q;
            if (h0 + tn * r > 1900) break;
          }
          F gg = atanf(tn) - atanf(mh);
          if (t > 0) {
            if (gg > 0 && pg <= 0 && rise < 0) rise = lerp(th[t - 1], th[t], pg / (pg - gg));
            if (gg <= 0 && pg > 0) set = lerp(th[t - 1], th[t], pg / (pg - gg));
          } else if (gg > 0)
            rise = th[0];
          pg = gg;
        }
        if (pg > 0) set = th[NT - 1];
        if (rise < 0) {
          rise = 13;
          set = 13;
        } else if (set < rise)
          set = th[NT - 1];
        dawn[o] = rise;
        dusk[o] = set;
      }
    }
    free(L);
    LOG("hours of sun");
  }
  {
    int W = 2048, N = 1024;
    uint8_t *b = malloc((size_t)W * N * 3);
#pragma omp parallel for schedule(dynamic, 16)
    for (int j = 0; j < N; j++)
      for (int i = 0; i < W; i++) {
        F d = (i + .5f) * LOOP / W, u = uAt((j + .5f) / N);
        size_t o = ((size_t)j * W + i) * 3;
        b[o] = q8((samp(gs, dawn, d, u) - 5) / 16);
        b[o + 1] = q8(samp(G8, ao, d, u));
        b[o + 2] = q8((samp(gs, dusk, d, u) - 5) / 16);
      }
    put("shade", b, (size_t)W * N * 3);
    free(b);
  }
  // ---- running water, for gullies and avalanche tracks
  F *A = fa(G8.n);
  {
    uint32_t *rc = malloc(G8.n * 4), *od = malloc(G8.n * 4);
    uint8_t *out = calloc(G8.n, 1);
    for (int i = 0; i < G8.nd; i++) {
      out[(size_t)i * G8.nu] = out[(size_t)i * G8.nu + G8.nu - 1] = 1;
      for (int j = G8.nu / 2 - 6; j <= G8.nu / 2 + 6; j++) out[(size_t)i * G8.nu + j] = 1;
    }
    hp = malloc((G8.n + 8) * sizeof(HN));
    flow(G8, H8, out, rc, od, A, 7);
    free(rc);
    free(od);
    free(out);
    free(hp);
    for (size_t o = 0; o < G8.n; o++) A[o] = log2f(A[o] / 64);
    LOG("water");
  }
  // ---- what grows, what is bare, what is white
  {
    int W = 4096, N = 1024;
    uint8_t *b = malloc((size_t)W * N * 3), *c = malloc((size_t)W * N * 3), *e = malloc((size_t)W * N * 3);
    const RGB meadow = hex(0xa79a55), straw = hex(0xc9ab62), duff = hex(0x4a4430), tundra = hex(0xa08c55),
              tundra2 = hex(0xb7864a), tundraR = hex(0xa4603a), scree = hex(0xa79d92), scree2 = hex(0x8f867f),
              tuff = hex(0x8d857f), tuff2 = hex(0x6f6966), tuffT = hex(0xa8927a), iron = hex(0xb0512c),
              iron2 = hex(0xcc7a3c), ironD = hex(0x7d3a28);
    const RGB sand = hex(0xc4794c), dirt = hex(0xb4623c), capR = hex(0xc4643a), capO = hex(0xd98a58),
              talR = hex(0xa4543a), talP = hex(0x8f5b52), talG = hex(0x9a8672), cream = hex(0xe3c49c),
              pinkA = hex(0xdf7d4a), pinkB = hex(0xf0b48a), pinkW = hex(0xf4dfc6), slick = hex(0xd39462),
              slickP = hex(0xdcae84), slickR = hex(0xbc6238), mv = hex(0xb9552f), mv2 = hex(0xcb7746),
              shale = hex(0x8e4431), sage = hex(0x8f8a5e), grassD = hex(0xb39b5e), des = hex(0xb8926a),
              des2 = hex(0xcaa984), bajada = hex(0xa58462), rng1 = hex(0x866357), rng2 = hex(0xa87c62),
              rng3 = hex(0x6e5550), pineF = hex(0x6d6a40), soilB = hex(0xb87a50);
#pragma omp parallel for schedule(dynamic, 8)
    for (int j = 0; j < N; j++) {
      F u = uAt((j + .5f) / N), a = fabsf(u);
      int s = u > 0;
      for (int i = 0; i < W; i++) {
        F d = (i + .5f) * LOOP / W, w[7], t0, t1, E, wF;
        kinds(warp(d, u), u, w);
        ranges(d, u, w, &E, &wF);
        hand(d, u, &t0, &t1);
        F y = hgt(d, u), y0 = baseY(d), rel = y - y0, q = a < 1300 ? 7 : 11;
        F gx = (hgt(d + q, u) - hgt(d - q, u)) / (2 * q), gu = (hgt(d, u + q) - hgt(d, u - q)) / (2 * q),
          sl = sqrtf(gx * gx + gu * gu),
          lap = (hgt(d + 26, u) + hgt(d - 26, u) + hgt(d, u + 26) + hgt(d, u - 26) - 4 * y) /
                26.f; /* + hollow, - crest */
        F sun = samp(gs, dusk, d, u) - samp(gs, dawn, d, u), shad = ss(11.5f, 7.f, sun), wat = samp(G8, A, d, u),
          op = samp(G8, ao, d, u);
        F n1 = fbm(d, u, 900, 3, 701), n2 = fbm(d, u, 260, 3, 702), n3 = fbm(d, u, 80, 3, 703), n4 = pn(d, u, 24, 704);
        F mt = wF * (1 - w[6]), so = wF * w[6]; // high mountains, desert ranges
        F forest = 0, gold = 0, snow = 0, rock = 0;
        RGB col = sand;
        { // the San Juans in the first week of October
          F tl = 338 + 34 * n1 + 16 * n2 - 30 * shad;
          F below = 1 - ss(tl - 34, tl + 26, y), cliff = ss(.90f, 1.24f, sl + .10f * n3),
            wall = ss(1.02f, 1.42f, sl + .12f * n3),
            chute =
                ss(6.5f, 9.5f, wat) * (1 - ss(13.5f, 15.f, wat)) * ss(.38f, .62f, sl) * ss(-.35f, .35f, n2 + .4f * n3);
          F floor_ = (1 - ss(.05f, .20f, sl)) * ss(-.5f, .3f, n1 + .6f * n2);
          F f = below * (1 - wall) * (1 - .92f * chute) * (1 - .9f * floor_) *
                (.70f + .42f * ss(-.5f, .5f, n2 + .5f * n3));
          f *= 1 - .85f * ss(.35f, .75f, n2 * .6f + n3 * .6f) * ss(tl - 120, tl - 10, y); // glades near timberline
          F g =
              ss(-.18f, .34f,
                 n1 * .75f + n2 * .75f + .22f * (1 - 2 * shad) - .9f * ss(215, 330, y) + .30f * (1 - ss(40, 160, y))) +
              .65f * chute * ss(.15f, -.35f, n3);
          F stain = ss(.10f, .50f,
                       pn(d, u, 2600, 710) + .5f * n1 +
                           .9f * expf(-(d - 7000) * (d - 7000) / 2.6e6f) * ss(-300, 600, u) - .25f);
          F bare = fmaxf(cliff, ss(.50f, .74f, sl + .12f * n2) * (1 - below));
          F talus = ss(.50f, .66f, sl) * (1 - cliff);
          RGB hi = mix(mix(tundra, tundra2, ss(-.5f, .5f, n2)), tundraR, ss(.05f, .5f, n3 + .5f * n1) * .8f);
          hi = mix(hi, meadow, .45f * ss(.1f, .6f, lap));
          RGB rk = mix(mix(tuff, tuff2, ss(-.4f, .4f, pn(y * 31.f, 0, 900, 711) + .4f * n3)), tuffT,
                       ss(0, .6f, n2) * .7f),
              tk = mix(scree, scree2, ss(-.4f, .4f, n3));
          rk = mix(rk, mix(iron, ironD, ss(-.3f, .4f, n3)), stain * .86f);
          tk = mix(tk, mix(iron2, iron, ss(-.4f, .4f, n2)), stain * .92f);
          hi = mix(hi, mix(iron2, tundra2, .4f), stain * .5f);
          RGB lo = mix(mix(meadow, straw, ss(-.4f, .5f, n2 + .4f * n3)), duff, f * .85f);
          RGB c1 = mix(hi, lo, below);
          c1 = mix(c1, tk, talus * (1 - below * .75f));
          c1 = mix(c1, rk, cliff);
          F sn = ss(600, 1120, y + 95 * n2 + 46 * n3 + 135 * shad + 120 * sat(lap * .55f) - 110 * ss(.6f, 1.15f, sl));
          sn =
              fmaxf(sn, .92f * ss(470, 660, y + 70 * shad + 34 * n2) * ss(.14f, .60f, lap) * ss(.05f, .3f, shad + .2f));
          sn *= 1 - .80f * ss(.95f, 1.6f, sl);
          forest += mt * f;
          {
            F dm = mod(d, LOOP);
            gold += mt * sat(g) * (1 - ss(16200, 17200, dm) * ss(24600, 23800, dm));
          }
          snow += mt * sn;
          rock += mt * sat(bare * .9f + talus * .35f);
          col = mix(col, c1, mt > 0 ? 1 : 0);
          if (mt < 1) {
            RGB m2 = sand;
            (void)m2;
          }
          // ---- desert ranges: bare brown rock over long gravel slopes
          RGB c2 = mix(mix(des, des2, ss(-.4f, .5f, n2)), bajada, ss(.08f, .3f, sl));
          c2 = mix(c2,
                   mix(mix(rng1, rng2, ss(-.4f, .4f, n2 + .3f * n3)), rng3,
                       ss(.1f, .5f, pn(y * 24.f, 3, 800, 712) + .5f * n3) * .8f),
                   ss(.30f, .52f, sl));
          // ---- mesa country
          F cap = ss(1.05f, 1.9f, sl), tal = ss(.20f, .42f, sl) * (1 - cap),
            bd = pn(y * 42.f, 1, 1000, 713) + .35f * n3;
          RGB c3;
          F f3 = 0;
          {
            RGB k2 = mix(mix(dirt, sand, ss(-.4f, .4f, n2)), sage, .35f * ss(.0f, .5f, n1 + .4f * n3));
            k2 =
                mix(k2, mix(mix(talR, talP, ss(-.1f, .4f, bd)), talG, ss(.25f, .6f, pn(y * 17.f, 2, 1000, 714)) * .55f),
                    tal);
            k2 = mix(k2, mix(capR, capO, ss(-.35f, .4f, bd)), cap);
            if (rel > 150) k2 = mix(k2, cream, ss(150, 330, rel) * (1 - tal) * .35f);
            RGB k3 = mix(mix(soilB, straw, .35f + .35f * n2), pineF, .55f);
            F pine = (1 - ss(.25f, .6f, sl)) * ss(-.45f, .25f, n1 * .5f + n2 * .8f) * (s ? .95f : 1);
            k3 = mix(k3,
                     mix(mix(pinkA, pinkB, ss(-.35f, .35f, bd)), pinkW,
                         ss(.15f, .5f, pn(y * 30.f, 4, 1000, 715) + .3f * n3)),
                     fmaxf(cap, tal * .9f));
            RGB k4 = mix(mix(slick, slickP, ss(-.4f, .4f, n2 + .4f * n3)), slickR, ss(.05f, .5f, n1));
            k4 = mix(k4, mix(mix(capR, shale, ss(-.2f, .3f, bd)), talP, tal * .4f), fmaxf(cap, tal));
            RGB k5 = mix(mix(mv, mv2, ss(-.4f, .4f, n2 + .3f * n3)), grassD, .42f * ss(-.1f, .45f, n1 + .5f * n3));
            k5 = mix(k5, mix(shale, talR, ss(-.3f, .3f, bd)), tal);
            k5 = mix(k5, mix(capR, capO, ss(-.2f, .5f, bd) * .7f), cap);
            F tw = w[2] + w[3] + w[4] + w[5] + 1e-5f;
            c3 = (RGB){(k2.r * w[2] + k3.r * w[3] + k4.r * w[4] + k5.r * w[5]) / tw,
                       (k2.g * w[2] + k3.g * w[3] + k4.g * w[4] + k5.g * w[5]) / tw,
                       (k2.b * w[2] + k3.b * w[3] + k4.b * w[4] + k5.b * w[5]) / tw};
            f3 = pine * w[3] / tw;
            rock += (1 - wF) * fmaxf(cap, tal * .55f);
          }
          forest += (1 - wF) * f3;
          F ws = mt + so + (1 - wF);
          col = (RGB){(c1.r * mt + c2.r * so + c3.r * (1 - wF)) / ws, (c1.g * mt + c2.g * so + c3.g * (1 - wF)) / ws,
                      (c1.b * mt + c2.b * so + c3.b * (1 - wF)) / ws};
          rock += so * ss(.30f, .52f, sl);
          snow += so * 0;
        }
        { // beside the road the hand-drawn colours carry on
          F nr = 1 - ss(t0, t1, a);
          if (nr > 0) {
            F x = d / LOOP * BND, z = fminf(a / 8.f, BNU - 1.001f);
            int i0 = (int)x % BND, i1 = (i0 + 1) % BND, j0 = (int)z;
            F fx = x - floorf(x), fz = z - j0;
            size_t bs = (size_t)s * BND * BNU;
            F v[6];
            for (int k = 0; k < 6; k++) {
#define PK_(I, J)                                                                                                      \
  (k < 3 ? Cn[(bs + (size_t)(I) * BNU + (J)) * 3 + k] / 255.f : Kn[(bs + (size_t)(I) * BNU + (J)) * 3 + k - 3] / 127.f)
              v[k] = lerp(lerp(PK_(i0, j0), PK_(i0, j0 + 1), fz), lerp(PK_(i1, j0), PK_(i1, j0 + 1), fz), fx);
            }
            col = mix(col, (RGB){v[0], v[1], v[2]}, nr);
            rock = lerp(rock, fabsf(v[3]), nr);
            snow = lerp(snow, v[4], nr);
            forest = lerp(forest, fabsf(v[5]), nr);
          }
        }
        F v = .93f + .14f * sat(.5f + .8f * n4) - .10f * sat(-lap * .0f);
        size_t o = ((size_t)j * W + i) * 3;
        b[o] = q8(forest);
        b[o + 1] = q8(snow);
        b[o + 2] = q8(gold);
        col = mul(col, v);
        c[o] = q8(col.r);
        c[o + 1] = q8(col.g);
        c[o + 2] = q8(col.b);
        e[o] = e[o + 1] = e[o + 2] = q8(rock);
        (void)op;
      }
    }
    put("cover", b, (size_t)W * N * 3);
    put("soil", c, (size_t)W * N * 3);
    put("rock", e, (size_t)W * N * 3);
    LOG("cover and colour");
  }
  return 0;
}
