"""Ground cover seen from straight above, as pictures that repeat without a seam: meadow, desert scrub, forest floor with fallen aspen leaves.
out: colour with the shade worked in, and height"""

import sys
from trees import *
import cv2

QUICK = 'quick' in sys.argv
N = 512 if QUICK else 1024
SPP = 4 if QUICK else 20
W = 7.0  # metres across


def tileable(n, cells, seed, oct=5):
    out = np.zeros((n, n), 'f4')
    a = 1
    r = np.random.default_rng(seed)
    for o in range(oct):
        c = cells * 2**o
        if c > n // 2:
            break
        g = np.tile(r.standard_normal((c, c)).astype('f4'), (3, 3))
        out += cv2.resize(g, (3 * n, 3 * n), interpolation=cv2.INTER_CUBIC)[n : 2 * n, n : 2 * n] * a
        a *= 0.5
    return out / 1.15


def bunch(seed, pal, n=120, out=0.8, droop=0.9, root=0.10, wid=0.012, tipk=1.25, up=1.0):
    r = np.random.default_rng(seed)
    T = Tree()
    cols = np.array([hexs(c) for c in pal])
    for i in range(n):
        a = r.uniform(0, 6.283)
        q = root * r.random() ** 0.5
        o = out * r.uniform(0.15, 1.15)
        d = V(cos(a) * o, sin(a) * o, up * r.uniform(0.7, 1.2))
        L = r.uniform(0.45, 1.0)
        b = bend((cos(a + 0.4) * q, sin(a + 0.4) * q, 0), d, L, 7, droop * r.uniform(0.4, 1.3), 0.10, seed * 313 + i)
        b[:, 2] = np.maximum(b[:, 2], 0.004)
        m = len(b)
        t = np.linspace(0, 1, m)
        c = cols[r.integers(len(cols))] * r.uniform(0.8, 1.15)
        dd = unit(b[-1] - b[0])
        nn = unit(V(0, 0, 1) - dd * dd[2] + r.normal(0, 0.25, 3))
        T.rib.append(
            (
                b,
                wid * r.uniform(0.6, 1.3) * (1 - 0.92 * t**1.6),
                np.repeat(nn[None], m, 0),
                c * lerp(0.58, tipk, t[:, None] ** 0.8),
                np.repeat(V(0, 0, 1)[None], m, 0),
            )
        )
    dummy(T)
    return T


def dummy(T):
    T.leaves(np.zeros((1, 3)), V(0, 1, 0)[None], V(0, 0, 1)[None], np.array([1e-5]), np.zeros((1, 3)), V(0, 0, 1)[None])
    T.limb([(0, 0, -0.7), (0, 0, -0.69)], 1e-4, 1e-4, 'aspenb', 3)


def flowers(seed, col, n=16, size=0.05, spread=0.5):
    r = np.random.default_rng(seed)
    T = bunch(seed + 5, [0x6D7C3C, 0x7F8F48], 26, 0.7, 0.5, 0.12, 0.012)
    hc = np.array([hexs(c) for c in col])
    k = 9
    for i in range(n):
        a = r.uniform(0, 6.283)
        q = spread * r.random() ** 0.6
        c = V(cos(a) * q, sin(a) * q, r.uniform(0.45, 0.8))
        off = rnd_dir(k, r) * V(size, size, size * 0.5) * r.random((k, 1)) ** 0.4
        T.leaves(
            c + off,
            unit(rnd_dir(k, r) * 0.5 + V(0, 0, 1)),
            rnd_dir(k, r),
            r.uniform(0.8, 1.2, k) * size * 0.9,
            hc[r.integers(len(hc), size=k)] * r.uniform(0.82, 1.1, (k, 1)),
            np.repeat(V(0, 0, 1)[None], k, 0),
        )
    return T


