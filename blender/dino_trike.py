"""Tank the triceratops -> assets/dino-trike.glb.   blender ... --python blender/dino_trike.py [-- pics]
'pics' also renders contact sheets into shots/dinos-b/. The top half is shared with dino_stego.py, which imports it."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rig
from rig import *
from mathutils import Matrix, Euler, Quaternion
from mathutils.kdtree import KDTree

PICS = 'pics' in sys.argv


# ================================================================ shared: skeleton and skin
def set_bones(tail, arm_out=0.0):
    """tail: five joints (y, z) from the hips back; arm_out: arms moved sideways to clear a wider chest. Legs untouched."""
    for i, (n, h, t, p) in enumerate(list(rig.BONES)):
        if n.startswith('tail'):
            k = int(n[4]) - 1; h, t = (0, *tail[k]), (0, *tail[k + 1])
        elif n[:-1] in ('arm', 'hand') and arm_out:
            d = arm_out if n[-1] == 'L' else -arm_out; h, t = (h[0] + d, h[1], h[2]), (t[0] + d, t[1], t[2])
        rig.BONES[i] = (n, h, t, p); rig.BONE[n] = rig.BONES[i]


def weights(o, rad, arm_out=0.0, jaw_drop=0.0):
    """rig.weights with this body's radii, arm limits that follow the moved arms, and the jaw line lowered by jaw_drop"""
    me = o.data; n = len(me.vertices)
    P = np.array([v.co for v in me.vertices]); x, y, z = P.T
    D = np.empty((n, len(NAMES)))
    for i, b in enumerate(NAMES):
        D[:, i] = seg_dist(P, BONE[b][1], BONE[b][2]) - rad[b.rstrip('LR') if b[-1] in 'LR' else b]

    def mask():
        M = np.ones((n, len(NAMES)))
        for i, b in enumerate(NAMES):
            if b[-1] in 'LR':
                sx = 1 if b[-1] == 'L' else -1; ax = x * sx - arm_out
                M[:, i] *= smooth(.02, .10, x * sx)
                k = b[:-1]
                if k == 'thigh': M[:, i] *= smooth(.98, .84, z) * smooth(.36, .22, y)
                if k == 'shin': M[:, i] *= smooth(.70, .56, z)
                if k in ('foot', 'toes'): M[:, i] *= smooth(.42, .30, z)
                if k == 'arm': M[:, i] *= smooth(.17, .25, ax) * smooth(.70, .78, z) * smooth(1.16, 1.06, z)
                if k == 'hand': M[:, i] *= smooth(.19, .23, ax) * smooth(.70, .76, z) * smooth(.98, .90, z) * smooth(-.44, -.50, y)
            if b.startswith('tail'): M[:, i] *= smooth(-.02, .16, y)
            if b == 'jaw': M[:, i] = 0
        return M

    d = D + (mask() < 1e-3) * 10
    W = np.exp(-(d - d.min(1, keepdims=True)) / .035) * mask()
    W /= W.sum(1, keepdims=True)
    E = np.array([e.vertices[:] for e in me.edges]); deg = np.bincount(E.ravel(), minlength=n)[:, None]
    for _ in range(10):
        A = np.zeros_like(W); np.add.at(A, E[:, 0], W[E[:, 1]]); np.add.at(A, E[:, 1], W[E[:, 0]])
        W = .4 * W + .6 * A / np.maximum(deg, 1)
    W *= mask() > 0
    hd = smooth(1.30, 1.40, z) * smooth(-.56, -.66, y)
    hd = np.maximum(hd, smooth(1.22, 1.30, z) * smooth(-.66, -.76, y))
    W *= (1 - hd)[:, None]; W[:, NAMES.index('head')] += hd
    j = smooth(1.385 - jaw_drop, 1.345 - jaw_drop, z) * smooth(-.60, -.73, y) * smooth(1.17 - jaw_drop, 1.22 - jaw_drop, z)
    W *= (1 - j)[:, None]; W[:, NAMES.index('jaw')] += j
    for side, sx in (('L', 1), ('R', -1)):
        for b, t in (('toes', smooth(-.06, -.13, y) * smooth(.20, .12, z)),
                     ('hand', smooth(-.54, -.59, y) * smooth(.70, .74, z) * smooth(.95, .90, z))):
            t = t * (x * sx - (arm_out if b == 'hand' else 0) > .12)
            W *= (1 - t)[:, None]; W[:, NAMES.index(b + side)] += t
    low = np.argsort(W, 1)[:, :-4]; np.put_along_axis(W, low, 0, 1)
    W[W < .01] = 0; W /= W.sum(1, keepdims=True)
    return [{NAMES[i]: float(W[v, i]) for i in np.nonzero(W[v])[0]} for v in range(n)]


