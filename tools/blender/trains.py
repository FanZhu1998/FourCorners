"""Trains, built like the cars: real panels, round edges, baked shade. usage: trains.py steam|liner|freight [preview]
x right, y forward, z up from the top of the rail. Glow kinds: 5 paint taken from the big painted sheet (sides), 6 plain steel with flutes, 7 window glass, 8 lamp that only lights at night, 9 the car's own colour
"""

import sys
import os

os.environ.setdefault('DET', '.6')
from kit import *

random.seed(9)
G = 'body'
WHICH = sys.argv[1]
CARS = []
for n, c, s, m, g in [
    ('black', 0x1C1D20, 0.45, 0, 0),
    ('boiler', 0x23272B, 0.62, 0, 0),
    ('smoke', 0x4A4D50, 0.25, 0, 0),
    ('iron', 0x33312F, 0.15, 0, 0),
    ('dark', 0x0D0D0E, 0.02, 0, 0),
    ('tire', 0xD8D4C8, 0.3, 0, 0),
    ('rod', 0xB9BCC0, 0.75, 1, 0),
    ('steel', 0x8D9298, 0.6, 1, 0),
    ('brass', 0xD9A441, 0.85, 1, 0),
    ('red', 0xA8281C, 0.5, 0, 0),
    ('tuscan', 0x74251E, 0.45, 0, 0),
    ('tuscanD', 0x4D1A16, 0.4, 0, 0),
    ('cream', 0xE9DCC0, 0.3, 0, 0),
    ('canvas', 0xA7A294, 0.06, 0, 0),
    ('coal', 0x131315, 0.35, 0, 0),
    ('wood', 0x8D6A45, 0.1, 0, 0),
    ('side', 0xFFFFFF, 0.5, 0, 5),
    ('flute', 0xC4C9CC, 0.82, 1, 6),
    ('bright', 0xCFD3D6, 0.85, 1, 0),
    ('window', 0x101518, 1, 0, 7),
    ('lamp', 0xFFF0CC, 0.9, 0, 4),
    ('glowr', 0xFF3A20, 0.8, 0, 8),
    ('glowo', 0xFF8A2A, 0.4, 0, 8),
    ('glowg', 0x3AFF8A, 0.8, 0, 8),
    ('teal', 0x1D6672, 0.6, 0, 0),
    ('orange', 0xE0702C, 0.55, 0, 0),
    ('sand', 0xE4CFA2, 0.4, 0, 0),
    ('grey', 0x85888A, 0.3, 0, 0),
    ('gun', 0x3B3E41, 0.25, 0, 0),
    ('rust', 0x7A4A32, 0.1, 0, 0),
    ('box', 0xFFFFFF, 0.25, 0, 9),
    ('hopper', 0xFFFFFF, 0.3, 0, 9),
    ('tankw', 0xE6E3DA, 0.5, 0, 0),
    ('yellow', 0xE2B13A, 0.4, 0, 0),
    ('deck', 0x6D7276, 0.2, 0, 0),
]:
    mat(n, c, s, m, g)


def B(sx, sy, sz, x=0, y=0, z=0, m='black', bev=0, seg=1, rot=(0, 0, 0), cut=0, taper=None):
    return rbox(sx, sy, sz, x, y, z, bev, seg if bev else 0, m, rot, G, cut, taper)


def C(r, h, ax='Z', x=0, y=0, z=0, m='black', seg=14, bev=0, r2=None):
    return cyl(r, h, ax, x, y, z, bev, seg, m, G, r2)


def L(prof, m, ax='Z', x=0, y=0, z=0, seg=16):
    return lathe(prof, seg, m, ax, x, y, z, G)


def T(pts, r=0.022, m='black', n=5):
    return tube(pts, r, m, n, G, 4, False, False, True)


def both(f):
    for s in (1, -1):
        f(s)


def prism(prof, y0, y1, ms, step=1.7, cap=None, closed=True, taper=None):
    """a cross-section (x, z) run along the car; ms names the material of each side of it"""
    n = len(prof)
    N = max(1, round((y1 - y0) / step))
    segs = n if closed else n - 1
    ms = ms if isinstance(ms, (list, tuple)) else [ms] * segs
    for m in dict.fromkeys(ms):
        bm = bmesh.new()
        R = [[bm.verts.new((p[0], lerp(y0, y1, k / N), p[1])) for p in prof] for k in range(N + 1)]
        for k in range(N):
            for j in range(segs):
                if ms[j] == m:
                    a, b = j, (j + 1) % n
                    bm.faces.new((R[k][a], R[k + 1][a], R[k + 1][b], R[k][b]))
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        make(bm, 'prism', m, G, fix=False)
    if cap:
        for y, s in ((y0, -1), (y1, 1)):
            bm = bmesh.new()
            vs = [bm.verts.new((p[0], y, p[1])) for p in prof]
            f = bm.faces.new(vs)
            bm.normal_update()
            if f.normal.y * s < 0:
                bmesh.ops.reverse_faces(bm, faces=bm.faces)
            bmesh.ops.triangulate(bm, faces=bm.faces)
            make(bm, 'cap', cap, G, fix=False)


def quad(ps, m):
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in ps])
    return make(bm, 'quad', m, G, fix=False)


def wheel(r, x, y, seg=16):
    s = 1 if x > 0 else -1
    L(
        [
            (a * s, b)
            for a, b in [
                (-0.075, 0),
                (-0.075, r + 0.03),
                (-0.045, r + 0.03),
                (-0.040, r),
                (0.060, r - 0.012),
                (0.060, r * 0.82),
                (0.028, r * 0.74),
                (0.028, r * 0.38),
                (0.075, r * 0.30),
                (0.075, 0),
            ]
        ],
        'steel' if WHICH == 'liner' else 'iron',
        'X',
        x,
        y,
        r,
        seg,
    )


def coupler(y, s, z=0.86):
    B(0.22, 0.5, 0.24, 0, y - s * 0.12, z, 'iron', 0.03)
    B(0.34, 0.26, 0.34, 0, y + s * 0.14, z, 'iron', 0.05)


def ladder(x, y, z0, z1, w=0.4, ax='y', m='black', n=None):
    n = n or max(2, round((z1 - z0) / 0.34))
    d = (lambda t: (x, y + t, 0)) if ax == 'y' else (lambda t: (x + t, y, 0))
    for t in (-w / 2, w / 2):
        p = d(t)
        B(0.035, 0.035, z1 - z0, p[0], p[1], (z0 + z1) / 2, m)
    for i in range(n):
        z = lerp(z0 + 0.1, z1 - 0.08, i / (n - 1))
        p = d(0)
        B(w if ax == 'x' else 0.03, 0.03 if ax == 'x' else w, 0.03, p[0], p[1], z, m)


def car(name, fn, **info):
    global G
    G = name
    n = len(PARTS)
    fn()
    CARS.append((name, PARTS[n:], info))


# ---------- bogies ----------
def truck_pass():
    r, a = 0.46, 1.25
    for y in (a, -a):
        both(lambda s: wheel(r, s * 0.72, y))
        C(0.075, 1.9, 'X', 0, y, r, 'iron', 8)

    def side(s):
        B(0.12, 3.3, 0.17, s * 1.03, 0, 0.74, 'gun', 0.03)
        B(0.09, 2.1, 0.12, s * 1.05, 0, 0.40, 'gun', 0.02)
        for y in (a, -a):
            B(0.2, 0.3, 0.34, s * 1.04, y, 0.52, 'gun', 0.04)
            C(0.10, 0.06, 'X', s * 1.16, y, 0.52, 'steel', 10)
        for y in (0.42, -0.42):
            C(0.11, 0.30, 'Z', s * 1.04, y, 0.58, 'iron', 8)
        B(0.10, 0.20, 0.5, s * 1.03, 1.55, 0.5, 'gun', 0.02)
        B(0.10, 0.20, 0.5, s * 1.03, -1.55, 0.5, 'gun', 0.02)

    both(side)
    B(2.1, 0.5, 0.26, 0, 0, 0.70, 'gun', 0.04)


def truck_freight():
    r, a = 0.44, 0.9
    for y in (a, -a):
        both(lambda s: wheel(r, s * 0.72, y, 14))
        C(0.075, 1.9, 'X', 0, y, r, 'iron', 8)

    def side(s):
        o = [
            (-1.22, 0.36),
            (-1.22, 0.60),
            (-0.62, 0.70),
            (-0.40, 0.82),
            (0.40, 0.82),
            (0.62, 0.70),
            (1.22, 0.60),
            (1.22, 0.36),
            (0.98, 0.32),
            (0.52, 0.20),
            (-0.52, 0.20),
            (-0.98, 0.32),
        ]
        slab(
            rounded(o, 0.04, 2),
            lambda y, z: (s * 1.06, y, z),
            (-s, 0, 0),
            0.13,
            0.02,
            1,
            'iron',
            [[(-0.30, 0.32), (-0.30, 0.68), (0.30, 0.68), (0.30, 0.32)]],
            0,
            G,
        )
        for y in (-0.17, 0, 0.17):
            C(0.075, 0.36, 'Z', s * 1.0, y, 0.50, 'gun', 7)
        for y in (a, -a):
            C(0.12, 0.07, 'X', s * 1.09, y, r, 'gun', 10)

    both(side)
    B(2.0, 0.42, 0.24, 0, 0, 0.70, 'iron', 0.03)


