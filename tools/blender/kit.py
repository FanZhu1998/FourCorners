"""A small kit for building hard things (cars, buildings) out of real panels with round edges, in Blender's engine."""

import bpy, bmesh, math, random, struct, json, os
from math import pi, sin, cos, sqrt, radians
from mathutils import Vector, Matrix, noise, geometry
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
MODELS, TEX, OUT = (
    ROOT + '/models/',
    ROOT + '/tex/',
    ROOT + '/tools/out/',
)  # the game's models and pictures; everything that is only needed on the way
os.makedirs(OUT, exist_ok=True)
SC = bpy.context.scene
DET = float(os.environ.get('DET', '.7'))  # how finely everything is cut up
sg = lambda n, lo=1: max(lo, round(n * DET))
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)

# name: colour (sRGB hex), shine 0..1, metal 0..1, glow kind (0 none, 1 tail, 2 head, 3 turn, 4 lamp)
MATS = {}


def mat(name, col, shine=0.1, metal=0, glow=0):
    MATS[name] = dict(col=col, shine=shine, metal=metal, glow=glow, id=len(MATS))


def bmat(name):
    m = bpy.data.materials.get(name)
    if not m:
        d = MATS[name]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        h = d['col']
        c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
        c = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*c, 1)
        b.inputs['Roughness'].default_value = max(0.08, 0.75 - 0.7 * d['shine'])
        b.inputs['Metallic'].default_value = d['metal']
        if name.startswith('glass'):
            b.inputs['Transmission Weight'].default_value = 0.9
            b.inputs['Roughness'].default_value = 0.02
        if d['glow']:
            b.inputs['Emission Color'].default_value = (*c, 1)
            b.inputs['Emission Strength'].default_value = 0.6
    return m


lerp = lambda a, b, t: a + (b - a) * t


def ss(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def curve(pts):
    """straight lines through (x, y) points"""

    def f(x):
        if x <= pts[0][0]:
            return pts[0][1]
        for (a, b), (c, d) in zip(pts, pts[1:]):
            if x <= c:
                return lerp(b, d, (x - a) / (c - a))
        return pts[-1][1]

    return f


PARTS = []


def make(bm, name, m, group='body', fix=True):
    if fix:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    SC.collection.objects.link(ob)
    me.materials.append(bmat(m))
    ob['g'] = group
    PARTS.append(ob)
    return ob


def regroup(n, g):
    """everything made since n goes into another group, except glass"""
    for o in PARTS[n:]:
        if o['g'] == 'body':
            o['g'] = g


def bake(ob):
    """apply modifiers and transforms"""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    me.transform(ob.matrix_world)
    ob.modifiers.clear()
    old = ob.data
    ob.data = me
    ob.matrix_world = Matrix()
    return ob


def mirror(ob, axis=0):
    me = ob.data.copy()
    s = [1, 1, 1]
    s[axis] = -1
    me.transform(ob.matrix_world)
    me.transform(Matrix.Diagonal((*s, 1)))
    me.flip_normals()
    o = bpy.data.objects.new(ob.name + '.m', me)
    SC.collection.objects.link(o)
    o['g'] = ob['g']
    PARTS.append(o)
    return o


# ---------- outlines ----------
def area(p):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) / 2


def ccw(p):
    return p if area(p) > 0 else p[::-1]


def rounded(p, r, seg=4):
    """replace corners with arcs; r may be one number or one per corner"""
    o = []
    n = len(p)
    R = r if isinstance(r, (list, tuple)) else [r] * n
    for i in range(n):
        a, b, c = Vector(p[i - 1]), Vector(p[i]), Vector(p[(i + 1) % n])
        u, v = (a - b), (c - b)
        lu, lv = u.length, v.length
        u.normalize()
        v.normalize()
        ang = u.angle(v, pi)
        if R[i] <= 1e-6 or ang > pi - 0.06:
            o.append(tuple(b))
            continue
        d = min(R[i] / math.tan(ang / 2), lu * 0.49, lv * 0.49)
        q = d * math.tan(ang / 2)
        mid = (u + v).normalized() * (q / sin(ang / 2))
        ctr = b + mid
        s, e = b + u * d - ctr, b + v * d - ctr
        a0 = math.atan2(s.y, s.x)
        da = math.atan2(e.y, e.x) - a0
        da = (da + pi) % (2 * pi) - pi
        for k in range(seg + 1):
            t = a0 + da * k / seg
            o.append((ctr.x + cos(t) * q, ctr.y + sin(t) * q))
    return o