def legs_and_arms(f, fat=1.0, arm_out=0.0, toes=True):
    for x in (1, -1):
        f.ball((.228 * x, .015, .71), (.17 * fat, .225 * fat, .245), .045)
        f.limb((.20 * x, .06, .80), (.22 * x, -.13, .52), .175 * fat, .105 * fat, .05)
        f.limb((.22 * x, -.14, .50), (.22 * x, .14, .25), .11 * fat, .068 * fat, .04)
        f.limb((.22 * x, .14, .25), (.22 * x, -.02, .09), .07 * fat, .078 * fat, .03)
        f.ball((.22 * x, -.07, .08), (.11 * fat, .135, .078), .035)
        for t in (-1, 0, 1):
            f.limb((.22 * x + .05 * t, -.08, .065), (.22 * x + .098 * t, -.23 + .032 * abs(t), .05), .062 * fat, .052 * fat, .022)
        a = arm_out * x
        f.limb((.215 * x + a * .6, -.36, 1.03), (.30 * x + a, -.43, .88), .092 * fat, .064 * fat, .022)
        f.limb((.30 * x + a, -.43, .88), (.255 * x + a, -.59, .825), .064 * fat, .054 * fat, .015)
        f.ball((.253 * x + a, -.615, .82), (.066, .068, .058), .02)


def belly_of(P, N):
    """pale front: chest, tummy and chin. Nothing on the outer tail, so it never reads as a ring from behind."""
    x, y, z = P.T; nx, ny, nz = N.T
    front = smooth(.22, .62, -.55 * ny - .83 * nz)
    trunk = front * smooth(.29, .18, np.abs(x)) * smooth(.56, .68, z) * smooth(1.40, 1.30, z + .25 * smooth(-.6, -.8, y)) * smooth(.34, .14, y)
    jaw = smooth(1.385, 1.355, z) * smooth(-.56, -.68, y) * smooth(1.17, 1.23, z)
    return np.clip(np.maximum(trunk, jaw), 0, 1)


def leg_bands(P, N, heights=(.74, .60), w=.024):
    x, y, z = P.T
    leg = smooth(.14, .2, np.abs(x)) * smooth(.44, .52, z) * smooth(.92, .84, z) * smooth(.3, .6, N[:, 0] * np.sign(x))
    s = 0
    for c in heights: s = np.maximum(s, smooth(w + .01, w - .01, np.abs(z - c + .35 * (y - .02))))
    return leg * s


