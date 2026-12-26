# paints six seamless squares used up close and far away: grass, gravel, sand, rock face, forest from above, asphalt.
# colour squares hold colour divided by its average (0.5 = average); shape squares hold slope right, slope up, height;
# matter squares hold how rough each spot is and how much open sky it sees
import numpy as np, cv2, os, subprocess, sys
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
D = ROOT + '/tex/'
OUT = ROOT + '/tools/out/'
os.makedirs(OUT, exist_ok=True)
N = 512
rg = np.random.default_rng(4)
yy, xx = np.mgrid[0:N, 0:N].astype('f4')


def smooth_noise(cells, oct=4, seed=0, ax=1, ay=1, g=0.5):
    """seamless cloudy noise, about -1..1; ax, ay stretch it"""
    out = np.zeros((N, N), 'f4')
    a = 1
    tot = 0
    r = np.random.default_rng(seed)
    for o in range(oct):
        cx, cy = max(2, int(cells * ax * 2**o)), max(2, int(cells * ay * 2**o))
        if cx > N or cy > N:
            break
        n = r.standard_normal((cy, cx)).astype('f4')
        n = np.tile(n, (3, 3))
        b = cv2.resize(n, (3 * N, 3 * N), interpolation=cv2.INTER_CUBIC)[N : 2 * N, N : 2 * N]
        out += b * a
        tot += a * a
        a *= g
    return out / np.sqrt(tot)


def blur(a, s):
    k = int(s * 4) | 1
    p = k
    b = cv2.copyMakeBorder(a, p, p, p, p, cv2.BORDER_WRAP)
    return cv2.GaussianBlur(b, (k, k), s)[p:-p, p:-p]


def slopes(h, px):  # h in the same units as px
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px)
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px)
    l = np.sqrt(gx * gx + gy * gy + 1)
    return -gx / l, gy / l  # up in the picture is +y


def hollow(h, s, k):
    return np.clip(1 - k * np.maximum(blur(h, s) - h, 0), 0, 1)


def pack(col, h, px, lift=1):
    m = col.reshape(-1, 3).mean(0)
    c = np.clip(col / m * 0.5, 0, 1)
    nx, ny = slopes(h * lift, px)
    hh = (h - h.min()) / (np.ptp(h) + 1e-9)
    return c, np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, hh])


def matter(ro, h, *open_):  # open_: pairs of (how far around to look, how strongly hollows darken)
    a = np.ones((N, N), 'f4')
    for s, k in open_:
        a *= hollow(h, s, k)
    return np.dstack([np.clip(ro, 0, 1), np.clip(a, 0, 1), np.zeros((N, N), 'f4')])


def pebbles(n, lo, hi, seed, h, col, pal, pw=2.6, sink=0.35, vary=0.16, ro=None, smooth=(0.35, 0.8)):
    r = np.random.default_rng(seed)
    r2 = np.random.default_rng(seed + 9000)  # how worn each stone is
    rad = lo * (1 - r.random(n) * (1 - (lo / hi) ** pw)) ** (-1 / pw)
    rad = np.sort(rad)
    for q in rad:
        cx, cy = r.random(2) * N
        e = 0.62 + 0.38 * r.random()
        t = r.random() * np.pi
        R = int(q * 1.25) + 2
        ix, iy = int(cx), int(cy)
        ys = np.arange(iy - R, iy + R + 1)
        xs = np.arange(ix - R, ix + R + 1)
        X, Y = np.meshgrid(xs - cx, ys - cy)
        u = (X * np.cos(t) + Y * np.sin(t)) / q
        v = (-X * np.sin(t) + Y * np.cos(t)) / (q * e)
        a1, a2, a3 = r.random(3) * 6.28
        ang = np.arctan2(v, u)
        d = np.sqrt(u * u + v * v) * (
            1 + 0.10 * np.sin(2 * ang + a1) + 0.07 * np.sin(3 * ang + a2) + 0.05 * np.sin(5 * ang + a3)
        )
        f = np.clip(1 - d**2.6, 0, None) ** 0.55
        z = f * q * (0.55 + 0.25 * r.random()) - q * sink
        m = d < 1
        I = np.ix_(ys % N, xs % N)
        base = h[I]
        up = m & (z + base * 0.6 > base)
        nb = np.where(up, z + base * 0.6, base)
        h[I] = nb
        c = np.array(pal[r.integers(len(pal))]) * (1 + vary * (r.random() - 0.5) * 2)
        s = np.clip((z + q * sink) / q * 1.5, 0, 1)
        cc = c[None, None] * (0.70 + 0.34 * s[..., None])
        col[I] = np.where(up[..., None], cc, col[I])
        if ro is not None:  # rounded tops are rubbed smooth, the sides stay rough
            q_ = smooth[0] + (smooth[1] - smooth[0]) * r2.random()
            ro[I] = np.where(up, q_ + (1 - q_) * 0.45 * (1 - s), ro[I])


