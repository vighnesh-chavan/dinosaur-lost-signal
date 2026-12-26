"""The skeleton every dinosaur shares, skin weights for it, and small mesh helpers. Import only; builds nothing."""
from lib import *
from mathutils import Matrix, Euler
from mathutils.kdtree import KDTree

V = lambda *a: np.array(a, float)

# ---------------------------------------------------------------- skeleton (exact, from CONTRACT.md)
BONES = [('hips', (0, .10, .86), (0, -.12, .94), None), ('chest', (0, -.12, .94), (0, -.36, 1.10), 'hips'),
         ('neck', (0, -.36, 1.10), (0, -.48, 1.36), 'chest'), ('head', (0, -.48, 1.36), (0, -.95, 1.46), 'neck'),
         ('jaw', (0, -.55, 1.36), (0, -.90, 1.34), 'head'), ('tail1', (0, .10, .86), (0, .45, .86), 'hips'),
         ('tail2', (0, .45, .86), (0, .80, .90), 'tail1'), ('tail3', (0, .80, .90), (0, 1.12, .98), 'tail2'),
         ('tail4', (0, 1.12, .98), (0, 1.42, 1.08), 'tail3')]
for side, sx in (('L', 1), ('R', -1)):
    j = lambda x, y, z: (x * sx, y, z)
    BONES += [('thigh' + side, j(.19, .08, .80), j(.22, -.14, .50), 'hips'), ('shin' + side, j(.22, -.14, .50), j(.22, .14, .25), 'thigh' + side),
              ('foot' + side, j(.22, .14, .25), j(.22, -.02, .07), 'shin' + side), ('toes' + side, j(.22, -.02, .07), j(.22, -.26, .05), 'foot' + side),
              ('arm' + side, j(.20, -.36, 1.02), j(.26, -.44, .86), 'chest'), ('hand' + side, j(.26, -.44, .86), j(.23, -.60, .82), 'arm' + side)]
BONE = {b[0]: b for b in BONES}
NAMES = [b[0] for b in BONES]

# radius of the flesh around each bone, used for analytic skin weights
RAD = dict(hips=.30, chest=.27, neck=.19, head=.24, jaw=.0, tail1=.22, tail2=.16, tail3=.11, tail4=.06,
           thigh=.17, shin=.09, foot=.065, toes=.075, arm=.075, hand=.06)


def make_rig():
    arm = bpy.data.armatures.new('piprig'); rig = bpy.data.objects.new('piprig', arm)
    bpy.context.scene.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for n, h, t, p in BONES:
        e = arm.edit_bones.new(n); e.head, e.tail = h, t
        if p: e.parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def seg_dist(P, a, b):
    a, b = V(*a), V(*b); ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - a - t[:, None] * ab, axis=-1)


def weights(o, jaw_share):
    """jaw_share(y, z): how much of the skin there follows the jaw"""
    me = o.data; n = len(me.vertices)
    P = np.array([v.co for v in me.vertices]); x, y, z = P.T
    D = np.empty((n, len(NAMES)))
    for i, b in enumerate(NAMES):
        D[:, i] = seg_dist(P, BONE[b][1], BONE[b][2]) - RAD[b.rstrip('LR') if b[-1] in 'LR' else b]

    def mask():
        M = np.ones((n, len(NAMES)))
        for i, b in enumerate(NAMES):
            if b[-1] in 'LR':
                sx = 1 if b[-1] == 'L' else -1
                M[:, i] *= smooth(.02, .10, x * sx)
                k = b[:-1]
                if k == 'thigh': M[:, i] *= smooth(.98, .84, z) * smooth(.36, .22, y)
                if k == 'shin': M[:, i] *= smooth(.70, .56, z)
                if k in ('foot', 'toes'): M[:, i] *= smooth(.42, .30, z)
                if k == 'arm': M[:, i] *= smooth(.17, .25, x * sx) * smooth(.70, .78, z) * smooth(1.16, 1.06, z)
                if k == 'hand': M[:, i] *= smooth(.19, .23, x * sx) * smooth(.70, .76, z) * smooth(.98, .90, z) * smooth(-.44, -.50, y)
            if b.startswith('tail'): M[:, i] *= smooth(-.02, .16, y)
            if b == 'jaw': M[:, i] = 0
        return M

    d = D + (mask() < 1e-3) * 10                 # soft masks fade weight, they must not hand it to a far bone
    W = np.exp(-(d - d.min(1, keepdims=True)) / .035) * mask()
    W /= W.sum(1, keepdims=True)
    # relax over the surface so joints bend as smooth curves
    E = np.array([e.vertices[:] for e in me.edges]); deg = np.bincount(E.ravel(), minlength=n)[:, None]
    for _ in range(10):
        A = np.zeros_like(W); np.add.at(A, E[:, 0], W[E[:, 1]]); np.add.at(A, E[:, 1], W[E[:, 0]])
        W = .4 * W + .6 * A / np.maximum(deg, 1)
    W *= mask() > 0
    # the head is one rigid piece; only the lower jaw moves with the jaw bone
    hd = smooth(1.30, 1.40, z) * smooth(-.56, -.66, y)
    hd = np.maximum(hd, smooth(1.22, 1.30, z) * smooth(-.66, -.76, y))
    W *= (1 - hd)[:, None]; W[:, NAMES.index('head')] += hd
    j = jaw_share(y, z)
    W *= (1 - j)[:, None]; W[:, NAMES.index('jaw')] += j
    for side, sx in (('L', 1), ('R', -1)):
        for b, t in (('toes', smooth(-.06, -.13, y) * smooth(.20, .12, z)),
                     ('hand', smooth(-.54, -.59, y) * smooth(.70, .74, z) * smooth(.95, .90, z))):
            t = t * (x * sx > .12)
            W *= (1 - t)[:, None]; W[:, NAMES.index(b + side)] += t
    low = np.argsort(W, 1)[:, :-4]; np.put_along_axis(W, low, 0, 1)
    W[W < .01] = 0; W /= W.sum(1, keepdims=True)
    return [{NAMES[i]: float(W[v, i]) for i in np.nonzero(W[v])[0]} for v in range(n)]


