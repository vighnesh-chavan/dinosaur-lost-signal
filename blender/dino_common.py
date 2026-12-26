"""Shared by dino_raptor / dino_trex / dino_para: a skeleton with per-species trunk bones, skin weights with a
rigid head and a cut mouth, the gear helpers (eyes, teeth, claws, feathers), export, checks and pictures.
Import only; builds nothing."""
import sys
from rig import *
from mathutils import Matrix, Euler, Quaternion
from mathutils.kdtree import KDTree

LEG_BONES = ('thigh', 'shin', 'foot', 'toes')


def skeleton(moved):
    """rig.py's bones with some trunk / arm / tail bones moved: {name: (head, tail)}; arm and hand are mirrored."""
    out = []
    for n, h, t, p in BONES:
        k = n[:-1] if n[-1] in 'LR' else n
        if k in moved and k not in LEG_BONES:
            h, t = moved[k]
            if n[-1] == 'R': h, t = (-h[0], h[1], h[2]), (-t[0], t[1], t[2])
        out.append((n, h, t, p))
    return out


def make_rig(bones):
    arm = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', arm)
    bpy.context.scene.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for n, h, t, p in bones:
        e = arm.edit_bones.new(n); e.head, e.tail = h, t
        if p: e.parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


# ---------------------------------------------------------------- body parts every species shares
def legs(f, thick=1.0, foot=1.0, toes=1.0):
    k = thick
    for x in (1, -1):
        f.ball((.228 * x, .015, .71), (.17 * k, .225 * k, .245 * k), .045)
        f.limb((.20 * x, .06, .80), (.22 * x, -.13, .52), .175 * k, .105 * k, .05)
        f.limb((.22 * x, -.14, .50), (.22 * x, .14, .25), .11 * k, .068 * k, .04)
        f.limb((.22 * x, .14, .25), (.22 * x, -.02, .09), .07 * k, .075 * k, .03)
        f.ball((.22 * x, -.07, .08), (.11 * foot, .13 * foot, .075), .035)
        for t in (-1, 0, 1):
            f.limb((.22 * x + .045 * t, -.08, .065), (.22 * x + .10 * t * foot, -.27 + .035 * abs(t), .048), .058 * toes, .045 * toes, .022)


def mouth_z(S, y):
    ys, zs = zip(*S['mouth'])
    return np.interp(y, ys, zs)


def cut_mouth(f, S, half=.019):
    """A real slot between the jaws, from the snout back to the corner of the mouth (slightly rounded there)."""
    x, y, z = f.P[..., 0], f.P[..., 1], f.P[..., 2]
    t = half * smooth(S['corner'] + .015, S['corner'] - .07, y)
    d = np.maximum(np.abs(z - mouth_z(S, y)) - t, y - S['corner'])
    f.cut(d, .008)


def jaw_share(S, y, z):
    """How much of the skin follows the jaw: below the mouth line, in front of its corner."""
    return smooth(.006, -.012, z - mouth_z(S, y)) * smooth(S['corner'] + .06, S['corner'] - .05, y) * smooth(S['chin'] - .04, S['chin'] + .01, z)


def pale_chin(S, y, z, nz=-1):
    """without nz the lip is pale too, up to the slot"""
    return smooth(.012, -.02, z - mouth_z(S, y)) * smooth(S['corner'] + .04, S['corner'] - .08, y) * smooth(S['chin'] - .05, S['chin'], z) * smooth(.3, -.2, nz)


