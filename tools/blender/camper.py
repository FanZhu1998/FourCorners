import sys
from parts import *

random.seed(8)
std_mats()
FA, RA, WR, AR, AZ = 1.62, -1.42, 0.35, 0.435, 0.365
xz = curve(
    [
        (0.32, 0.825),
        (0.42, 0.880),
        (0.60, 0.912),
        (0.85, 0.924),
        (1.08, 0.920),
        (1.12, 0.912),
        (1.14, 0.905),
        (1.93, 0.812),
    ]
)
X = lambda y, z: xz(z)
zc = (0.42, 0.60, 0.85, 1.08, 1.12, 1.14)


def side(outline, m, holes=(), t=0.035, bev=0.009, d=0, cut=0.17, seg=3):
    o = slab(outline, lambda y, z: (X(y, z) + d, y, z), (-1, 0, 0), t, bev, seg, m, holes, cut, cuts=((), zc))
    mirror(o)
    return o


fa, ra = archer(FA, AZ, AR), archer(RA, AZ, AR)
lo, hi, b0, b1 = 0.435, 1.100, 1.138, 1.905
al = math.asin((lo - AZ) / AR)
# doors and sides, below the belt line
nose = 2.000
af = math.acos((nose - FA) / AR)
side([(nose, AZ + AR * sin(af)), (nose, hi), (0.945, hi), (0.945, lo)] + fa(pi - al, af)[:-1], 'paint')
side(rounded([(0.930, lo), (0.930, hi), (-0.475, hi), (-0.475, lo)], 0.02), 'paint')
tail = -2.105
ab = math.asin((0.60 - AZ) / AR)
side([(-0.490, lo), (-0.490, hi), (tail, hi), (tail, 0.60)] + ra(pi - ab, al), 'paint')
# above it, with the windows
ap = lambda z: lerp(1.990, 1.640, (z - b0) / (b1 - b0))
GW = []
fw = rounded(
    [(ap(1.205) - 0.075, 1.205), (ap(1.80) - 0.075, 1.80), (1.005, 1.80), (1.005, 1.205)], [0.05, 0.07, 0.06, 0.06]
)
side(rounded([(ap(b0), b0), (ap(b1), b1), (0.945, b1), (0.945, b0)], [0.02, 0.04, 0.02, 0.02]), 'roof', [fw])
GW.append(fw)
mw = rounded([(0.835, 1.205), (0.835, 1.80), (-0.385, 1.80), (-0.385, 1.205)], 0.08)
side(rounded([(0.930, b0), (0.930, b1), (-0.475, b1), (-0.475, b0)], 0.02), 'roof', [mw])
GW.append(mw)
rw = rounded([(-0.585, 1.205), (-0.585, 1.80), (-1.985, 1.80), (-1.985, 1.205)], 0.08)
side(rounded([(-0.490, b0), (-0.490, b1), (-2.055, b1), (-2.105, b0)], 0.02), 'roof', [rw])
GW.append(rw)
for w in GW:
    g = slab(
        inset(ccw(w), -0.012),
        lambda y, z: (X(y, z) - 0.020, y, z),
        (-1, 0, 0),
        0.006,
        0.001,
        1,
        'glass',
        cut=0.4,
        group='glass',
    )
    mirror(g)
    r = slab(
        inset(ccw(w), -0.005),
        lambda y, z: (X(y, z) - 0.006, y, z),
        (-1, 0, 0),
        0.016,
        0.004,
        2,
        'rubber',
        holes=[inset(ccw(w), 0.014)],
        cut=0.4,
    )
    mirror(r)
o = slab(
    rounded([(nose, 1.100), (tail, 1.100), (tail, 1.138), (nose, 1.138)], 0.008),
    lambda y, z: (X(y, z) + 0.006, y, z),
    (-1, 0, 0),
    0.02,
    0.006,
    2,
    'chrome',
    cut=0.4,
)
mirror(o)
o = slab(
    rounded([(1.985, 0.905), (-2.09, 0.905), (-2.09, 0.945), (1.985, 0.945)], 0.015),
    lambda y, z: (X(y, z) + 0.004, y, z),
    (-1, 0, 0),
    0.02,
    0.004,
    2,
    'roof',
    cut=0.4,
)
mirror(o)
for y in (1.03, 0.83):
    o = rbox(0.030, 0.150, 0.026, X(y, 1.02) + 0.020, y, 1.02, 0.010, 3, 'chrome')
    mirror(o)
