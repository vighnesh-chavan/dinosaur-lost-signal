"""Pip (skinned, mask-coloured) and the ptero.  blender -b ... --python blender/creatures.py [-- pip|ptero]
With an argument only that creature is built and previewed; the GLB is written only when both are built."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from mathutils import Matrix, Euler
from mathutils.kdtree import KDTree

ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
os.makedirs(os.path.join(ROOT, 'shots', 'creatures'), exist_ok=True)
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


# ---------------------------------------------------------------- body
TAIL = [((0, .08, .87), .26), ((0, .45, .86), .20), ((0, .80, .90), .137), ((0, 1.12, .98), .083), ((0, 1.43, 1.085), .022)]


def body_field():
    f = Field((-.52, -1.14, -.03), (.52, 1.52, 1.86), .019)
    f.ball((0, -.06, .89), (.29, .34, .29), .01)                       # belly
    f.ball((0, -.28, 1.03), (.255, .25, .265), .12)                    # chest
    f.ball((0, .08, .92), (.25, .27, .23), .12)                        # rump
    f.limb((0, -.34, 1.10), (0, -.53, 1.38), .20, .185, .09)           # neck
    for (a, ra), (b, rb) in zip(TAIL, TAIL[1:]):
        f.limb(a, b, ra, rb, .07)
    # head: big dome, broad short snout, cheeks and brows
    f.ball((0, -.62, 1.50), (.285, .27, .255), .07)
    f.ball((0, -.83, 1.455), (.20, .22, .135), .06)
    f.ball((0, -.95, 1.455), (.155, .135, .11), .05)
    f.limb((0, -.62, 1.33), (0, -.90, 1.335), .15, .082, .035)         # lower jaw
    for x in (1, -1):
        f.ball((.175 * x, -.64, 1.41), (.115, .13, .10), .06)          # cheek
        f.ball((.15 * x, -.72, 1.66), (.115, .10, .075), .05)          # brow
        f.ball((.065 * x, -.985, 1.51), .042, .03)                     # nostril bump
        # legs: drumstick thigh, slim shin, chunky foot with three toes
        f.ball((.228 * x, .015, .71), (.17, .225, .245), .045)
        f.limb((.20 * x, .06, .80), (.22 * x, -.13, .52), .175, .105, .05)
        f.limb((.22 * x, -.14, .50), (.22 * x, .14, .25), .11, .068, .04)
        f.limb((.22 * x, .14, .25), (.22 * x, -.02, .09), .07, .075, .03)
        f.ball((.22 * x, -.07, .08), (.11, .13, .075), .035)
        for t in (-1, 0, 1):
            f.limb((.22 * x + .045 * t, -.08, .065), (.22 * x + .10 * t, -.27 + .035 * abs(t), .048), .058, .045, .022)
        # arms, held clear of the chest so they read
        f.limb((.215 * x, -.36, 1.03), (.30 * x, -.43, .88), .09, .062, .022)
        f.limb((.30 * x, -.43, .88), (.255 * x, -.59, .825), .062, .052, .015)
        f.ball((.253 * x, -.615, .82), (.062, .065, .055), .02)
    return f


def body_mask(P, N):
    """R belly, G stripe, B shade."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; nx, ny, nz = N[:, 0], N[:, 1], N[:, 2]
    front = smooth(.22, .62, -.55 * ny - .83 * nz)                      # faces forward / down
    trunk = front * smooth(.25, .15, np.abs(x)) * smooth(.60, .70, z) * smooth(1.40, 1.30, z + .25 * smooth(-.6, -.8, y)) * smooth(.45, .25, y)
    tail = smooth(.02, .45, -nz) * smooth(.15, .4, y)
    jaw = smooth(1.385, 1.355, z) * smooth(-.56, -.68, y) * smooth(1.18, 1.24, z)
    belly = np.clip(np.maximum(np.maximum(trunk, tail), jaw), 0, 1)
    # saddle stripes: wavy bands across the back and down the tail, pointed towards the flanks
    spine = np.interp(y, [-1.0, -.6, -.48, -.3, -.05, .1, .45, .8, 1.12, 1.45], [1.52, 1.52, 1.34, 1.10, .93, .89, .86, .90, .98, 1.085])
    s = y + .45 * np.abs(x) - .12 * (z - spine)
    bands = [(-.335, .048), (-.14, .052), (.07, .058), (.30, .058), (.54, .056), (.77, .050), (.99, .044), (1.19, .038), (1.36, .05)]
    stripe = 0
    for c, w in bands:
        stripe = np.maximum(stripe, smooth(w + .012, w - .012, np.abs(s - c)))
    reach = np.where(y > .35, -.25, .25)                                # how far down the flank they go
    stripe = stripe * smooth(reach - .12, reach + .12, nz + .7 * np.maximum(z - spine, 0) / .25) * smooth(.66, .76, z)
    stripe = stripe * np.maximum(smooth(.25, .45, y), smooth(.03, .15, z - spine) * smooth(.33, .22, np.abs(x)))
    # head: three little crown bars; legs: two bands round the thigh
    for c, w in ((-.56, .028), (-.47, .026)):
        stripe = np.maximum(stripe, smooth(w + .01, w - .01, np.abs(y + .25 * np.abs(x) - c)) * smooth(.55, .8, nz) * smooth(1.6, 1.68, z))
    leg = smooth(.13, .2, np.abs(x)) * smooth(.45, .55, z) * smooth(.92, .84, z) * smooth(.3, .6, nx * np.sign(x))
    for c, w in ((.75, .030),):
        stripe = np.maximum(stripe, leg * smooth(w + .01, w - .01, np.abs(z - c + .35 * (y - .02))))
    return np.c_[belly, stripe * (1 - belly), np.ones(len(P))]