# ---------------------------------------------------------------- weights
def weights(o, S):
    bones, rad = S['bones'], S['rad']
    names = [b[0] for b in bones]; bone = {b[0]: b for b in bones}
    me = o.data; n = len(me.vertices)
    P = np.array([v.co for v in me.vertices]); x, y, z = P.T
    D = np.empty((n, len(names)))
    for i, b in enumerate(names):
        D[:, i] = seg_dist(P, bone[b][1], bone[b][2]) - rad[b[:-1] if b[-1] in 'LR' else b]
    M = np.ones((n, len(names)))
    for i, b in enumerate(names):
        if b[-1] in 'LR':
            sx = 1 if b[-1] == 'L' else -1
            M[:, i] *= smooth(.02, .10, x * sx)
            k = b[:-1]
            if k == 'thigh': M[:, i] *= smooth(.98, .84, z) * smooth(.36, .22, y)
            if k == 'shin': M[:, i] *= smooth(.70, .56, z)
            if k in ('foot', 'toes'): M[:, i] *= smooth(.42, .30, z)
            if k in ('arm', 'hand'):
                d = np.minimum(seg_dist(P, bone['arm' + b[-1]][1], bone['arm' + b[-1]][2]), seg_dist(P, bone['hand' + b[-1]][1], bone['hand' + b[-1]][2]))
                M[:, i] *= smooth(S['armr'] + .05, S['armr'], d) * smooth(S['armx'] - .05, S['armx'] + .03, x * sx)
        if b.startswith('tail'): M[:, i] *= smooth(-.02, .16, y)
        if b == 'jaw': M[:, i] = 0
    d = D + (M < 1e-3) * 10
    W = np.exp(-(d - d.min(1, keepdims=True)) / .035) * M
    W /= W.sum(1, keepdims=True)
    E = np.array([e.vertices[:] for e in me.edges]); deg = np.bincount(E.ravel(), minlength=n)[:, None]
    for _ in range(10):
        A = np.zeros_like(W); np.add.at(A, E[:, 0], W[E[:, 1]]); np.add.at(A, E[:, 1], W[E[:, 0]])
        W = .4 * W + .6 * A / np.maximum(deg, 1)
    W *= M > 0
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    # the head is one rigid piece; what lies under the mouth line belongs to the jaw
    hd = S['head_region'](x, y, z)
    W *= (1 - hd)[:, None]; W[:, names.index('head')] += hd
    j = jaw_share(S, y, z)
    W *= (1 - j)[:, None]; W[:, names.index('jaw')] += j
    for side, sx in (('L', 1), ('R', -1)):
        t = smooth(-.06, -.13, y) * smooth(.20, .12, z) * (x * sx > .08)
        W *= (1 - t)[:, None]; W[:, names.index('toes' + side)] += t
    low = np.argsort(W, 1)[:, :-4]; np.put_along_axis(W, low, 0, 1)
    W[W < .01] = 0; W /= W.sum(1, keepdims=True)
    return [{names[i]: float(W[v, i]) for i in np.nonzero(W[v])[0]} for v in range(n)]


