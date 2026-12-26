"""Pieces that more than one vehicle uses: wheels, seats, soft luggage, and the driver's side of the cabin."""

from kit import *


def std_mats():
    mat('paint', 0x2B9C94, 0.9)
    mat('roof', 0xF3EAD6, 0.8)
    mat('black', 0x1A1B1D, 0.22)
    mat('rubber', 0x1C1C1E, 0.05)
    mat('chrome', 0xD6D9DC, 1, 1)
    mat('steel', 0x8D9298, 0.6, 1)
    mat('dark', 0x0C0C0D, 0.02)
    mat('glass', 0x0E1518, 1)
    mat('lens', 0xFFF3DA, 0.9, 0, 2)
    mat('tail', 0xB0140E, 0.9, 0, 1)
    mat('amber', 0xE8820F, 0.9, 0, 3)
    mat('inside', 0x3A2F27, 0.08)
    mat('leather', 0x9A6239, 0.25)
    mat('rim', 0xEFE7D6, 0.55)
    mat('plate', 0xF2EAD2, 0.3)
    mat('plate2', 0x2F6B4F, 0.3)
    mat('white', 0xF1EFE8, 0.45)
    mat('red', 0xC23A26, 0.45)
    mat('canvas', 0xC08A34, 0.04)
    mat('canvas2', 0x3F5D74, 0.04)
    mat('olive', 0x5D6A44, 0.2)
    mat('wood', 0xA9754A, 0.12)
    mat('strap', 0x2A2623, 0.05)
    mat('blanket', 0x9B3F33, 0.03)
    mat('cream', 0xE9DCC0, 0.05)
    mat('curtain', 0xD9A441, 0.02)
    mat('solar', 0x16233F, 0.95)
    mat('kayak', 0xE2641F, 0.6)
    mat('dash', 0x3A332D, 0.12)
    mat('pad', 0x5C4A3A, 0.10)
    mat('face', 0xEFE6CF, 0.05, 0, 4)
    mat('ink', 0x2A221C, 0.02)
    mat('needle', 0xD2341C, 0.1, 0, 4)
    mat('mirror', 0xBFD0DC, 1, 1)
    mat('cloth', 0xCFC3A8, 0.02)
    mat('tint', 0x11181C, 1)
    mat('brass', 0xC99B45, 0.8, 1)


def archer(yc, AZ, AR):
    return lambda a0, a1, n=16: arc(yc, AZ, AR, a0, a1, max(5, round(n * DET)))


def flare(yc, AZ, AR, X, a0, a1, m='black', prof=None, n=26, zmin=0.4, bev=0.006):
    n = max(9, round(n * DET))
    pr = prof or [(-0.055, -0.004), (-0.052, 0.030), (-0.020, 0.058), (0.016, 0.060), (0.030, 0.046), (0.030, -0.004)]
    P, F = [], []
    for i in range(n + 1):
        a = lerp(a0, a1, i / n)
        y, z = yc + cos(a) * (AR + 0.030), AZ + sin(a) * (AR + 0.030)
        P.append((X(y, max(zmin, z)), y, z))
        F.append((Vector((0, cos(a), sin(a))), Vector((1, 0, 0))))
    o = sweep(P, pr, m, frame=lambda i: F[i])
    if bev:
        b = o.modifiers.new('b', 'BEVEL')
        b.width = bev
        b.segments = 1
        b.limit_method = 'ANGLE'
        b.angle_limit = 0.5
    bake(o)
    mirror(o)


def well(yc, AZ, AR, x0=0.52, x1=0.885):
    bm = bmesh.new()
    n = max(8, round(22 * DET))
    A = [
        [
            bm.verts.new((x, yc + cos(a) * (AR - 0.004), AZ + sin(a) * (AR - 0.004)))
            for a in [lerp(-0.3, pi + 0.3, i / n) for i in range(n + 1)]
        ]
        for x in (x0, x1)
    ]
    for i in range(n):
        bm.faces.new((A[0][i], A[0][i + 1], A[1][i + 1], A[1][i]))
    bm.faces.new(A[0])
    o = make(bm, 'well', 'dark', fix=False)
    mirror(o)