def truck_six():
    r, a = 0.51, 1.82
    for y in (a, 0, -a):
        both(lambda s: wheel(r, s * 0.72, y))
        C(0.085, 1.9, 'X', 0, y, r, 'iron', 8)

    def side(s):
        o = [
            (-2.55, 0.62),
            (-2.55, 0.88),
            (-1.3, 0.98),
            (1.3, 0.98),
            (2.55, 0.88),
            (2.55, 0.62),
            (2.2, 0.60),
            (1.45, 0.56),
            (0.95, 0.44),
            (-0.95, 0.44),
            (-1.45, 0.56),
            (-2.2, 0.60),
        ]
        slab(rounded(o, 0.05, 2), lambda y, z: (s * 1.08, y, z), (-s, 0, 0), 0.15, 0.025, 1, 'gun', (), 0, G)
        for y in (a, 0, -a):
            B(0.22, 0.40, 0.40, s * 1.08, y, r, 'gun', 0.05)
            C(0.13, 0.06, 'X', s * 1.21, y, r, 'steel', 10)
        for y in (1.25, 0.57, -0.57, -1.25):
            C(0.11, 0.34, 'Z', s * 1.12, y, 0.62, 'iron', 8)
        T([(s * 1.2, 2.3, 0.80), (s * 1.2, -2.3, 0.80)], 0.03, 'gun', 4)

    both(side)
    B(2.1, 3.6, 0.3, 0, 0, 0.80, 'gun', 0.04)


# ---------- the steam engine: a small-wheeled mountain engine, 2-8-2 ----------
DRV = [1.95, 0.55, -0.85, -2.25]
RW = 0.64


def steam_loco():
    B(0.95, 9.3, 0.34, 0, -0.1, 0.96, 'black', 0.03, cut=2.4)
    B(1.15, 1.2, 0.5, 0, 3.55, 0.95, 'black', 0.04)
    # boiler: smokebox, tapering barrel, firebox
    L([(4.28, 0), (4.28, 0.62), (4.22, 0.72), (4.16, 0.80), (4.10, 0.845), (2.75, 0.845)], 'smoke', 'Y', 0, 0, 2.42, 26)
    L(
        [
            (2.75, 0.87),
            (2.70, 0.885),
            (2.62, 0.885),
            (2.60, 0.865),
            (1.2, 0.885),
            (1.18, 0.905),
            (1.10, 0.905),
            (1.08, 0.885),
            (-0.3, 0.925),
            (-0.32, 0.945),
            (-0.40, 0.945),
            (-0.42, 0.925),
            (-1.45, 0.955),
            (-3.35, 0.965),
            (-3.35, 0),
        ],
        'boiler',
        'Y',
        0,
        0,
        2.42,
        26,
    )
    prism(
        rounded([(-1.0, 2.35), (-1.06, 1.15), (1.06, 1.15), (1.0, 2.35)], 0.06, 2), -3.35, -1.35, 'boiler', cap='boiler'
    )
    # front: door with straps, lamp, number plate, bell
    L([(4.30, 0), (4.40, 0), (4.40, 0.10), (4.36, 0.30), (4.29, 0.52), (4.26, 0.60)], 'smoke', 'Y', 0, 0, 2.42, 22)
    [B(0.05, 0.06, 0.62, x, 4.36, 2.42, 'smoke') for x in (-0.12, 0.12)]
    C(0.05, 0.12, 'Y', 0, 4.44, 2.42, 'steel', 8)
    L([(4.30, 0.60), (4.33, 0.64), (4.30, 0.68)], 'steel', 'Y', 0, 0, 2.42, 24)
    B(0.36, 0.30, 0.07, 0, 4.20, 3.27, 'black')
    L(
        [(-0.20, 0), (-0.20, 0.17), (-0.16, 0.20), (0.16, 0.20), (0.19, 0.215), (0.21, 0.20), (0.16, 0.17)],
        'black',
        'Y',
        0,
        4.18,
        3.52,
        16,
    )
    C(0.165, 0.02, 'Y', 0, 4.355, 3.52, 'lamp', 16)
    B(0.46, 0.03, 0.24, 0, 4.42, 2.98, 'red', 0.01)
    both(
        lambda s: (
            C(0.075, 0.16, 'Z', s * 0.62, 3.95, 3.18, 'black', 8),
            C(0.05, 0.02, 'Y', s * 0.62, 4.03, 3.18, 'glowg', 8),
        )
    )
    # stack, domes, bell, whistle, safety valves
    L(
        [
            (3.12, 0.42),
            (3.24, 0.30),
            (3.34, 0.245),
            (3.95, 0.265),
            (4.02, 0.32),
            (4.08, 0.33),
            (4.10, 0.29),
            (4.02, 0.23),
            (3.6, 0.21),
        ],
        'smoke',
        'Z',
        0,
        3.35,
        0,
        20,
    )
    for y, r, h in ((1.75, 0.43, 0.74), (0.15, 0.46, 0.80)):
        L(
            [
                (3.16, r + 0.16),
                (3.25, r + 0.04),
                (3.34, r),
                (3.16 + h * 0.72, r),
                (3.16 + h * 0.92, r * 0.78),
                (3.16 + h, r * 0.36),
                (3.16 + h + 0.01, 0),
            ],
            'boiler',
            'Z',
            0,
            y,
            0,
            20,
        )
    both(lambda s: B(0.05, 0.07, 0.52, s * 0.20, 2.62, 3.52, 'black'))
    L([(3.44, 0.20), (3.47, 0.20), (3.54, 0.15), (3.66, 0.125), (3.72, 0.06), (3.74, 0)], 'brass', 'Z', 0, 2.62, 0, 14)
    C(0.03, 0.48, 'X', 0, 2.62, 3.76, 'black', 6)
    [C(0.05, 0.26, 'Z', x, -0.75, 3.50, 'brass', 8) for x in (-0.12, 0.12)]
    C(0.045, 0.34, 'Z', 0.30, -0.45, 3.52, 'brass', 8)

    # running boards with air tanks under them, pipes and rails
    def side(s):
        B(0.52, 5.9, 0.05, s * 1.13, 0.05, 1.83, 'black', 0, cut=1.6)
        B(0.03, 5.9, 0.11, s * 1.39, 0.05, 1.80, 'cream')
        B(0.44, 1.0, 0.05, s * 1.13, 3.52, 1.50, 'black', 0, rot=(-0.72, 0, 0))
        C(0.21, 2.3, 'Y', s * 1.12, -0.35, 1.55, 'black', 14, 0.04)
        T([(s * 0.74, 3.9, 3.02), (s * 0.92, 2.6, 2.96), (s * 0.98, -2.9, 3.0)], 0.022, 'rod', 5)
        [B(0.05, 0.05, 0.05, s * (0.80 + 0.03 * i), 3.3 - i * 1.55, 2.98, 'rod') for i in range(4)]
        # cylinder, valve chest, guides
        L(
            [(-0.60, 0), (-0.60, 0.36), (-0.54, 0.41), (0.54, 0.41), (0.60, 0.36), (0.60, 0)],
            'boiler',
            'Y',
            s * 1.16,
            3.42,
            0.84,
            18,
        )
        L(
            [(-0.66, 0), (-0.66, 0.20), (-0.60, 0.24), (0.60, 0.24), (0.66, 0.20), (0.66, 0)],
            'boiler',
            'Y',
            s * 1.10,
            3.42,
            1.38,
            14,
        )
        B(0.36, 1.1, 0.5, s * 0.98, 3.42, 1.15, 'boiler', 0.05)
        C(0.13, 0.05, 'Y', s * 1.16, 4.04, 0.84, 'steel', 12)
        B(0.12, 1.35, 0.10, s * 1.16, 2.20, 1.05, 'rod', 0.01)
        B(0.12, 1.35, 0.08, s * 1.16, 2.20, 0.66, 'rod', 0.01)
        B(0.24, 0.10, 0.95, s * 1.08, 1.52, 1.22, 'black', 0.02)
        C(0.035, 1.2, 'Y', s * 1.16, 2.4, 0.84, 'rod', 8)
        T([(s * 0.86, 3.0, 2.0), (s * 1.02, 2.2, 2.2), (s * 1.03, -1.6, 2.2)], 0.035, 'black', 5)
        T([(s * 0.98, -1.0, 2.62), (s * 1.0, -1.0, 1.95), (s * 1.02, 0.2, 1.9)], 0.03, 'black', 5)
        B(0.10, 1.7, 0.12, s * 1.02, 0.1, 1.70, 'black')
        # brake hangers and springs between the drivers
        [B(0.07, 0.16, 0.5, s * 0.52, (a + b) / 2, 0.62, 'iron') for a, b in zip(DRV, DRV[1:])]
        [B(0.10, 0.75, 0.10, s * 0.55, y, 1.28, 'iron') for y in DRV]
        # steps up to the cab and at the front
        B(0.36, 0.30, 0.04, s * 1.15, -4.72, 0.62, 'black')
        B(0.36, 0.30, 0.04, s * 1.15, -4.72, 1.0, 'black')
        B(0.03, 0.30, 1.0, s * 1.33, -4.72, 1.1, 'black')
        T([(s * 1.30, -4.93, 1.4), (s * 1.30, -4.93, 3.0)], 0.02, 'rod', 5)

    both(side)
    # air pumps on the left, a lubricator on the right
    [
        L(
            [
                (-0.42, 0),
                (-0.42, 0.13),
                (-0.38, 0.17),
                (-0.05, 0.17),
                (-0.03, 0.10),
                (0.03, 0.10),
                (0.05, 0.15),
                (0.38, 0.15),
                (0.42, 0.11),
                (0.42, 0),
            ],
            'smoke',
            'Z',
            -1.12,
            y,
            2.36,
            12,
        )
        for y in (2.35, 1.95)
    ]
    B(0.3, 0.4, 0.3, 1.08, 2.1, 2.05, 'black', 0.03)
    # pilot
    B(2.35, 0.30, 0.36, 0, 4.72, 0.98, 'black', 0.03)
    B(2.35, 1.1, 0.05, 0, 4.25, 1.19, 'black')
    coupler(5.02, 1, 0.92)
    for i in range(9):
        x = (i - 4) * 0.27
        T([(x, 4.86, 0.84), (x * 0.60, 5.42 - abs(i - 4) * 0.085, 0.16)], 0.034, 'black', 4)
    B(1.36, 0.10, 0.07, 0, 5.12, 0.17, 'black')
    both(lambda s: T([(s * 0.95, 4.80, 1.16), (s * 0.95, 4.80, 1.75), (s * 0.55, 4.36, 2.0)], 0.02, 'rod', 5))
    [T([(s * 0.42, 4.70, 1.2), (s * 0.30, 4.28, 2.05)], 0.03, 'black', 5) for s in (1, -1)]
    # little wheels
    both(lambda s: (wheel(0.36, s * 0.72, 4.02, 14), wheel(0.46, s * 0.72, -3.72, 14)))
    B(1.7, 1.5, 0.12, 0, -3.7, 0.80, 'black')
    both(lambda s: B(0.08, 1.5, 0.24, s * 1.0, -3.72, 0.66, 'black', 0.02))
    # cab
    W = 1.34
    roof = (
        [(W + 0.16, 3.62), (W + 0.13, 3.70)]
        + [(x, 3.70 + 0.42 * (1 - (x / (W + 0.13)) ** 2)) for x in (0.95, 0.5, 0, -0.5, -0.95)]
        + [(-W - 0.13, 3.70), (-W - 0.16, 3.62)]
    )
    prism(roof + [(x, z - 0.05) for x, z in roof[::-1]], -5.15, -3.02, 'red' if 0 else 'black', cap='black')

    def cabside(s):
        win = [
            [(-4.02, 2.55), (-4.02, 3.32), (-3.42, 3.32), (-3.42, 2.55)],
            [(-4.72, 2.55), (-4.72, 3.32), (-4.12, 3.32), (-4.12, 2.55)],
        ]
        slab(
            [(-4.86, 1.72), (-4.86, 3.68), (-3.14, 3.68), (-3.14, 1.72)],
            lambda y, z: (s * W, y, z),
            (-s, 0, 0),
            0.05,
            0.01,
            1,
            'black',
            win,
            0.8,
            G,
            cuts=((), (2.5,)),
        )
        [
            quad(
                [
                    (s * (W - 0.02), a, 2.55),
                    (s * (W - 0.02), b, 2.55),
                    (s * (W - 0.02), b, 3.32),
                    (s * (W - 0.02), a, 3.32),
                ][::s],
                'window',
            )
            for a, b in ((-4.02, -3.42), (-4.72, -4.12))
        ]
        [B(0.05, 0.05, 0.80, s * (W + 0.015), y, 2.94, 'red') for y in (-4.72, -4.12, -4.02, -3.42)]
        [B(0.05, 0.65, 0.05, s * (W + 0.015), y, z, 'red') for y in (-3.72, -4.42) for z in (2.55, 3.33)]
        B(0.16, 1.45, 0.06, s * (W + 0.06), -4.05, 2.47, 'wood')
        quad(
            [
                (s * (W + 0.012), -4.62, 1.80),
                (s * (W + 0.012), -3.36, 1.80),
                (s * (W + 0.012), -3.36, 2.42),
                (s * (W + 0.012), -4.62, 2.42),
            ][::s],
            'side',
        )

    both(cabside)
    B(2.6, 0.05, 1.95, 0, -3.16, 2.70, 'black', cut=0.7)
    both(lambda s: B(0.56, 0.02, 0.55, s * 0.92, -3.125, 3.06, 'window'))
    B(2.5, 1.9, 0.10, 0, -4.0, 1.74, 'black')
    B(1.5, 0.3, 1.0, 0, -3.5, 2.3, 'iron', 0.05)
    B(0.5, 0.02, 0.36, 0, -3.66, 2.1, 'glowo')
    B(1.0, 1.1, 0.02, 0, -3.0, 0.70, 'glowo')


