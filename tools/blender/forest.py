import sys
from trees import *
import cv2, base64

QUICK = 'quick' in sys.argv
N = 2048
ALB = np.zeros((N, N, 3), 'f4')
ALP = np.zeros((N, N), 'f4')
NRM = np.zeros((N, N, 3), 'f4')
NRM[...] = (0.5, 0.5, 1)
CELL = {}
G1, G2, G3, G4 = (
    [0xF5CB3F, 0xF0B92C, 0xF8DA60, 0xE5A323],
    [0xEEA226, 0xF4BB35, 0xDD7F1E, 0xF6CD4D],
    [0xF7D95C, 0xE9CF45, 0xC9C544, 0xF3C238],
    [0xB9C046, 0x8FAE3D, 0xD8CB48, 0xA3B842],
)
SP1, SP2, PN = [0x233E30, 0x5A7B55], [0x2A4738, 0x6F8F70], [0x3A5A2C, 0x88A251]
CT, CT2, JN, PV, SG, SG2 = (
    [0xC3BF3E, 0xDCC743, 0x9AAD3A],
    [0xE3C23C, 0xD9A92F, 0xB9B840],
    [0x4A6038, 0x6C8049, 0x3C4F30],
    [0xAAB64A, 0xD2CE5A],
    [0x8E9A7C, 0xA8B094, 0x75806A],
    [0x97A07A, 0xE2C541, 0xDCB736],
)


def put(name, T, x, y, w, h, box, squash=1):
    c, a, n, ao = shoot(mesh_of(T), w, h * squash, box, 8 if QUICK else 28)
    if squash > 1:
        q = lambda m, b=None: cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA)
        pa = a[..., None]
        c, n, ao = [
            cv2.resize((m if m.ndim == 3 else m[..., None]) * pa, (w, h), interpolation=cv2.INTER_AREA)
            for m in (c, n, ao)
        ]
        a = q(a)
        k = 1 / np.maximum(a, 1e-4)
        c, n, ao = c * k[..., None], n * k[..., None], (ao if ao.ndim == 2 else ao[..., 0]) * k
    sh = 0.50 + 0.50 * np.clip(ao * 1.15, 0, 1)
    k = n * 2 - 1
    k = np.stack([k[..., 0], k[..., 2], np.maximum(0.05, -k[..., 1])], -1)
    k = unit(k)
    ALB[y : y + h, x : x + w] = c * sh[..., None]
    ALP[y : y + h, x : x + w] = a
    NRM[y : y + h, x : x + w] = k * 0.5 + 0.5
    CELL[name] = dict(x=x, y=y, w=w, h=h, box=[round(float(b), 4) for b in box])
    print(name, 'cover', round(float(a.mean()), 3), flush=True)


tall = (-0.25, 0.25, 0, 1)
keep = {}
T8 = [
    ('aspen0', aspen(3, G1, dens=1.15)),
    ('aspen1', aspen(17, G2, 0.92, 0.42, 1.1)),
    ('aspen2', aspen(29, G3, 1.08, 0.34, 1.15)),
    ('aspen3', aspen(41, G4, 1.0, 0.38, 1.1)),
    ('spruce0', spruce(5, SP1)),
    ('spruce1', spruce(23, SP2, 0.72)),
    ('spruce2', spruce(31, SP1, 1.12, 0.22)),
    ('pine0', pine(7, PN)),
]
for i, (n, T) in enumerate(T8):
    put(n, T, i * 256, 0, 256, 512, tall)
    keep[n] = T
for i, (n, T) in enumerate((('pine1', pine(19, PN, 0.36)), ('snag', snag(4)))):
    put(n, T, i * 256, 512, 256, 512, tall)
    keep[n] = T


def sq(T, m=1.03):
    lo, hi = T.lohi
    P = T.leaf[0][0]
    a, b = np.percentile(P[:, 0], [0.3, 99.7])
    s = max(1.0, (b - a)) * m
    c = (a + b) / 2
    return (c - s / 2, c + s / 2, -0.004, s - 0.004)


for i, (n, T) in enumerate(
    (
        ('cotton0', even('cotton', CT, range(9, 25))),
        ('cotton1', even('cotton', CT2, range(30, 46))),
        ('juniper0', even('juniper', JN, range(9, 21))),
        ('juniper1', even('juniper', JN, range(40, 52))),
    )
):
    put(n, T, 512 + i * 384, 512, 384, 384, sq(T))
    keep[n] = T
for i, (n, T) in enumerate(
    (
        ('palo0', even('palo', PV, range(9, 25))),
        ('palo1', even('palo', PV, range(40, 56))),
        ('sage0', even('sage', SG, range(9, 21))),
        ('sage1', even('sage', SG, range(50, 62))),
        ('brush', even('sage', SG2, range(70, 82))),
    )
):
    put(n, T, i * 384, 1024, 384, 384, sq(T))
    keep[n] = T
u = (-0.5, 0.5, -0.5, 0.5)
for i, (n, T) in enumerate(
    (
        ('twigA', twig(3, G1, 0.038, 1000)),
        ('twigB', twig(8, G1[:3] + [0xC9C544], 0.038, 1000)),
        ('bough0', bough(4, SP1)),
        ('bough1', bough(9, SP1)),
        ('tuft0', tufts(5, PN)),
        ('tuft1', tufts(12, PN)),
        ('sprig', twig(21, CT, 0.042, 950, 'cotton')),
        ('scale', twig(25, JN, 0.040, 1700, 'juniper', 0.46, 'scale')),
    )
):
    put(n, T, i * 256, 1408, 256, 256, u)
