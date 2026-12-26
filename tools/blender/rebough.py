"""repaints the two spruce bough pictures in the tree sheet: separate twigs with air between them instead of one filled leaf shape"""

import sys
from trees import *
import cv2
from PIL import Image

SP1, SP2 = [0x233E30, 0x5A7B55], [0x2A4738, 0x6F8F70]


def bough2(seed, pal):
    r = np.random.default_rng(seed)
    T = Tree()
    m = bend((0, 0, -0.49), (0, 0, 1), 0.97, 8, 0, 0.07, seed)
    T.limb(m, 0.010, 0.002, 'spruce', 4)
    P, N, U, S, C, K = [], [], [], [], [], []
    cols = np.array([hexs(c) for c in pal])
    nt = 27

    def needles(a, b, l, t, sz):
        k = max(8, int(l / 0.0030))
        f = r.random(k)
        w = rnd_dir(k, r)
        nd = unit(b * 0.95 + w - b * (w @ b)[:, None])
        pp = a + b * (f * l)[:, None]
        P.append(pp + nd * 0.006)
        U.append(nd)
        N.append(unit(np.cross(nd, rnd_dir(k, r))))
        S.append(np.full(k, sz) * (1.05 - 0.35 * f))
        C.append(lerp(cols[0], cols[1], (f * 0.75 + 0.25 * t)[:, None]) * r.uniform(0.75, 1.2, (k, 1)))
        K.append(unit(V(0, -1, 0.1)[None] + nd * 0.5 + np.stack([pp[:, 0] * 0.8, 0 * f, 0 * f], 1)))

    for i in range(nt):
        t = 0.06 + 0.93 * (i + r.uniform(-0.2, 0.2)) / nt
        s = 1 if i % 2 else -1
        q, d = along(m, np.clip(t, 0, 1))
        prof = min(1, (t + 0.10) * 3.6) ** 0.8 * (1 - t) ** 0.70
        ln = 0.47 * prof * r.uniform(0.62, 1.12) + 0.03
        td = unit(d * r.uniform(0.62, 1.0) + V(s, 0, 0) + V(0, r.uniform(-0.25, 0.25), 0))
        T.limb([q, q + td * ln], 0.0035, 0.001, 'spruce', 3)
        needles(q, td, ln * 1.02, t, 0.052)
        for j in range(int(3 + ln * 13)):
            f = r.uniform(0.22, 0.92)
            sd = 1 if j % 2 else -1
            needles(
                q + td * ln * f,
                unit(td * 0.9 + unit(np.cross(td, V(0, 1, 0))) * sd * 0.75),
                ln * 0.34 * (1.1 - f) + 0.022,
                t,
                0.046,
            )
    needles(m[-3], unit(m[-1] - m[-3]), float(np.linalg.norm(m[-1] - m[-3])), 0.9, 0.05)
    P = np.concatenate(P)
    T.leaves(
        np.stack([P[:, 0].clip(-0.48, 0.48), P[:, 1], P[:, 2].clip(-0.49, 0.485)], 1),
        np.concatenate(N),
        np.concatenate(U),
        np.concatenate(S),
        np.concatenate(C),
        np.concatenate(K),
        'needle',
    )
    return T


z = np.load(OUT + 'atlas.npz')
ALB, ALP, NRM = z['a'] / 255.0, z['l'] / 255.0, z['n'] / 255.0
CELL = json.load(open(OUT + 'cells.json'))
u = (-0.5, 0.5, -0.5, 0.5)
for name, T in (('bough0', bough2(4, SP1)), ('bough1', bough2(9, SP1))):
    q = CELL[name]
    x, y, w, h = q['x'], q['y'], q['w'], q['h']
    c, a, n, ao = shoot(mesh_of(T), w, h, u, 28)
    sh = 0.50 + 0.50 * np.clip(ao * 1.15, 0, 1)
    k = n * 2 - 1
    k = unit(np.stack([k[..., 0], k[..., 2], np.maximum(0.05, -k[..., 1])], -1))
    A = c * sh[..., None]
    B = k * 0.5 + 0.5
    wt = np.clip((a - 0.05) * 1.2, 0, 1) ** 2
    for M, src in ((ALB, A), (NRM, B)):
        num, den = src * wt[..., None], wt.copy()
        acc, W = num.copy(), den.copy()
        for s in (1.5, 4, 10, 26, 70):
            n_, d_ = cv2.GaussianBlur(num, (0, 0), s), cv2.GaussianBlur(den, (0, 0), s)
            kk = np.clip(1 - W, 0, 1)
            acc += n_ / np.maximum(d_, 1e-5)[..., None] * (kk * np.clip(d_ * 60, 0, 1))[..., None]
            W += kk * np.clip(d_ * 60, 0, 1)
        acc += (src * wt[..., None]).sum((0, 1)) / max(1e-5, wt.sum()) * np.clip(1 - W, 0, 1)[..., None]
        M[y : y + h, x : x + w] = acc
    ALP[y : y + h, x : x + w] = a
    print(name, 'covered', round(float((a > 0.42).mean()), 3), flush=True)
A, L, N_ = [(np.clip(m, 0, 1) * 255 + 0.5).astype('u1') for m in (ALB, ALP, NRM)]
np.savez_compressed(OUT + 'atlas2.npz', a=A, l=L, n=N_)
D = TEX
Image.fromarray(A).save(D + 'trees.webp', quality=86, method=6)
Image.fromarray(N_).save(D + 'treesn.webp', quality=84, method=6)
Image.fromarray(L).save(D + 'treesa.webp', quality=88, method=6)
o = []
for k in ('bough0', 'bough1'):
    q = CELL[k]
    s = np.s_[q['y'] : q['y'] + q['h'], q['x'] : q['x'] + q['w']]
    o += [A[s][..., ::-1], np.repeat(L[s][..., None], 3, 2)]
cv2.imwrite(OUT + 'bough.jpg', cv2.resize(np.hstack(o), None, fx=1.4, fy=1.4))