def arc(cx, cy, r, a0, a1, n):
    return [(cx + r * cos(lerp(a0, a1, i / n)), cy + r * sin(lerp(a0, a1, i / n))) for i in range(n + 1)]


def inset(p, d):
    """move a loop into the material, which lies on its left"""
    o = []
    n = len(p)
    for i in range(n):
        a, b, c = Vector(p[i - 1]), Vector(p[i]), Vector(p[(i + 1) % n])
        u, v = (b - a), (c - b)
        if u.length < 1e-7:
            u = v.copy()
        if v.length < 1e-7:
            v = u.copy()
        u.normalize()
        v.normalize()
        n1, n2 = Vector((-u.y, u.x)), Vector((-v.y, v.x))
        m = n1 + n2
        if m.length < 1e-5:
            o.append(tuple(b + n1 * d))
            continue
        m.normalize()
        k = d / max(0.35, m.dot(n1))
        o.append(tuple(b + m * k))
    return o


def slab(
    outline,
    f,
    inward,
    t=0.03,
    bev=0.008,
    seg=3,
    m='paint',
    holes=(),
    cut=0.14,
    group='body',
    name='slab',
    back=False,
    cuts=((), ()),
):
    """a panel: an outline (with holes) on the surface f(u, v), t thick, with a round edge"""
    seg = sg(seg)
    cut = cut / DET if cut else 0
    outer = ccw(list(outline))
    H = [ccw(list(h))[::-1] for h in holes]
    loops = [outer] + H
    bm = bmesh.new()
    rings = [(bev * (1 - sin(k / seg * pi / 2)), bev * (1 - cos(k / seg * pi / 2))) for k in range(seg + 1)] + [(0, t)]
    tops = []
    for L in loops:
        prev = None
        for d, z in rings:
            q = inset(L, d) if d > 1e-9 else L
            vs = [bm.verts.new((x, y, -z)) for x, y in q]
            if prev:
                for i in range(len(vs)):
                    j = (i + 1) % len(vs)
                    bm.faces.new((prev[i], vs[i], vs[j], prev[j]))
            else:
                tops.append(vs)
            prev = vs
        if back:
            last = prev
    flat = [v for L in tops for v in L]
    tri = geometry.tessellate_polygon([[v.co.copy() for v in L] for L in tops])
    fs = []
    for a, b, c in tri:
        try:
            fs.append(bm.faces.new((flat[a], flat[b], flat[c])))
        except ValueError:
            pass
    es = list({e for q in fs for e in q.edges if len(e.link_faces) == 2 and all(l in fs for l in e.link_faces)})
    bmesh.ops.dissolve_limit(bm, angle_limit=0.01, verts=[], edges=es)
    us = [p[0] for p in outer]
    vsx = [p[1] for p in outer]
    for ax, lo, hi, extra in ((0, min(us), max(us), cuts[0]), (1, min(vsx), max(vsx), cuts[1])):
        n = max(1, round((hi - lo) / cut)) if cut else 1
        L = sorted(set([lerp(lo, hi, i / n) for i in range(1, n)] if cut else []) | set(extra))
        for c in L:
            if lo + 1e-3 < c < hi - 1e-3:
                no = (1, 0, 0) if ax == 0 else (0, 1, 0)
                co = (c, 0, 0) if ax == 0 else (0, c, 0)
                bmesh.ops.bisect_plane(
                    bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, dist=1e-5
                )
    inw = inward if callable(inward) else (lambda u, v: Vector(inward))
    for v in bm.verts:
        u_, v_, z = v.co
        v.co = Vector(f(u_, v_)) + inw(u_, v_) * (-z)
    # face outward
    c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
    bm.normal_update()
    s = sum(q.normal.dot(inw(0, 0)) * q.calc_area() for q in bm.faces if abs(q.normal.dot(inw(0, 0))) > 0.5)
    if s > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return make(bm, name, m, group, fix=False)


