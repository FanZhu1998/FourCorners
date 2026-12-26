"""Packs the twelve squares that stuff.c left in tools/out/stuff into the three pictures the game reads."""

import numpy as np, os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
for k, f, q in (('c', 'stuff', 78), ('n', 'stuffn', 78), ('m', 'stuffm', 72)):
    a = np.fromfile(ROOT + f'/tools/out/stuff/{k}.u8', 'u1').reshape(-1, 512, 3)
    p = ROOT + f'/tex/{f}.webp'
    Image.fromarray(a).save(p, quality=q, method=6)
    print(f, a.shape, os.path.getsize(p) // 1024, 'KB')