def weights(o):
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
    j = smooth(1.385, 1.345, z) * smooth(-.60, -.73, y) * smooth(1.17, 1.22, z)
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


# ---------------------------------------------------------------- gear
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


def gear(body, bw):
    bm = body.data
    tree = BVHTree.FromPolygons([v.co.copy() for v in bm.vertices], [list(p.vertices) for p in bm.polygons])
    kd = KDTree(len(bm.vertices))
    for i, v in enumerate(bm.vertices): kd.insert(v.co, i)
    kd.balance()
    parts, eye_info = [], []

    def add(o, w):
        """w: bone name, dict, or None = copy from nearest body vertex."""
        if w is None: set_weights(o, [bw[kd.find(v.co)[1]] for v in o.data.vertices])
        else: set_weights(o, [{w: 1.0} if isinstance(w, str) else w] * len(o.data.vertices))
        parts.append(o); return o

    def on(c, d, lift=0.0, start=1.0):
        """Point on the body seen from direction d towards c."""
        c, d = Vector(c), Vector(d).normalized()
        hit = tree.ray_cast(c, d, 3.0)
        p, last = c, c
        while hit[0] is not None:                      # outermost surface along the ray
            last = hit[0]; hit = tree.ray_cast(last + d * 1e-4, d, 3.0)
        return last + d * lift

    def inner(c, d, lift=0.0):
        """First surface leaving the inside point c (ignores arms etc. further out)."""
        d = Vector(d).normalized(); hit = tree.ray_cast(Vector(c), d, 3.0)[0]
        return (hit if hit is not None else Vector(c)) + d * lift

    white, ink, iris = hexc('#fbf7ee'), hexc('#1b1420'), hexc('#c9791d')
    # ---- eyes: big, forward and a little to the side, with a lid ridge and highlights
    for sx in (1, -1):
        d = Vector((.66 * sx, -.73, .17)).normalized()
        p = inner((0, -.64, 1.52), d)
        n = d; u = (Vector((0, 0, 1)) - n * n.z).normalized(); r = u.cross(n).normalized()
        c = p - n * .022
        M = lambda a, b, t: np.array([r * a, u * b, n * t]).T
        first = len(parts)
        add(sphere('sclera', c, M(.098, .112, .066), white, 16, 9), 'head')
        look = (r if r.x * sx < 0 else -r) * .020 + n * .006          # both eyes turned a little inward
        add(sphere('iris', c + n * .046 - u * .006 + look, M(.066, .078, .030), iris, 14, 6), 'head')
        add(sphere('pupil', c + n * .060 - u * .006 + look, M(.048, .060, .022), ink, 12, 6), 'head')
        add(sphere('glint', c + look + n * .079 + u * .024 + r * .016, M(.020, .022, .008), (1, 1, 1), 8, 5), 'head')
        add(sphere('glint2', c + look + n * .079 - u * .032 - r * .016, M(.009, .009, .005), (1, 1, 1), 6, 4), 'head')
        eye_info.append((parts[first:], c.copy(), u.copy(), n.copy()))
        inward = r if r.x * sx < 0 else -r                      # towards the snout
        lid = [c + inward * (.075 * q) + u * (.142 - .020 * q * q + .024 * q) + n * (.030 - .012 * q * q) for q in np.linspace(-1, 1, 8)]
        add(tube('lid', lid, [(.004 + .008 * math.sin(math.pi * i / 7),) * 2 for i in range(8)], hexc('#2c2430'), 5), 'head')
        # ---- friendly smile: a thin line that curls up into the cheek
        ctrl = [(-.995, 1.352, 0), (-.95, 1.350, .5), (-.87, 1.350, .8), (-.79, 1.357, 1), (-.72, 1.372, 1), (-.675, 1.40, 1), (-.655, 1.43, 1)]
        pts = []
        for y, z, side in ctrl:
            dd = Vector((sx * side, -(1 - side), 0)).normalized()
            pts.append(inner((0, min(y + .10 * (1 - side), y + .1), z), dd, .002) if side < 1 else inner((0, y, z), (sx, 0, 0), .002))
        add(tube('smile', pts, [.006, .008, .009, .009, .009, .009, .006], hexc('#3a1f2c'), 5), 'head')
        # nostril
        q = inner((.02 * sx, -.90, 1.49), (.38 * sx, -.85, .42))
        add(sphere('nostril', q, np.diag((.017, .014, .012)), ink, 8, 6), 'head')
        # ---- claws
        claw = hexc('#f3e6c8')
        for t in (-1, 0, 1):
            tip = Vector((.22 * sx + .10 * t, -.27 + .035 * abs(t), .045))
            fw = Vector((.3 * t, -1, 0)).normalized()
            add(tube('claw', [tip + fw * .015, tip + fw * .058 + Vector((0, 0, -.006)), tip + fw * .09 + Vector((0, 0, -.038))],
                     [.028, .019, .002], claw, 5), 'toes' + ('L' if sx > 0 else 'R'))
        for t in (-1, 0, 1):
            a = Vector((.253 * sx + .032 * t, -.655, .815 - .008 * abs(t)))
            add(tube('fclaw', [a, a + Vector((.008 * t, -.04, -.008)), a + Vector((.012 * t, -.058, -.038))], [.017, .011, .002], claw, 4),
                'hand' + ('L' if sx > 0 else 'R'))

    # ---- spikes: forehead to tail tip, warm orange with pale points
    sp_lo, sp_hi = hexc('#e4572e'), hexc('#ffc457')
    def spike(y, hgt, ln):
        def top(yy):
            if yy < -.45: z0 = 1.3
            else: z0 = float(np.interp(yy, [-.45, -.3, -.05, .1, .45, .8, 1.12, 1.45], [1.3, 1.08, .92, .89, .86, .90, .98, 1.085]))
            return inner((0, yy, z0), (0, 0, 1))
        p = top(y); a, b = top(y - .025), top(y + .025)
        t = (b - a).normalized(); nr = Vector((0, -t.z, t.y)).normalized()
        if nr.z < 0: nr = -nr
        base = p - nr * .025
        pts = [base, base + nr * (hgt * .55 + .025) + t * ln * .16, base + nr * (hgt + .025) + t * ln * .52]
        o = tube('spike', pts, [(.026, ln * .52), (.017, ln * .29), (.002, .004)], sp_lo, 6, lambda i: t)
        paint(o, lambda P, N: mix(sp_lo, sp_hi, smooth(.3, 1, (P - np.array(p)) @ np.array(nr) / hgt)))
        add(o, None)
    for y, h_, l in ((-.66, .07, .11), (-.545, .11, .14), (-.425, .12, .14), (.215, .135, .17), (.365, .13, .16), (.505, .118, .15),
                     (.64, .105, .14), (.77, .092, .125), (.895, .08, .11), (1.01, .068, .10), (1.12, .056, .085), (1.22, .045, .07)):
        spike(y, h_, l)

    # ---- backpack: leather, rounded, with flap, pocket, buckle and a bedroll
    leather, dark, tan, gold = hexc('#9a5a31'), hexc('#5d331f'), hexc('#c98a4b'), hexc('#f0b93a')
    tilt = (-.30, 0, 0); R = Euler(tilt).to_matrix()
    PC = Vector((0, -.11, 1.29)); at = lambda x, y, z: PC + R @ Vector((x, y, z))
    first_pack = len(parts)
    add(soft_box('pack', PC, (.175, .125, .15), .085, leather, tilt, .012, 460), 'chest')
    add(soft_box('flap', at(0, .018, .105), (.188, .132, .062), .058, dark, tilt, .011, 340), 'chest')
    add(soft_box('pocket', at(0, .125, -.052), (.108, .04, .066), .035, tan, tilt, .009, 180), 'chest')
    add(soft_box('pflap', at(0, .15, -.012), (.115, .025, .024), .018, dark, tilt, .007, 100), 'chest')
    add(soft_box('buckle', at(0, .172, -.022), (.026, .014, .030), .011, gold, tilt, .006, 70), 'chest')
    for sx in (1, -1):
        add(soft_box('side', at(.176 * sx, .0, -.055), (.035, .075, .07), .030, tan, tilt, .009, 120), 'chest')
        add(tube('lash', [at(.095 * sx, .158, .165), at(.095 * sx, .161, .06), at(.095 * sx, .14, .035)], [(.018, .007)] * 3, gold, 4,
                 lambda i: R @ Vector((0, 1, 0))), 'chest')
    roll = [at(x, .01, .205) for x in (-.185, -.165, -.08, 0, .08, .165, .185)]
    o = add(tube('roll', roll, [.04, .056, .058, .058, .058, .056, .04], hexc('#d9c79a'), 10), 'chest')
    for x in (-.10, .10):
        add(tube('band', [at(x - .016, .01, .205), at(x + .016, .01, .205)], .064, dark, 10), 'chest')
    for ob in parts[first_pack:]:                                  # a touch smaller, so the head reads above it
        ob.data.transform(Matrix.Translation(PC) @ Matrix.Scale(.91, 4) @ Matrix.Translation(-PC))
    # antenna
    base = at(.135, .03, .14); mid = Vector((.20, -.02, 1.76)); tip = Vector((.232, .075, 2.04))
    add(tube('socket', [base, base + Vector((.012, -.006, .075))], [.028, .022], hexc('#4a4650'), 10), 'chest')
    bez = [base.lerp(mid, t).lerp(mid.lerp(tip, t), t) for t in np.linspace(0, 1, 9)]
    add(tube('antenna', bez, [float(r) for r in np.linspace(.015, .009, 9)], hexc('#cfd3da'), 5), 'chest')
    add(sphere('ball', tip, np.diag((.052,) * 3), hexc('#ee2f25'), 12, 8), 'chest')
    add(sphere('ballglint', tip + Vector((-.02, .03, .026)), np.diag((.012,) * 3), hexc('#ffd2c8'), 8, 5), 'chest')
    # straps: round the front of each shoulder and under the arm
    for sx in (1, -1):
        way = [(-.20, 1.33, .12), (-.29, 1.27, .17), (-.355, 1.16, .20), (-.35, 1.04, .23), (-.26, .985, .26), (-.14, 1.0, .27), (-.04, 1.07, .24), (-.04, 1.20, .17)]
        pts, nrm = [], []
        for y, z, x in way:
            c = Vector((0, -.2, 1.08)); q = Vector((x * sx, y, z)); d = (q - c).normalized()
            p = inner(c, d, .014); pts.append(p); nrm.append(d)
        fine, fn = [], []
        for i in range(len(pts) - 1):
            for t in (0, .5):
                d = nrm[i].lerp(nrm[i + 1], t).normalized(); fine.append(inner((0, -.2, 1.08), d, .014)); fn.append(d)
        fine.append(pts[-1]); fn.append(nrm[-1])
        add(tube('strap', fine, [(.028, .011)] * len(fine), dark, 6, lambda i: fn[i]), None)
    # ---- red neck scarf: a fat rolled band with a knot and two tails over the shoulder
    red, red2 = hexc('#d8342c'), hexc('#a81f27')
    axis = (Vector(BONE['neck'][2]) - Vector(BONE['neck'][1])).normalized(); mid = Vector((0, -.425, 1.235))
    e1 = Vector((1, 0, 0)); e2 = axis.cross(e1).normalized()
    ring = []
    for k in range(22):
        a = 2 * math.pi * k / 22; d = e1 * math.cos(a) + e2 * math.sin(a)
        droop = axis * (-.045 * max(0, -d.y))
        ring.append(inner(mid + droop, d, .012))
    add(tube('scarf', ring, [(.03, .048)] * 22, red, 8, lambda i: ring[i] - mid, True), None)
    ring2 = [p + axis * .042 + (p - mid).normalized() * -.008 for p in ring]
    add(tube('scarf2', ring2, [(.022, .03)] * 22, red2, 6, lambda i: ring2[i] - mid, True), None)
    knot = inner(mid, (.93, .36, -.05), .045)
    add(sphere('knot', knot, np.diag((.05, .056, .05)), red, 12, 8), None)
    for dy, dz, w in ((.19, -.085, .050), (.15, -.175, .040)):
        pts = [knot, knot + Vector((.055, dy * .45, dz * .2)), knot + Vector((.075, dy * .78, dz * .6)), knot + Vector((.082, dy, dz))]
        add(tube('tail_', pts, [(.022, .018), (w * .8, .012), (w, .010), (w * .25, .006)], red if dz > -.1 else red2, 5, lambda i: (1, 0, 0)),
            {'chest': .6, 'neck': .4})

    for k, (objs, *_) in enumerate(eye_info):
        for ob in objs: ob.vertex_groups.new(name='_eye%d' % k).add(range(len(ob.data.vertices)), 1, 'REPLACE')
    o = join('pipgear', parts)
    # shape key so pip.js can blink: morphTargetInfluences[0] on pipgear
    o.shape_key_add(name='Basis', from_mix=False); key = o.shape_key_add(name='blink', from_mix=False); key.value = 0
    for k, (_, c, u, n) in enumerate(eye_info):
        g = o.vertex_groups['_eye%d' % k]
        for v in o.data.vertices:
            if any(e.group == g.index for e in v.groups):
                q = v.co - c
                key.data[v.index].co = v.co - u * (q.dot(u) * .9) - n * (max(q.dot(n), 0) * .45)
    for k in range(2): o.vertex_groups.remove(o.vertex_groups['_eye%d' % k])
    print('ANTENNA tip blender', [round(a, 3) for a in tip], 'three', [round(a, 3) for a in (tip.x, tip.z, -tip.y)])
    return o