def grass():
    col = np.zeros((N, N, 3), 'u1')
    soil = 0.5 + 0.12 * smooth_noise(7, 5, 3)
    base = np.dstack([soil * 0.30, soil * 0.27, soil * 0.13])
    im = (np.clip(base, 0, 1) * 255).astype('u1').copy()
    z = np.zeros((N, N), 'u1')
    r = np.random.default_rng(8)
    patch = smooth_noise(3, 3, 5)
    pal = np.array(
        [
            (0.33, 0.40, 0.13),
            (0.42, 0.47, 0.17),
            (0.55, 0.53, 0.22),
            (0.68, 0.60, 0.30),
            (0.27, 0.36, 0.12),
            (0.48, 0.50, 0.18),
        ]
    )
    n = 15000
    for i in range(n):
        t = i / n
        x, y = r.random(2) * N
        p = patch[int(y) % N, int(x) % N]
        a = r.random() * 6.283
        L = (9 + 19 * r.random()) * (1.0 + 0.15 * p)
        bend = (r.random() - 0.5) * 1.5
        dry = np.clip(0.22 + 0.20 * p + 0.22 * (r.random() - 0.5) * 2, 0, 1)
        c = pal[[2, 3][r.integers(2)]] if r.random() < dry else pal[[0, 1, 4, 5][r.integers(4)]]
        pts = []
        X, Y = x, y
        for k in range(5):
            pts.append((X, Y))
            X += np.cos(a) * L / 4
            Y += np.sin(a) * L / 4
            a += bend / 4
        P = np.array(pts)
        sh = 0.40 + 0.62 * t
        for ox in (-N, 0, N):
            if P[:, 0].max() + ox < -2 or P[:, 0].min() + ox > N + 2:
                continue
            for oy in (-N, 0, N):
                if P[:, 1].max() + oy < -2 or P[:, 1].min() + oy > N + 2:
                    continue
                Q = ((P + (ox, oy)) * 16).astype(np.int32)
                for k in range(4):
                    s = sh * (0.72 + 0.13 * k)
                    w = 2 if k < 2 else 1
                    cv2.line(
                        im,
                        tuple(map(int, Q[k])),
                        tuple(map(int, Q[k + 1])),
                        tuple(float(v) for v in np.clip(c * s, 0, 1) * 255),
                        w,
                        cv2.LINE_AA,
                        4,
                    )
                    cv2.line(
                        z,
                        tuple(map(int, Q[k])),
                        tuple(map(int, Q[k + 1])),
                        float(min(255, (60 + 150 * t) * (0.6 + 0.13 * k))),
                        w,
                        cv2.LINE_AA,
                        4,
                    )
    h = blur(z.astype('f4') / 255 * 9, 0.7)
    c = im.astype('f4') / 255
    c *= hollow(h, 5, 0.10)[..., None]
    bl = blur(np.clip(z.astype('f4') / 255 * 2.2, 0, 1), 0.6)  # blades have a waxy skin, soil has none
    ro = 0.96 - 0.44 * bl + 0.05 * smooth_noise(90, 2, 91)
    return *pack(c, h, 1.0, 0.6), matter(ro, h, (5, 0.10), (2, 0.14))


def gravel():
    s = smooth_noise(9, 6, 21)
    h = s * 1.2
    t = (0.5 + 0.10 * s + 0.06 * smooth_noise(60, 3, 22))[..., None]
    col = t * np.array([[[0.80, 0.70, 0.58]]]).astype('f4')
    pal = [
        (0.62, 0.57, 0.51),
        (0.50, 0.46, 0.42),
        (0.72, 0.64, 0.53),
        (0.44, 0.41, 0.39),
        (0.78, 0.73, 0.66),
        (0.58, 0.48, 0.39),
    ]
    ro = 0.95 + 0.04 * smooth_noise(70, 2, 92)
    pebbles(5200, 1.6, 5, 31, h, col, pal, ro=ro)
    pebbles(900, 4.5, 12, 32, h, col, pal, ro=ro)
    pebbles(70, 11, 24, 33, h, col, pal, sink=0.45, ro=ro)
    col *= 1 + 0.05 * rg.standard_normal((N, N, 1)).astype('f4')
    col *= hollow(h, 3, 0.13)[..., None] * hollow(h, 9, 0.05)[..., None]
    return *pack(col, h, 1.0, 0.8), matter(ro, h, (3, 0.16), (9, 0.05))