flare(
    FA,
    AZ,
    AR - 0.035,
    X,
    af * 0.9,
    pi - al,
    'paint',
    [(-0.012, -0.004), (-0.012, 0.010), (0, 0.018), (0.016, 0.010), (0.016, -0.004)],
    bev=0,
)
flare(
    RA,
    AZ,
    AR - 0.035,
    X,
    al,
    pi - ab * 0.9,
    'paint',
    [(-0.012, -0.004), (-0.012, 0.010), (0, 0.018), (0.016, 0.010), (0.016, -0.004)],
    bev=0,
)
well(FA, AZ, AR)
well(RA, AZ, AR)
_n = len(PARTS)
rbox(1.70, 1.9, 0.55, 0, 0.10, 0.72, 0.02, 1, 'dark')
rbox(1.02, 4.5, 0.40, 0, 0, 0.66, 0.02, 1, 'dark')
rbox(1.66, 0.50, 0.50, 0, -2.02, 0.82, 0.02, 1, 'dark')
rbox(1.6, 0.24, 0.50, 0, 2.18, 0.80, 0.02, 1, 'dark')
regroup(_n, 'fill')
rbox(0.03, 1.30, 0.045, 0.905, 0.23, 0.40, 0.01, 2, 'black')
mirror(PARTS[-1])
# the nose, turning round the corners
f, n = wrap(xz, curve([(0.40, 2.385), (0.62, 2.405), (0.85, 2.400), (1.14, 2.345)]), 0.22, 1, 0.045)
S = f.end + 0.165
slab(
    rounded([(-S, 0.590), (-S + 0.06, 0.500), (S - 0.06, 0.500), (S, 0.590), (S, hi), (-S, hi)], 0.02),
    f,
    n,
    0.035,
    0.010,
    3,
    'paint',
    cut=0.13,
    cuts=((-f.end, -f.a0 - 0.115, -f.a0 - 0.23, -f.a0, f.a0, f.a0 + 0.115, f.a0 + 0.23, f.end), zc),
)
CN = lambda f, r: (tuple(k * (f.a0 + r * pi / 2 * i / 4) for k in (-1, 1) for i in range(5)), ())
slab(
    rounded([(-S, 1.100), (S, 1.100), (S, 1.138), (-S, 1.138)], 0.008),
    lambda s, z: tuple(Vector(f(s, z)) - n(s, z) * 0.006),
    n,
    0.02,
    0.006,
    2,
    'chrome',
    cut=0.3,
    cuts=CN(f, 0.22),
)
slab(
    rounded([(-S + 0.02, 0.905), (S - 0.02, 0.905), (S - 0.02, 0.945), (-S + 0.02, 0.945)], 0.015),
    lambda s, z: tuple(Vector(f(s, z)) - n(s, z) * 0.004),
    n,
    0.02,
    0.004,
    2,
    'roof',
    cut=0.3,
    cuts=CN(f, 0.22),
)
yu = lambda z: lerp(2.345, 1.905, (z - b0) / (b1 - b0))
fu, nu = wrap(xz, yu, 0.19, 1, 0.045, 1.2)
Su, Sv = fu.end + 0.150, fu.end + 0.058
ny = lambda s, z: (nu(s, z) + Vector((0, 0, -0.45))).normalized()
ws = rounded([(-0.815, 1.200), (0.815, 1.200), (0.775, 1.806), (-0.775, 1.806)], 0.09)
WC = tuple(k * (fu.a0 + e) for k in (-1, 1) for e in (0, 0.035, 0.070, 0.105))
_n = len(PARTS)
slab(
    rounded([(-Su, b0), (Su, b0), (Sv, b1), (-Sv, b1)], 0.02),
    fu,
    ny,
    0.045,
    0.010,
    3,
    'roof',
    [ws],
    0.13,
    cuts=(WC + (fu.a0 + 0.20, -fu.a0 - 0.20), ()),
)
slab(
    inset(ws, -0.012),
    lambda s, z: tuple(Vector(fu(s, z)) + ny(s, z) * 0.016),
    ny,
    0.006,
    0.001,
    1,
    'glass',
    cut=0.17,
    group='glass',
    cuts=(WC, ()),
)
slab(
    inset(ws, -0.006),
    lambda s, z: tuple(Vector(fu(s, z)) + ny(s, z) * 0.002),
    ny,
    0.016,
    0.004,
    2,
    'rubber',
    [inset(ws, 0.014)],
    0.2,
    cuts=(WC, ()),
)
regroup(_n, 'ws')
for x0, x1 in ((-0.55, -0.08), (0.06, 0.52)):
    p = [Vector(fu(x, z)) - ny(x, z) * 0.012 for x, z in ((x0, 1.165), ((x0 + x1) / 2, 1.20), (x1, 1.235))]
    tube([tuple(q) for q in p], 0.007, 'black', 6)
