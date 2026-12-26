"""The inside of the cars, modelled for the driver's own eyes.
python inside.py wagon|camper|sedan draft|final     draft skips the baked shade
Blender axes while modelling: x right, y forward, z up. Metres."""

import sys, importlib, math, random, os

CAR, MODE = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else 'draft')
sys.argv = [CAR]
import kit

B = importlib.import_module(CAR)  # the outside comes along: its shapes set the limits, and it shades the inside
from kit import *

kit.DET = 1.0
V = Vector
G = 'in'
random.seed(5)


# name: colour, shine, metal, and what it is made of: 5 leather, 6 cloth, 7 wood, 8 carpet, 9 looking glass, 4 lit
def mats(pad=0x7A5032, leather=0xA86C3E, liner=0xDDD0B6, wood=0x8A4A22):
    mat('i_pad', pad, 0.26, 0, 5)
    mat('i_leather', leather, 0.30, 0, 5)
    mat('i_leather2', 0x7A4A2A, 0.28, 0, 5)
    mat('i_liner', liner, 0.03, 0, 6)
    mat('i_cloth', 0xCDBF9F, 0.03, 0, 6)
    mat('i_wood', wood, 0.85, 0, 7)
    mat('i_wood2', 0xB27A44, 0.55, 0, 7)
    mat('i_carpet', 0x7A6552, 0, 0, 8)
    mat('i_black', 0x17181A, 0.34)
    mat('i_soft', 0x1D1C1C, 0.12, 0, 5)
    mat('i_thread', 0xE3CFA4, 0.05)
    mat('i_cream', 0xEADFC4, 0.62)
    mat('i_dial', 0x0D0E10, 0.10)
    mat('i_chrome', 0xD6D9DC, 1, 1)
    mat('i_steel', 0xB9BDBF, 0.62, 1)
    mat('i_brass', 0xC99B45, 0.85, 1)
    mat('i_rubber', 0x141416, 0.08)
    mat('i_glass', 0xC4D2DC, 1, 1, 9)
    mat('i_lamp', 0xF2A640, 0.4, 0, 4)
    mat('i_blue', 0x2F77B8, 0.6)
    mat('i_gold', 0xE9A724, 0.6)
    mat('i_red', 0xC6512C, 0.6)
    mat('i_green', 0x1B7A4E, 0.6)
    mat('i_paper', 0xF1E8D2, 0.02)
    mat('i_clay', 0xB9603A, 0.05)
    mat('i_cactus', 0x55773F, 0.06)
    mat('i_flower', 0xE2587A, 0.05)
    mat('i_tint', 0x20140E, 1)


# ---------- making surfaces ----------
def aim(o, p):
    """open sheets have to face the driver"""
    p = V(p)
    s = sum(f.area * f.normal.dot(p - f.center) for f in o.data.polygons)
    if s < 0:
        o.data.flip_normals()
    return o


def loft(R, m, to=None, caps=False, wrap=True, group=G):
    bm = bmesh.new()
    W = [[bm.verts.new(p) for p in r] for r in R]
    n = len(R[0])
    for a, b in zip(W, W[1:]):
        for j in range(n if wrap else n - 1):
            k = (j + 1) % n
            bm.faces.new((a[j], a[k], b[k], b[j]))
    if caps:
        bm.faces.new(W[0][::-1])
        bm.faces.new(W[-1])
    o = make(bm, 'loft', m, group, fix=caps)
    return aim(o, to) if to else o