def get_col(o):
    a = o.data.color_attributes['Col']; c = np.empty(len(a.data) * 4, np.float32); a.data.foreach_get('color', c); return c


def set_col(o, c): o.data.color_attributes['Col'].data.foreach_set('color', c)


def build_pip():
    body = body_field().mesh('pip', (1, 1, 1), 8400)
    paint(body, body_mask)
    bw = weights(body); set_weights(body, bw)
    g = gear(body, bw)
    # body keeps its mask (shade only in B), gear gets ordinary shading; both occlude each other
    keep = get_col(g); ao([body, g], dist=.32, strength=.75, ground=False, only_blue=True); set_col(g, keep)
    keep = get_col(body); ao([body, g], dist=.14, strength=.5, ground=False); set_col(body, keep)
    rig = make_rig()
    for o in (body, g):
        o.parent = rig; o.modifiers.new('rig', 'ARMATURE').object = rig
    return rig, body, g


# ---------------------------------------------------------------- ptero
CORAL, PLUM, PLUM_D, CREAM, GOLD = hexc('#ff7052'), hexc('#8a3478'), hexc('#4d1c4f'), hexc('#ffd9ae'), hexc('#ffc23d')


def wing_mesh(name, x0, x1, lead, trail, origin, colour, nx=18, ny=6):
    """Thick membrane between a leading and trailing edge curve (functions of x>0); built for the +X side."""
    v, f = [], []
    for side in (1, -1):
        for i in range(nx + 1):
            x = x0 + (x1 - x0) * i / nx; a, b = lead(x), trail(x)
            for j in range(ny + 1):
                t = j / ny; y = a + (b - a) * t
                zc = .045 * math.sin(math.pi * min(x, 1.0)) * (1 - t) - .012 * math.sin(math.pi * t)
                th = .004 + .030 * (1 - t) ** 2 * (1 - .6 * x)
                v.append((x - origin[0], y - origin[1], zc + side * th - origin[2]))
    W = (nx + 1) * (ny + 1); ix = lambda s, i, j: s * W + i * (ny + 1) + j
    for i in range(nx):
        for j in range(ny):
            f.append((ix(0, i, j), ix(0, i + 1, j), ix(0, i + 1, j + 1), ix(0, i, j + 1)))
            f.append((ix(1, i, j), ix(1, i, j + 1), ix(1, i + 1, j + 1), ix(1, i + 1, j)))
        for j in (0, ny): f.append((ix(0, i, j), ix(1, i, j), ix(1, i + 1, j), ix(0, i + 1, j)))
    for i in (0, nx):
        for j in range(ny): f.append((ix(0, i, j), ix(0, i, j + 1), ix(1, i, j + 1), ix(1, i, j)))
    return make(name, v, f, lambda P, N: colour(P + np.array(origin), N))


