import sys
from cabin import *

random.seed(4)
std_mats()
mat('tent', 0xD8662C, 0.06)
mat('cooler', 0xF1EFE8, 0.45)
FA, RA, WR, AR, AZ = 1.42, -1.36, 0.385, 0.475, 0.405  # axles, wheel and arch
xz = curve(
    [
        (0.34, 0.80),
        (0.44, 0.868),
        (0.58, 0.904),
        (0.80, 0.920),
        (0.98, 0.915),
        (1.06, 0.902),
        (1.10, 0.886),
        (1.118, 0.872),
        (1.76, 0.762),
    ]
)
X = lambda y, z: xz(z) - 0.040 * max(0, (y - 1.15) / 1.0) ** 2 - 0.022 * max(0, (-1.55 - y) / 0.6) ** 2
zc = (0.44, 0.58, 0.80, 0.98, 1.06, 1.10, 1.118)


def side(outline, m='paint', holes=(), t=0.035, bev=0.009, d=0, cut=0.15, seg=3):
    o = slab(outline, lambda y, z: (X(y, z) + d, y, z), (-1, 0, 0), t, bev, seg, m, holes, cut, cuts=((), zc))
    mirror(o)
    return o


def archpts(yc, a0, a1, r=AR, n=16):
    return arc(yc, AZ, r, a0, a1, max(5, round(n * DET)))


sill = 0.455
a_s = math.asin((sill - AZ) / AR)
# front fender
side(
    rounded(
        [(2.085, 0.64), (2.105, 0.99), (2.05, 1.045), (0.815, 1.082), (0.815, sill)], [0.02, 0.05, 0.03, 0.02, 0.02]
    )[:-1]
    + [(0.815, sill)]
    + archpts(FA, pi - a_s, 0.52, n=18)
    if False
    else [(2.085, 0.66), (2.105, 0.985), (2.095, 1.022), (2.06, 1.042), (0.815, 1.080), (0.815, sill)]
    + archpts(FA, pi - a_s, math.asin((0.66 - AZ) / AR), n=18)
)
# front door with its window frame
ap = lambda z: lerp(0.745, 0.335, (z - 1.10) / 0.62)  # the line of the windscreen pillar
fd = rounded(
    [(0.805, sill), (0.805, 1.075), (ap(1.13), 1.13), (ap(1.715), 1.715), (-0.225, 1.715), (-0.225, sill)],
    [0.03, 0.01, 0.02, 0.05, 0.03, 0.03],
)
fw = rounded(
    [(ap(1.165) - 0.075, 1.165), (ap(1.66) - 0.075, 1.66), (-0.175, 1.66), (-0.175, 1.165)], [0.05, 0.06, 0.04, 0.04]
)
side(fd, holes=[fw])
GW = [(fw, 0.022)]
# rear door, cut by the wheel arch
ar = math.acos((-1.03 - RA) / AR)
a2 = math.asin((sill - AZ) / AR)
rd = [(-0.237, sill), (-0.237, 1.690), (-0.262, 1.715), (-1.03, 1.715), (-1.03, AZ + AR * sin(ar))] + archpts(
    RA, ar, a2, n=9
)[1:]
rw = rounded([(-0.287, 1.165), (-0.287, 1.66), (-0.985, 1.66), (-0.985, 1.165)], 0.05)
side(rd, holes=[rw])
GW.append((rw, 0.022))
# quarter panel with the long side window
q = (
    [(-1.042, AZ + AR * sin(math.acos((-1.042 - RA) / AR))), (-1.042, 1.715)]
    + rounded(
        [(-1.042, 1.715), (-2.055, 1.700), (-2.125, 1.10), (-2.150, 0.98), (-2.135, 0.60)], [0, 0.06, 0.03, 0.05, 0.05]
    )[1:-1]
    + [(-2.135, 0.60)]
    + archpts(RA, pi - math.asin((0.60 - AZ) / AR), math.acos((-1.042 - RA) / AR), n=16)[:-1]
)
qw = rounded([(-1.105, 1.165), (-1.105, 1.655), (-1.990, 1.645), (-2.050, 1.165)], [0.05, 0.05, 0.08, 0.08])
side(q, holes=[qw])
GW.append((qw, 0.020))
for w, d in GW:
    g = slab(
        inset(ccw(w), -0.012),
        lambda y, z, d=d: (X(y, z) - d, y, z),
        (-1, 0, 0),
        0.006,
        0.001,
        1,
        'glass',
        cut=0.3,
        group='glass',
    )
    mirror(g)
    r = slab(
        inset(ccw(w), -0.004),
        lambda y, z, d=d: (X(y, z) - 0.010, y, z),
        (-1, 0, 0),
        0.014,
        0.003,
        2,
        'rubber',
        holes=[inset(ccw(w), 0.013)],
        cut=0.3,
    )
    mirror(r)
