"""The trail wagon: painted steel dash with a saddle-leather top, a wood-rimmed wheel, round black dials."""


def build(K):
    globals().update({k: getattr(K, k) for k in dir(K) if not k.startswith('__')})
    mats()
    X = B.X
    eye = V((-0.385, -0.33, 1.44))
    cx = -0.41
    # ---- windscreen, pillars, roof ----
    yw = lambda z: lerp(0.742, 0.322, (z - 1.10) / 0.62) - 0.012
    hw = lambda z: lerp(0.756, 0.672, (z - 1.10) / 0.64)
    F = lambda x, z: (x, yw(z) - 0.030 * (x / 0.8) ** 2, z)
    zt, zb = 1.742, 1.112
    opening([(-hw(zb), zb), (hw(zb), zb), (hw(zt), zt), (-hw(zt), zt)], 0.075, F)
    ap = lambda z: lerp(0.745, 0.335, (z - 1.10) / 0.62)
    E = lambda z: (z, hw(z) - 0.004, yw(z) - 0.026, X(0.4, min(z, 1.72)) - 0.046, ap(z) - 0.064)
    pillars(E(1.065), E(1.775))
    W = lambda y: lerp(0.775, 0.700, ss(0.05, 0.32, y))
    f = lining(W, 0.292, -2.05, 1.778, 0.060, 0.030)
    sheet(
        26,
        5,
        lambda u, v: (
            lerp(-0.70, 0.70, u),
            lerp(0.292, yw(zt) - 0.030 * (lerp(-0.70, 0.70, u) / 0.8) ** 2 - 0.004, v),
            lerp(f(lerp(-0.70, 0.70, u), 0.292), zt + 0.004, ss(0, 1, v)) - 0.012 * sin(pi * v),
        ),
        'i_cloth',
        (0, 0, 1.2),
    )
    for s in (-1, 1):
        visor(s * 0.37, 0.185, 1.742, tilt=-0.10)
    dome(0, -0.34, f(0, -0.34) + 0.004)
    m, n = mirror_((-0.105, 0.262, 1.652), eye, (0, -2.12, 1.565), stem=(-0.085, 0.272, 1.748))
    charm = tuple(m + V((0.055, -0.012, -0.030)))
    compass(charm)
    doorglass((-1.0487, 0.5425, 1.255), eye, 0.128, 0.173)
    # ---- dashboard ----
    dy = dashtop(0.822, 0.712, 0.482, 1.078)
    fy = 0.508
    wy = lambda x, z: fy + dy(x) + (1.02 - z) * 0.10
    holes = [
        [(x + 0.041 * cos(a), 0.950 + 0.041 * sin(a)) for a in [i / 26 * 2 * pi for i in range(26)]]
        for x in (-0.700, -0.115, 0.205, 0.715)
    ]
    slab(
        rounded([(-0.812, 0.795), (0.812, 0.795), (0.812, 1.024), (-0.812, 1.024)], 0.020),
        lambda x, z: (x, wy(x, z), z),
        (0, 1, 0),
        0.03,
        0.012,
        4,
        'paint',
        holes=holes,
        cut=0.06,
        group=G,
    )
    for z, h in ((1.006, 0.0045), (0.812, 0.0035)):
        tube([(x, wy(x, z) - 0.003, z) for x in np.linspace(-0.80, 0.80, 40)], h, 'i_chrome', 8, group=G, smooth=False)
    for x in (-0.700, -0.115, 0.205, 0.715):
        vent(x, wy(x, 0.95) - 0.002, 0.950)
    radio(0.045, wy(0.045, 0.945) - 0.004, 0.945, tilt=-0.10)
    [switch(x, wy(x, 0.860) - 0.002, 0.860, 'knob') for x in (-0.20, -0.155, -0.110)]
    [switch(x, wy(x, 0.860) - 0.002, 0.860) for x in (-0.650, -0.615, -0.580)]
    box(0.150, 0.012, 0.034, 0.045, wy(0.045, 0.862) + 0.001, 0.862, bev=0.006, seg=3, m='i_chrome')
    box(0.138, 0.010, 0.022, 0.045, wy(0.045, 0.862) - 0.006, 0.862, bev=0.004, seg=2, m='i_black')  # ash tray
    gl = rounded([(0.335, 0.838), (0.640, 0.838), (0.640, 0.985), (0.335, 0.985)], 0.018)
    tube([(x, wy(x, z) - 0.001, z) for x, z in gl + gl[:1]], 0.0022, 'i_dial', 6, group=G, smooth=False)
    turn(
        [(0, 0.010), (-0.006, 0.011), (-0.012, 0.008), (-0.013, 0)],
        20,
        'i_chrome',
        'Y',
        (0.4875, wy(0.49, 0.955), 0.958),
    )
    box(0.085, 0.006, 0.013, 0.4875, wy(0.49, 0.915) - 0.003, 0.915, bev=0.002, seg=2, m='i_chrome')
    hb = curvepts(
        [
            (0.325, 0.506, 0.990),
            (0.335, 0.450, 1.000),
            (0.40, 0.440, 1.004),
            (0.4875, 0.438, 1.004),
            (0.575, 0.438, 1.004),
            (0.64, 0.444, 1.000),
            (0.650, 0.498, 0.990),
        ],
        60,
    )
    tube(hb, 0.0125, 'i_soft', 12, group=G, smooth=False)  # the bar to hold on to
    box(1.60, 0.16, 0.018, 0, 0.60, 0.790, bev=0.006, seg=2, m='i_soft')
    box(1.62, 0.03, 0.42, 0, 0.70, 0.60, bev=0.01, seg=1, m='i_carpet', cut=0.2)
    D = pod(cx, 0.574, 1.137, 0.40, deep=0.084, brow=0.046)
    loft(
        [
            [(x, F(x, 1.108)[1] - 0.006 + e, z) for e, z in ((0.006, 1.110), (0, 1.102), (0, 1.080))]
            for x in np.linspace(-0.80, 0.80, 30)
        ],
        'i_pad',
        (0, 0, 1.5),
        wrap=False,
    )
    # what lies on it
    sunglasses(-0.690, 0.565, 1.086, 0.10)
    roadmap(0.44, 0.600, 1.086, 0.10)
    cactus(0.115, 0.618, 1.084, 1.15)
    T = Matrix.Translation((-0.150, 0.640, 1.128)) @ Matrix.Rotation(0.10, 4, 'Z') @ Matrix.Rotation(-0.52, 4, 'X')
    # ---- wheel ----
    sw, tilt, r = (cx, 0.412, 1.082), 0.42, 0.178
    column(sw, tilt, 0.545, 0.985)
    ring(r, 0.0150, 0.0128, 'i_wood', 72, 14)
    for k in range(18):
        a = (k + 0.5) / 18 * 2 * pi
        o = turn([(0, 0.0034), (-0.0012, 0.0030), (-0.0018, 0.0016), (-0.0019, 0)], 10, 'i_brass', 'Y', (0, 0, 0), 'sw')
        o.data.transform(Matrix.Translation(((r - 0.001) * sin(a), -0.0122, (r - 0.001) * cos(a))))
    for a in (pi / 2 - 0.16, -pi / 2 + 0.16, pi):
        q = lambda w0, w1, r0, r1: [(-w0, r0), (w0, r0), (w1, r1), (-w1, r1)]
        dish = lambda v: lerp(0.026, 0.003, ss(0.05, r - 0.02, v))
        slot = [
            rounded(q(0.0120, 0.0085, 0.072, 0.102), 0.0070, 5),
            rounded(q(0.0078, 0.0060, 0.113, 0.137), 0.0052, 5),
        ]
        o = slab(
            rounded(q(0.026, 0.0145, 0.030, r - 0.006), 0.002),
            lambda u, v: (u, dish(v), v),
            (0, 1, 0),
            0.0045,
            0.0016,
            2,
            'i_steel',
            holes=slot,
            cut=0.03,
            group='sw',
        )
        o.data.transform(Matrix.Rotation(a, 4, 'Y'))
    hub(0.047, 'i_black', 0.030)
    # ---- doors and sides ----
    fw = B.fw
    frame = lambda y0, y1: rounded([(y0(1.095), 1.095), (y0(1.735), 1.735), (y1, 1.735), (y1, 1.095)], 0.01)
    windowside(frame(lambda z: ap(z) - 0.030, -0.205), fw, X, 0.050)
    windowside(
        rounded([(-0.262, 1.095), (-0.262, 1.735), (-1.035, 1.735), (-1.035, 1.095)], 0.01),
        B.rw,
        X,
        0.050,
        gasket=False,
    )
    windowside(
        rounded([(-1.045, 1.095), (-1.045, 1.735), (-2.09, 1.735), (-2.12, 1.095)], 0.01), B.qw, X, 0.050, gasket=False
    )
    door(0.838, 0.690, -0.205, 0.62, 1.70, 1.128, 0.872)
    door(0.838, -0.262, -1.035, 0.62, 1.70, 1.128, 0.872, handle=False)
    for s in (-1, 1):
        loft(
            [
                [
                    (s * (lerp(0.850, 0.745, ss(1.05, 1.74, z)) + a), y, z)
                    for a, y in (
                        (0.03, -0.190),
                        (0.006, -0.196),
                        (-0.012, -0.212),
                        (-0.016, -0.234),
                        (-0.012, -0.256),
                        (0.006, -0.272),
                        (0.03, -0.278),
                    )
                ]
                for z in np.linspace(0.62, 1.765, 14)
            ],
            'i_cloth',
            to=(0, -0.234, 1.3),
            wrap=False,
        )
        slab(
            rounded([(-1.045, 0.62), (-1.045, 1.11), (-2.13, 1.11), (-2.13, 0.62)], 0.02),
            lambda y, z: (s * 0.835, y, z),
            (s, 0, 0),
            0.02,
            0.008,
            2,
            'i_cloth',
            cut=0.2,
            group=G,
        )
        bx = lambda z: lerp(0.850, 0.745, ss(1.05, 1.74, z)) - 0.0215
        loft(
            [
                [
                    (s * (bx(z) + c), -0.234 + w, z)
                    for w, c in ((-0.0225, 0.004), (-0.021, 0), (0.021, 0), (0.0225, 0.004))
                ]
                for z in np.linspace(0.74, 1.585, 10)
            ],
            'i_soft',
            to=(0, -0.234, 1.3),
            wrap=False,
        )
        box(0.012, 0.058, 0.034, s * (bx(1.60) + 0.001), -0.234, 1.598, bev=0.004, seg=2, m='i_chrome')
        box(0.018, 0.050, 0.062, s * (bx(0.80) - 0.004), -0.234, 0.800, bev=0.006, seg=2, m='i_black')
    slab(
        rounded([(-0.80, 1.06), (0.80, 1.06), (0.72, 1.74), (-0.72, 1.74)], 0.03),
        lambda x, z: (x, B.by(z) + 0.055, z),
        (0, -1, 0),
        0.02,
        0.008,
        2,
        'i_cloth',
        holes=[rounded(B.bi, 0.06)],
        cut=0.15,
        group=G,
    )
    slab(
        rounded([(-0.82, 0.62), (0.82, 0.62), (0.82, 1.07), (-0.82, 1.07)], 0.02),
        lambda x, z: (x, -2.08, z),
        (0, -1, 0),
        0.02,
        0.008,
        2,
        'i_cloth',
        cut=0.2,
        group=G,
    )
    # ---- floor, levers, seats ----
    sheet(
        14,
        24,
        lambda u, v: (
            lerp(-0.84, 0.84, u),
            lerp(0.72, -2.1, v),
            0.60 + 0.10 * ss(0.19, 0.12, abs(lerp(-0.84, 0.84, u))) * ss(-0.9, -0.5, lerp(0.72, -2.1, v)),
        ),
        'i_carpet',
        (0, 0, 1.4),
    )
    lever(-0.02, 0.16, 0.685, 0.30, (-0.015, -0.055))
    lever(0.065, 0.10, 0.685, 0.20, (0.01, -0.04), 'i_black', 0.016, 0.034)
    for x, w in ((-0.53, 0.055), (-0.44, 0.075), (-0.33, 0.062)):
        o = box(w, 0.016, 0.062, x, 0.610, 0.700, bev=0.006, seg=2, m='i_soft', rot=(-0.5, 0, 0))
    for x in (-0.41, 0.41):
        R = Matrix.Rotation(pi / 2 + 0.22, 4, 'X')
        cushion((x, -0.19, 0.815), 0.52, 0.54, 0.15)
        cushion((0, 0, 0), 0.50, 0.64, 0.14, T=Matrix.Translation((x, -0.515, 1.155)) @ R)
        box(0.26, 0.085, 0.16, x, -0.605, 1.545, bev=0.036, seg=5, m='i_leather', rot=(-0.12, 0, 0))
        [
            tube([(x + s * 0.06, -0.60, 1.44), (x + s * 0.06, -0.602, 1.50)], 0.006, 'i_chrome', 8, group=G)
            for s in (-1, 1)
        ]
    cushion((0, -1.05, 0.82), 1.34, 0.50, 0.15, n=12)
    cushion(
        (0, 0, 0),
        1.34,
        0.56,
        0.14,
        T=Matrix.Translation((0, -1.36, 1.14)) @ Matrix.Rotation(pi / 2 + 0.22, 4, 'X'),
        n=12,
    )
    c = T.translation
    ship(
        {
            'dials': D,
            'gt': 0.40,
            'card': [round(c.x, 4), round(c.z, 4), round(-c.y, 4), 0.10, 0.52],
            'ws': [[zb, -round(yw(zb), 4), hw(zb)], [zt, -round(yw(zt), 4), hw(zt)]],
            'side': [[1.165, 0.862], [1.66, 0.775], [-0.62, 0.175], [0.287, 1.99]],
            'back': [2.12, 1.185, 1.64, 0.63],
            'r': r,
            'rest': [0.41, 1.545, 0.605, 0.13, 0.075],
            'flank': 0.93,
        },
        sw,
        tilt,
        charm,
    )