def build_ptero():
    f = Field((-.25, -.62, -.30), (.25, .52, .36), .012)
    f.ball((0, .02, -.01), (.15, .24, .13), .01)
    f.ball((0, -.11, .02), (.13, .14, .125), .08)
    f.limb((0, -.14, .04), (0, -.27, .13), .085, .07, .05)
    f.ball((0, -.31, .15), (.10, .12, .095), .03)
    f.limb((0, .18, -.01), (0, .42, .0), .075, .012, .06)

    def bodycol(P, N):
        c = mix(CORAL, CREAM, smooth(.1, .7, -N[:, 2] - .3 * N[:, 1]) * smooth(.14, .06, P[:, 2]))
        return mix(c, PLUM, smooth(.25, .75, N[:, 2]) * smooth(-.02, .08, P[:, 1]))
    body = f.mesh('pb', bodycol, 950)
    parts = [body]
    # long beak with a dark tip, head crest sweeping back, tail vane
    beak = lambda P, N: mix(mix(GOLD, hexc('#ff9a2e'), smooth(-.45, -.56, P[:, 1])), PLUM_D, smooth(-.56, -.60, P[:, 1]))
    parts.append(tube('beakU', [(0, -.37, .16), (0, -.45, .15), (0, -.54, .128), (0, -.585, .112), (0, -.645, .085)],
                      [(.056, .042), (.038, .028), (.022, .017), (.015, .012), (.002, .002)], beak, 8))
    parts.append(tube('beakL', [(0, -.36, .118), (0, -.45, .105), (0, -.535, .095), (0, -.575, .09)], [(.042, .022), (.026, .015), (.012, .008), (.002, .002)], beak, 8))
    crest = [(0, -.34, .21), (0, -.24, .28), (0, -.12, .31), (0, .03, .325), (0, .13, .33)]
    parts.append(tube('crest', crest, [(.022, .032), (.020, .060), (.016, .052), (.010, .030), (.002, .004)],
                      lambda P, N: mix(PLUM, hexc('#d8468a'), smooth(-.25, .12, P[:, 1])), 8))
    for sx in (1, -1):
        e = V(.082 * sx, -.355, .175)
        parts.append(sphere('ew', e, np.diag((.028, .034, .036)), hexc('#fff6e2'), 10, 8))
        parts.append(sphere('ep', e + V(.022 * sx, -.012, -.002), np.diag((.012, .018, .021)), PLUM_D, 8, 6))
        parts.append(tube('brow', [e + V(.012 * sx, -.038, .030), e + V(.024 * sx, 0, .046), e + V(.008 * sx, .045, .046)], [.006, .012, .004], PLUM_D, 6))
        parts.append(tube('leg', [(.06 * sx, .12, -.08), (.07 * sx, .22, -.14), (.072 * sx, .29, -.155)], [.032, .022, .018], CORAL, 7))
        for t in (-1, 1):
            parts.append(tube('toe', [(.072 * sx, .285, -.155), (.072 * sx + .028 * t, .34, -.17), (.072 * sx + .036 * t, .36, -.20)],
                              [.015, .010, .002], GOLD, 6))
    parts.append(tube('vane', [(0, .38, .0), (0, .44, .0), (0, .50, .0), (0, .56, .0)], [(.012, .006), (.06, .007), (.045, .006), (.002, .002)], PLUM, 8, lambda i: (0, 0, 1)))
    body = join('ptero', parts)
    body.data.name = 'pteroBody'

    SH, WR = V(.11, -.04, .04), V(.57, -.09, .045)

    def scallop(x, a, b, depth):
        u = (x - a) / (b - a); return -depth * abs(math.sin(math.pi * 2 * u)) ** .8
    lead1 = lambda x: float(np.interp(x, [.07, .2, .42, .57, .63], [-.13, -.14, -.155, -.135, -.12]))
    trail1 = lambda x: float(np.interp(x, [.07, .2, .4, .63], [.24, .235, .215, .19])) + scallop(x, .11, .57, .045)
    lead2 = lambda x: float(np.interp(x, [.54, .6, .75, .9, 1.05], [-.135, -.125, -.075, .005, .12]))
    trail2 = lambda x: float(np.interp(x, [.54, .65, .8, .93, 1.05], [.19, .18, .17, .155, .125])) + scallop(x, .57, 1.05, .04) * (1 - .5 * (x - .57))

    def wingcol(lead, trail):
        def fn(P, N):
            x, y = P[:, 0], P[:, 1]
            a = np.array([lead(float(q)) for q in x]); b = np.array([trail(float(q)) for q in x])
            t = np.clip((y - a) / np.maximum(b - a, .03), 0, 1)
            c = mix(PLUM, CORAL, smooth(.45, .95, t))
            c = mix(c, hexc('#ffb36b'), smooth(.82, 1.0, t))
            c = mix(PLUM_D, c, smooth(.08, .34, t))
            c = mix(c, PLUM_D, smooth(.90, 1.04, x))
            return mix(c, mix(c, CREAM, .25), smooth(.2, .8, -N[:, 2]))
        return fn

    nodes = [body]
    for side, sx in (('L', 1), ('R', -1)):
        def half(name, x0, x1, lead, trail, origin, bone, radii, claws):
            m = wing_mesh(name, x0, x1, lead, trail, origin, wingcol(lead, trail), 14, 4)
            arm = tube('a', [V(*p) - origin for p in bone], radii, PLUM_D, 8)
            extra = [arm]
            for c in claws:
                c = V(*c) - origin
                extra.append(tube('c', [c, c + V(.015, -.05, 0), c + V(.022, -.072, -.03)], [.014, .009, .001], GOLD, 6))
            o = join(name, [m] + extra)
            if sx < 0:
                o.data.transform(Matrix.Scale(-1, 4, (1, 0, 0))); o.data.flip_normals(); o.data.update()
            return o
        w = half('wing' + side, .07, .60, lead1, trail1, SH, [(.045, -.06, .02), (.14, -.095, .045), (.33, -.142, .065), (.575, -.13, .052)], [.028, .04, .033, .026], [])
        t = half('tip' + side, .55, 1.05, lead2, trail2, WR, [(.56, -.128, .052), (.78, -.065, .045), (1.045, .117, .012)], [.028, .017, .003], [(.575, -.14, .05)])
        w.parent = body; w.location = (SH[0] * sx, SH[1], SH[2])
        t.parent = w; t.location = ((WR[0] - SH[0]) * sx, WR[1] - SH[1], WR[2] - SH[2])
        nodes += [w, t]
    bpy.context.view_layer.update()
    ao(nodes, dist=.2, strength=.5, ground=False, rays=20)
    return nodes


