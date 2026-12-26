// bryce.c: the bowl of hoodoos below the overlook. Rows of thin walls run down from the rim, broken into pillars whose bulges follow level beds of hard and soft stone.
// reads the recorded land for everything around it; writes heights for the game's mesh and pictures of slope, shade and hours of sun
#define MAPS_MAIN maps_main
#include "../land/maps.c"
#define A0 (-480)
#define NAA 961
#define U0 20
#define NUU 901
#define DC 15930.f
#define ZX(i, j) ((size_t)(i) * NUU + (j))
static F rim[1401], rimy[1401], z[NAA * NUU], q_[NAA * NUU], s_[NAA * NUU], soft_[NAA * NUU], hard_[NAA * NUU];
static F rimA(F a) {
  F x = cl(a + 700, 0, 1399.999f);
  int i = (int)x;
  return lerp(rim[i], rim[i + 1], x - i);
}
static F bed(F y) { /* hard beds stick out, soft ones are cut back; y is height over the base line */
  F t = 0, f = 1 / 5.2f, g = 1;
  for (int o = 0; o < 4; o++) {
    F x = y * f + o * 17.3f;
    int i = (int)floorf(x);
    F u = x - i;
    u = u * u * (3 - 2 * u);
    F r0 = (hs(i, o, 77) & 0xffff) / 65535.f, r1 = (hs(i + 1, o, 77) & 0xffff) / 65535.f;
    t += g * (lerp(r0, r1, u) - .5f);
    f *= 2.1f;
    g *= .62f;
  }
  return t * 1.5f;
}
typedef struct {
  F a, u, top, foot, r, lean;
  int fin;
} Sp;
static Sp sp[40000];
static int ns = 0;
static inline F rnd(uint32_t *s) {
  *s = *s * 1664525u + 1013904223u;
  return ((*s >> 8) & 0xffffff) / 16777216.f;
}

