"""The camper: a honey-wood dash, an ivory wheel lying nearly flat, a striped blanket along the window and a pine ceiling."""


def build(K):
    globals().update({k: getattr(K, k) for k in dir(K) if not k.startswith('__')})
    mats(pad=0x4A3226, leather=0x9C6238, liner=0xE8DFCA, wood=0xA9632F)
    X = B.X
    mat('i_ivory', 0xE8DAB8, 0.60)
    mat('i_pine', 0xCF9F63, 0.30, 0, 7)
    mat('i_s1', 0xB4452B, 0.03, 0, 6)
    mat('i_s2', 0xEAD9B6, 0.03, 0, 6)
    mat('i_s3', 0x2B7F88, 0.03, 0, 6)
    mat('i_s4', 0xDF9B34, 0.03, 0, 6)
    mat('i_s5', 0x4A2A20, 0.03, 0, 6)
    mat('i_enamel', 0xF3F1EA, 0.85)
    mat('i_navy', 0x27507C, 0.85)
    mat('i_stem', 0x5D7D3F, 0.05)
    mat('i_turq', 0x2B9AA0, 0.7)
    mat('i_bulb', 0xFFD58A, 0.5, 0, 4)
    eye = V((-0.385, 1.19, 1.54))
    cx = -0.40
    fu, ny = B.fu, B.ny
    I = lambda s, z, e=0.05: V(fu(s, z)) + V(ny(s, z)) * e
    se = fu.end - 0.02
    # ---- windscreen, pillars, a pine ceiling ----
    opening(
        [(-0.815, 1.200), (0.815, 1.200), (0.775, 1.806), (-0.775, 1.806)], 0.09, lambda s, z: tuple(I(s, z, 0.040))
    )
    zc = 1.878
    g0, g1 = I(0.812, 1.150, 0.044), I(0.772, 1.880, 0.044)
    pillars(
        (1.150, g0.x, g0.y, X(0, 1.150) - 0.048, B.ap(1.150) - 0.055),
        (1.880, g1.x, g1.y, X(0, 1.880) - 0.050, B.ap(1.880) - 0.055),
        bulge=0.020,
    )
    yf = lambda x: 1.905 - 0.045 * (x / 0.8) ** 2
    sheet(
        26,
        4,
        lambda u, v: (lambda p, q: tuple(p.lerp(q, v) - V((0, 0.010 * sin(pi * v), 0))))(
            I(lerp(-0.80, 0.80, u), 1.800, 0.048), V((lerp(-0.735, 0.735, u), yf(lerp(-0.735, 0.735, u)) - 0.012, zc))
        ),
        'i_cloth',
        (0, 0, 1.2),
    )
    n = 13
    W = lambda y: 0.772 + 0 * y
    for i in range(n):  # planks, with a groove between them
        a, b = lerp(-W(0), W(0), i / n), lerp(-W(0), W(0), (i + 1) / n)
        arch = lambda x: zc - 0.030 * abs(x / 0.78) ** 2.2
        m = 'i_pine' if i % 3 else 'i_wood2'
        loft(
            [
                [
                    (x, y, arch(x) + d)
                    for x, d in ((a, 0.006), (a + 0.004, 0), ((a + b) / 2, 0), (b - 0.004, 0), (b, 0.006))
                ]
                for y in (min(yf(a), yf(b)), 1.5, 1.0, 0.4, -0.3, -1.1, -2.27)
            ],
            m,
            (0, 0, 0),
            wrap=False,
        )
    for y in (1.02, 0.02, -1.02):
        tube(
            [(x, y, zc - 0.030 * abs(x / 0.78) ** 2.2 - 0.004) for x in np.linspace(-0.77, 0.77, 20)],
            0.008,
            'i_wood',
            8,
            group=G,
            smooth=False,
        )
    tube(
        [(x, yf(x) - 0.016, zc - 0.008 - 0.030 * abs(x / 0.78) ** 2.2) for x in np.linspace(-0.76, 0.76, 26)],
        0.012,
        'i_wood',
        8,
        group=G,
        smooth=False,
    )
    m_, n_ = mirror_((-0.085, 1.868, 1.712), eye, (0, -2.36, 1.60), stem=(-0.065, 1.905, 1.822), k=0.5)
    charm = tuple(m_ + V((0.055, -0.012, -0.030)))
    beads(charm)
    doorglass((-1.0688, 1.9172, 1.38), eye, 0.114, 0.218)
    # little lamps along the top of the window
    P = []
    H = [lerp(-0.70, 0.70, i / 7) for i in range(8)]
    for a, b in zip(H, H[1:]):
        P += [
            (
                lerp(a, b, t),
                yf(lerp(a, b, t)) - 0.020,
                1.846 - 0.030 * abs(lerp(a, b, t) / 0.78) ** 2.2 - 0.024 * (1 - (2 * t - 1) ** 2),
            )
            for t in (0, 0.25, 0.5, 0.75)
        ]
    P.append((H[-1], yf(H[-1]) - 0.020, 1.824))
    tube(P, 0.0016, 'i_dial', 5, group=G, smooth=False)
    for i, p in enumerate(P):
        if i % 2 == 0:
            turn([(0.004, 0.0035), (-0.004, 0.0042), (-0.005, 0.0026)], 8, 'i_dial', 'Z', p)
            turn(
                [(-0.004, 0.0026), (-0.010, 0.0060), (-0.017, 0.0066), (-0.023, 0.0040), (-0.025, 0)],
                10,
                'i_bulb',
                'Z',
                p,
            )
    # ---- dashboard: a shelf under the glass, a striped blanket on it, a wooden face leaning back ----
    ye = lambda x: 2.092 - 0.030 * abs(x / 0.86) ** 3
    zt = 1.160
    ns = 44
    S = [lerp(-se, se, i / ns) for i in range(ns + 1)]
    O = [I(s, zt, 0.052) for s in S]
    N = [V((o.x * 0.985, min(ye(o.x), o.y - 0.012), zt + 0.004)) for o in O]
    loft(
        [
            [
                tuple(o),
                tuple(o.lerp(q, 0.5)),
                tuple(q),
                tuple(q + V((0, -0.012, -0.006))),
                tuple(q + V((0, -0.017, -0.016))),
                tuple(q + V((0, -0.014, -0.030))),
                tuple(q + V((0, 0.004, -0.036))),
            ]
            for o, q in zip(O, N)
        ],
        'i_pad',
        (0, 0, 2.2),
        wrap=False,
    )
    st = [
        ('i_s5', 0.10),
        ('i_s1', 0.13),
        ('i_s4', 0.05),
        ('i_s2', 0.11),
        ('i_s3', 0.09),
        ('i_s2', 0.05),
        ('i_s1', 0.06),
        ('i_s2', 0.05),
        ('i_s3', 0.09),
        ('i_s2', 0.11),
        ('i_s4', 0.05),
        ('i_s1', 0.13),
        ('i_s5', 0.08),
    ]
    v = 0.06
    tot = sum(w for _, w in st)
    S2 = [i for i in range(3, ns - 2)]
    for m, w in st:
        a, v = v, v + w / tot * 0.94
        loft(
            [
                [tuple(O[i].lerp(N[i], t) + V((0, 0, 0.0045 + 0.0014 * sin(i * 1.3 + t * 5)))) for t in (a, v)]
                for i in S2
            ],
            m,
            (0, 0, 2.4),
            wrap=False,
        )
    loft(
        [
            [tuple(I(q, z, e)) for z, e in ((1.206, 0.040), (1.196, 0.047), (1.180, 0.050), (zt - 0.006, 0.050))]
            for q in np.linspace(-se, se, 50)
        ],
        'i_pad',
        (0, 0, 1.5),
        wrap=False,
    )  # what closes the gap under the glass
    for m, r0, r1 in (('i_s5', 0, 0.012), ('i_s1', 0.012, 0.026), ('i_s2', 0.026, 0.036)):  # and over the edge
        R = lambda q, t: q + (
            V((0, -0.0125 * min(1, t / 0.010), 0.0040 - 0.012 * max(0, min(1, (t - 0.002) / 0.012))))
            if t < 0.014
            else V((0, -0.0195, -0.008 - (t - 0.014)))
        )
        loft([[tuple(R(N[i], t)) for t in (r0, (r0 + r1) / 2, r1)] for i in S2], m, (0, 0, 1.4), wrap=False)
    bm = bmesh.new()
    for k in range(230):  # the fringe
        t = k / 229 * (len(S2) - 1)
        i = min(int(t), len(S2) - 2)
        q = N[S2[i]].lerp(N[S2[i + 1]], t - i)
        d = random.uniform(-0.0016, 0.0016)
        bm.faces.new(
            [
                bm.verts.new(q + V(p))
                for p in (
                    (-0.0013, -0.0195, -0.029),
                    (0.0013, -0.0195, -0.029),
                    (0.0011 + d, -0.0200, -0.046),
                    (-0.0011 + d, -0.0200, -0.046),
                )
            ]
        )
    aim(make(bm, 'fringe', 'i_s2', G, fix=False), (0, 0, 1.4))
    bow = lambda x: -0.034 * abs(x / 0.86) ** 3
    tl = 0.30
    z0, z1 = 0.952, 1.128
    fy = lambda x, z: 2.030 + (z - z0) * tl + bow(x)
    FA = lambda x, z: (x, fy(x, z), z)
    gt = math.atan(tl)
    slab(
        rounded([(-0.850, z0), (0.850, z0), (0.850, z1), (-0.850, z1)], 0.010),
        FA,
        (0, 1, 0),
        0.03,
        0.005,
        2,
        'i_wood',
        cut=0.11,
        group=G,
    )
    for z in (z0 + 0.006, z1 - 0.006):
        tube(
            [(x, fy(x, z) - 0.002, z) for x in np.linspace(-0.846, 0.846, 40)],
            0.0036,
            'i_chrome',
            8,
            group=G,
            smooth=False,
        )
    T = lambda x, z, e=0: Matrix.Translation(V(FA(x, z)) + V((0, -cos(gt), sin(gt))) * e) @ Matrix.Rotation(-gt, 4, 'X')

    def gauge(x, z, R):
        turn(
            [(0, R + 0.010), (-0.005, R + 0.0115), (-0.010, R + 0.008), (-0.0105, R + 0.001), (-0.004, R - 0.003)],
            52,
            'i_chrome',
            'Y',
            (0, 0, 0),
            T=T(x, z),
        )
        turn([(-0.0012, R), (-0.0012, 0)], 36, 'i_dial', 'Y', (0, 0, 0), T=T(x, z))
        c = T(x, z) @ V((0, -0.0028, 0))
        return [round(c.x, 4), round(c.z, 4), round(-c.y, 4), round(R - 0.002, 4)]

    zg = 1.046
    D = [gauge(cx, zg, 0.058), gauge(cx + 0.148, zg, 0.042), gauge(cx - 0.142, zg, 0.036)]
    for i, c in enumerate(('i_green', 'i_lamp', 'i_red')):
        turn(
            [(0, 0.0062), (-0.004, 0.0062), (-0.006, 0.0045), (-0.0072, 0)],
            14,
            c,
            'Y',
            (0, 0, 0),
            T=T(cx - 0.073, zg + (i - 1) * 0.022),
        )
    A = lambda o, M: o.data.transform(M)
    for x in (-0.735, 0.735):
        vent(*T(x, 1.045).translation, r=0.036, tilt=-gt)
    for x in (cx + 0.220, cx + 0.256):
        turn(
            [
                (0, 0.012),
                (-0.004, 0.012),
                (-0.006, 0.005),
                (-0.016, 0.005),
                (-0.018, 0.0125),
                (-0.028, 0.0130),
                (-0.032, 0.010),
                (-0.033, 0),
            ],
            20,
            'i_ivory',
            'Y',
            (0, 0, 0),
            T=T(x, 1.046),
        )
    r0 = V(T(0.055, 1.046).translation)
    radio(r0.x, r0.y, r0.z, tilt=-gt)
    box(0.020, 0.014, 0.020, *(T(0.200, 1.075, 0.006).translation), bev=0.004, seg=2, m='i_ivory')
    box(0.020, 0.014, 0.020, *(T(0.200, 1.020, 0.006).translation), bev=0.004, seg=2, m='i_ivory')
    gl = rounded([(0.290, 0.975), (0.640, 0.975), (0.640, 1.108), (0.290, 1.108)], 0.016)
    tube([tuple(V(FA(x, z)) + V((0, -0.0005, 0))) for x, z in gl + gl[:1]], 0.0022, 'i_dial', 6, group=G, smooth=False)
    turn([(0, 0.011), (-0.006, 0.012), (-0.016, 0.010), (-0.018, 0)], 20, 'i_chrome', 'Y', (0, 0, 0), T=T(0.465, 1.085))
    tube(
        [
            tuple(T(0.375, 1.020) @ V(p))
            for p in (
                (0, 0, 0),
                (0.004, -0.026, 0),
                (0.03, -0.032, 0),
                (0.15, -0.032, 0),
                (0.176, -0.026, 0),
                (0.18, 0, 0),
            )
        ],
        0.0075,
        'i_chrome',
        10,
        group=G,
    )
    # a shelf below, with a wooden lip
    box(1.62, 0.30, 0.016, 0, 2.13, 0.872, bev=0.005, seg=2, m='i_cloth')
    box(1.64, 0.020, 0.048, 0, 1.978, 0.885, bev=0.007, seg=3, m='i_wood', cut=0.3)
    box(1.64, 0.03, 0.42, 0, 2.26, 0.74, bev=0.01, seg=1, m='i_carpet', cut=0.25)
    box(0.19, 0.13, 0.036, 0.28, 2.06, 0.899, bev=0.004, seg=2, m='i_s3', rot=(0, 0, 0.2))
    box(0.16, 0.11, 0.030, 0.27, 2.055, 0.932, bev=0.004, seg=2, m='i_s4', rot=(0, 0, 0.05))
    # what stands on it
    p = O[ns // 2].lerp(N[ns // 2], 0.52)
    mug(0.075, p.y, zt + 0.008)
    vase(-0.085, p.y + 0.02, zt + 0.006)
    sunglasses(-0.640, 2.128, zt + 0.012, 0.12)
    roadmap(0.44, p.y - 0.012, zt + 0.010, 0.06)
    Tc = Matrix.Translation((-0.215, 2.196, 1.212)) @ Matrix.Rotation(0.10, 4, 'Z') @ Matrix.Rotation(-0.40, 4, 'X')
    # ---- wheel ----
    sw, tilt, r = (cx, 1.905, 1.060), 1.12, 0.178
    column(sw, tilt, 2.070, 0.832)
    ring(r, 0.0118, 0.0125, 'i_ivory', 76, 14)
    for a in (pi / 2 + 0.20, -pi / 2 - 0.20):
        spoke(
            lambda v: lerp(0.031, 0.0165, ss(0.030, 0.125, v)) + 0.004 * ss(0.13, r, v),
            0.030,
            r - 0.006,
            lambda v: lerp(0.030, 0.002, ss(0.04, r - 0.01, v)),
            0.0085,
            a,
        )
    hub(0.050, 'i_ivory', 0.030, top='i_black')
    # ---- doors and walls ----
    fr = lambda y0, y1, a=1.150, b=1.862: rounded([(y0(a), a), (y0(b), b), (y1, b), (y1, a)], 0.01)
    windowside(fr(lambda z: B.ap(z) - 0.030, 0.950), B.fw, X, 0.050)
    windowside(fr(lambda z: 0.925, -0.470), B.mw, X, 0.050, m='i_cloth', gasket=False)
    windowside(fr(lambda z: -0.495, -2.17), B.rw, X, 0.050, gasket=False)
    door(0.868, 1.955, 0.955, 0.70, 1.86, 1.168, 0.892, m='i_cloth', ins='i_leather', n=12)
    xw = lambda y, z: X(y, z) - 0.050
    for s in (-1, 1):
        loft(
            [
                [
                    (s * (X(0, z) - 0.050 + a), y, z)
                    for a, y in (
                        (0.02, 0.985),
                        (-0.004, 0.980),
                        (-0.022, 0.962),
                        (-0.026, 0.938),
                        (-0.022, 0.914),
                        (-0.004, 0.896),
                        (0.02, 0.890),
                    )
                ]
                for z in np.linspace(0.76, 1.866, 12)
            ],
            'i_wood',
            to=(0, 0.938, 1.3),
            wrap=False,
        )
        slab(
            rounded([(0.90, 0.76), (0.90, 1.166), (-2.20, 1.166), (-2.20, 0.76)], 0.01),
            lambda y, z: (s * xw(y, z), y, z),
            (s, 0, 0),
            0.02,
            0.004,
            1,
            'i_pine',
            cut=0.35,
            group=G,
        )
        tube(
            [(s * (xw(0, 1.166) - 0.004), y, 1.166) for y in (0.90, -0.6, -2.2)],
            0.011,
            'i_wood',
            8,
            group=G,
            smooth=False,
        )
        box(0.05, 3.1, 0.05, s * 0.775, -0.70, 1.842, bev=0.012, seg=2, m='i_wood', cut=0.8)
    slab(
        rounded([(-0.79, 1.15), (0.79, 1.15), (0.77, 1.87), (-0.77, 1.87)], 0.03),
        lambda x, z: (x, -2.262 - (1.15 - z) * 0.115 * -1 * -1, z),
        (0, -1, 0),
        0.02,
        0.008,
        2,
        'i_cloth',
        holes=[rounded([(-0.640, 1.215), (0.640, 1.215), (0.600, 1.780), (-0.600, 1.780)], 0.09)],
        cut=0.2,
        group=G,
    )
    slab(
        rounded([(-0.86, 0.76), (0.86, 0.76), (0.86, 1.16), (-0.86, 1.16)], 0.02),
        lambda x, z: (x, -2.27, z),
        (0, -1, 0),
        0.02,
        0.006,
        1,
        'i_pine',
        cut=0.4,
        group=G,
    )
    for s in (-1, 1):
        q = [I(s * v, zt, 0.046) for v in np.linspace(0.80, B.fu.end, 6)]
        loft(
            [[(p.x, p.y, z) for p in q] + [(s * xw(0, z), 1.90, z)] for z in (0.76, 0.95, 1.10, zt + 0.012)],
            'i_pine',
            (0, 1.4, 1.3),
            wrap=False,
        )
        lo, hi = I(s * 0.842, 1.330, 0.040), I(s * 0.832, 1.650, 0.040)
        dd = V((-s * 0.60, -0.80, 0))
        lo += V((s * 0.020, -0.085, 0))
        hi += V((s * 0.020, -0.085, 0))
        tube(
            curvepts(
                [
                    tuple(lo + dd * 0.012),
                    tuple(lo + dd * 0.085 + V((0, -0.004, 0.034))),
                    tuple(lo.lerp(hi, 0.5) + dd * 0.094),
                    tuple(hi + dd * 0.085 + V((0, 0.004, -0.034))),
                    tuple(hi + dd * 0.012),
                ],
                26,
            ),
            0.0100,
            'i_leather2',
            12,
            group=G,
            smooth=False,
        )
        [
            turn(
                [(0.010, 0.022), (-0.008, 0.021), (-0.018, 0.013)],
                18,
                'i_chrome',
                'Y',
                (0, 0, 0),
                T=Matrix.Translation(p + dd * 0.020) @ Matrix.Rotation(-s * 0.64 * -1, 4, 'Z'),
            )
            for p in (lo, hi)
        ]
    # ---- the living room ----
    for s in (-1, 1):  # curtains on a wooden rod
        tube(
            [(s * (X(0, 1.828) - 0.078), y, 1.828) for y in (0.86, -0.55, -2.10)],
            0.006,
            'i_brass',
            8,
            group=G,
            smooth=False,
        )
        for a, b in ((0.825, 0.545), (-0.100, -0.385), (-0.590, -0.875), (-1.700, -1.985)):
            m = 34
            loft(
                [
                    [
                        (
                            s * (X(0, z) - 0.076 + (0.013 if z < 1.8 else 0.009) * sin(i * 1.25)),
                            lerp(a, b, i / m)
                            + (0.5 * (a + b) - lerp(a, b, i / m)) * 0.10 * sin(pi * (z - 1.16) / 0.68),
                            z,
                        )
                        for i in range(m + 1)
                    ]
                    for z in (1.170, 1.240, 1.255, 1.300, 1.315, 1.55, 1.80, 1.846)
                ],
                'i_s2',
                (0, 0, 1.5),
                wrap=False,
            )
            for z0_, z1_, mm in ((1.240, 1.255, 'i_s1'), (1.300, 1.315, 'i_s3')):
                loft(
                    [
                        [
                            (
                                s * (X(0, z) - 0.0775 + 0.013 * sin(i * 1.25)),
                                lerp(a, b, i / m)
                                + (0.5 * (a + b) - lerp(a, b, i / m)) * 0.10 * sin(pi * (z - 1.16) / 0.68),
                                z,
                            )
                            for i in range(m + 1)
                        ]
                        for z in (z0_, z1_)
                    ],
                    mm,
                    (0, 0, 1.5),
                    wrap=False,
                )
    sheet(10, 24, lambda u, v: (lerp(-0.87, 0.87, u), lerp(2.24, -2.27, v), 0.766), 'i_carpet', (0, 0, 1.4))
    for x, w in ((-0.52, 0.05), (-0.43, 0.07), (-0.32, 0.06)):
        box(w, 0.016, 0.062, x, 2.085, 0.835, bev=0.006, seg=2, m='i_soft', rot=(-0.5, 0, 0))
    lever(-0.02, 1.66, 0.766, 0.36, (-0.01, -0.05), 'i_ivory', 0.019)
    for x in (-0.41, 0.41):
        R = Matrix.Rotation(pi / 2 + 0.20, 4, 'X')
        cushion((x, 1.13, 0.885), 0.50, 0.50, 0.15, m='i_s2')
        cushion((0, 0, 0), 0.48, 0.58, 0.12, m='i_s2', T=Matrix.Translation((x, 0.845, 1.175)) @ R)
        box(0.46, 0.46, 0.10, x, 1.12, 0.80, bev=0.02, seg=2, m='i_wood')
    box(0.40, 1.52, 0.42, 0.625, -0.80, 0.975, bev=0.010, seg=2, m='i_pine', cut=0.4)
    box(0.43, 1.56, 0.028, 0.620, -0.80, 1.196, bev=0.008, seg=2, m='i_wood', cut=0.4)
    for y in (-0.28, -0.80, -1.32):
        q = rounded([(y - 0.23, 0.82), (y + 0.23, 0.82), (y + 0.23, 1.15), (y - 0.23, 1.15)], 0.012)
        tube([(0.4235, a, b) for a, b in q + q[:1]], 0.0025, 'i_wood', 6, group=G, smooth=False)
        turn([(0, 0.008), (-0.016, 0.012), (-0.020, 0)], 14, 'i_brass', 'X', (0.425, y + 0.18, 1.10))
    turn(
        [(0, 0.115), (0.006, 0.120), (0.010, 0.110), (-0.012, 0.095), (-0.030, 0.040), (-0.030, 0)],
        32,
        'i_steel',
        'Z',
        (0.62, -0.35, 1.206),
    )
    turn(
        [(0, 0.060), (0.002, 0.064), (0.085, 0.070), (0.090, 0.066), (0.012, 0.050), (0.012, 0)],
        26,
        'i_navy',
        'Z',
        (0.60, -1.05, 1.212),
    )
    box(1.12, 0.62, 0.34, -0.255, -1.20, 0.935, bev=0.012, seg=2, m='i_pine', cut=0.4)
    cushion((-0.255, -1.18, 1.165), 1.12, 0.64, 0.13, n=10, m='i_s2')
    cushion(
        (0, 0, 0),
        1.12,
        0.52,
        0.12,
        n=10,
        m='i_s2',
        T=Matrix.Translation((-0.255, -1.53, 1.42)) @ Matrix.Rotation(pi / 2 + 0.18, 4, 'X'),
    )
    z = -0.36
    for m, w in (
        ('i_s5', 0.05),
        ('i_s1', 0.08),
        ('i_s4', 0.03),
        ('i_s2', 0.05),
        ('i_s3', 0.08),
        ('i_s2', 0.05),
        ('i_s4', 0.03),
        ('i_s1', 0.08),
        ('i_s5', 0.05),
    ):  # a blanket over the bench
        loft(
            [
                [(-0.62 + z + w * t + 0.36, y, h) for t in (0, 1)]
                for y, h in (
                    (-0.840, 0.98),
                    (-0.832, 1.20),
                    (-0.86, 1.246),
                    (-1.2, 1.250),
                    (-1.42, 1.262),
                    (-1.466, 1.36),
                    (-1.50, 1.60),
                    (-1.56, 1.690),
                    (-1.62, 1.660),
                    (-1.63, 1.45),
                )
            ],
            m,
            (-0.4, -0.4, 1.9),
            wrap=False,
        )
        z += w
    c = Tc.translation
    a, b = I(0, 1.200, 0.04), I(0, 1.806, 0.04)
    ship(
        {
            'dials': [D[0], D[1], D[2]],
            'gt': round(gt, 4),
            'card': [round(c.x, 4), round(c.z, 4), round(-c.y, 4), 0.10, 0.40],
            'ws': [[1.206, -round(a.y, 4), 0.800], [1.800, -round(b.y, 4), 0.735]],
            'side': [[1.205, 0.885], [1.80, 0.815], [-1.885, -1.005], [-0.835, 1.985], 0.456],
            'back': [2.31, 1.215, 1.78, 0.62],
            'r': r,
            'rest': [0.41, 1.36, -0.80, 0.23, 0.07],
            'flank': 0.918,
        },
        sw,
        tilt,
        charm,
    )


def beads(p):
    """a string of wooden beads with a turquoise drop"""
    g = 'charm'
    T = Matrix.Translation(p)
    tube([tuple(T @ V((0, 0, 0))), tuple(T @ V((0, 0, -0.150)))], 0.0010, 'i_leather2', 5, group=g, smooth=False)
    for i, (r, m) in enumerate(
        (
            (0.0070, 'i_wood2'),
            (0.0085, 'i_wood'),
            (0.0070, 'i_ivory'),
            (0.0095, 'i_s1'),
            (0.0070, 'i_ivory'),
            (0.0085, 'i_wood'),
            (0.0070, 'i_wood2'),
        )
    ):
        turn(
            [(r * 0.8, r * 0.25), (r * 0.55, r * 0.82), (0, r), (-r * 0.55, r * 0.82), (-r * 0.8, r * 0.25)],
            14,
            m,
            'Z',
            (0, 0, 0),
            g,
            T @ Matrix.Translation((0, 0, -0.052 - i * 0.0142)),
        )
    turn(
        [(0.004, 0), (0.002, 0.006), (-0.008, 0.0115), (-0.020, 0.0095), (-0.030, 0.003), (-0.032, 0)],
        16,
        'i_turq',
        'Z',
        (0, 0, 0),
        g,
        T @ Matrix.Translation((0, 0, -0.160)) @ Matrix.Diagonal((1, 0.6, 1, 1)),
    )


def mug(x, y, z):
    turn(
        [
            (0, 0),
            (0, 0.034),
            (0.003, 0.037),
            (0.072, 0.038),
            (0.074, 0.0385),
            (0.074, 0.0365),
            (0.006, 0.034),
            (0.006, 0),
        ],
        30,
        'i_enamel',
        'Z',
        (x, y, z),
    )
    turn([(0.0725, 0.0384), (0.0752, 0.0392), (0.0760, 0.0376), (0.0745, 0.0362)], 30, 'i_navy', 'Z', (x, y, z))
    tube(
        [
            (x + a, y - 0.004, z + b)
            for a, b in curvepts2([(0.036, 0.058), (0.058, 0.060), (0.064, 0.040), (0.056, 0.020), (0.036, 0.018)])
        ],
        0.0042,
        'i_enamel',
        8,
        group=G,
    )


def curvepts2(P):
    return [(p[0], p[1]) for p in curvepts([(a, b, 0) for a, b in P], 20)]


def vase(x, y, z):
    turn(
        [
            (0, 0),
            (0, 0.014),
            (0.010, 0.019),
            (0.028, 0.019),
            (0.046, 0.010),
            (0.060, 0.0095),
            (0.063, 0.012),
            (0.060, 0.008),
            (0.040, 0.007),
        ],
        22,
        'i_navy',
        'Z',
        (x, y, z),
    )
    for a, b, h, c in (
        (-0.020, 0.004, 0.112, 'i_gold'),
        (0.004, -0.006, 0.134, 'i_flower'),
        (0.024, 0.006, 0.104, 'i_gold'),
        (0.013, 0.012, 0.122, 'i_enamel'),
    ):
        t = V((x + a, y + b, z + h))
        tube(
            [(x, y, z + 0.05), tuple(V((x, y, z + 0.06)).lerp(t, 0.5) + V((0, 0, 0.012))), tuple(t)],
            0.0010,
            'i_stem',
            5,
            group=G,
        )
        M = Matrix.Translation(t) @ Matrix.Rotation(0.9, 4, 'X') @ Matrix.Rotation(a * 9, 4, 'Y')
        for k in range(9):
            q = k / 9 * 2 * pi
            bm = bmesh.new()
            bm.faces.new(
                [
                    bm.verts.new(M @ Matrix.Rotation(q, 4, 'Z') @ V(p))
                    for p in (
                        (0.0015, -0.0012, 0),
                        (0.0085, -0.0028, 0.0014),
                        (0.0125, 0, 0.0004),
                        (0.0085, 0.0028, 0.0014),
                        (0.0015, 0.0012, 0),
                    )
                ]
            )
            o = make(bm, 'petal', c, G, fix=False)
            aim(o, M @ V((0, 0, 1)))
        turn(
            [(0, 0.0040), (0.0022, 0.0030), (0.0030, 0)],
            10,
            'i_clay' if c != 'i_flower' else 'i_gold',
            'Z',
            (0, 0, 0),
            T=M,
        )
