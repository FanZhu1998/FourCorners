"""Grows trees leaf by leaf, then paints them into one picture (trees.webp) with a matching picture of directions and shade (treesn.webp)."""

import sys
from kit import *
import subprocess

R = np.random.default_rng(12)
V = lambda *a: np.array(a, 'f8')
unit = lambda a: a / np.maximum(1e-9, np.linalg.norm(a, axis=-1, keepdims=True))
hexs = lambda h: np.array([(h >> s & 255) / 255 for s in (16, 8, 0)])


class Tree:
    """wood as thick lines, foliage as many small flat pieces"""

    def __init__(s):
        s.seg = []
        s.leaf = []
        s.rib = []

    def limb(s, p, r0, r1, col, sides=6, uv=None):
        s.seg.append((np.array(p, 'f8'), r0, r1, col, sides, uv))

    def leaves(s, pos, nor, up, size, col, crown, shape='leaf'):
        s.leaf.append(
            (np.array(pos), np.array(nor), np.array(up), np.array(size), np.array(col), np.array(crown), shape)
        )


def bend(p0, d0, L, n, droop, wob, seed):
    """a branch: starts along d0 and bends; droop pulls its end down (or up, if negative)"""
    r = np.random.default_rng(seed)
    p = [np.array(p0, 'f8')]
    d = unit(np.array(d0, 'f8'))
    for i in range(n):
        d = unit(d + V(0, 0, -droop / n) + r.normal(0, wob, 3) / n**0.5)
        p.append(p[-1] + d * L / n)
    return np.array(p)


def along(p, t):
    n = len(p) - 1
    x = np.clip(np.asarray(t) * n, 0, n - 1e-6)
    i = x.astype(int)
    f = (x - i)[..., None]
    return p[i] * (1 - f) + p[i + 1] * f, unit(p[i + 1] - p[i])


def rnd_dir(n, r):
    v = r.normal(size=(n, 3))
    return unit(v)


# ---------- the kinds ----------
def aspen(seed, pal, slim=1.0, low=0.36, dens=1.0):
    r = np.random.default_rng(seed)
    T = Tree()
    H = 1.0
    tr = bend((0, 0, 0), (r.normal(0, 0.02), r.normal(0, 0.02), 1), 0.97, 10, -0.02, 0.05, seed)
    T.limb(tr, 0.0125, 0.0022, 'aspen', 8)
    nb = int(40 * dens)
    B = []
    for i in range(nb):
        t = low + (0.985 - low) * ((i + 0.3) / nb) ** 0.92
        p, d = along(tr, t)
        a = i * 2.39996 + r.normal(0, 0.35)
        prof = max(0.05, sin(pi * min(1, 0.10 + 0.93 * (t - low) / (1 - low)) ** 0.8)) ** 0.75
        L = 0.175 * slim * prof * r.uniform(0.72, 1.2) + 0.02
        el = lerp(0.35, 1.05, (t - low) / (1 - low)) + r.normal(0, 0.12)
        dr = V(cos(a) * cos(el), sin(a) * cos(el), sin(el))
        b = bend(p, dr, L, 5, 0.15, 0.16, seed * 77 + i)
        T.limb(b, 0.0036 * (1.15 - t * 0.6), 0.0006, 'aspenb', 4)
        B.append((b, L, t))
        for k in range(3):
            q, dd = along(b, r.uniform(0.35, 0.85))
            a2 = r.uniform(0, 2 * pi)
            tw = bend(q, dd + rnd_dir(1, r)[0] * 0.8, L * r.uniform(0.3, 0.5), 3, 0.1, 0.2, seed * 991 + i * 7 + k)
            T.limb(tw, 0.0012, 0.0004, 'aspenb', 3)
            B.append((tw, L * 0.4, t))
    P, C = [], []
    for b, L, t in B:
        n = int((84 if L > 0.05 else 46) * dens)
        q, dd = along(b, r.uniform(0.28, 1.03, n).clip(0, 1))
        sp = 0.020 + 0.012 * r.random(n)
        off = rnd_dir(n, r) * sp[:, None] * r.random((n, 1)) ** 0.5
        P.append(q + off)
        C.append(np.repeat(along(b, 0.72)[0][None], n, 0))
    P = np.concatenate(P)
    C = np.concatenate(C)
    n = len(P)
    axis = np.stack([np.zeros(n), np.zeros(n), P[:, 2] * 0.85 + 0.09], 1)
    cn = unit(unit(P - axis) * 0.62 + unit(P - C) * 0.42 + V(0, 0, 0.18) + r.normal(0, 0.16, (n, 3)))
    nor = unit(rnd_dir(n, r) + cn * 0.55)
    w = r.random(n)
    cols = np.array([hexs(c) for c in pal])
    k = np.clip((w * len(pal)).astype(int), 0, len(pal) - 1)
    cl = cols[k] * r.uniform(0.84, 1.12, (n, 1))
    T.leaves(P, nor, rnd_dir(n, r), r.uniform(0.0042, 0.0064, n), cl, cn)
    T.B = B
    T.crown = (0.68, 0.17 * slim, 0.33)
    return T


