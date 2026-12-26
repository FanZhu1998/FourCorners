"""Whole hillsides of trees seen from the side, as pictures that repeat without a seam. One of conifers, one of aspens.
out: colour + which tree each dot belongs to, and directions + shade"""

import sys
from trees import *
import cv2, random

QUICK = 'quick' in sys.argv
N = 512 if QUICK else 1024
SPP = 4 if QUICK else 16
UN = 13.0
W = 128 / UN
TAN = 0.72
D = W / TAN  # one unit is a 13 m tree; the picture is 128 m wide and high; the hillside rises .72 in 1
SP = [0x24402F, 0x55775A]
SP2 = [0x2B4A34, 0x668A5E]
FR = [0x2A4A45, 0x6D938A]
G1, G2, G3, G4 = (
    [0xF5CB3F, 0xF0B92C, 0xF8DA60, 0xE5A323],
    [0xEEA226, 0xF4BB35, 0xE08A22, 0xF6CD4D],
    [0xF7D95C, 0xE9CF45, 0xD9CC48, 0xF3C238],
    [0xD8C846, 0xB8B440, 0xE8D048, 0xC9BB42],
)


def idmat():
    m = bpy.data.materials.new('pid')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    e = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(e.outputs[0], o.inputs[0])
    a = nt.nodes.new('ShaderNodeObjectInfo')
    nt.links.new(a.outputs['Color'], e.inputs[0])
    return m


def aomat():
    m = paint_mat('ao')
    a = [n for n in m.node_tree.nodes if n.type == 'AMBIENT_OCCLUSION'][0]
    a.only_local = False
    a.inputs['Distance'].default_value = 0.42
    a.samples = 8
    return m


def spots(r, seed):  # evenly scattered spots on a patch that repeats
    g = np.random.default_rng(seed)
    P = np.zeros((0, 2))
    tries = 0
    while tries < 14000:
        q = g.random((1, 2)) * [W, D]
        tries += 1
        if len(P):
            d = np.abs(P - q)
            d = np.minimum(d, [W, D] - d)
            if (d**2).sum(1).min() < r * r:
                continue
        P = np.concatenate([P, q])
    return P


def scene(meshes, r, seed, hs):
    g = np.random.default_rng(seed)
    obs = []
    P = spots(r, seed)
    print(len(P), 'trees', flush=True)
    for i, (x, y) in enumerate(P):
        me = meshes[g.integers(len(meshes))]
        h = g.uniform(*hs) * (1 + 0.22 * (g.random() < 0.12))
        idv = 0.10 + 0.88 * g.random()
        rz = g.uniform(0, 6.283)
        fat = g.uniform(0.88, 1.15)
        z = y * TAN
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                X, Y = x + a * W, y + b * D
                Z = Y * TAN
                if X < -0.6 or X > W + 0.6 or Z > W + 0.1 or Z < -1.7:
                    continue
                o = bpy.data.objects.new('f', me)
                o.location = (X, Y, Z)
                o.rotation_euler = (0, 0, rz)
                o.scale = (h * fat, h * fat, h)
                o.color = (idv, idv, idv, 1)
                SC.collection.objects.link(o)
                obs.append(o)
    return obs


def picture(meshes, obs):
    cam = bpy.data.objects.get('oc') or bpy.data.objects.new('oc', bpy.data.cameras.new('oc'))
    if cam.name not in SC.collection.objects:
        SC.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = W
    cam.location = (W / 2, -12, W / 2)
    cam.rotation_euler = (pi / 2, 0, 0)
    cam.data.clip_end = 80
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
    out = {}
    SC.render.threads_mode = 'FIXED'
    SC.render.threads = 2
    M = dict(col=paint_mat('col'), nrm=paint_mat('nrm'), ao=aomat(), pid=idmat())
    for k in ('col', 'nrm', 'ao', 'pid'):
        for me in meshes:
            me.materials.clear()
            me.materials.append(M[k])
        SC.cycles.samples = 1 if k == 'pid' else SPP
        SC.cycles.filter_width = 0.02 if k == 'pid' else 1.3
        f = OUT + '_w' + k + '.exr'
        SC.render.filepath = f
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(f, check_existing=False)
        im.colorspace_settings.name = 'Non-Color'
        a = np.empty(N * N * 4, 'f4')
        im.pixels.foreach_get(a)
        bpy.data.images.remove(im)
        out[k] = a.reshape(N, N, 4)[::-1]
        print(k, flush=True)
    for o in obs:
        bpy.data.objects.remove(o)
    un = lambda a: a[..., :3] / np.maximum(a[..., 3:4], 1e-4)
    return un(out['col']), out['col'][..., 3], un(out['nrm']) * 2 - 1, un(out['ao'])[..., 0], out['pid'][..., 0]