def sheet(nu, nv, f, m, to, group=G):
    return loft(
        [[tuple(f(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)], m, to, wrap=False, group=group
    )


def ring(r, a, b, m, n=64, k=14, group='sw', bump=None):
    """a round rim lying across the y axis: a is its thickness outwards, b towards you"""
    R = []
    for i in range(n):
        t = i / n * 2 * pi
        q = []
        for j in range(k):
            s = j / k * 2 * pi
            e = bump(t, s) if bump else 1
            q.append(((r + a * cos(s) * e) * sin(t), b * sin(s) * e, (r + a * cos(s) * e) * cos(t)))
        R.append(q)
    R.append(R[0])
    o = loft(R, m, group=group)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


def box(*a, group=G, **k):
    return rbox(*a, group=group, **k)


def turn(prof, seg, m, axis, p, group=G, T=None):
    o = lathe(prof, seg, m, axis, group=group)
    o.data.transform((T or Matrix()) @ Matrix.Translation(p))
    return o


def knob(p, r, m='i_cream', l=0.018, T=None):
    turn(
        [(0.004, r * 0.55), (-0.002, r * 0.6), (-0.004, r), (-l * 0.8, r * 0.96), (-l, r * 0.7), (-l * 1.02, 0)],
        20,
        m,
        'Y',
        p,
        T=T,
    )


def stitch(pts, up, m='i_thread', l=0.0080, gap=0.0058, w=0.0012, h=0.0009, group=G):
    """a row of thread along a line; up(point) is the way out of the leather"""
    P = [V(p) for p in pts]
    bm = bmesh.new()
    s = 0
    q = 0
    L = [(b - a).length for a, b in zip(P, P[1:])]
    tot = sum(L)
    d = 0.004

    def at(x):
        i = 0
        while i < len(L) - 1 and x > L[i]:
            x -= L[i]
            i += 1
        return P[i].lerp(P[i + 1], min(1, x / max(L[i], 1e-9)))

    while d + l < tot:
        a, b = at(d), at(d + l)
        t = (b - a).normalized()
        n = V(up(a.lerp(b, 0.5))).normalized()
        c = t.cross(n) * w
        v = [
            bm.verts.new(p)
            for p in (
                a - c,
                a + c,
                b + c,
                b - c,
                a - c * 0.6 + n * h,
                a + c * 0.6 + n * h,
                b + c * 0.6 + n * h,
                b - c * 0.6 + n * h,
            )
        ]
        for f in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            bm.faces.new([v[k] for k in f])
        d += l + gap
    return make(bm, 'thread', m, group, fix=True)


def flutes(f, n, w, d, m, to, nv=5, per=5, group=G):
    """pleated leather: f(u, v, lift) with n pleats across u"""
    N = n * per

    def g(i, j):
        u = i / N
        t = (u * n) % 1
        e = sqrt(max(0, 1 - (2 * t - 1) ** 2)) if 0 < i < N else 0
        return f(u, j / nv, d * e)

    return loft([[tuple(g(i, j)) for j in range(nv + 1)] for i in range(N + 1)], m, to, wrap=False, group=group)


def curvepts(P, n=40, cyc=False):
    """a soft line through points"""
    P = [V(p) for p in P]
    o = []
    k = len(P)
    for i in range(k if cyc else k - 1):
        a, b, c, d = (
            (P[(i - 1) % k], P[i], P[(i + 1) % k], P[(i + 2) % k])
            if cyc
            else (P[max(0, i - 1)], P[i], P[i + 1], P[min(k - 1, i + 2)])
        )
        for j in range(max(2, n // k)):
            t = j / max(2, n // k)
            o.append(
                tuple(
                    0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)
                )
            )
    if not cyc:
        o.append(tuple(P[-1]))
    return o


def cushion(c, sx, sy, sz, T=None, m='i_leather', n=7, ax='y', pad=0.014, bev=0.055):
    """a seat cushion: rounded block with a pleated middle and a piped edge. The pleats face +z before T"""
    T = T or Matrix()
    o = box(sx, sy, sz, 0, 0, 0, bev=bev, seg=3, m=m, cut=0.2)
    o.data.transform(T @ Matrix.Translation(c))
    K = T @ Matrix.Translation(c)
    w, h = sx * 0.62, sy * 0.80
    zt = sz / 2

    def f(u, v, e):
        x, y = lerp(-w / 2, w / 2, u), lerp(-h / 2, h / 2, v)
        r = min(1, (0.5 - abs(v - 0.5)) * 12)
        return K @ V((x, y, zt - 0.002 + e * r))

    flutes(f, n, w, pad, m, K @ V((0, 0, 3)), nv=6, per=4)
    q = rounded(
        [
            (-sx / 2 + 0.006, -sy / 2 + 0.006),
            (sx / 2 - 0.006, -sy / 2 + 0.006),
            (sx / 2 - 0.006, sy / 2 - 0.006),
            (-sx / 2 + 0.006, sy / 2 - 0.006),
        ],
        bev,
        5,
    )
    tube(
        [tuple(K @ V((x, y, zt - bev * 0.82))) for x, y in q],
        0.0042,
        'i_leather2',
        6,
        group=G,
        cyclic=True,
        smooth=False,
    )


# ---------- pieces every car has ----------
def dashtop(W, yg, ye, z, m='i_pad', bow=0.030, lip=0.058, rise=0.006, n=34, seam=0.040, fall=0):
    """the padded top: from the glass (yg) to a rolled edge (ye) near the driver"""
    pr = rounded(
        [
            (yg, z - lip),
            (yg, z + rise - fall),
            (lerp(yg, ye, 0.55), z + rise),
            (ye + 0.004, z - 0.001),
            (ye, z - lip * 0.62),
            (ye + 0.014, z - lip),
        ],
        [0, 0.01, 0.25, 0.024, 0.020, 0.012],
        6,
    )
    dy = lambda x: -bow * (abs(x) / W) ** 2.4
    loft(
        [
            [(x, y + (dy(x) if y < yg - 0.02 else dy(x) * 0.5), zz) for y, zz in pr]
            for x in [lerp(-W, W, i / n) for i in range(n + 1)]
        ],
        m,
        caps=True,
    )
    if seam:
        L = [
            (x, ye + seam + dy(x), z + rise * 0.55 + 0.0006)
            for x in [lerp(-W + 0.02, W - 0.02, i / 60) for i in range(61)]
        ]
        stitch(L, lambda p: (0, 0, 1))
        stitch([(x, y + 0.010, zz + 0.0004) for x, y, zz in L], lambda p: (0, 0, 1))
    return dy


def vent(x, y, z, r=0.040, m='i_chrome', tilt=0):
    """a round air vent: a bright ring, a dark well and thin bright bars across it"""
    T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(tilt, 4, 'X')
    turn(
        [(0.004, r + 0.006), (-0.006, r + 0.008), (-0.011, r + 0.004), (-0.011, r - 0.003), (-0.002, r - 0.005)],
        36,
        m,
        'Y',
        (0, 0, 0),
        T=T,
    )
    aim(
        turn([(-0.0022, r - 0.003), (-0.0010, r * 0.5), (-0.0010, 0)], 28, 'i_rubber', 'Y', (0, 0, 0), T=T),
        T @ V((0, -1, 0)),
    )
    for i in range(5):
        h = (i - 2) * r * 0.36
        w = 2 * sqrt(max(0, (r - 0.0035) ** 2 - h * h))
        o = box(w, 0.0035, 0.0030, 0, 0, 0, bev=0.001, seg=1, m=m)
        o.data.transform(T @ Matrix.Translation((0, -0.0062, h)))
    o = box(0.0055, 0.009, 0.015, 0, 0, 0, bev=0.002, seg=1, m=m)
    o.data.transform(T @ Matrix.Translation((0, -0.0100, 0)))


def switch(x, y, z, kind='toggle', m='i_cream'):
    turn([(0.002, 0.011), (-0.004, 0.012), (-0.006, 0.008), (-0.006, 0)], 18, 'i_chrome', 'Y', (x, y, z))
    if kind == 'toggle':
        turn(
            [(0, 0.0030), (-0.018, 0.0042), (-0.021, 0.0030), (-0.022, 0)],
            10,
            'i_chrome',
            'Y',
            (0, 0, 0),
            T=Matrix.Translation((x, y - 0.004, z)) @ Matrix.Rotation(0.35, 4, 'X'),
        )
    else:
        turn(
            [(0, 0.004), (-0.012, 0.004), (-0.013, 0.0105), (-0.024, 0.0115), (-0.028, 0.009), (-0.029, 0)],
            18,
            m,
            'Y',
            (x, y, z),
        )


def radio(x, y, z, w=0.205, h=0.078, tilt=0):
    T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(tilt, 4, 'X')
    A = lambda o: o.data.transform(T)
    A(box(w, 0.020, h, 0, 0.004, 0, bev=0.010, seg=4, m='i_chrome'))
    A(box(w - 0.014, 0.020, h - 0.014, 0, -0.001, 0, bev=0.007, seg=3, m='i_black'))
    A(box(w * 0.52, 0.004, 0.024, 0, -0.012, 0.014, bev=0.003, seg=2, m='i_lamp'))
    for i in range(15):
        A(
            box(
                0.0009,
                0.002,
                0.010 if i % 2 else 0.014,
                lerp(-w * 0.23, w * 0.23, i / 14),
                -0.0145,
                0.014,
                bev=0,
                seg=0,
                m='i_dial',
            )
        )
    A(box(0.0014, 0.002, 0.022, w * 0.07, -0.0150, 0.014, bev=0, seg=0, m='i_red'))
    for i in range(5):
        A(box(0.018, 0.012, 0.012, (i - 2) * 0.0225, -0.013, -0.018, bev=0.0028, seg=2, m='i_cream'))
    for s in (-1, 1):
        turn(
            [(0, 0.017), (-0.004, 0.018), (-0.006, 0.0145), (-0.020, 0.0135), (-0.024, 0.010), (-0.0245, 0)],
            24,
            'i_chrome',
            'Y',
            (s * (w / 2 - 0.024), -0.010, -0.002),
            T=T,
        )


def pod(
    cx,
    cy,
    cz,
    tilt,
    w=0.375,
    h=0.158,
    m='i_pad',
    brow=0.050,
    R=0.052,
    r=0.027,
    face='i_dial',
    rim='i_chrome',
    sep=0.090,
    deep=0.13,
    sew=True,
):
    """a hooded box with two big dials and a small one; returns where the dials are"""
    T = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(-tilt, 4, 'X')
    n = 44

    def out(k, w, h, y, br=0):
        o = []
        for i in range(n):
            a = i / n * 2 * pi
            c, s = cos(a), sin(a)
            e = 2 / 3.6
            x, z = w / 2 * abs(c) ** e * (1 if c > 0 else -1), h / 2 * abs(s) ** e * (1 if s > 0 else -1)
            o.append(tuple(T @ V((x, y - br * ss(-0.5, 0.5, z / h), z))))
        return o

    loft(
        [
            out(0, w * 0.97, h * 0.92, deep),
            out(0, w * 0.985, h * 0.97, deep * 0.54),
            out(0, w, h, 0.010, brow * 0.7),
            out(0, w * 0.998, h * 0.998, -0.006, brow),
            out(0, w * 0.985, h * 0.975, -0.0135, brow * 1.04),
            out(0, w * 0.962, h * 0.935, -0.0130, brow * 1.04),
            out(0, w * 0.945, h * 0.905, -0.004, brow * 0.96),
            out(0, w * 0.935, h * 0.885, 0.022, 0),
        ],
        m,
        to=None,
    )
    o = PARTS[-1]
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    c = T @ V((0, 0.05, 0.0))
    t = o.data.polygons[2 * n]
    if t.normal.dot(t.center - c) < 0:
        o.data.flip_normals()
    P = [out(0, w * 0.94, h * 0.90, 0.020)]
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in P[0]])
    aim(make(bm, 'panel', face, G, fix=False), T @ V((0, -1, 0)))
    st = [
        tuple(T @ V((x, -0.0136 - brow * 1.04 * ss(-0.5, 0.5, z / h), z)))
        for x, z in [
            (
                w / 2 * 0.974 * abs(cos(a)) ** (2 / 3.6) * (1 if cos(a) > 0 else -1),
                h / 2 * 0.955 * abs(sin(a)) ** (2 / 3.6) * (1 if sin(a) > 0 else -1),
            )
            for a in np.linspace(0.35, pi - 0.35, 44)
        ]
    ]
    sew and stitch(st, lambda p: T.to_3x3() @ V((0, -1, 0)), w=0.0010, l=0.0066, gap=0.0052)
    D = []
    for x, z, q in ((-sep, 0.002, R), (sep, 0.002, R), (0, -0.026, r)):
        turn(
            [
                (0.020, q + 0.006),
                (0.004, q + 0.0065),
                (-0.002, q + 0.004),
                (-0.003, q),
                (0.002, q - 0.0035),
                (0.012, q - 0.0045),
            ],
            48,
            rim,
            'Y',
            (x, 0, z),
            T=T,
        )
        c = T @ V((x, 0.011, z))
        D.append([round(c.x, 4), round(c.z, 4), round(-c.y, 4), round(q - 0.0035, 4)])
    for i, c in enumerate(('i_green', 'i_lamp', 'i_red')):
        turn(
            [(0.016, 0.0050), (0.008, 0.0058), (0.005, 0.0040), (0.004, 0)],
            14,
            c,
            'Y',
            ((i - 1) * 0.018, 0, 0.034),
            T=T,
        )
    return D


def column(sw, tilt, y1, z1, key=True, shell='i_black'):
    """shroud, stalks and the key behind the wheel"""
    a = V(sw) + V((0, 0.030, -0.012))
    b = V((sw[0], y1, z1))
    d = (b - a).normalized()
    X = V((1, 0, 0))
    Z = X.cross(d).normalized()
    Z = Z if Z.z > 0 else -Z
    R = []
    for t, w, h in ((0, 0.040, 0.034), (0.04, 0.047, 0.042), (0.5, 0.050, 0.046), (1, 0.056, 0.052)):
        c = a.lerp(b, t)
        R.append([tuple(c + X * w * sg_(cos(q)) + Z * h * sg_(sin(q))) for q in [i / 28 * 2 * pi for i in range(28)]])
    loft(R, shell, caps=True)
    for s in (-1, 1):
        p = a.lerp(b, 0.18)
        tube(
            [
                tuple(p + X * s * 0.03),
                tuple(p + X * s * 0.09 + Z * 0.006 - d * 0.004),
                tuple(p + X * s * 0.150 + Z * 0.016 - d * 0.012),
            ],
            0.0050,
            'i_chrome',
            10,
            group=G,
        )
        q = p + X * s * 0.150 + Z * 0.016 - d * 0.012
        o = turn(
            [(-0.024, 0), (-0.022, 0.0065), (-0.014, 0.0085), (0.014, 0.0085), (0.020, 0.006), (0.021, 0)],
            16,
            'i_black',
            'X',
            (0, 0, 0),
        )
        o.data.transform(Matrix.Translation(q + X * s * 0.012 + Z * 0.002) @ Matrix.Rotation(-0.12 * s, 4, 'Y'))
    if key:
        p = a.lerp(b, 0.62) + X * 0.052
        turn([(-0.002, 0.013), (0.004, 0.013), (0.006, 0.009), (0.006, 0)], 18, 'i_chrome', 'X', tuple(p))
        box(0.026, 0.0035, 0.013, p.x + 0.018, p.y, p.z, bev=0.0012, seg=1, m='i_steel')
        q = p + X * 0.030
        turn(
            [(-0.0012, 0.010), (0.0012, 0.010), (0.0012, 0.0065), (-0.0012, 0.0065), (-0.0012, 0.010)],
            18,
            'i_steel',
            'X',
            (q.x, q.y, q.z - 0.008),
        )
        box(
            0.024,
            0.004,
            0.044,
            q.x + 0.002,
            q.y - 0.004,
            q.z - 0.040,
            bev=0.0018,
            seg=2,
            m='i_leather2',
            rot=(0.12, 0.10, 0.1),
        )


sg_ = lambda c: abs(c) ** 0.62 * (1 if c > 0 else -1)


def spoke(w, r0, r1, dish, bow, a, m='i_ivory', n=7, k=6, t=0.010):
    """one arm of the wheel as a clean grid: w(v) is half its width, dish(v) how far it sits back; rounded across, closed at the back"""
    R = []
    for i in range(n + 1):
        v = lerp(r0, r1, i / n)
        h = w(v)
        q = []
        for j in range(k + 1):
            c = cos(pi * j / k)
            q.append((-h * c, dish(v) - bow * (1 - c * c) ** 0.8, v))
        q += [
            (h * 0.94, dish(v) + t * 0.55, v),
            (h * 0.6, dish(v) + t, v),
            (-h * 0.6, dish(v) + t, v),
            (-h * 0.94, dish(v) + t * 0.55, v),
        ]
        R.append(q)
    o = loft(R, m, group='sw', caps=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    o.data.transform(Matrix.Rotation(a, 4, 'Y'))
    return o


def hub(R, m='i_black', dish=0.034, emblem=True, top=None):
    """the middle of the wheel: a horn button with the four-colour roundel"""
    turn(
        [
            (dish + 0.030, R * 0.62),
            (dish + 0.004, R * 0.80),
            (dish - 0.010, R),
            (dish - 0.022, R * 0.98),
            (dish - 0.028, R * 0.90),
        ],
        40,
        m,
        'Y',
        (0, 0, 0),
        'sw',
    )
    y = dish - 0.028
    turn(
        [(y, R * 0.91), (y - 0.004, R * 0.89), (y - 0.005, R * 0.84), (y - 0.001, R * 0.80)],
        40,
        'i_chrome',
        'Y',
        (0, 0, 0),
        'sw',
    )
    q = R * 0.81
    turn(
        [(y, q), (y - 0.005, q * 0.93), (y - 0.010, q * 0.70), (y - 0.012, q * 0.40), (y - 0.0125, 0)],
        36,
        top or m,
        'Y',
        (0, 0, 0),
        'sw',
    )
    if emblem:
        e = q * 0.74
        turn(
            [(y - 0.0095, e + 0.0025), (y - 0.0122, e + 0.0022), (y - 0.0126, e - 0.0002)],
            36,
            'i_cream',
            'Y',
            (0, 0, 0),
            'sw',
        )
        for k, c in enumerate(('i_gold', 'i_green', 'i_red', 'i_blue')):
            bm = bmesh.new()
            g = 0.0011
            P = [(g, g)] + [(max(g, e * sin(a)), max(g, e * cos(a))) for a in np.linspace(0, pi / 2, 9)]
            bm.faces.new([bm.verts.new((x, y - 0.0132, z)) for x, z in P])
            o = make(bm, 'emblem', c, 'sw', fix=False)
            o.data.transform(Matrix.Rotation(k * pi / 2, 4, 'Y'))
            aim(o, (0, -1, 0))


def windowside(outline, hole, sx, off, m='i_cloth', t=0.022, bev=0.007, gasket=True, inset_=-0.004):
    """the trim round a side window, both sides of the car"""
    for s in (-1, 1):
        slab(
            outline,
            lambda y, z: (s * (sx(y, z) - off), y, z),
            (s, 0, 0),
            t,
            bev,
            2,
            m,
            holes=[inset(ccw(hole), inset_)],
            cut=0.16,
            group=G,
        )
    if gasket:
        for s in (-1, 1):
            tube(
                [(s * (sx(y, z) - off + 0.010), y, z) for y, z in inset(ccw(hole), inset_ - 0.002)],
                0.0055,
                'i_rubber',
                8,
                group=G,
                cyclic=True,
                smooth=False,
            )


def pillars(lo, hi, bulge=0.026, m='i_cloth', n=16, seam=True):
    """the front pillars: lo and hi are (z, x and y of the glass edge, x and y of the door edge)"""
    for s in (-1, 1):
        R = []
        C = []
        for i in range(n + 1):
            t = i / n
            z, xo, yo, xd, yd = [lerp(a, b, t) for a, b in zip(lo, hi)]
            A, D = V((s * xo, yo, z)), V((s * xd, yd, z))
            d = (D - A).normalized()
            N = V((d.y, -d.x, 0))
            N = N if N.y < 0 else -N
            r = [A - N * 0.020 + d * 0.002]
            for k in range(11):
                q = k / 10
                r.append(A.lerp(D, q) + N * bulge * (sin(pi * lerp(0.10, 0.95, q)) ** 0.75))
            r.append(D - N * 0.012)
            R.append([tuple(p) for p in r])
            C.append(tuple(A.lerp(D, 0.30) + N * (bulge * 0.985)))
        loft(R, m, to=(0, -1.2, 1.3), wrap=False)
        if seam:
            stitch(C, lambda p: (-s * 0.4, -1, 0), m='i_thread', w=0.0009, l=0.007, gap=0.006)


def opening(corners, r, f, bead=0.0085, m='i_rubber'):
    """the rubber round the windscreen"""
    P = [(x, z) for x, z in rounded(corners, r, 9)]
    Q = []
    for a, b in zip(P, P[1:] + P[:1]):
        k = max(1, round(math.hypot(b[0] - a[0], b[1] - a[1]) / 0.055))
        Q += [
            tuple(f(lerp(a[0], b[0], i / k), lerp(a[1], b[1], i / k))) for i in range(k)
        ]  # along the curve of the glass
    tube(Q, bead, m, 10, group=G, cyclic=True, smooth=False)
    return Q


def lining(W, y0, y1, z, side, front, m='i_liner', nx=20, ny=24, seams=(-0.02, -0.62, -1.22), z1=None):
    """the roof lining, with sewn seams across it"""
    f = (
        lambda x, y: z
        + (0 if z1 is None else (z1 - z) * ss(y0, y1, y))
        - side * ss(0.72, 1.0, abs(x) / W(y)) ** 1.5
        - front * ss(y0 - 0.20, y0, y) ** 2
    )
    sheet(
        nx,
        ny,
        lambda u, v: (
            lerp(-1, 1, u) * W(lerp(y0, y1, v)),
            lerp(y0, y1, v),
            f(lerp(-1, 1, u) * W(lerp(y0, y1, v)), lerp(y0, y1, v)),
        ),
        m,
        (0, 0, 0),
    )
    for y in seams:
        tube(
            [(x, y, f(x, y) - 0.001) for x in np.linspace(-W(y) * 0.985, W(y) * 0.985, 26)],
            0.0034,
            m,
            6,
            group=G,
            smooth=False,
        )
    return f


def visor(x, y, z, w=0.37, d=0.155, tilt=0.05, m='i_cloth'):
    o = box(w, d, 0.019, 0, 0, 0, bev=0.0085, seg=3, m=m, cut=0.08)
    T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(tilt, 4, 'X')
    o.data.transform(T)
    q = rounded(
        [
            (-w / 2 + 0.010, -d / 2 + 0.010),
            (w / 2 - 0.010, -d / 2 + 0.010),
            (w / 2 - 0.010, d / 2 - 0.010),
            (-w / 2 + 0.010, d / 2 - 0.010),
        ],
        0.02,
        4,
    )
    stitch(
        [tuple(T @ V((lerp(-w / 2 + 0.020, w / 2 - 0.020, i / 24), -d / 2 + 0.010, -0.0096))) for i in range(25)],
        lambda p: (0, 0, -1),
    )
    tube(
        [tuple(T @ V((s, d / 2 + 0.003, 0.002))) for s in (-w / 2 - 0.02, 0, w / 2 + 0.02)],
        0.005,
        'i_chrome',
        8,
        group=G,
    )


GLASS = {}


def mirror_(p, eye, to, w=0.235, h=0.060, stem=None, m='i_black', k=0.85):
    """the looking glass, turned so the driver sees out of the back"""
    p, eye, to = V(p), V(eye), V(to)
    n = ((eye - p).normalized() + (to - p).normalized()).normalized()
    X = V((0, 0, 1)).cross(n).normalized()
    X = X if X.x > 0 else -X
    Z = X.cross(n)
    Z = Z if Z.z > 0 else -Z
    T = Matrix(((*X, 0), (*(-n), 0), (*Z, 0), (0, 0, 0, 1))).transposed()
    T.translation = p
    o = box(w, 0.026, h, 0, 0.006, 0, bev=0.012, seg=3, m=m)
    o.data.transform(T)
    q = rounded(
        [
            (-w / 2 + 0.006, -h / 2 + 0.006),
            (w / 2 - 0.006, -h / 2 + 0.006),
            (w / 2 - 0.006, h / 2 - 0.006),
            (-w / 2 + 0.006, h / 2 - 0.006),
        ],
        0.010,
        5,
    )
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(T @ V((a, -0.0082, b))) for a, b in q])
    aim(make(bm, 'mirror', 'i_glass', G, fix=False), p + n)
    tube([tuple(T @ V((a, -0.0076, b))) for a, b in q], 0.0024, 'i_chrome', 6, group=G, cyclic=True, smooth=False)
    GLASS[0] = (p, n, k)
    if stem:
        a = T @ V((0, 0.016, 0.006))
        tube([tuple(a), tuple(a.lerp(V(stem), 0.5) + V((0, 0.012, 0))), stem], 0.0060, 'i_chrome', 10, group=G)
        turn([(0, 0.020), (-0.006, 0.018), (-0.010, 0.008)], 18, 'i_chrome', 'Z', stem)
    return p, n


def doorglass(p, eye, w, h, yaw=0.12, r=0.018, k=0.75, out=0.05, down=0.03, frame=None):
    """the mirrors outside on the doors get the same looking glass, lying flat in their housings; p is the one on the left"""
    eye = V(eye)
    for i, s in ((1, -1), (2, 1)):
        c = V((-s * p[0], p[1], p[2]))
        f = V((-s * sin(yaw), -cos(yaw), 0))
        X = V((cos(yaw), -s * sin(yaw), 0))
        q = rounded([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], r, 7)
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(c + X * a + V((0, 0, b))) for a, b in q])
        aim(make(bm, 'mirror', 'i_glass', G, fix=False), c + f)
        if frame:
            tube(
                [tuple(c + X * a + V((0, 0, b)) + f * 0.001) for a, b in q],
                0.0026,
                frame,
                6,
                group=G,
                cyclic=True,
                smooth=False,
            )
        GLASS[i] = (c, ((eye - c).normalized() + V((s * out, -1, -down)).normalized()).normalized(), k)