def leaves(seed, pal, n, s, z=0.02):  # loose leaves lying about on a patch one metre across
    r = np.random.default_rng(seed)
    T = Tree()
    hc = np.array([hexs(c) for c in pal])
    P = np.stack([r.random(n) - 0.5, r.random(n) - 0.5, z * r.random(n) + 0.008], 1)
    T.leaves(
        P,
        unit(rnd_dir(n, r) * 0.55 + V(0, 0, 1)),
        rnd_dir(n, r),
        r.uniform(0.75, 1.2, n) * s,
        hc[r.integers(len(hc), size=n)] * r.uniform(0.72, 1.12, (n, 1)),
        np.repeat(V(0, 0, 1)[None], n, 0),
    )
    T.limb([(0, 0, -0.7), (0, 0, -0.69)], 1e-4, 1e-4, 'aspenb', 3)
    return T


def twigs(seed, n):
    r = np.random.default_rng(seed)
    T = Tree()
    for i in range(n):
        p = V(r.random() - 0.5, r.random() - 0.5, 0.012)
        a = r.uniform(0, 6.283)
        T.limb(
            bend(p, (cos(a), sin(a), 0.02), r.uniform(0.15, 0.5), 5, 0, 0.3, seed * 9 + i),
            0.006 * r.uniform(0.5, 1.3),
            0.002,
            'spruce',
            4,
        )
    T.leaves(np.zeros((1, 3)), V(0, 1, 0)[None], V(0, 0, 1)[None], np.array([1e-5]), np.zeros((1, 3)), V(0, 0, 1)[None])
    return T


def stone(seed, col):
    g = np.random.default_rng(seed)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1)
    ob = bpy.context.object
    me = ob.data
    v = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3)
    for i in range(9):
        d = unit(g.normal(size=3))
        k = v @ d
        lim = g.uniform(0.55, 0.9)
        v -= d * np.maximum(k - lim, 0)[:, None]
    v *= [1, g.uniform(0.65, 0.95), g.uniform(0.45, 0.7)]
    me.vertices.foreach_set('co', v.astype('f4').ravel())
    me.update()
    n = len(v)
    c = np.repeat((hexs(col) * g.uniform(0.85, 1.1))[None], n, 0) * (1 + 0.10 * np.sin(v[:, :1] * 7 + v[:, 1:2] * 5))
    at = me.attributes.new('col', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.concatenate([c, np.ones((n, 1))], 1).astype('f4').ravel())
    wd = me.attributes.new('wood', 'FLOAT', 'POINT')
    wd.data.foreach_set('value', np.zeros(n, 'f4'))
    SC.collection.objects.unlink(ob) if ob.name in SC.collection.objects else None
    bpy.data.objects.remove(ob)
    return me


