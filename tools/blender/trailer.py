import sys
from cabin import *

random.seed(5)
std_mats()
mat('skin', 0xC9CED3, 0.82, 1)
mat('tint', 0x11181C, 1)
mat('seam', 0x6D7378, 0.4, 1)
L, W, Z0, H, cz = 6.4, 1.20, 0.50, 1.08, 1.58


def at(y, a, e=0):
    t = max(0, (abs(y) - (L / 2 - 1.15)) / 1.15)
    k = max(0.0, 1 - min(1, t) ** 2.35) ** (1 / 2.1)
    c, s = cos(a), sin(a)
    p = 2 / 3.6
    kz = k if s > 0 else lerp(1, k, 0.75)
    return Vector(((W * k + e) * math.copysign(abs(c) ** p, c), y, cz + (H * kz + e) * math.copysign(abs(s) ** p, s)))


bm = bmesh.new()
N, S = 34, 44
R = []
for i in range(N + 1):
    q = i / N * 2 - 1
    y = math.copysign(abs(q) ** 0.80, q) * L / 2 * 0.9995
    R.append([bm.verts.new(at(y, j / S * 2 * pi)) for j in range(S)])
for i in range(N):
    for j in range(S):
        bm.faces.new((R[i][j], R[i + 1][j], R[i + 1][(j + 1) % S], R[i][(j + 1) % S]))
bm.faces.new(R[0])
bm.faces.new(R[-1][::-1])
from mathutils.bvhtree import BVHTree

TR = BVHTree.FromBMesh(bm)
make(bm, 'skin', 'skin')


def hit(x, z, s):
    p = TR.ray_cast(Vector((x, s * 9, z)), Vector((0, -s, 0)))[0]
    return p if p else Vector((x, 0, z))


for y in (-2.05, -1.05, -0.05, 0.95, 1.95):
    p = [at(y, j / 40 * 2 * pi, 0.002) for j in range(41)]
    sweep(
        [tuple(q) for q in p],
        [(-0.010, 0), (0.010, 0), (0.010, 0.004), (-0.010, 0.004)],
        'seam',
        frame=lambda i: (Vector((0, 1, 0)), (p[i] - Vector((0, y, cz))).normalized()),
    )


def pane(x, y0, y1, z0, z1, r=0.10):
    s = 1 if x > 0 else -1
    f = lambda y, z: (
        s * (at(y, math.asin(max(-1, min(1, math.copysign(abs((z - cz) / H) ** 1.8, z - cz)))))[0] + 0.004),
        y,
        z,
    )
    slab(
        rounded([(y0, z0), (y1, z0), (y1, z1), (y0, z1)], r),
        lambda y, z: tuple(Vector(f(y, z)) + Vector((s * 0.012, 0, 0))),
        (-s, 0, 0),
        0.03,
        0.010,
        2,
        'seam',
        [
            rounded(
                [(y0 + 0.05, z0 + 0.05), (y1 - 0.05, z0 + 0.05), (y1 - 0.05, z1 - 0.05), (y0 + 0.05, z1 - 0.05)],
                r * 0.7,
            )
        ],
        0.3,
    )
    slab(
        rounded(
            [(y0 + 0.04, z0 + 0.04), (y1 - 0.04, z0 + 0.04), (y1 - 0.04, z1 - 0.04), (y0 + 0.04, z1 - 0.04)], r * 0.7
        ),
        lambda y, z: tuple(Vector(f(y, z)) + Vector((s * 0.004, 0, 0))),
        (-s, 0, 0),
        0.02,
        0.002,
        1,
        'tint',
        cut=0.4,
    )


for x in (1, -1):
    pane(x, -1.90, -1.15, 1.55, 2.12)
    pane(x, 1.05, 1.85, 1.55, 2.12)