def spruce(seed, pal, wide=1.0, gaps=0.0):
    r = np.random.default_rng(seed)
    T = Tree()
    tr = bend((0, 0, 0), (r.normal(0, 0.01), r.normal(0, 0.01), 1), 0.985, 8, 0, 0.015, seed)
    T.limb(tr, 0.0165, 0.0012, 'spruce', 7)
    B = []
    z = 0.055
    i = 0
    while z < 0.972:
        t = (z - 0.055) / 0.92
        m = 8 if t < 0.6 else 7 if t < 0.85 else 5
        for k in range(m):
            if r.random() < gaps * (1 - t):
                continue
            a = (k + r.uniform(-0.25, 0.25)) / m * 2 * pi + i * 1.1
            L = (0.205 * (1 - t) ** 0.88 + 0.012) * wide * r.uniform(0.78, 1.12)
            el = lerp(-0.12, 0.70, t**1.5) + r.normal(0, 0.06)
            d = V(cos(a) * cos(el), sin(a) * cos(el), sin(el))
            p, _ = along(tr, z + r.uniform(-0.008, 0.008))
            b = bend(p, d, L, 6, 0.55 * (1 - t) - 0.05, 0.05, seed * 57 + i * 9 + k)
            u = np.linspace(0, 1, 7) ** 2
            b[:, 2] += u * L * 0.13
            T.limb(b, 0.0030 * (1.1 - t), 0.0005, 'spruce', 3)
            B.append((b, L, t))
        z += lerp(0.031, 0.021, t)
        i += 1
    P, N, U, S, C, K = [], [], [], [], [], []
    cols = np.array([hexs(c) for c in pal])
    for b, L, t in B:  # herring-bone twigs, each a brush of short needles
        nt = max(6, int(L / 0.0058))
        u = np.linspace(0.08, 1, nt)
        q, dd = along(b, u)
        side = unit(np.cross(dd, V(0, 0, 1)))
        s = np.where(np.arange(nt) % 2, 1, -1)[:, None]
        ln = (
            np.minimum(L * 0.42, 0.062) * np.sin(np.clip(0.25 + u * 0.95, 0, 1) * pi) ** 0.7 * r.uniform(0.75, 1.15, nt)
            + 0.006
        )
        td = unit(dd * 0.75 + side * s * 1.0 + V(0, 0, 1) * r.uniform(-0.75, 0.05, (nt, 1)))
        sh = r.uniform(0.82, 1.12)
        for j in range(nt):
            m = max(6, int(ln[j] / 0.0017))
            f = r.random(m)
            pp = q[j] + td[j] * (f * ln[j])[:, None]
            w = rnd_dir(m, r)
            nd = unit(td[j] * 0.75 + w - td[j] * (w @ td[j])[:, None])
            P.append(pp + nd * 0.0040)
            U.append(nd)
            N.append(unit(np.cross(nd, rnd_dir(m, r))))
            S.append(np.full(m, 0.0082))
            c0 = lerp(cols[0], cols[1], (f * 0.55 + 0.45 * u[j])[:, None])
            C.append(c0 * sh * r.uniform(0.85, 1.15, (m, 1)))
            ax = V(0, 0, q[j][2] - 0.02)
            o = unit(q[j] - ax)
            K.append(unit(np.repeat((o * 0.85 + V(0, 0, 0.42))[None], m, 0) + nd * 0.35 + V(0, 0, 0.15)))
    T.leaves(
        np.concatenate(P),
        np.concatenate(N),
        np.concatenate(U),
        np.concatenate(S),
        np.concatenate(C),
        np.concatenate(K),
        'needle',
    )
    T.B = B
    T.crown = (0.5, 0.2 * wide, 0.5)
    return T