# ---------------------------------------------------------------- build, export, preview
built = {}
if not ONLY or 'pip' in ONLY: built['pip'] = build_pip()
if not ONLY or 'ptero' in ONLY: built['ptero'] = build_ptero()
if not ONLY:
    export('creatures.glb', list(built['pip']) + built['ptero'])
    print('TRIS pip+gear', sum(len(p.vertices) - 2 for o in built['pip'][1:] for p in o.data.polygons))

if 'pip' in built:
    objs = built['pip'][1:]
    body = objs[0]
    keep = get_col(body)
    c = keep.reshape(-1, 4).copy()
    col = mix(mix(hexc('#1fae9c'), hexc('#ffe6b8'), c[:, 0]), hexc('#0f5f66'), c[:, 1]) * c[:, 2:3]
    c[:, :3] = col; set_col(body, c.astype(np.float32).ravel())
    for n, cam in (('back', (0, 4.6, 2.9)), ('side', (-4.8, .2, 1.5)), ('front', (-2.5, -3.6, 1.9)), ('rear34', (2.6, 3.6, 2.4))):
        preview(objs, 'creatures/pip_%s.png' % n, cam, (0, .1 if n == 'side' else 0, 1.02), (800, 700), 60)
    set_col(body, keep)
if 'ptero' in built:
    for o in built.get('pip', ())[1:]: o.hide_render = True
    for n, cam in (('front', (-1.1, -2.4, .7)), ('game', (0, -3.0, -.3)), ('top', (1.2, 1.0, 2.6))):
        preview(built['ptero'], 'creatures/ptero_%s.png' % n, cam, (0, 0, 0), (800, 550), 55)