pane(-1, -0.60, 0.45, 1.55, 2.12)
pane(1, 0.12, 0.62, 1.72, 2.12)
slab(
    rounded([(0.02, 0.66), (0.74, 0.66), (0.74, 2.26), (0.02, 2.26)], 0.12),
    lambda y, z: (at(y, math.asin(math.copysign(min(1, abs((z - cz) / H)) ** 1.8, z - cz)))[0] + 0.010, y, z),
    (-1, 0, 0),
    0.02,
    0.006,
    2,
    'skin',
    cut=0.2,
)
rbox(0.03, 0.05, 0.14, 1.225, 0.10, 1.40, 0.01, 2, 'chrome')
rbox(0.34, 0.50, 0.03, 1.30, 0.38, 0.46, 0.01, 1, 'steel')
for s in (1, -1):
    for x0, x1 in ((-0.78, -0.29), (-0.25, 0.25), (0.29, 0.78)):
        slab(
            rounded([(x0, 1.55), (x1, 1.55), (x1, 2.04), (x0, 2.04)], 0.07),
            lambda x, z: tuple(hit(x, z, s) + Vector((0, s * 0.012, 0))),
            (0, -s, 0),
            0.05,
            0.008,
            2,
            'seam',
            cut=0.12,
        )
        slab(
            rounded([(x0 + 0.03, 1.58), (x1 - 0.03, 1.58), (x1 - 0.03, 2.01), (x0 + 0.03, 2.01)], 0.05),
            lambda x, z: tuple(hit(x, z, s) + Vector((0, s * 0.017, 0))),
            (0, -s, 0),
            0.02,
            0.003,
            1,
            'tint',
            cut=0.12,
        )
cyl(0.075, 3.0, 'Y', 1.20, -0.55, 2.30, 0.01, 14, 'cream')
rbox(0.80, 0.95, 0.20, 0, -0.60, 2.70, 0.07, 3, 'white')
rbox(0.40, 0.40, 0.12, 0, 1.30, 2.68, 0.04, 2, 'white')
rbox(1.9, 4.4, 0.16, 0, 0, 0.46, 0.03, 1, 'dark')
[
    tube([(s * 0.55, L / 2 - 0.5, 0.46), (s * 0.30, L / 2 + 0.5, 0.46), (0, L / 2 + 1.05, 0.46)], 0.05, 'black', 6)
    for s in (-1, 1)
]
rbox(0.10, 0.30, 0.12, 0, L / 2 + 1.10, 0.48, 0.02, 1, 'black')
cyl(0.03, 0.5, 'Z', 0, L / 2 + 0.85, 0.40, 0.005, 8, 'steel')
for s in (-1, 1):
    lathe(
        [(-0.26, 0), (-0.25, 0.10), (-0.20, 0.145), (0.20, 0.145), (0.25, 0.10), (0.26, 0)],
        16,
        'white',
        'Z',
        s * 0.17,
        L / 2 + 0.38,
        0.78,
    )
rbox(0.62, 0.36, 0.10, 0, L / 2 + 0.38, 0.52, 0.02, 1, 'black')
for s in (-1, 1):
    p = hit(s * 0.72, 0.98, -1)
    o = lathe([(-0.04, 0.085), (0.012, 0.085), (0.030, 0.076), (0.042, 0.045), (0.046, 0)], 18, 'tail', 'Y', 0, 0, 0)
    o.data.transform(Matrix.Translation(p) @ Matrix.Rotation(pi, 4, 'Z'))
    o = lathe([(-0.03, 0.055), (0.010, 0.055), (0.024, 0.045), (0.030, 0)], 14, 'amber', 'Y', 0, 0, 0)
    o.data.transform(Matrix.Translation(hit(s * 0.72, 0.80, -1)) @ Matrix.Rotation(pi, 4, 'Z'))
bumper(-L / 2 + 0.16, 0.50, -1, 1.7, 'chrome', 0.06, 0.04, 0.14, 0.6, 0.02)
roadwheel(0.36, 0.22)
for y in (-0.50, -1.30):
    for s in (-1, 1):
        place('wheel', 'body', Matrix.Translation((s * 1.05, y, 0.36)) @ Matrix.Rotation(0 if s > 0 else pi, 4, 'Z'))
for s in (-1, 1):
    slab(
        rounded([(-1.78, 0.40), (-1.78, 0.62), (-1.60, 0.84), (-0.20, 0.84), (-0.02, 0.62), (-0.02, 0.40)], 0.05),
        lambda y, z: (s * 1.21, y, z),
        (-s, 0, 0),
        0.05,
        0.008,
        2,
        'skin',
        [arc(-1.30, 0.36, 0.40, -0.02, pi + 0.02, 12), arc(-0.50, 0.36, 0.40, -0.02, pi + 0.02, 12)] if False else (),
        0.3,
    )
for o in [o for o in PARTS if o['g'] == 'wheel']:
    PARTS.remove(o)
    bpy.data.objects.remove(o)
if __name__ == '__main__':
    main(
        'trailer',
        0,
        0,
        0.36,
        {'name': 'trailer'},
        [((5.4, 7.6, 2.4), (0, 0.2, 1.3), 42), ((-5.4, -7.6, 3.4), (0, 0, 1.3), 42)],
    )