def driver():
    # one driving wheel: tyre, spokes, balance weight. It turns about its own middle
    r = RW
    L(
        [
            (-0.075, r * 0.84),
            (-0.075, r + 0.032),
            (-0.045, r + 0.032),
            (-0.040, r),
            (0.062, r - 0.012),
            (0.066, r * 0.97),
        ],
        'iron',
        'X',
        0,
        0,
        0,
        28,
    )
    L([(0.066, r * 0.97), (0.070, r * 0.955), (0.070, r * 0.875), (0.058, r * 0.86)], 'tire', 'X', 0, 0, 0, 28)
    L([(0.058, r * 0.86), (0.0, r * 0.82), (-0.05, r * 0.84)], 'black', 'X', 0, 0, 0, 24)
    for i in range(12):
        a = i / 12 * 2 * pi + 0.13
        B(0.055, 0.058, r * 0.72, 0.02, cos(a) * r * 0.5, sin(a) * r * 0.5, 'black', rot=(a - pi / 2, 0, 0))
    L([(-0.05, 0.15), (0.085, 0.15), (0.10, 0.12), (0.10, 0)], 'black', 'X', 0, 0, 0, 14)
    n = 9
    pts = [(cos(a) * r * 0.84, sin(a) * r * 0.84) for a in [lerp(pi * 0.70, pi * 1.30, i / n) for i in range(n + 1)]]
    slab(pts[::-1], lambda y, z: (0.065, y, z), (-1, 0, 0), 0.08, 0.01, 1, 'black', (), 0, G)
    C(0.085, 0.20, 'X', 0.13, 0.30, 0, 'rod', 12)


def siderod():
    # joins all four crank pins; moves in a circle without turning
    B(0.05, DRV[0] - DRV[3], 0.11, 0.19, (DRV[0] + DRV[3]) / 2, 0, 'rod', 0.012, 1, cut=1.4)
    [C(0.115, 0.075, 'X', 0.19, y, 0, 'rod', 12) for y in DRV]
    [C(0.05, 0.09, 'X', 0.19, y, 0, 'brass', 8) for y in DRV]


def mainrod():
    # from the third axle's pin (at 0) to the crosshead 3.05 metres ahead
    B(0.055, 3.05, 0.12, 0.28, 1.525, 0, 'rod', 0.012, 1, cut=1.6)
    C(0.13, 0.085, 'X', 0.28, 0, 0, 'rod', 12)
    C(0.10, 0.085, 'X', 0.28, 3.05, 0, 'rod', 12)
    C(0.05, 0.11, 'X', 0.28, 0, 0, 'brass', 8)


def crosshead():
    B(0.16, 0.36, 0.34, 0.0, 0, 0, 'rod', 0.03)
    B(0.05, 0.20, 0.62, 0.14, 0.05, 0.18, 'rod', 0.01)