# a pressed line along the body, and door furniture
for y0, y1 in ((2.06, 0.84), (0.785, -0.205), (-0.257, -1.0), (-1.06, -2.10)):
    o = slab(
        rounded([(y0, 0.872), (y1, 0.872), (y1, 0.902), (y0, 0.902)], 0.012),
        lambda y, z: (X(y, z) + 0.006, y, z),
        (-1, 0, 0),
        0.02,
        0.006,
        3,
        'roof',
        cut=0.3,
    )
    mirror(o)
for y in (-0.115, -0.90):
    o = rbox(0.030, 0.150, 0.026, X(y, 0.965) + 0.022, y, 0.965, 0.010, 3, 'chrome')
    mirror(o)
    o = rbox(0.012, 0.180, 0.056, X(y, 0.965) + 0.001, y, 0.965, 0.005, 2, 'black')
    mirror(o)
for y in (0.790, -0.250):
    for z in (0.62, 1.0):
        o = rbox(0.022, 0.070, 0.050, X(y, z) + 0.010, y, z, 0.007, 2, 'paint')
        mirror(o)
o = cyl(0.040, 0.012, 'X', X(-1.75, 0.99) + 0.003, -1.75, 0.99, 0.003, 20, 'black')


# wheel arch flares and the dark wells behind them
def flare(yc, a0, a1, n=26):
    n = max(9, round(n * DET))
    pr = [(-0.055, -0.004), (-0.052, 0.030), (-0.020, 0.058), (0.016, 0.060), (0.030, 0.046), (0.030, -0.004)]
    P, F = [], []
    for i in range(n + 1):
        a = lerp(a0, a1, i / n)
        y, z = yc + cos(a) * (AR + 0.030), AZ + sin(a) * (AR + 0.030)
        P.append((X(y, max(0.44, z)), y, z))
        F.append((Vector((0, cos(a), sin(a))), Vector((1, 0, 0))))
    o = sweep(P, pr, 'black', frame=lambda i: F[i])
    b = o.modifiers.new('b', 'BEVEL')
    b.width = 0.006
    b.segments = 1
    b.limit_method = 'ANGLE'
    b.angle_limit = 0.5
    bake(o)
    mirror(o)


flare(FA, math.asin((0.62 - AZ) / AR), pi + 0.02)
flare(RA, -0.02, pi - math.asin((0.56 - AZ) / AR))
for yc in (FA, RA):
    bm = bmesh.new()
    n = 22
    A = [
        [
            bm.verts.new((x, yc + cos(a) * (AR - 0.004), AZ + sin(a) * (AR - 0.004)))
            for a in [lerp(-0.3, pi + 0.3, i / n) for i in range(n + 1)]
        ]
        for x in (0.52, 0.885)
    ]
    for i in range(n):
        bm.faces.new((A[0][i], A[0][i + 1], A[1][i + 1], A[1][i]))
    bm.faces.new(A[0])
    o = make(bm, 'well', 'dark', fix=False)
    mirror(o)
# the dark body inside, seen through the gaps
_n = len(PARTS)
rbox(1.70, 1.60, 0.60, 0, 0.02, 0.74, 0.02, 1, 'dark')
rbox(1.02, 4.10, 0.44, 0, 0, 0.70, 0.02, 1, 'dark')
rbox(1.66, 0.60, 0.50, 0, -1.80, 0.82, 0.02, 1, 'dark')
regroup(_n, 'fill')


# hood, with a raised middle and two ribs
def hz(x, y):
    c = abs(x)
    return (
        lerp(1.092, 1.046, (y - 0.86) / 1.2)
        + 0.020 * (1 - (x / 0.82) ** 2)
        + 0.024 * ss(0.46, 0.40, c) * ss(2.10, 1.98, y)
        - 0.010 * ss(0.36, 0.335, c) * ss(0.30, 0.325, c) * ss(1.95, 1.85, y) * ss(0.95, 1.05, y)
        - 0.05 * ss(1.98, 2.10, y) ** 2
    )


hx = lambda y: lerp(0.846, 0.812, ss(0.9, 2.1, y)) - 0.004
slab(
    rounded(
        [
            (-hx(0.862), 0.862),
            (hx(0.862), 0.862),
            (hx(1.5), 1.5),
            (hx(2.085), 2.085),
            (-hx(2.085), 2.085),
            (-hx(1.5), 1.5),
        ],
        [0.03, 0.03, 0, 0.06, 0.06, 0],
    ),
    lambda x, y: (x, y, hz(x, y)),
    (0, 0, -1),
    0.03,
    0.010,
    3,
    'paint',
    cut=0.12,
    cuts=(
        (
            -0.46,
            -0.43,
            -0.40,
            -0.36,
            -0.3475,
            -0.335,
            -0.325,
            -0.3125,
            -0.30,
            0.30,
            0.3125,
            0.325,
            0.335,
            0.3475,
            0.36,
            0.40,
            0.43,
            0.46,
        ),
        (1.98, 2.02, 2.05),
    ),
)
for x in (-0.60, 0.60):
    rbox(0.035, 0.10, 0.030, x, 2.045, 1.055, 0.008, 2, 'black', (-0.25, 0, 0))