def door(xs, y0, y1, zb, zt, zs, xg, m='paint', ins='i_leather', handle=True, n=10):
    """a door from the inside: padded sill, painted card, pleated insert, arm rest, handle and window crank. y0 front, y1 back; zs sill; xs card; xg glass"""
    for s in (-1, 1):
        P = lambda x, y, z: (s * x, y, z)
        pr = [
            (xg - 0.004, zs - 0.020),
            (xg - 0.006, zs + 0.006),
            (xg - 0.020, zs + 0.016),
            (lerp(xg, xs, 0.5), zs + 0.012),
            (xs - 0.016, zs - 0.004),
            (xs - 0.024, zs - 0.030),
            (xs - 0.014, zs - 0.056),
            (xs + 0.004, zs - 0.064),
        ]
        loft(
            [[P(x, y, z) for x, z in pr] for y in np.linspace(y0, y1, 12)],
            'i_pad',
            to=(0, (y0 + y1) / 2, zs + 0.5),
            wrap=False,
        )
        stitch([P(xs - 0.021, y, zs - 0.046) for y in np.linspace(y0 - 0.01, y1 + 0.01, 30)], lambda p: (-s, 0, -0.2))
        slab(
            rounded([(y0, zb), (y0, zs - 0.058), (y1, zs - 0.058), (y1, zb)], 0.02),
            lambda y, z: P(xs, y, z),
            (s, 0, 0),
            0.02,
            0.008,
            2,
            m,
            cut=0.18,
            group=G,
        )
        a, b, c, d = y0 - 0.05, y1 + 0.05, zb + 0.11, zs - 0.110
        flutes(
            lambda u, v, e: P(xs - 0.003 - e, lerp(a, b, u), lerp(c, d, v)),
            n,
            0,
            0.010,
            ins,
            (0, (a + b) / 2, 0.9),
            nv=4,
            per=4,
        )
        [
            tube([P(xs - 0.004, a, z), P(xs - 0.004, b, z)], 0.0042, 'i_chrome', 8, group=G, smooth=False)
            for z in (c - 0.004, d + 0.004)
        ]
        if handle:
            box(
                0.070,
                0.30,
                0.044,
                s * (xs - 0.040),
                lerp(y0, y1, 0.60),
                lerp(c, d, 0.46),
                bev=0.018,
                seg=4,
                m='i_pad',
                cut=0.08,
            )
            o = box(
                0.014, 0.100, 0.018, s * (xs - 0.030), lerp(y0, y1, 0.26), d - 0.030, bev=0.006, seg=3, m='i_chrome'
            )
            turn(
                [(0, 0.015), (0.018, 0.013), (0.020, 0)],
                18,
                'i_chrome',
                'X',
                P(xs - 0.020 if s > 0 else xs - 0.002, lerp(y0, y1, 0.40), c + 0.035),
            )
            tube(
                [
                    P(xs - 0.022, lerp(y0, y1, 0.40), c + 0.035),
                    P(xs - 0.032, lerp(y0, y1, 0.40) - 0.05, c + 0.055),
                    P(xs - 0.034, lerp(y0, y1, 0.40) - 0.10, c + 0.065),
                ],
                0.0055,
                'i_chrome',
                8,
                group=G,
            )
            turn(
                [(-0.018, 0), (-0.016, 0.010), (0.010, 0.011), (0.014, 0.008), (0.014, 0)],
                16,
                'i_black',
                'X',
                P(xs - 0.050, lerp(y0, y1, 0.40) - 0.10, c + 0.065),
            )
            turn(
                [(-0.012, 0.0035), (0.016, 0.0050), (0.021, 0.0045), (0.023, 0)],
                12,
                'i_chrome',
                'Z',
                P(xs + 0.010, y1 + 0.10, zs + 0.018),
            )