def tender():
    W, E = 1.24, 0.16
    prof = rounded([(-W, 1.12), (W, 1.12), (W, 2.98), (-W, 2.98)], 0.10, 2)
    o = [(-W + E, 1.12), (-W, 1.12), (-W, 2.96), (-W + E, 2.98)]
    slab(
        rounded([(-3.0, -W), (3.0, -W), (3.0, W), (-3.0, W)], [0.30, 0.12, 0.12, 0.30], 4),
        lambda y, x: (x, y, 2.96),
        (0, 0, -1),
        1.84,
        0.03,
        1,
        'black',
        (),
        1.2,
        G,
    )
    both(
        lambda s: quad(
            [
                (s * (W + 0.012), -2.66, 1.20),
                (s * (W + 0.012), 2.84, 1.20),
                (s * (W + 0.012), 2.84, 2.90),
                (s * (W + 0.012), -2.66, 2.90),
            ][::s],
            'side',
        )
    )
    # coal
    bm = bmesh.new()
    nx, ny = 9, 15
    V = [
        [
            bm.verts.new(
                (
                    lerp(-1.02, 1.02, i / nx),
                    lerp(-0.7, 2.8, j / ny),
                    2.98
                    + (0.62 * (1 - (2 * i / nx - 1) ** 4) * min(1, (ny - j) / 3 + 0.25) * min(1, (j) / 2 + 0.1))
                    * (0.80 + 0.5 * noise.noise(Vector((i * 0.7, j * 0.7, 3))))
                    + 0.07 * noise.noise(Vector((i * 2.3, j * 2.3, 1))),
                )
            )
            for j in range(ny + 1)
        ]
        for i in range(nx + 1)
    ]
    [bm.faces.new((V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1])) for i in range(nx) for j in range(ny)]
    make(bm, 'coal', 'coal', G, fix=False)
    both(lambda s: B(0.05, 3.7, 0.34, s * 1.12, 1.05, 3.14, 'black'))
    B(2.24, 0.05, 0.60, 0, -0.82, 3.24, 'black')
    B(0.9, 0.9, 0.10, 0, -1.9, 3.03, 'black', 0.03)
    L([(3.0, 0.28), (3.12, 0.28), (3.14, 0)], 'black', 'Z', 0, -1.9, 0, 12)
    T([(-1.05, -2.95, 2.98), (-1.05, -2.95, 3.4), (1.05, -2.95, 3.4), (1.05, -2.95, 2.98)], 0.02, 'rod', 5)
    B(0.30, 0.24, 0.30, 0, -2.86, 3.22, 'black', 0.03)
    C(0.10, 0.02, 'Y', 0, -2.99, 3.22, 'lamp', 12)
    both(lambda s: ladder(s * 0.9, -3.05, 0.7, 3.0, 0.36, 'x', 'black'))
    B(2.3, 6.5, 0.22, 0, 0, 0.98, 'black', 0.02, cut=2.2)
    coupler(-3.42, -1, 0.86)
    both(
        lambda s: (
            B(0.34, 0.32, 0.04, s * 1.12, -3.0, 0.5, 'black'),
            B(0.34, 0.32, 0.04, s * 1.12, 2.95, 0.5, 'black'),
            B(0.04, 0.32, 0.5, s * 1.27, -3.0, 0.74, 'black'),
            B(0.04, 0.32, 0.5, s * 1.27, 2.95, 0.74, 'black'),
        )
    )


def oldcoach(kind):
    W, Z0, Z1, HB = 1.29, 0.98, 3.22, 6.05
    y0, y1 = (-HB, HB) if kind != 'obs' else (-HB + 1.6, HB)
    # sides are painted; letterboard and roof are real
    both(lambda s: quad([(s * W, y0, Z0), (s * W, y1, Z0), (s * W, y1, Z1), (s * W, y0, Z1)][::s], 'side'))
    B(0.05, y1 - y0, 0.10, W + 0.015, (y0 + y1) / 2, 1.02, 'tuscanD', cut=1.8)
    B(0.05, y1 - y0, 0.10, -W - 0.015, (y0 + y1) / 2, 1.02, 'tuscanD', cut=1.8)
    both(lambda s: B(0.045, y1 - y0, 0.045, s * (W + 0.015), (y0 + y1) / 2, 1.80, 'tuscanD', cut=1.8))
    for y in (y0, y1):
        B(W * 2, 0.06, Z1 - Z0, 0, y - 0.03 * (1 if y > 0 else -1), (Z0 + Z1) / 2, 'tuscan', cut=0.75)
        s = 1 if y > 0 else -1
        B(0.78, 0.05, 1.95, 0, y + s * 0.02, 2.02, 'tuscanD', 0.01)
        B(0.50, 0.06, 0.72, 0, y + s * 0.03, 2.45, 'window')
        both(lambda q: B(0.42, 0.06, 0.70, q * 0.82, y + s * 0.01, 2.45, 'window'))
    # roof: a low arch with a raised clerestory along the middle, ends drawn down
    e = 6.98
    low = [(1.42, 3.20), (1.40, 3.26), (1.20, 3.40), (0.86, 3.52)]
    prism([(-x, z) for x, z in low] + [(-0.62, 3.56), (0.62, 3.56)] + low[::-1], -e, e, 'canvas', cap='tuscanD')
    prism(
        [
            (0.66, 3.50),
            (0.64, 3.86),
            (0.74, 3.88),
            (0.45, 3.985),
            (0, 4.02),
            (-0.45, 3.985),
            (-0.74, 3.88),
            (-0.64, 3.86),
            (-0.66, 3.50),
        ],
        -6.2,
        6.2,
        ['tuscan', 'canvas', 'canvas', 'canvas', 'canvas', 'canvas', 'canvas', 'tuscan', 'canvas'],
        cap='tuscanD',
    )
    if kind != 'bag':
        [
            B(0.03, 0.62, 0.17, s * 0.655, y, 3.70, 'window')
            for s in (1, -1)
            for y in [-5.2 + i * 1.04 for i in range(11)]
        ]
    for y in (-4.2, -1.4, 1.4, 4.2):
        C(0.11, 0.22, 'Z', 0.30, y, 4.08, 'canvas', 8)
    if kind == 'bag':
        C(0.10, 0.55, 'Z', -0.40, 2.4, 4.15, 'smoke', 8)
    # floor frame, queen posts and truss rods, boxes
    B(2.4, 13.2, 0.20, 0, 0, 0.95, 'black', 0.02, cut=2.6)
    both(
        lambda s: T(
            [(s * 0.78, 5.3, 0.90), (s * 0.78, 1.5, 0.50), (s * 0.78, -1.5, 0.50), (s * 0.78, -5.3, 0.90)],
            0.028,
            'black',
            4,
        )
    )
    both(lambda s: [B(0.08, 0.08, 0.40, s * 0.78, y, 0.70, 'black') for y in (1.5, -1.5)])
    B(0.62, 1.5, 0.5, 0.95, -0.6, 0.66, 'black', 0.03)
    C(0.24, 1.5, 'Y', -0.9, 0.9, 0.66, 'black', 12, 0.03)
    # end platforms with railings and steps
    for s in (1, -1):
        deep = 2.5 if kind == 'obs' and s < 0 else 0.92
        ye = s * (HB + 0.92)
        ym = ye - s * deep / 2
        B(2.5, deep, 0.08, 0, ym, 1.06, 'wood', cut=0.8)
        B(2.5, 0.10, 0.24, 0, ye, 0.98, 'black')
        coupler(ye + s * 0.1, s, 0.86)
        both(
            lambda q: (
                B(0.40, 0.80, 0.04, q * 1.06, s * (HB + 0.45), 0.78, 'black'),
                B(0.36, 0.80, 0.04, q * 1.08, s * (HB + 0.45), 0.50, 'black'),
                B(0.40, 0.03, 0.6, q * 1.06, s * (HB + 0.03), 0.76, 'black'),
                B(0.40, 0.03, 0.6, q * 1.06, s * (HB + 0.87), 0.76, 'black'),
            )
        )
        if kind == 'obs' and s < 0:
            for z in (1.25, 2.02):
                B(2.44, 0.05, 0.05, 0, ye, z, 'brass')
                both(lambda q: [B(0.05, 1.5, 0.05, q * 1.22, ye + 0.80, z, 'brass') for z in (1.25, 2.02)])
            [B(0.028, 0.028, 0.78, x, ye, 1.63, 'black') for x in [-1.15 + i * 0.23 for i in range(11)]]
            both(lambda q: [B(0.028, 0.028, 0.78, q * 1.22, ye + 0.12 + i * 0.23, 1.63, 'black') for i in range(6)])
            both(
                lambda q: (
                    B(0.09, 0.09, 2.15, q * 1.20, ye, 2.13, 'tuscan'),
                    B(0.09, 0.09, 2.15, q * 1.20, ye + 1.55, 2.13, 'tuscan'),
                )
            )
            C(0.36, 0.06, 'Y', 0, ye - 0.07, 1.66, 'cream', 22, 0.01)
            C(0.33, 0.02, 'Y', 0, ye - 0.105, 1.66, 'side', 22)
            both(
                lambda q: (
                    B(0.14, 0.14, 0.2, q * 1.20, ye - 0.12, 2.45, 'black', 0.02),
                    C(0.05, 0.03, 'Y', q * 1.20, ye - 0.20, 2.45, 'glowr', 8),
                )
            )
            B(1.5, 0.02, 0.10, 0, ye + 1.53, 2.95, 'glowo' if 0 else 'lamp')
        else:
            both(
                lambda q: (
                    T(
                        [(q * 0.42, ye, 1.1), (q * 0.42, ye, 2.05), (q * 1.20, ye, 2.05), (q * 1.20, ye, 1.1)],
                        0.022,
                        'black',
                        4,
                    ),
                    T([(q * 1.26, s * (HB + 0.06), 1.2), (q * 1.26, s * (HB + 0.06), 2.6)], 0.02, 'brass', 4),
                )
            )
            [B(0.022, 0.022, 0.9, q * x, ye, 1.58, 'black') for q in (1, -1) for x in (0.62, 0.82, 1.02)]
            C(0.12, 0.10, 'Z', 0.95, ye - s * 0.05, 2.10, 'black', 10)
    if kind == 'bag':
        both(lambda s: [B(0.06, 1.75, 2.0, s * (W + 0.02), y, 2.06, 'tuscanD', 0.015, cut=0.6) for y in (3.0, -3.0)])