def floor(h, c):  # the soil itself: h in metres, c colours, both repeating
    n = h.shape[0]
    h = np.pad(h, ((0, 1), (0, 1)), 'wrap')
    c = np.pad(c, ((0, 1), (0, 1), (0, 0)), 'wrap')
    y, x = np.mgrid[0 : n + 1, 0 : n + 1] / n * W
    v = np.stack([x, y, h], -1).reshape(-1, 3)
    i = (np.arange(n)[:, None] * (n + 1) + np.arange(n)[None]).ravel()
    f = np.stack([i, i + 1, i + n + 2, i + n + 1], 1)
    me = bpy.data.meshes.new('floor')
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', v.astype('f4').ravel())
    me.loops.add(len(f) * 4)
    me.loops.foreach_set('vertex_index', f.astype('i4').ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set('loop_start', np.arange(len(f), dtype='i4') * 4)
    me.update(calc_edges=True)
    at = me.attributes.new('col', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.concatenate([c.reshape(-1, 3), np.ones((len(v), 1))], 1).astype('f4').ravel())
    wd = me.attributes.new('wood', 'FLOAT', 'POINT')
    wd.data.foreach_set('value', np.zeros(len(v), 'f4'))
    return me


obs = []
meshes = []


def lay(me, x, y, z, s, rz, sz=None):
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            X, Y = x + a * W, y + b * W
            if X < -0.8 or X > W + 0.8 or Y < -0.8 or Y > W + 0.8:
                continue
            o = bpy.data.objects.new('g', me)
            o.location = (X, Y, z)
            o.rotation_euler = (0, 0, rz)
            o.scale = (s, s, sz or s)
            SC.collection.objects.link(o)
            obs.append(o)


SOIL = [None]


def shot(name):
    cam = bpy.data.objects.get('oc') or bpy.data.objects.new('oc', bpy.data.cameras.new('oc'))
    if cam.name not in SC.collection.objects:
        SC.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = W
    cam.location = (W / 2, W / 2, 5)
    cam.rotation_euler = (0, 0, 0)
    cam.data.clip_end = 20
    SC.camera = cam
    SC.render.engine = 'CYCLES'
    SC.cycles.device = 'CPU'
    SC.cycles.use_denoising = False
    SC.render.film_transparent = True
    SC.render.resolution_x = SC.render.resolution_y = N
    SC.view_settings.view_transform = 'Raw'
    SC.render.image_settings.file_format = 'OPEN_EXR'
    SC.render.image_settings.color_mode = 'RGBA'
    SC.render.image_settings.color_depth = '32'
    SC.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
    SC.cycles.filter_width = 1.2
    SC.render.threads_mode = 'FIXED'
    SC.render.threads = 2
    SC.cycles.samples = SPP
    out = {}
    ao = paint_mat('ao')
    q = [n for n in ao.node_tree.nodes if n.type == 'AMBIENT_OCCLUSION'][0]
    q.only_local = False
    q.inputs['Distance'].default_value = 0.30
    q.samples = 6
    hm = bpy.data.materials.new('ph')
    hm.use_nodes = True
    nt = hm.node_tree
    nt.nodes.clear()
    o_ = nt.nodes.new('ShaderNodeOutputMaterial')
    e = nt.nodes.new('ShaderNodeEmission')
    g = nt.nodes.new('ShaderNodeNewGeometry')
    x = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(g.outputs['Position'], x.inputs[0])
    nt.links.new(x.outputs['Z'], e.inputs[0])
    nt.links.new(e.outputs[0], o_.inputs[0])
    for k, m in (('col', paint_mat('col')), ('ao', ao), ('z', hm)):
        for me in meshes:
            me.materials.clear()
            me.materials.append(m)
        f = OUT + '_t' + k + '.exr'
        SC.render.filepath = f
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(f, check_existing=False)
        im.colorspace_settings.name = 'Non-Color'
        a = np.empty(N * N * 4, 'f4')
        im.pixels.foreach_get(a)
        bpy.data.images.remove(im)
        out[k] = a.reshape(N, N, 4)[::-1]
        print(name, k, flush=True)
    for o in obs:
        bpy.data.objects.remove(o)
    obs.clear()
    meshes.clear()
    c, ao, z = out['col'][..., :3], out['ao'][..., 0], out['z'][..., 0]
    # bare soil shades itself a little by mistake: keep only the shade that plants and stones throw on it
    H = np.tile(SOIL[0], (3, 3))
    H = cv2.resize(H.astype('f4'), (3 * N, 3 * N), interpolation=cv2.INTER_CUBIC)[N : 2 * N, N : 2 * N][::-1]
    bare = np.clip(1 - np.abs(z - H) / 0.012, 0, 1)
    q = np.pad(1 - ao, 8, 'wrap')
    q = cv2.GaussianBlur(q, (0, 0), 1.6 * N / 1024)[8:-8, 8:-8]
    ao = lerp(ao, 1 - np.clip((q - 0.085) * 1.12, 0, 1), bare)
    c = np.clip(c, 0, 1) * (0.42 + 0.68 * np.clip(ao, 0, 1))[..., None]
    z = np.clip((z + 0.05) / 0.5, 0, 1)
    np.savez_compressed(
        OUT + 'turf_' + name + '.npz', c=(np.clip(c, 0, 1) * 255 + 0.5).astype('u1'), z=(z * 255 + 0.5).astype('u1')
    )
    cv2.imwrite(OUT + 'turf_' + name + '.jpg', (np.clip(c[..., ::-1] * 1.5, 0, 1) * 255).astype('u1'), [1, 90])


def spread(n, seed, dens=None):  # evenly mixed random spots, thinned by a picture of where things like to grow
    g = np.random.default_rng(seed)
    P = []
    while len(P) < n:
        p = g.random(2) * W
        if (
            dens is None
            or g.random()
            < dens[int(p[1] / W * dens.shape[0]) % dens.shape[0], int(p[0] / W * dens.shape[1]) % dens.shape[1]]
        ):
            P.append(p)
    return P, g


kinds = [k for k in ('meadow', 'desert', 'litter') if k in sys.argv] or ['meadow', 'desert', 'litter']
F = 256
if 'meadow' in kinds:
    n1, n2 = tileable(F, 3, 1), tileable(F, 20, 2, 3)
    soil = lerp(hexs(0x5A4A2C), hexs(0x8A7440), np.clip(0.5 + 0.4 * n1 + 0.2 * n2, 0, 1)[..., None])
    hh = 0.03 * n1 + 0.008 * n2
    meshes.append(floor(hh, soil))
    SOIL[0] = hh
    lay(meshes[0], 0, 0, 0, 1, 0)
    obs[:] = obs[:]
    GR, DR, ST = (
        [0x7F8A3A, 0x93994A, 0x6D7A33, 0xA9A552],
        [0xC2AB62, 0xD4BF7C, 0xA89A50, 0xB7A455],
        [0xE0CC8E, 0xCDB574, 0xB89F5C],
    )
    A = [
        mesh_of(
            bunch(
                i + 1,
                GR if i < 3 else DR if i < 7 else ST,
                90 if i < 7 else 60,
                0.9 if i % 2 else 0.7,
                1.0,
                0.12,
                0.013,
            )
        )
        for i in range(9)
    ]
    B = [
        mesh_of(flowers(40 + i, c, 12, 0.055, 0.5))
        for i, c in enumerate(([0x6A5CC0, 0x8F7FD8], [0xF4C21F, 0xF7D344], [0xF2EAD8, 0xE8DDF0], [0xD8402A, 0xE85A34]))
    ]
    meshes += A + B
    pt = np.clip(0.62 + 0.55 * tileable(F, 4, 3), 0.06, 1)
    P, g = spread(3000, 5, pt)
    wet = tileable(F, 3, 7)
    for x, y in P:
        w = wet[int(y / W * F) % F, int(x / W * F) % F] + g.normal(0, 0.45)
        k = g.integers(3) if w > 0.35 else 3 + g.integers(4) if w > -0.6 else 7 + g.integers(2)
        lay(A[k], x, y, 0, g.uniform(0.13, 0.30) * (1.2 if g.random() < 0.12 else 1), g.uniform(0, 6.28))
    P, g = spread(46, 8, np.clip(tileable(F, 4, 9) - 0.2, 0, 1))
    for x, y in P:
        lay(B[g.choice(4, p=[0.34, 0.34, 0.22, 0.10])], x, y, 0, g.uniform(0.22, 0.34), g.uniform(0, 6.28))
    shot('meadow')
if 'desert' in kinds:
    n1, n2, n3 = tileable(F, 3, 11), tileable(F, 24, 12, 3), tileable(F, 7, 13, 3)
    yy, xx = np.mgrid[0:F, 0:F] / F
    rip = np.sin((yy * 16 + n3 * 0.55 + 0.8 * np.sin(xx * 6.283)) * 6.283) * np.clip(0.4 + 0.8 * n1, 0, 1)
    soil = lerp(hexs(0xB88F68), hexs(0xDAB48A), np.clip(0.5 + 0.30 * n1 + 0.14 * n2 + 0.10 * rip, 0, 1)[..., None])
    hh = 0.035 * n1 + 0.010 * n2 + 0.010 * rip
    meshes.append(floor(hh, soil))
    SOIL[0] = hh
    lay(meshes[0], 0, 0, 0, 1, 0)
    ST = [stone(i, c) for i, c in enumerate((0x9A7A62, 0xB5927A, 0x7F6250, 0xC6A58A, 0x8D6A55, 0xA98468))]
    DR = [
        mesh_of(
            bunch(
                70 + i,
                [0xCDB987, 0xE0CFA0, 0xB39C68] if i < 5 else [0xA3A67C, 0x929A70, 0xB9B88C],
                60,
                0.8,
                0.8,
                0.10,
                0.014,
            )
        )
        for i in range(6)
    ]
    TW = [mesh_of(twigs(80 + i, 9)) for i in range(2)]
    meshes += ST + DR + TW
    P, g = spread(2600, 15, np.clip(0.5 + 0.7 * tileable(F, 5, 16), 0.05, 1))
    hz = lambda x, y: float(hh[int(y / W * F) % F, int(x / W * F) % F])
    for x, y in P:
        s = 0.009 + 0.055 * g.random() ** 6
        lay(ST[g.integers(6)], x, y, hz(x, y) + s * 0.1, s, g.uniform(0, 6.28))
    P, g = spread(330, 17, np.clip(0.22 + 0.8 * tileable(F, 3, 18), 0, 1))
    for x, y in P:
        lay(DR[g.integers(6)], x, y, hz(x, y), g.uniform(0.08, 0.24), g.uniform(0, 6.28))
    P, g = spread(26, 19)
    for x, y in P:
        lay(TW[g.integers(2)], x, y, hz(x, y), g.uniform(0.5, 0.9), g.uniform(0, 6.28))
    shot('desert')
if 'litter' in kinds:
    n1, n2 = tileable(F, 3, 21), tileable(F, 20, 22, 3)
    soil = lerp(hexs(0x4A3A24), hexs(0x7A6138), np.clip(0.5 + 0.35 * n1 + 0.25 * n2, 0, 1)[..., None])
    hh = 0.03 * n1 + 0.010 * n2
    meshes.append(floor(hh, soil))
    SOIL[0] = hh
    lay(meshes[0], 0, 0, 0, 1, 0)
    LV = [
        mesh_of(leaves(90 + i, p, 330, 0.045))
        for i, p in enumerate(
            (
                [0xE8B52C, 0xD99A20, 0xC77F1C],
                [0xB98A34, 0x9A7030, 0xD8A83A],
                [0xDBA02A, 0xA86A24, 0xE9C65A],
                [0x8A6A34, 0xB08A48, 0x6E5228],
            )
        )
    ]
    GR = [mesh_of(bunch(100 + i, [0x8A9444, 0xA9A552, 0xC2AB62], 60, 0.8, 0.9, 0.10, 0.013)) for i in range(4)]
    TW = [mesh_of(twigs(110 + i, 8)) for i in range(3)]
    ST = [stone(20 + i, 0x8D8880) for i in range(3)]
    meshes += LV + GR + TW + ST
    hz = lambda x, y: float(hh[int(y / W * F) % F, int(x / W * F) % F])
    P, g = spread(150, 25)
    for x, y in P:
        lay(LV[g.integers(4)], x, y, hz(x, y), g.uniform(0.8, 1.2), g.uniform(0, 6.28), 1)
    P, g = spread(420, 27, np.clip(0.2 + 0.9 * tileable(F, 4, 28), 0, 1))
    for x, y in P:
        lay(GR[g.integers(4)], x, y, hz(x, y), g.uniform(0.10, 0.24), g.uniform(0, 6.28))
    P, g = spread(40, 29)
    for x, y in P:
        lay(TW[g.integers(3)], x, y, hz(x, y), g.uniform(0.6, 1.1), g.uniform(0, 6.28))
    P, g = spread(40, 31)
    for x, y in P:
        s = 0.02 + 0.06 * g.random() ** 3
        lay(ST[g.integers(3)], x, y, hz(x, y), s, g.uniform(0, 6.28))
    shot('litter')
