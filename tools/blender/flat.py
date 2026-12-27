"""The flat pictures of pines, junipers, sage and brush, drawn from their models (models/trees.json), so that nobody sees one turn into the other.
Writes tex/trees*.webp again, with these pictures in place of the painted ones, and where they are on the sheet into models/trees.json.
Before that it takes out more than half of the boughs of the pines, which lets the sky through their crowns."""

import base64, json, os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
ROOT = os.path.abspath(HERE + '../..') + '/'
OUT = os.environ.get('OUT', ROOT + 'tools/out/')
KINDS = 'pine0 pine1 juniper0 juniper1 sage0 sage1 brush'.split()
SS = 4  # drawn this many times larger, then shrunk

z = np.load(OUT + 'atlas2.npz')
A, L, N_ = (z[k].copy() for k in 'aln')
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)
SHEET = np.concatenate([lin(z['a'] / 255.0), z['l'][..., None] / 255.0], 2).astype('f4')
J = json.load(open(ROOT + 'models/trees.json'))
data = np.frombuffer(base64.b64decode(J['data']), 'u1').copy()


def model(g):
    n, o = g['v'], g['o']
    q = np.frombuffer(data, '<u2', n * 3, o[0]).reshape(3, n).T
    P = np.array(g['lo']) + q * (g['s'] / 65535.0)
    W = np.frombuffer(data, '<u2', n * 2, o[1]).reshape(2, n).T / 65535.0
    e = (data[o[2] : o[2] + n * 2].reshape(2, n).T.astype('f8') - 128) / 127
    w = 1 - np.abs(e).sum(1)
    f = w < 0
    x = np.where(f, (1 - np.abs(e[:, 1])) * np.where(e[:, 0] >= 0, 1, -1), e[:, 0])
    y = np.where(f, (1 - np.abs(e[:, 0])) * np.where(e[:, 1] >= 0, 1, -1), e[:, 1])
    N = np.stack([x, y, w], 1)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    S = data[o[3] : o[3] + n] / 255.0
    C = data[o[4] : o[4] + n * 3].reshape(3, n).T / 255.0 * 2.5
    I = np.frombuffer(data, '<u2', g['i'], o[5]).reshape(-1, 3)
    return P, W, N, S, C, I


def thin(g, keep, seed):
    """drops some of the leaf cards, which are pieces of two triangles that touch nothing else"""
    I = model(g)[5]
    top = np.arange(g['v'])

    def root(v):
        while top[v] != v:
            v = top[v] = top[top[v]]
        return v

    for a, b, c in I:
        top[root(b)] = root(a)
        top[root(c)] = root(a)
    of = np.array([root(a) for a in I[:, 0]])
    piece, size = np.unique(of, return_counts=True)
    gone = piece[(size == 2) & (np.random.default_rng(seed).random(len(piece)) > keep)]
    I = I[~np.isin(of, gone)]
    g['i'] = I.size
    data[g['o'][5] : g['o'][5] + I.size * 2] = np.frombuffer(I.astype('<u2').tobytes(), 'u1')


for k in ('pine0', 'pine1'):
    if 'thin' not in J['groups'][k]:
        thin(J['groups'][k], 0.42, 3)
        J['groups'][k]['thin'] = 1