for i, (n, T) in enumerate(
    (
        ('grass0', blades(6, [0xB9A752, 0x8F9A45, 0xD4BD6A, 0x7F8D3E], 130)),
        ('grass1', blades(16, [0xD8C07A, 0xC2A45C, 0xE6D398], 120, 0.9, 0.0065, 0.5)),
        ('grass2', blades(26, [0xC9B06A, 0xA8975A, 0x98995C], 90, 0.7, 0.0065, 0.6, 0.42)),
    )
):
    put(n, T, 768 + i * 256, 1664, 256, 256, u)
fl = dict(
    paint=([0xD8402A, 0xE85A34, 0xC23020], 0.85, 26, 0.035, 0.10, 0.055),
    lupine=([0x6A5CC0, 0x8F7FD8, 0x5546A8], 0.9, 34, 0.026, 0.16, 0.038),
    daisy=([0xF4C21F, 0xF7D344, 0xE5A915], 0.9, 22, 0.055, 0.030, 0.060),
    aster=([0xB58BE0, 0xD9B9F2, 0xF2E9C8], 0.9, 18, 0.045, 0.028, 0.050),
)
for i, (n, hd) in enumerate(fl.items()):
    put(
        n,
        blades(60 + i, [0x6D7C3C, 0x7F8F48, 0x5F7036], 20, 0.92, 0.0065, 0.22, 0.60, hd),
        1536 + (i % 2) * 256,
        1664 + (i // 2) * 128,
        256,
        128,
        u,
        2,
    )
for i, k in enumerate(('aspen', 'pine', 'spruce')):
    c, h = bark(k)
    gx = np.roll(h, -1, 1) - np.roll(h, 1, 1)
    gy = np.roll(h, 1, 0) - np.roll(h, -1, 0)
    kn = unit(np.stack([-gx * 5, -gy * 5, np.ones_like(h)], -1))
    x, y = i * 256, 1664
    ALB[y : y + 256, x : x + 256] = np.clip(c * (0.7 + 0.5 * np.clip(h, 0, 1))[..., None], 0, 1)
    ALP[y : y + 256, x : x + 256] = 1
    NRM[y : y + 256, x : x + 256] = kn * 0.5 + 0.5
    CELL['bark_' + k] = dict(x=x, y=y, w=256, h=256, box=[0, 1, 0, 1])
# colour runs on past the edges of every shape, inside its own cell, so nothing gets a dark rim from afar
for q in CELL.values():
    x, y, w, h = q['x'], q['y'], q['w'], q['h']
    a = ALP[y : y + h, x : x + w]
    for M in (ALB, NRM):
        c = M[y : y + h, x : x + w]
        wt = np.clip((a - 0.05) * 1.2, 0, 1) ** 2
        num, den = c * wt[..., None], wt.copy()
        acc, W = num.copy(), den.copy()
        for s in (1.5, 4, 10, 26, 70):
            n_, d_ = cv2.GaussianBlur(num, (0, 0), s), cv2.GaussianBlur(den, (0, 0), s)
            k = np.clip(1 - W, 0, 1)
            acc += n_ / np.maximum(d_, 1e-5)[..., None] * (k * np.clip(d_ * 60, 0, 1))[..., None]
            W += k * np.clip(d_ * 60, 0, 1)
        acc += (c * wt[..., None]).sum((0, 1)) / max(1e-5, wt.sum()) * np.clip(1 - W, 0, 1)[..., None]
        M[y : y + h, x : x + w] = acc
np.savez_compressed(
    OUT + 'atlas.npz',
    a=(np.clip(ALB, 0, 1) * 255 + 0.5).astype('u1'),
    l=(np.clip(ALP, 0, 1) * 255 + 0.5).astype('u1'),
    n=(np.clip(NRM, 0, 1) * 255 + 0.5).astype('u1'),
)
json.dump(CELL, open(OUT + 'cells.json', 'w'))
import pickle

pickle.dump(
    {
        k: (T.seg, T.B, getattr(T, 'crown', None), getattr(T, 'tuft', None), getattr(T, 'lohi', None))
        for k, T in keep.items()
    },
    open(OUT + 'keep.pkl', 'wb'),
)
from PIL import Image

D = TEX
Image.fromarray((np.clip(ALB, 0, 1) * 255 + 0.5).astype('u1')).save(D + 'trees.webp', quality=86, method=6)
Image.fromarray((np.clip(NRM, 0, 1) * 255 + 0.5).astype('u1')).save(D + 'treesn.webp', quality=84, method=6)
Image.fromarray((np.clip(ALP, 0, 1) * 255 + 0.5).astype('u1')).save(D + 'treesa.webp', quality=88, method=6)
for f in os.listdir(D):
    print(f, os.path.getsize(D + f) // 1024, 'KB')
bg = np.array([0.62, 0.75, 0.90])
L = unit(np.array([-0.45, 0.70, 0.55]))
k = NRM * 2 - 1
d = np.clip((k @ L) * 0.6 + 0.4, 0, 1)
im = ALB * (np.array([0.42, 0.48, 0.62]) + d[..., None] * np.array([1.05, 0.98, 0.85]))
im = im * ALP[..., None] + bg * (1 - ALP[..., None])
cv2.imwrite(OUT + 'atlas.jpg', (np.clip(im[..., ::-1], 0, 1) * 255).astype('u1'), [1, 88])