# ================================================================ shared: gear
class Gear:
    def __init__(g, body, bw):
        g.bm = body.data; g.bw = bw; g.parts = []; g.marks = {}
        g.tree = BVHTree.FromPolygons([v.co.copy() for v in g.bm.vertices], [list(p.vertices) for p in g.bm.polygons])
        g.kd = KDTree(len(g.bm.vertices))
        for i, v in enumerate(g.bm.vertices): g.kd.insert(v.co, i)
        g.kd.balance()

    def near(g, p): return g.bw[g.kd.find(Vector(p))[1]]

    def add(g, o, w):
        """w: bone name, dict, or None = copy from the nearest body vertex"""
        if w is None: set_weights(o, [g.near(v.co) for v in o.data.vertices])
        else: set_weights(o, [{w: 1.0} if isinstance(w, str) else w] * len(o.data.vertices))
        g.parts.append(o); return o

    def inner(g, c, d, lift=0.0):
        """first surface leaving the inside point c"""
        d = Vector(d).normalized(); hit = g.tree.ray_cast(Vector(c), d, 3.0)[0]
        return (hit if hit is not None else Vector(c)) + d * lift

    def outer(g, c, d, lift=0.0):
        d = Vector(d).normalized(); p = last = Vector(c)
        for _ in range(8):
            hit = g.tree.ray_cast(p, d, 3.0)[0]
            if hit is None: break
            last = hit; p = hit + d * 1e-4
        return last + d * lift

    def eyes(g, centre, d0, radii, iris, lid_col):
        white, ink = hexc('#fbf7ee'), hexc('#1b1420'); a, b, c_ = radii
        for sx, side in ((1, 'L'), (-1, 'R')):
            d = Vector((d0[0] * sx, d0[1], d0[2])).normalized()
            p = g.inner(centre, d)
            n = d; u = (Vector((0, 0, 1)) - n * n.z).normalized(); r = u.cross(n).normalized()
            c = p - n * (c_ * .33)
            M = lambda a_, b_, t: np.array([r * a_, u * b_, n * t]).T
            add = lambda *args: g.add(sphere(*args), 'head')
            sclera = add('sclera', c, M(a, b, c_), white, 14, 8)
            V_ = np.array([v.co for v in sclera.data.vertices])
            g.marks['mark_eye' + side] = (tuple((V_.max(0) + V_.min(0)) / 2), tuple((V_.max(0) - V_.min(0)) / 2))
            look = (r if r.x * sx < 0 else -r) * .018 + n * .006
            k = a / .098
            add('iris', c + n * c_ * .70 - u * .006 + look, M(.066 * k, .078 * k, .030 * k), iris, 12, 5)
            add('pupil', c + n * c_ * .91 - u * .006 + look, M(.048 * k, .060 * k, .022 * k), ink, 12, 6)
            add('glint', c + look + n * (c_ * 1.2) + u * .024 * k + r * .016 * k, M(.020 * k, .022 * k, .008), (1, 1, 1), 8, 5)
            add('glint2', c + look + n * (c_ * 1.2) - u * .030 * k - r * .016 * k, M(.009, .009, .005), (1, 1, 1), 6, 4)
            inward = r if r.x * sx < 0 else -r
            lid = [c + inward * (a * .78 * q) + u * (b * 1.27 - .020 * q * q + .024 * q) + n * (.028 - .012 * q * q) for q in np.linspace(-1, 1, 8)]
            g.add(tube('lid', lid, [(.004 + .008 * math.sin(math.pi * i / 7),) * 2 for i in range(8)], lid_col, 5), 'head')

    def smile(g, ctrl):
        """ctrl: (y, z, sideness) from the chin to the cheek"""
        for sx in (1, -1):
            pts = []
            for y, z, side in ctrl:
                dd = Vector((sx * side, -(1 - side), 0)).normalized()
                pts.append(g.inner((0, min(y + .10 * (1 - side), y + .1), z), dd, .002) if side < 1 else g.inner((0, y, z), (sx, 0, 0), .002))
            g.add(tube('smile', pts, [.006] + [.009] * (len(pts) - 2) + [.006], hexc('#2a1a33'), 5), 'head')

    def nails(g, col, arm_out=0.0, size=1.0):
        for sx, side in ((1, 'L'), (-1, 'R')):
            for t in (-1, 0, 1):
                tip = Vector((.22 * sx + .098 * t, -.23 + .032 * abs(t), .052))
                fw = Vector((.3 * t, -1, 0)).normalized()
                g.add(tube('claw', [tip + fw * .02, tip + fw * .062 + Vector((0, 0, -.008)), tip + fw * .09 * size + Vector((0, 0, -.034))],
                           [.036 * size, .026 * size, .004], col, 6), 'toes' + side)
                a = Vector(((.253 + arm_out) * sx + .033 * t, -.66, .815 - .008 * abs(t)))
                g.add(tube('fclaw', [a, a + Vector((.008 * t, -.034, -.008)), a + Vector((.012 * t, -.048, -.032))], [.019, .013, .003], col, 5), 'hand' + side)


def get_col(o):
    a = o.data.color_attributes['Col']; c = np.empty(len(a.data) * 4, np.float32); a.data.foreach_get('color', c); return c


def set_col(o, c): o.data.color_attributes['Col'].data.foreach_set('color', np.asarray(c, np.float32).ravel())


