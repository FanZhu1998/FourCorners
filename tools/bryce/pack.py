"""Packs what bryce.c left in tools/out/land into the pictures the game reads."""

import numpy as np, cv2, os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
P = ROOT + '/tools/out/land/'
D = ROOT + '/tex/'
for n, w, h in (('bryceh', 361, 221), ('bryceh2', 441, 311)):
    Image.fromarray(np.fromfile(P + n + '.u8', 'u1').reshape(h, w, 3)).save(
        D + n + '.webp', lossless=True, method=6, quality=100, exact=True
    )
for n, w, h, q in (
    ('brycen', 1200, 1100, 84),
    ('bryces', 1200, 1100, 80),
    ('brycen2', 1200, 900, 86),
    ('bryces2', 1200, 900, 82),
):
    im = np.fromfile(P + n + '.u8', 'u1').reshape(h, w, 3).copy()
    if 'ryces' in n:  # soften where sun meets shade, so that it does not run down the upright walls like paint
        for c in (0, 2):
            im[..., c] = cv2.GaussianBlur(im[..., c], (0, 0), 4.2 if n[-1] == '2' else 1.3)
    Image.fromarray(im).save(D + n + '.webp', quality=q, method=6)
for f in ('bryceh', 'bryceh2', 'brycen', 'bryces', 'brycen2', 'bryces2'):
    print(f, os.path.getsize(D + f + '.webp') // 1024, 'KB')
a = np.fromfile(P + 'brycenv.u8', 'u1').reshape(1100, 1200, 3)
b = np.fromfile(P + 'brycen2v.u8', 'u1').reshape(900, 1200, 3)
cv2.imwrite(P + 'brycen2v.jpg', b)
cv2.imwrite(P + 'brycenv.jpg', a)  # to look at