def sand():
    w = smooth_noise(3, 3, 41) * 14
    rip = np.sin((yy + w * 1.5 + 3 * smooth_noise(6, 2, 44)) * 2 * np.pi * 22 / N + np.sin(xx * 2 * np.pi / N) * 1.2)
    mask = np.clip(0.5 + 0.9 * smooth_noise(3, 2, 42), 0, 1)
    s = smooth_noise(12, 6, 43)
    h = rip * mask * 1.1 + s * 1.0
    t = (0.5 + 0.035 * rip * mask + 0.055 * s + 0.05 * smooth_noise(90, 2, 45))[..., None]
    col = t * np.array([[[0.86, 0.78, 0.68]]]).astype('f4')
    pal = [(0.52, 0.44, 0.37), (0.66, 0.57, 0.48), (0.42, 0.36, 0.31), (0.74, 0.68, 0.60)]
    ro = 0.93 + 0.03 * smooth_noise(90, 2, 93)
    r3 = np.random.default_rng(94)  # here and there a grain of quartz lies flat and catches the sun
    k = r3.random((N, N)) < 0.006
    ro = np.where(k, 0.22 + 0.3 * r3.random((N, N)), ro).astype('f4')
    pebbles(620, 1.3, 4, 46, h, col, pal, ro=ro)
    pebbles(40, 5, 11, 47, h, col, pal, sink=0.5, ro=ro)
    im = (np.clip(col, 0, 1) * 255).astype('u1').copy()
    r = np.random.default_rng(48)
    for i in range(70):  # bits of dry twig and grass
        x, y = r.random(2) * N
        a = r.random() * 6.283
        L = 6 + 16 * r.random()
        c = [(0.36, 0.29, 0.22), (0.72, 0.64, 0.45)][r.integers(2)]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                cv2.line(
                    im,
                    (int((x + ox) * 16), int((y + oy) * 16)),
                    (int((x + ox + np.cos(a) * L) * 16), int((y + oy + np.sin(a) * L) * 16)),
                    tuple(v * 255 for v in c),
                    1,
                    cv2.LINE_AA,
                    4,
                )
    col = im.astype('f4') / 255
    col *= 1 + 0.045 * rg.standard_normal((N, N, 1)).astype('f4')
    col *= hollow(h, 3, 0.10)[..., None]
    return *pack(col, h, 1.0, 0.7), matter(ro, h, (3, 0.12), (14, 0.03))


def cells(n, seed, ax=1.0, ay=1.0):  # distance to the border between neighbouring blocks, and a number for each block
    r = np.random.default_rng(seed)
    p = r.random((n, 2)) * N
    P = np.concatenate([p + (ox, oy) for ox in (-N, 0, N) for oy in (-N, 0, N)]).astype('f4')
    idd = np.tile(r.random(n), 9)
    X = xx.ravel() * ax
    Y = yy.ravel() * ay
    from scipy.spatial import cKDTree

    wx = smooth_noise(6, 4, seed + 1).ravel() * 7
    wy = smooth_noise(6, 4, seed + 2).ravel() * 7
    t = cKDTree(P * (ax, ay))
    d, i = t.query(np.stack([X + wx * ax, Y + wy * ay], 1), k=2)
    return (d[:, 1] - d[:, 0]).reshape(N, N).astype('f4'), idd[i[:, 0]].reshape(N, N).astype('f4')