# cowl with vents and wipers
slab(
    rounded([(-0.835, 0.715), (0.835, 0.715), (0.842, 0.850), (-0.842, 0.850)], 0.02),
    lambda x, y: (x, y, 1.100 - 0.02 * (y - 0.7) + 0.016 * (1 - (x / 0.84) ** 2)),
    (0, 0, -1),
    0.03,
    0.008,
    3,
    'paint',
    cut=0.2,
)
for i in range(9):
    x = -0.36 + i * 0.09
    rbox(0.055, 0.070, 0.006, x, 0.782, 1.1165, 0.002, 1, 'dark')
for x0, x1 in ((-0.52, -0.02), (0.10, 0.60)):
    tube([(x0, 0.742, 1.128), (lerp(x0, x1, 0.5), 0.722, 1.150), (x1, 0.706, 1.168)], 0.0065, 'black', 6)
    tube([(x0 + 0.02, 0.745, 1.120), (x0, 0.742, 1.128)], 0.012, 'black', 6)
# windscreen, its frame and the rear window
wy = lambda z: lerp(0.742, 0.322, (z - 1.10) / 0.62) + 0.010
wsx = lambda z: lerp(0.815, 0.715, (z - 1.12) / 0.59)
wf = lambda x, z: (x, wy(z) - 0.030 * (x / 0.8) ** 2, z)
wo = [(-wsx(1.118), 1.118), (wsx(1.118), 1.118), (wsx(1.725), 1.725), (-wsx(1.725), 1.725)]
wi = [
    (-wsx(1.175) + 0.055, 1.175),
    (wsx(1.175) - 0.055, 1.175),
    (wsx(1.660) - 0.050, 1.660),
    (-wsx(1.660) + 0.050, 1.660),
]
_n = len(PARTS)
slab(rounded(wo, 0.03), wf, (0, -0.82, -0.57), 0.05, 0.010, 3, 'paint', holes=[rounded(wi, 0.06)], cut=0.16)
slab(
    inset(rounded(wi, 0.06), -0.012),
    lambda x, z: tuple(Vector(wf(x, z)) + Vector((0, -0.82, -0.57)) * 0.016),
    (0, -0.82, -0.57),
    0.006,
    0.001,
    1,
    'glass',
    cut=0.16,
    group='glass',
)
slab(
    inset(rounded(wi, 0.06), -0.006),
    lambda x, z: tuple(Vector(wf(x, z)) + Vector((0, -0.82, -0.57)) * 0.004),
    (0, -0.82, -0.57),
    0.016,
    0.003,
    2,
    'rubber',
    holes=[inset(rounded(wi, 0.06), 0.012)],
    cut=0.3,
)
regroup(_n, 'ws')
by = lambda z: lerp(-2.150, -2.082, (z - 1.10) / 0.60)
bf = lambda x, z: (x, by(z) + 0.020 * (x / 0.8) ** 2, z)
bo = [(-0.808, 1.108), (0.808, 1.108), (0.735, 1.712), (-0.735, 1.712)]
bi = [(-0.655, 1.185), (0.655, 1.185), (0.605, 1.640), (-0.605, 1.640)]
slab(rounded(bo, 0.04), bf, (0, 0.99, -0.11), 0.05, 0.010, 3, 'paint', holes=[rounded(bi, 0.06)], cut=0.16)
slab(
    inset(rounded(bi, 0.06), -0.012),
    lambda x, z: tuple(Vector(bf(x, z)) + Vector((0, 0.016, 0))),
    (0, 1, 0),
    0.006,
    0.001,
    1,
    'glass',
    cut=0.2,
    group='glass',
)
slab(
    inset(rounded(bi, 0.06), -0.006),
    lambda x, z: tuple(Vector(bf(x, z)) + Vector((0, 0.004, 0))),
    (0, 1, 0),
    0.016,
    0.003,
    2,
    'rubber',
    holes=[inset(rounded(bi, 0.06), 0.012)],
    cut=0.3,
)
# roof
rz = lambda x, y: 1.792 + 0.030 * (1 - (x / 0.78) ** 2) - 0.020 * ss(-0.2, 0.36, y) - 0.014 * ss(-1.6, -2.1, y)
slab(
    rounded(
        [(-0.785, -2.125), (0.785, -2.125), (0.785, 0.285), (0.70, 0.365), (-0.70, 0.365), (-0.785, 0.285)],
        [0.11, 0.11, 0.05, 0.05, 0.05, 0.05],
    ),
    lambda x, y: (x, y, rz(x, y)),
    (0, 0, -1),
    0.070,
    0.030,
    5,
    'roof',
    cut=0.16,
)
for x in (-0.36, -0.12, 0.12, 0.36):
    slab(
        rounded([(x - 0.035, -1.9), (x + 0.035, -1.9), (x + 0.035, 0.1), (x - 0.035, 0.1)], 0.03),
        lambda x, y: (x, y, rz(x, y) + 0.007),
        (0, 0, -1),
        0.012,
        0.006,
        2,
        'roof',
        cut=0.3,
    )
