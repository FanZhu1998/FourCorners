from parts import *


def main(name, FA, RA, WR, head, V, tr=0.80):
    mode = sys.argv[1] if len(sys.argv) > 1 else 'preview'
    if mode == 'preview':
        for o in [o for o in PARTS if o['g'] == 'wheel']:
            for y in (FA, RA):
                for s in (-1, 1):
                    n = bpy.data.objects.new('w', o.data)
                    n.matrix_world = Matrix.Translation((s * tr, y, WR)) @ Matrix.Rotation(0 if s > 0 else pi, 4, 'Z')
                    SC.collection.objects.link(n)
            o.hide_render = True
        for o in bpy.data.objects:
            if o.type == 'MESH':
                for p in o.data.polygons:
                    p.use_smooth = True
                o.data.set_sharp_from_angle(angle=radians(38))
        k = [int(c) for c in sys.argv[2]] if len(sys.argv) > 2 else range(len(V))
        preview(OUT + f'{name}.jpg', [V[i] for i in k], (900, 620), 20)
    elif mode == 'count':
        import collections

        c = collections.Counter()
        for o in PARTS:
            c[o['g'] + ' ' + o.name.split('.')[0]] += sum(len(p.vertices) - 2 for p in o.data.polygons)
        print(c.most_common(16), sum(c.values()))
    else:
        out = sys.argv[2] if len(sys.argv) > 2 else name
        objs = finish(sorted({o['g'] for o in PARTS}))
        export(MODELS + f'{out}.json', objs, head)


import sys