def sunglasses(x, y, z, rot=0, m='i_brass'):
    T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Rotation(-0.20, 4, 'X')
    for s in (-1, 1):
        q = [
            (s * 0.033 + 0.0265 * cos(a) * (1 + 0.10 * sin(a) * s), 0.024 + 0.0225 * sin(a))
            for a in [i / 22 * 2 * pi for i in range(22)]
        ]
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(T @ V((a, 0, b))) for a, b in q])
        aim(make(bm, 'lens', 'i_tint', G, fix=False), T @ V((0, -1, 0.02)))
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(T @ V((a, 0.001, b))) for a, b in q])
        aim(make(bm, 'lens', 'i_tint', G, fix=False), T @ V((0, 1, 0.02)))
        tube([tuple(T @ V((a, 0, b))) for a, b in q], 0.0013, m, 6, group=G, cyclic=True, smooth=False)
        tube(
            [
                tuple(T @ V(p))
                for p in (
                    (s * 0.060, 0, 0.034),
                    (s * 0.066, 0.012, 0.035),
                    (s * 0.067, 0.090, 0.026),
                    (s * 0.066, 0.130, 0.006),
                )
            ],
            0.0013,
            m,
            6,
            group=G,
        )
    tube([tuple(T @ V(p)) for p in ((-0.009, 0, 0.030), (0, -0.001, 0.035), (0.009, 0, 0.030))], 0.0013, m, 6, group=G)


