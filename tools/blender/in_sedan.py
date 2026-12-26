"""The sedan: a painted dash with a ribbed chrome band, a cream wheel with a chrome horn ring, two-tone bench seats."""


def build(K):
    globals().update({k: getattr(K, k) for k in dir(K) if not k.startswith('__')})
    mats(pad=0x4C3226, leather=0xE0CDA8, liner=0xE6DCC4)
    X, xg = B.X, B.xg
    mat('i_ivory', 0xE8DAB8, 0.62)
    mat('paint_l', 0x8A3A2A, 0.34, 0, 5)
    mat('i_fuzz', 0xEFE6D0, 0.02)
    MATS['i_leather2'].update(col=0x6B3A26)
    eye = V((-0.345, -0.27, 1.115))
    cx = -0.36
    yw = lambda z: lerp(0.795, 0.165, (z - 0.885) / 0.46)
    F = lambda x, z, e=0.032: (x, yw(z) - 0.10 * (x / 0.75) ** 2 - e * 0.60, z - e * 0.80 * 0.55)
    # ---- windscreen, pillars, roof ----
    opening([(-0.712, 0.918), (0.712, 0.918), (0.548, 1.312), (-0.548, 1.312)], 0.070, F, bead=0.0075)
    a, b = F(0.722, 0.905, 0.040), F(0.540, 1.322, 0.040)
    pillars(
        (0.898, a[0], a[1], xg(0.65, 0.898) - 0.042, B.pa(0.898) - 0.100),
        (1.322, b[0], b[1], 0.568, B.pa(1.322) - 0.085),
        bulge=0.012,
    )
    W = lambda y: lerp(0.590, 0.555, ss(-0.2, 0.17, y)) - 0.03 * ss(-0.9, -1.1, y)
    f = lining(W, 0.150, -1.075, 1.336, 0.040, 0.012, seams=(-0.12, -0.42, -0.72))
    sheet(
        24,
        4,
        lambda u, v: (lambda p, q: tuple(p.lerp(q, v) - V((0, 0.006 * sin(pi * v), 0))))(
            V(F(lerp(-0.54, 0.54, u), 1.316, 0.040)),
            V((lerp(-0.555, 0.555, u), 0.150, f(lerp(-0.555, 0.555, u), 0.150))),
        ),
        'i_cloth',
        (0, 0, 1.0),
    )
    for s in (-1, 1):
        visor(s * 0.30, 0.062, 1.309, w=0.34, d=0.135, tilt=-0.10)
    dome(0, -0.40, f(0, -0.40) + 0.004)
    m_, n_ = mirror_(
        (-0.112, 0.135, 1.246),
        eye,
        (0, -1.30, 1.17),
        w=0.205,
        h=0.054,
        stem=(-0.095, 0.165, 1.316),
        m='i_chrome',
        k=0.7,
    )
    charm = tuple(m_ + V((0.050, -0.012, -0.026)))
    dice(charm)
    doorglass((-0.905, 0.5762, 0.965), eye, 0.132, 0.090, yaw=0, r=0.044, k=1.1)
    # ---- dashboard ----
    n0 = len(PARTS)
    zt = 0.892
    dy = dashtop(0.735, 0.735, 0.585, zt, bow=0.045, lip=0.040, seam=0.030)
    fy = 0.606
    wy = lambda x, z: fy + dy(x) + (0.86 - z) * 0.16
    slab(
        rounded([(-0.735, 0.700), (0.735, 0.700), (0.735, 0.858), (-0.735, 0.858)], 0.012),
        lambda x, z: (x, wy(x, z), z),
        (0, 1, 0),
        0.03,
        0.010,
        3,
        'paint',
        cut=0.08,
        group=G,
    )
    box(1.44, 0.012, 0.040, 0, 0.598, 0.800, bev=0.002, seg=1, m='i_dial', cut=0)
    [
        tube(
            [(x, wy(x, z) - 0.004, z) for x in np.linspace(-0.725, 0.725, 34)],
            0.0034,
            'i_chrome',
            6,
            group=G,
            smooth=False,
        )
        for z in (0.784, 0.7925, 0.801, 0.8095, 0.818)
    ]
    [
        tube(
            [(x, wy(x, z) - 0.002, z) for x in np.linspace(-0.728, 0.728, 34)], h, 'i_chrome', 8, group=G, smooth=False
        )
        for z, h in ((0.849, 0.0040), (0.708, 0.0034))
    ]
    T = lambda x, z: Matrix.Translation((x, wy(x, z) - 0.004, z)) @ Matrix.Rotation(-0.16, 4, 'X')
    r0 = T(0.030, 0.800).translation
    box(0.236, 0.014, 0.098, r0.x, r0.y - 0.001, r0.z, bev=0.006, seg=2, m='paint')
    radio(r0.x, r0.y - 0.010, r0.z, w=0.215, h=0.080, tilt=-0.16)
    for x in (-0.655, 0.655):
        vent(x, wy(x, 0.800) - 0.010, 0.800, r=0.036, tilt=-0.16)
    for x in (-0.130, 0.190):
        turn(
            [
                (0, 0.013),
                (-0.006, 0.013),
                (-0.008, 0.005),
                (-0.018, 0.005),
                (-0.020, 0.0135),
                (-0.030, 0.0140),
                (-0.034, 0.011),
                (-0.035, 0),
            ],
            22,
            'i_ivory',
            'Y',
            (0, 0, 0),
            T=T(x, 0.800),
        )
    for x in (-0.585, -0.545, -0.150, -0.110):
        turn(
            [
                (0, 0.009),
                (-0.004, 0.009),
                (-0.006, 0.004),
                (-0.014, 0.004),
                (-0.016, 0.0095),
                (-0.023, 0.0098),
                (-0.026, 0),
            ],
            16,
            'i_chrome',
            'Y',
            (0, 0, 0),
            T=T(x, 0.738),
        )
    gl = rounded([(0.270, 0.716), (0.590, 0.716), (0.590, 0.842), (0.270, 0.842)], 0.014)
    tube([(x, wy(x, z) - 0.0006, z) for x, z in gl + gl[:1]], 0.0020, 'i_dial', 6, group=G, smooth=False)
    turn([(0, 0.012), (-0.008, 0.013), (-0.013, 0.009), (-0.014, 0)], 22, 'i_chrome', 'Y', (0, 0, 0), T=T(0.430, 0.738))
    box(1.40, 0.16, 0.014, 0, 0.690, 0.694, bev=0.004, seg=2, m='i_soft')
    box(1.52, 0.03, 0.26, 0, 0.76, 0.60, bev=0.004, seg=1, m='i_carpet', cut=0.25)
    for o in PARTS[n0:]:
        o.data.transform(Matrix.Translation((0, 0, -0.030)))
    zt -= 0.030
    loft(
        [
            [
                (x, F(x, 0.912)[1] - 0.004 + e, z)
                for e, z in ((0.006, 0.916), (0, 0.908), (-0.004, 0.890), (-0.004, zt + 0.002))
            ]
            for x in np.linspace(-0.735, 0.735, 30)
        ],
        'i_pad',
        (0, 0, 1.2),
        wrap=False,
    )
    D = pod(
        cx,
        0.592,
        0.916,
        0.34,
        w=0.362,
        h=0.128,
        m='paint',
        brow=0.034,
        R=0.0445,
        r=0.0225,
        sep=0.088,
        deep=0.044,
        sew=False,
    )
    # what lies on it
    camera_(0.045, 0.655, zt + 0.006, -0.16)
    sunglasses(-0.640, 0.640, zt + 0.010, 0.14)
    roadmap(0.40, 0.652, zt + 0.009, 0.05, s=0.72)
    Tc = (
        Matrix.Translation((-0.128, 0.664, zt + 0.042)) @ Matrix.Rotation(0.10, 4, 'Z') @ Matrix.Rotation(-0.62, 4, 'X')
    )
    # ---- wheel ----
    sw, tilt, r = (cx, 0.432, 0.846), 0.36, 0.178
    column(sw, tilt, 0.620, 0.772, shell='paint')
    ring(r, 0.0118, 0.0128, 'i_ivory', 76, 14)
    g_ = lambda s: s
    for a in (pi / 2 + 0.06, -pi / 2 - 0.06):
        spoke(
            lambda v: lerp(0.021, 0.0120, ss(0.030, 0.115, v)) + 0.003 * ss(0.13, r, v),
            0.030,
            r - 0.006,
            lambda v: lerp(0.026, 0.002, ss(0.04, r - 0.01, v)),
            0.0070,
            a,
        )
    P = [(0.112 * sin(q), -0.010, 0.112 * cos(q)) for q in np.linspace(pi / 2 + 0.10, 3 * pi / 2 - 0.10, 34)]
    tube(
        [(0.052, 0.004, -0.004)] + [(0.085, -0.006, -0.012)] + P + [(-0.085, -0.006, -0.012), (-0.052, 0.004, -0.004)],
        0.0042,
        'i_chrome',
        10,
        group='sw',
    )
    [
        tube([(s * 0.024, 0.002, -0.040), (s * 0.034, -0.010, -0.107)], 0.0034, 'i_chrome', 8, group='sw', smooth=False)
        for s in (-1, 1)
    ]
    hub(0.046, 'i_ivory', 0.028, top='i_black')
    # ---- doors and sides ----
    w1 = [(y, z) for y, z in B.w1]
    w2 = [(y, z) for y, z in B.w2]
    xi = lambda y, z: xg(y, z)
    windowside(
        rounded([(B.pa(0.898) - 0.062, 0.898), (B.pa(1.318) - 0.035, 1.318), (-0.222, 1.318), (-0.222, 0.898)], 0.008),
        w1,
        xi,
        0.036,
        m='i_chrome',
        t=0.014,
        bev=0.005,
    )
    windowside(
        rounded(
            [(-0.272, 0.898), (-0.272, 1.318), (B.pc(1.318) + 0.07, 1.318), (-1.125, 1.05), (-1.125, 0.898)], 0.008
        ),
        w2,
        xi,
        0.036,
        m='i_chrome',
        t=0.014,
        bev=0.005,
        gasket=False,
    )
    door(0.742, 0.640, -0.215, 0.52, 1.29, 0.902, 0.768, m='paint', ins='i_leather', n=11)
    door(0.742, -0.275, -1.05, 0.52, 1.29, 0.902, 0.768, m='paint', ins='i_leather', n=10, handle=False)
    for s in (-1, 1):
        loft(
            [
                [
                    (s * (max(0.60, xg(0, z)) - 0.040 + a), y, z)
                    for a, y in (
                        (0.02, -0.216),
                        (0.004, -0.220),
                        (-0.007, -0.232),
                        (-0.008, -0.247),
                        (-0.007, -0.262),
                        (0.004, -0.274),
                        (0.02, -0.278),
                    )
                ]
                for z in np.linspace(0.60, 1.322, 12)
            ],
            'i_cloth',
            to=(0, -0.247, 1.0),
            wrap=False,
        )
        tube(
            [
                (s * (xg(0.36, z) - 0.030), lerp(0.375, 0.205, (z - 0.925) / 0.36), z)
                for z in (0.915, 1.05, 1.18, 1.300)
            ],
            0.0055,
            'i_chrome',
            8,
            group=G,
            smooth=False,
        )  # the little vent window
        slab(
            rounded([(-1.05, 0.52), (-1.05, 0.89), (-1.50, 0.89), (-1.50, 0.52)], 0.02),
            lambda y, z: (s * 0.742, y, z),
            (s, 0, 0),
            0.02,
            0.006,
            1,
            'i_leather',
            cut=0.3,
            group=G,
        )
        slab(
            [(B.pc(1.32) + 0.10, 1.325), (B.pc(1.32) - 0.02, 1.325), (-1.545, 0.90), (-1.10, 0.90), (-1.10, 1.05)],
            lambda y, z: (s * (xg(y, z) - 0.042), y, z),
            (s, 0, 0),
            0.014,
            0.004,
            1,
            'i_liner',
            cut=0.2,
            group=G,
        )
    yb = lambda z: lerp(-1.555, -1.075, (z - 0.885) / 0.455)
    hb = rounded([(-0.700, 0.925), (0.700, 0.925), (0.548, 1.300), (-0.548, 1.300)], 0.07)
    slab(
        rounded([(-0.76, 0.885), (0.76, 0.885), (0.585, 1.332), (-0.585, 1.332)], 0.02),
        lambda x, z: (x, yb(z) + 0.10 * (x / 0.75) ** 2 + 0.050, z + 0.03),
        (0, -0.70, 0.70),
        0.014,
        0.005,
        1,
        'i_liner',
        holes=[hb],
        cut=0.16,
        group=G,
    )
    for s in (-1, 1):
        slab(
            [(0.86, 0.50), (0.86, 0.885), (0.62, 0.885), (0.62, 0.50)],
            lambda y, z: (s * 0.748, y, z),
            (s, 0, 0),
            0.02,
            0.003,
            1,
            'i_carpet',
            cut=0.2,
            group=G,
        )
        box(0.03, 0.30, 0.10, s * 0.752, 0.735, 0.850, bev=0.004, seg=1, m='i_pad', cut=0.15)
    # ---- floor, pedals, seats ----
    sheet(
        12,
        20,
        lambda u, v: (
            lerp(-0.76, 0.76, u),
            lerp(0.80, -1.5, v),
            0.50 + 0.11 * ss(0.20, 0.10, abs(lerp(-0.76, 0.76, u))),
        ),
        'i_carpet',
        (0, 0, 1.3),
    )
    for x, w in ((-0.47, 0.055), (-0.385, 0.075), (-0.275, 0.052)):
        box(w, 0.014, 0.058, x, 0.640, 0.610, bev=0.006, seg=2, m='i_soft', rot=(-0.5, 0, 0))
        tube([(x, 0.650, 0.622), (x, 0.700, 0.69)], 0.006, 'i_black', 6, group=G)

    def bench(y, z, tilt, n):
        box(1.40, 0.54, 0.17, 0, y, z, bev=0.055, seg=3, m='paint_l', cut=0.2)
        K = Matrix.Translation((0, y - 0.30, z + 0.255)) @ Matrix.Rotation(pi / 2 + tilt, 4, 'X')
        o = box(1.40, 0.43, 0.15, 0, 0, 0, bev=0.055, seg=3, m='paint_l', cut=0.2)
        o.data.transform(K)
        for M, h, zz in (
            (Matrix.Translation((0, y + 0.010, z)), 0.38, 0.085),
            (K @ Matrix.Translation((0, -0.010, 0)), 0.27, 0.075),
        ):
            q = lambda u, v, e: M @ V(
                (lerp(-0.60, 0.60, u), lerp(-h / 2, h / 2, v), zz + 0.0015 + e * min(1, (0.5 - abs(v - 0.5)) * 12))
            )
            flutes(q, n, 0, 0.013, 'i_leather', M @ V((0, 0, 3)), nv=5, per=4)
            c = rounded([(-0.602, -h / 2), (0.602, -h / 2), (0.602, h / 2), (-0.602, h / 2)], 0.012, 3)
            tube(
                [tuple(M @ V((a, b, zz + 0.003))) for a, b in c],
                0.0042,
                'i_chrome',
                6,
                group=G,
                cyclic=True,
                smooth=False,
            )

    bench(-0.075, 0.575, 0.20, 22)
    bench(-0.86, 0.575, 0.22, 20)
    slab(
        [(-0.735, -1.14), (0.735, -1.14), (0.70, -1.56), (-0.70, -1.56)],
        lambda x, y: (x, y, 0.892),
        (0, 0, -1),
        0.02,
        0.004,
        1,
        'i_carpet',
        cut=0.3,
        group=G,
    )
    box(0.34, 0.22, 0.12, 0.32, -1.33, 0.955, bev=0.02, seg=2, m='i_leather2')
    c = Tc.translation
    w = lambda z: round(-F(0, z)[1], 4)
    ship(
        {
            'dials': D,
            'gt': 0.34,
            'card': [round(c.x, 4), round(c.z, 4), round(-c.y, 4), 0.094, 0.62],
            'ws': [[0.918, w(0.918), 0.690], [1.310, w(1.310), 0.535]],
            'side': [[0.925, 0.772], [1.285, 0.622], [-0.647, 0.205], [0.290, 1.070], 1.33],
            'back': [1.30, 0.945, 1.31, 0.62],
            'r': r,
            'rest': [0, 0.955, 0.40, 0.60, 0.05],
            'flank': 0.893,
        },
        sw,
        tilt,
        charm,
    )


