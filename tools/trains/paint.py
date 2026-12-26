"""paint.py: every painted side of the trains on one sheet, drawn in metres with cairo. Colour is the paint (or, behind glass, the lit inside of the car);
the second picture says what it is made of: white paint, grey bare steel, black glass"""

import cairocffi as cairo, numpy as np, math, os, random, json, cv2
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
W, H = 2048, 1824
R = {}
A = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
X = cairo.Context(A)
M = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
Y = cairo.Context(M)
rgb = lambda h: (((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255)
X.set_source_rgb(0.3, 0.3, 0.3)
X.paint()
Y.set_source_rgb(1, 1, 1)
Y.paint()
STEEL = 0.66


class Side:
    """a picture w pixels by h, covering a0..a1 metres along and z0..z1 up"""

    def __init__(s, name, x, y, w, h, a0, a1, z0, z1):
        s.n, s.x, s.y, s.w, s.h, s.a0, s.a1, s.z0, s.z1 = name, x, y, w, h, a0, a1, z0, z1
        R[name] = [x, y, w, h]

    def __enter__(s):
        for c in (X, Y):
            c.save()
            c.rectangle(s.x, s.y, s.w, s.h)
            c.clip()
            c.translate(s.x, s.y + s.h)
            c.scale(s.w / (s.a1 - s.a0), -s.h / (s.z1 - s.z0))
            c.translate(-s.a0, -s.z0)
        return s

    def __exit__(s, *e):
        for c in (X, Y):
            c.restore()


def fill(path, col, al=1, mat=None):
    for c, k in ((X, None), (Y, mat)):
        if c is Y and mat is None:
            continue
        path(c)
        (c.set_source_rgba(*rgb(col), al) if c is X else c.set_source_rgba(k, k, k, 1))
        c.fill()


def box(a, b, z0, z1, col, al=1, mat=None):
    fill(lambda c: c.rectangle(a, z0, b - a, z1 - z0), col, al, mat)


def rr(c, a, b, z0, z1, r):
    c.new_sub_path()
    c.arc(b - r, z1 - r, r, 0, math.pi / 2)
    c.arc(a + r, z1 - r, r, math.pi / 2, math.pi)
    c.arc(a + r, z0 + r, r, math.pi, 1.5 * math.pi)
    c.arc(b - r, z0 + r, r, 1.5 * math.pi, 2 * math.pi)
    c.close_path()


def rbox(a, b, z0, z1, r, col, al=1, mat=None):
    fill(lambda c: rr(c, a, b, z0, z1, r), col, al, mat)


def line(a, z, b, w, wd, col, al=1, mat=None):
    for c in (X, Y) if mat is not None else (X,):
        c.move_to(a, z)
        c.line_to(b, w)
        c.set_line_width(wd)
        (c.set_source_rgba(*rgb(col), al) if c is X else c.set_source_rgb(mat, mat, mat))
        c.stroke()


FL = 1


def text(s, a, z, size, col, font='Bitter', bold=True, wide=1, space=0, al=1, align=0.5, mat=1, it=False):
    for c in (X, Y):
        c.save()
        c.select_font_face(
            font,
            cairo.FONT_SLANT_ITALIC if it else cairo.FONT_SLANT_NORMAL,
            cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL,
        )
        c.set_font_size(size)
        ws = [c.text_extents(q)[4] * wide + space for q in s]
        tot = sum(ws) - space
        x = a - FL * tot * align
        (c.set_source_rgba(*rgb(col), al) if c is X else c.set_source_rgb(mat, mat, mat))
        for q, w in zip(s, ws):
            c.save()
            c.translate(x, z)
            c.scale(FL * wide, -1)
            c.move_to(0, 0)
            c.show_text(q)
            c.restore()
            x += FL * w
        c.restore()
    return tot


def grad(a, b, z0, z1, stops, al=1):
    g = cairo.LinearGradient(0, z0, 0, z1)
    [g.add_color_stop_rgba(t, *rgb(k), q) for t, k, q in stops]
    X.rectangle(a, z0, b - a, z1 - z0)
    X.set_source(g)
    X.fill()


Q = [0x2F78C4, 0xF2B632, 0xD9402C, 0x2F8F52]


def roundel(cx, cz, r, ring=0xF3EAD6, edge=0x15171A):
    """the four quarters: blue, yellow, red and green"""
    disc = lambda q: (lambda c: (c.new_sub_path(), c.arc(cx, cz, q, 0, 2 * math.pi)))
    fill(disc(r), edge, 1, 1)
    fill(disc(r * 0.94), ring)
    fill(disc(r * 0.74), edge)
    for i, k in enumerate((Q[1], Q[0], Q[2], Q[3])):
        a = i * math.pi / 2
        fill(
            lambda c: (
                c.move_to(cx + 0.02 * r * (1 if i in (0, 3) else -1), cz + 0.02 * r * (1 if i < 2 else -1)),
                c.arc(cx, cz, r * 0.70, a + 0.03, a + math.pi / 2 - 0.03),
                c.close_path(),
            ),
            k,
        )


rnd = random.Random(4)


def inside(a, b, z0, z1, warm=0xFFCF8E, seat=0x6B2F24, people=0.42, kind='seat', path=None):
    """what shows behind a pane after dark: lamplight, seat backs, now and then somebody at the window"""
    P = path or (lambda c: c.rectangle(a, z0, b - a, z1 - z0))
    fill(P, warm, 1, 0)
    X.save()
    P(X)
    X.clip()
    h = z1 - z0
    w = b - a
    grad(a, b, z0, z1, [(0, 0x7A4A2A, 0.62), (0.45, 0xB8763E, 0.25), (1, 0xFFF2CF, 0.55)])
    if kind == 'seat':
        for i in range(max(1, round(w / 0.85))):
            q = a + (i + 0.5) * w / max(1, round(w / 0.85)) + rnd.uniform(-0.05, 0.05)
            rbox(q - 0.20, q + 0.24, z0 - 0.1, z0 + h * 0.44, 0.06, seat)
            rbox(q - 0.15, q + 0.19, z0 + h * 0.30, z0 + h * 0.49, 0.04, 0xE9DCC0, 0.7)
            if rnd.random() < people:
                k = rnd.choice([0x2B1D18, 0x3A2A22, 0x4A2F22, 0x23202A])
                m = q + rnd.uniform(-0.10, 0.14)
                X.new_sub_path()
                X.arc(m, z0 + h * 0.60, 0.105, 0, 7)
                X.set_source_rgb(*rgb(k))
                X.fill()
                rbox(
                    m - 0.20,
                    m + 0.20,
                    z0 - 0.2,
                    z0 + h * 0.44,
                    0.12,
                    rnd.choice([0x3B4A5A, 0x5A3B32, 0x40503C, 0x6A5A3A, 0x37304A]),
                )
    elif kind == 'table':
        q = (a + b) / 2
        rbox(q - 0.28, q + 0.28, z0, z0 + h * 0.16, 0.02, 0xF2EAD8)
        rbox(q - 0.05, q + 0.05, z0 + h * 0.16, z0 + h * 0.42, 0.03, 0xFFE9B0)
        [rbox(q + s * 0.42 - 0.12, q + s * 0.42 + 0.12, z0 - 0.1, z0 + h * 0.40, 0.05, seat) for s in (-1, 1)]
        for s in (-1, 1):
            if rnd.random() < people + 0.15:
                k = rnd.choice([0x2B1D18, 0x3A2A22, 0x4A2F22])
                X.new_sub_path()
                X.arc(q + s * 0.40, z0 + h * 0.58, 0.10, 0, 7)
                X.set_source_rgb(*rgb(k))
                X.fill()
                rbox(
                    q + s * 0.42 - 0.17,
                    q + s * 0.42 + 0.17,
                    z0 - 0.2,
                    z0 + h * 0.44,
                    0.1,
                    rnd.choice([0x3B4A5A, 0x5A3B32, 0x40503C]),
                )
    if rnd.random() < 0.22:
        grad(a, b, z1 - h * rnd.uniform(0.25, 0.5), z1, [(0, 0xE6CF9E, 1), (1, 0xD9BD86, 1)])
    X.restore()


# ================= the old wooden coaches =================
TU, TD, GOLD, CR = 0x74251E, 0x4D1A16, 0xE2B45A, 0xE9DCC0


def woodside(n, x, y, bag=False):
    with Side(n, x, y, 880, 164, -6.05, 6.05, 0.98, 3.22):
        box(-7, 7, 0.9, 3.3, TU, 1, 1)
        for i in range(243):
            a = -6.05 + i * 0.05
            line(a, 0.98, a, 2.86, 0.006, 0x35100C, 0.55)
            line(a + 0.008, 0.98, a + 0.008, 2.86, 0.004, 0xA3443A, 0.30)
        box(-7, 7, 2.86, 3.22, 0x5A1C17)
        line(-7, 2.86, 7, 2.86, 0.022, GOLD, 0.9)
        line(-7, 3.17, 7, 3.17, 0.014, GOLD, 0.8)
        line(-7, 1.74, 7, 1.74, 0.012, GOLD, 0.75)
        line(-7, 1.08, 7, 1.08, 0.012, GOLD, 0.7)
        if not bag:
            text('FOUR CORNERS', 0, 2.925, 0.235, GOLD, 'Bitter', True, 1.35, 0.16)
            for i in range(12):
                a = -5.72 + i * 0.953 + (0.03 if i > 5 else -0.03)
                b = a + 0.70
                rbox(a - 0.055, b + 0.055, 1.84, 2.80, 0.05, TD)
                rbox(a - 0.025, b + 0.025, 1.88, 2.77, 0.035, 0x8F5A34)
                inside(a, b, 1.92, 2.52, people=0.5)
                P = lambda c: (
                    c.new_sub_path(),
                    c.arc((a + b) / 2, 2.44, 0.35, math.radians(30), math.radians(150)),
                    c.line_to(a, 2.55),
                    c.line_to(b, 2.55),
                    c.close_path(),
                )
                inside(a, b, 2.555, 2.74, 0x9FD8C0, people=0, kind='none', path=P)
                line(a, 2.53, b, 2.53, 0.035, 0x8F5A34, 1, 1)
                line((a + b) / 2, 2.55, (a + b) / 2, 2.74, 0.02, 0x8F5A34, 1, 1)
            for s in (-1, 1):
                text('ASPEN', s * 4.4, 1.30, 0.20, GOLD, 'Bitter', True, 1.2, 0.06)
                text('43', 0, 1.30, 0.22, GOLD, 'Bitter', True, 1.2, 0.04)
        else:
            text('FOUR CORNERS', 0, 2.925, 0.235, GOLD, 'Bitter', True, 1.35, 0.16)
            text('BAGGAGE  EXPRESS', 0, 1.30, 0.20, GOLD, 'Bitter', True, 1.25, 0.06)
            for a in (-3.0, 3.0):
                rbox(a - 0.85, a + 0.85, 1.04, 2.82, 0.03, 0x5F1F19)
                [line(a - 0.8, 1.1 + i * 0.43, a + 0.8, 1.1 + i * 0.43, 0.03, 0x3A120E, 0.8) for i in range(5)]
                line(a - 0.8, 1.1, a + 0.8, 2.82, 0.05, 0x4A1814, 0.8)
                inside(a - 0.30, a + 0.30, 2.18, 2.66, people=0, kind='none')
            for a in (-5.1, -0.9, 0.9, 5.1):
                rbox(a - 0.33, a + 0.33, 1.98, 2.66, 0.04, TD)
                inside(a - 0.28, a + 0.28, 2.03, 2.61, people=0.2, kind='seat')


woodside('coach', 0, 0)
woodside('bag', 884, 0, True)
with Side('roundel', 1768, 2, 124, 124, -1, 1, -1, 1):
    box(-1, 1, -1, 1, 0x15171A)
    roundel(0, 0, 0.99)
with Side('cab', 1896, 2, 128, 64, -0.63, 0.63, 0, 0.62):
    box(-1, 1, -1, 1, 0x1C1D20)
    text('43', 0, 0.13, 0.50, 0xF0EAD8, 'Bitter', True, 1.25, 0.05)
with Side('tender', 1388, 292, 400, 124, -2.66, 2.84, 1.20, 2.90):
    box(-4, 4, 1, 3, 0x1C1D20)
    [line(a, 1.2, a, 2.9, 0.012, 0x0C0C0D, 0.7) for a in (-1.6, -0.2, 1.2, 2.5)]
    X.set_dash([0.0, 0.055])
    X.set_line_cap(1)
    [line(-2.6, z, 2.8, z, 0.018, 0x35373B, 0.9) for z in (1.26, 2.84)]
    [line(a + 0.05, 1.2, a + 0.05, 2.9, 0.018, 0x35373B, 0.8) for a in (-1.6, -0.2, 1.2, 2.5)]
    X.set_dash([])
    X.set_line_cap(0)
    text('FOUR CORNERS', 0.09, 2.08, 0.43, 0xF0EAD8, 'Bitter', True, 1.12, 0.07)
    roundel(0.09, 1.62, 0.30, 0xF0EAD8)

# ================= the streamliner =================
TE, OR, SA, ST = 0x1D6672, 0xE0702C, 0xF0DFB8, 0xAEB4B8


def steelside(a0, a1, z0, z1):
    box(a0, a1, z0, z1, ST, 1, STEEL)
    grad(a0, a1, z0, z1, [(0, 0x6D7072, 0.55), (0.12, 0x8A8E90, 0.25), (0.4, 0xFFFFFF, 0.0), (1, 0xFFFFFF, 0.12)])
    for i in range(int((a1 - a0) / 2.05) + 1):
        line(a0 + i * 2.05, z0, a0 + i * 2.05, z1, 0.012, 0x5B6064, 0.55)


def band(a0, a1):  # the letterboard stripes
    box(a0, a1, 2.86, 3.10, TE, 1, 1)
    box(a0, a1, 2.815, 2.86, OR, 1, 1)
    box(a0, a1, 2.79, 2.815, SA, 1, 1)
    box(a0, a1, 1.50, 1.535, OR, 1, 1)
    box(a0, a1, 1.535, 1.555, SA, 1, 1)


def lpane(a, b, z0=1.74, z1=2.60, **k):
    rbox(a - 0.06, b + 0.06, z0 - 0.06, z1 + 0.06, 0.14, 0x565B5F, 1, STEEL)
    P = lambda c: rr(c, a, b, z0, z1, 0.11)
    inside(a, b, z0, z1, path=P, **k)


def door(a, z1=2.76):
    rbox(a - 0.42, a + 0.42, 0.98, z1, 0.08, 0x7D8285, 1, STEEL)
    rbox(a - 0.39, a + 0.39, 1.01, z1 - 0.03, 0.06, 0xA9AEB2, 1, STEEL)
    lpane(a - 0.17, a + 0.17, 1.95, 2.52, people=0, kind='none')
    line(a + 0.46, 1.2, a + 0.46, 2.3, 0.03, 0xE6E8EA, 1, STEEL)


def linerside(n, x, y, f):
    with Side(n, x, y, 1384, 124, -12.35, 12.35, 0.86, 3.10):
        steelside(-12.4, 12.4, 0.8, 3.2)
        band(-12.4, 12.4)
        f()
        text('FOUR CORNERS', 0, 2.905, 0.165, SA, 'Montserrat', True, 1.25, 0.10)


def f_coach():
    [lpane(-10.6 + i * 1.93, -10.6 + i * 1.93 + 1.42, seat=0x2F5F66) for i in range(11)]
    door(11.6)
    [
        text(s, a, 1.18, 0.19, TE, 'Montserrat', True, 1.2, 0.05, mat=1)
        for s, a in (('SILVER CANYON', -8.6), ('SILVER CANYON', 8.2))
    ]


def f_dome():
    for i in range(4):
        lpane(-11.2 + i * 1.85, -11.2 + i * 1.85 + 1.35, seat=0x2F5F66)
    [lpane(-3.3 + i * 1.45, -3.3 + i * 1.45 + 0.95, 1.74, 2.42, kind='table', seat=0x7A3A28) for i in range(5)]
    [lpane(4.8 + i * 1.85, 4.8 + i * 1.85 + 1.35, seat=0x2F5F66) for i in range(3)]
    door(11.5)
    text('SILVER SKY', -0.2, 1.18, 0.19, TE, 'Montserrat', True, 1.2, 0.05, mat=1)


def f_bag():
    for a in (-7.6, 0.4, 7.6):
        rbox(a - 1.25, a + 1.25, 1.0, 2.76, 0.06, 0x6F7477, 1, STEEL)
        rbox(a - 1.2, a + 1.2, 1.04, 2.72, 0.05, 0xB6BBBE, 1, STEEL)
        [line(a - 1.15, 1.1 + i * 0.14, a + 1.15, 1.1 + i * 0.14, 0.02, 0x7C8184, 0.8) for i in range(12)]
        lpane(a - 0.22, a + 0.22, 2.12, 2.56, people=0, kind='none')
    [lpane(a - 0.32, a + 0.32, 1.9, 2.5, people=0.3) for a in (-3.8, -2.8, 3.6, 4.6)]
    [text('EXPRESS', a, 1.18, 0.19, TE, 'Montserrat', True, 1.2, 0.05) for a in (-3.4, 4.2)]


def f_obs():
    [
        lpane(
            -9.6 + i * 1.62,
            -9.6 + i * 1.62 + 1.25,
            kind='table' if i < 5 else 'seat',
            seat=0x7A3A28 if i < 5 else 0x2F5F66,
            people=0.55,
        )
        for i in range(12)
    ]
    door(11.0)
    text('SILVER EVENING', 6.6, 1.18, 0.19, TE, 'Montserrat', True, 1.2, 0.05)
    text('SILVER EVENING', -7.0, 1.18, 0.19, TE, 'Montserrat', True, 1.2, 0.05)


linerside('lcoach', 0, 168, f_coach)
linerside('dome', 0, 294, f_dome)
linerside('lbag', 0, 420, f_bag)
linerside('lobs', 0, 546, f_obs)


# the engine: turquoise nose and back, a sunset stripe that sweeps down to a point on the nose
def headside(n, x, y, flip):
    global FL
    FL = flip
    with Side(n, x, y, 1172, 202, *((-10.4, 10.56) if flip > 0 else (10.56, -10.4)), 0.74, 4.36):
        box(-11, 11, 0.7, 4.4, ST, 1, STEEL)
        grad(-11, 11, 0.74, 3.3, [(0, 0x6D7072, 0.5), (0.2, 0x9A9EA0, 0.1), (1, 0xFFFFFF, 0.1)])
        for i in range(12):
            line(-10.4 + i * 1.5, 0.74, -10.4 + i * 1.5, 3.3, 0.012, 0x5B6064, 0.55)
        # paint from the cab forward, running back along the top
        shape = lambda dz: (
            lambda c: (
                c.move_to(11, 4.5),
                c.line_to(-11, 4.5),
                c.line_to(-11, 3.02 - dz),
                c.line_to(-1.0, 3.02 - dz),
                c.curve_to(1.4, 3.02 - dz, 2.2, 2.45 - dz, 3.6, 1.86 - dz),
                c.curve_to(4.8, 1.40 - dz, 6.2, 1.34 - dz, 7.6, 1.34 - dz),
                c.line_to(11, 1.34 - dz),
                c.close_path(),
            )
        )
        fill(shape(0.35), SA, 1, 1)
        fill(shape(0.30), OR, 1, 1)
        fill(shape(0.06), SA, 1, 1)
        fill(shape(0), TE, 1, 1)
        fill(
            lambda c: (
                c.move_to(11, 4.5),
                c.line_to(-11, 4.5),
                c.line_to(-11, 3.36),
                c.line_to(11, 3.36),
                c.close_path(),
            ),
            0x17525C,
        )
        for a in (-9.3, -7.0, -3.4, -1.1):
            rbox(a - 0.85, a + 0.85, 2.18, 2.86, 0.05, 0x3D4144, 1, STEEL)
            [line(a - 0.8, 2.24 + i * 0.07, a + 0.8, 2.24 + i * 0.07, 0.028, 0x8B9093, 1, STEEL) for i in range(9)]
        for a in (-5.2, 0.6):
            X.new_sub_path()
            fill(lambda c: (c.new_sub_path(), c.arc(a, 2.48, 0.27, 0, 7)), 0x6A6F72, 1, STEEL)
            fill(lambda c: (c.new_sub_path(), c.arc(a, 2.48, 0.21, 0, 7)), 0xFFCF8E, 1, 0)
        text('FOUR CORNERS', -3.6, 1.30, 0.46, TE, 'Montserrat', True, 1.25, 0.16)
        # crew door and window
        rbox(5.05, 5.86, 1.05, 3.28, 0.08, 0x134650)
        rbox(5.09, 5.82, 1.09, 3.24, 0.06, 0x1F7180)
        roundel(4.15 if 0 else 6.45, 2.35, 0.0001)
        text('4', 7.3, 1.62, 0.34, SA, 'Montserrat', True, 1.2)
        FL = 1


headside('headR', 0, 672, 1)
headside('headL', 0, 876, -1)
with Side('nose', 0, 1590, 200, 232, -1.6, 1.6, 0.74, 4.36):
    box(-2, 2, 0.7, 4.4, TE, 1, 1)
    box(-2, 2, 3.36, 4.4, 0x17525C)
    P = lambda k: (
        lambda c: (
            c.move_to(-1.7, 1.34 - k),
            c.curve_to(-0.8, 1.40 - k, -0.45, 1.55 - k, 0, 1.98 - k),
            c.curve_to(0.45, 1.55 - k, 0.8, 1.40 - k, 1.7, 1.34 - k),
            c.line_to(1.7, 0.6),
            c.line_to(-1.7, 0.6),
            c.close_path(),
        )
    )
    fill(P(0), SA)
    fill(P(0.06), OR)
    fill(P(0.30), SA)
    fill(P(0.35), ST, 1, STEEL)
    line(0, 0.7, 0, 3.0, 0.012, 0x103E46, 0.8)
    roundel(0, 2.02 - 0.05, 0.30, SA)

# ================= freight =================
with Side('hood', 0, 1440, 744, 148, -8.2, 4.15, 1.5, 3.95):
    box(-9, 5, 1.4, 4, TE)
    grad(-9, 5, 1.5, 3.95, [(0, 0x0A2A30, 0.45), (0.18, 0x0A2A30, 0.0), (0.85, 0xFFFFFF, 0.0), (1, 0xFFFFFF, 0.10)])
    for i in range(24):
        a = -8.1 + i * 0.505
        rbox(a + 0.02, a + 0.485, 1.62, 3.02, 0.03, 0x175560)
        rbox(a + 0.035, a + 0.47, 1.64, 3.0, 0.025, 0x20707D)
        line(a + 0.42, 2.1, a + 0.42, 2.5, 0.022, 0x0F3F48, 0.9)
    for a, b in ((-7.8, -4.4), (-3.6, -1.0), (0.4, 3.4)):
        rbox(a, b, 3.16, 3.80, 0.04, 0x12333A)
        [line(a + 0.05, 3.22 + i * 0.075, b - 0.05, 3.22 + i * 0.075, 0.03, 0x2D6F7A, 0.9) for i in range(8)]
    X.save()
    X.rectangle(-9, 2.30, 14, 0.52)
    X.set_source_rgb(*rgb(SA))
    X.fill()
    X.restore()
    box(-9, 5, 2.22, 2.30, OR)
    box(-9, 5, 2.82, 2.90, OR)
    text('FOUR CORNERS', -2.3, 2.395, 0.44, TE, 'Montserrat', True, 1.3, 0.22)
    roundel(2.75, 2.56, 0.43, SA)


def dirt(x, y, w, h, k, seed, streak=1):
    """road dust from below and rain streaks from above, worked into the finished paint"""
    r = np.random.RandomState(seed)
    b = np.frombuffer(A.get_data(), np.uint8).reshape(H, W, 4)[y : y + h, x : x + w, :3].astype(np.float32) / 255
    n = cv2.GaussianBlur(r.rand(h, w).astype(np.float32), (0, 0), 6)
    n = (n - n.mean()) / n.std()
    s = cv2.GaussianBlur(np.repeat(r.rand(1, w).astype(np.float32), h, 0), (0, 0), 1.2)
    s = (s - s.mean()) / s.std()
    g = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    f = r.rand(h, w).astype(np.float32) - 0.5
    m = np.clip(0.07 + 0.62 * g**2.4 + 0.045 * n * (0.4 + g) + streak * 0.055 * s * (0.4 + g), 0, 0.85) * k
    mt = np.frombuffer(M.get_data(), np.uint8).reshape(H, W, 4)[y : y + h, x : x + w, 0].astype(np.float32) / 255
    m = m * np.clip(mt * 3, 0, 1)
    dust = np.array([0.30, 0.42, 0.52], np.float32)
    o = b * (1 - m[..., None]) + dust * m[..., None] * (0.55 + 0.45 * b.mean(-1, keepdims=True))
    o *= 1 + 0.05 * f[..., None] * k
    np.frombuffer(A.get_data(), np.uint8).reshape(H, W, 4)
    B = np.ndarray((H, W, 4), np.uint8, A.get_data())
    B[y : y + h, x : x + w, :3] = np.clip(o * 255 + 0.5, 0, 255).astype(np.uint8)


BOXES = [
    ('RED MESA', 0xA83A26, 0xF3E6CF, 'Anton'),
    ('BLUE SPRUCE', 0x274F7A, 0xF1EFE6, 'Montserrat'),
    ('GOLD ASPEN', 0xD9A02E, 0x33251A, 'Archivo Black'),
    ('DRY CREEK', 0xD8CFBD, 0x7A3B22, 'Anton'),
    ('HIGH DESERT', 0x2F7F7C, 0xF6E7C1, 'Archivo Black'),
    ('STARLIGHT', 0x2C3140, 0xF2C767, 'Montserrat'),
    ('CANYON WREN', 0xB9582C, 0xF7EAD0, 'Bitter'),
    ('JUNIPER', 0x47663F, 0xEEE6CF, 'Montserrat'),
]
for i, (n, c, t, f) in enumerate(BOXES):
    x, y = 676 * (i % 3), 1080 + 120 * (i // 3)
    with Side(f'box{i}', x, y, 672, 118, -7.62, 7.62, 0.06, 2.80):
        box(-8, 8, 0, 3, c)
        for k in range(55):
            a = -7.5 + k * 0.276
            box(a, a + 0.11, 0.16, 2.72, 0x000000, 0.13)
            box(a + 0.11, a + 0.15, 0.16, 2.72, 0xFFFFFF, 0.10)
            box(a - 0.03, a, 0.16, 2.72, 0x000000, 0.24)
        text(n, -0.4, 0.98, 0.98 if len(n) < 10 else 0.86, t, f, True, 1.15 if f != 'Anton' else 1.5, 0.12)
        text('FCRU %d %d' % (204610 + i * 1717, i), 5.7, 2.36, 0.20, t, 'Liberation Sans', True, 1, 0.02)
        text('45G1', 6.6, 2.08, 0.16, t, 'Liberation Sans', True)
        box(-7.62, 7.62, 0, 0.14, 0x000000, 0.25)
        box(-7.62, 7.62, 2.74, 2.9, 0x000000, 0.2)
    dirt(x, y, 672, 118, 0.62, 10 + i)


def boxside(n, x, y, c, t, big, small, extra=None):
    with Side(n, x, y, 868, 172, -8.05, 8.05, 1.10, 4.25):
        box(-9, 9, 1, 4.4, c)
        for k in range(17):
            a = -8.0 + k * 1.02
            line(a, 1.1, a, 4.25, 0.02, 0x000000, 0.35)
            line(a + 0.025, 1.1, a + 0.025, 4.25, 0.015, 0xFFFFFF, 0.12)
        X.set_dash([0, 0.075])
        X.set_line_cap(1)
        [line(-8.0 + k * 1.02 + 0.06, 1.15, -8.0 + k * 1.02 + 0.06, 4.2, 0.024, 0x000000, 0.28) for k in range(17)]
        X.set_dash([])
        X.set_line_cap(0)
        box(-1.55, 1.55, 1.18, 4.05, c)
        box(-1.55, 1.55, 1.18, 4.05, 0x000000, 0.10)
        [line(-1.5, 1.4 + k * 0.42, 1.5, 1.4 + k * 0.42, 0.05, 0x000000, 0.22) for k in range(7)]
        [line(-1.5, 1.44 + k * 0.42, 1.5, 1.44 + k * 0.42, 0.02, 0xFFFFFF, 0.12) for k in range(7)]
        (extra or (lambda: None))()
        text(big, -4.8, 2.52, 0.58, t, 'Montserrat', True, 1.1, 0.05)
        text(small, 4.9, 3.36, 0.36, t, 'Montserrat', True, 1.1, 0.04)
        text('FCRR', -6.6, 3.55, 0.36, t, 'Liberation Sans', True, 1.05)
        text('143207', -6.6, 3.18, 0.34, t, 'Liberation Sans', True, 1.05)
        [
            text(s, 5.2, 1.62 - k * 0.16, 0.12, t, 'Liberation Sans', True, 1, 0, 0.85)
            for k, s in enumerate(('CAPY 154000  LD LMT 157200', 'LT WT 62800  NEW 6-78', 'EXW 10-8  H 15-1  IL 50-6'))
        ]
    dirt(x, y, 868, 172, 0.95, 40 + x + y)


boxside(
    'car0',
    1176,
    672,
    0x7B3A26,
    0xF0E4CC,
    'FOUR',
    'The Sunset Way',
    lambda: (
        text('CORNERS', -4.8, 1.90, 0.58, 0xF0E4CC, 'Montserrat', True, 1.1, 0.05),
        roundel(4.9, 2.55, 0.62, 0xF0E4CC),
    ),
)
boxside(
    'car1',
    1176,
    876,
    0xD9A02E,
    0x1E3F46,
    'ASPEN',
    'Rides Easy',
    lambda: (
        text('ROUTE', -4.8, 1.90, 0.58, 0x1E3F46, 'Montserrat', True, 1.1, 0.05),
        roundel(4.9, 2.55, 0.62, 0xFAF0D8),
    ),
)
boxside(
    'car2',
    204,
    1592,
    0x2C6470,
    0xF3E3BD,
    'FOUR',
    'Mesa & Mountain',
    lambda: (
        text('CORNERS', -4.8, 1.90, 0.58, 0xF3E3BD, 'Montserrat', True, 1.1, 0.05),
        box(-8.05, 8.05, 1.10, 1.32, 0xE0702C),
        roundel(4.9, 2.55, 0.62, 0xF3E3BD),
    ),
)
boxside(
    'car3',
    1076,
    1592,
    0x8F8B80,
    0x3A2A20,
    'HIGH',
    'Desert Grain Co-op',
    lambda: (
        text('PLAINS', -4.8, 1.90, 0.58, 0x3A2A20, 'Montserrat', True, 1.1, 0.05),
        roundel(4.9, 2.55, 0.62, 0xF3E3BD),
    ),
)
for i, (n, x, y, w, c, t, s) in enumerate(
    (
        ('hop0', 1352, 1324, 692, 0xB9B3A4, 0x7A2F1E, 'DESERT GRAIN'),
        ('hop1', 748, 1440, 692, 0xC98A4B, 0x3A1F16, 'FOUR CORNERS'),
    )
):
    with Side(n, x, y, w, 96, -6.7, 6.7, 2.0, 3.75):
        box(-7, 7, 1.9, 3.8, c)
        [line(a, 2, a, 3.75, 0.02, 0x000000, 0.2) for a in [-6.2 + k * 1.55 for k in range(9)]]
        text(s, 0.2, 2.62, 0.62, t, 'Montserrat', True, 1.2, 0.10)
        text('FCRR 4%d71' % (6 + i), -5.6, 3.36, 0.22, t, 'Liberation Sans', True)
        roundel(5.6, 2.9, 0.40, 0xF3E6CF)
    dirt(x, y, w, 96, 0.9, 70 + i)
for i, (n, y, c, t, s, k) in enumerate(
    (
        ('tank0', 168, 0xE6E3DA, 0x2A4A55, 'CLEARWATER SPRINGS', 0x2F8FA8),
        ('tank1', 214, 0xE6E3DA, 0x6B2A1C, 'PRICKLY PEAR SYRUP', 0xC23F6A),
    )
):
    with Side(n, 1388, y, 540, 44, -4.2, 4.2, 2.40, 3.04):
        box(-5, 5, 2.3, 3.1, c)
        box(-5, 5, 2.44, 2.50, k)
        box(-5, 5, 2.94, 3.0, k)
        text(s, 0, 2.585, 0.32, t, 'Montserrat', True, 1.2, 0.06)
    dirt(1388, y, 540, 44, 0.7, 90 + i, 1.6)
with Side('cab2', 1388, 546, 584, 124, -4.55, 4.55, 1.15, 3.55):
    box(-5, 5, 1, 3.7, 0xA8281C)
    [line(-4.55 + k * 0.075, 1.15, -4.55 + k * 0.075, 3.55, 0.008, 0x5A100A, 0.55) for k in range(122)]
    text('FOUR CORNERS', 0, 3.12, 0.27, 0xF3E6CF, 'Bitter', True, 1.35, 0.12)
    roundel(0, 2.35, 0.52, 0xF3E6CF)
    text('1909', -3.0, 1.42, 0.28, 0xF3E6CF, 'Bitter', True, 1.2, 0.04)
    for a in (-3.6, -2.1, 2.1, 3.6):
        rbox(a - 0.40, a + 0.40, 2.02, 2.84, 0.04, 0x5A130C)
        inside(a - 0.33, a + 0.33, 2.09, 2.78, people=0.35, kind='none')
        line(a, 2.09, a, 2.78, 0.03, 0x5A130C, 1, 1)
        line(a - 0.33, 2.45, a + 0.33, 2.45, 0.03, 0x5A130C, 1, 1)
dirt(1388, 546, 584, 124, 0.5, 99)
for n, k in (
    ('coach', 0.30),
    ('bag', 0.30),
    ('tender', 0.35),
    ('lcoach', 0.22),
    ('dome', 0.22),
    ('lbag', 0.22),
    ('lobs', 0.22),
    ('headR', 0.22),
    ('headL', 0.22),
    ('hood', 0.55),
):
    dirt(*R[n], k, hash(n) % 97 if 0 else sum(map(ord, n)))
a = np.frombuffer(A.get_data(), np.uint8).reshape(H, W, 4)[..., :3][..., ::-1]
m = np.frombuffer(M.get_data(), np.uint8).reshape(H, W, 4)[..., 0]
T = ROOT + '/tex/'
Image.fromarray(a.copy()).save(T + 'trains.webp', quality=86, method=6)
Image.fromarray(m.copy()).save(T + 'trainsa.webp', quality=90, method=6)
print({f: os.path.getsize(T + f) for f in ('trains.webp', 'trainsa.webp')}, len(R))
print(json.dumps(R, separators=(',', ':')))