def set_weights(o, per_vertex):
    for i, w in enumerate(per_vertex):
        for b, v in w.items():
            (o.vertex_groups.get(b) or o.vertex_groups.new(name=b)).add([i], v, 'REPLACE')



def sphere(name, c, axes, colour, seg=16, rings=10):
    """Ellipsoid; axes is a 3x3 whose columns are the scaled local axes."""
    v, f = [(0, 0, 1)], []
    for i in range(1, rings):
        a = math.pi * i / rings
        v += [(math.sin(a) * math.cos(2 * math.pi * k / seg), math.sin(a) * math.sin(2 * math.pi * k / seg), math.cos(a)) for k in range(seg)]
    v.append((0, 0, -1)); last = len(v) - 1
    for k in range(seg):
        k2 = (k + 1) % seg; f.append((0, 1 + k, 1 + k2)); f.append((last, 1 + (rings - 2) * seg + k2, 1 + (rings - 2) * seg + k))
        for i in range(rings - 2):
            a = 1 + i * seg; f.append((a + k, a + seg + k, a + seg + k2, a + k2))
    return make(name, np.array(v) @ np.asarray(axes).T + c, f, colour)


def tube(name, pts, radii, colour, seg=8, flat_axis=None, closed=False):
    """Tube along points. radii: number or list of (side, up); flat_axis(i) gives the 'up' direction."""
    pts = [Vector(p) for p in pts]; n = len(pts); v, f = [], []
    radii = radii if isinstance(radii, list) else [radii] * n
    for i, p in enumerate(pts):
        t = (pts[(i + 1) % n if closed else min(i + 1, n - 1)] - pts[(i - 1) % n if closed else max(i - 1, 0)]).normalized()
        up = Vector(flat_axis(i)) if flat_axis else (Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((0, 1, 0)))
        a = t.cross(up).normalized(); b = a.cross(t).normalized()
        r = radii[i] if isinstance(radii[i], tuple) else (radii[i], radii[i])
        v += [p + a * math.cos(2 * math.pi * k / seg) * r[0] + b * math.sin(2 * math.pi * k / seg) * r[1] for k in range(seg)]
    for i in range(n if closed else n - 1):
        for k in range(seg):
            a, b = i * seg, (i + 1) % n * seg; f.append((a + k, a + (k + 1) % seg, b + (k + 1) % seg, b + k))
    if not closed:
        f += [tuple(range(seg))[::-1], tuple(range((n - 1) * seg, n * seg))]
    return make(name, v, f, colour)


def soft_box(name, c, half, round, colour, rot=(0, 0, 0), h=.012, tris=500):
    f = Field(tuple(-np.array(half) - .03), tuple(np.array(half) + .03), h)
    f.box((0, 0, 0), half, round, .001)
    o = f.mesh(name, colour, tris)
    o.data.transform(Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4()); o.data.update()
    return o