# ---------------------------------------------------------------- belly and stripes
def mask(S, P, N):
    """R belly, G stripe, B shade."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; nx, ny, nz = N[:, 0], N[:, 1], N[:, 2]
    front = smooth(.22, .62, -.55 * ny - .83 * nz)
    trunk = front * smooth(S['bellyw'] + .08, S['bellyw'] - .02, np.abs(x)) * smooth(.58, .68, z) * smooth(1.40, 1.28, z + .25 * smooth(-.6, -.8, y)) * smooth(.40, .20, y)
    # under the tail only close to the body: further out it would read as a ring from behind
    tail = smooth(.25, .65, -nz) * smooth(.12, .3, y) * smooth(.72, .42, y)
    chin = pale_chin(S, y, z, nz)
    belly = np.clip(np.maximum(np.maximum(trunk, tail), chin), 0, 1)
    spine = S['spine'](y)
    s = y + .45 * np.abs(x) - .12 * (z - spine)
    stripe = 0
    for c, w in S['bands']:
        stripe = np.maximum(stripe, smooth(w + .012, w - .012, np.abs(s - c)))
    reach = np.where(y > .35, -.35, .2)
    stripe = stripe * smooth(reach - .12, reach + .12, nz + .7 * np.maximum(z - spine, 0) / .25) * smooth(.66, .76, z)
    stripe = stripe * np.maximum(smooth(.25, .45, y), smooth(.03, .15, z - spine) * smooth(.33, .22, np.abs(x)))
    for c, w in S.get('headbars', ()):
        stripe = np.maximum(stripe, smooth(w + .01, w - .01, np.abs(y + .25 * np.abs(x) - c)) * smooth(.5, .78, nz) * smooth(S['headz'], S['headz'] + .08, z))
    leg = smooth(.13, .2, np.abs(x)) * smooth(.45, .55, z) * smooth(.92, .84, z) * smooth(.3, .6, nx * np.sign(x))
    stripe = np.maximum(stripe, leg * smooth(.04, .02, np.abs(z - .75 + .35 * (y - .02))))
    return np.c_[belly, stripe * (1 - belly), np.ones(len(P))]


# ---------------------------------------------------------------- gear
class Gear:
    def __init__(s, body, bw, S):
        bm = body.data
        s.S, s.bw, s.parts, s.marks = S, bw, [], {}
        s.tree = BVHTree.FromPolygons([v.co.copy() for v in bm.vertices], [list(p.vertices) for p in bm.polygons])
        s.kd = KDTree(len(bm.vertices))
        for i, v in enumerate(bm.vertices): s.kd.insert(v.co, i)
        s.kd.balance()

    def add(s, o, w=None):
        """w: bone name, dict, or None = copy from the nearest body vertex."""
        if w is None: set_weights(o, [s.bw[s.kd.find(v.co)[1]] for v in o.data.vertices])
        else: set_weights(o, [{w: 1.0} if isinstance(w, str) else w] * len(o.data.vertices))
        s.parts.append(o); return o

    def inner(s, c, d, lift=0.0):
        """First surface met leaving the inside point c."""
        d = Vector(d).normalized(); hit = s.tree.ray_cast(Vector(c), d, 3.0)[0]
        return (hit if hit is not None else Vector(c)) + d * lift

    def outer(s, c, d, lift=0.0):
        c, d = Vector(c), Vector(d).normalized(); last = c
        hit = s.tree.ray_cast(c, d, 3.0)[0]
        while hit is not None:
            last = hit; hit = s.tree.ray_cast(last + d * 1e-4, d, 3.0)[0]
        return last + d * lift

    # ---- big friendly eyes with a lid ridge, two glints, and the marker the game reads
    def eyes(s, centre, look_dir, k=1.0, iris='#c9791d', brow=None, browtilt=0.0, sink=.022):
        white, ink, ir = hexc('#fbf7ee'), hexc('#1b1420'), hexc(iris)
        for sx in (1, -1):
            d = Vector((look_dir[0] * sx, look_dir[1], look_dir[2])).normalized()
            p = s.inner((0, centre[0], centre[1]), d)
            n = d; u = (Vector((0, 0, 1)) - n * n.z).normalized(); r = u.cross(n).normalized()
            c = p - n * sink * k
            M = lambda a, b, t: np.array([r * a * k, u * b * k, n * t * k]).T
            axes = M(.098, .112, .066)
            s.add(sphere('sclera', c, axes, white, 16, 9), 'head')
            inward = r if r.x * sx < 0 else -r
            look = inward * .020 * k + n * .006 * k
            s.add(sphere('iris', c + n * .046 * k - u * .006 * k + look, M(.066, .078, .030), ir, 14, 6), 'head')
            s.add(sphere('pupil', c + n * .060 * k - u * .006 * k + look, M(.046, .060, .022), ink, 12, 6), 'head')
            s.add(sphere('glint', c + look + (n * .079 + u * .024 + r * .016) * k, M(.020, .022, .008), (1, 1, 1), 8, 5), 'head')
            s.add(sphere('glint2', c + look + (n * .079 - u * .032 - r * .016) * k, M(.009, .009, .005), (1, 1, 1), 6, 4), 'head')
            qs = np.linspace(-1, 1, 8)
            lid = [c + (inward * (.078 * q) + u * (.135 - .022 * q * q - browtilt * q) + n * (.034 - .012 * q * q)) * k for q in qs]
            br, col = brow or (.012, '#2c2430')
            s.add(tube('lid', lid, [((.004 + br * math.sin(math.pi * (i + .3) / 7.6)) * k,) * 2 for i in range(8)], hexc(col), 6), 'head')
            s.marks['mark_eye' + ('L' if sx > 0 else 'R')] = (c.copy(), np.linalg.norm(axes, axis=1))

    # ---- inside of the mouth: dark floor and roof, tongue, little teeth
    def mouth(s, tip, teeth=(), tongue=True, inset=.80, size=1.0, wide=.9):
        """teeth: list of (y, length, 'up'|'low'). tip: foremost y of the mouth. tongue: False, True, or the foremost y of a
        shorter lower jaw. wide: how much of the jaw's width the floor and roof cover."""
        S = s.S; dark, roof = hexc('#4a1426'), hexc('#8a2c3c')
        ys = np.linspace(tip, S['corner'] - .01, 12)

        def width(y, z):
            h = s.tree.ray_cast(Vector((0, y, z)), Vector((1, 0, 0)), 1.0)[0]
            return h.x if h is not None else 0.0

        def surface(x, y, up):
            z = float(mouth_z(S, y))
            h = s.tree.ray_cast(Vector((x, y, z)), Vector((0, 0, 1 if up else -1)), .1)[0]
            return Vector((x, y, h.z + (-.010 if up else .007))) if h is not None else Vector((x, y, z + (.019 if up else -.019)))
        for up, bone, col in ((False, 'jaw', dark), (True, 'head', roof)):
            v, f = [], []
            # only as far forward as this jaw really goes, so nothing sticks out past the lip
            zm = lambda y: float(mouth_z(S, y))
            front = next((y for y in np.linspace(tip, S['corner'], 60)
                          if s.tree.ray_cast(Vector((0, y - .012, zm(y))), Vector((0, 0, 1 if up else -1)), .09)[0] is not None), tip)
            ys = np.linspace(front, S['corner'] - .01, 12)
            for y in ys:
                z = float(mouth_z(S, y)) + (.04 if up else -.04)
                w = max(width(float(y), z), .012) * wide
                v += [surface(float(w * t), float(y), up) for t in np.linspace(-1, 1, 7)]
            for i in range(len(ys) - 1):
                for j in range(6):
                    a = i * 7 + j; f.append((a, a + 1, a + 8, a + 7))
            o = make('mouthroof' if up else 'mouthfloor', v, f, col)
            # one-sided in the game: the floor must face up and the roof down
            if (sum(p.normal.z for p in o.data.polygons) > 0) == up:
                o.data.flip_normals(); o.data.update()
            s.add(o, bone)
        # the back of the throat: hangs from the roof, stands on the floor, and stretches when the jaw drops
        # Just before the wall where the slot really ends: near its corner it is too thin for the mesh and closes early.
        y0 = S['corner'] - .10

        def wall(x):
            h = s.tree.ray_cast(Vector((x, y0, float(mouth_z(S, y0)))), Vector((0, 1, 0)), .16)[0]
            return min(h.y if h is not None else S['corner'], S['corner'])
        w = max(width(wall(0) + .01, float(mouth_z(S, wall(0))) - .03), .012) * .96
        back = [(w * t, wall(w * t) - .008) for t in np.linspace(-1, 1, 7)]
        rims = [Vector((x, y, float(mouth_z(S, y)) + dz)) for dz in (-.030, .030) for x, y in back]
        o = make('throat', rims, [(j, j + 1, j + 8, j + 7) for j in range(6)], dark)
        if sum(p.normal.y for p in o.data.polygons) > 0: o.data.flip_normals(); o.data.update()
        s.add(o, 'head'); o.vertex_groups['head'].remove(range(7)); o.vertex_groups.new(name='jaw').add(range(7), 1, 'REPLACE')
        if tongue:
            end = tip if tongue is True else tongue
            y = (end + S['corner']) / 2 - .02; z = float(mouth_z(S, y)) - .018
            L = (S['corner'] - end) * .34
            s.add(sphere('tongue', (0, y, z), np.diag((width(y, z - .02) * .55, L, .018)), hexc('#e8677a'), 12, 7), 'jaw')
        ivory = hexc('#fff6e0')
        for y, ln, jaw in teeth:
            up = jaw == 'up'; z = float(mouth_z(S, y))
            w = width(y, z + (.045 if up else -.045))
            for sx in ((1, -1) if w > .02 else ()):
                x = sx * w * inset
                base = surface(x, y, up); base.z += .012 if up else -.012
                end = base + Vector((0, -.006, -(ln + .012) if up else (ln + .012)))
                s.add(tube('tooth', [base, base.lerp(end, .55), end], [.022 * size, .014 * size, .002], ivory, 5), 'head' if up else 'jaw')

    def nostrils(s, c, d, r=(.018, .015, .012)):
        for sx in (1, -1):
            q = s.inner((c[0] * sx, c[1], c[2]), (d[0] * sx, d[1], d[2]))
            s.add(sphere('nostril', q, np.diag(r), hexc('#1b1420'), 8, 6), 'head')

    def foot_claws(s, colour='#f3e6c8', fat=1.0, foot=1.0):
        claw = hexc(colour)
        for sx in (1, -1):
            for t in (-1, 0, 1):
                tip = Vector((.22 * sx + .10 * t * foot, -.27 + .035 * abs(t), .048))
                fw = Vector((.3 * t, -1, 0)).normalized()
                s.add(tube('claw', [tip + fw * .012, tip + fw * .058 + Vector((0, 0, -.006)), tip + fw * .092 + Vector((0, 0, -.040))],
                           [.028 * fat, .019 * fat, .002], claw, 5), 'toes' + ('L' if sx > 0 else 'R'))

    def hand_claws(s, at, n=3, spread=.032, length=1.0, colour='#f3e6c8'):
        for sx in (1, -1):
            for i in range(n):
                t = i - (n - 1) / 2
                a = Vector((at[0] * sx + spread * t, at[1], at[2] - .008 * abs(t)))
                s.add(tube('fclaw', [a, a + Vector((.008 * t, -.04, -.008)) * length, a + Vector((.012 * t, -.060, -.042)) * length],
                           [.018, .012, .002], hexc(colour), 5), 'hand' + ('L' if sx > 0 else 'R'))

    def feather(s, root, tip, width, colour, tip_colour, w, up=(0, 0, 1), sag=0.0, thick=.014, cut=.55):
        """A flat leaf-shaped plume from root to tip, its face turned towards `up`."""
        a, b, up = Vector(root), Vector(tip), Vector(up).normalized()
        ts = (0, .12, .32, .55, .75, .9, 1)
        wid = (.35, .75, 1.0, .98, .76, .46, .06)
        pts = [a.lerp(b, t) + up * sag * math.sin(math.pi * t) for t in ts]
        o = tube('feather', pts, [(width * q, thick * (1 - .7 * t)) for q, t in zip(wid, ts)], colour, 8, lambda i: up)
        ax = np.array(b - a); c0, c1 = colour, tip_colour
        paint(o, lambda P, N: mix(c0, c1, smooth(cut, cut + .12, (P - np.array(a)) @ ax / (ax @ ax))))
        return s.add(o, w)

    def ring(s, mid, axis, lift, radii, colour, name='ring', droop=0.0, n=22):
        """A band wrapped round the body in the plane through mid with this normal."""
        mid, axis = Vector(mid), Vector(axis).normalized()
        e1 = Vector((1, 0, 0)); e2 = axis.cross(e1).normalized()
        pts = []
        for k in range(n):
            a = 2 * math.pi * k / n; d = e1 * math.cos(a) + e2 * math.sin(a)
            pts.append(s.inner(mid + axis * (-droop * max(0, -d.y)), d, lift))
        s.add(tube(name, pts, [radii] * n, colour, 8, lambda i: pts[i] - mid, True))
        return pts

    def strap(s, way, centre, width, colour, lift=.014):
        """way: points outside the body; the strap follows the surface under them, seen from centre."""
        c = Vector(centre); pts, nrm = [], []
        fine = []
        for a, b in zip(way, way[1:]):
            fine += [Vector(a).lerp(Vector(b), t) for t in (0, .34, .67)]
        fine.append(Vector(way[-1]))
        for q in fine:
            d = (q - c).normalized(); pts.append(s.inner(c, d, lift)); nrm.append(d)
        o = tube('strap', pts, [(width, .012)] * len(pts), colour, 6, lambda i: nrm[i])
        s.add(o)
        # skinned like the trunk under it, never like the legs: a swinging thigh must not drag it along
        for v in o.data.vertices:
            w = s.bw[s.kd.find(v.co)[1]]
            keep = {k: x for k, x in w.items() if not k.startswith(('thigh', 'shin', 'foot', 'toes'))} or {'hips': 1.0}
            for g in o.vertex_groups: g.remove([v.index])
            for k, x in keep.items():
                (o.vertex_groups.get(k) or o.vertex_groups.new(name=k)).add([v.index], x / sum(keep.values()), 'REPLACE')
        return o