def rbox(sx, sy, sz, x=0, y=0, z=0, bev=0.02, seg=3, m='black', rot=(0, 0, 0), group='body', cut=0, taper=None):
    seg = sg(seg, 0 if seg == 0 else 1)
    cut = cut / DET if cut else 0
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, verts=bm.verts, vec=(sx, sy, sz))
    if taper:
        for v in bm.verts:
            if v.co.z > 0:
                v.co.x *= taper[0]
                v.co.y *= taper[1]
    if cut:
        for ax, s in enumerate((sx, sy, sz)):
            n = round(s / cut)
            for i in range(1, n):
                c = [0, 0, 0]
                c[ax] = -s / 2 + s * i / n
                no = [0, 0, 0]
                no[ax] = 1
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=c, plane_no=no)
    es = [e for e in bm.edges if e.calc_face_angle(0) > 0.5]
    b = min(bev, min(sx, sy, sz) * 0.49)
    if b > 0 and seg > 0:
        bmesh.ops.bevel(bm, geom=es, offset=b, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    ob = make(bm, 'box', m, group)
    ob.matrix_world = (
        Matrix.Translation((x, y, z))
        @ Matrix.Rotation(rot[2], 4, 'Z')
        @ Matrix.Rotation(rot[1], 4, 'Y')
        @ Matrix.Rotation(rot[0], 4, 'X')
    )
    return bake(ob)


def lathe(prof, seg=32, m='black', axis='X', x=0, y=0, z=0, group='body', close=False, phase=0):
    """turn a profile of (along, radius) points around an axis"""
    seg = max(6, round(seg * (0.35 + 0.65 * DET))) if seg > 8 else seg
    bm = bmesh.new()
    R = []
    for i in range(seg):
        a = i / seg * 2 * pi + phase
        R.append([bm.verts.new((p[0], p[1] * cos(a), p[1] * sin(a))) for p in prof])
    for i in range(seg):
        A, B = R[i], R[(i + 1) % seg]
        for j in range(len(prof) - 1):
            bm.faces.new((A[j], A[j + 1], B[j + 1], B[j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
    ob = make(bm, 'lathe', m, group)
    ob.matrix_world = (
        Matrix.Translation((x, y, z))
        @ {'X': Matrix(), 'Y': Matrix.Rotation(pi / 2, 4, 'Z'), 'Z': Matrix.Rotation(-pi / 2, 4, 'Y')}[axis]
    )
    return bake(ob)


def cyl(r, h, axis='X', x=0, y=0, z=0, bev=0.004, seg=20, m='black', group='body', r2=None):
    r2 = r if r2 is None else r2
    b = min(bev, h * 0.45, r * 0.45)
    return lathe(
        (
            [
                (-h / 2, 0),
                (-h / 2, r - b),
                (-h / 2 + b * 0.3, r - b * 0.3),
                (-h / 2 + b, r),
                (h / 2 - b, r2),
                (h / 2 - b * 0.3, r2 - b * 0.3),
                (h / 2, r2 - b),
                (h / 2, 0),
            ]
            if b > 0
            else [(-h / 2, 0), (-h / 2, r), (h / 2, r2), (h / 2, 0)]
        ),
        seg,
        m,
        axis,
        x,
        y,
        z,
        group,
    )


def tube(pts, r, m='black', n=8, group='body', res=6, cyclic=False, smooth=True, cap=True):
    cu = bpy.data.curves.new('t', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = max(0, round(((n - 4) // 2) * DET))
    cu.resolution_u = max(2, round(res * DET * 0.7))
    cu.use_fill_caps = cap
    s = cu.splines.new('NURBS' if smooth else 'POLY')
    s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts):
        p.co = (*q, 1)
    if smooth:
        s.use_endpoint_u = not cyclic
        s.order_u = 3
    s.use_cyclic_u = cyclic
    ob = bpy.data.objects.new('t', cu)
    SC.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    o = bpy.data.objects.new('tube', me)
    SC.collection.objects.link(o)
    me.materials.clear()
    me.materials.append(bmat(m))
    o['g'] = group
    PARTS.append(o)
    return o


def sweep(path, prof, m='black', group='body', frame=None, closed_prof=True):
    """sweep a small outline (a, b) along points; frame(i) gives the two directions of the outline"""
    bm = bmesh.new()
    R = []
    for i, p in enumerate(path):
        A, B = frame(i)
        R.append([bm.verts.new(Vector(p) + A * a + B * b) for a, b in prof])
    n = len(prof)
    for i in range(len(path) - 1):
        for j in range(n if closed_prof else n - 1):
            k = (j + 1) % n
            bm.faces.new((R[i][j], R[i][k], R[i + 1][k], R[i + 1][j]))
    if closed_prof:
        bm.faces.new(R[0])
        bm.faces.new(R[-1][::-1])
    return make(bm, 'sweep', m, group)


def soft(sx, sy, sz, x, y, z, m, rot=0, lvl=3, puff=0.35, wr=0.006, seed=1, group='body', wf=9):
    """cloth: a cushion with folds"""
    lvl = lvl if DET > 0.6 else lvl - 1
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=2**lvl - 1, use_grid_fill=True)
    for v in bm.verts:
        p = v.co * 2
        q = Vector((p.x, p.y, p.z))
        n = (abs(q.x) ** 4 + abs(q.y) ** 4 + abs(q.z) ** 4) ** 0.25
        r = q / max(n, 1e-6) * max(abs(q.x), abs(q.y), abs(q.z))
        c = lerp(q, r, 0.8) if False else q.lerp(r, 0.85)
        c = Vector((c.x * sx / 2, c.y * sy / 2, c.z * sz / 2))
        w = noise.noise(c * wf + Vector((seed * 7.1, 0, 0))) + 0.5 * noise.noise(
            c * wf * 2.3 + Vector((0, seed * 3.3, 0))
        )
        v.co = c * (1 + 0 * w) + c.normalized() * w * wr
    ob = make(bm, 'soft', m, group)
    ob.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z')
    return bake(ob)


# ---------- finish: one mesh per group with smooth normals and baked shade ----------
def finish(groups, sharp=38, ao=True, dist=0.55, samples=48, no_occ=('glass',), ground=True, split=0.0):
    out = {}
    objs = {}
    by = {g: [o for o in PARTS if o['g'] == g] for g in groups}
    for g in groups:
        L = by[g]
        if not L:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in L:
            o.select_set(True)
        bpy.context.view_layer.objects.active = L[0]
        if len(L) > 1:
            bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        me = o.data
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bm.to_mesh(me)
        bm.free()
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=radians(sharp))
        w = o.modifiers.new('w', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
        w.weight = 60
        w.mode = 'FACE_AREA_WITH_ANGLE'
        bpy.ops.object.modifier_apply(modifier='w')
        objs[g] = o
    PARTS[:] = list(objs.values())
    if ao:
        SC.render.engine = 'CYCLES'
        SC.cycles.device = 'CPU'
        SC.cycles.samples = samples
        SC.world = SC.world or bpy.data.worlds.new('w')
        SC.world.light_settings.distance = dist
        if ground:
            bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, -0.002))
            gp = bpy.context.object
        for g, o in objs.items():
            for k, q in objs.items():
                q.hide_render = (k != g and k in no_occ) or (k.startswith('_') and k != g)
            me = o.data
            a = me.color_attributes.new('ao', 'FLOAT_COLOR', 'CORNER')
            me.color_attributes.active_color = a
            bpy.ops.object.select_all(action='DESELECT')
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            SC.render.bake.target = 'VERTEX_COLORS'
            if g in no_occ:
                for d in a.data:
                    d.color = (1, 1, 1, 1)
            else:
                bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        if ground:
            bpy.data.objects.remove(gp)
        for q in objs.values():
            q.hide_render = False
    return objs


def export(path, objs, extra=None, quant=None):
    """a text file the page can read anywhere: a header, then points and triangles packed small and written as base64. Axes in the game: x right, y up, z back"""
    import base64

    head = {
        **(extra or {}),
        'mats': {k: [v['col'], v['shine'], v['metal'], v['glow']] for k, v in MATS.items()},
        'groups': {},
    }
    blob = bytearray()
    zz = lambda d: np.where(d >= 0, d * 2, -d * 2 - 1).astype('i8')

    def varint(a):
        out = np.zeros((len(a), 3), 'u1')
        a = a.astype('i8')
        out[:, 0] = (a & 127) | np.where(a > 127, 128, 0)
        out[:, 1] = ((a >> 7) & 127) | np.where(a > 16383, 128, 0)
        out[:, 2] = (a >> 14) & 127
        n = 1 + (a > 127) + (a > 16383)
        return out[np.arange(3)[None, :] < n[:, None]].tobytes()

    for g, o in objs.items():
        me = o.data
        me.calc_loop_triangles()
        nl = len(me.loops)
        co = np.empty(len(me.vertices) * 3, 'f4')
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        li = np.empty(nl, 'i4')
        me.loops.foreach_get('vertex_index', li)
        nn = np.empty(nl * 3, 'f4')
        me.corner_normals.foreach_get('vector', nn)
        nn = nn.reshape(-1, 3)
        nt = len(me.loop_triangles)
        tl = np.empty(nt * 3, 'i4')
        me.loop_triangles.foreach_get('loops', tl)
        tm = np.empty(nt, 'i4')
        me.loop_triangles.foreach_get('material_index', tm)
        a = np.ones(nl, 'f4')
        if 'ao' in me.color_attributes:
            c = np.empty(nl * 4, 'f4')
            me.color_attributes['ao'].data.foreach_get('color', c)
            a = c.reshape(-1, 4)[:, 0]
        a2 = None
        if 'sky' in me.color_attributes:
            c = np.empty(nl * 4, 'f4')
            me.color_attributes['sky'].data.foreach_get('color', c)
            a2 = c.reshape(-1, 4)[:, 0][tl]
        ids = np.array([MATS[m.name]['id'] for m in me.materials] or [0])
        P = co[li[tl]]
        N = nn[tl]
        A = a[tl]
        K = np.repeat(ids[tm], 3)
        P = P[:, [0, 2, 1]] * [1, 1, -1]
        N = N[:, [0, 2, 1]] * [1, 1, -1]
        lo, hi = P.min(0), P.max(0)
        s = float(max(hi - lo)) or 1
        q = np.round((P - lo) / s * 32767).astype('i4')
        a8 = np.round(np.clip(A, 0, 1) * 255)
        N = N / np.maximum(1e-9, np.abs(N).sum(1, keepdims=True))
        ox, oy = N[:, 0].copy(), N[:, 1].copy()
        neg = N[:, 2] < 0
        sx, sy = np.where(ox >= 0, 1, -1), np.where(oy >= 0, 1, -1)
        ox[neg], oy[neg] = ((1 - np.abs(N[:, 1])) * sx)[neg], ((1 - np.abs(N[:, 0])) * sy)[neg]
        oc = np.round(np.stack([ox, oy], 1) * 2000).astype('i4')
        rec = np.concatenate([q, K[:, None], oc], 1)
        u, inv = np.unique(rec, axis=0, return_inverse=True)
        inv = inv.ravel()
        sh = np.bincount(inv, weights=a8, minlength=len(u)) / np.bincount(inv, minlength=len(u))
        s2 = (
            None
            if a2 is None
            else np.bincount(inv, weights=np.round(np.clip(a2, 0, 1) * 255), minlength=len(u))
            / np.bincount(inv, minlength=len(u))
        )
        # number the points in the order the triangles first use them
        first = np.full(len(u), len(inv))
        np.minimum.at(first, inv, np.arange(len(inv)))
        order = np.argsort(first, kind='stable')
        rank = np.empty(len(u), 'i4')
        rank[order] = np.arange(len(u))
        u = u[order]
        sh = sh[order]
        idx = rank[inv]
        hw = np.maximum.accumulate(np.concatenate([[-1], idx]))[:-1] + 1
        parts = [varint(hw - idx)] + [varint(zz(np.diff(u[:, k], prepend=0))) for k in range(3)]
        m = u[:, 3]
        cut = np.flatnonzero(np.diff(m, prepend=-1))
        runs = np.diff(np.append(cut, len(m)))
        parts += [
            b''.join(bytes([int(m[c])]) + varint(np.array([r])) for c, r in zip(cut, runs)),
            (
                lambda e: np.stack([e[:, 0] & 255, e[:, 1] & 255, (e[:, 0] >> 8) | ((e[:, 1] >> 8) << 4)], 0)
                .astype('u1')
                .tobytes()
            )(u[:, 4:6] + 2048),
            np.round(sh).astype('u1').tobytes(),
        ]
        if s2 is not None:
            parts.append(np.round(s2[order]).astype('u1').tobytes())
        off = []
        for b in parts:
            off.append(len(blob))
            blob += b
        head['groups'][g] = {
            'v': len(u),
            'i': len(idx),
            'lo': [round(float(x), 5) for x in lo],
            's': round(s, 6),
            'o': off,
        }
        print(f'  {g}: {len(u)} points, {len(idx) // 3} triangles')
    head['data'] = base64.b64encode(bytes(blob)).decode()
    open(path, 'w').write(json.dumps(head, separators=(',', ':')))
    print(path, round(os.path.getsize(path) / 1024), 'KB')


def preview(path, views, size=(760, 520), samples=24, sun=(0.5, -0.6, 0.7), bg=(0.55, 0.68, 0.85)):
    SC.render.engine = 'CYCLES'
    SC.cycles.device = 'CPU'
    SC.cycles.samples = samples
    SC.cycles.use_denoising = True
    SC.render.resolution_x, SC.render.resolution_y = size
    SC.render.image_settings.file_format = 'JPEG'
    SC.view_settings.view_transform = 'Standard'
    SC.world = SC.world or bpy.data.worlds.new('w')
    SC.world.use_nodes = True
    SC.world.node_tree.nodes['Background'].inputs[0].default_value = (*bg, 1)
    SC.world.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    if not bpy.data.objects.get('sun'):
        l = bpy.data.lights.new('sun', 'SUN')
        l.energy = 3.4
        l.angle = 0.03
        so = bpy.data.objects.new('sun', l)
        SC.collection.objects.link(so)
        so.rotation_mode = 'QUATERNION'
        so.rotation_quaternion = Vector(sun).to_track_quat('Z', 'Y')
        bpy.ops.mesh.primitive_plane_add(size=60)
        bpy.context.object.data.materials.append(bmat('ground'))
    cam = bpy.data.objects.get('cam') or bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    if cam.name not in SC.collection.objects:
        SC.collection.objects.link(cam)
    SC.camera = cam
    out = []
    for i, (eye, at, fov) in enumerate(views):
        cam.location = eye
        cam.rotation_mode = 'QUATERNION'
        cam.rotation_quaternion = (Vector(at) - Vector(eye)).to_track_quat('-Z', 'Y')
        cam.data.angle = radians(fov)
        f = path.replace('.jpg', f'-{i}.jpg')
        SC.render.filepath = f
        bpy.ops.render.render(write_still=True)
        out.append(f)
    return out


mat('ground', 0x8A7A68, 0.05)
