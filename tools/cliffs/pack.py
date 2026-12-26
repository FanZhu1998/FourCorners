"""Packs the four rock faces that cliffs.c left in tools/out/cliffs into the three pictures the game reads."""

import numpy as np, os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
P = ROOT + '/tools/out/cliffs/'
D = ROOT + '/tex/'
N = 1024
c = np.concatenate([np.fromfile(P + f'{k}.c.u8', 'u1').reshape(N, N, 4)[..., :3] for k in range(4)])
n = np.concatenate([np.fromfile(P + f'{k}.n.u8', 'u1').reshape(N, N, 3) for k in range(4)])
h = np.concatenate([np.fromfile(P + f'{k}.c.u8', 'u1').reshape(N, N, 4)[..., 3] for k in range(4)])
r = np.concatenate([np.fromfile(P + f'{k}.m.u8', 'u1').reshape(N, N) for k in range(4)])
m = np.dstack([r, h, np.zeros_like(r)])  # how rough, how far it stands out
for a, f, q in ((c, 'rocks', 82), (n, 'rocksn', 82), (m, 'rocksm', 74)):
    Image.fromarray(a).save(D + f + '.webp', quality=q, method=6)
    print(f, a.shape, os.path.getsize(D + f + '.webp') // 1024, 'KB')