# ================================================================ shared: assemble, check, export, picture
def pose(r, angles, hips_off=(0, 0, 0)):
    """angles about the model's X axis (positive pitches forward), as pip.js applies them"""
    for pb in r.pose.bones:
        q = pb.bone.matrix_local.to_quaternion()
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = q.inverted() @ Quaternion((1, 0, 0), angles.get(pb.name, 0)) @ q
        pb.location = q.inverted() @ Vector(hips_off) if pb.name == 'hips' else (0, 0, 0)
    bpy.context.view_layer.update()


DUCK = dict(hips=.2, chest=.26, neck=.86, head=-1.25, jaw=.06, tail1=-.2, tail2=-.14, tail3=-.1, tail4=-.08,
            thighL=-1.0, thighR=-.5, shinL=1.3, shinR=1.1, footL=-.6, footR=-.7)
TASK = dict(neck=.86, head=-.86, jaw=.5, thighL=-.9, thighR=.5, shinL=.9, shinR=.6, footL=-.3, armL=-.8, armR=.6,
            tail1=.15, tail2=.1, tail3=.1)


def evaluated(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in objs:
        e = o.evaluated_get(dg); me = e.to_mesh()
        out.append(np.array([o.matrix_world @ v.co for v in me.vertices])); e.to_mesh_clear()
    return np.vstack(out)


def assemble(sid, body, g, colours, pics):
    crown, tail = g.marks.pop('crown'), g.marks.pop('tail')
    gear = join('gear', g.parts)
    body.name = body.data.name = 'body'
    keep = get_col(gear); ao([body, gear], dist=.3, strength=.7, ground=False, only_blue=True); set_col(gear, keep)
    keep = get_col(body); ao([body, gear], dist=.13, strength=.45, ground=False); set_col(body, keep)
    r = make_rig()
    for o in (body, gear):
        o.parent = r; o.modifiers.new('rig', 'ARMATURE').object = r
    empties = []
    marks = dict(g.marks, mark_crown=(crown, (1, 1, 1)), mark_tail=(tail, (1, 1, 1)))
    for n, (p, s) in marks.items():
        e = bpy.data.objects.new(n, None); e.location = p; e.scale = s
        bpy.context.scene.collection.objects.link(e); empties.append(e)
    bpy.context.view_layer.update()
    export('dino-%s.glb' % sid, [r, body, gear] + empties)
    for n, (p, s) in marks.items(): print('MARK', n, [round(float(a), 3) for a in p], [round(float(a), 3) for a in s])
    V_ = evaluated([body, gear])
    print('REST top %.3f half width %.3f nose %.3f tail %.3f length %.3f' %
          (V_[:, 2].max(), np.abs(V_[:, 0]).max(), V_[:, 1].min(), V_[:, 1].max(), V_[:, 1].max() - V_[:, 1].min()))
    for name, ang, off in (('game duck', DUCK, (0, .06, -.43)), ('neck only', dict(neck=.86, head=-.86), (0, 0, -.43))):
        pose(r, ang, off); P = evaluated([body, gear]); print('DUCK %s top %.3f' % (name, P[:, 2].max()))
    pose(r, {})
    for o, lim in ((body, 14000), (gear, 7000)):
        t = sum(len(p.vertices) - 2 for p in o.data.polygons); assert t < lim, (o.name, t)
    check(sid, marks)
    if pics: pictures(sid, r, body, gear, colours)


def check(sid, marks):
    """read the file back into a fresh collection and compare the skeleton and markers"""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'dino-%s.glb' % sid))
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    arm = next(o for o in new if o.type == 'ARMATURE')
    for n, h, t, p in rig.BONES:
        b = arm.data.bones[n]
        assert (arm.matrix_world @ b.head_local - Vector(h)).length < 1e-4, (n, b.head_local, h)
        assert (b.parent.name if b.parent else None) == p, n
    for n, (p, s) in marks.items():
        e = next(o for o in new if o.name.split('.')[0] == n)
        assert e.parent is None and (e.matrix_world.translation - Vector(p)).length < 1e-4 and (e.matrix_world.to_scale() - Vector(s)).length < 1e-4, (n, e.location, e.scale)
    print('CHECK ok: bones, parents and', len(marks), 'markers survive the export')
    for o in new: bpy.data.objects.remove(o)


def shot(objs, file, cam, look, size=(560, 560), lens=60):
    preview(objs, file, cam, look, size, lens)
    return os.path.join(ROOT, 'shots', file)