def roadmap(x, y, z, rot, s=1):
    T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Scale(s, 4)
    for i in range(4):
        k = 1 if i % 2 else -1
        bm = bmesh.new()
        a, b = (i - 2) * 0.092, (i - 1) * 0.092
        za, zb = (0.012, 0.001) if k > 0 else (0.001, 0.012)
        bm.faces.new(
            [bm.verts.new(T @ V(p)) for p in ((a, -0.095, za), (b, -0.095, zb), (b, 0.095, zb), (a, 0.095, za))]
        )
        aim(make(bm, 'map', 'i_paper', G, fix=False), T @ V((0, 0, 3)))

    def road(P, m, w):
        for (x0, y0), (x1, y1) in zip(P, P[1:]):
            n = max(1, math.ceil(abs(x1 - x0) / 0.02))
            for i in range(n):
                a, b = V((lerp(x0, x1, i / n), lerp(y0, y1, i / n), 0)), V(
                    (lerp(x0, x1, (i + 1) / n), lerp(y0, y1, (i + 1) / n), 0)
                )
                d = (b - a).normalized()
                c = V((-d.y, d.x, 0)) * w

                def h(p):
                    t = (p.x + 0.184) / 0.092
                    i_ = math.floor(t)
                    f = t - i_
                    return 0.0016 + (lerp(0.012, 0.001, f) if i_ % 2 else lerp(0.001, 0.012, f))

                bm = bmesh.new()
                bm.faces.new([bm.verts.new(T @ V((p.x, p.y, h(p)))) for p in (a - c, b - c, b + c, a + c)])
                aim(make(bm, 'line', m, G, fix=False), T @ V((0, 0, 3)))

    road([(-0.17, -0.06), (-0.09, -0.02), (-0.03, 0.05), (0.05, 0.02), (0.12, 0.06), (0.17, 0.03)], 'i_red', 0.0022)
    road([(-0.15, 0.07), (-0.06, 0.03), (0.02, -0.04), (0.10, -0.03), (0.16, -0.07)], 'i_blue', 0.0018)
    road([(-0.02, -0.09), (0.01, -0.02), (-0.03, 0.05), (-0.01, 0.09)], 'i_gold', 0.0018)