def bumper(y, z, s, w, m='black', h=0.085, d=0.075, turn=0.085, flat=0.60, r=0.024):
    pr = rounded([(-d, -h), (d, -h), (d, h), (-d, h)], r, 3)
    P = []
    F = []
    n = max(8, round(18 * DET))
    for i in range(n + 1):
        x = lerp(-w / 2, w / 2, i / n)
        e = max(0, abs(x) - flat) / (w / 2 - flat)
        P.append((x, y - s * turn * e**2, z))
        F.append((Vector((0, 1, 0)), Vector((0, 0, 1))))
    return sweep(P, pr, m, frame=lambda i: F[i])


def roadwheel(r, w, G='wheel', style='cap'):
    """a road tyre with a steel wheel and hub cap (cap), or bright spokes (alloy)"""
    lathe(
        [
            (-w * 0.36, r * 0.60),
            (-w * 0.50, r * 0.67),
            (-w * 0.53, r * 0.80),
            (-w * 0.50, r * 0.92),
            (-w * 0.43, r * 0.975),
            (-w * 0.30, r),
            (-w * 0.27, r),
            (-w * 0.255, r * 0.972),
            (-w * 0.215, r * 0.972),
            (-w * 0.20, r),
            (-w * 0.05, r),
            (-w * 0.035, r * 0.972),
            (w * 0.035, r * 0.972),
            (w * 0.05, r),
            (w * 0.20, r),
            (w * 0.215, r * 0.972),
            (w * 0.255, r * 0.972),
            (w * 0.27, r),
            (w * 0.30, r),
            (w * 0.43, r * 0.975),
            (w * 0.50, r * 0.92),
            (w * 0.53, r * 0.80),
            (w * 0.50, r * 0.67),
            (w * 0.36, r * 0.60),
        ],
        44,
        'rubber',
        'X',
        group=G,
    )
    if style == 'white':
        lathe(
            [(w * 0.515, r * 0.70), (w * 0.536, r * 0.76), (w * 0.534, r * 0.84), (w * 0.512, r * 0.885)],
            40,
            'white',
            'X',
            group=G,
        )
    lathe(
        [
            (w * 0.28, r * 0.60),
            (w * 0.44, r * 0.640),
            (w * 0.48, r * 0.630),
            (w * 0.45, r * 0.595),
            (w * 0.30, r * 0.565),
            (w * 0.24, r * 0.50),
            (w * 0.30, r * 0.40),
            (w * 0.33, r * 0.36),
        ],
        44,
        'rim' if style != 'alloy' else 'chrome',
        'X',
        group=G,
    )
    lathe(
        [
            (w * 0.30, r * 0.43),
            (w * 0.40, r * 0.425),
            (w * 0.455, r * 0.39),
            (w * 0.47, r * 0.30),
            (w * 0.455, r * 0.22),
            (w * 0.49, r * 0.17),
            (w * 0.515, r * 0.10),
            (w * 0.52, 0),
        ],
        32,
        'chrome',
        'X',
        group=G,
    )
    lathe([(-w * 0.36, r * 0.60), (-w * 0.10, r * 0.58), (-w * 0.10, 0)], 24, 'dark', 'X', group=G)


def place(group, to, M4):
    for o in [o for o in PARTS if o['g'] == group]:
        me = o.data.copy()
        me.transform(M4)
        n = bpy.data.objects.new('copy', me)
        SC.collection.objects.link(n)
        n['g'] = to
        PARTS.append(n)