def cabin(
    eye,
    dash,
    sw,
    head,
    pillars,
    side,
    roofz,
    wood=False,
    radio=True,
    rim='leather',
    hornring=False,
    r=0.190,
    tilt=0.42,
    gt=0.62,
    visor=True,
    HEAD=None,
):
    """dash = (y at the glass, y at the edge, height, half width); sw = wheel centre; head = (y, z) of the top edge of the glass; pillars = [(x, y, z) low, (x, y, z) high]; side = (x, z of the window sill, y front, y back)"""
    G = 'cabin'
    ex, ey, ez = eye
    ya, yb, zt, w = dash
    Rb = lambda *a, **k: rbox(*a, group=G, **k)
    # padded top that rolls over the edge, then the painted face with a chrome line
    pr = [
        (ya + 0.02, zt - 0.010),
        (lerp(ya, yb, 0.5), zt + 0.004),
        (yb + 0.045, zt),
        (yb + 0.012, zt - 0.012),
        (yb, zt - 0.038),
        (yb + 0.010, zt - 0.062),
        (yb + 0.05, zt - 0.075),
        (ya + 0.02, zt - 0.075),
    ]
    P = []
    n = 12
    for i in range(n + 1):
        x = lerp(-w, w, i / n)
        P.append((x, -0.030 * (abs(x) / w) ** 2.5, 0))
    sweep(P, pr, 'pad', G, frame=lambda i: (Vector((0, 1, 0)), Vector((0, 0, 1))))
    fy = yb + 0.028
    face = 'wood' if wood else 'paint'
    Rb(2 * w - 0.02, 0.05, 0.235, 0, fy + 0.02, zt - 0.185, bev=0.012, seg=3, m=face, cut=0.3)
    Rb(2 * w - 0.04, 0.012, 0.012, 0, fy - 0.008, zt - 0.085, bev=0.004, seg=2, m='chrome')
    Rb(2 * w - 0.04, 0.16, 0.18, 0, fy + 0.10, zt - 0.38, bev=0.04, seg=3, m='dash')
    # instruments in a hooded pod
    gx, gy, gz = ex, yb + 0.055, zt + 0.040
    Rb(0.335, 0.135, 0.022, gx, gy + 0.050, gz + 0.076, bev=0.010, seg=3, m='pad')
    [Rb(0.022, 0.120, 0.100, gx + s * 0.160, gy + 0.050, gz + 0.030, bev=0.009, seg=3, m='pad') for s in (-1, 1)]
    Rb(0.32, 0.03, 0.12, gx, gy + 0.085, gz + 0.02, bev=0.01, seg=2, m='dash')
    T = Matrix.Translation((gx, gy, gz)) @ Matrix.Rotation(-gt, 4, 'X')
    o = Rb(0.300, 0.020, 0.118, 0, 0.006, 0, bev=0.045, seg=5, m='dash')
    o.data.transform(T)
    gs = []
    for i, (x, q) in enumerate(((-0.083, 0.049), (0.083, 0.049), (0, 0.028))):
        z = 0 if i < 2 else -0.020
        for k in (
            lathe(
                [(-0.004, q * 1.02), (0.004, q * 1.10), (0.009, q * 1.07), (0.009, q * 0.99), (0.002, q * 0.97)],
                30,
                'chrome',
                'Y',
                group=G,
            ),
            lathe([(0.0015, q * 0.99), (0.0015, 0)], 30, 'face', 'Y', group=G),
        ):
            k.data.transform(T @ Matrix.Translation((x, -0.006, z)) @ Matrix.Rotation(pi, 4, 'Z'))
        nt = 13 if i < 2 else 5
        for j in range(nt):
            a = lerp(-2.25, 2.25, j / (nt - 1))
            big = j % 2 == 0
            k = Rb(0.0020 if big else 0.0012, 0.001, q * (0.17 if big else 0.10), 0, 0, 0, bev=0, seg=0, m='ink')
            k.data.transform(
                T
                @ Matrix.Translation((x, -0.0082, z))
                @ Matrix.Rotation(a, 4, 'Y')
                @ Matrix.Translation((0, 0, q * 0.84))
            )
        c = T @ Vector((x, -0.0095, z))
        gs.append([round(c.x, 4), round(c.z, 4), round(-c.y, 4), round(q, 4)])
    # radio, vents, glove box, knobs
    mx = 0 if abs(ex) > 0.2 else 0.1
    if radio:
        Rb(0.215, 0.02, 0.082, mx + 0.02, fy - 0.010, zt - 0.150, bev=0.010, seg=2, m='black')
        Rb(0.125, 0.006, 0.028, mx + 0.02, fy - 0.021, zt - 0.138, bev=0.004, seg=1, m='face')
        for x in (-0.088, 0.088):
            lathe([(0, 0.016), (0.018, 0.015), (0.022, 0.010), (0.022, 0)], 16, 'chrome', 'Y', group=G).data.transform(
                Matrix.Translation((mx + 0.02 + x, fy - 0.020, zt - 0.150)) @ Matrix.Rotation(pi, 4, 'Z')
            )
        for i in range(5):
            Rb(0.020, 0.008, 0.010, mx - 0.028 + i * 0.024, fy - 0.021, zt - 0.170, bev=0.002, seg=1, m='white')
    for x in (mx - 0.20, mx + 0.24, w - 0.12):
        lathe(
            [(-0.004, 0.044), (0.006, 0.046), (0.010, 0.042), (0.010, 0.036), (-0.004, 0.034)],
            24,
            'chrome',
            'Y',
            group=G,
        ).data.transform(Matrix.Translation((x, fy - 0.008, zt - 0.140)) @ Matrix.Rotation(pi, 4, 'Z'))
        [Rb(0.066, 0.010, 0.004, x, fy - 0.008, zt - 0.160 + i * 0.013, bev=0.001, seg=1, m='black') for i in range(4)]
    slab(
        rounded([(0.36, zt - 0.285), (w - 0.20, zt - 0.285), (w - 0.20, zt - 0.105), (0.36, zt - 0.105)], 0.015),
        lambda x, z: (x, fy - 0.012, z),
        (0, 1, 0),
        0.02,
        0.005,
        2,
        face,
        cut=0.3,
        group=G,
    )
    Rb(0.05, 0.014, 0.018, (0.36 + w - 0.20) / 2, fy - 0.020, zt - 0.125, bev=0.005, seg=2, m='chrome')
    for i in range(3):
        lathe([(0, 0.011), (0.016, 0.012), (0.020, 0.008), (0.020, 0)], 12, 'cream', 'Y', group=G).data.transform(
            Matrix.Translation((ex + 0.10 + i * 0.045, fy - 0.010, zt - 0.215)) @ Matrix.Rotation(pi, 4, 'Z')
        )
    # things people leave on a dashboard: a road map and sunglasses
    MP = Matrix.Translation((0.33, yb + 0.15, zt + 0.006)) @ Matrix.Rotation(-0.16, 4, 'Z')
    for i in range(3):
        k = Rb(
            0.108,
            0.185,
            0.0035,
            (i - 1) * 0.109,
            0,
            0.002 + 0.002 * (i % 2),
            bev=0.001,
            seg=1,
            m='cream',
            rot=(0, 0.05 * (1 if i % 2 else -1), 0),
        )
        k.data.transform(MP)
    for x0, y0, x1, y1, c in (
        (-0.15, -0.05, -0.04, 0.03, 'red'),
        (-0.04, 0.03, 0.06, -0.01, 'red'),
        (0.06, -0.01, 0.15, 0.06, 'red'),
        (-0.13, 0.07, 0.02, -0.07, 'canvas2'),
        (0.02, -0.07, 0.13, -0.05, 'canvas2'),
        (-0.10, -0.08, 0.09, 0.08, 'olive'),
    ):
        L = math.hypot(x1 - x0, y1 - y0)
        k = Rb(L, 0.004, 0.001, 0, 0, 0.0095, bev=0, seg=0, m=c)
        k.data.transform(
            MP
            @ Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, 0))
            @ Matrix.Rotation(math.atan2(y1 - y0, x1 - x0), 4, 'Z')
        )
    sx, sy = 0.06, yb + 0.13
    [
        slab(
            rounded(
                [
                    (sx + s * 0.034 - 0.027, zt + 0.006),
                    (sx + s * 0.034 + 0.027, zt + 0.006),
                    (sx + s * 0.034 + 0.024, zt + 0.044),
                    (sx + s * 0.034 - 0.024, zt + 0.044),
                ],
                0.014,
            ),
            lambda x, z: (x, sy, z),
            (0, 1, 0),
            0.003,
            0.001,
            1,
            'tint' if 'tint' in MATS else 'black',
            cut=0.1,
            group=G,
        )
        for s in (-1, 1)
    ]
    [
        tube(
            [
                (sx + s * 0.062, sy, zt + 0.036),
                (sx + s * 0.066, sy + 0.07, zt + 0.032),
                (sx + s * 0.062, sy + 0.13, zt + 0.014),
            ],
            0.0022,
            'black',
            5,
            group=G,
        )
        for s in (-1, 1)
    ]
    tube([(sx - 0.012, sy, zt + 0.036), (sx, sy, zt + 0.040), (sx + 0.012, sy, zt + 0.036)], 0.002, 'black', 5, group=G)
    # pillars, sills, doors, roof lining, visors, mirror
    (lx, ly, lz), (hx, hy, hz) = pillars
    hy0, hz0 = head
    for s in (-1, 1):
        d = Vector((s * (hx - lx), hy - ly, hz - lz))
        m3 = [(-0.030, -0.020), (0.026, -0.026), (0.034, 0.012), (-0.012, 0.030)]
        A1 = Vector((s, 0, 0))
        B1 = d.cross(A1).normalized() * (1 if s > 0 else -1)
        sweep(
            [
                (s * lx, ly - 0.01, lz - 0.02),
                tuple(Vector((s * lx, ly - 0.01, lz)).lerp(Vector((s * hx, hy - 0.01, hz)), 0.5)),
                (s * hx, hy - 0.01, hz + 0.02),
            ],
            rounded(m3, 0.010, 2),
            'cloth',
            G,
            frame=lambda i: (A1, B1),
        )
        X0, zs, yf, yk = side
        Rb(0.075, yf - yk, 0.050, s * (X0 - 0.030), (yf + yk) / 2, zs - 0.010, bev=0.018, seg=3, m='pad', cut=0.4)
        Rb(0.030, yf - yk - 0.04, 0.48, s * (X0 - 0.020), (yf + yk) / 2, zs - 0.27, bev=0.010, seg=2, m=face, cut=0.3)
        Rb(0.075, 0.34, 0.050, s * (X0 - 0.070), (yf + yk) / 2 - 0.08, zs - 0.19, bev=0.020, seg=3, m='leather')
        Rb(0.020, 0.11, 0.022, s * (X0 - 0.045), yf - 0.20, zs - 0.13, bev=0.006, seg=2, m='chrome')
        cyl(0.006, 0.030, 'Z', s * (X0 - 0.030), yk + 0.10, zs + 0.025, 0.002, 8, 'chrome', G)
        if visor:
            Rb(0.36, 0.135, 0.016, s * 0.37, hy0 - 0.085, hz0 + 0.010, bev=0.007, seg=2, m='cloth', rot=(-0.10, 0, 0))
    Rb(2 * hx + 0.05, 0.050, 0.045, 0, hy0 - 0.008, hz0 + 0.022, bev=0.012, seg=2, m='cloth', cut=0.3)
    Rb(2 * hx + 0.06, 1.3, 0.015, 0, hy0 - 0.67, roofz, bev=0.004, seg=1, m='cloth', cut=0.3)
    my, mz = hy0 - 0.045, hz0 - 0.055
    Rb(0.016, 0.016, 0.07, 0, my + 0.025, mz + 0.055, bev=0.004, seg=2, m='black')
    o = Rb(0.230, 0.026, 0.062, 0, 0, 0, bev=0.020, seg=4, m='black')
    MM = Matrix.Translation((0, my, mz)) @ Matrix.Rotation(-0.22, 4, 'Z') @ Matrix.Rotation(-0.12, 4, 'X')
    o.data.transform(MM)
    o = Rb(0.212, 0.003, 0.046, 0, -0.0125, 0, bev=0.001, seg=1, m='mirror')
    o.data.transform(MM)
    # the wheel: a turned rim, three spokes and a horn button
    q = lathe(
        [
            (-0.0135, r - 0.003),
            (-0.0095, r + 0.009),
            (0, r + 0.0135),
            (0.0095, r + 0.009),
            (0.0135, r - 0.003),
            (0.0095, r - 0.012),
            (0, r - 0.0155),
            (-0.0095, r - 0.012),
            (-0.0135, r - 0.003),
        ],
        48,
        rim,
        'Y',
        group='sw',
    )
    for a in ((-1.38, 1.38, pi) if not hornring else (-pi / 2, pi / 2)):
        o = rbox(
            0.026,
            0.010,
            r - 0.03,
            0,
            0.018,
            (r - 0.02) / 2 + 0.02,
            0.004,
            2,
            'chrome' if hornring else 'steel',
            group='sw',
            taper=(0.8, 1),
        )
        o.data.transform(Matrix.Rotation(a, 4, 'Y'))
    lathe(
        [(0.040, 0.030), (0.024, 0.048), (0.004, 0.050), (-0.006, 0.046), (-0.012, 0.030), (-0.014, 0)],
        28,
        'black',
        'Y',
        group='sw',
    )
    lathe([(-0.0135, 0.026), (-0.018, 0.022), (-0.020, 0.010), (-0.0205, 0)], 24, 'chrome', 'Y', group='sw')
    if hornring:
        lathe(
            [(0.004, r * 0.60), (0, r * 0.60 + 0.004), (-0.004, r * 0.60), (0, r * 0.60 - 0.004), (0.004, r * 0.60)],
            36,
            'chrome',
            'Y',
            group='sw',
        )
    cx, cy, cz_ = sw
    tube([(cx, cy + 0.05, cz_ - 0.018), (cx, cy + 0.30, cz_ - 0.13)], 0.030, 'black', 10, group=G, smooth=False)
    [
        tube(
            [
                (cx + s * 0.03, cy + 0.085, cz_ - 0.03),
                (cx + s * 0.10, cy + 0.080, cz_ - 0.015),
                (cx + s * 0.150, cy + 0.070, cz_ + 0.005),
            ],
            0.0055,
            'chrome',
            6,
            group=G,
        )
        for s in (-1, 1)
    ]
    [
        lathe(
            [(-0.018, 0), (-0.012, 0.009), (0.012, 0.009), (0.018, 0)],
            8,
            'black',
            'X',
            cx + s * 0.162,
            cy + 0.068,
            cz_ + 0.008,
            group=G,
        )
        for s in (-1, 1)
    ]
    # a brass compass on a cord
    cyl(0.0014, 0.085, 'Z', 0, 0, -0.0425, 0, 5, 'leather', 'charm')
    lathe(
        [(-0.0045, 0), (-0.0045, 0.021), (-0.002, 0.0235), (0.002, 0.0235), (0.0045, 0.021), (0.0045, 0)],
        24,
        'brass',
        'Y',
        0,
        0,
        -0.112,
        'charm',
    )
    lathe([(-0.0050, 0.0185), (-0.0052, 0)], 22, 'face', 'Y', 0, 0, -0.112, 'charm')
    for a, m in ((0.5, 'needle'), (0.5 + pi, 'ink')):
        o = rbox(0.0045, 0.0008, 0.0155, 0, -0.0060, 0.0075, 0, 0, m, group='charm', taper=(0.1, 1))
        o.data.transform(Matrix.Translation((0, 0, -0.112)) @ Matrix.Rotation(a, 4, 'Y'))
    HEAD.update(
        eye=[ex, ez, -ey],
        sw=[round(sw[0], 4), round(sw[2], 4), round(-sw[1], 4), tilt],
        gauges=gs,
        gt=gt,
        charm=[0, round(mz - 0.03, 4), round(-(my + 0.01), 4)],
    )