for s in (-1, 1):
    x = s * 0.640
    y = f(x, 0.80)[1]
    lathe(
        [(-0.05, 0.098), (0.010, 0.118), (0.024, 0.122), (0.032, 0.118), (0.032, 0.106), (0.016, 0.096)],
        32,
        'chrome',
        'Y',
        x,
        y,
        0.775,
    )
    lathe([(0.016, 0.097), (0.028, 0.080), (0.036, 0.045), (0.039, 0)], 28, 'lens', 'Y', x, y, 0.775)
    y = f(s * 0.640, 0.60)[1]
    slab(
        rounded([(s * 0.56, 0.575), (s * 0.72, 0.575), (s * 0.72, 0.625), (s * 0.56, 0.625)], 0.02),
        lambda a, z: tuple(Vector(f(a, z)) - n(a, z) * 0.010),
        n,
        0.03,
        0.008,
        2,
        'amber',
        cut=0.1,
    )
slab(
    rounded([(-0.455, 0.690), (0.455, 0.690), (0.455, 0.860), (-0.455, 0.860)], 0.05),
    lambda s, z: tuple(Vector(f(s, z)) - n(s, z) * 0.006),
    n,
    0.03,
    0.008,
    3,
    'black',
    cut=0.2,
)
for i in range(4):
    z = 0.712 + i * 0.037
    slab(
        rounded([(-0.425, z), (0.425, z), (0.425, z + 0.015), (-0.425, z + 0.015)], 0.005),
        lambda s, z: tuple(Vector(f(s, z)) - n(s, z) * 0.016),
        n,
        0.02,
        0.004,
        1,
        'chrome',
        cut=0.25,
    )
bumper(2.455, 0.440, 1, 1.86, 'white', 0.080, 0.055, 0.20, 0.55, 0.03)
bumper(-2.435, 0.440, -1, 1.86, 'white', 0.080, 0.055, 0.20, 0.55, 0.03)
for s in (-1, 1):
    rbox(0.05, 0.05, 0.20, s * 0.42, 2.515, 0.455, 0.018, 2, 'rubber')
    rbox(0.05, 0.05, 0.20, s * 0.42, -2.495, 0.455, 0.018, 2, 'rubber')