# ---------- the streamliner ----------
def linerroof(z0=3.10, zt=4.12, w=1.52, n=7):
    return [
        (w * cos(a) ** 0.62 if cos(a) > 1e-4 else 0, z0 + (zt - z0) * sin(a) ** 0.92)
        for a in [i / n * pi / 2 for i in range(n + 1)]
    ]


def under(y0=-9.2, y1=9.2):
    B(2.5, y1 - y0 + 6.2, 0.16, 0, (y0 + y1) / 2, 0.92, 'gun', cut=3.2)
    both(lambda s: [B(0.5, 2.6, 0.55, s * 1.12, y, 0.66, 'gun', 0.04) for y in (-3.6, 0.2, 3.8)])


def linercar(kind):
    HL, W, Z0, Z1 = 12.35, 1.52, 0.86, 3.10
    under()
    r = linerroof()
    ya = -HL + (2.6 if kind == 'obs' else 0)
    both(lambda s: quad([(s * W, ya, Z0), (s * W, HL, Z0), (s * W, HL, Z1), (s * W, ya, Z1)][::s], 'side'))
    prism(r + [(-x, z) for x, z in r[-2::-1]], ya, HL, 'flute', step=2.6, closed=False)
    end = [(W, Z0)] + r + [(-x, z) for x, z in r[-2::-1]] + [(-W, Z0)]
    for y, s in ((HL, 1), (ya, -1)):
        if kind == 'obs' and s < 0:
            continue
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((x, y, z)) for x, z in end])
        bm.normal_update()
        if f.normal.y * s < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        make(bm, 'end', 'bright', G, fix=False)
        B(1.05, 0.34, 2.6, 0, y + s * 0.16, 2.18, 'dark', 0.10, 1)
        coupler(y + s * 0.34, s, 0.80)
    if kind == 'obs':
        # a round tail: the cross-section shrinks towards a rounded stern with a band of glass
        N, half = 7, lambda t: (max(0.0, 1 - t**2.6)) ** 0.5
        rows = []
        for m, zs in (('side2', None),):
            pass
        P = [(Z0, 1), (1.70, 1), (2.62, 1), (Z1, 1)] + [(z, x / W) for x, z in r[1:]]
        for band in range(len(P) - 1):
            bm = bmesh.new()
            m = 'window' if band == 1 else ('flute' if band != 2 else 'bright')
            A = []
            for k in range(-N, N + 1):
                a = k / N * pi / 2
                yy = ya - 2.6 * cos(a) ** 0.75
                xx = W * sin(a)
                A.append(
                    [
                        bm.verts.new((xx * q, ya + (yy - ya) * (0.42 + 0.58 * q) if q < 1 else yy, z))
                        for z, q in (P[band], P[band + 1])
                    ]
                )
            for i in range(len(A) - 1):
                bm.faces.new((A[i][0], A[i][1], A[i + 1][1], A[i + 1][0]))
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            o = make(bm, 'stern', m, G)
            c = o.data.polygons[0]
            if c.normal.x * c.center.x + c.normal.y * (c.center.y - ya) < 0:
                o.data.flip_normals()
        [
            B(
                0.07,
                0.10,
                0.94,
                W * sin(a) * 1.005,
                ya - 2.6 * cos(a) ** 0.75 * 1.004,
                2.16,
                'bright',
                rot=(0, 0, -a if 0 else 0),
            )
            for a in [k / 7 * pi / 2 for k in range(-6, 7)]
        ]
        C(0.46, 0.10, 'Y', 0, ya - 2.63, 1.28, 'bright', 24, 0.02)
        C(0.41, 0.02, 'Y', 0, ya - 2.69, 1.28, 'side', 24)
        both(lambda s: C(0.09, 0.10, 'Y', s * 0.95, ya - 2.32, 3.2, 'glowr', 10))
        C(0.11, 0.10, 'Y', 0, ya - 2.40, 3.32, 'glowr', 12)
    if kind == 'dome':
        # the glass dome
        y0, y1, z0, h, w = -3.6, 3.9, 3.72, 1.12, 1.40
        n = 8
        sec = lambda k: [
            (w * cos(a) * (1 - 0.10 * sin(a)), z0 + h * k * sin(a) ** 0.85) for a in [i / n * pi for i in range(n + 1)]
        ]
        ys = [(y0, 0.0), (y0 + 0.8, 0.86), (y0 + 1.5, 1), (0, 1), (y1 - 1.5, 1), (y1 - 0.8, 0.86), (y1, 0.0)]
        bm = bmesh.new()
        R = [[bm.verts.new((x * (0.80 + 0.20 * k**0.4 if k else 0.80), y, z)) for x, z in sec(k)] for y, k in ys]
        for a, b in zip(R, R[1:]):
            for i in range(n):
                bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
        make(bm, 'dome', 'window', G, fix=True)
        [
            T([(x * 1.01 * (0.80 + 0.20 * k**0.4), y, z + 0.012) for x, z in sec(k)], 0.035, 'bright', 4)
            for y, k in ys[1:-1]
        ]
        [
            T(
                [(sec(k)[i][0] * 1.01 * (0.80 + 0.20 * k**0.4 if k else 0.80), y, sec(k)[i][1] + 0.012) for y, k in ys],
                0.025,
                'bright',
                4,
            )
            for i in (1, 3, 4, 5, 7)
        ]
        B(3.0, 8.2, 0.5, 0, 0.15, 3.62, 'flute', 0.16, 2, cut=2)
    for y in (-7.5, -2.5 if kind != 'dome' else -6.2, 2.5 if kind != 'dome' else 6.4, 7.5):
        B(0.9, 1.3, 0.16, 0, y, 4.14, 'bright', 0.05)


def linerhead():
    HL, W, Z0 = 10.4, 1.54, 0.74
    zt = 4.36
    r = linerroof(3.30, zt, W, 7)
    full = [(W, Z0), (W, 1.9), (W, 3.30)] + r[1:]
    yn = 6.2
    both(lambda s: quad([(s * W, -HL, Z0), (s * W, yn, Z0), (s * W, yn, 3.30), (s * W, -HL, 3.30)][::s], 'side'))
    prism(r + [(-x, z) for x, z in r[-2::-1]], -HL, yn, 'bright', step=2.6, closed=False)
    # nose: the cross-section is carried forward and down: windscreen first, then the round bulldog nose
    J = 11
    K = [
        (yn, 1, 1, 1),
        (6.75, 0.995, 1.0, 1.0),
        (7.25, 0.985, 0.965, 0.995),
        (7.75, 0.965, 0.83, 0.985),
        (8.02, 0.955, 0.745, 0.975),
        (8.7, 0.925, 0.715, 0.95),
        (9.4, 0.86, 0.665, 0.90),
        (9.95, 0.74, 0.60, 0.81),
        (10.32, 0.56, 0.50, 0.66),
        (10.5, 0.30, 0.36, 0.42),
        (10.56, 0.0, 0.24, 0.0),
    ]
    lower = [(0.0, Z0)] if 0 else None
    prof = [(1, 0), (1, 0.28), (1, 0.56), (1, 0.72)] + [(x / W, (z - Z0) / (zt - Z0)) for x, z in r[1:]]
    bm = bmesh.new()
    rows = []
    for y, kx, kz, kb in K:
        H = (zt - Z0) * kz
        rows.append(
            [
                bm.verts.new(
                    (
                        W * px * (kx if pz > 0.3 else lerp(kb, kx, pz / 0.3)),
                        y - (0.55 * (1 - pz) ** 2 if y > 9 else 0) * 0 + 0,
                        Z0 + pz * H,
                    )
                )
                for px, pz in prof
            ]
        )
    faces = {}

    def add(m, vs):
        faces.setdefault(m, []).append([tuple(v.co) for v in vs])

    for a in range(len(rows) - 1):
        for j in range(len(prof) - 1):
            q = (rows[a][j], rows[a + 1][j], rows[a + 1][j + 1], rows[a][j + 1])
            mid = sum((v.co for v in q), Vector()) / 4
            glass = (
                K[a][0] >= 7.2
                and K[a + 1][0] <= 8.05
                and mid.z > 3.02
                and mid.x < 1.38
                or K[a][0] >= 6.7
                and K[a + 1][0] <= 7.3
                and 3.0 < mid.z < 3.62
                and mid.x > 1.2
            )
            add('window' if glass else 'side3', q)
    bm.free()
    for m, L_ in faces.items():
        for s in (1, -1):
            bm = bmesh.new()
            for q in L_:
                f = bm.faces.new([bm.verts.new((x * s, y, z)) for x, y, z in (q if s > 0 else q[::-1])])
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
            bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            o = make(bm, 'nose', 'window' if m == 'window' else 'side', G)
            p = max(o.data.polygons, key=lambda p: p.area)
            if p.normal.x * s + p.normal.z * 0.5 + p.normal.y * 0.3 < 0:
                o.data.flip_normals()
    B(0.12, 0.9, 0.05, 0, 7.6, 3.98, 'bright', 0.02, rot=(-0.72, 0, 0))
    B(0.07, 0.02, 0.62, 0, 7.98, 3.55, 'bright', rot=(-0.9, 0, 0))
    # lamps, coupler doors, pilot, horns, fans, grilles, steps
    for z, rr in ((2.42, 0.20), (2.92, 0.17)):
        L(
            [(-0.25, rr + 0.05), (0.06, rr + 0.05), (0.09, rr + 0.02), (0.06, rr)],
            'bright',
            'Y',
            0,
            10.36 if z < 2.6 else 9.86,
            z - 0.02,
            18,
        )
        C(rr, 0.02, 'Y', 0, 10.40 if z < 2.6 else 9.90, z - 0.02, 'lamp', 16)
    both(lambda s: C(0.09, 0.03, 'Y', s * 0.62, 10.02, 2.35, 'glowr' if 0 else 'lamp', 10))
    B(2.5, 0.5, 0.55, 0, 9.55, 0.56, 'gun', 0.10, 2)
    B(1.3, 0.5, 0.5, 0, 10.1, 0.52, 'gun', 0.10, 2)
    coupler(10.35, 1, 0.82)
    both(
        lambda s: [
            T([(s * 0.55, 6.6 + i * 0.18, 4.18 - 0.02), (s * 0.55, 7.0 + i * 0.18, 4.22)], 0.05, 'brass', 6)
            for i in (0, 1)
        ]
    )
    for y in (4.2, 2.0, -0.2, -2.4):
        L([(4.30, 0.62), (4.44, 0.60), (4.44, 0.52), (4.36, 0.50), (4.36, 0)], 'gun', 'Z', 0, y, 0, 18)
        [B(1.1, 0.06, 0.03, 0, y, 4.42, 'bright', rot=(0, 0, a)) for a in (0, pi / 2)]
    [B(0.7, 1.0, 0.20, 0, y, 4.38, 'gun', 0.04) for y in (-4.4, -6.0, -8.2)]
    B(2.5, 17.5, 0.16, 0, -1.6, 0.84, 'gun', cut=3.5)
    both(lambda s: B(0.5, 4.6, 0.62, s * 1.1, -0.6, 0.58, 'gun', 0.06, 2))
    B(1.05, 0.34, 2.6, 0, -HL - 0.16, 2.18, 'dark', 0.10)
    B(3.02, 0.06, 3.3, 0, -HL, 2.4, 'bright', cut=1)
    coupler(-HL - 0.34, -1, 0.80)
    both(
        lambda s: (
            B(0.05, 0.7, 0.62, s * (W + 0.005), 5.45, 3.0, 'window'),
            T([(s * (W + 0.06), 4.86, 1.1), (s * (W + 0.06), 4.86, 2.8)], 0.02, 'bright', 4),
            T([(s * (W + 0.06), 6.04, 1.1), (s * (W + 0.06), 6.04, 2.8)], 0.02, 'bright', 4),
        )
    )