# face: grille panel, slats, round lamps
gf = lambda x, z: (x, 2.112 - 0.030 * (x / 0.84) ** 2 - 0.02 * ss(0.98, 1.04, z), z)
slab(
    rounded([(-0.842, 0.655), (0.842, 0.655), (0.842, 1.018), (-0.842, 1.018)], [0.03, 0.03, 0.05, 0.05]),
    gf,
    (0, -1, 0),
    0.05,
    0.012,
    3,
    'paint',
    holes=[rounded([(-0.505, 0.735), (0.505, 0.735), (0.505, 0.945), (-0.505, 0.945)], 0.035)],
    cut=0.14,
)
rbox(1.06, 0.02, 0.26, 0, 2.040, 0.84, 0.004, 1, 'dark')
for i in range(6):
    z = 0.752 + i * 0.0352
    slab(
        rounded([(-0.50, z), (0.50, z), (0.50, z + 0.018), (-0.50, z + 0.018)], 0.004),
        lambda x, z: (x, 2.104 - 0.030 * (x / 0.84) ** 2, z),
        (0, -1, 0),
        0.05,
        0.004,
        2,
        'roof',
        cut=0.25,
    )
for x in (-0.17, 0.17):
    rbox(0.022, 0.05, 0.20, x, 2.075, 0.84, 0.004, 1, 'black')
for s in (-1, 1):
    x = s * 0.668
    lathe(
        [(-0.05, 0.095), (0.012, 0.118), (0.026, 0.124), (0.034, 0.120), (0.034, 0.108), (0.018, 0.098)],
        32,
        'chrome',
        'Y',
        x,
        2.092,
        0.845,
    )
    lathe([(0.018, 0.099), (0.030, 0.080), (0.038, 0.045), (0.041, 0)], 28, 'lens', 'Y', x, 2.092, 0.845)
    lathe(
        [(-0.02, 0.040), (0.012, 0.044), (0.020, 0.040), (0.026, 0.022), (0.028, 0)],
        18,
        'amber',
        'Y',
        s * 0.775,
        2.080,
        0.702,
    )


# bumpers, hooks, plate, exhaust
def bumper(y, s, w=1.80):
    pr = rounded([(-0.075, -0.085), (0.075, -0.085), (0.075, 0.085), (-0.075, 0.085)], 0.024, 3)
    P = []
    F = []
    n = 18
    for i in range(n + 1):
        x = lerp(-w / 2, w / 2, i / n)
        e = max(0, abs(x) - 0.60) / 0.30
        P.append((x, y - s * 0.085 * e**2, 0.505))
        F.append((Vector((0, 1, 0)), Vector((0, 0, 1))))
    sweep(P, pr, 'black', frame=lambda i: F[i])


bumper(2.235, 1)
bumper(-2.245, -1)
for s in (-1, 1):
    tube(
        [(s * 0.46, 2.30, 0.47), (s * 0.46, 2.375, 0.47), (s * 0.46, 2.385, 0.52), (s * 0.46, 2.33, 0.535)],
        0.014,
        'red',
        8,
    )
    cyl(0.072, 0.075, 'Y', s * 0.33, 2.285, 0.640, 0.010, 24, 'black')
    lathe([(0, 0.060), (0.006, 0.045), (0.009, 0)], 20, 'lens', 'Y', s * 0.33, 2.324, 0.640)
    rbox(0.03, 0.03, 0.06, s * 0.33, 2.27, 0.59, 0.005, 1, 'black')