def draw(g, w, h, box):
    """seen straight on: colour with its own shade, which way it faces, and what is covered"""
    P, W, N, S, C, I = model(g)
    X = (P[:, 0] - box[0]) / (box[1] - box[0]) * w
    Y = (box[3] - P[:, 1]) / (box[3] - box[2]) * h
    dep = np.full((h, w), -1e9)
    col, nor = np.zeros((h, w, 3), 'f4'), np.zeros((h, w, 3), 'f4')
    for t in I:
        x, y = X[t], Y[t]
        x0, x1 = max(0, int(x.min())), min(w, int(np.ceil(x.max())) + 1)
        y0, y1 = max(0, int(y.min())), min(h, int(np.ceil(y.max())) + 1)
        d = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
        if x1 <= x0 or y1 <= y0 or abs(d) < 1e-6:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        b = ((gx - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (gy - y[0])) / d
        c = ((x[1] - x[0]) * (gy - y[0]) - (gx - x[0]) * (y[1] - y[0])) / d
        K = np.stack([1 - b - c, b, c], -1)
        r = P[t, 2]
        deep = K @ r
        on = (K >= 0).all(-1) & (deep > dep[y0:y1, x0:x1])
        if not on.any():
            continue
        K = K[on]
        uv = K @ W[t] * 2048 - 0.5
        i = np.clip(np.floor(uv).astype(int), 0, 2046)
        f = np.clip(uv - i, 0, 1)
        s = lambda a, b_: SHEET[i[:, 1] + b_, i[:, 0] + a]
        tx = (s(0, 0) * (1 - f[:, :1]) + s(1, 0) * f[:, :1]) * (1 - f[:, 1:]) + (
            s(0, 1) * (1 - f[:, :1]) + s(1, 1) * f[:, :1]
        ) * f[:, 1:]
        keep = tx[:, 3] > 0.42
        yy, xx = np.nonzero(on)
        yy, xx, K, tx = yy[keep] + y0, xx[keep] + x0, K[keep], tx[keep]
        dep[yy, xx] = K @ r
        col[yy, xx] = tx[:, :3] * (K @ C[t]) * (0.30 + 0.70 * (K @ S[t]))[:, None]
        n = K @ N[t]
        nor[yy, xx] = n * np.where((n[:, 2] < -0.25)[:, None], -1, 1)  # leaves are seen from both sides
    return col, nor, (dep > -1e8).astype('f4')


def shrink(a, k):
    return a.reshape(a.shape[0] // k, k, a.shape[1] // k, k, -1).mean((1, 3))


for k in KINDS:
    x, y, w, h = J['cells'][k][:4]
    P = model(J['groups'][k])[0]
    m = 0.02
    box = [P[:, 0].min() - m, P[:, 0].max() + m, -0.004, P[:, 1].max() + m]
    col, nor, cov = draw(J['groups'][k], w * SS, h * SS, box)
    a = shrink(cov[..., None], SS)[..., 0]
    c = shrink(col * cov[..., None], SS)
    n = shrink(nor * cov[..., None], SS)
    # spread colour into the gaps, so that no dark rim shows when the picture is seen small
    wgt = a.copy()
    C, M, Q = c.copy(), n.copy(), wgt.copy()
    for r in (1, 2, 4, 8, 16, 32):
        for ax in (0, 1):
            for sh in (-r, r):
                C, M, Q = C + np.roll(C, sh, ax) * 0.02, M + np.roll(M, sh, ax) * 0.02, Q + np.roll(Q, sh, ax) * 0.02
    C /= np.maximum(Q, 1e-6)[..., None]
    M /= np.maximum(np.linalg.norm(M, axis=2, keepdims=True), 1e-6)
    A[y : y + h, x : x + w] = (np.clip(srgb(C), 0, 1) * 255 + 0.5).astype('u1')
    N_[y : y + h, x : x + w] = (np.clip(M * 0.5 + 0.5, 0, 1) * 255 + 0.5).astype('u1')
    L[y : y + h, x : x + w] = (a * 255 + 0.5).astype('u1')
    J['cells'][k] = [x, y, w, h] + [round(float(v), 4) for v in box]
    print(k, J['cells'][k], 'covered %.2f' % a.mean())

np.savez_compressed(OUT + 'atlas3.npz', a=A, l=L, n=N_)
TEX = ROOT + 'tex/'
Image.fromarray(A).save(TEX + 'trees.webp', quality=86, method=6)
Image.fromarray(N_).save(TEX + 'treesn.webp', quality=84, method=6)
Image.fromarray(L).save(TEX + 'treesa.webp', quality=88, method=6)
J['data'] = base64.b64encode(data.tobytes()).decode()
json.dump(J, open(ROOT + 'models/trees.json', 'w'), separators=(',', ':'))