# ---------- freight ----------
def diesel():
    HL = 9.6
    B(2.9, 2 * HL, 0.26, 0, 0, 1.30, 'gun', 0.03, cut=3.2)
    B(3.0, 2 * HL - 0.5, 0.05, 0, 0, 1.47, 'deck', cut=3.2)
    both(lambda s: B(0.06, 2 * HL - 1.6, 0.22, s * 1.50, 0, 1.38, 'orange', cut=3.2))
    # long hood, flared radiators, cab, low nose
    hz0, hz1, hw = 1.5, 3.95, 0.92
    both(
        lambda s: quad(
            [(s * hw, -8.2, hz0), (s * hw, 4.15, hz0), (s * hw, 4.15, hz1), (s * hw, -8.2, hz1)][::s], 'side'
        )
    )
    prism([(hw, 3.95), (hw - 0.16, 4.10), (-hw + 0.16, 4.10), (-hw, 3.95)], -8.2, 4.15, 'teal', closed=False)
    B(2 * hw, 0.05, 2.5, 0, -8.2, 2.72, 'teal', cut=0.8)
    prism(
        [(hw, 3.05), (1.42, 3.45), (1.46, 4.14), (-1.46, 4.14), (-1.42, 3.45), (-hw, 3.05)],
        -7.9,
        -4.3,
        ['teal', 'gun', 'teal', 'gun', 'teal', 'teal'],
        cap='teal',
    )
    for y in (-7.0, -5.9, -4.9):
        L([(4.14, 0.52), (4.26, 0.52), (4.26, 0.46), (4.20, 0.44), (4.20, 0)], 'gun', 'Z', 0, y, 0, 16)
    for y in (-0.6, 0.9):
        L([(4.10, 0.42), (4.20, 0.42), (4.20, 0.36), (4.15, 0)], 'gun', 'Z', 0, y, 0, 14)
    B(0.5, 1.3, 0.30, 0, -2.6, 4.22, 'gun', 0.06)
    C(0.20, 0.32, 'Z', 0, -1.55, 4.30, 'gun', 12)
    B(1.3, 1.5, 0.26, 0, 2.7, 4.20, 'gun', 0.05)
    cw = 1.48
    yc0, yc1 = 4.15, 6.45
    prism(
        [(cw, 1.5), (cw, 3.90), (1.05, 4.32), (-1.05, 4.32), (-cw, 3.90), (-cw, 1.5)],
        yc0,
        yc1,
        ['teal', 'teal', 'teal', 'teal', 'teal', 'teal'],
        step=1.2,
        cap='teal',
    )
    both(
        lambda s: (
            B(0.05, 0.74, 0.70, s * (cw + 0.005), 5.62, 3.28, 'window', 0.02),
            B(0.05, 0.62, 0.70, s * (cw + 0.005), 4.78, 3.28, 'window', 0.02),
            B(0.30, 1.8, 0.06, s * (cw + 0.13), 5.2, 3.72, 'teal'),
        )
    )
    both(lambda s: B(0.62, 0.05, 0.66, s * 0.40, yc1 + 0.01, 3.62, 'window', 0.02))
    both(lambda s: B(0.42, 0.05, 0.66, s * 1.13, yc1 + 0.01, 3.55, 'window', 0.02))
    quad([(s_ * 0.001, 0, 0) for s_ in (1, 2, 3)], 'dark') if 0 else None
    B(1.86, 1.85, 1.62, 0, yc1 + 0.92, 2.30, 'teal', 0.22, 3, cut=0.7)
    [B(1.88, 0.03, 0.22, 0, yc1 + 1.86, 1.75 + i * 0.42, 'orange' if i % 2 == 0 else 'sand') for i in range(3)]
    C(0.34, 0.03, 'Y', 0, yc1 + 1.875, 2.72, 'side', 22)
    B(0.66, 0.16, 0.34, 0, yc1 + 0.06, 4.20, 'gun', 0.04)
    both(lambda s: C(0.10, 0.03, 'Y', s * 0.16, yc1 + 0.16, 4.20, 'lamp', 12))
    both(lambda s: C(0.08, 0.03, 'Y', s * 1.05, HL + 0.02, 1.62, 'lamp', 10))
    B(0.5, 0.12, 0.24, 0, -8.26, 3.75, 'gun', 0.03)
    both(lambda s: C(0.08, 0.03, 'Y', s * 0.13, -8.34, 3.75, 'glowr', 10))
    # pilots, steps, walkway rails
    for s in (1, -1):
        ye = s * HL
        B(2.95, 0.16, 0.62, 0, ye - s * 0.1, 1.16, 'teal', 0.03, cut=1)
        quad(
            [
                (-1.4, ye + s * 0.02, 0.32),
                (1.4, ye + s * 0.02, 0.32),
                (1.4, ye - s * 0.08, 0.95),
                (-1.4, ye - s * 0.08, 0.95),
            ][::-s],
            'gun',
        )
        coupler(ye + s * 0.16, s, 0.88)
        [B(0.34, 0.06, 0.02, x, ye + s * 0.0, 0.64, 'orange', rot=(0, 0.7, 0)) for x in (-1.0, -0.5, 0, 0.5, 1.0)]
        both(
            lambda q: (
                [B(0.42, 0.62, 0.04, q * 1.25, ye - s * 0.55, z, 'deck') for z in (0.48, 0.82, 1.16)],
                B(0.04, 0.62, 0.9, q * 1.02, ye - s * 0.55, 0.9, 'teal'),
                T([(q * 1.44, ye - s * 0.22, 0.5), (q * 1.44, ye - s * 0.22, 2.45)], 0.022, 'sand', 4),
                T([(q * 1.44, ye - s * 0.9, 0.5), (q * 1.44, ye - s * 0.9, 2.45)], 0.022, 'sand', 4),
            )
        )
        T(
            [
                (-1.42, ye - s * 0.1, 1.5),
                (-1.42, ye - s * 0.1, 2.4),
                (-0.4, ye - s * 0.1, 2.4),
                (-0.4, ye - s * 0.1, 1.5),
            ],
            0.02,
            'sand',
            4,
        )
        T(
            [(1.42, ye - s * 0.1, 1.5), (1.42, ye - s * 0.1, 2.4), (0.4, ye - s * 0.1, 2.4), (0.4, ye - s * 0.1, 1.5)],
            0.02,
            'sand',
            4,
        )
    both(
        lambda q: (
            T([(q * 1.45, -8.8, 2.42), (q * 1.45, 3.9, 2.42)], 0.02, 'sand', 4),
            [B(0.03, 0.03, 0.95, q * 1.45, -8.8 + i * 1.59, 1.95, 'sand') for i in range(9)],
            [T([(q * 1.45, HL - 0.9, 2.42), (q * 1.45, 6.6, 2.42)], 0.02, 'sand', 4)],
        )
    )
    both(lambda s: B(0.9, 5.6, 0.82, s * 0.98, -0.5, 0.74, 'gun', 0.16, 3, cut=1.9))
    both(lambda s: C(0.20, 3.4, 'Y', s * 1.22, -0.4, 1.15, 'gun', 10, 0.03))
    C(0.05, 0.5, 'Y', 0.35, 5.4, 4.44, 'brass', 8)
    C(0.05, 0.42, 'Y', 0.22, 5.4, 4.44, 'brass', 8)
    C(0.05, 0.36, 'Y', 0.48, 5.4, 4.44, 'brass', 8)