def sheet_png(paths, cols, out):
    ims = []
    for p in paths:
        im = bpy.data.images.load(p); w, h = im.size
        a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); ims.append(a.reshape(h, w, 4)); bpy.data.images.remove(im)
        os.remove(p)
    h, w, _ = ims[0].shape; rows = (len(ims) + cols - 1) // cols
    S = np.ones((rows * h, cols * w, 4), np.float32)
    for i, a in enumerate(ims):
        r, c = divmod(i, cols); S[(rows - 1 - r) * h:(rows - r) * h, c * w:(c + 1) * w] = a
    o = bpy.data.images.new('sheet', cols * w, rows * h, alpha=True); o.pixels.foreach_set(S.ravel())
    o.filepath_raw = out; o.file_format = 'PNG'; o.save(); bpy.data.images.remove(o)


def paint_mask(body, colours):
    """preview only: turn the mask into the species' colours"""
    c = get_col(body).reshape(-1, 4).copy()
    b, belly, stripe = (hexc(h) for h in colours)
    c[:, :3] = mix(mix(b, belly, c[:, 0]), stripe, c[:, 1]) * c[:, 2:3]
    set_col(body, c)


def pictures(sid, r, body, gear, colours):
    os.makedirs(os.path.join(ROOT, 'shots', 'dinos-b'), exist_ok=True)
    keep = get_col(body); paint_mask(body, colours)
    objs = [body, gear]; at = (0, .15, .98); tmp = []
    for n, cam in (('back', (0, 5.0, 2.9)), ('rear34', (3.0, 4.1, 2.5)), ('front', (-1.6, -4.6, 1.9)), ('side', (-5.2, .2, 1.4))):
        tmp.append(shot(objs, 'dinos-b/_%s.png' % n, cam, at))
    pose(r, TASK, (0, 0, -.43)); tmp.append(shot(objs, 'dinos-b/_t.png', (-4.4, -2.4, 1.8), at))
    pose(r, DUCK, (0, .06, -.43)); tmp.append(shot(objs, 'dinos-b/_d.png', (-4.6, 2.0, 1.7), at))
    pose(r, {})
    sheet_png(tmp, 3, os.path.join(ROOT, 'shots', 'dinos-b', '%s.png' % sid))
    # black silhouettes from the game camera, far and near
    saved = [get_col(o) for o in objs]; mat = bpy.data.materials.new('ink'); mat.use_nodes = True
    nt = mat.node_tree; e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (0, 0, 0, 1)
    nt.links.new(e.outputs[0], next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
    old = body.data.materials[0]
    for o in objs: o.data.materials[0] = mat
    tmp = [shot(objs, 'dinos-b/_s1.png', (0, 7.5, 3.6), at, (300, 300), 80), shot(objs, 'dinos-b/_s2.png', (2.0, 7.0, 3.4), at, (300, 300), 80)]
    sheet_png(tmp, 2, os.path.join(ROOT, 'shots', 'dinos-b', '%s_silhouette.png' % sid))
    for o in objs: o.data.materials[0] = old
    set_col(body, keep)


# ================================================================ Tank
BODY_C, BELLY_C, STRIPE_C = '#5b7be0', '#e6ecff', '#2b2f7d'
ARM_OUT = .055
TAIL = [(.10, .86), (.37, .84), (.63, .845), (.88, .875), (1.11, .935)]
TAIL_R = (.285, .23, .17, .11, .04)
RADII = dict(rig.RAD, hips=.34, chest=.32, neck=.23, head=.25, tail1=.24, tail2=.19, tail3=.13, tail4=.08, thigh=.18, shin=.10, foot=.07, arm=.08)


def body_field():
    f = Field((-.56, -1.12, -.03), (.56, 1.22, 1.78), .019)
    f.ball((0, -.05, .90), (.345, .37, .32), .01)                       # barrel belly
    f.ball((0, -.27, 1.03), (.31, .27, .29), .12)                       # deep chest
    f.ball((0, .09, .93), (.31, .29, .265), .12)                        # rump
    f.limb((0, -.34, 1.10), (0, -.56, 1.37), .24, .21, .09)           # no neck to speak of
    for i in range(4):
        f.limb((0, *TAIL[i]), (0, *TAIL[i + 1]), TAIL_R[i], TAIL_R[i + 1], .07)
    f.ball((0, -.63, 1.47), (.27, .25, .225), .07)                      # skull
    f.ball((0, -.83, 1.43), (.19, .19, .15), .06)                       # muzzle
    f.limb((0, -.62, 1.31), (0, -.87, 1.305), .145, .09, .035)          # lower jaw
    for x in (1, -1):
        f.ball((.18 * x, -.66, 1.39), (.12, .13, .10), .06)             # cheek
        f.ball((.145 * x, -.73, 1.625), (.11, .10, .07), .05)           # brow
    legs_and_arms(f, 1.12, ARM_OUT)
    return f


def body_mask(P, N):
    x, y, z = P.T; nx, ny, nz = N.T
    belly = belly_of(P, N)
    spine = np.interp(y, [-.4, -.2, .1, .37, .63, .88, 1.11], [1.36, 1.28, 1.17, 1.06, 1.0, .98, .97])
    s = y + .4 * np.abs(x) - .1 * (z - spine)
    stripe = 0
    for c, w in ((.30, .055), (.55, .048), (.77, .042), (.97, .035), (1.16, .05)):
        stripe = np.maximum(stripe, smooth(w + .012, w - .012, np.abs(s - c)))
    stripe = stripe * smooth(-.35, -.1, nz) * smooth(.66, .76, z) * smooth(.22, .34, y)
    stripe = np.maximum(stripe, leg_bands(P, N))
    return np.c_[belly, stripe * (1 - belly), np.ones(len(P))]


def frill(g):
    """a bony shield behind the head, rigid on it; scalloped, and painted on the side the player sees"""
    body, navy, cream, orange, lav = hexc(BODY_C), hexc(STRIPE_C), hexc('#fff0c9'), hexc('#ff8a2b'), hexc('#a9b8f2')
    O = np.array((0, -.485, 1.43)); tilt = math.radians(31)
    up = np.array((0, math.sin(tilt), math.cos(tilt))); back = np.array((0, math.cos(tilt), -math.sin(tilt))); side = np.array((1., 0, 0))
    NA, NR, END = 48, 9, math.radians(128)
    KNOB = [math.radians(a) for a in (-112, -84, -56, -28, 0, 28, 56, 84, 112)]
    half = math.radians(14)

    def outline(a):                                       # rounded points between shallow scoops
        s = abs(math.cos(math.pi * a / math.radians(28))) ** .6
        return 1 + .075 * s

    def at(a, t, depth):                                  # a: angle from the top; t: 0 centre .. 1 rim
        R = outline(a)
        w, h = .520 * R * math.sin(a) * t, (.430 if math.cos(a) > 0 else .39) * R * math.cos(a) * t
        cup = -.13 * (w / .55) ** 2 - .02 * t * t + .045 * (1 - t * t)      # wings curl forward
        return O + side * w + up * h + back * (cup + depth)

    angles = np.linspace(-END, END, NA + 1); ts = np.linspace(.12, 1, NR + 1)
    thick = lambda t: .030 + .012 * smooth(.75, .92, t) - .022 * smooth(.93, 1, t)

    def paint_back(a, t):
        c = body
        c = mix(c, navy, smooth(.69, .73, t))                                        # broad dark border
        c = mix(c, lav, smooth(.035, .012, abs(t - .675)))                           # thin pale pinline
        x_, h_ = .520 * math.sin(a) * t, .430 * math.cos(a) * t
        c = mix(c, navy, smooth(.052, .034, abs(x_)) * smooth(.14, .2, h_) * smooth(.70, .66, t))   # ridge down the middle
        return c

    def paint_front(a, t):
        c = mix(body, lav, smooth(.62, .50, t))
        return mix(c, navy, smooth(.69, .75, t))

    v, f, cols = [], [], []
    for layer, (sgn, painter) in enumerate(((1, paint_back), (-1, paint_front))):
        for a in angles:
            for t in ts:
                v.append(at(a, t, sgn * thick(t))); cols.append(painter(a, t))
    W = NR + 1; ix = lambda s, i, j: s * W * (NA + 1) + i * W + j
    for i in range(NA):
        for j in range(NR):
            f.append((ix(0, i, j), ix(0, i + 1, j), ix(0, i + 1, j + 1), ix(0, i, j + 1)))
            f.append((ix(1, i, j), ix(1, i, j + 1), ix(1, i + 1, j + 1), ix(1, i + 1, j)))
        for j in (0, NR): f.append((ix(0, i, j), ix(1, i, j), ix(1, i + 1, j), ix(0, i + 1, j)))
    for i in (0, NA):
        for j in range(NR): f.append((ix(0, i, j), ix(0, i, j + 1), ix(1, i, j + 1), ix(1, i, j)))
    o = make('frill', v, f, body)
    col = o.data.color_attributes['Col']
    for loop in o.data.loops: col.data[loop.index].color = (*cols[loop.vertex_index], 1)
    g.add(o, 'head')
    # two big warm eye spots, as thin discs so their edges stay crisp at any distance
    for sx in (1, -1):
        a, t = math.atan2(sx * .235 / .520, .185 / .430), math.hypot(.235 / .520, .185 / .430)
        p = at(a, t, thick(t))
        du, dv = at(a + .02, t, thick(t)) - p, at(a, t + .02, thick(t)) - p
        n = np.cross(du, dv); n /= np.linalg.norm(n)
        if n @ back < 0: n = -n
        r = np.cross(up, n); r /= np.linalg.norm(r); u = np.cross(n, r)
        for k, (w_, h2, col_) in enumerate(((.125, .138, navy), (.100, .112, cream), (.066, .076, orange))):
            g.add(sphere('spot', p + n * (.004 + .006 * k), np.array([r * w_, u * h2, n * .012]).T, col_, 14, 5), 'head')
    # bony knobs round the edge, cream with orange points
    for a in KNOB:
        base = at(a, .985, 0); out = at(a, 1.0, 0) - at(a, .8, 0); out /= np.linalg.norm(out)
        tip = base + out * .068
        o = tube('knob', [base - out * .02, base + out * .033, tip], [(.050, .040), (.036, .028), (.006, .006)], cream, 6, lambda i: tuple(back))
        paint(o, lambda P, N, base=base, out=out: mix(cream, orange, smooth(.02, .06, (P - base) @ out)))
        g.add(o, 'head')
    return float(at(0, 1, 0)[2] + .07)


def horns_and_beak(g):
    ivory, tipc = hexc('#fff3d6'), hexc('#d98a3d')
    def horn(pts, radii, base, tip, w='head'):
        o = tube('horn', pts, radii, ivory, 10)
        base, tip = np.array(base), np.array(tip); ax = tip - base
        paint(o, lambda P, N: mix(mix(hexc('#c9a878'), ivory, smooth(.05, .3, (P - base) @ ax / (ax @ ax))), tipc, smooth(.7, .95, (P - base) @ ax / (ax @ ax))))
        g.add(o, w)
    for x in (1, -1):
        p = [(.125 * x, -.71, 1.60), (.165 * x, -.79, 1.715), (.195 * x, -.90, 1.775), (.215 * x, -1.02, 1.80)]
        horn(p, [.066, .048, .030, .003], p[0], p[-1])
        g.add(tube('collar', [(.128 * x, -.715, 1.606), (.142 * x, -.738, 1.64)], [.076, .064], hexc(STRIPE_C), 10), 'head')
    p = [(0, -.905, 1.515), (0, -.965, 1.60), (0, -.99, 1.69)]
    horn(p, [.066, .040, .003], p[0], p[-1])
    # beak: hooked upper mandible and a small lower one
    bk, bk2 = hexc('#f2c066'), hexc('#b9702f')
    o = tube('beakU', [(0, -.90, 1.445), (0, -.975, 1.44), (0, -1.035, 1.41), (0, -1.065, 1.365), (0, -1.062, 1.322)],
             [(.150, .095), (.120, .082), (.078, .060), (.040, .034), (.003, .003)], bk, 12, lambda i: (0, -1, 1))     # one 'up', or it twists
    paint(o, lambda P, N: mix(bk, bk2, smooth(-1.0, -1.07, P[:, 1])))
    g.add(o, 'head')
    o = tube('beakL', [(0, -.85, 1.31), (0, -.915, 1.308), (0, -.965, 1.315), (0, -.99, 1.335)], [(.098, .052), (.072, .042), (.040, .026), (.003, .003)], bk, 10)
    paint(o, lambda P, N: mix(bk, bk2, smooth(-.95, -1.01, P[:, 1])))
    g.add(o, 'jaw')


def saddle_bags(g):
    leather, dark, tan, gold = hexc('#b4672f'), hexc('#6b3820'), hexc('#dc9b52'), hexc('#ffc53a')
    red, cream = hexc('#d8483a'), hexc('#ffe3b0')
    hips = {'hips': 1.0}
    # striped saddle blanket draped over the rump
    C = Vector((0, .06, .90)); rows = []
    ys = np.linspace(-.10, .25, 7)
    for y in ys:
        row = []
        for a in np.linspace(-98, 98, 17):
            a = math.radians(a)
            row.append(g.outer((0, y, .92), (math.sin(a), 0, math.cos(a)), .022))
        rows.append(row)
    v = [p for row in rows for p in row]; m = 17
    f = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(6) for j in range(m - 1)]
    o = make('blanket', v, f, red)
    at = o.data.color_attributes['Col']
    for p in o.data.polygons:
        i, j = divmod(min(p.vertices), m)
        c = cream if i in (1, 4) else gold if (j < 2 or j > 13) else red
        for k in p.loop_indices: at.data[k].color = (*c, 1)
    g.add(o, hips)
    for i in (0, 6): g.add(tube('hem', rows[i], .013, dark, 5), hips)
    # two fat bags on the flanks with flaps and buckles
    for x in (1, -1):
        c = g.outer((0, .10, .93), (x, 0, .12), .03)
        cx = min(abs(c.x) + .0, .40) * x
        P = Vector((cx, .11, .945))
        rz = (0, 0, -.12 * x)
        g.add(soft_box('bag', P, (.075, .145, .13), .065, leather, rz, .012, 190), hips)
        g.add(soft_box('flap', P + Vector((.012 * x, 0, .085)), (.082, .155, .058), .045, dark, rz, .011, 130), hips)
        g.add(soft_box('pkt', P + Vector((.066 * x, 0, -.045)), (.028, .085, .065), .025, tan, rz, .008, 80), hips)
        g.add(soft_box('buckle', P + Vector((.094 * x, 0, .048)), (.012, .028, .032), .009, gold, rz, .006, 60), hips)
    # rolled bed mat strapped on top, behind
    top = g.outer((0, .16, .92), (0, 0, 1), .082)
    roll = [(x, .16, top.z - abs(x) * .10) for x in (-.245, -.22, -.12, 0, .12, .22, .245)]
    g.add(tube('roll', roll, [.05, .078, .080, .080, .080, .078, .05], hexc('#3fb6a8'), 12), hips)
    for x in (-.14, .14):
        z = top.z - abs(x) * .10
        g.add(tube('strap', [(x - .022, .16, z), (x + .022, .16, z)], .087, dark, 12), hips)