def seat(x, y, z=0.84, w=0.50, m='leather', back=0.60, head=True):
    rbox(w, 0.50, 0.16, x, y, z, 0.05, 4, m)
    rbox(w * 0.94, 0.15, back, x, y - 0.27, z + 0.34, 0.055, 4, m, (0.20, 0, 0))
    if head:
        rbox(w * 0.50, 0.09, 0.17, x, y - 0.385, z + 0.40 + back / 2, 0.035, 4, m, (0.12, 0, 0))


def strap(x, y, w, h, z, axis='y', r=0.02, m='strap', bw=0.032):
    p = rounded([(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], r, 2)
    pts = [(x + a, y, z + b) if axis == 'y' else (x, y + a, z + b) for a, b in p]
    pts.append(pts[0])
    d = Vector((0, 1, 0)) if axis == 'y' else Vector((1, 0, 0))
    c = Vector((x, y, z + h / 2))
    return sweep(
        pts,
        [(-bw / 2, -0.003), (bw / 2, -0.003), (bw / 2, 0.004), (-bw / 2, 0.004)],
        m,
        frame=lambda i: (d, (Vector(pts[i]) - c - d * (Vector(pts[i]) - c).dot(d)).normalized()),
    )


def duffel(x, y, z, l, r, m, seed, rot=0):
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
    o.matrix_world = Matrix.Translation((x, y, z + r * 0.90)) @ Matrix.Rotation(rot, 4, 'Z')
    bake(o)
    for k in (-0.24, 0.24):
        q = []
        for a in np.linspace(-0.35, pi + 0.35, round(5 + 7 * DET)):
            v = Vector((cos(a) * (r * 1.05 + 0.012), k * l, sin(a) * (r * 1.01 + 0.012) * (0.92 if sin(a) < 0 else 1)))
            v.rotate(Matrix.Rotation(rot, 3, 'Z'))
            q.append(v + Vector((x, y, z + r * 0.90)))
        ax = Vector((0, 1, 0))
        ax.rotate(Matrix.Rotation(rot, 3, 'Z'))
        c = Vector((x, y, z + r * 0.9))
        sweep(
            [tuple(v) for v in q],
            [(-0.018, -0.004), (0.018, -0.004), (0.018, 0.004), (-0.018, 0.004)],
            'strap',
            frame=lambda i: (ax, (q[i] - c - ax * (q[i] - c).dot(ax)).normalized()),
        )


def suitcase(x, y, z, w, l, h, m='leather', rot=0):
    rbox(w, l, h, x, y, z + h / 2, 0.035, 4, m, (0, 0, rot), cut=0.16)
    rbox(w + 0.012, l + 0.012, 0.018, x, y, z + h * 0.55, 0.005, 1, 'strap', (0, 0, rot))
    for k in (-0.28, 0.28):
        c, s = cos(rot), sin(rot)
        rbox(0.035, l + 0.016, h + 0.014, x + k * w * c, y + k * w * s, z + h / 2, 0.036, 3, 'strap', (0, 0, rot))


def wrap(W, Y, r, sgn=1, bow=0.05, ref=0.85):
    """the front or back of a body that turns round its corners. s runs along it from the middle, in metres"""
    a0 = W(ref) - r
    q = r * pi / 2

    def at(s, z):
        w = W(z)
        a = w - r
        k = abs(s)
        g = 1 if s >= 0 else -1
        if k <= a0:
            x, y, th = k * a / a0, 0, 0
        elif k <= a0 + q:
            th = (k - a0) / r
            x, y = a + r * sin(th), r * (1 - cos(th))
        else:
            th = pi / 2
            x, y = w, r + (k - a0 - q)
        return g * x, sgn * (Y(z) - y - bow * min(1, x / w) ** 2 * cos(th)), th, g

    def f(s, z):
        x, y, th, g = at(s, z)
        return (x, y, z)

    def n(s, z):
        x, y, th, g = at(s, z)
        return Vector((-g * sin(th), -sgn * cos(th), 0))

    f.end = a0 + q
    f.a0 = a0
    return f, n