// one patch of ground at its own fineness
typedef struct {
  F a0, u0, st;
  int na, nu;
  F *z;
  uint8_t *hard;
  F *soft;
} Pt;
static inline F pz(const Pt *g, F a, F u) {
  F x = cl((a - g->a0) / g->st, 0, g->na - 1.001f), y = cl((u - g->u0) / g->st, 0, g->nu - 1.001f);
  int i = (int)x, j = (int)y;
  F f = x - i, k = y - j;
  const F *q = g->z + (size_t)i * g->nu + j;
  return lerp(lerp(q[0], q[1], k), lerp(q[g->nu], q[g->nu + 1], k), f);
}
static F gridz(F a, F u) {
  F x = cl(a - A0, 0, NAA - 1.001f), y = cl(u - U0, 0, NUU - 1.001f);
  int i = (int)x, j = (int)y;
  F f = x - i, g = y - j;
  return lerp(lerp(z[ZX(i, j)], z[ZX(i, j + 1)], g), lerp(z[ZX(i + 1, j)], z[ZX(i + 1, j + 1)], g), f);
}
static F softz(F a, F u) {
  int i = (int)cl(a - A0 + .5f, 0, NAA - 1), j = (int)cl(u - U0 + .5f, 0, NUU - 1);
  return soft_[ZX(i, j)];
}
// how thick a pillar is at a share t of its height: a shaft with bulging hard beds, a flared foot, and a flat or pointed top
static F thickAt(const Sp *p, F t, F y1, uint32_t h) {
  F w = p->r * (1 - .34f * fmaxf(t, 0)) * (1 + .46f * bed(y1) + .14f * bed(y1 * 1.7f + (h & 63)));
  if (t < .36f) {
    F e = .36f - t;
    w += p->r * e * (.9f + 4.6f * e);
  }
  if ((h >> 5 & 3) == 0) {
    if (t > .90f) w *= 1.22f;
    if (t > .972f) w *= (1 - t) / .028f * .65f + .35f;
  } else if (t > .80f)
    w *= .30f + .70f * sqrtf(fmaxf(0, (1 - t) / .20f));
  return w;
}
static void patch(Pt *g, int fine) {
  g->z = malloc(sizeof(F) * g->na * g->nu);
  g->hard = calloc(g->na * g->nu, 1);
  g->soft = malloc(sizeof(F) * g->na * g->nu);
  F st = g->st;
#pragma omp parallel for
  for (int i = 0; i < g->na; i++)
    for (int j = 0; j < g->nu; j++) {
      F a = g->a0 + i * st, u = g->u0 + j * st;
      size_t o = (size_t)i * g->nu + j;
      g->z[o] = gridz(a, u);
      g->soft[o] = softz(a, u);
    }
  F *top = malloc(sizeof(F) * g->na * g->nu);
  memcpy(top, g->z, sizeof(F) * g->na * g->nu);
#pragma omp parallel for schedule(dynamic, 40)
  for (int k = 0; k < ns; k++) {
    Sp *p = sp + k;
    F H = p->top - p->foot, mr = p->r * 3.2f + 1.5f;
    uint32_t h = hs(k, 3, 5);
    F ph = (h & 255) * .0246f, el = .10f + .28f * (h >> 8 & 255) / 255.f;
    int i0 = (int)((p->a - g->a0 - mr) / st), i1 = (int)((p->a - g->a0 + mr) / st) + 1,
        j0 = (int)((p->u - g->u0 - mr) / st), j1 = (int)((p->u - g->u0 + mr) / st) + 1;
    for (int i = i0 < 0 ? 0 : i0; i <= i1 && i < g->na; i++)
      for (int j = j0 < 0 ? 0 : j0; j <= j1 && j < g->nu; j++) {
        F x = g->a0 + i * st - p->a, y = g->u0 + j * st - p->u, r = sqrtf(x * x + y * y), an = atan2f(y, x);
        if (r > mr) continue;
        r *= 1 + el * cosf(2 * (an - ph)) + .12f * cosf(3 * an + ph * 2) + .09f * cosf(5 * an + ph * 5) +
             .06f * cosf(9 * an + ph * 3);
        r += .16f * pn(p->a + x * 1.f, p->u + y, 2.3f, 911);
        F best = -1e9f;
        for (F t = 1; t >= -.05f; t -= .22f / fmaxf(H, 4)) {
          F y1 = p->foot + H * t;
          if (thickAt(p, t, y1, h) >= r) {
            F lo = t, hi = fminf(1, t + .22f / fmaxf(H, 4));
            for (int b = 0; b < 5; b++) {
              F m = .5f * (lo + hi);
              if (thickAt(p, m, p->foot + H * m, h) >= r)
                lo = m;
              else
                hi = m;
            }
            best = p->foot + H * lo;
            break;
          }
        }
        size_t o = (size_t)i * g->nu + j;
        if (best > top[o])
#pragma omp critical
        {
          if (best > top[o]) {
            top[o] = best;
            g->hard[o] = 1;
          }
        }
      }
    if (p->lean < 0 && k > 0) {
      Sp *b = p - 1;
      F th = -p->lean, wt = fminf(p->top, b->top) - (1.0f + 6.5f * (h >> 16 & 255) / 255.f * (h >> 24 & 1 ? 1 : .4f)),
        dx = p->a - b->a, dy = p->u - b->u, l2 = dx * dx + dy * dy;
      if (l2 < 160 && l2 > 1) {
        int i0 = (int)((fminf(p->a, b->a) - g->a0 - 6) / st), i1 = (int)((fmaxf(p->a, b->a) - g->a0 + 6) / st) + 1,
            j0 = (int)((fminf(p->u, b->u) - g->u0 - 6) / st), j1 = (int)((fmaxf(p->u, b->u) - g->u0 + 6) / st) + 1;
        for (int i = i0 < 0 ? 0 : i0; i <= i1 && i < g->na; i++)
          for (int j = j0 < 0 ? 0 : j0; j <= j1 && j < g->nu; j++) {
            F x = g->a0 + i * st - b->a, y = g->u0 + j * st - b->u, t = sat((x * dx + y * dy) / l2),
              r = hypotf(x - dx * t, y - dy * t);
            if (r > 5.8f) continue;
            F ft = lerp(b->foot, p->foot, t),
              tw = wt + .9f * sinf(t * 9.4f + k) + .8f * pn(b->a + x, b->u + y, 3.1f, 912);
            r += .22f * pn(b->a + x, b->u + y, 2.6f, 913);
            F best = -1e9f;
            for (F y1 = tw; y1 >= ft - 1; y1 -= .22f) {
              F e = (y1 - ft) / fmaxf(tw - ft, 3),
                w = th * (1 - .30f * sat(e)) * (1 + .44f * bed(y1)) +
                    (e < .36f ? (.36f - e) * (.8f + 4.2f * (.36f - e)) * (th + .5f) : 0);
              if (w >= r) {
                best = y1;
                break;
              }
            }
            size_t o = (size_t)i * g->nu + j;
            if (best > top[o])
#pragma omp critical
            {
              if (best > top[o]) {
                top[o] = best;
                g->hard[o] = 1;
              }
            }
          }
      }
    }
  }
  memcpy(g->z, top, sizeof(F) * g->na * g->nu);
  // loose stone gathers at their feet
  int its = (int)(16 / st);
  for (int it = 0; it < its; it++) {
    memset(top, 0, sizeof(F) * g->na * g->nu);
#pragma omp parallel for
    for (int i = 1; i < g->na - 1; i++)
      for (int j = 1; j < g->nu - 1; j++) {
        size_t o = (size_t)i * g->nu + j;
        if (g->soft[o] <= 0) continue;
        F s = 0;
        const long dd[4] = {-g->nu, g->nu, -1, 1};
        for (int k = 0; k < 4; k++) {
          size_t p = o + dd[k];
          F df = g->z[p] - g->z[o], lim = .78f * st;
          if (g->hard[o] && g->hard[p]) continue;
          if (df > lim)
            s += (df - lim) * (g->hard[p] ? .010f : .12f);
          else if (df < -lim && !g->hard[o])
            s += (df + lim) * .12f;
        }
        top[o] = s * g->soft[o];
      }
    for (size_t o = 0; o < (size_t)g->na * g->nu; o++) g->z[o] += top[o];
  }
#pragma omp parallel for
  for (int i = 0; i < g->na; i++)
    for (int j = 0; j < g->nu; j++) {
      size_t o = (size_t)i * g->nu + j;
      F a = g->a0 + i * st, u = g->u0 + j * st;
      g->z[o] += (.36f * pn(a, u, 9, 905) + .17f * pn(a, u, 4.2f, 906) +
                  (fine ? .08f * pn(a, u, 1.7f, 908) + .045f * pn(a, u, .8f, 909) : 0)) *
                 g->soft[o];
    }
  free(top);
}
static int NT_ = 0;
static F th_[64], ta_[64], te_[64];
static void pictures(const Pt *g, const Pt *out, F a0, F a1, F u0, F u1, int W, int N, const char *nn, const char *sn) {
  uint8_t *n = malloc((size_t)W * N * 3), *s = malloc((size_t)W * N * 3);
#define HZ(a, u)                                                                                                       \
  (((a) > g->a0 && (a) < g->a0 + (g->na - 1) * g->st && (u) > g->u0 && (u) < g->u0 + (g->nu - 1) * g->st)              \
       ? pz(g, a, u)                                                                                                   \
       : pz(out, a, u))
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < N; j++)
    for (int i = 0; i < W; i++) {
      F a = a0 + (i + .5f) * (a1 - a0) / W, u = u0 + (j + .5f) * (u1 - u0) / N, d = DC + a,
        e = .5f * fmaxf(g->st, (a1 - a0) / W);
      F xu = worldX(d, u + e) - worldX(d, u - e), hu = HZ(a, u + e) - HZ(a, u - e),
        xd = worldX(d + e, u) - worldX(d - e, u), hd = HZ(a + e, u) - HZ(a - e, u), zd = -2 * e;
      F nx = hu * zd, ny = -xu * zd, nz = xu * hd - hu * xd;
      if (ny < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      F l = 1 / sqrtf(nx * nx + ny * ny + nz * nz);
      nx *= l;
      nz *= l;
      size_t o = ((size_t)j * W + i) * 3;
      F h = HZ(a, u) + .12f, sk = 0;
      for (int k = 0; k < 16; k++) {
        F c = cosf(k * .3927f), q = sinf(k * .3927f), m = 0;
        for (F r = g->st * 1.3f; r < 120; r *= 1.36f) {
          F v = (HZ(a + c * r, u + q * r) - h) / r;
          if (v > m) m = v;
        }
        sk += 1 / (1 + m * m);
      }
      F Y = 128 + 100 * nx, Cb = 60 * nz;
      n[o] = q8(Y / 255);
      n[o + 1] = q8((Y - .344136f * Cb) / 255);
      n[o + 2] = q8((Y + 1.772f * Cb) / 255);
      F X0 = road(d, 1), pg = 0, rise = -1, set = -1;
      for (int t = 0; t < NT_; t++) {
        F az = ta_[t] * .01745329f, sx = sinf(az), sd = cosf(az), tn = tanf(fmaxf(te_[t], -15) * .01745329f), mh = -1;
        for (F r = g->st * 1.4f; r < 420; r *= 1.15f) {
          F aa = a + sd * r, uu = X0 + u + sx * r - road(DC + aa, 1);
          if (aa < A0 || aa > -A0 || uu < U0 || uu > U0 + NUU - 1) break;
          F v = (HZ(aa, uu) - h) / r;
          if (v > mh) mh = v;
          if (h + tn * r > 14) break;
        }
        F gg = atanf(tn) - atanf(mh);
        if (t > 0) {
          if (gg > 0 && pg <= 0 && rise < 0) rise = lerp(th_[t - 1], th_[t], pg / (pg - gg));
          if (gg <= 0 && pg > 0) set = lerp(th_[t - 1], th_[t], pg / (pg - gg));
        } else if (gg > 0)
          rise = th_[0];
        pg = gg;
      }
      if (pg > 0) set = th_[NT_ - 1];
      if (rise < 0) {
        rise = 13;
        set = 13;
      } else if (set < rise)
        set = th_[NT_ - 1];
      s[o] = q8((rise - 5) / 16);
      s[o + 1] = q8(sk / 16);
      s[o + 2] = q8((set - 5) / 16);
    }
  put(nn, n, (size_t)W * N * 3);
  put(sn, s, (size_t)W * N * 3);
  {
    uint8_t *v = malloc((size_t)W * N * 3);
    for (int o = 0; o < W * N; o++) {
      F nx = (n[o * 3] - 128) / 100.f, nz = (n[o * 3 + 2] - n[o * 3]) / 106.32f,
        ny = sqrtf(fmaxf(0, 1 - nx * nx - nz * nz)), l = sat(nx * -.55f + ny * .62f + nz * -.56f);
      v[o * 3] = q8((l * .8f + .2f) * (.35f + .65f * s[o * 3 + 1] / 255.f));
      v[o * 3 + 1] = v[o * 3 + 2] = v[o * 3];
    }
    char p[60];
    snprintf(p, 60, "%sv", nn);
    put(p, v, (size_t)W * N * 3);
    free(v);
  }
  free(n);
  free(s);
}
static void heights(const char *n, int NA, int NB, void (*at)(int, int, F *, F *), const Pt *g) {
  uint8_t *b = malloc((size_t)(NA + 1) * (NB + 1) * 3);
  for (int i = 0; i <= NA; i++)
    for (int j = 0; j <= NB; j++) {
      F a, u;
      at(i, j, &a, &u);
      F h = pz(g, a, u);
      int q = (int)lroundf(cl((h + 260) * 150, 0, 65535));
      size_t o = ((size_t)j * (NA + 1) + i) * 3;
      b[o] = q >> 8;
      b[o + 1] = q & 255;
      b[o + 2] = 0;
    }
  put(n, b, (size_t)(NA + 1) * (NB + 1) * 3);
  free(b);
}
static void atFar(int i, int j, F *a, F *u) {
  F t = 2.f * i / 360 - 1, v = (F)j / 220;
  *a = 470 * (.42f * t + .58f * t * t * t);
  F r = rimA(*a) - 1.6f;
  *u = r + (898 - r) * (.22f * v + .78f * powf(v, 2.4f));
}
static void atNear(int i, int j, F *a, F *u) {
  *a = -118 + 236.f * i / 440;
  *u = rimA(*a) - 1.6f + 168.f * j / 310;
}
int main(void) {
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
  G8 = mk(8);
  H8 = load("H8", G8.n);
  G4.dx = 4;
  G4.nd = 7000;
  G4.nu = 701;
  G4.n = (size_t)7000 * 701;
  H4 = load("H4", G4.n);
  {
    F *r = load("rim", 1401);
    memcpy(rim, r, sizeof rim);
    r = load("rimy", 1401);
    memcpy(rimy, r, sizeof rimy);
  }
  F yb = baseY(DC), Yr = rimy[700]; // everything below is height over the base line at the overlook
  static F ra[1401], ru[1401], rs[1401], na_[1401], nu_[1401];
  rs[0] = 0;
  for (int i = 0; i <= 1400; i++) {
    ra[i] = i - 700;
    ru[i] = rim[i];
    if (i) rs[i] = rs[i - 1] + sqrtf(1 + (rim[i] - rim[i - 1]) * (rim[i] - rim[i - 1]));
  }
  for (int i = 0; i <= 1400; i++) {
    int p = i > 6 ? i - 6 : 0, n = i < 1394 ? i + 6 : 1400;
    F da = ra[n] - ra[p], du = ru[n] - ru[p], l = sqrtf(da * da + du * du);
    na_[i] = -du / l;
    nu_[i] = da / l;
  }
// how far each spot is from the rim, and where along it
#pragma omp parallel for schedule(dynamic, 8)
  for (int i = 0; i < NAA; i++)
    for (int j = 0; j < NUU; j++) {
      F a = A0 + i, u = U0 + j, b = 1e18f;
      int bk = 0;
      for (int k = 0; k <= 1400; k += 6) {
        F x = ra[k] - a, y = ru[k] - u, d = x * x + y * y;
        if (d < b) {
          b = d;
          bk = k;
        }
      }
      int lo = bk > 7 ? bk - 7 : 0, hi = bk < 1393 ? bk + 7 : 1400;
      for (int k = lo; k <= hi; k++) {
        F x = ra[k] - a, y = ru[k] - u, d = x * x + y * y;
        if (d < b) {
          b = d;
          bk = k;
        }
      }
      {
        F bs = rs[bk];
        for (int e = -1; e <= 0; e++) {
          int k = bk + e;
          if (k < 0 || k >= 1400) continue;
          F dx = ra[k + 1] - ra[k], dy = ru[k + 1] - ru[k],
            t = sat(((a - ra[k]) * dx + (u - ru[k]) * dy) / (dx * dx + dy * dy)), x = ra[k] + dx * t - a,
            y = ru[k] + dy * t - u, d = x * x + y * y;
          if (d <= b) {
            b = d;
            bs = lerp(rs[k], rs[k + 1], t);
          }
        }
        q_[ZX(i, j)] = sqrtf(b) * (u < rimA(a) ? -1 : 1);
        s_[ZX(i, j)] = bs;
      }
    }
  LOG("rim");
// the bowl itself: a short drop, then a long slope easing into the valley floor
#pragma omp parallel for
  for (int i = 0; i < NAA; i++)
    for (int j = 0; j < NUU; j++) {
      size_t o = ZX(i, j);
      F a = A0 + i, u = U0 + j, q = q_[o], s = s_[o], d = DC + a;
      F g = fabsf(pn(s + 7 * pn(a, u, 60, 900), q * .35f, 24, 901)) * 1.7f; /* gullies between the fins */
      F b = Yr - .4f - 13 * ss(0, 6, q) - 92 * (1 - expf(-fmaxf(0, q - 5) / 125)) -
            7.5f * (1 - g) * ss(8, 45, q) * ss(330, 170, q) + 2.2f * pn(a, u, 28, 902) * ss(6, 60, q) +
            5 * pn(a, u, 110, 903) * ss(60, 260, q);
      F land = hgt(d, u) - yb;
      F w = ss(330, 560, q);
      b = lerp(b, land, fmaxf(w, ss(840, 900, u)));
      if (q <= 0) b = land - .35f;
      z[o] = b;
      soft_[o] = ss(2, 14, q) * (1 - ss(420, 560, q));
      hard_[o] = 0;
    }
  for (int it = 0; it < 3; it++) {
    static F t[NAA * NUU];
    memcpy(t, z, sizeof z);
#pragma omp parallel for
    for (int i = 1; i < NAA - 1; i++)
      for (int j = 1; j < NUU - 1; j++) {
        size_t o = ZX(i, j);
        if (q_[o] < 9 || q_[o] > 560) continue;
        z[o] = .25f * t[o] + .125f * (t[o - 1] + t[o + 1] + t[o - NUU] + t[o + NUU]) +
               .0625f * (t[o - 1 - NUU] + t[o + 1 - NUU] + t[o - 1 + NUU] + t[o + 1 + NUU]);
      }
  }
  LOG("bowl");
  // fins and their pillars
  uint32_t R = 9127;
  F L = rs[1400];
  int fin = 0;
  for (F s = 20; s < L - 20;) {
    fin++;
    F reach = 95 + 170 * rnd(&R) * rnd(&R) + 60 * rnd(&R), thick = .75f + .75f * rnd(&R), wander = 0, wv = 0,
      hi = .72f + .42f * rnd(&R);
    int k = 0;
    while (k < 1400 && rs[k + 1] < s) k++;
    F q = 2.5f + 5 * rnd(&R);
    int prev = -1;
    while (q < reach) {
      F env = (8 + 21 * ss(4, 38, q)) * (1 - .55f * ss(reach * .55f, reach * 1.05f, q)) * hi;
      F h = env * (.62f + .55f * rnd(&R));
      if (rnd(&R) < .10f) h *= .45f;
      wv += (rnd(&R) - .5f) * 2.3f;
      wv *= .84f;
      wander += wv;
      F a = ra[k] + na_[k] * q - nu_[k] * wander, u = ru[k] + nu_[k] * q + na_[k] * wander;
      if (a > A0 + 8 && a < -A0 - 8 && u < 840 && u > rimA(a) - 1 && ns < 39990) {
        F ft = gridz(a, u), top = fminf(ft + h, Yr - 1.0f - 3 * rnd(&R));
        if (top > ft + 2.5f) {
          Sp *p = sp + ns;
          p->a = a;
          p->u = u;
          p->foot = ft;
          p->top = top;
          p->r = 1.05f + 1.15f * rnd(&R) * rnd(&R) + (top - ft) * .028f;
          p->fin = fin;
          p->lean = thick;
          if (prev >= 0 && q < reach * .72f && rnd(&R) < .86f) p->lean = -thick; /* joined to the one before */
          prev = ns++;
        }
      }
      q += 2.9f + 3.6f * rnd(&R) + (q > reach * .6f ? 3 * rnd(&R) : 0);
    }
    s += 6.5f + 10 * rnd(&R);
  }
  // loners farther down
  for (int t = 0; t < 14000 && ns < 39000; t++) {
    F a = A0 + 20 + rnd(&R) * (NAA - 40), u = U0 + 10 + rnd(&R) * (NUU - 90);
    int i = (int)(a - A0), j = (int)(u - U0);
    F q = q_[ZX(i, j)], k = ss(20, 70, q) * ss(300, 190, q) * ss(-.1f, .5f, pn(a, u, 85, 907));
    if (rnd(&R) > k * .42f) continue;
    F ft = gridz(a, u), h = 5 + 13 * rnd(&R) * rnd(&R) + 4 * rnd(&R);
    Sp *p = sp + ns++;
    p->a = a;
    p->u = u;
    p->foot = ft;
    p->top = ft + h;
    p->r = 1.1f + 1.0f * rnd(&R) + h * .03f;
    p->fin = 0;
    p->lean = 1;
  }
  LOG("%d pillars in %d walls", ns, fin);

  {
    FILE *f = fopen(OUT "/sun.txt", "r");
    while (NT_ < 64 && fscanf(f, "%f\n%f\n%f\n", th_ + NT_, ta_ + NT_, te_ + NT_) == 3) NT_++;
    fclose(f);
  }
  Pt wide = {A0, U0, 1, NAA, NUU, 0, 0, 0}, close_ = {-124, 22, .3f, 828, 600, 0, 0, 0};
  patch(&wide, 0);
  LOG("the whole bowl");
  patch(&close_, 1);
  LOG("the part below the overlook");
  heights("bryceh", 360, 220, atFar, &wide);
  heights("bryceh2", 440, 310, atNear, &close_);
  pictures(&wide, &wide, A0, -A0, U0, U0 + 900, 1200, 1100, "brycen", "bryces");
  LOG("wide pictures");
  pictures(&close_, &wide, -120, 120, 24, 204, 1200, 900, "brycen2", "bryces2");
  LOG("close pictures");
  return 0;
}