def cactus(x, y, z, s=1):
    turn(
        [
            (0, 0),
            (0, 0.021 * s),
            (0.030 * s, 0.028 * s),
            (0.031 * s, 0.031 * s),
            (0.040 * s, 0.032 * s),
            (0.040 * s, 0.028 * s),
            (0.034 * s, 0.026 * s),
            (0.034 * s, 0),
        ],
        24,
        'i_clay',
        'Z',
        (x, y, z),
    )
    R = []
    n = 40
    for j in range(9):
        t = j / 8 * pi * 0.92
        r = 0.027 * s * sin(min(pi * 0.92, t + 0.12))
        R.append(
            [
                (
                    x + r * (1 + 0.10 * cos(a * 10)) * cos(a),
                    y + r * (1 + 0.10 * cos(a * 10)) * sin(a),
                    z + (0.056 - 0.030 * cos(t)) * s,
                )
                for a in [i / n * 2 * pi for i in range(n)]
            ]
        )
    loft(R, 'i_cactus', caps=True)
    [
        turn(
            [(0, 0.0035 * s), (0.006 * s, 0.009 * s), (0.004 * s, 0.003 * s), (0.004 * s, 0)],
            8,
            'i_flower',
            'Z',
            (x + a * s, y + b * s, z + 0.084 * s),
        )
        for a, b in ((0, 0), (0.011, 0.004), (-0.006, 0.009))
    ]