def pine(seed, pal, low=0.42):
    r = np.random.default_rng(seed)
    T = Tree()
    tr = bend((0, 0, 0), (r.normal(0, 0.02), r.normal(0, 0.02), 1), 0.955, 9, 0, 0.05, seed)
    T.limb(tr, 0.0235, 0.0045, 'pine', 9)
    B = []
    nb = 34
    for i in range(nb):
        t = low + (0.985 - low) * ((i + 0.2) / nb) ** 0.9
        a = i * 2.39996 + r.normal(0, 0.5)
        prof = (1 - ((t - 0.62) / 0.46) ** 2) if t > 0.62 else lerp(0.70, 1, (t - low) / (0.62 - low))
        L = 0.205 * max(0.16, prof) * r.uniform(0.6, 1.2)
        el = lerp(-0.05, 0.95, ((t - low) / (1 - low)) ** 1.3) + r.normal(0, 0.15)
        p, _ = along(tr, t)
        b = bend(p, V(cos(a) * cos(el), sin(a) * cos(el), sin(el)), L, 5, -0.35, 0.16, seed * 31 + i)
        T.limb(b, 0.0062 * (1.2 - t), 0.0012, 'pine', 4)
        B.append((b, L, t))
        for k in range(3):
            q, dd = along(b, r.uniform(0.45, 0.9))
            tw = bend(
                q,
                dd + rnd_dir(1, r)[0] * 0.9 + V(0, 0, 0.3),
                L * r.uniform(0.3, 0.5),
                3,
                -0.3,
                0.2,
                seed * 13 + i * 5 + k,
            )
            T.limb(tw, 0.0020, 0.0007, 'pine', 3)
            B.append((tw, L * 0.4, t))
    P, N, U, S, C, K = [], [], [], [], [], []
    cols = np.array([hexs(c) for c in pal])
    T.tuft = []
    for b, L, t in B:
        for e in ([1.0, 0.80, 0.62] if L > 0.05 else [1.0, 0.6]):
            q, dd = along(b, e)
            T.tuft.append((q, dd, t))
            m = 150
            w = unit(rnd_dir(m, r) + dd * 0.55 + V(0, 0, 0.25))
            ln = r.uniform(0.016, 0.027, m)
            P.append(q + w * ln[:, None] * 0.5)
            U.append(w)
            N.append(unit(np.cross(w, rnd_dir(m, r))))
            S.append(ln)
            f = r.random((m, 1))
            C.append(lerp(cols[0], cols[1], f) * r.uniform(0.85, 1.15) * r.uniform(0.9, 1.1, (m, 1)))
            ax = V(0, 0, q[2] * 0.8 + 0.10)
            K.append(unit(unit(q - ax)[None] * 0.6 + w * 0.55 + V(0, 0, 0.35)))
    T.leaves(
        np.concatenate(P),
        np.concatenate(N),
        np.concatenate(U),
        np.concatenate(S),
        np.concatenate(C),
        np.concatenate(K),
        'long',
    )
    T.B = B
    T.crown = (0.7, 0.22, 0.3)
    return T


def broad(seed, pal, kind='cotton'):
    """round, spreading trees: cottonwood, juniper, palo verde, and low shrubs"""
    r = np.random.default_rng(seed)
    T = Tree()
    B = []
    cfg = dict(
        cotton=dict(
            trunk=0.24, r0=0.027, wood='cotton', n1=9, spread=0.70, L=0.30, lv=3, leaf=0.0086, per=170, sp=0.080, off=0
        ),
        juniper=dict(
            trunk=0.03,
            r0=0.022,
            wood='juniper',
            n1=11,
            spread=0.92,
            L=0.28,
            lv=3,
            leaf=0.0092,
            per=250,
            sp=0.085,
            off=0.05,
        ),
        palo=dict(
            trunk=0.10, r0=0.017, wood='palo', n1=8, spread=0.84, L=0.38, lv=3, leaf=0.0070, per=130, sp=0.075, off=0
        ),
        sage=dict(
            trunk=0.03, r0=0.013, wood='sage', n1=18, spread=1.05, L=0.36, lv=2, leaf=0.0115, per=330, sp=0.095, off=0
        ),
    )[kind]
    tr = bend((0, 0, 0), (r.normal(0, 0.10), r.normal(0, 0.10), 1), cfg['trunk'] + 0.02, 4, 0, 0.12, seed)
    T.limb(tr, cfg['r0'], cfg['r0'] * 0.75, cfg['wood'], 8)

    def grow(p, d, L, lv, rad):
        b = bend(p, d, L, 5, -0.25 if kind != 'sage' else -0.4, 0.22, int(r.integers(1e9)))
        T.limb(b, rad, rad * 0.55, cfg['wood'], 6 if lv > 1 else 4)
        if lv <= 1:
            B.append((b, L, 0))
            return
        for k in range(3 if lv > 2 else 4):
            q, dd = along(b, [1, 0.75, 0.55, 0.9][k])
            grow(q, unit(dd + rnd_dir(1, r)[0] * 0.75 + V(0, 0, 0.10)), L * r.uniform(0.52, 0.70), lv - 1, rad * 0.55)

    for i in range(cfg['n1']):
        a = i / cfg['n1'] * 2 * pi + r.uniform(-0.3, 0.3)
        el = pi / 2 - cfg['spread'] * r.uniform(0.35, 1.25)
        p, _ = along(tr, r.uniform(0.72, 1) if kind != 'sage' else r.uniform(0.2, 1))
        grow(
            p,
            V(cos(a) * cos(el), sin(a) * cos(el), sin(el)),
            cfg['L'] * r.uniform(0.75, 1.05),
            cfg['lv'],
            cfg['r0'] * 0.55,
        )
    if kind in ('cotton', 'juniper', 'sage'):
        grow(tr[-1], V(0, 0, 1), cfg['L'] * 0.9, 3, cfg['r0'] * 0.6)
    P, C = [], []
    for b, L, t in B:
        n = cfg['per']
        q, dd = along(b, r.uniform(0.25, 1.0, n))
        P.append(q + rnd_dir(n, r) * cfg['sp'] * r.random((n, 1)) ** 0.5)
        C.append(np.repeat(along(b, 0.7)[0][None], n, 0))
    P = np.concatenate(P)
    C = np.concatenate(C)
    ok = P[:, 2] > 0.02
    P, C = P[ok], C[ok]
    k = 1 / np.percentile(P[:, 2], 99.8)
    mx, my = np.median(P[:, 0]), np.median(P[:, 1])
    mv = lambda a: (a - V(mx, my, 0) * np.clip(a[:, 2:3] * 3, 0, 1)) * k
    P, C = mv(P), mv(C)
    T.seg = [(mv(p), a * k, b * k, c, S, u) for p, a, b, c, S, u in T.seg]
    B = [(mv(b), L * k, t) for b, L, t in B]
    n = len(P)
    lo, hi = np.percentile(P, 2, 0), np.percentile(P, 98, 0)
    ctr = V(0, 0, lerp(lo[2], hi[2], 0.42))
    q = (P - ctr) / np.maximum(0.05, (hi - lo) / 2)
    cn = unit(unit(q) * 0.7 + unit(P - C) * 0.45 + V(0, 0, 0.2) + r.normal(0, 0.15, (n, 3)))
    cols = np.array([hexs(c) for c in pal])
    kk = k
    k = r.integers(0, len(pal), n)
    hgt = np.clip((P[:, 2] - lo[2]) / (hi[2] - lo[2]), 0, 1)[:, None]
    T.leaves(
        P,
        unit(rnd_dir(n, r) + cn * 0.5),
        rnd_dir(n, r),
        r.uniform(0.8, 1.2, n) * cfg['leaf'] * kk,
        cols[k] * r.uniform(0.84, 1.12, (n, 1)) * (0.86 + 0.2 * hgt),
        cn,
        'leaf' if kind in ('cotton', 'palo') else 'scale',
    )
    T.B = B
    T.crown = (ctr[2], (hi[0] - lo[0]) / 2, (hi[2] - lo[2]) / 2)
    T.lohi = (lo, hi)
    return T