def build():
    set_bones(TAIL, ARM_OUT)
    body = body_field().mesh('body', (1, 1, 1), 8800)
    paint(body, body_mask)
    bw = weights(body, RADII, ARM_OUT, .04); set_weights(body, bw)
    g = Gear(body, bw)
    g.eyes((0, -.66, 1.495), (.70, -.69, .15), (.084, .097, .058), hexc('#8a4fc4'), hexc(STRIPE_C))
    g.smile([(-.90, 1.325, .6), (-.83, 1.325, 1), (-.75, 1.34, 1), (-.70, 1.365, 1), (-.675, 1.40, 1)])
    g.nails(hexc('#fff0cc'), ARM_OUT, 1.05)
    horns_and_beak(g)
    frill_top = frill(g)
    saddle_bags(g)
    for x in (1, -1):                                     # nostrils
        q = g.inner((.02 * x, -.86, 1.47), (.55 * x, -.7, .35))
        g.add(sphere('nostril', q, np.diag((.015, .013, .011)), hexc('#1b1420'), 8, 6), 'head')
    g.marks['crown'] = (0.0, -.66, 1.70)
    g.marks['tail'] = (0.0, TAIL[-1][0] + .03, TAIL[-1][1] + .01)
    assemble('trike', body, g, (BODY_C, BELLY_C, STRIPE_C), PICS)


if __name__ == '__main__': build()