def compass(p):
    """a brass compass on a cord; it swings, so it is a group of its own"""
    p = V(p)
    g = 'charm'
    T = Matrix.Translation(p)
    tube([tuple(T @ V((0, 0, 0))), tuple(T @ V((0, 0, -0.085)))], 0.0011, 'i_leather2', 6, group=g, smooth=False)
    c = T @ Matrix.Translation((0, 0, -0.108))
    turn(
        [(0.0045, 0), (0.0045, 0.0215), (0.002, 0.0235), (-0.002, 0.0235), (-0.0045, 0.0215), (-0.0030, 0.0195)],
        32,
        'i_brass',
        'Y',
        (0, 0, 0),
        g,
        c,
    )
    turn([(-0.0026, 0.0198), (-0.0028, 0.0182), (-0.0030, 0.0120), (-0.0030, 0)], 28, 'i_cream', 'Y', (0, 0, 0), g, c)
    turn(
        [(-0.003, 0.0045), (0.003, 0.0045), (0.003, 0.0025), (-0.003, 0.0025), (-0.003, 0.0045)],
        14,
        'i_brass',
        'X',
        (0, 0, 0.026),
        g,
        c,
    )
    for a, m in ((0.5, 'i_red'), (0.5 + pi, 'i_dial')):
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(q) for q in ((-0.0024, -0.0042, 0), (0.0024, -0.0042, 0), (0, -0.0042, 0.0155))])
        o = make(bm, 'needle', m, g, fix=False)
        o.data.transform(c @ Matrix.Rotation(a, 4, 'Y'))
        aim(o, c @ V((0, -1, 0)))


def lever(x, y, z, h, lean, m='i_wood', r=0.021, boot=0.045):
    turn(
        [(0, boot * 1.25), (0.012, boot * 1.2), (0.030, boot * 0.75), (0.055, boot * 0.35), (0.075, 0.010)],
        24,
        'i_soft',
        'Z',
        (x, y, z),
    )
    a = V((x, y, z + 0.05))
    b = V((x + lean[0], y + lean[1], z + h))
    tube([tuple(a), tuple(a.lerp(b, 0.5) + V((0, 0.01, 0))), tuple(b)], 0.0065, 'i_chrome', 10, group=G)
    turn(
        [(-r * 0.9, 0), (-r * 0.75, r * 0.55), (-r * 0.2, r), (r * 0.4, r * 0.95), (r * 0.9, r * 0.5), (r * 1.02, 0)],
        24,
        m,
        'Z',
        tuple(b + V((0, 0, r * 0.6))),
    )