WOOD = {
    'aspen': (0xE6E2D6, 0x37332E),
    'aspenb': (0xB9B3A4, 0x6A6359),
    'spruce': (0x5D4A3C, 0x3A2E26),
    'pine': (0xB06A40, 0x5A3626),
    'cotton': (0x7D6B59, 0x4D4136),
    'juniper': (0x8A7462, 0x55463B),
    'palo': (0x8FA250, 0x6D7F3C),
    'sage': (0x7A6A58, 0x54483C),
}


def mesh_of(T, name='t'):
    """everything as one mesh with colour and direction stored on its points"""
    vs, fs, cs, ns = [], [], [], []
    base = 0
    for p, r0, r1, col, S, uv in T.seg:
        n = len(p)
        d = np.gradient(p, axis=0)
        d = unit(d)
        ref = V(0, 1, 0) if abs(d[0][1]) < 0.9 else V(1, 0, 0)
        a = unit(np.cross(d, ref))
        b = np.cross(d, a)
        rr = np.linspace(r0, r1, n)[:, None, None] * (
            1.0 + (0.35 * np.exp(-np.arange(n) * 2.2))[:, None, None] * (col != 'aspenb') * (p[0][2] == 0)
        )
        th = np.arange(S) / S * 2 * pi
        o = a[:, None] * np.cos(th)[None, :, None] + b[:, None] * np.sin(th)[None, :, None]
        vs.append((p[:, None] + o * rr).reshape(-1, 3))
        ns.append(o.reshape(-1, 3))
        A, Bc = [hexs(h) for h in WOOD[col]]
        q = p[:, None] + o * 0.01
        k = np.zeros((n, S))
        cs.append(np.repeat(A[None], n * S, 0))
        i, j = np.meshgrid(np.arange(n - 1), np.arange(S), indexing='ij')
        f = (
            np.stack([i * S + j, i * S + (j + 1) % S, (i + 1) * S + (j + 1) % S, (i + 1) * S + j], -1).reshape(-1, 4)
            + base
        )
        fs.append(f)
        base += n * S
    nw = base
    shapes = {
        'leaf': [
            (-0.5, 0),
            (-0.30, 0.42),
            (0.05, 0.52),
            (0.42, 0.30),
            (0.55, 0),
            (0.42, -0.30),
            (0.05, -0.52),
            (-0.30, -0.42),
        ],
        'scale': [(-0.5, -0.28), (-0.2, 0.3), (0.5, 0.22), (0.6, 0), (0.4, -0.3)],
        'needle': [(-0.5, -0.115), (-0.5, 0.115), (0.5, 0.05), (0.5, -0.05)],
        'long': [(-0.5, -0.030), (-0.5, 0.030), (0.5, 0.012), (0.5, -0.012)],
    }
    ngon = []
    shapes['blade'] = [(-0.55, -0.14), (-0.55, 0.14), (0.55, 0.10), (0.55, -0.10)]
    for P, N, U_, S_, C, K, sh in T.leaf:
        q = np.array(shapes[sh])
        m = len(q)
        n = len(P)
        u = unit(U_ - N * (U_ * N).sum(1, keepdims=True))
        w = np.cross(N, u)
        pts = P[:, None] + (u[:, None] * q[None, :, 0:1] + w[:, None] * q[None, :, 1:2]) * S_[:, None, None]
        vs.append(pts.reshape(-1, 3))
        cs.append(np.repeat(C, m, 0))
        ns.append(np.repeat(K, m, 0))
        ngon.append((np.arange(n * m).reshape(n, m) + base, m))
        base += n * m
    for q, w, nn_, c, kn in T.rib:
        m = len(q)
        d = unit(np.gradient(q, axis=0))
        sd = np.cross(d, nn_)
        a = np.stack([q - sd * w[:, None], q + sd * w[:, None]], 1).reshape(-1, 3)
        vs.append(a)
        cs.append(np.repeat(c, 2, 0))
        ns.append(np.repeat(kn, 2, 0))
        i = np.arange(m - 1) * 2 + base
        ngon.append((np.stack([i, i + 1, i + 3, i + 2], 1), 4))
        base += 2 * m
    v = np.concatenate(vs)
    me = bpy.data.meshes.new(name)
    loops = [f.reshape(-1) for f in fs] + [f.reshape(-1) for f, m in ngon]
    sizes = [np.full(len(f), 4) for f in fs] + [np.full(len(f), m) for f, m in ngon]
    L = np.concatenate(loops)
    Z = np.concatenate(sizes)
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', v.astype('f4').ravel())
    me.loops.add(len(L))
    me.loops.foreach_set('vertex_index', L.astype('i4'))
    me.polygons.add(len(Z))
    me.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(Z)[:-1]]).astype('i4'))
    me.update(calc_edges=True)
    for nm, a in (('col', np.concatenate(cs)), ('nrm', np.concatenate(ns) * 0.5 + 0.5)):
        at = me.attributes.new(nm, 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', np.concatenate([a, np.ones((len(a), 1))], 1).astype('f4').ravel())
    wd = me.attributes.new('wood', 'FLOAT', 'POINT')
    w = np.zeros(len(v), 'f4')
    w[:nw] = 1
    wd.data.foreach_set('value', w)
    return me


def paint_mat(which):
    m = bpy.data.materials.new('p' + which)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    e = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(e.outputs[0], o.inputs[0])
    if which == 'ao':
        a = nt.nodes.new('ShaderNodeAmbientOcclusion')
        a.samples = 6
        a.inputs['Distance'].default_value = 0.16
        a.only_local = True
        nt.links.new(a.outputs['AO'], e.inputs[0])
    else:
        a = nt.nodes.new('ShaderNodeAttribute')
        a.attribute_name = which
        if which == 'col':  # dark scars and cracks on the bark
            w = nt.nodes.new('ShaderNodeAttribute')
            w.attribute_name = 'wood'
            t = nt.nodes.new('ShaderNodeTexCoord')
            mp = nt.nodes.new('ShaderNodeMapping')
            mp.inputs['Scale'].default_value = (60, 60, 26)
            nt.links.new(t.outputs['Object'], mp.inputs[0])
            n = nt.nodes.new('ShaderNodeTexNoise')
            n.inputs['Scale'].default_value = 1.6
            n.inputs['Detail'].default_value = 4
            nt.links.new(mp.outputs[0], n.inputs['Vector'])
            r = nt.nodes.new('ShaderNodeMapRange')
            r.inputs['From Min'].default_value = 0.60
            r.inputs['From Max'].default_value = 0.68
            r.inputs['To Min'].default_value = 1
            r.inputs['To Max'].default_value = 0.22
            nt.links.new(n.outputs[0], r.inputs[0])
            mx = nt.nodes.new('ShaderNodeMath')
            mx.operation = 'MULTIPLY_ADD'
            sb = nt.nodes.new('ShaderNodeMath')
            sb.operation = 'SUBTRACT'
            nt.links.new(r.outputs[0], sb.inputs[0])
            sb.inputs[1].default_value = 1
            nt.links.new(sb.outputs[0], mx.inputs[0])
            nt.links.new(w.outputs['Fac'], mx.inputs[1])
            mx.inputs[2].default_value = 1
            vm = nt.nodes.new('ShaderNodeVectorMath')
            vm.operation = 'SCALE'
            nt.links.new(a.outputs['Color'], vm.inputs[0])
            nt.links.new(mx.outputs[0], vm.inputs['Scale'])
            nt.links.new(vm.outputs[0], e.inputs[0])
        else:
            nt.links.new(a.outputs['Color'], e.inputs[0])
    return m


PM = {}


def shoot(me, w, h, box, samples=24):
    """an upright flat view, looking along +y. box = (x0, x1, z0, z1). Gives colour with cover, directions, and shade"""
    if not PM:
        PM.update({k: paint_mat(k) for k in ('col', 'nrm', 'ao')})
    ob = bpy.data.objects.new('t', me)
    SC.collection.objects.link(ob)
    cam = bpy.data.objects.get('oc') or bpy.data.objects.new('oc', bpy.data.cameras.new('oc'))
    if cam.name not in SC.collection.objects:
        SC.collection.objects.link(cam)
    x0, x1, z0, z1 = box
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = max(x1 - x0, z1 - z0)
    cam.location = ((x0 + x1) / 2, -5, (z0 + z1) / 2)
    cam.rotation_euler = (pi / 2, 0, 0)
    cam.data.clip_end = 20
    SC.camera = cam
    SC.render.engine = 'CYCLES'
    SC.cycles.device = 'CPU'
    SC.cycles.use_denoising = False
    SC.render.film_transparent = True
    SC.render.resolution_x, SC.render.resolution_y = w, h
    SC.view_settings.view_transform = 'Raw'
    SC.render.image_settings.file_format = 'OPEN_EXR'
    SC.render.image_settings.color_mode = 'RGBA'
    SC.render.image_settings.color_depth = '32'
    SC.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
    SC.cycles.filter_width = 1.2
    out = {}
    for k in ('col', 'nrm', 'ao'):
        me.materials.clear()
        me.materials.append(PM[k])
        SC.cycles.samples = samples
        f = OUT + '_' + k + '.exr'
        SC.render.filepath = f
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(f, check_existing=False)
        im.colorspace_settings.name = 'Non-Color'
        a = np.empty(w * h * 4, 'f4')
        im.pixels.foreach_get(a)
        bpy.data.images.remove(im)
        out[k] = a.reshape(h, w, 4)[::-1]
    bpy.data.objects.remove(ob)
    al = out['col'][..., 3]
    un = lambda a: a[..., :3] / np.maximum(a[..., 3:4], 1e-4)
    return un(out['col']), al, un(out['nrm']), un(out['ao'])[..., 0]


def even(kind, pal, seeds):
    """of several seeds, the one whose crown is the most even"""
    best = None
    for q in seeds:
        T = broad(q, pal, kind)
        P = T.leaf[0][0]
        w = np.ptp(np.percentile(P[:, :2], [3, 97], 0), 0)
        e = np.abs(P[:, :2].mean(0)).sum() / w.mean() + abs(w[0] - w[1]) / w.mean() * 0.5
        if best is None or e < best[0]:
            best = (e, T)
    return best[1]


def snag(seed):
    r = np.random.default_rng(seed)
    T = Tree()
    tr = bend((0, 0, 0), (r.normal(0, 0.03), 0, 1), 0.93, 9, 0, 0.05, seed)
    T.limb(tr, 0.020, 0.003, 'snag', 7)
    T.B = []
    for i in range(38):
        t = r.uniform(0.14, 0.97)
        a = i * 2.4
        L = 0.12 * (1 - t) ** 0.7 * r.uniform(0.3, 1.1) + 0.01
        p, _ = along(tr, t)
        T.limb(
            bend(p, V(cos(a), sin(a), r.uniform(-0.3, 0.3)), L, 4, 0.5, 0.2, seed * 7 + i), 0.0030, 0.0006, 'snag', 3
        )
    T.leaves(np.zeros((1, 3)), V(0, 1, 0)[None], V(0, 0, 1)[None], np.array([1e-5]), np.zeros((1, 3)), V(0, 0, 1)[None])
    return T


WOOD['snag'] = (0xA9A39B, 0x6D665E)


# ---------- small pieces that make up the trees near the car: seen flat, one unit across, growing upwards ----------
def twig(seed, pal, leaf=0.040, n=400, wood='aspenb', spread=0.42, shape='leaf', stem=0.010):
    r = np.random.default_rng(seed)
    T = Tree()
    m = bend((0, 0, -0.48), (0, 0, 1), 0.92, 6, 0, 0.14, seed)
    T.limb(m, stem, 0.002, wood, 5)
    B = [m]
    for i in range(9):
        t = 0.12 + 0.86 * i / 9
        p, d = along(m, t)
        s = 1 if i % 2 else -1
        L = spread * (1 - 0.45 * t) * r.uniform(0.75, 1.1)
        b = bend(p, V(s * 0.95, r.uniform(-0.4, 0.4), 0.75), L, 4, 0.1, 0.2, seed * 9 + i)
        T.limb(b, stem * 0.5, 0.0012, wood, 4)
        B.append(b)
    P = []
    for b in B:
        k = n // len(B) + 3
        q, dd = along(b, r.uniform(0.18, 1.02, k).clip(0, 1))
        P.append(q + rnd_dir(k, r) * r.random((k, 1)) ** 0.5 * leaf * 1.7)
    P = np.concatenate(P)
    P[:, 0] = np.clip(P[:, 0], -0.46, 0.46)
    P[:, 2] = np.clip(P[:, 2], -0.46, 0.46)
    k = len(P)
    cols = np.array([hexs(c) for c in pal])
    cn = unit(np.stack([P[:, 0] * 0.8, np.full(k, -0.75), P[:, 2] * 0.5 + 0.25], 1) + r.normal(0, 0.30, (k, 3)))
    T.leaves(
        P,
        unit(rnd_dir(k, r) + V(0, -0.9, 0)),
        rnd_dir(k, r),
        r.uniform(0.8, 1.2, k) * leaf,
        cols[r.integers(0, len(pal), k)] * r.uniform(0.80, 1.12, (k, 1)),
        cn,
        shape,
    )
    return T


def bough(seed, pal):
    """a spruce branch seen from above, its foot at the bottom"""
    r = np.random.default_rng(seed)
    T = Tree()
    m = bend((0, 0, -0.49), (0, 0, 1), 0.96, 6, 0, 0.05, seed)
    T.limb(m, 0.012, 0.003, 'spruce', 4)
    P, N, U, S, C, K = [], [], [], [], [], []
    cols = np.array([hexs(c) for c in pal])
    nt = 38
    for i in range(nt):
        t = 0.05 + 0.95 * i / (nt - 1)
        s = 1 if i % 2 else -1
        q, d = along(m, t)
        ln = 0.46 * min(1, (t + 0.05) * 5) ** 0.7 * (1 - t) ** 0.62 * r.uniform(0.85, 1.1) + 0.035
        td = unit(d * 0.80 + V(s, 0, 0) * (1.0 if i < nt - 1 else 0.05) + V(0, r.uniform(-0.25, 0.25), 0))
        subs = [(q, td, ln)] + [
            (
                q + td * ln * f,
                unit(td + V(-s * 0.5, 0, 0.8) * (1 if j % 2 else -0.2) + V(s * 0.2, 0, 0)),
                ln * 0.42 * (1 - f * 0.5),
            )
            for j, f in enumerate((0.3, 0.5, 0.7, 0.85))
        ]
        for a, b, l in subs:
            k = max(10, int(l / 0.0036))
            f = r.random(k)
            w = rnd_dir(k, r)
            nd = unit(b * 0.85 + w - b * (w @ b)[:, None])
            pp = a + b * (f * l)[:, None]
            P.append(pp + nd * 0.010)
            U.append(nd)
            N.append(unit(np.cross(nd, rnd_dir(k, r))))
            S.append(np.full(k, 0.046))
            C.append(lerp(cols[0], cols[1], (f * 0.5 + 0.5 * t)[:, None]) * r.uniform(0.8, 1.18, (k, 1)))
            K.append(unit(V(0, -1, 0.1)[None] + nd * 0.45 + np.stack([pp[:, 0] * 0.6, 0 * f, 0 * f], 1)))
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


def tufts(seed, pal):
    r = np.random.default_rng(seed)
    T = Tree()
    m = bend((0, 0, -0.49), (0.1, 0, 1), 0.80, 5, 0, 0.2, seed)
    T.limb(m, 0.018, 0.006, 'pine', 5)
    E = [m[-1], along(m, 0.55)[0]]
    cols = np.array([hexs(c) for c in pal])
    P, N, U, S, C, K = [], [], [], [], [], []
    for i in range(11):
        t = 0.16 + 0.80 * i / 11
        p, d = along(m, t)
        s = 1 if i % 2 else -1
        b = bend(p, V(s * 0.9, r.uniform(-0.4, 0.4), 0.7), 0.34 * r.uniform(0.7, 1.1), 3, -0.3, 0.2, seed * 3 + i)
        T.limb(b, 0.009, 0.004, 'pine', 4)
        E.append(b[-1])
    for e in E:
        k = 190
        w = unit(rnd_dir(k, r) + V(0, -0.15, 0.35))
        ln = r.uniform(0.12, 0.20, k)
        P.append(e + w * ln[:, None] * 0.5)
        U.append(w)
        N.append(unit(np.cross(w, rnd_dir(k, r))))
        S.append(ln)
        C.append(lerp(cols[0], cols[1], r.random((k, 1))) * r.uniform(0.82, 1.15) * r.uniform(0.88, 1.1, (k, 1)))
        K.append(unit(w * 0.75 + V(0, -0.6, 0.35)))
    P = np.concatenate(P)
    T.leaves(P, np.concatenate(N), np.concatenate(U), np.concatenate(S), np.concatenate(C), np.concatenate(K), 'long')
    return T


def blades(seed, pal, n=90, h=0.95, w=0.0075, lean=0.35, base=0.34, heads=None):
    """grass or flowers: thin curved blades from the bottom edge"""
    r = np.random.default_rng(seed)
    T = Tree()
    cols = np.array([hexs(c) for c in pal])
    for i in range(n):
        x = r.normal(0, base * 0.5)
        hh = h * r.uniform(0.45, 1.0) * (1 - 0.35 * min(1, abs(x) / base))
        d = V(x * 1.1 + r.normal(0, lean * 0.6), r.normal(0, 0.2), 1)
        b = bend(
            (np.clip(x, -0.46, 0.46), r.uniform(-0.1, 0.1), -0.5),
            d,
            hh,
            9,
            r.uniform(0.1, 0.9) * lean,
            0.10,
            seed * 101 + i,
        )
        b[:, 0] = np.clip(b[:, 0], -0.485, 0.485)
        b[:, 2] = np.minimum(b[:, 2], 0.485)
        c = cols[r.integers(len(cols))] * r.uniform(0.78, 1.15)
        m = len(b)
        t = np.linspace(0, 1, m)
        T.rib.append(
            (
                b,
                w * r.uniform(0.7, 1.3) * (1 - 0.9 * t**1.8),
                np.repeat(unit(V(r.normal(0, 0.5), -1, 0.1))[None], m, 0),
                c * lerp(0.50, 1.12, t[:, None]),
                unit(np.repeat(V(x * 0.8, -0.35, 1.1)[None], m, 0)),
            )
        )
        if heads and r.random() < heads[1]:
            tip = b[-1] * [1, 1, 1] - V(0, 0, heads[4] * 0.6)
            tip[0] = np.clip(tip[0], -0.42, 0.42)
            k = heads[2]
            hc = np.array([hexs(c) for c in heads[0]])
            off = rnd_dir(k, r) * V(heads[3], heads[3], heads[4]) * r.random((k, 1)) ** 0.4
            T.leaves(
                tip + off + V(0, -0.02, 0),
                unit(rnd_dir(k, r) + V(0, -1, 0.3)),
                rnd_dir(k, r),
                r.uniform(0.7, 1.2, k) * heads[5],
                hc[r.integers(len(hc), size=k)] * r.uniform(0.82, 1.12, (k, 1)),
                unit(off * 6 + V(0, -0.5, 1)),
                'leaf',
            )
    if not T.leaf:
        T.leaves(
            np.zeros((1, 3)), V(0, 1, 0)[None], V(0, 0, 1)[None], np.array([1e-5]), np.zeros((1, 3)), V(0, 0, 1)[None]
        )
    T.limb([(0, 0.3, -0.7), (0, 0.3, -0.69)], 1e-4, 1e-4, 'aspenb', 3)
    return T


def bark(kind, n=256):
    """a square of bark: colour, bumps"""
    y, x = np.mgrid[0:n, 0:n] / n
    f = lambda sx, sy, s, o=4: sum(
        np.array([[0]]) + noise_tile(x * sx * 2**k, y * sy * 2**k, int(sx * 2**k), int(sy * 2**k), s + k) * 0.5**k
        for k in range(o)
    )
    if kind == 'aspen':
        h = 0.5 + 0.10 * f(4, 14, 1)
        c = np.array(hexs(0xE9E5D8))[None, None] * (0.90 + 0.16 * f(3, 5, 9)[..., None])
        c = c * lerp(1, np.array([0.93, 0.95, 0.84]), np.clip(f(3, 3, 5) * 1.2, 0, 1)[..., None])
        r = np.random.default_rng(4)
        for i in range(17):
            cx, cy, w, hh = r.random(), r.random(), r.uniform(0.05, 0.13), r.uniform(0.012, 0.034)
            dx = (x - cx + 0.5) % 1 - 0.5
            dy = (y - cy + 0.5) % 1 - 0.5 + 0.25 * np.abs(dx) ** 1.5
            e = np.exp(-(((dx / w) ** 2 + (dy / hh) ** 2) ** 1.5) * 1.2) * np.clip(0.75 + f(12, 12, 40 + i) * 0.8, 0, 1)
            c = lerp(c, np.array(hexs(0x2F2B27)), np.clip(e * 1.25, 0, 1)[..., None])
            h -= e * 0.3
        e = np.clip(f(5, 40, 70) * 2.2 - 0.75, 0, 1)
        c = lerp(c, np.array(hexs(0x8D877A)), e[..., None] * 0.55)
        return c, h
    a = f(16, 4, 11, 3) + 0.4 * f(30, 9, 13, 3)
    cr = np.clip(1 - np.abs(a) * 3.0, 0, 1) ** 1.3
    A, B = (hexs(0xC07A4A), hexs(0x3B241B)) if kind == 'pine' else (hexs(0x7D6B5B), hexs(0x33291F))
    c = np.array(A)[None, None] * (0.85 + 0.35 * f(6, 14, 21)[..., None])
    return lerp(c, np.array(B), (cr * 0.9)[..., None]), 0.6 - cr * 0.5 + 0.1 * f(24, 24, 31)


def noise_tile(x, y, px, py, seed):
    r = np.random.default_rng(seed + 1000)
    g = r.uniform(-1, 1, (max(1, py), max(1, px)))
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
    u, v = x - xi, y - yi
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    q = lambda i, j: g[j % g.shape[0], i % g.shape[1]]
    return lerp(lerp(q(xi, yi), q(xi + 1, yi), u), lerp(q(xi, yi + 1), q(xi + 1, yi + 1), u), v)