slab(
    rounded([(-0.52, 0.30), (0.52, 0.30), (0.62, 0.42), (-0.62, 0.42)], 0.03),
    lambda x, z: (x, 2.02 + (z - 0.30) * 1.5, z),
    (0, -0.55, 0.83),
    0.012,
    0.004,
    2,
    'steel',
    cut=0.3,
)
tube([(-0.55, -1.6, 0.33), (-0.56, -2.0, 0.33), (-0.58, -2.25, 0.31), (-0.60, -2.36, 0.28)], 0.030, 'steel', 12)
# tail: tailgate, corner lamps, plate, spare wheel carrier
slab(
    rounded([(-0.668, 0.600), (0.668, 0.600), (0.668, 1.092), (-0.668, 1.092)], 0.035),
    lambda x, z: (x, -2.158 - 0.012 * (1 - (x / 0.7) ** 2), z),
    (0, 1, 0),
    0.04,
    0.010,
    3,
    'paint',
    cut=0.15,
)
for s in (-1, 1):
    slab(
        rounded([(s * 0.677, 0.600), (s * 0.838, 0.600), (s * 0.842, 1.092), (s * 0.677, 1.092)], 0.02),
        lambda x, z: (x, -2.150 + 0.03 * max(0, (abs(x) - 0.74) / 0.1) ** 2, z),
        (0, 1, 0),
        0.04,
        0.010,
        3,
        'paint',
        cut=0.15,
    )
    slab(
        rounded([(s * 0.705, 0.700), (s * 0.808, 0.700), (s * 0.808, 0.990), (s * 0.705, 0.990)], 0.02),
        lambda x, z: (x, -2.172, z),
        (0, 1, 0),
        0.030,
        0.008,
        3,
        'black',
        cut=0.3,
    )
    slab(
        rounded([(s * 0.717, 0.800), (s * 0.796, 0.800), (s * 0.796, 0.978), (s * 0.717, 0.978)], 0.014),
        lambda x, z: (x, -2.182, z),
        (0, 1, 0),
        0.02,
        0.008,
        3,
        'tail',
        cut=0.1,
    )
    slab(
        rounded([(s * 0.717, 0.712), (s * 0.796, 0.712), (s * 0.796, 0.752), (s * 0.717, 0.752)], 0.010),
        lambda x, z: (x, -2.181, z),
        (0, 1, 0),
        0.02,
        0.006,
        2,
        'cooler',
        cut=0.1,
    )
    slab(
        rounded([(s * 0.717, 0.757), (s * 0.796, 0.757), (s * 0.796, 0.795), (s * 0.717, 0.795)], 0.010),
        lambda x, z: (x, -2.181, z),
        (0, 1, 0),
        0.02,
        0.006,
        2,
        'amber',
        cut=0.1,
    )
rbox(0.34, 0.012, 0.175, -0.44, -2.182, 0.755, 0.006, 2, 'plate')
rbox(0.30, 0.006, 0.050, -0.44, -2.189, 0.770, 0.002, 1, 'plate2')
rbox(0.16, 0.006, 0.02, -0.44, -2.189, 0.705, 0.002, 1, 'red')
rbox(0.10, 0.024, 0.030, -0.44, -2.182, 0.930, 0.008, 2, 'chrome')
rbox(0.20, 0.10, 0.20, 0.16, -2.215, 0.98, 0.02, 2, 'black')
cyl(0.02, 0.22, 'Z', 0.62, -2.19, 0.98, 0.004, 12, 'black')
# mirrors
for s in (1,):
    tube([(0.905, 0.60, 1.13), (0.985, 0.585, 1.155), (1.02, 0.58, 1.18)], 0.013, 'black', 8)
    o = PARTS[-1]
    mirror(o)
    o = rbox(0.165, 0.075, 0.215, 1.055, 0.585, 1.255, 0.028, 4, 'black', (0, 0, -0.12))
    mirror(o)
    o = rbox(0.135, 0.004, 0.180, 1.049, 0.546, 1.255, 0.001, 1, 'chrome', (0, 0, -0.12))
    mirror(o)
# side steps
tube(
    [
        (0.80, 0.80, 0.40),
        (0.925, 0.74, 0.365),
        (0.93, 0.5, 0.36),
        (0.93, -0.55, 0.36),
        (0.925, -0.76, 0.365),
        (0.80, -0.82, 0.40),
    ],
    0.034,
    'black',
    12,
)
mirror(PARTS[-1])
for y in (0.30, -0.32):
    o = rbox(0.090, 0.30, 0.012, 0.93, y, 0.396, 0.004, 1, 'steel')
    mirror(o)
tube([(0.79, 0.82, 1.10), (0.81, 0.81, 1.40), (0.84, 0.79, 1.95)], 0.0045, 'black', 5)
# rack: rails, legs, slats, wind deflector
RX, RZ = 0.660, 1.925
for s in (-1, 1):
    tube(
        [
            (s * (RX - 0.05), 0.20, RZ),
            (s * RX, 0.12, RZ),
            (s * RX, -0.2, RZ),
            (s * RX, -1.7, RZ),
            (s * RX, -1.95, RZ),
            (s * (RX - 0.05), -2.03, RZ),
        ],
        0.017,
        'black',
        10,
    )
    tube(
        [
            (s * RX, 0.06, RZ + 0.075),
            (s * RX, -0.2, RZ + 0.075),
            (s * RX, -1.7, RZ + 0.075),
            (s * RX, -1.93, RZ + 0.075),
        ],
        0.013,
        'black',
        8,
    )
    for y in (0.0, -0.63, -1.26, -1.88):
        tube([(s * 0.70, y, 1.80), (s * 0.69, y, 1.86), (s * RX, y, RZ + 0.07)], 0.012, 'black', 6)
        rbox(0.05, 0.09, 0.03, s * 0.705, y, 1.80, 0.008, 2, 'black')
for i in range(9):
    rbox(1.30, 0.055, 0.018, 0, 0.10 - i * 0.255, RZ - 0.004, 0.006, 2, 'black')
