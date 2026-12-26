"""Packs what land.c and maps.c left in tools/out/land into the pictures the game reads."""

import numpy as np, cv2, os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
P = ROOT + '/tools/out/land/'
D = ROOT + '/tex/'


def u8(n, w, h):
    return np.fromfile(P + n + '.u8', np.uint8).reshape(h, w, 3)


def save(a, n, q, **k):
    Image.fromarray(a).save(D + n + '.webp', quality=q, method=6, **k)
    print(n, a.shape, os.path.getsize(D + n + '.webp') // 1024, 'KB')


r = u8('relief', 8192, 2048)
save(r[:, :4096], 'land0', 82)
save(r[:, 4096:], 'land1', 82)
save(u8('soil', 4096, 1024), 'landc', 84)
save(u8('cover', 4096, 1024), 'landw', 80)
save(u8('shade', 2048, 1024), 'lands', 84)
h = u8('height', 2048, 512)
Image.fromarray(h).save(D + 'landh.webp', lossless=True, method=6, quality=100, exact=True)
print('landh', os.path.getsize(D + 'landh.webp') // 1024, 'KB')
b = np.asarray(Image.open(D + 'landh.webp').convert('RGB'))
print('same', np.array_equal(b, h), 'max', h[..., 0].max(), 'min', h[..., 0].min())