def finish(name, c, a, n, ao, pid):
    # the picture's own directions: x to the right, y up, z out towards the viewer. shade joins the third channel
    k = np.stack([n[..., 0], n[..., 2], np.maximum(0.05, -n[..., 1])], -1)
    k = unit(k)
    solid = a > 0.35
    # holes between trees take the colour of the nearest tree, and count as tree 0
    miss = (~solid).astype('u1')
    fill = [
        cv2.inpaint((np.clip(m, 0, 1) * 255).astype('u1'), miss, 3, cv2.INPAINT_TELEA) / 255.0
        for m in (c, k * 0.5 + 0.5)
    ]
    c, kk = fill
    pid = np.where(solid, pid, 0)
    e = pid.copy()
    d = cv2.dilate(pid.astype('f4'), np.ones((3, 3), 'u1'))
    e = np.where(solid & (pid < 0.05), d, e)
    ao = np.where(solid, ao, 0.15)
    np.savez_compressed(
        OUT + 'wood_' + name + '.npz',
        c=(np.clip(c, 0, 1) * 255 + 0.5).astype('u1'),
        n=(np.clip(kk, 0, 1) * 255 + 0.5).astype('u1'),
        ao=(np.clip(ao, 0, 1) * 255 + 0.5).astype('u1'),
        id=(np.clip(e, 0, 1) * 255 + 0.5).astype('u1'),
    )
    L = unit(np.array([-0.55, 0.55, 0.5]))
    nn = kk * 2 - 1
    l = np.clip(nn @ L, 0, 1)[..., None]
    im = (c**2.2) * (l * 1.5 + 0.35) * (0.25 + 0.9 * ao[..., None])
    im = np.clip(im, 0, 1) ** (1 / 2.2)
    im = np.where(solid[..., None], im, 0.15)
    cv2.imwrite(OUT + 'wood_' + name + '.jpg', (im[..., ::-1] * 255).astype('u1'), [1, 90])
    print(name, 'covered', solid.mean(), flush=True)


if __name__ == "__main__":
    kinds = [k for k in ('fir', 'asp', 'pin') if k in sys.argv] or ['fir', 'asp', 'pin']
    if "fir" in kinds:
        ms = [
            mesh_of(t)
            for t in (
                spruce(5, SP),
                spruce(23, SP2, 0.74),
                spruce(31, SP, 1.05, 0.18),
                spruce(44, FR, 0.62),
                spruce(52, SP2, 0.88, 0.1),
                spruce(61, FR, 0.80),
            )
        ]
        o = scene(ms, 0.275, 3, (0.72, 1.12))
        finish('fir', *picture(ms, o))
    if "asp" in kinds:
        ms = [
            mesh_of(t)
            for t in (
                aspen(3, G1, dens=1.1),
                aspen(17, G2, 0.95, 0.40, 1.05),
                aspen(29, G3, 1.08, 0.34, 1.1),
                aspen(41, G1, 1.1, 0.38, 1.05),
                aspen(55, G4, 1.0, 0.36, 1.05),
                aspen(67, G2, 1.12, 0.33, 1.1),
            )
        ]
        o = scene(ms, 0.300, 9, (0.70, 1.02))
        finish('asp', *picture(ms, o))
    if "pin" in kinds:  # round desert trees: junipers, pinyons, small pines
        J = [0x4A6038, 0x6C8049, 0x3C4F30]
        ms = [
            mesh_of(t)
            for t in (
                broad(9, J, 'juniper'),
                broad(14, J, 'juniper'),
                broad(40, [0x3F5A36, 0x5F7A46, 0x33492C], 'juniper'),
                pine(7, [0x3A5A2C, 0x7F9A50], 0.30),
                pine(19, [0x3A5A2C, 0x88A251], 0.26),
            )
        ]
        o = scene(ms, 0.44, 5, (0.55, 0.85))
        finish('pin', *picture(ms, o))