def well():
    # a low spine car for stacked containers
    HL = 9.55
    both(
        lambda s: (
            B(0.16, 13.6, 0.95, s * 1.36, 0, 0.84, 'rust', 0.03, cut=2.3),
            [B(0.06, 0.10, 0.85, s * 1.46, y, 0.84, 'rust') for y in [-6 + i * 1.5 for i in range(9)]],
        )
    )
    B(2.6, 13.0, 0.10, 0, 0, 0.36, 'rust', cut=3)
    for s in (1, -1):
        B(1.9, 2.8, 0.34, 0, s * 8.0, 1.12, 'rust', 0.03, cut=1.4)
        B(2.75, 0.25, 0.55, 0, s * 6.8, 1.05, 'rust', 0.03)
        B(2.7, 0.16, 0.30, 0, s * (HL - 0.1), 1.08, 'rust', 0.02)
        coupler(s * (HL + 0.1), s, 0.88)
        both(lambda q: ladder(q * 1.28, s * (HL - 0.28), 0.55, 1.9, 0.36, 'y', 'yellow'))
        B(2.5, 0.5, 0.05, 0, s * 9.1, 1.34, 'deck')


def container():
    # its own middle at the bottom centre; sides carry the painted sheet, ends and roof plain
    H, W, HL = 2.86, 1.29, 7.62
    both(
        lambda s: quad(
            [(s * W, -HL, 0.06), (s * W, HL, 0.06), (s * W, HL, H - 0.06), (s * W, -HL, H - 0.06)][::s], 'side'
        )
    )
    both(
        lambda s: (
            B(0.10, 2 * HL, 0.12, s * (W - 0.03), 0, 0.06, 'box', cut=3.8),
            B(0.10, 2 * HL, 0.12, s * (W - 0.03), 0, H - 0.06, 'box', cut=3.8),
            [B(0.14, 0.14, H, s * (W - 0.05), q * (HL - 0.07), H / 2, 'box') for q in (1, -1)],
        )
    )
    B(2 * W, 2 * HL, 0.04, 0, 0, H - 0.05, 'box', cut=3.8)
    [B(2 * W - 0.1, 0.05, H - 0.1, 0, s * (HL - 0.05), H / 2, 'box', cut=1.3) for s in (1, -1)]
    [T([(x, -HL - 0.05, 0.2), (x, -HL - 0.05, H - 0.2)], 0.022, 'steel', 4) for x in (-0.8, -0.35, 0.35, 0.8)]


def frame(HL, m='gun', z=1.02):
    B(0.7, 2 * HL - 0.6, 0.34, 0, 0, z - 0.12, m, 0.02, cut=3.2)
    for s in (1, -1):
        coupler(s * (HL + 0.18), s, 0.88)
        both(
            lambda q: (
                ladder(q * 1.40, s * (HL - 0.45), 0.55, 1.6, 0.40, 'y', m),
                B(0.30, 0.42, 0.04, q * 1.36, s * (HL - 0.45), 0.55, m),
            )
        )
    C(0.20, 0.95, 'Y', 0.75, 1.6, z - 0.30, m, 10, 0.03)
    B(0.4, 0.5, 0.4, -0.8, 0.6, z - 0.28, m, 0.03)
    both(lambda q: B(0.12, 1.5, 0.10, q * 1.0, 6.2 if HL > 7.4 else 4.0, z - 0.2, m))


def boxcar():
    HL, W, Z0, Z1 = 8.05, 1.44, 1.10, 4.25
    frame(HL)
    both(lambda s: quad([(s * W, -HL, Z0), (s * W, HL, Z0), (s * W, HL, Z1), (s * W, -HL, Z1)][::s], 'side'))
    both(
        lambda s: (
            [
                B(0.05, 0.10, Z1 - Z0 - 0.1, s * (W + 0.02), y, (Z0 + Z1) / 2, 'box', cut=1.6)
                for y in [-HL + 0.05 + i * 1.02 for i in range(6)] + [HL - 0.05 - i * 1.02 for i in range(6)]
            ],
            B(0.07, 3.1, 2.86, s * (W + 0.035), 0.0, 2.62, 'box', 0.02, cut=1),
            B(0.05, 5.6, 0.09, s * (W + 0.06), 0.6, 1.13, 'gun'),
            B(0.05, 5.6, 0.09, s * (W + 0.06), 0.6, 4.10, 'gun'),
            [T([(s * (W + 0.10), y, 1.2), (s * (W + 0.10), y, 4.0)], 0.022, 'gun', 4) for y in (-0.9, 0.9)],
        )
    )
    prism(
        [(W + 0.05, Z1 - 0.04), (W + 0.03, Z1 + 0.05), (0, Z1 + 0.17), (-W - 0.03, Z1 + 0.05), (-W - 0.05, Z1 - 0.04)],
        -HL - 0.03,
        HL + 0.03,
        'hopper' if 0 else 'grey',
        cap='box',
    )
    [B(2 * W, 0.05, Z1 - Z0, 0, s * HL, (Z0 + Z1) / 2, 'box', cut=0.9) for s in (1, -1)]
    [B(2 * W - 0.1, 0.09, 0.10, 0, s * (HL + 0.02), z, 'box') for s in (1, -1) for z in (1.6, 2.2, 2.8, 3.4, 3.95)]
    [ladder(q * 1.15, s * (HL + 0.1), 1.1, 4.0, 0.4, 'x', 'yellow') for s, q in ((1, 1), (-1, -1))]


def hopper():
    HL, W = 7.6, 1.50
    frame(HL + 0.9, 'gun', 1.10)
    prof = [
        (W - 0.32, 1.62),
        (W, 2.0),
        (W + 0.02, 3.75),
        (W - 0.22, 4.30),
        (0.75, 4.52),
        (-0.75, 4.52),
        (-W + 0.22, 4.30),
        (-W - 0.02, 3.75),
        (-W, 2.0),
        (-W + 0.32, 1.62),
    ]
    ms = ['hopper', 'side', 'hopper', 'hopper', 'hopper', 'hopper', 'hopper', 'side', 'hopper', 'hopper']
    prism(prof, -HL + 0.9, HL - 0.9, ms, cap=None)
    for s in (1, -1):
        a, b = s * (HL - 0.9), s * (HL + 0.1)
        lo = [(x, a, z) for x, z in prof]
        bm = bmesh.new()
        A = [bm.verts.new(p) for p in lo]
        k = lambda x, z: (
            x * (1 if z > 3.6 else 0.98),
            a + s * (1.0 if z > 3.7 else 0.9 * max(0, (z - 1.6) / 2.1) ** 1.2 if z > 1.7 else -0.1),
            z,
        )
        Bv = [bm.verts.new(k(x, z)) for x, z in prof]
        for i in range(len(prof)):
            j = (i + 1) % len(prof)
            bm.faces.new((A[i], A[j], Bv[j], Bv[i]))
        bmesh.ops.triangulate(bm, faces=[bm.faces.new(Bv)])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        make(bm, 'slope', 'hopper', G)
        B(2.4, 1.5, 0.08, 0, s * (HL + 0.1), 1.34, 'gun')
        both(
            lambda q: (
                B(0.09, 0.09, 2.5, q * 1.32, s * (HL + 0.72), 2.6, 'gun'),
                B(0.09, 0.8, 0.09, q * 1.32, s * (HL + 0.35), 3.8, 'gun'),
            )
        )
        ladder(1.1, s * (HL + 0.78), 1.4, 4.4, 0.4, 'x', 'gun')
        B(2.7, 0.09, 0.09, 0, s * (HL + 0.72), 3.84, 'gun')
    [
        prism(
            (
                [(x + 0.62, 0.62), (x + 0.95, 1.66), (x - 0.95, 1.66), (x - 0.62, 0.62)]
                if 0
                else [(-1.0, 1.70), (-0.45, 0.58), (0.45, 0.58), (1.0, 1.70)]
            ),
            y - 1.15,
            y + 1.15,
            'hopper',
            cap='hopper',
            step=3,
        )
        for x in (0,)
        for y in (-4.3, -1.43, 1.43, 4.3)
    ]
    both(
        lambda s: [
            B(0.06, 0.10, 2.3, s * (W + 0.015), y, 2.85, 'hopper', cut=1.2) for y in [-6.2 + i * 1.55 for i in range(9)]
        ]
    )
    B(0.5, 13.2, 0.05, 0, 0, 4.60, 'gun', cut=4)
    [B(0.62, 2.6, 0.10, 0, y, 4.57, 'hopper', 0.03) for y in (-4.6, -1.55, 1.55, 4.6)]
    both(lambda s: B(0.12, 15.6, 0.26, s * 1.36, 0, 1.36, 'hopper', 0.02, cut=3.2))


