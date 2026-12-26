"""The trees that stand close to the road: real trunks and limbs, with small painted branches for foliage. Written to models/trees.json with where each piece sits in the picture."""

import numpy as np, json, pickle, base64, os
from math import pi, sin, cos

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = ROOT + '/tools/out/'
CELL = json.load(open(OUT + 'cells.json'))
K = pickle.load(open(OUT + 'keep.pkl', 'rb'))
R = np.random.default_rng(5)
V = lambda *a: np.array(a, 'f8')
unit = lambda a: a / np.maximum(1e-9, np.linalg.norm(a, axis=-1, keepdims=True))
N = 2048


def cell(n, pad=3):
    c = CELL[n]
    return (c['x'] + pad) / N, (c['y'] + pad) / N, (c['w'] - 2 * pad) / N, (c['h'] - 2 * pad) / N


tri = lambda t: np.abs((np.asarray(t) + 1) % 2 - 1)


class M:
    def __init__(s):
        s.P, s.N, s.U, s.A, s.C, s.I = [], [], [], [], [], []
        s.n = 0

    def add(s, P, Nn, U, A, C, I):
        s.P.append(P)
        s.N.append(Nn)
        s.U.append(U)
        s.A.append(A)
        s.C.append(np.broadcast_to(C, (len(P), 3)))
        s.I.append(np.asarray(I) + s.n)
        s.n += len(P)

    def tube(s, p, r0, r1, S, bark, rep, ao, col=(1, 1, 1), flare=0):
        n = len(p)
        d = unit(np.gradient(p, axis=0))
        ref = V(0, 1, 0) if abs(d[0][1]) < 0.9 else V(1, 0, 0)
        a = unit(np.cross(d, ref))
        b = np.cross(d, a)
        th = np.arange(S + 1) / S * 2 * pi
        o = a[:, None] * np.cos(th)[None, :, None] + b[:, None] * np.sin(th)[None, :, None]
        rr = np.linspace(r0, r1, n) * (1 + flare * np.exp(-np.arange(n) * 2.2))
        x, y, w, h = cell(bark)
        u = x + tri(np.arange(S + 1) / S * 2)[None, :] * w * np.ones((n, 1))
        v = y + tri(np.linspace(0, rep, n))[:, None] * h * np.ones((1, S + 1))
        i, j = np.meshgrid(np.arange(n - 1), np.arange(S), indexing='ij')
        q = (i * (S + 1) + j).ravel()
        I = np.stack([q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2], 1).ravel()
        aa = np.broadcast_to(np.asarray(ao, 'f8').reshape(-1, 1) if np.ndim(ao) else np.full((n, 1), ao), (n, S + 1))
        s.add(
            (p[:, None] + o * rr[:, None, None]).reshape(-1, 3),
            o.reshape(-1, 3),
            np.stack([u, v], -1).reshape(-1, 2),
            aa.ravel(),
            np.array(col),
            I,
        )

    def card(s, foot, up, face, size, name, nrm, ao, col=(1, 1, 1), flip=False, wide=1.0, fold=0, half=None):
        """a picture standing on its foot, growing along up and facing face"""
        up = unit(up)
        rt = unit(np.cross(up, face))
        fc = np.cross(rt, up)
        x, y, w, h = cell(name)
        e = 1 if not flip else -1
        L = []
        if fold:  # two leaves of a roof
            for sd in (-1, 1):
                q = unit(rt * sd - fc * fold)
                L.append(
                    (
                        [
                            foot,
                            foot + q * size * 0.5 * wide,
                            foot + q * size * 0.5 * wide + up * size,
                            foot + up * size,
                        ],
                        [(0.5, 1), (0.5 + 0.5 * sd * e, 1), (0.5 + 0.5 * sd * e, 0), (0.5, 0)],
                        sd,
                    )
                )
        else:
            L.append(
                (
                    [
                        foot - rt * size * 0.5 * wide,
                        foot + rt * size * 0.5 * wide,
                        foot + rt * size * 0.5 * wide + up * size,
                        foot - rt * size * 0.5 * wide + up * size,
                    ],
                    [(0.5 - 0.5 * e, 1), (0.5 + 0.5 * e, 1), (0.5 + 0.5 * e, 0), (0.5 - 0.5 * e, 0)],
                    1,
                )
            )
        for P, uv, sd in L:
            P = np.array(P)
            uv = np.array(uv, 'f8')
            s.add(
                P,
                nrm(P),
                np.stack([x + uv[:, 0] * w, y + uv[:, 1] * h], 1),
                ao(P),
                np.array(col),
                [0, 1, 2, 0, 2, 3] if sd > 0 else [0, 2, 1, 0, 3, 2],
            )


