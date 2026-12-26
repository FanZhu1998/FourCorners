# paints 76.25 m of old two-lane road, 9.6 m across, joined end to end: how far each spot is from the nearest crack (left half), and how worn and stained it is (right half)
import numpy as np, cv2, os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = ROOT + '/tools/out/'
os.makedirs(OUT, exist_ok=True)
W, L = 960, 7625
OW, OL = 512, 4096
M = 100.0
rg = np.random.default_rng(12)  # drawn at 1 cm


def fbm1(n, first, oct, seed, g=0.55):
    r = np.random.default_rng(seed)
    t = np.linspace(0, 1, n)
    o = np.zeros(n)
    a = 1
    for k in range(oct):
        c = int(first * 2**k) + 2
        o += a * np.interp(t * (c - 1), np.arange(c), r.standard_normal(c))
        a *= g
    return o


seal = np.zeros((L, W), 'u1')
hair = np.zeros((L, W), 'u1')


def draw(im, x, y, w):  # x across, y along, in metres; wraps at the ends
    p = np.stack([x * M, y * M], 1)
    for oy in (-L, 0, L):
        q = ((p + (0, oy)) * 16).astype(np.int32)
        if q[:, 1].max() < -1600 or q[:, 1].min() > (L + 100) * 16:
            continue
        for k in range(len(q) - 1):
            cv2.line(im, tuple(map(int, q[k])), tuple(map(int, q[k + 1])), 255, max(1, int(w[k])), cv2.LINE_AA, 4)


def crack(x0, y0, x1, y1, amp, wide, seed, im):
    n = max(24, int(np.hypot(x1 - x0, y1 - y0) * 14))
    t = np.linspace(0, 1, n)
    f = fbm1(n, max(3, np.hypot(x1 - x0, y1 - y0) * 1.1), 5, seed)
    f -= f[0] + (f[-1] - f[0]) * t
    dx, dy = x1 - x0, y1 - y0
    l = np.hypot(dx, dy)
    x = x0 + dx * t - dy / l * f * amp
    y = y0 + dy * t + dx / l * f * amp
    draw(im, x, y, (wide * (1 + 0.35 * fbm1(n, n / 3, 2, seed + 1))).clip(1, 99))
    return x, y


# cold cracks run right across every so often; the crew has poured tar in most of them
y = 3.2
k = 0
cross = []
while y < 76.25 - 3:
    kind = rg.random()
    s = rg.normal(0, 0.5)
    if kind < 0.66:
        a, b = -4.75, 4.75
    elif kind < 0.83:
        a, b = -4.75, rg.uniform(-0.2, 1.2)
    else:
        a, b = rg.uniform(-1.2, 0.2), 4.75
    x, yy = crack(
        a + 4.8,
        y - s * 0.5,
        b + 4.8,
        y + s * 0.5,
        0.085,
        rg.uniform(3.6, 6.2) if rg.random() < 0.8 else 1,
        100 + k,
        seal if rg.random() < 0.85 else hair,
    )
    cross.append((x, yy))
    if rg.random() < 0.4:  # a fork
        i = int(len(x) * rg.uniform(0.25, 0.75))
        dr = rg.choice([-1, 1])
        crack(
            x[i],
            yy[i],
            x[i] + dr * rg.uniform(0.9, 2.4),
            yy[i] + rg.choice([-1, 1]) * rg.uniform(0.6, 1.7),
            0.07,
            rg.uniform(2.8, 4.6),
            300 + k,
            seal,
        )
    k += 1
    y += rg.uniform(3.8, 9.5)
# long ones wander beside the wheel tracks and along the joint in the middle
for i, (x0, a, b) in enumerate(
    [(4.62, 5, 31), (4.95, 44, 69), (1.55, 12, 30), (8.1, 38, 63), (6.0, 22, 35), (3.35, 54, 66), (8.55, 2, 14)]
):
    crack(x0, a, x0 + rg.normal(0, 0.18), b, 0.16, rg.uniform(3.2, 5.0), 500 + i, seal if i % 5 != 4 else hair)
# fine cracking where the wheels run
for i in range(15):
    cx = 4.8 + rg.choice([-1, 1]) * 1.85 + rg.choice([-1, 1]) * 0.82
    cy = rg.uniform(0, 76)
    n = int(rg.uniform(10, 40))
    P = np.stack([cx + rg.normal(0, 0.26, n), cy + rg.normal(0, 1.25, n)], 1)
    sub = cv2.Subdiv2D((-5000, -90000, 100000, 300000))
    [sub.insert((float(a * M), float(b * M))) for a, b in P]
    fac, _ = sub.getVoronoiFacetList([])
    for f in fac:
        f = np.array(f) / M
        if len(f) < 3 or np.ptp(f[:, 0]) > 0.9 or np.ptp(f[:, 1]) > 1.4:
            continue
        g = np.concatenate([f, f[:1]])
        for q in range(len(g) - 1):
            if rg.random() < 0.62:
                crack(*g[q], *g[q + 1], 0.012, 1, 900 + q + i * 50, hair)
for i in range(34):  # stray hairlines
    a = rg.uniform(0, 6.28)
    x0, y0, l = rg.uniform(0.3, 9.3), rg.uniform(0, 76), rg.uniform(0.5, 2.6)
    crack(x0, y0, x0 + np.cos(a) * l * 0.6, y0 + np.sin(a) * l, 0.05, 1, 2000 + i, hair)