o = tube([(0.915, 1.93, 1.17), (1.00, 1.955, 1.22), (1.04, 1.96, 1.28)], 0.012, 'black', 8)
mirror(o)
o = rbox(0.150, 0.065, 0.260, 1.075, 1.955, 1.38, 0.028, 4, 'black', (0, 0, -0.12))
mirror(o)
o = rbox(0.120, 0.004, 0.225, 1.069, 1.920, 1.38, 0.001, 1, 'mirror', (0, 0, -0.12))
mirror(o)
# the back
g, m_ = wrap(xz, curve([(0.40, 2.345), (0.62, 2.365), (0.90, 2.365), (1.14, 2.350)]), 0.17, -1, 0.03)
Sb = g.end + 0.085
slab(
    rounded([(-Sb, 0.500), (Sb, 0.500), (Sb, hi), (-Sb, hi)], 0.02),
    g,
    m_,
    0.035,
    0.010,
    3,
    'paint',
    cut=0.14,
    cuts=((-g.end, -g.a0 - 0.09, -g.a0 - 0.18, -g.a0, g.a0, g.a0 + 0.09, g.a0 + 0.18, g.end), zc),
)
slab(
    rounded([(-Sb, 1.100), (Sb, 1.100), (Sb, 1.138), (-Sb, 1.138)], 0.008),
    lambda s, z: tuple(Vector(g(s, z)) - m_(s, z) * 0.006),
    m_,
    0.02,
    0.006,
    2,
    'chrome',
    cut=0.3,
    cuts=CN(g, 0.17),
)
slab(
    rounded([(-Sb, 0.905), (Sb, 0.905), (Sb, 0.945), (-Sb, 0.945)], 0.015),
    lambda s, z: tuple(Vector(g(s, z)) - m_(s, z) * 0.004),
    m_,
    0.02,
    0.004,
    2,
    'roof',
    cut=0.3,
    cuts=CN(g, 0.17),
)
gu, mu = wrap(xz, lambda z: lerp(2.350, 2.262, (z - b0) / (b1 - b0)), 0.17, -1, 0.03, 1.2)
Sg = gu.end + 0.04
bw = rounded([(-0.640, 1.215), (0.640, 1.215), (0.600, 1.780), (-0.600, 1.780)], 0.09)
slab(
    rounded([(-Sg, b0), (Sg, b0), (Sg, b1), (-Sg, b1)], 0.02),
    gu,
    mu,
    0.045,
    0.010,
    3,
    'roof',
    [bw],
    0.14,
    cuts=((-gu.a0, gu.a0, gu.a0 + 0.09, gu.a0 + 0.18, -gu.a0 - 0.09, -gu.a0 - 0.18), ()),
)
slab(
    inset(bw, -0.012),
    lambda s, z: tuple(Vector(gu(s, z)) + mu(s, z) * 0.016),
    mu,
    0.006,
    0.001,
    1,
    'glass',
    cut=0.2,
    group='glass',
)
slab(
    inset(bw, -0.006),
    lambda s, z: tuple(Vector(gu(s, z)) + mu(s, z) * 0.002),
    mu,
    0.016,
    0.004,
    2,
    'rubber',
    [inset(bw, 0.014)],
    0.2,
)
for s in (-1, 1):
    q = lambda a, b, z0, z1, mm, e: slab(
        rounded([(s * a, z0), (s * b, z0), (s * b, z1), (s * a, z1)], 0.018),
        lambda u, z: tuple(Vector(g(u, z)) - m_(u, z) * e),
        m_,
        0.03,
        0.007,
        2,
        mm,
        cut=0.06,
    )
    q(0.735, 0.865, 0.640, 0.890, 'chrome', 0.008)
    q(0.750, 0.850, 0.765, 0.875, 'tail', 0.020)
    q(0.750, 0.850, 0.705, 0.757, 'amber', 0.019)
    q(0.750, 0.850, 0.655, 0.697, 'white', 0.018)
yb = g(0, 0.7)[1]
rbox(0.34, 0.012, 0.175, 0.06, yb - 0.008, 0.640, 0.006, 2, 'plate')
rbox(0.30, 0.006, 0.05, 0.06, yb - 0.015, 0.655, 0.002, 1, 'plate2')
rbox(0.16, 0.006, 0.02, 0.06, yb - 0.015, 0.590, 0.002, 1, 'red')
rbox(0.16, 0.03, 0.03, 0.06, yb - 0.012, 1.02, 0.010, 2, 'chrome')
# spare wheel in its cover, and a ladder
lathe(
    [
        (-0.09, 0),
        (-0.09, 0.33),
        (-0.075, 0.350),
        (0.075, 0.350),
        (0.092, 0.335),
        (0.100, 0.30),
        (0.100, 0.285),
        (0.106, 0.280),
        (0.118, 0.15),
        (0.122, 0),
    ],
    40,
    'roof',
    'Y',
    -0.43,
    yb - 0.125,
    0.83,
).data.transform(
    Matrix.Translation((-0.43, yb - 0.125, 0.83))
    @ Matrix.Rotation(pi, 4, 'Z')
    @ Matrix.Translation((0.43, -yb + 0.125, -0.83))
)
lathe(
    [(-0.006, 0.230), (0, 0.232), (0.004, 0.228), (0.004, 0.195), (0, 0.191), (-0.006, 0.193)],
    36,
    'paint',
    'Y',
    0,
    0,
    0,
).data.transform(Matrix.Translation((-0.43, yb - 0.236, 0.83)) @ Matrix.Rotation(pi, 4, 'Z'))
for x in (0.50, 0.80):
    tube(
        [
            (x, yb - 0.02, 0.56),
            (x, yb - 0.075, 0.60),
            (x, yb - 0.08, 1.1),
            (x, -2.36, 1.90),
            (x, -2.30, 2.03),
            (x, -2.12, 2.06),
            (x, -1.95, 2.01),
        ],
        0.014,
        'chrome',
        8,
    )
for i in range(6):
    z = 0.70 + i * 0.25
    y = yb - 0.078 if z < 1.12 else lerp(yb - 0.08, -2.36, (z - 1.12) / 0.8)
    tube([(0.50, y, z), (0.65, y, z), (0.80, y, z)], 0.011, 'chrome', 6)