# ---------------------------------------------------------------- finish: skin, shade, export, check, pictures
def _get(o):
    a = o.data.color_attributes[0]; c = np.empty(len(a.data) * 4, np.float32); a.data.foreach_get('color', c); return c


def _set(o, c): o.data.color_attributes[0].data.foreach_set('color', c)


def build(S, field, gear, tris):
    f = field(); cut_mouth(f, S)
    body = f.mesh('body', (1, 1, 1), tris)
    paint(body, lambda P, N: mask(S, P, N))
    bw = weights(body, S); set_weights(body, bw)
    G = Gear(body, bw, S); gear(G)
    g = join('gear', G.parts)
    keep = _get(g); ao([body, g], dist=.32, strength=.75, ground=False, only_blue=True, rays=24); _set(g, keep)
    keep = _get(body); ao([body, g], dist=.14, strength=.5, ground=False, rays=24); _set(body, keep)
    rig = make_rig(S['bones'])
    for o in (body, g):
        o.parent = rig; o.modifiers.new('rig', 'ARMATURE').object = rig
    empties = []
    G.marks.setdefault('mark_crown', (Vector(S['crown']), (1, 1, 1)))
    G.marks.setdefault('mark_tail', (Vector(S['tailtip']), (1, 1, 1)))
    for n in ('mark_eyeL', 'mark_eyeR', 'mark_crown', 'mark_tail'):
        c, sc = G.marks[n]
        e = bpy.data.objects.new(n, None); bpy.context.scene.collection.objects.link(e)
        e.location = c; e.scale = tuple(float(v) for v in sc); empties.append(e)
    export('dino-%s.glb' % S['id'], [rig, body, g] + empties)
    check(S)


