"""The last step for the hillsides of trees and the ground cover: joins the pictures that wood.py and turf.py left in tools/out into the ones the game reads.
usage: pack.py woods|turf"""

import os, sys
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT, TEX = ROOT + '/tools/out/', ROOT + '/tex/'


def save(a, name, q):
    Image.fromarray(a).save(TEX + name + '.webp', quality=q, method=6)
    print(name, a.shape, os.path.getsize(TEX + name + '.webp') // 1024, 'KB')


if 'woods' in sys.argv:
    C, I, N = [], [], []
    for k in ('fir', 'asp', 'pin'):
        z = np.load(OUT + f'wood_{k}.npz')
        C.append(z['c'])
        I.append(z['id'])
        n = z['n'].copy()
        n[..., 2] = z['ao']
        N.append(n)
    save(np.concatenate(C), 'woods', 80)
    save(np.concatenate(I), 'woodsa', 84)
    save(np.concatenate(N), 'woodsn', 80)

if 'turf' in sys.argv:
    # each square is kept as the root of a quarter of its colour over its own average, so 0.5 means average
    P = []
    for k in ('meadow', 'desert', 'litter'):
        c = np.load(OUT + f'turf_{k}.npz')['c'].astype('f8') / 255
        c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
        P.append((np.sqrt(np.clip(c / c.reshape(-1, 3).mean(0) / 4, 0, 1)) * 255 + 0.5).astype('u1'))
    save(np.concatenate(P), 'turf', 80)
    # and its shape: slope right, slope up, and how rough. Blades and fresh leaves have a waxy skin, soil and dry stems have none
    import cv2

    wrap = lambda a, s: cv2.GaussianBlur(np.pad(a, 60, 'wrap'), (0, 0), s)[60:-60, 60:-60]
    P = []
    for k, soil, top in (('meadow', 0.95, 0.50), ('desert', 0.95, 0.68), ('litter', 0.94, 0.42)):
        z = np.load(OUT + f'turf_{k}.npz')['z'].astype('f4') / 255 * 0.5  # metres
        f = wrap(z, 1.1)
        px = 7.0 / z.shape[0]
        gx = (np.roll(f, -1, 1) - np.roll(f, 1, 1)) / (2 * px) * 0.8
        gy = (np.roll(f, -1, 0) - np.roll(f, 1, 0)) / (2 * px) * 0.8
        l = 1 / np.sqrt(1 + gx * gx + gy * gy)
        up = np.clip((f - wrap(z, 14)) / 0.022 + 0.45, 0, 1)
        P.append(
            (
                np.clip(np.dstack([0.5 - gx * l / 2, 0.5 + gy * l / 2, soil + (top - soil) * up]), 0, 1) * 255 + 0.5
            ).astype('u1')
        )
    save(np.concatenate(P), 'turfn', 78)