# roof, tray, pop-top
rr = [(-0.812, -2.268), (0.812, -2.268), (0.812, 1.62), (0.70, 1.905), (-0.70, 1.905), (-0.812, 1.62)]
rz = lambda x, y: 1.965 + 0.040 * (1 - (x / 0.8) ** 2) - 0.05 * ss(1.35, 1.92, y) ** 2 - 0.02 * ss(-1.9, -2.27, y)
slab(
    rounded(rr, [0.17, 0.17, 0.12, 0.16, 0.16, 0.12]),
    lambda x, y: (x, y, rz(x, y)),
    (0, 0, -1),
    0.085,
    0.045,
    5,
    'roof',
    cut=0.17,
)
pz = lambda x, y: 2.180 + 0.030 * (1 - (x / 0.66) ** 2) - 0.06 * ss(0.45, 0.98, y) ** 2
slab(
    rounded([(-0.665, -2.02), (0.665, -2.02), (0.665, 0.97), (-0.665, 0.97)], 0.16),
    lambda x, y: (x, y, pz(x, y)),
    (0, 0, -1),
    0.20,
    0.060,
    5,
    'roof',
    cut=0.16,
)
slab(
    rounded([(-0.680, -2.035), (0.680, -2.035), (0.680, 0.985), (-0.680, 0.985)], 0.17),
    lambda x, y: (x, y, 2.035),
    (0, 0, -1),
    0.05,
    0.012,
    2,
    'canvas',
    cut=0.4,
)
for s in (-1, 1):
    tube(
        [
            (s * 0.62, 1.06, 1.99),
            (s * 0.62, 1.06, 2.10),
            (s * 0.60, 1.55, 2.09),
            (s * 0.52, 1.64, 2.08),
            (0, 1.67, 2.09),
        ],
        0.013,
        'chrome',
        8,
    )
for y in (1.12, 1.30, 1.48):
    rbox(1.22, 0.05, 0.014, 0, y, 2.012, 0.005, 1, 'wood')
duffel(-0.30, 1.30, 2.02, 0.56, 0.135, 'canvas2', 3, pi / 2)
suitcase(0.30, 1.30, 2.02, 0.50, 0.36, 0.17, 'leather')
# a kayak, a sun panel and a rolled awning
for y in (0.35, -1.55):
    rbox(1.30, 0.06, 0.028, 0, y, 2.235, 0.008, 2, 'black')
    [rbox(0.05, 0.05, 0.05, x, y, 2.205, 0.01, 1, 'black') for x in (-0.60, 0.60)]


def kayak(x0, y0, z0, L=3.3, W=0.31, m='kayak'):
    bm = bmesh.new()
    N, S = round(12 + 16 * DET), round(8 + 10 * DET)
    R = []
    for i in range(N + 1):
        t = i / N * 2 - 1
        w = W * max(0.015, (1 - abs(t) ** 2.3)) ** 0.85
        hh = 0.13 + 0.10 * abs(t) ** 3
        ring = []
        for j in range(S):
            a = j / S * 2 * pi
            cx, cz = cos(a), sin(a)
            up = cz > 0
            ring.append(
                bm.verts.new(
                    (
                        x0 + w * (abs(cx) ** 0.8) * (1 if cx > 0 else -1),
                        y0 + t * L / 2,
                        z0
                        + 0.15
                        + 0.10 * abs(t) ** 2.6
                        + (hh * 0.75 * cz**1.0 if up else -0.15 * (abs(cz) ** 0.7) * (1 - 0.55 * abs(t) ** 3)),
                    )
                )
            )
        R.append(ring)
    for i in range(N):
        for j in range(S):
            bm.faces.new((R[i][j], R[i + 1][j], R[i + 1][(j + 1) % S], R[i][(j + 1) % S]))
    bm.faces.new(R[0])
    bm.faces.new(R[-1][::-1])
    make(bm, 'kayak', m)
    q = [(x0 + 0.19 * cos(a), y0 - 0.10 + 0.36 * sin(a), z0 + 0.252) for a in np.linspace(0, 2 * pi, 22)[:-1]]
    tube(q, 0.018, 'black', 8, cyclic=True)
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((a, b, c + 0.003)) for a, b, c in q])
    make(bm, 'hole', 'dark', fix=False)
    slab(
        rounded(
            [(x0 - 0.055, y0 + 0.62), (x0 + 0.055, y0 + 0.62), (x0 + 0.04, y0 + 1.10), (x0 - 0.04, y0 + 1.10)], 0.03
        ),
        lambda x, y: (x, y, z0 + 0.262 + 0.035 * ss(0.5, 1.6, y - y0)),
        (0, 0, -1),
        0.03,
        0.006,
        2,
        'black',
        cut=0.2,
    )
    [strap(x0, y, w, h, z0 - 0.01, 'y', 0.10) for y, w, h in ((0.35, 0.54, 0.285), (-1.55, 0.42, 0.31))]