def at(p, t):
    n = len(p) - 1
    x = min(t * n, n - 1e-6)
    i = int(x)
    f = x - i
    return p[i] * (1 - f) + p[i + 1] * f, unit(p[i + 1] - p[i])


rd = lambda: unit(R.normal(size=3))
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
out = {}
for name, (seg, B, crown, tuft, lohi) in K.items():
    m = M()
    kind = name.rstrip('0123456789')
    bk = {
        'aspen': 'bark_aspen',
        'pine': 'bark_pine',
        'spruce': 'bark_spruce',
        'snag': 'bark_spruce',
        'cotton': 'bark_spruce',
        'juniper': 'bark_spruce',
        'palo': 'bark_aspen',
        'sage': 'bark_spruce',
        'brush': 'bark_spruce',
    }[kind]
    tr, r0, r1 = seg[0][0], seg[0][1], seg[0][2]
    if kind in ('aspen', 'spruce', 'pine'):
        cz, cw, ch = crown
        axis = lambda P, dn=0.10: np.stack(
            [np.interp(P[:, 2] - dn, tr[:, 2], tr[:, 0]), np.interp(P[:, 2] - dn, tr[:, 2], tr[:, 1]), P[:, 2] - dn], 1
        )
        rad = lambda P: np.linalg.norm(P[:, :2] - axis(P, 0)[:, :2], axis=1)
        nrm = lambda P: unit(unit(P - axis(P, 0.08)) + V(0, 0, 0.30))
        prof = (
            (lambda z: 0.02 + 0.20 * np.clip(1 - z, 0, 1) ** 0.9)
            if kind == 'spruce'
            else (lambda z: np.full_like(z, 0.15))
        )
        ao = lambda P: 0.42 + 0.58 * ss(0.15, 1.0, rad(P) / prof(P[:, 2])) * (0.80 + 0.20 * P[:, 2])
        base = 0.30 if kind == 'aspen' else 0.05 if kind == 'spruce' else 0.36
        k = {'aspen': 9, 'spruce': 5, 'pine': 7}[kind]
        p = tr[np.linspace(0, len(tr) - 1, k).round().astype(int)]
        m.tube(
            p,
            r0,
            r1,
            {'aspen': 7, 'spruce': 5, 'pine': 8}[kind],
            bk,
            {'aspen': 5, 'spruce': 6, 'pine': 5}[kind],
            np.where(p[:, 2] > base + 0.1, 0.62, 0.95),
            flare=0.35,
        )
    if kind == 'aspen':
        for b, L, t in B:
            if L > 0.085:
                m.tube(b[[0, len(b) // 2, -1]], 0.0038 * (1.15 - t * 0.6), 0.0010, 3, bk, 1, 0.7)
            if L > 0.05:
                for f, s in ((0.40, 0.115), (0.78, 0.125), (1.0, 0.105)):
                    if f == 0.40 and L < 0.11:
                        continue
                    q, d = at(b, f)
                    d = unit(d + V(0, 0, 0.35) + rd() * 0.35)
                    m.card(
                        q - d * s * 0.42,
                        d,
                        rd(),
                        s * R.uniform(0.9, 1.15),
                        'twigA' if R.random() < 0.55 else 'twigB',
                        nrm,
                        ao,
                        flip=R.random() < 0.5,
                    )
            elif R.random() < 0.38:
                q, d = at(b, 0.7)
                d = unit(d + rd() * 0.4)
                m.card(q - d * 0.045, d, rd(), 0.10, 'twigB', nrm, ao, flip=R.random() < 0.5)
        top = tr[-1]
        [m.card(top - V(0, 0, 0.075), unit(V(0, 0, 1) + rd() * 0.25), rd(), 0.11, 'twigA', nrm, ao) for _ in range(3)]
    elif kind == 'spruce':
        for i, (b, L, t) in enumerate(B):
            q, d = b[0], unit(b[-1] - b[0])
            s = np.linalg.norm(b[-1] - b[0]) * 1.10 + 0.012
            out_ = unit(V(d[0], d[1], 0))
            lean = V(0, 0, 1) - d * d[2]
            if i % 5 < 3:
                m.card(
                    q - d * 0.012,
                    d,
                    unit(lean + rd() * 0.12),
                    s,
                    'bough0' if i % 2 else 'bough1',
                    nrm,
                    ao,
                    wide=0.92,
                    fold=0.42,
                )
            else:
                m.card(
                    q - d * 0.012 + V(0, 0, -0.004),
                    d,
                    unit(np.cross(d, V(0, 0, 1)) + rd() * 0.35),
                    s,
                    'bough1' if i % 2 else 'bough0',
                    nrm,
                    ao,
                    wide=0.72,
                )
        [m.card(tr[-1] - V(0, 0, 0.085), V(0, 0, 1), rd(), 0.105, 'bough0', nrm, ao, wide=0.5) for _ in range(3)]
    elif kind == 'pine':
        for b, L, t in B:
            if L > 0.06:
                m.tube(b[[0, len(b) // 2, -1]], 0.0062 * (1.2 - t), 0.0020, 3, bk, 1, 0.7)
            for f in ((0.62, 1.0) if L > 0.06 else (1.0,)):
                if L <= 0.06 and R.random() < 0.45:
                    continue
                q, d = at(b, f)
                d = unit(d * 0.8 + V(0, 0, 0.55) + rd() * 0.3)
                s = 0.150 * R.uniform(0.85, 1.15)
                m.card(
                    q - d * s * 0.50,
                    d,
                    rd(),
                    s,
                    'tuft0' if R.random() < 0.5 else 'tuft1',
                    nrm,
                    ao,
                    flip=R.random() < 0.5,
                )
        [m.card(tr[-1] - V(0, 0, 0.09), unit(V(0, 0, 1) + rd() * 0.3), rd(), 0.15, 'tuft0', nrm, ao) for _ in range(4)]
    elif kind == 'snag':
        m.tube(tr[[0, 2, 4, 7, 9]], r0, r1, 6, bk, 6, 0.95, (1.9, 1.95, 2.0), 0.35)
        ii = [q for q in seg[1:]][::2]
        [m.tube(p[[0, 2, 4]], a, b, 3, bk, 1, 0.9, (1.9, 1.95, 2.0)) for p, a, b, c, S, u in ii]
    else:
        lo, hi = lohi
        P0 = np.concatenate([b for b, L, t in B])
        top = P0[:, 2].max()
        bot = np.percentile(P0[:, 2], 3)
        c0 = V(np.median(P0[:, 0]), np.median(P0[:, 1]), bot + (top - bot) * 0.30)
        half = V(*(np.percentile(np.abs(P0[:, :2] - c0[:2]), 96, 0) + 0.06), (top - bot) * 0.72)
        nrm = lambda P: unit((P - c0) / half + V(0, 0, 0.25))
        ao = lambda P: 0.36 + 0.64 * ss(0.35, 1.05, np.linalg.norm((P - c0) / half, axis=1)) * (
            0.72 + 0.28 * np.clip(P[:, 2], 0, 1)
        )
        tex, size, num, tint, wt = {
            'cotton': (('sprig',), 0.215, 150, (1, 1, 1), (1, 1, 1)),
            'juniper': (('scale',), 0.225, 150, (1, 1, 1), (1.05, 1, 1)),
            'palo': (('sprig',), 0.165, 150, (0.86, 1.0, 0.82), (0.62, 0.74, 0.36)),
            'sage': (('scale',), 0.30, 74, (1.95, 1.62, 2.2), (1, 1, 1)),
            'brush': (('sprig',), 0.27, 74, (1.12, 0.98, 0.95), (1, 1, 1)),
        }[kind]
        if name == 'cotton1':
            tint = (1.12, 0.96, 0.92)
        W = [q for q in seg if q[1] > (0.0075 if kind != 'sage' else 0.006)][: 26 if kind != 'sage' else 9]
        for i, (p, a, b, c, S, u) in enumerate(W):
            m.tube(
                p[np.linspace(0, len(p) - 1, 4 if i == 0 else 3).round().astype(int)],
                a,
                b,
                6 if i == 0 else 4 if a > 0.012 else 3,
                bk,
                2,
                0.62,
                wt,
            )
        for i in range(num):
            b, L, t = B[int(i * len(B) / num) % len(B)]
            q, d = at(b, R.uniform(0.35, 1))
            o = unit((q - c0) / half)
            d = unit(d * 0.5 + o * 0.7 + V(0, 0, 0.35) + rd() * 0.5)
            s = size * R.uniform(0.82, 1.15)
            f = q - d * s * 0.50
            f[2] = max(f[2], -0.02 if kind in ('sage', 'brush') else 0.05)
            m.card(f, d, unit(rd() + o * 0.5), s, tex[0], nrm, ao, tint, R.random() < 0.5)
    cat = lambda L: np.concatenate(L)
    P, Nn, U, A, C, I = cat(m.P), cat(m.N), cat(m.U), cat(m.A), cat(m.C), cat(m.I)
    out[name] = (P[:, [0, 2, 1]] * [1, 1, -1], unit(Nn[:, [0, 2, 1]] * [1, 1, -1]), U, A, C, I)
    print(f'{name:9s} {len(P):5d} points {len(I) // 3:5d} triangles', 'cards', sum(len(i) == 6 for i in m.I))
# pack: 16-bit places, picture places, directions, shade, tint
blob = bytearray()
head = {'cells': {k: [c['x'], c['y'], c['w'], c['h'], *c['box']] for k, c in CELL.items()}, 'groups': {}}
for k, (P, Nn, U, A, C, I) in out.items():
    lo = P.min(0)
    s = float((P.max(0) - lo).max())
    q = np.round((P - lo) / s * 65535).astype('<u2')
    e = Nn / np.abs(Nn).sum(1, keepdims=True)
    x, y = e[:, 0].copy(), e[:, 1].copy()
    g = e[:, 2] < 0
    x[g], y[g] = ((1 - np.abs(e[:, 1])) * np.where(e[:, 0] >= 0, 1, -1))[g], (
        (1 - np.abs(e[:, 0])) * np.where(e[:, 1] >= 0, 1, -1)
    )[g]
    o = np.round(np.stack([x, y], 1) * 127 + 128).astype('u1')
    uv = np.round(U * 65535).astype('<u2')
    a = np.round(np.clip(A, 0, 1) * 255).astype('u1')
    c = np.round(np.clip(C / 2.5, 0, 1) * 255).astype('u1')
    parts = [q.T.tobytes(), uv.T.tobytes(), o.T.tobytes(), a.tobytes(), c.T.tobytes(), I.astype('<u2').tobytes()]
    off = []
    for b in parts:
        off.append(len(blob))
        blob += b
        blob += b'\0' * (len(blob) % 2)
    head['groups'][k] = {'v': len(P), 'i': len(I), 'lo': [round(float(v), 5) for v in lo], 's': round(s, 6), 'o': off}
head['data'] = base64.b64encode(bytes(blob)).decode()
f = ROOT + '/models/trees.json'
json.dump(head, open(f, 'w'), separators=(',', ':'))
print(os.path.getsize(f) // 1024, 'KB')