def rock():
    # a steep face of rock: rain has cut branching gullies down it, and it is broken by cracks and ledges
    h0 = smooth_noise(4, 6, 61, 1.0, 0.8) * 13 + smooth_noise(3, 2, 62) * 6
    h0.astype('f4').tofile(OUT + 'er0.f32')
    subprocess.run(
        [OUT + 'erode', OUT + 'er0.f32', OUT + 'er1.f32', OUT + 'er2.f32', '512', '330000', '.9'], check=True
    )
    e = np.fromfile(OUT + 'er1.f32', 'f4').reshape(N, N)
    fl = np.log1p(np.fromfile(OUT + 'er2.f32', 'f4').reshape(N, N))
    fl = blur(fl, 1.2)
    fl = (fl - fl.min()) / np.ptp(fl)
    d = np.clip(h0 - e, -4, 60)
    e1, i1 = cells(120, 65, 1.0, 0.45)
    e2, i2 = cells(620, 66, 1.0, 0.6)
    f = smooth_noise(26, 5, 67)
    led = np.sin((yy * 1.0 + smooth_noise(5, 3, 68) * 22) * 2 * np.pi * 9 / N) * 0.5 + 0.5
    led = np.clip((led - 0.72) / 0.28, 0, 1)
    h = e * 1.0 + i1 * 3.2 + np.minimum(e1, 4) * 0.35 + i2 * 1.5 + np.minimum(e2, 2.2) * 0.45 + f * 0.8 + led * 2.4
    h = blur(h, 0.6)
    big = h - blur(h, 22)
    t = 0.47 + 0.0085 * np.clip(big, -14, 14) + 0.045 * (i1 - 0.5) + 0.035 * (i2 - 0.5) + 0.045 * f + 0.05 * led
    crack = np.clip(e1 / 2.4, 0, 1) * 0.22 + 0.78
    t *= crack
    t *= hollow(h, 3.5, 0.05)
    t = t * (1 - 0.20 * fl) + 0.05 * fl
    col = np.dstack([t * (1.0 + 0.05 * (i1 - 0.5)), t * (0.99 + 0.02 * (i2 - 0.5)), t * (0.975 - 0.05 * (i1 - 0.5))])
    # water has polished its runs; fresh breaks and cracks are rough
    ro = (
        0.82
        - 0.38 * np.clip(1.35 - fl * 1.6, 0, 1)
        + 0.10 * (i2 - 0.5)
        + 0.16 * (1 - np.clip(e1 / 2.4, 0, 1))
        + 0.05 * f
    )
    return *pack(col, h, 1.0, 0.42), matter(ro, h, (3.5, 0.06), (14, 0.02))


def canopy():  # 96 m of forest from above: 5.3 dots to the metre
    r = np.random.default_rng(71)
    h = np.full((N, N), 0, 'f4')
    idm = np.zeros((N, N), 'f4')
    k = 5.33
    pts = []
    tries = 0
    G = {}
    while tries < 16000:
        tries += 1
        p = r.random(2) * N
        q = (1.45 + 1.25 * r.random() ** 1.4) * k
        c = (int(p[0] // 24), int(p[1] // 24))
        ok = True
        for a in range(-1, 2):
            for b in range(-1, 2):
                for x, y, s in G.get(((c[0] + a) % 22, (c[1] + b) % 22), ()):
                    dx = abs(p[0] - x)
                    dy = abs(p[1] - y)
                    dx = min(dx, N - dx)
                    dy = min(dy, N - dy)
                    if dx * dx + dy * dy < (0.62 * (q + s)) ** 2:
                        ok = False
                        break
        if ok:
            G.setdefault(c, []).append((p[0], p[1], q))
            pts.append((p[0], p[1], q))
    for cx, cy, q in pts:
        R = int(q * 1.3) + 2
        ys = np.arange(int(cy) - R, int(cy) + R + 1)
        xs = np.arange(int(cx) - R, int(cx) + R + 1)
        X, Y = np.meshgrid(xs - cx, ys - cy)
        a = np.arctan2(Y, X)
        a0 = r.random() * 6.28
        d = np.sqrt(X * X + Y * Y) / q * (1 + 0.13 * np.sin(7 * a + a0) + 0.08 * np.sin(13 * a + a0 * 3))
        top = q * (2.0 + 0.9 * r.random())
        z = np.clip(1 - d, 0, None) ** 0.86 * top + (d < 1) * q * 0.35
        I = np.ix_(ys % N, xs % N)
        up = z > h[I]
        h[I] = np.where(up, z, h[I])
        idm[I] = np.where(up, r.random(), idm[I])
    h += smooth_noise(70, 2, 72) * 0.9 * (h > 0)
    sh = np.clip(h / (11 * 2.6), 0, 1)
    s = (0.16 + 0.84 * sh**0.8) * hollow(h, 6, 0.035)
    print(len(pts), 'trees, bare', float((h <= 0.5).mean()).__round__(2))
    nx, ny = slopes(h * 0.55, 1.0)
    return (
        np.dstack([np.clip(s / s.mean() * 0.4, 0, 1), idm, np.where(h > 0.5, 1.0, 0.0)]),
        np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, sh]),
        matter(np.where(h > 0.5, 0.62, 0.95), h, (6, 0.035)),
    )