def dice(p):
    """a pair of soft dice"""
    g = 'charm'
    T = Matrix.Translation(p)
    for x, l, a, b in ((-0.012, 0.088, 0.3, 0.2), (0.017, 0.112, -0.5, 0.1)):
        M = T @ Matrix.Translation((x, 0, -l - 0.018)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(b, 4, 'Y')
        tube(
            [tuple(T @ V((0, 0, 0))), tuple(T @ V((x * 0.6, 0, -l * 0.5))), tuple(T @ V((x, 0, -l)))],
            0.0009,
            'i_cream',
            5,
            group=g,
            smooth=False,
        )
        o = box(0.034, 0.034, 0.034, 0, 0, 0, bev=0.007, seg=3, m='i_fuzz', group=g)
        o.data.transform(M)
        h = 0.0172
        S = [
            ((0, -h, 0), (1, 0, 0), (0, 0, 1), 5),
            ((h, 0, 0), (0, 1, 0), (0, 0, 1), 3),
            ((-h, 0, 0), (0, 1, 0), (0, 0, 1), 2),
            ((0, 0, h), (1, 0, 0), (0, 1, 0), 1),
            ((0, 0, -h), (1, 0, 0), (0, 1, 0), 6),
            ((0, h, 0), (1, 0, 0), (0, 0, 1), 4),
        ]
        d = 0.0064
        pips = {
            1: [(0, 0)],
            2: [(-1, -1), (1, 1)],
            3: [(-1, -1), (0, 0), (1, 1)],
            4: [(-1, -1), (1, 1), (-1, 1), (1, -1)],
            5: [(-1, -1), (1, 1), (-1, 1), (1, -1), (0, 0)],
            6: [(-1, -1), (1, 1), (-1, 1), (1, -1), (-1, 0), (1, 0)],
        }
        for c, u, v, n in S:
            for i, j in pips[n]:
                bm = bmesh.new()
                q = V(c) * 1.012 + V(u) * i * d + V(v) * j * d
                bm.faces.new(
                    [
                        bm.verts.new(M @ (q + V(u) * 0.0025 * cos(t) + V(v) * 0.0025 * sin(t)))
                        for t in [k / 10 * 2 * pi for k in range(10)]
                    ]
                )
                aim(make(bm, 'pip', 'i_black', g, fix=False), M @ (V(c) * 9))


def camera_(x, y, z, rot):
    """an old travel camera"""
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z')
    A = lambda o: o.data.transform(M)
    A(box(0.120, 0.032, 0.040, 0, 0, 0.022, bev=0.006, seg=3, m='i_soft'))
    A(box(0.120, 0.033, 0.018, 0, 0, 0.050, bev=0.005, seg=3, m='i_steel'))
    A(box(0.120, 0.033, 0.007, 0, 0, 0.0035, bev=0.0025, seg=2, m='i_steel'))
    A(box(0.030, 0.030, 0.012, 0, 0, 0.063, bev=0.004, seg=2, m='i_steel'))
    for a, q in ((-0.044, 0.0085), (0.044, 0.0085), (0.026, 0.0050)):
        turn(
            [(0.056, q), (0.067, q), (0.069, q * 0.8), (0.069, 0)],
            18,
            'i_chrome',
            'Z',
            (0, 0, 0),
            T=M @ Matrix.Translation((a, 0, 0)),
        )
    A(box(0.060, 0.003, 0.030, 0, -0.0165, 0.024, bev=0.003, seg=2, m='i_black'))
    A(box(0.014, 0.003, 0.009, -0.030, -0.0165, 0.052, bev=0.002, seg=1, m='i_glass' if False else 'i_tint'))
    turn(
        [(0.016, 0.024), (0.022, 0.0245), (0.032, 0.022), (0.034, 0.019), (0.030, 0.015), (0.028, 0)],
        26,
        'i_chrome',
        'Y',
        (0, 0, 0),
        T=M @ Matrix.Translation((0, 0, 0.030)),
    )
    tube(
        [
            tuple(M @ V(p))
            for p in curvepts(
                [
                    (-0.060, 0, 0.050),
                    (-0.082, -0.010, 0.020),
                    (-0.098, -0.020, 0.003),
                    (-0.080, -0.040, 0.003),
                    (-0.030, -0.046, 0.003),
                    (0.040, -0.044, 0.003),
                    (0.090, -0.030, 0.003),
                    (0.084, -0.008, 0.020),
                    (0.060, 0, 0.050),
                ],
                40,
            )
        ],
        0.0028,
        'i_leather2',
        6,
        group=G,
    )