def tankcar():
    HL, r, z = 7.3, 1.46, 2.72
    frame(HL + 0.7, 'black', 1.02)
    L(
        [
            (-HL, 0),
            (-HL + 0.02, 0.55),
            (-HL + 0.16, 1.05),
            (-HL + 0.42, 1.36),
            (-HL + 0.75, r),
            (-4.9, r),
            (-4.6, r),
            (-2.3, r),
            (-2.3, r + 0.02),
            (-1.6, r + 0.02),
            (-1.6, r),
            (0, r),
            (1.6, r),
            (1.6, r + 0.02),
            (2.3, r + 0.02),
            (2.3, r),
            (4.6, r),
            (HL - 0.75, r),
            (HL - 0.42, 1.36),
            (HL - 0.16, 1.05),
            (HL - 0.02, 0.55),
            (HL, 0),
        ],
        'tankw',
        'Y',
        0,
        0,
        z,
        28,
    )
    both(
        lambda s: quad(
            [
                (s * (r + 0.015), -4.2, 2.40),
                (s * (r + 0.015), 4.2, 2.40),
                (s * (r + 0.015) * 0.985, 4.2, 3.04),
                (s * (r + 0.015) * 0.985, -4.2, 3.04),
            ][::s],
            'side',
        )
    )
    C(0.62, 0.5, 'Z', 0, 0, z + r + 0.10, 'tankw', 18, 0.05)
    C(0.42, 0.22, 'Z', 0, 0, z + r + 0.42, 'gun', 14, 0.03)
    B(2.2, 2.6, 0.05, 0, 0, z + r - 0.06, 'deck')
    T(
        [
            (-1.1, -1.3, z + r),
            (-1.1, -1.3, z + r + 0.75),
            (1.1, -1.3, z + r + 0.75),
            (1.1, 1.3, z + r + 0.75),
            (-1.1, 1.3, z + r + 0.75),
            (-1.1, -1.3, z + r + 0.75),
        ],
        0.022,
        'black',
        4,
    )
    [B(0.03, 0.03, 0.8, a, b, z + r + 0.38, 'black') for a in (-1.1, 1.1) for b in (1.3, 0)]
    both(
        lambda s: (
            ladder(s * 1.52, 0, 1.2, 4.2, 0.42, 'y', 'black'),
            T([(s * 1.50, -7.2, 1.95), (s * 1.50, 7.2, 1.95)], 0.022, 'black', 4),
        )
    )
    [B(2.5, 0.5, 0.6, 0, y, 1.42, 'black', 0.05) for y in (-5.6, 5.6)]
    both(lambda s: B(0.10, 15.6, 0.20, s * 1.25, 0, 1.12, 'black', cut=3.2))
    [B(2.5, 0.7, 0.05, 0, s * (HL + 0.35), 1.24, 'deck') for s in (1, -1)]


def caboose():
    HL, W, Z0, Z1 = 4.55, 1.42, 1.15, 3.55
    frame(HL + 0.85, 'black', 1.06)
    both(lambda s: quad([(s * W, -HL, Z0), (s * W, HL, Z0), (s * W, HL, Z1), (s * W, -HL, Z1)][::s], 'side'))
    [B(2 * W, 0.05, Z1 - Z0, 0, s * HL, (Z0 + Z1) / 2, 'red', cut=0.9) for s in (1, -1)]
    [
        (
            B(0.72, 0.06, 1.9, 0, s * (HL + 0.02), 2.15, 'cream' if 0 else 'red', 0.02),
            B(0.44, 0.07, 0.6, 0, s * (HL + 0.04), 2.6, 'window'),
            B(0.40, 0.07, 0.55, 0.92, s * (HL + 0.01), 2.65, 'window'),
            B(0.40, 0.07, 0.55, -0.92, s * (HL + 0.01), 2.65, 'window'),
        )
        for s in (1, -1)
    ]
    arc_ = [
        (W + 0.12, Z1 - 0.02),
        (W + 0.10, Z1 + 0.05),
        (0.95, Z1 + 0.20),
        (0.4, Z1 + 0.27),
        (-0.4, Z1 + 0.27),
        (-0.95, Z1 + 0.20),
        (-W - 0.10, Z1 + 0.05),
        (-W - 0.12, Z1 - 0.02),
    ]
    prism(arc_, -HL - 1.0, HL + 1.0, 'gun', cap='gun')
    # the lookout on the roof
    B(2.3, 2.3, 0.95, 0, -0.6, 4.10, 'red', 0.03, cut=0.8)
    prism(
        [(1.30, 4.56), (1.28, 4.62), (0.7, 4.76), (-0.7, 4.76), (-1.28, 4.62), (-1.30, 4.56)],
        -1.95,
        0.75,
        'gun',
        cap='gun',
    )
    both(lambda s: [B(0.05, 0.62, 0.46, s * 1.16, y, 4.18, 'window') for y in (-1.15, -0.05)])
    [B(0.62, 0.05, 0.46, x, y, 4.18, 'window') for x in (-0.55, 0.55) for y in (-1.77, 0.57)]
    C(0.10, 0.7, 'Z', 0.6, 2.2, 4.1, 'gun', 8)
    for s in (1, -1):
        ye = s * (HL + 0.85)
        B(2.6, 0.85, 0.07, 0, s * (HL + 0.42), 1.12, 'deck')
        T([(-1.3, ye, 1.1), (-1.3, ye, 2.1), (-0.35, ye, 2.1), (-0.35, ye, 1.1)], 0.025, 'yellow', 4)
        T([(1.3, ye, 1.1), (1.3, ye, 2.1), (0.35, ye, 2.1), (0.35, ye, 1.1)], 0.025, 'yellow', 4)
        both(
            lambda q: (
                B(0.36, 0.5, 0.04, q * 1.2, s * (HL + 0.45), 0.78, 'deck'),
                B(0.36, 0.5, 0.04, q * 1.2, s * (HL + 0.45), 0.48, 'deck'),
                B(0.05, 0.05, 2.4, q * 1.36, ye, 2.3, 'yellow'),
            )
        )
        both(
            lambda q: (
                B(0.13, 0.13, 0.18, q * 1.36, ye + s * 0.06, 2.85, 'black', 0.02),
                C(0.05, 0.03, 'Y', q * 1.36, ye + s * 0.14, 2.85, 'glowr', 8),
            )
        )


if WHICH == 'steam':
    car('loco', steam_loco, L=10.9, b=3.4)
    car('driver', driver)
    car('siderod', siderod)
    car('mainrod', mainrod)
    car('crosshead', crosshead)
    car('tender', tender, L=7.0, b=2.05)
    [car(k, lambda k=k: oldcoach(k), L=14.3, b=4.6) for k in ('coach', 'bag', 'obs')]
    car('truck', truck_freight)
elif WHICH == 'liner':
    car('head', linerhead, L=21.6, b=6.3)
    [car(k, lambda k=k: linercar(k), L=25.4, b=8.7) for k in ('coach', 'dome', 'bag', 'obs')]
    car('truck', truck_pass)
    car('truck6', truck_six)
else:
    car('diesel', diesel, L=19.9, b=6.2)
    car('well', well, L=19.8, b=8.0)
    car('container', container)
    car('boxcar', boxcar, L=17.0, b=5.9)
    car('hopper', hopper, L=17.6, b=6.2)
    car('tank', tankcar, L=16.8, b=5.7)
    car('caboose', caboose, L=11.6, b=3.3)
    car('truck', truck_freight)
    car('truck6', truck_six)

# keep them apart while the shade is baked, then bring them back to the middle
names = [c[0] for c in CARS]
for i, (n, parts, info) in enumerate(CARS):
    for o in parts:
        o.data.transform(
            Matrix.Translation((i * 14, 0, 0 if n not in ('driver', 'siderod', 'mainrod', 'crosshead') else 3))
        )
bpy.ops.mesh.primitive_plane_add(size=600, location=(60, 0, -0.7))
gp = bpy.context.object
objs = finish(names, sharp=32, ao=True, dist=1.1, samples=40, no_occ=(), ground=False)
bpy.data.objects.remove(gp)
for i, (n, parts, info) in enumerate(CARS):
    objs[n].data.transform(
        Matrix.Translation((-i * 14, 0, 0 if n not in ('driver', 'siderod', 'mainrod', 'crosshead') else -3))
    )
export(MODELS + f'{WHICH}.json', objs, {'name': WHICH, 'cars': {n: info for n, _, info in CARS}})