def dist(m):
    e = np.concatenate([m[-60:], m, m[:60]])
    e = cv2.copyMakeBorder(e, 0, 0, 60, 60, cv2.BORDER_REPLICATE)
    o = cv2.distanceTransform((e < 128).astype('u1'), cv2.DIST_L2, 5) - cv2.distanceTransform(
        (e >= 128).astype('u1'), cv2.DIST_L2, 5
    )
    return o[60:-60, 60:-60] / M


ds = dist(seal)
dh = dist(hair)
d = np.minimum(
    ds + 0.024, np.maximum(dh, 0) + 0.020
)  # the seal's edge and a hairline's middle both sit near 2.2 cm, where the shader draws the line


# wear: streaks along the way the wheels go, drips of oil down each lane, a few stains, soft small-scale mottling
def noise(cx, cy, oct, seed, g=0.5):
    o = np.zeros((OL, OW), 'f4')
    a = 1
    tot = 0
    r = np.random.default_rng(seed)
    for k in range(oct):
        nx, ny = int(cx * 2**k), int(cy * 2**k)
        if nx > OW or ny > OL:
            break
        n = r.standard_normal((ny, nx + 4)).astype('f4')
        n = np.concatenate([n[-3:], n, n[:3]])
        s = OL / ny
        b = cv2.resize(n, (int((nx + 4) * OW / nx), int(round((ny + 6) * s))), interpolation=cv2.INTER_CUBIC)
        y0 = int(round(3 * s))
        o += a * b[y0 : y0 + OL, :OW]
        tot += a * a
        a *= g
    return o / np.sqrt(tot)


X = (np.arange(OW) + 0.5) / OW * 9.6 - 4.8
t = 0.5 + 0.050 * noise(16, 5, 4, 41, 0.62) + 0.030 * noise(9, 46, 4, 42) + 0.022 * noise(120, 500, 2, 43)
for c in (-1.85, 1.85):
    t += (-0.075 * np.exp(-(((X - c) / 0.30) ** 2)) * (0.75 + 0.5 * noise(3, 30, 3, 44 + int(c > 0)))) + (
        -0.035 * (np.exp(-(((X - c - 0.82) / 0.30) ** 2)) + np.exp(-(((X - c + 0.82) / 0.30) ** 2)))
    ).astype('f4')
sp = np.zeros((OL, OW), 'f4')
for i in range(230):
    c = rg.choice([-1.85, 1.85]) + rg.normal(0, 0.22) if i < 150 else rg.uniform(-4.4, 4.4)
    r = rg.uniform(0.015, 0.05)
    cv2.ellipse(
        sp,
        (int((c + 4.8) / 9.6 * OW * 16), int(rg.uniform(0.01, 0.99) * OL * 16)),
        (int(r / 9.6 * OW * 16), int(r * rg.uniform(1, 2) / 76.25 * OL * 16)),
        0,
        0,
        360,
        float(rg.uniform(0.05, 0.13)),
        -1,
        cv2.LINE_AA,
        4,
    )
t -= cv2.GaussianBlur(sp, (0, 0), 0.9)
ds2 = cv2.resize(np.clip(ds, -0.1, 0.6), (OW, OL), interpolation=cv2.INTER_AREA)
t -= 0.05 * np.exp(-np.maximum(ds2, 0) / 0.05)  # tar bleeds a little past its edge
dd = cv2.resize(np.clip(d, -0.02, 0.30), (OW, OL), interpolation=cv2.INTER_AREA)
A = np.clip(np.sqrt(np.clip((dd + 0.02) / 0.32, 0, 1)) * 255, 0, 255)
B = np.clip(t * 255, 0, 255)
im = np.concatenate([A, B], 1).round().astype('u1')
o = ROOT + '/tex/road.webp'
Image.fromarray(im).convert('RGB').save(o, quality=86, method=6)
print(os.path.getsize(o) // 1024, 'KB', im.shape)
# where rain stands: in the wheel tracks, along the crumbling edges and in every dip. Brighter means deeper, so the longer it has rained the farther a pool reaches
dip = 0.62 * noise(4, 17, 7, 61, 0.56) + 0.34 * noise(13, 60, 5, 62, 0.6)
for c in (-1.85, 1.85):
    for q in (-0.82, 0.82):
        dip += (
            0.80
            * np.exp(-(((X - c - q) / 0.30) ** 2))
            * (0.8 + 0.35 * noise(3, 24, 3, 63 + int(c > 0) + 2 * int(q > 0)))
        ).astype('f4')
dip += (0.55 * np.clip((np.abs(X) - 3.5) / 1.1, 0, 1)).astype('f4') - 0.42 * np.exp(-((X / 0.55) ** 2)).astype('f4')
P = np.clip(0.5 + 0.21 * (dip - dip.mean()), 0, 1)
Image.fromarray((P * 255 + 0.5).astype('u1')).convert('RGB').save(ROOT + '/tex/roadw.webp', quality=72, method=6)
print(
    os.path.getsize(ROOT + '/tex/roadw.webp') // 1024,
    'KB',
    [float(np.quantile(P, q).round(3)) for q in (0.05, 0.25, 0.5, 0.75, 0.95)],
)
v = np.concatenate(
    [
        np.clip((cv2.resize(d, (480, 3812))[:1600] - 0.0) / 0.06, 0, 1) * 255,
        cv2.resize(t, (480, 3812))[:1600] * 255 * 1.0,
    ],
    1,
)
cv2.imwrite(OUT + 'road.jpg', v, [1, 90])