def dome(x, y, z):
    turn([(0, 0.052), (-0.007, 0.054), (-0.010, 0.048)], 32, 'i_chrome', 'Z', (x, y, z))
    turn([(-0.008, 0.049), (-0.017, 0.036), (-0.021, 0.016), (-0.0215, 0)], 28, 'i_cream', 'Z', (x, y, z))


# ---------- the finish: shade from what is near, and how much sky each point sees ----------
def clear(me, a):
    """thin glass shades itself black; it should not"""
    ids = {i for i, m in enumerate(me.materials) if m and m.name in ('i_tint', 'i_glass')}
    for f in me.polygons:
        if f.material_index in ids:
            for l in f.loop_indices:
                a.data[l].color = (0.8, 0.8, 0.8, 1)


def unbury(me):
    """points hidden inside another part, and corners of slivers, bake to pure black and smear it over what you can see: give them their neighbours' shade"""
    A, S = me.color_attributes['ao'], me.color_attributes['sky']
    n = len(me.vertices)
    a, s, c = [0.0] * n, [0.0] * n, [0.0] * n
    vi = [l.vertex_index for l in me.loops]
    av = [A.data[i].color[0] for i in range(len(vi))]
    sv = [S.data[i].color[0] for i in range(len(vi))]
    th = {i for i, m in enumerate(me.materials) if m and m.name == 'i_thread'}
    for f in me.polygons:  # big faces count most
        w = min(1.0, f.area / 2e-5) + 1e-4
        for l in f.loop_indices:
            q = vi[l]
            a[q] += av[l] * w
            s[q] += sv[l] * w
            c[q] += w
    a = [x / k if k else 0 for x, k in zip(a, c)]
    s = [x / k if k else 0 for x, k in zip(s, c)]
    bad = {i for i in range(n) if a[i] < 0.13}
    near = [[] for _ in range(n)]
    todo = set(bad)
    for e in me.edges:
        i, j = e.vertices
        near[i].append(j)
        near[j].append(i)
    for _ in range(4):
        fix = {}
        for i in todo:
            q = [j for j in near[i] if j not in todo]
            if q:
                fix[i] = (sum(a[j] for j in q) / len(q) * 0.82, sum(s[j] for j in q) / len(q) * 0.9)
        for i, (x, y) in fix.items():
            a[i], s[i] = x, y
        todo -= set(fix)
        if not fix:
            break
    put = lambda l, x, y: (setattr(A.data[l], 'color', (x, x, x, 1)), setattr(S.data[l], 'color', (y, y, y, 1)))
    for f in me.polygons:
        if f.material_index in th:  # a stitch is lit as one piece
            t = max(max(sv[l] for l in f.loop_indices), max(s[vi[l]] for l in f.loop_indices))
            for l in f.loop_indices:
                put(l, 0.9, t)
        else:
            for l in f.loop_indices:
                q = vi[l]
                if q in bad or f.area < 1.5e-6 or av[l] < 0.45 * a[q]:
                    put(l, a[q], s[q])


def finish2(place):
    objs = finish(sorted({o['g'] for o in PARTS if o['g'] in ('in', 'sw', 'charm')}), sharp=40, ao=False)
    if MODE == 'final':
        SC.render.engine = 'CYCLES'
        SC.cycles.device = 'CPU'
        SC.world = SC.world or bpy.data.worlds.new('w')
        mine = set(objs.values())
        for o in bpy.data.objects:
            if o.type == 'MESH' and o not in mine:
                o.hide_render = o.get('g') in ('fill', 'ws', 'glass', 'wheel', None)
        for g, o in objs.items():
            me = o.data
            bpy.ops.object.select_all(action='DESELECT')
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            SC.render.bake.target = 'VERTEX_COLORS'
            for name, dist, n in (('ao', 0.16, 40), ('sky', 8.0, 96)):
                a = me.color_attributes.new(name, 'FLOAT_COLOR', 'CORNER')
                me.color_attributes.active_color = a
                SC.cycles.samples = n
                SC.world.light_settings.distance = dist
                bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
                clear(me, a)
            unbury(me)
    for g, M in place.items():
        if g in objs:
            objs[g].data.transform(M.inverted())
    return objs


def ship(head, sw, tilt, charm):
    S = Matrix.Translation(sw) @ Matrix.Rotation(-tilt, 4, 'X')
    C = Matrix.Translation(charm)
    for o in PARTS:
        if o['g'] == 'sw':
            o.data.transform(S)
    from collections import Counter

    c = Counter()
    for o in PARTS:
        if o['g'] in ('in', 'sw', 'charm'):
            c[o['g'] + ' ' + o.name.split('.')[0]] += sum(len(f.vertices) - 2 for f in o.data.polygons)
    print('COUNT', sum(c.values()), c.most_common(16))
    objs = finish2({'sw': S, 'charm': C})
    g = lambda p: [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]
    head.update(
        name=CAR + '-in',
        sw=g(sw) + [tilt],
        charm=g(charm),
        glass=[g(GLASS[i][0]) + g(GLASS[i][1]) + [GLASS[i][2]] for i in (0, 1, 2)],
    )
    used = {MATS[m.name]['id'] for o in objs.values() for m in o.data.materials}
    keep = {k: v for k, v in MATS.items() if v['id'] in used}
    MATS.clear()
    MATS.update(keep)
    for i, v in enumerate(MATS.values()):
        v['id'] = i
    export(MODELS + f'{CAR}-in.json', objs, head)


importlib.import_module('in_' + CAR).build(sys.modules['__main__'])