def pose(rig, rots, hips=(0, 0, 0)):
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
    for name, rx, ry, rz in rots:
        pb = rig.pose.bones[name]; rest = pb.bone.matrix_local.to_quaternion()
        q = Euler((rx, ry, rz)).to_quaternion()
        pb.rotation_quaternion = rest.inverted() @ q @ rest
    hb = rig.pose.bones['hips']; hb.location = hb.bone.matrix_local.to_3x3().inverted() @ Vector(hips)
    bpy.context.view_layer.update()


def evaluated(o):
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh()
    P = np.array([e.matrix_world @ v.co for v in me.vertices]); e.to_mesh_clear(); return P


DUCK_SPEC = [('neck', .86, 0, 0), ('head', -.86, 0, 0)]
DUCK_GAME = [('hips', .2, 0, 0), ('chest', .26, 0, 0), ('neck', .86, 0, 0), ('head', -1.25, 0, 0), ('jaw', .06, 0, 0),
             ('tail1', -.2, 0, 0), ('tail2', -.14, 0, 0), ('tail3', -.1, 0, 0), ('tail4', -.08, 0, 0)]


def check(S):
    """Re-imports the exported file and looks only at that."""
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for coll in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials):
        for d in list(coll): coll.remove(d)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'dino-%s.glb' % S['id']))
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body, g = bpy.data.objects['body'], bpy.data.objects['gear']
    for n in ('mark_eyeL', 'mark_eyeR', 'mark_crown', 'mark_tail'):
        e = bpy.data.objects[n]
        print('MARK', n, 'pos', [round(a, 3) for a in e.location], 'scale', [round(a, 3) for a in e.scale], 'parent', e.parent and e.parent.name)
    ref = {b[0]: b for b in BONES}
    bad = [b.name for b in rig.data.bones if (b.parent.name if b.parent else None) != ref[b.name][3]
           or (b.name.rstrip('LR') in LEG_BONES + ('hips',) and (Vector(ref[b.name][1]) - b.head_local).length > 1e-3)]
    print('BONES', len(rig.data.bones), 'wrong:', bad)
    both = lambda: np.vstack([evaluated(body), evaluated(g)])
    pose(rig, [])
    P = both(); lo, hi = P.min(0), P.max(0)
    print('REST x %.3f y %.3f..%.3f z %.3f..%.3f length %.2f' % (max(-lo[0], hi[0]), lo[1], hi[1], lo[2], hi[2], hi[1] - lo[1]))
    pose(rig, DUCK_SPEC, (0, 0, -.43)); a = both()[:, 2].max()
    pose(rig, DUCK_GAME, (0, .06, -.43)); b = both()[:, 2].max()
    print('DUCK top: spec %.3f game %.3f' % (a, b))
    pose(rig, [])
    # pictures, with the species' colours in place of the mask
    keep = _get(body); c = keep.reshape(-1, 4).copy()
    c[:, :3] = mix(mix(hexc(S['colours'][0]), hexc(S['colours'][1]), c[:, 0]), hexc(S['colours'][2]), c[:, 1]) * c[:, 2:3]
    _set(body, c.astype(np.float32).ravel())
    objs = [body, g]
    views = dict(back=(0, 4.6, 2.9), rear34=(2.6, 3.6, 2.4), front=(-2.3, -3.8, 1.9), side=(-5.0, .1, 1.5))
    for n in (args or list(views) + ['duck', 'swing']):
        if n in views:
            preview(objs, 'dinos-a/%s_%s.png' % (S['id'], n), views[n], (0, .1 if n == 'side' else 0, 1.05), (800, 700), 60)
    if not args or 'duck' in args:
        pose(rig, DUCK_GAME, (0, .06, -.43))
        preview(objs, 'dinos-a/%s_duck.png' % S['id'], (-5.0, .1, 1.3), (0, 0, .8), (800, 500), 60)
    if not args or 'swing' in args:
        pose(rig, [('thighL', -.95, 0, 0), ('shinL', .8, 0, 0), ('footL', -.4, 0, 0), ('thighR', .8, 0, 0), ('shinR', .7, 0, 0), ('footR', -.5, 0, 0),
                   ('jaw', .42, 0, 0), ('neck', .2, 0, 0), ('head', 0, 0, -.4), ('armL', -.8, 0, 0), ('armR', .7, 0, 0),
                   ('tail1', 0, 0, .3), ('tail2', .15, 0, .35), ('tail3', 0, 0, .38), ('tail4', 0, 0, .35)])
        preview(objs, 'dinos-a/%s_swing.png' % S['id'], (-2.8, -3.6, 1.7), (0, 0, 1.0), (800, 700), 60)
    pose(rig, [])
