"""pack.py: lay the finished clouds out on one sheet. A (2048): lit from the right, the left, above + how solid; B (1024): lit from the front, from behind, by the whole sky"""

import os, sys
import numpy as np, cv2
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
P = ROOT + '/tools/out/clouds/'
T = ROOT + '/tex/'
KL, KS = 1.05, 0.62
S = 2048
CELL = [
    ('bank0', 0, 0, 1024, 512),
    ('bank1', 1024, 0, 1024, 512),
    ('tower0', 0, 512, 640, 768),
    ('tower1', 640, 512, 640, 768),
    ('below0', 1280, 512, 768, 384),
    ('below1', 1280, 896, 768, 384),
]
CELL += (
    [(f'fair{i}', 512 * (i % 4), 1280 + 256 * (i // 4), 512, 256) for i in range(8)]
    + [(f'rag{i}', 512 * i, 1792, 512, 256) for i in range(3)]
    + [('puff0', 1536, 1792, 256, 256), ('puff1', 1792, 1792, 256, 256)]
)
SZ = {'fair': (1024, 512), 'rag': (1024, 512), 'puff': (512, 512)}
A = np.zeros((S, S, 4), np.float32)
B = np.zeros((S, S, 4), np.float32)
for n, x, y, w, h in CELL:
    W, H = next((v for k, v in SZ.items() if n.startswith(k)), (w, h))
    m = np.fromfile(P + f'{n}.raw', np.float32).reshape(H, W, 14)
    op = m[..., 12:13]
    so = np.maximum(m[..., 13:14], 2e-3)
    soft = m[..., 6:12] / so * op  # soft light carried by the same solid part as the sharp light
    v = m[..., 0:6] * KL + soft * KS
    amb = 0.55 * (m[..., 2:3] * 0.3 + soft[..., 2:3] * KS * 0.7) + 0.45 * soft.mean(-1, keepdims=True) * KS
    q = np.concatenate([v[..., 0:3], op, v[..., 3:5], amb], -1).astype(np.float32)
    if (W, H) != (w, h):
        q = np.dstack([cv2.resize(q[..., i], (w, h), interpolation=cv2.INTER_AREA) for i in range(7)])
    # nothing may touch the border of its cell
    e = np.minimum(
        np.minimum(np.arange(w), np.arange(w)[::-1])[None, :], np.minimum(np.arange(h), np.arange(h)[::-1])[:, None]
    )
    q *= np.clip((e - 1) / 7.0, 0, 1)[..., None]
    print(
        n,
        'max at edge %.3f' % q[..., 3][e < 9].max(),
        'solid %.2f' % q[..., 3].max(),
        'top %.2f' % np.percentile(q[..., 2][q[..., 3] > 0.5] / q[..., 3][q[..., 3] > 0.5], 99),
    )
    A[y : y + h, x : x + w] = q[..., 0:4]
    B[y : y + h, x : x + w, :3] = q[..., 4:7]
    B[y : y + h, x : x + w, 3] = q[..., 3]


def spread(P):
    """divide by how solid it is, and let the light run out past the edges so no dark rim shows when the picture is shrunk"""
    L = [P]
    while min(L[-1].shape[:2]) > 4:
        L.append(cv2.resize(L[-1], None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA))
    c = L[-1]
    for p in L[-2::-1]:
        u = cv2.resize(c, (p.shape[1], p.shape[0]), interpolation=cv2.INTER_LINEAR)
        k = np.clip(p[..., 3:4] * 8, 0, 1)
        uc = u / np.maximum(u[..., 3:4], 1e-4)
        uc[..., 3] = 1
        c = p + uc * np.maximum(1e-3, (1 - k) * 0.02)
    return c / np.maximum(c[..., 3:4], 1e-6)


def store(v):
    return (np.sqrt(np.clip(v / 1.6, 0, 1)) * 255 + 0.5).astype(np.uint8)


a = spread(A)
b = spread(cv2.resize(B, (S // 2, S // 2), interpolation=cv2.INTER_AREA))
al = (np.clip(A[..., 3], 0, 1) * 255 + 0.5).astype(np.uint8)
al[al < 3] = 0
Q = [int(x) for x in (sys.argv[1:] or [88, 90, 86])]
Image.fromarray(store(a[..., :3])).save(T + 'clouds.webp', quality=Q[0], method=6)
Image.fromarray(al).save(T + 'cloudsa.webp', quality=Q[1], method=6)
Image.fromarray(store(b[..., :3])).save(T + 'clouds2.webp', quality=Q[2], method=6)
h = np.fromfile(P + 'high.raw', np.uint8).reshape(2048, 2048, 3)
h = cv2.resize(h, (1024, 1024), interpolation=cv2.INTER_AREA)
Image.fromarray(h).save(T + 'cirrus.webp', quality=84, method=6)
Image.fromarray(np.fromfile(P + 'galaxy.raw', np.uint8).reshape(512, 2048, 3)).save(
    T + 'galaxy.webp', quality=80, method=6
)
q = np.fromfile(P + 'moon.raw', np.uint8).reshape(256, 256)
Image.fromarray(q).save(T + 'moon.webp', quality=86, method=6)
print(
    {
        f: os.path.getsize(T + f)
        for f in ('clouds.webp', 'cloudsa.webp', 'clouds2.webp', 'cirrus.webp', 'galaxy.webp', 'moon.webp')
    }
)