tube([(-RX + 0.05, 0.20, RZ), (0, 0.22, RZ), (RX - 0.05, 0.20, RZ)], 0.017, 'black', 10)
tube([(-RX + 0.05, -2.03, RZ), (0, -2.05, RZ), (RX - 0.05, -2.03, RZ)], 0.017, 'black', 10)
slab(
    rounded([(-0.60, 1.845), (0.60, 1.845), (0.58, 1.985), (-0.58, 1.985)], 0.03),
    lambda x, z: (x, 0.245 - (z - 1.84) * 0.9 - 0.02 * (x / 0.6) ** 2, z),
    (0, -0.8, 0.4),
    0.012,
    0.004,
    2,
    'black',
    cut=0.3,
)
# ---------- luggage for a long trip ----------
T = RZ + 0.008


def strap(x, y, w, h, z, axis='y', r=0.02, m='strap', bw=0.032):
    """a band around something w wide and h high"""
    p = rounded([(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], r, 2)
    pts = [(x + a, y, z + b) if axis == 'y' else (x, y + a, z + b) for a, b in p]
    pts.append(pts[0])
    n = len(pts)
    d = Vector((0, 1, 0)) if axis == 'y' else Vector((1, 0, 0))
    c = Vector((x, y, z + h / 2))
    sweep(
        pts,
        [(-bw / 2, -0.003), (bw / 2, -0.003), (bw / 2, 0.004), (-bw / 2, 0.004)],
        m,
        frame=lambda i: (d, (Vector(pts[i]) - c - d * (Vector(pts[i]) - c).dot(d)).normalized()),
    )


# cool box
rbox(0.56, 0.40, 0.30, -0.315, -1.70, T + 0.15, 0.030, 4, 'cooler', cut=0.14)
rbox(0.585, 0.425, 0.085, -0.315, -1.70, T + 0.335, 0.026, 4, 'red', cut=0.14)
rbox(0.40, 0.26, 0.012, -0.315, -1.70, T + 0.381, 0.005, 2, 'red')
tube(
    [
        (-0.315 - 0.29, -1.62, T + 0.27),
        (-0.315 - 0.335, -1.62, T + 0.24),
        (-0.315 - 0.335, -1.78, T + 0.24),
        (-0.315 - 0.29, -1.78, T + 0.27),
    ],
    0.010,
    'cooler',
    8,
)
for x in (-0.46, -0.17):
    rbox(0.05, 0.018, 0.07, x, -1.915, T + 0.285, 0.006, 2, 'black')


# two duffels side by side
def duffel(x, y, l, r, m, seed, rot=0):
    bm = bmesh.new()
    N, S = round(6 + 9 * DET), round(8 + 11 * DET)
    R = []
    for i in range(N + 1):
        t = i / N
        e = min(t, 1 - t) * l
        k = sqrt(max(0, 1 - (1 - min(1, e / (r * 0.55))) ** 2)) if e < r * 0.55 else 1
        ring = []
        for j in range(S):
            a = j / S * 2 * pi
            rr = r * max(0.02, k)
            p = Vector((cos(a) * rr * 1.04, (t - 0.5) * l, sin(a) * rr * (0.90 if sin(a) < 0 else 1)))
            w = (
                noise.noise(Vector((p.x * 9, p.y * 7, p.z * 9 + seed * 5))) * 0.012
                + noise.noise(Vector((p.x * 22, p.y * 5, p.z * 22 + seed))) * 0.005
            )
            p += Vector((cos(a), 0, sin(a))) * w
            ring.append(bm.verts.new(p))
        R.append(ring)
    for i in range(N):
        for j in range(S):
            bm.faces.new((R[i][j], R[i + 1][j], R[i + 1][(j + 1) % S], R[i][(j + 1) % S]))
    bm.faces.new(R[0])
    bm.faces.new(R[-1][::-1])
    o = make(bm, 'duffel', m)
    o.matrix_world = Matrix.Translation((x, y, T + r * 0.90)) @ Matrix.Rotation(rot, 4, 'Z')
    bake(o)
    for k in (-0.24, 0.24):
        q = []
        for a in np.linspace(-0.35, pi + 0.35, round(5 + 7 * DET)):
            v = Vector((cos(a) * (r * 1.05 + 0.012), k * l, sin(a) * (r * 1.01 + 0.012) * (0.92 if sin(a) < 0 else 1)))
            v.rotate(Matrix.Rotation(rot, 3, 'Z'))
            q.append(v + Vector((x, y, T + r * 0.90)))
        ax = Vector((0, 1, 0))
        ax.rotate(Matrix.Rotation(rot, 3, 'Z'))
        c = Vector((x, y, T + r * 0.9))
        sweep(
            [tuple(v) for v in q],
            [(-0.018, -0.004), (0.018, -0.004), (0.018, 0.004), (-0.018, 0.004)],
            'strap',
            frame=lambda i: (ax, (q[i] - c - ax * (q[i] - c).dot(ax)).normalized()),
        )


duffel(0.335, -1.58, 0.80, 0.165, 'canvas', 1, 0.03)
duffel(-0.38, -0.98, 0.82, 0.150, 'canvas2', 2, -0.04)
# hard case and a crate
rbox(0.52, 0.74, 0.24, 0.31, -0.70, T + 0.12, 0.035, 4, 'olive', cut=0.16)
rbox(0.535, 0.755, 0.018, 0.31, -0.70, T + 0.155, 0.006, 2, 'olive')
for y in (-0.98, -0.42):
    for x in (0.075, 0.545):
        rbox(0.05, 0.06, 0.25, x, y, T + 0.12, 0.012, 2, 'black')
for y in (-0.86, -0.54):
    strap(0.31, y, 0.545, 0.250, T - 0.002, 'y', 0.035)


# rolled tent and sleeping mats across the front
def roll(y, z, r, l, m, m2, x=0):
    lathe(
        [
            (-l / 2, 0),
            (-l / 2 + 0.004, r * 0.30),
            (-l / 2 - 0.004, r * 0.34),
            (-l / 2 + 0.004, r * 0.62),
            (-l / 2 - 0.004, r * 0.66),
            (-l / 2, r * 0.92),
            (-l / 2 + 0.015, r),
            (l / 2 - 0.015, r),
            (l / 2, r * 0.92),
            (l / 2 + 0.004, r * 0.66),
            (l / 2 - 0.004, r * 0.62),
            (l / 2 + 0.004, r * 0.34),
            (l / 2 - 0.004, r * 0.30),
            (l / 2, 0),
        ],
        26,
        m,
        'X',
        x,
        y,
        z,
    )
    for k in (-0.28, 0.28):
        lathe(
            [
                (k * l - 0.020, r + 0.001),
                (k * l - 0.018, r + 0.006),
                (k * l + 0.018, r + 0.006),
                (k * l + 0.020, r + 0.001),
            ],
            26,
            m2,
            'X',
            x,
            y,
            z,
        )


roll(-0.115, T + 0.115, 0.115, 1.16, 'tent', 'strap')
roll(0.085, T + 0.085, 0.085, 1.06, 'cream', 'leather', 0.02)
roll(-0.015, T + 0.262, 0.080, 0.98, 'blanket', 'leather', -0.03)
soft(0.40, 0.34, 0.17, -0.36, -0.42, T + 0.085, 'wood', 0.1, 3, 0.3, 0.006, 5)
strap(-0.36, -0.42, 0.42, 0.175, T, 'y', 0.04)
for y in (-1.70,):
    strap(-0.315, y - 0.10, 0.60, 0.386, T - 0.004, 'y', 0.02)
    strap(-0.315, y + 0.10, 0.60, 0.386, T - 0.004, 'y', 0.02)
# ---------- inside ----------
_n = len(PARTS)
rbox(1.56, 2.72, 0.05, 0, -0.62, 0.70, 0.01, 1, 'inside')
rbox(1.58, 0.34, 0.28, 0, 0.60, 0.955, 0.05, 3, 'inside')
rbox(1.60, 0.05, 0.30, 0, -2.08, 0.90, 0.01, 1, 'inside')
rbox(1.50, 2.2, 0.02, 0, -0.90, 1.722, 0.005, 1, 'cream')


def seat(x, y, w=0.50):
    rbox(w, 0.50, 0.16, x, y, 0.84, 0.05, 4, 'leather')
    rbox(w * 0.94, 0.15, 0.60, x, y - 0.27, 1.18, 0.055, 4, 'leather', (0.20, 0, 0))
    rbox(w * 0.50, 0.09, 0.17, x, y - 0.385, 1.555, 0.035, 4, 'leather', (0.12, 0, 0))


seat(-0.38, -0.10)
seat(0.38, -0.10)
rbox(1.34, 0.48, 0.16, 0, -0.98, 0.84, 0.05, 4, 'leather')
rbox(1.34, 0.15, 0.56, 0, -1.26, 1.16, 0.055, 4, 'leather', (0.20, 0, 0))
for x in (-0.44, 0.44):
    rbox(0.24, 0.09, 0.16, x, -1.365, 1.51, 0.035, 4, 'leather', (0.12, 0, 0))
o = lathe([(-0.017, 0.185), (0, 0.202), (0.017, 0.185), (0, 0.168), (-0.017, 0.185)], 28, 'black', 'Y', 0, 0, 0)
o.matrix_world = Matrix.Translation((-0.38, 0.31, 1.17)) @ Matrix.Rotation(0.45, 4, 'X')
bake(o)
soft(0.7, 0.4, 0.34, 0.28, -1.72, 0.90, 'blanket', 0.2, 3, 0.3, 0.008, 7)
soft(0.5, 0.4, 0.30, -0.36, -1.74, 0.88, 'canvas2', -0.1, 3, 0.3, 0.008, 8)
regroup(_n, 'fill')


# ---------- one wheel, centred on its hub ----------
def wheel(r, w, G='wheel'):
    k = r / 0.385
    lathe(
        [
            (-w * 0.36, r * 0.60),
            (-w * 0.50, r * 0.66),
            (-w * 0.53, r * 0.78),
            (-w * 0.51, r * 0.89),
            (-w * 0.44, r * 0.945),
            (-w * 0.30, r * 0.955),
            (0, r * 0.957),
            (w * 0.30, r * 0.955),
            (w * 0.44, r * 0.945),
            (w * 0.51, r * 0.89),
            (w * 0.53, r * 0.78),
            (w * 0.50, r * 0.66),
            (w * 0.36, r * 0.60),
        ],
        44,
        'rubber',
        'X',
        group=G,
    )
    n = 22
    for i in range(n):
        for row, (x0, x1, da, l) in enumerate(
            [(-0.545, -0.27, 0, 0.60), (-0.225, -0.035, 0.5, 0.66), (0.035, 0.225, 0, 0.66), (0.27, 0.545, 0.5, 0.60)]
        ):
            a = (i + da) / n * 2 * pi
            wd = (x1 - x0) * w
            d = 2 * pi * r / n * l
            h = 0.055 * r / 0.385
            o = rbox(wd, d, h, 0, 0, 0, 0.006, 0, 'rubber', group=G, taper=(0.9, 0.86))
            edge = row in (0, 3)
            c = (
                Matrix.Rotation(a, 4, 'X')
                @ Matrix.Translation(((x0 + x1) / 2 * w, 0, r * (0.952 if not edge else 0.945) + 0.004))
                @ (Matrix.Rotation((-0.16 if row == 0 else 0.16) if edge else 0, 4, 'Y'))
                @ Matrix.Rotation(0.16 if row in (0, 2) else -0.16, 4, 'Z')
            )
            o.data.transform(c)
    for s in (1,):
        q = s
        lathe(
            [
                (q * w * 0.30, r * 0.60),
                (q * w * 0.46, r * 0.635),
                (q * w * 0.49, r * 0.625),
                (q * w * 0.46, r * 0.595),
                (q * w * 0.20, r * 0.555),
                (q * w * 0.14, r * 0.50),
                (q * w * 0.20, r * 0.36),
                (q * w * 0.28, r * 0.26),
                (q * w * 0.30, r * 0.20),
                (q * w * 0.30, 0),
            ],
            44,
            'rim',
            'X',
            group=G,
        )
        for i in range(8):
            a = i / 8 * 2 * pi
            o = cyl(0.026 * k, 0.02, 'X', 0, 0, 0, 0, 12, 'dark', G)
            o.data.transform(
                Matrix.Translation((q * w * 0.178, cos(a) * r * 0.44, sin(a) * r * 0.44))
                @ Matrix.Diagonal((1, 1.0, 1.0, 1))
            )
        lathe(
            [
                (q * w * 0.30, r * 0.175),
                (q * w * 0.42, r * 0.165),
                (q * w * 0.46, r * 0.14),
                (q * w * 0.48, r * 0.06),
                (q * w * 0.48, 0),
            ],
            24,
            'chrome',
            'X',
            group=G,
        )
        for i in range(6):
            a = i / 6 * 2 * pi + 0.3
            cyl(0.012 * k, 0.03, 'X', q * w * 0.32, cos(a) * r * 0.235, sin(a) * r * 0.235, 0.003, 6, 'chrome', G)
    lathe([(-w * 0.36, r * 0.60), (-w * 0.10, r * 0.58), (-w * 0.10, 0)], 30, 'dark', 'X', group=G)


wheel(0.385, 0.27)
import copy

# the spare is the same wheel, turned to face back
sp = [o for o in PARTS if o['g'] == 'wheel']
for o in sp:
    me = o.data.copy()
    me.transform(
        Matrix.Translation((0.16, -2.375, 0.985))
        @ Matrix.Rotation(-pi / 2, 4, 'Z')
        @ Matrix.Diagonal((0.94, 0.97, 0.97, 1))
    )
    n = bpy.data.objects.new('spare', me)
    SC.collection.objects.link(n)
    n['g'] = 'body'
    PARTS.append(n)
HEAD = {'name': 'wagon'}
if __name__ == '__main__':
    main(
        'wagon',
        FA,
        RA,
        WR,
        HEAD,
        [
            ((-3.4, -6.6, 5.2), (0, -0.1, 0.9), 38),
            ((4.6, 5.2, 2.0), (0, 0.2, 0.85), 36),
            ((-0.38, 0.03, 1.455), (-0.38, 2, 1.28), 74),
            ((-0.38, 0.03, 1.455), (0.25, 1.2, 1.15), 74),
        ],
    )