def asphalt():  # 1.6 m of old road: stone chips packed edge to edge in tar, worn flat on top. No large patches in it, or they would show up over and over
    h = np.zeros((N, N), 'f4')
    col = np.full((N, N, 3), 0.20, 'f4')
    pal = [
        (0.60, 0.59, 0.58),
        (0.49, 0.48, 0.47),
        (0.72, 0.70, 0.66),
        (0.40, 0.40, 0.41),
        (0.57, 0.53, 0.48),
        (0.65, 0.65, 0.65),
        (0.34, 0.35, 0.37),
        (0.53, 0.50, 0.49),
    ]
    ro = np.full(
        (N, N), 0.62, 'f4'
    )  # tar has a dull shine of its own; tyres polish the stone chips, some more than others
    pebbles(24000, 1.5, 3.0, 82, h, col, pal, pw=3.0, sink=0.35, vary=0.22, ro=ro, smooth=(0.42, 0.95))
    pebbles(1500, 2.6, 4.4, 83, h, col, pal, sink=0.5, ro=ro, smooth=(0.36, 0.9))
    f = smooth_noise(40, 4, 81)
    col *= (1 + 0.05 * f)[..., None]
    col *= hollow(h, 2, 0.16)[..., None]
    col = col / np.dstack([blur(col.mean(2), 40)] * 3) * col.mean()
    return *pack(np.clip(col, 0, 1), np.minimum(h, 1.7), 1.0, 0.55), matter(ro, h, (2, 0.18), (5, 0.05))


if len(sys.argv) > 1 and sys.argv[1] == 'asphalt':  # repaint only the last square
    z = np.load(OUT + 'ground.npz')
    A, B = z['A'].copy(), z['B'].copy()
    C = z['C'].copy()
    a, b, c = asphalt()
    A[-N:], B[-N:], C[-N:] = ((np.clip(q, 0, 1) * 255 + 0.5).astype('u1') for q in (a, b, c))
    np.savez(OUT + 'ground.npz', A=A, B=B, C=C)
    for q, n in ((A, 'ground'), (B, 'groundn'), (C, 'groundm')):
        Image.fromarray(q).save(D + n + '.webp', quality=82, method=6)
    print(a.std((0, 1)), os.path.getsize(D + 'ground.webp') // 1024, os.path.getsize(D + 'groundn.webp') // 1024)
    cv2.imwrite(OUT + 'asphalt.png', (np.concatenate([a, b], 1)[..., ::-1] * 255).clip(0, 255).astype('u1'))
    sys.exit()
T = [grass(), gravel(), sand(), rock(), canopy(), asphalt()]
A = np.concatenate([t[0] for t in T], 0)
B = np.concatenate([t[1] for t in T], 0)
C = np.concatenate([t[2] for t in T], 0)
A, B, C = ((np.clip(q, 0, 1) * 255 + 0.5).astype('u1') for q in (A, B, C))
np.savez(OUT + 'ground.npz', A=A, B=B, C=C)
for q, n in ((A, 'ground'), (B, 'groundn'), (C, 'groundm')):
    Image.fromarray(q).save(D + n + '.webp', quality=82, method=6)
    print(n, os.path.getsize(D + n + '.webp') // 1024, 'KB')
cv2.imwrite(
    OUT + 'ground.jpg',
    (
        np.clip(np.concatenate([np.concatenate([t[0] for t in T], 1), np.concatenate([t[1] for t in T], 1)], 0), 0, 1)[
            ..., ::-1
        ]
        * 255
    ).astype('u1'),
    [1, 88],
)
r = T[3]
L = np.array([-0.6, 0.55, 0.55])
L /= np.linalg.norm(L)
n = r[1][..., :2] * 2 - 1
nz = np.sqrt(np.clip(1 - (n**2).sum(-1), 0, 1))
s = np.clip(n[..., 0] * L[0] + n[..., 1] * L[1] + nz * L[2], 0, 1) * 1.1 + 0.25
im = np.clip(r[0] * 1.1 * s[..., None], 0, 1)
im = np.tile(im, (2, 2, 1))
cv2.imwrite(OUT + 'rock.jpg', (im[..., ::-1] * 255).astype('u1'), [1, 90])