kayak(-0.30, -0.45, 2.255)
slab(
    rounded([(0.07, -1.85), (0.60, -1.85), (0.60, 0.10), (0.07, 0.10)], 0.015),
    lambda x, y: (x, y, 2.268),
    (0, 0, -1),
    0.03,
    0.006,
    2,
    'chrome',
    cut=0.5,
)
slab(
    [(0.09, -1.83), (0.58, -1.83), (0.58, 0.08), (0.09, 0.08)],
    lambda x, y: (x, y, 2.271),
    (0, 0, -1),
    0.01,
    0.001,
    1,
    'solar',
    cut=0.5,
)
for i in range(1, 9):
    rbox(0.49, 0.004, 0.003, 0.335, -1.83 + i * 0.2122, 2.272, 0, 0, 'steel')
for x in (0.253, 0.417):
    rbox(0.004, 1.91, 0.003, x, -0.875, 2.272, 0, 0, 'steel')
cyl(0.060, 2.5, 'Y', 0.885, -0.55, 1.985, 0.012, 14, 'cream')
[rbox(0.05, 0.05, 0.13, 0.87, y, 1.965, 0.01, 1, 'black') for y in (-1.70, -0.55, 0.60)]
# inside: seats, a bench, a cupboard, curtains
_n = len(PARTS)
rbox(1.60, 4.2, 0.05, 0, -0.15, 0.74, 0.01, 1, 'inside')
rbox(1.50, 3.6, 0.02, 0, -0.40, 1.905, 0.005, 1, 'cream')
rbox(1.56, 0.34, 0.30, 0, 2.05, 1.00, 0.06, 3, 'inside')
seat(-0.40, 1.16, 0.92, 0.50, 'cloth')
seat(0.40, 1.16, 0.92, 0.50, 'cloth')
rbox(1.10, 0.55, 0.42, -0.22, -1.20, 0.96, 0.05, 3, 'blanket')
rbox(1.10, 0.16, 0.60, -0.22, -1.50, 1.36, 0.05, 3, 'blanket', (0.15, 0, 0))
rbox(0.40, 1.9, 0.50, 0.58, -0.75, 1.00, 0.02, 2, 'wood')
rbox(1.5, 0.45, 0.30, 0, -1.95, 0.92, 0.04, 2, 'cloth')
regroup(_n, 'fill')


def curtain(y0, y1, z0, z1, x):
    n = max(8, round(22 * DET))
    bm = bmesh.new()
    V = [
        [bm.verts.new((X(0, z) - x + 0.014 * sin(i * 1.9), lerp(y0, y1, i / n), z)) for z in (z0, (z0 + z1) / 2, z1)]
        for i in range(n + 1)
    ]
    for i in range(n):
        for j in range(2):
            bm.faces.new((V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1]))
    o = make(bm, 'curtain', 'curtain', fix=False)
    o2 = mirror(o)
    for q in (o, o2):
        b = bmesh.new()
        b.from_mesh(q.data)
        d = bmesh.ops.duplicate(b, geom=b.faces[:])['geom']
        bmesh.ops.reverse_faces(b, faces=[e for e in d if isinstance(e, bmesh.types.BMFace)])
        b.to_mesh(q.data)
        b.free()


_n = len(PARTS)
for a, b in ((0.82, 0.56), (-0.12, -0.37), (-0.60, -0.86), (-1.72, -1.97)):
    curtain(a, b, 1.19, 1.82, 0.055)
regroup(_n, 'fill')
roadwheel(0.35, 0.235)
HEAD = {'name': 'camper'}
from cabin import *

if __name__ == '__main__':
    main(
        'camper',
        FA,
        RA,
        WR,
        HEAD,
        [
            ((-3.6, -7.0, 5.0), (0, -0.1, 1.0), 38),
            ((4.8, 5.6, 2.2), (0, 0.1, 1.0), 38),
            ((-6.4, 0.4, 1.6), (0, 0, 1.0), 42),
            ((-0.40, 1.30, 1.64), (-0.40, 3.3, 1.44), 74),
            ((-0.40, 1.30, 1.64), (0.25, 2.4, 1.25), 74),
        ],
    )
