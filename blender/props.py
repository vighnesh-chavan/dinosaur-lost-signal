"""Hazards and pickups -> assets/props.glb.  blender -b ... --python blender/props.py [-- name ...]
With names given, only those are built and previewed and nothing is exported."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from mathutils import Matrix

TAU = math.tau
rng = np.random.default_rng(7)
V = lambda *a: np.array(a, float)
unit = lambda a: a / (np.linalg.norm(a) + 1e-12)


# ---------- mesh helpers ----------
def vpaint(o, cols, flat=False):
    """cols: per-vertex (N,3)."""
    me = o.data; vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi)
    paint(o, lambda p, n: np.asarray(cols)[vi], False)
    me.polygons.foreach_set('use_smooth', [not flat] * len(me.polygons))
    return o


def rings(name, R, cols, caps=True, flat=False, wrap=True):
    """R: (rows, seg, 3) rings joined into a skin."""
    R = np.asarray(R, float); n, m = R.shape[:2]; F = []
    for i in range(n - 1):
        for j in range(m if wrap else m - 1):
            a, b = i * m + j, i * m + (j + 1) % m
            F.append((a, b, b + m, a + m))
    if caps:
        F.append(tuple(range(m))[::-1]); F.append(tuple(range((n - 1) * m, n * m)))
    o = make(name, R.reshape(-1, 3), F, (1, 1, 1))
    c = np.broadcast_to(np.asarray(cols, float), (n, m, 3)).reshape(-1, 3)
    return vpaint(o, c, flat)


def frames(path):
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    ref = V(0, 1, 0) if abs(T[0][1]) < .9 else V(1, 0, 0)
    a = unit(np.cross(ref, T[0])); A, B = [], []
    for t in T:
        a = unit(a - t * (a @ t)); A.append(a); B.append(np.cross(t, a))
    return np.array(A), np.array(B)


def tube(name, path, rad, colour, seg=8, ribs=0, depth=0, flat=False):
    """rad per point; colour (3,) or fn(k along 0..1, ridge 0..1, pos)."""
    path = np.asarray(path, float); n = len(path); A, B = frames(path)
    th = np.arange(seg) / seg * TAU
    ridge = np.abs(np.cos(th * ribs / 2)) if ribs else np.ones(seg)
    R = np.array([path[i] + rad[i] * (1 - depth * (1 - ridge ** .6))[:, None]
                  * (np.cos(th)[:, None] * A[i] + np.sin(th)[:, None] * B[i]) for i in range(n)])
    k = np.linspace(0, 1, n)[:, None] * np.ones(seg)
    c = colour(k, np.broadcast_to(ridge, (n, seg)), R) if callable(colour) else colour
    return rings(name, R, c, flat=flat)


def ball(name, c, r, colour, seg=12, row=8, rot=None, flat=False):
    r = np.broadcast_to(np.asarray(r, float), 3)
    ph = np.linspace(.04, math.pi - .04, row); th = np.arange(seg) / seg * TAU
    P = np.stack([np.sin(ph)[:, None] * np.cos(th), np.sin(ph)[:, None] * np.sin(th),
                  -np.cos(ph)[:, None] * np.ones(seg)], -1)
    R = P * r
    if rot is not None: R = R @ np.asarray(rot).T
    R = R + np.asarray(c, float)
    col = colour(P, R) if callable(colour) else colour
    return rings(name, R, col, flat=flat)


def spike(name, p, n, l, w, colour):
    n = unit(n); a = unit(np.cross(n, V(.3, .5, .8))); b = np.cross(n, a)
    v = [p + a * w, p - a * w * .5 + b * w * .87, p - a * w * .5 - b * w * .87, p + n * l]
    return make(name, v, [(0, 1, 3), (1, 2, 3), (2, 0, 3), (0, 2, 1)], colour, True)


def flower(p, n, r, petal, centre, k=7):
    n = unit(n); a = unit(np.cross(n, V(.2, .9, .3))); b = np.cross(n, a); out = []
    for i in range(k):
        t = i / k * TAU; d = a * math.cos(t) + b * math.sin(t); s = np.cross(n, d)
        v = [p, p + d * r * .55 + s * r * .36 + n * r * .25, p + d * r + n * r * .55,
             p + d * r * .55 - s * r * .36 + n * r * .25, p + d * r * .55 + n * r * .12]
        cols = [mix(petal, centre, .35), petal, mix(petal, (1, 1, 1), .35), petal, petal]
        o = make('pt', v, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], (1, 1, 1))
        out.append(vpaint(o, cols, True))
    out.append(ball('fc', p + n * r * .18, (r * .32,) * 3, centre, 8, 5))
    return out


def rock(name, c, r, colour, seed=0, cuts=14, sub=3, rough=.14):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    g = np.random.default_rng(seed)
    P = np.array([v.co for v in bm.verts])
    for _ in range(cuts):
        d = unit(g.normal(size=3)); lim = g.uniform(.68, .92)
        P -= np.maximum(P @ d - lim, 0)[:, None] * d
    P *= (1 + rough * noise(P, 2.1, seed))[:, None]
    P = P * np.asarray(r) + np.asarray(c)
    bm.verts.index_update(); F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    return make(name, P, F, colour, True)


CREAM = hexc('#fff0c4')
STONE = lambda p, n: mix(hexc('#a2603f'), hexc('#dda06a'), smooth(-.2, .9, n[:, 2] + .4 * noise(p, 3)))


def pebbles(pts):
    return [rock('pb', (x, y, r * .45), (r, r * .9, r * .7), STONE, i + 3, 8, 2) for i, (x, y, r) in enumerate(pts)]


# ---------- hazards ----------
def barrel():
    out = []
    for cx, cy, rx, h, lean in ((-.38, .0, .46, .80, -.04), (.45, -.05, .39, .66, .07)):
        nr, seg, nrib = 14, 52, 13
        t = np.linspace(0, 1, nr); th = np.arange(seg) / seg * TAU
        ridge = np.abs(np.cos(th * nrib / 2))
        prof = np.sin(np.clip(.16 + t * .84, 0, 1) * math.pi) ** .55; prof[-1] = .12
        z = h * (1 - (1 - t) ** 1.15)
        R = np.zeros((nr, seg, 3))
        for i in range(nr):
            r = rx * prof[i] * (.80 + .20 * ridge ** .5)
            R[i, :, 0] = cx + lean * t[i] + r * np.cos(th); R[i, :, 1] = cy + r * np.sin(th); R[i, :, 2] = z[i]
        c = mix(hexc('#14503a'), hexc('#4f9e4a'), ridge ** 1.4)
        c = mix(c[None], hexc('#b9c65a'), (smooth(.55, 1, t)[:, None] * .55) * ridge[None] ** 3)
        out.append(rings('b', R, c))
        for j in range(nrib):
            a = j / nrib * TAU
            for i in range(3, 13, 2):
                p = R[i, int(round(a / TAU * seg)) % seg]; n = unit(V(math.cos(a), math.sin(a), (t[i] - .4) * 1.4))
                for dv in (V(0, 0, .9), V(0, 0, -.5), V(-math.sin(a), math.cos(a), .1) * .9, V(math.sin(a), -math.cos(a), .1) * .9):
                    out.append(spike('s', p - n * .008, n + dv * .8, .085, .012, CREAM))
        top = V(cx + lean, cy, h - .02)
        pink, gold = hexc('#ff3d8b'), hexc('#ffd23a')
        for k in range(5):
            a = k / 5 * TAU + .5
            d = V(math.cos(a), math.sin(a), 0)
            out += flower(top + d * rx * .38 + V(0, 0, -.015), d * .55 + V(0, 0, 1), rx * .34, pink, gold)
        out += flower(top + V(0, 0, .05), V(0, -.2, 1), rx * .36, pink, gold, 8)
    out += pebbles([(-.72, -.25, .12), (.08, -.28, .11), (.73, .2, .1), (-.1, .3, .13)])
    return out


def paddle(base, tilt, yaw, w, h, seed):
    """A flat cactus pad growing from base. tilt leans it sideways (in XZ)."""
    M = np.array(Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(tilt, 3, 'Y'))
    c = np.asarray(base) + M @ V(0, 0, h * .46)

    def col(P, R):
        rim = smooth(.55, 1, 1 - np.abs(P[..., 1]))
        k = mix(hexc('#3d8c46'), hexc('#77b84e'), smooth(-.6, .9, P[..., 2]))
        k = mix(k, hexc('#1f5f3a'), .5 * smooth(.1, .9, noise(R, 5, seed)))
        return mix(k, hexc('#bfe070'), rim * .75)
    # poles along the pad's normal would be ugly, so rings stack upward
    ph = np.linspace(.05, math.pi - .05, 13); th = np.arange(20) / 20 * TAU
    P = np.stack([np.sin(ph)[:, None] * np.cos(th), np.sin(ph)[:, None] * np.sin(th),
                  -np.cos(ph)[:, None] * np.ones(20)], -1)
    wid = .82 + .18 * (P[..., 2] + 1) / 2
    R = P * V(w / 2, .085, h / 2)
    R[..., 0] *= wid
    R = R @ M.T + c
    out = [rings('p', R, col(P, R))]
    nrm = M @ V(0, 1, 0)
    for side in (-1, 1):
        for u, v in ((0, .05), (-.5, .35), (.5, .35), (-.55, -.25), (.55, -.25), (0, .62), (0, -.5)):
            q = c + M @ V(u * w / 2 * .9, side * .085 * math.sqrt(max(1 - u * u - v * v, .1)), v * h / 2)
            for d in ((.6, .5), (-.6, .4), (.05, -.7)):
                out.append(spike('s', q, nrm * side * .7 + M @ V(d[0], 0, d[1]), .085, .011, CREAM))
    return out, (c, M, w, h)


def prickly():
    out = []; info = []
    spec = [((-.02, .06, -.04), 0, 0, .64, .68), ((-.5, -.04, -.03), -.38, .2, .56, .62), ((.5, -.02, -.03), .36, -.25, .58, .62),
            ((-.16, .02, .48), -.34, -.15, .40, .48), ((.14, .1, .50), .30, .3, .38, .46), ((.64, -.02, .40), .5, -.1, .34, .42),
            ((-.68, -.04, .40), -.55, .15, .32, .40), ((.18, -.25, -.04), .1, -.6, .42, .48), ((-.34, -.24, -.05), -.15, .7, .38, .42)]
    for i, s in enumerate(spec):
        o, m = paddle(*s, i); out += o; info.append(m)
    for i, angs in ((3, (-.45, .4)), (4, (-.3, .5)), (5, (0, .75)), (6, (-.7, 0)), (7, (.1,)), (1, (-.8,)), (8, (-.2,))):
        c, M, w, h = info[i]
        for a in angs:
            d = M @ V(math.sin(a), 0, math.cos(a))
            p = c + M @ V(math.sin(a) * w * .47, 0, math.cos(a) * h * .49) + d * .06
            fr = lambda P, R: mix(hexc('#b01248'), hexc('#ff4a78'), smooth(-.7, .8, P[..., 2]))
            out.append(ball('f', p, (.072, .072, .11), fr, 10, 7, rot=np.array(Matrix.Rotation(a, 3, 'Y'))))
            if i in (3, 5, 6): out += flower(p + d * .1, d, .09, hexc('#ffc21f'), hexc('#ff7a1a'), 6)
    out += pebbles([(-.74, -.2, .13), (.72, -.22, .14), (.5, .22, .1), (-.55, .25, .11), (0, -.36, .09)])
    return out


def saguaro():
    out = []

    def col(k, ridge, R):
        c = mix(hexc('#164f38'), hexc('#55a24c'), ridge ** 1.5)
        return mix(c, hexc('#1d4a36'), .35 * smooth(0, .8, noise(R, 3, 2)))

    def limb(path, rad, nrib, spines):
        path = np.asarray(path, float)
        # round the end into a dome
        d = unit(path[-1] - path[-2]); r = rad[-1]; end = path[-1]
        for a in (.35, .7, 1.05, 1.35, 1.52):
            path = np.vstack([path, end + d * r * math.sin(a)]); rad = list(rad) + [r * math.cos(a) + .004]
        out.append(tube('t', path, rad, col, nrib * 4, nrib, .2))
        A, B = frames(path)
        for i in range(1, len(path) - 2):
            for j in range(nrib):
                if (i + j) % spines: continue
                th = j * TAU / nrib
                n = A[i] * math.cos(th) + B[i] * math.sin(th)
                p = path[i] + n * rad[i] * .98
                for dv in (V(0, 0, .8), V(0, 0, -.7), np.cross(n, V(0, 0, 1)), -np.cross(n, V(0, 0, 1))):
                    out.append(spike('s', p, n + dv * .65, .11, .015, CREAM))

    z = np.linspace(0, 2.95, 17)
    limb(np.c_[z * 0, z * 0, z], list(np.interp(z, [0, .3, 1.6, 2.95], [.40, .35, .36, .32])), 11, 2)

    def arm(side, z0, x1, top):
        ctrl = []
        for t in np.linspace(0, 1, 7):           # elbow
            a = t * math.pi / 2
            ctrl.append((side * (.18 + (x1 - .18) * math.sin(a)), 0, z0 + .34 * (1 - math.cos(a))))
        for h in np.linspace(z0 + .34, top, 6)[1:]: ctrl.append((side * x1, 0, h))
        limb(ctrl, [.2] * 6 + [.215, .235, .235, .23, .22, .215], 8, 2)

    arm(-1, 1.25, .68, 2.55); arm(1, 1.72, .68, 2.95)
    for c, r in (((0, 0, 3.27), .19), ((-.68, 0, 2.77), .13), ((.68, 0, 3.17), .13)):
        p = V(*c)
        for k in range(4):
            a = k * TAU / 4 - .7; d = V(math.cos(a), math.sin(a), 0)
            out += flower(p + d * r * .6 + V(0, 0, -.06), d * .8 + V(0, 0, 1), r * .62, hexc('#fff6e6'), hexc('#ffbc1f'), 7)
        out += flower(p, V(0, -.25, 1), r * .75, hexc('#ff4f93'), hexc('#ffd23a'), 8)
    out += pebbles([(-.5, -.2, .2), (.45, -.3, .16), (.5, .25, .18), (-.3, .35, .13), (.1, -.45, .11)])
    return out


def boulder():
    def col(p, n):
        band = np.sin(p[:, 2] * 7.5 + 2.2 * noise(p, 1.1, 4))
        c = mix(hexc('#5d2c36'), hexc('#8e4038'), smooth(-.3, .3, band))
        c = mix(c, hexc('#3e2036'), smooth(.15, .7, noise(p, 2.4, 9)))
        return mix(c, hexc('#d98752'), smooth(.45, .85, n[:, 2]))
    out = [rock('m', (0, 0, 1.02), (1.15, 1.12, 1.22), col, 11, 18, 4, .1),
           rock('t', (-.12, .05, 1.97), (.78, .74, .68), col, 5, 12, 3, .12),
           rock('l', (-.72, -.55, .36), (.42, .42, .46), col, 2, 10, 3),
           rock('r', (.74, -.5, .28), (.36, .34, .36), col, 8, 10, 3),
           rock('s', (.5, .2, 1.75), (.5, .5, .42), col, 13, 9, 3)]
    # pale split down the face
    for path in ([(.1, 2.2), (-.05, 1.85), (.16, 1.55), (.02, 1.15), (.2, .8), (.1, .35)], [(.02, 1.15), (-.3, .95), (-.42, .62)]):
        tree = [BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()) for o in out[:2]]
        pts = []
        for (x0, z0), (x1, z1) in zip(path, path[1:]):
            for t in np.linspace(0, 1, 5)[:-1]:
                x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
                hits = [h[0] for h in (tr.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)))[0:1] for tr in tree) if h[0] is not None]
                if hits: pts.append((x, min(h.y for h in hits) - .004, z))
        rad = np.linspace(.06, .015, len(pts))
        out.append(tube('ck', pts, rad, hexc('#2a1020'), 4, flat=True))
    out += pebbles([(-.2, -1.0, .16), (.25, -1.05, .1), (.98, .2, .2), (-1.0, .35, .18)])
    return out


def wheel(c, r, rot=(0, 0, 0), broken=False):
    """Wheel in the XZ plane (axle along Y), then rotated about its centre."""
    out = []; wood, iron = hexc('#8a4f2a'), hexc('#3d3138')
    seg = 28; a1 = TAU * (.78 if broken else 1)

    def arc(rad, half, depth, col, start=-.3):
        A = np.linspace(start, start + a1, seg + (0 if broken else 1))
        R = [[(math.cos(a) * (rad + dr), dy, math.sin(a) * (rad + dr)) for dr, dy in ((-half, -depth), (half, -depth), (half, depth), (-half, depth))] for a in A]
        return rings('w', R, col, caps=True, flat=True)
    out += [arc(r * .9, r * .08, .075, wood), arc(r, r * .035, .09, iron)]
    for i in range(8):
        a = i * TAU / 8 + .1
        if broken and i == 5: continue
        d = V(math.cos(a), 0, math.sin(a))
        out.append(tube('sp', [d * .05, d * r * (.86 if not (broken and i == 4) else .5)], [.045, .032], hexc('#b9773f'), 6, flat=True))
    out += [tube('hub', [(0, -.14, 0), (0, .14, 0)], [r * .2, r * .2], wood, 10, flat=True),
            tube('cap', [(0, -.19, 0), (0, -.13, 0)], [r * .09, r * .11], iron, 8, flat=True)]
    o = join('wh', out)
    o.data.transform(Matrix.Translation(c) @ __import__('mathutils').Euler(rot).to_matrix().to_4x4()); o.data.update()
    return o


def wagon():
    out = []
    woods = [hexc(h) for h in ('#a96632', '#8c4e27', '#bb7a40', '#7d4524')]
    dark = hexc('#2b1a18')
    W, y0, y1 = .76, -1.5, 1.6
    for k, z in enumerate((.82, 1.04, 1.26)):           # side and end planks
        for x in (-W, W):
            out.append(box('pl', (x, (y0 + y1) / 2, z), (.05, (y1 - y0) / 2, .10), woods[(k + (x > 0)) % 4], bevel=.015))
        out.append(box('pf', (0, y0, z), (W + .05, .05, .10), woods[(k + 2) % 4], bevel=.015))
        out.append(box('pb', (0, y1, z), (W + .05, .05, .10), woods[k], bevel=.015))
    out.append(box('floor', (0, .05, .70), (W, 1.55, .05), woods[3]))
    for x in (-W - .04, W + .04):                        # iron corner straps
        for y in (y0 - .02, .05, y1):
            out.append(box('st', (x, y, 1.04), (.035, .05, .36), hexc('#3d3138'), bevel=.008))
    out.append(box('rail', (0, y0 - .03, 1.4), (W + .12, .08, .05), woods[2], bevel=.02))
    for y in (-1.05, 1.1):
        out.append(tube('axle', [(-.9, y, .56), (.9, y, .56)], [.07, .07], dark, 6, flat=True))
    q = math.pi / 2
    out += [wheel((-.93, -.92, .66), .66, (0, 0, q - .34)), wheel((.93, 1.02, .66), .66, (0, 0, q + .1)), wheel((-.93, 1.02, .66), .66, (0, 0, q - .1)),
            wheel((.62, -1.6, .53), .60, (-.20, .30, -.15), True)]
    out.append(tube('tongue', [(-.1, -1.5, .66), (-.35, -1.85, .09)], [.07, .055], woods[1], 6, flat=True))
    for dz, a in ((0, .5), (.06, -.9)):
        out.append(box('plank', (-.45 + dz * 5, -1.72, .07 + dz), (.42, .09, .035), woods[2], (0, 0, a * .5)))

    # canvas over hoops
    hoop = lambda u, y, s=1: (math.sin(u) * .91 * s, y, 1.36 + max(math.cos(u), -.2) ** 1 * 1.26 * s if math.cos(u) < 0 else 1.36 + math.cos(u) ** .7 * 1.3 * s)
    U = np.linspace(-1.571, 1.571, 25); Y = np.linspace(y0 + .06, y1 - .04, 29)
    hy = np.linspace(y0 + .06, y1 - .04, 5)
    R = []
    for y in Y:
        sag = 1 - .07 * math.sin((y - hy[0]) / (hy[1] - hy[0]) * math.pi) ** 2
        R.append([hoop(u, y, sag) for u in U])
    R = np.array(R)
    cloth = mix(hexc('#f7e6bd'), hexc('#d9b98a'), smooth(-.2, .7, noise(R, 2.2, 1)))
    cloth = mix(cloth, hexc('#fff5da'), (np.abs(np.sin((R[..., 1] - hy[0]) / (hy[1] - hy[0]) * math.pi)) < .3)[..., None][..., 0])
    patch = (np.abs(R[..., 1] - .9) < .3) & (np.abs(np.arange(25) - 7) < 4)[None]
    cloth[patch] = hexc('#c8553d')
    o = rings('canvas', R, cloth, caps=False, wrap=False)
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
    dead = []
    for f in bm.faces:
        p = f.calc_center_median(); n = float(noise(V(*p), 2.6, 5))
        if ((p.x + .5 * n * .5 - .55) ** 2 / .12 + (p.y + .35 + .3 * n) ** 2 / .3 + (p.z - 2.25) ** 2 / .3 < 1) or (p.y > 1.2 and p.x < -.3 and p.z < 1.75 + n * .4):
            dead.append(f)
    bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(o.data); bm.free(); out.append(o)
    for y in hy:
        out.append(tube('hoop', [hoop(u, y, 1.015) for u in U], [.04] * 25, woods[1], 6, flat=True))
    # front drape: gathered canvas ring around a dark opening
    for y, inner in ((y0 + .08, .56), (y1 - .06, .1)):
        rr = []
        for k in np.linspace(0, 1, 5):
            s = 1 - (1 - inner) * k
            rr.append([(math.sin(u) * .89 * s * (1 + .03 * k * math.sin(u * 14)),
                        y - .06 * k * (1 + math.sin(u * 14)) * (1 if y < 0 else -1),
                        1.42 + (hoop(u, y)[2] - 1.42) * (s + (1 - s) * .12)) for u in U])
        rr = np.array(rr)
        kk = np.linspace(0, 1, 5)[:, None]
        cc = mix(hexc('#f4dfb0'), hexc('#c99f6e'), kk * np.ones(25))
        cc[-1] = hexc('#a5683f')
        out.append(rings('drape', rr, cc, caps=False, wrap=False))
    out.append(box('dark', (0, y0 + .5, 1.78), (.62, .03, .36), dark))
    out.append(box('crate', (-.3, y0 + .28, 1.55), (.24, .22, .22), woods[2], (0, 0, .25), .03))
    out.append(ball('sack', (.3, y0 + .26, 1.55), (.26, .22, .28), hexc('#c9a46a'), 12, 9))
    out.append(tube('barrel', [(.0, y0 - .35, 0), (0, y0 - .35, .16), (0, y0 - .35, .34), (0, y0 - .35, .5)], [.2, .26, .26, .2], woods[0], 12, flat=True))
    for z in (.1, .4):
        out.append(tube('band', [(0, y0 - .35, z), (0, y0 - .35, z + .05)], [.265, .265], hexc('#3d3138'), 12, flat=True))
    return out


def log():
    """Petrified trunk in broken lengths: striped stone bark and agate end rings."""
    out = []
    edges = [-3.9, -2.47, -.95, .42, 1.93, 2.9, 3.9]
    for s, (a, b) in enumerate(zip(edges, edges[1:])):
        a += .035; b -= .035
        xs = np.linspace(a, b, max(int((b - a) / .13), 5)); seg = 28
        th = np.arange(seg) / seg * TAU
        cy, cz = .03 * math.sin(s * 2.1), .41 + .012 * math.cos(s * 1.7)
        ro = lambda x, t: .40 * (1 + .09 * noise(np.stack([x * np.ones_like(t), np.cos(t), np.sin(t)], -1), 2.3, 3) - .06 * (np.sin(t * 9 + x * 1.3) > .6))
        R = np.zeros((len(xs), seg, 3))
        for i, x in enumerate(xs):
            r = ro(x, th) * (.93 if i in (0, len(xs) - 1) else 1)
            R[i] = np.c_[np.full(seg, x), cy + r * np.cos(th) * 1.06, cz + r * np.sin(th)]
        swirl = R[..., 0] * 7.5 + 2.4 * noise(R, 1.7, 6) + 1.2 * noise(R, 4, 2)
        c = mix(hexc('#7a2b2a'), hexc('#d5622c'), smooth(-.35, .35, np.sin(swirl)))
        c = mix(c, hexc('#ffd08a'), smooth(.75, .95, np.sin(swirl * .55 + 1.3)))
        c = mix(c, hexc('#3d1d33'), smooth(.35, .6, noise(R, 2.6, 12)))
        c = mix(c, hexc('#4a2130'), .7 * (np.sin(th * 9 + R[..., 0] * 1.3) > .6))
        out.append(rings('trunk', R, c, caps=False))
        rcol = [hexc(h) for h in ('#5a2634', '#ffe2ad', '#e8793a', '#fff0cf', '#2f9c9a', '#f3b45c', '#7a2b2a')]
        for x, i, d in ((a, 0, -1), (b, len(xs) - 1, 1)):
            prev = R[i]
            if (s == 0 and d < 0) or (s == len(edges) - 2 and d > 0):
                ks, cols = (1, .86, .84, .68, .66, .5, .48, .3, .28, .13, .11, .01), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]
            else:
                ks, cols = (1, .72, .4, .01), [0, 1, 2, 4]
            E = [np.c_[np.full(seg, x + d * .012 * (1 - k)), cy + (prev[:, 1] - cy) * k, cz + (prev[:, 2] - cz) * k] for k in ks]
            out.append(rings('end', E, np.array([[rcol[j]] * seg for j in cols]), caps=False))
    for x, y, z, dx in ((-3.1, -.18, .72, -.25), (1.1, -.25, .7, .2)):
        out.append(tube('knot', [(x, y * .6, z - .12), (x + dx * .4, y, z + .06), (x + dx * .6, y - .03, z + .09)], [.15, .11, .09], hexc('#a8432a'), 8, flat=True))
    out += pebbles([(-2.47, -.36, .09), (-.9, -.4, .07), (1.9, -.38, .1), (3.0, -.4, .06), (.45, .38, .08)])
    return out


def ribs():
    out = []
    bone = lambda k, ridge, R: mix(hexc('#e2c490'), hexc('#fff3d2'), smooth(-.4, .7, noise(R, 3.5, 2)))
    bonec = lambda p, n: mix(hexc('#cfa977'), hexc('#fff1cc'), smooth(-.7, .6, n[:, 2] - .4 * n[:, 1] + .3 * noise(p, 4)))
    post = lambda p, n: mix(mix(hexc('#8d3f34'), hexc('#c46a43'), smooth(-.2, .2, np.sin(p[:, 2] * 9 + noise(p, 2) * 2))), hexc('#e8a368'), smooth(.4, .9, n[:, 2]))
    for side in (-1, 1):
        z = 0
        for i, (w, h) in enumerate(((.42, .55), (.33, .5), (.36, .48), (.28, .44), (.36, .34))):
            out.append(rock('po', (side * 4.25 + .03 * math.sin(i * 3), 0, z + h / 2), (w, w, h * .66), post, i + (side > 0) * 7 + 20, 12, 2, .1))
            z += h * .9
    # spine: a run of vertebrae, gently arched
    zs = lambda x: 2.13 + .1 * (1 - (x / 4.2) ** 2)
    n = 21
    for i in range(n):
        x = -4.2 + 8.4 * i / (n - 1); z = zs(x)
        out.append(rock('v', (x, 0, z), (.235, .25, .2), bonec, i, 6, 2, .08))
        out.append(tube('proc', [(x, .02, z + .1), (x + .02, .06, z + .28), (x + .05, .1, z + .38)], [.11, .065, .04], bone, 7))
        for s in (-1, 1):
            out.append(ball('wingb', (x, s * .22, z + .03), (.09, .12, .06), hexc('#f3dcab'), 8, 6))
    out.append(tube('cord', [(x, 0, zs(x)) for x in np.linspace(-4.2, 4.2, 24)], [.11] * 24, hexc('#8a5a44'), 8))
    # hanging ribs, tips at exactly 1.30
    xs = np.linspace(-3.66, 3.66, 17)
    for i, x in enumerate(xs):
        z = zs(x); s = -1 if x < 0 else 1
        for side in (-1, 1):
            path = []
            for t in np.linspace(0, 1, 11):
                path.append((x + s * .16 * t * t, side * (.1 + .34 * math.sin(t * math.pi * .85)), z - .02 - (z - .02 - 1.325) * t ** 1.15))
            rad = list(np.interp(np.linspace(0, 1, 11), [0, .15, .75, 1], [.11, .092, .075, .028]))
            if side > 0 and i % 2: path, rad = path[:8], rad[:7] + [.03]
            out.append(tube('rib', path, rad, bone, 6))
    # red warning rags tied to the low ends
    for i, x in enumerate(xs[1::3]):
        s = -1 if x < 0 else 1
        R = [[(x + s * .1 + dx * (1 - .5 * t) + .04 * math.sin(t * 5 + i), -.56 - .03 * math.sin(t * 7), 1.78 - .48 * t + (.06 if (t == 1 and dx == 0) else 0)) for dx in (-.16, 0, .16)] for t in np.linspace(0, 1, 6)]
        out.append(rings('rag', R, hexc('#e8323c'), caps=False, wrap=False, flat=True))
        out.append(ball('knot', (x + s * .1, -.52, 1.79), (.15, .1, .08), hexc('#b81f36'), 8, 5))
    low = min(v.co.z for o in out if o.name.startswith('rib') for v in o.data.vertices)
    for o in out:
        if o.name.startswith('rib'):
            for v in o.data.vertices:
                if v.co.z < 1.75: v.co.z += (1.30 - low) * (1.75 - v.co.z) / (1.75 - low)
    return out


def slab():
    """Ramp up to a long flat top, runs along +Y (three -Z)."""
    bands = [(.0, '#6e2f33'), (.30, '#b4533a'), (.55, '#e59a5c'), (.70, '#8c3b36'), (1.05, '#c9663f'),
             (1.38, '#f0b878'), (1.52, '#9c4438'), (1.82, '#d77c48'), (2.1, None)]
    levels, lc = [], []
    for (z, c), (z2, _) in zip(bands, bands[1:]):
        for zz, inset in ((z + .004, .06), (z + .05, 0), ((z + z2) / 2, -.012), (z2 - .004, 0)):
            levels.append((zz, inset)); lc.append(hexc(c))
    levels[-1] = (2.1 - .13, 0)
    xs = [-.98, -.9, -.84, -.74, -.62, -.5, -.38, -.26, -.14, -.05, .05, .14, .26, .38, .5, .62, .74, .84, .9, .98]
    Y = np.r_[0, np.arange(.5, 5.6, .5), 5.95, 6.0, np.arange(6.4, 25.9, .42), 25.95, 26.0]
    R, C = [], []
    top, lip, edge = hexc('#f6cd86'), hexc('#fff0bd'), hexc('#d98a4c')
    for yi, y in enumerate(Y):
        h = max(2.1 * min(y / 6, 1), .03)
        eb = min(.13, h * .3)
        ring, col = [], []
        side = []
        for i, ((z, inset), c) in enumerate(zip(levels, lc)):
            zz = min(z, h - eb - (len(levels) - 1 - i) * .0006)
            zz = max(zz, i * .0003)
            wob = .035 * float(noise(V(y, z, 0), 1.3, 3))
            side.append((1.05 - inset + wob - .015, zz, c * (1 + .12 * float(noise(V(y, z * 3, 1), 2, 8)))))
        for x, z, c in side: ring.append((-min(x, 1.05), y, z)); col.append(c)
        ring.append((-1.045, y, h - eb * .35)); col.append(lip)
        for x in xs:
            z = h - (.02 if abs(x) > .95 else 0)
            ring.append((x, y, z))
            if abs(x) > .8: c = lip
            else:
                c = mix(top, edge, .45 * smooth(.1, .8, float(noise(V(x, y * .6, 0), 1.6, 4))))
                if y > 6 and (y % 3.4) < .42: c = hexc('#a9553a')
            col.append(c)
        ring.append((1.045, y, h - eb * .35)); col.append(lip)
        for x, z, c in side[::-1]: ring.append((min(x, 1.05), y, z)); col.append(c)
        R.append(ring); C.append(col)
    out = [rings('s', R, C, caps=True)]
    for y0 in (.95, 2.65, 4.35):                               # chevrons pointing up the ramp
        for off, col in ((0, '#c25a34'), (.42, '#fff6d0')):
            S = np.array([[(x, y, 0) for x in (-.68, 0, .68)] for y in (y0 + off - .6, y0 + off - .18)], float)
            S[:, 1, 1] += .6; S[:, :, 2] = 2.1 * S[:, :, 1] / 6 + .014
            out.append(rings('chev', S, hexc(col), caps=False, wrap=False, flat=True))
    for i, (x, y, r) in enumerate(((-.94, 1.0, .12), (.94, 2.2, .14), (-.95, 8.5, .17), (.95, 13, .13), (-.93, 19, .15), (.9, 24, .18))):
        out.append(rock('rb', (x * 1.02, y, r * .5), (r, r * 1.3, r), STONE, i + 30, 8, 2))
    return out


# ---------- pickups (centred on origin) ----------
def egg():
    seg, row = 28, 22
    ph = np.linspace(.03, math.pi - .03, row); th = np.arange(seg) / seg * TAU
    z = -np.cos(ph) * .37
    r = np.sin(ph) * .285 * (1 - .14 * -np.cos(ph))
    R = np.stack([r[:, None] * np.cos(th), r[:, None] * np.sin(th), z[:, None] * np.ones(seg)], -1)
    c = mix(hexc('#f08a06'), hexc('#ffd417'), smooth(-.3, .2, z))[:, None] * np.ones((1, seg, 1))
    c = mix(c, hexc('#fff3a0'), smooth(.02, .3, z)[:, None] * np.ones(seg) * .55)
    g = np.random.default_rng(4)
    for i in range(16):
        zz = -.8 + 1.6 * (i + .5) / 16; t = i * 2.4 + g.uniform(-.3, .3)
        k = int(np.argmin(np.abs(z - zz * .37))); j = int(t / TAU * seg) % seg
        c = mix(c, hexc('#a4501a'), smooth(.05, .018, np.linalg.norm(R - R[k, j], axis=-1) / g.uniform(.8, 1.25)))
    for s in (1, -1):                        # painted glint, both faces
        d = np.linalg.norm(R - V(-.11 * s, -.22 * s, .15), axis=-1)
        c = mix(c, (1, 1, .92), smooth(.13, .05, d))
    return [rings('e', R, c)]


def magnet():
    red = lambda k, r, R: mix(hexc('#c4101c'), hexc('#ff3b36'), smooth(-.2, .35, R[..., 2]))
    path = [(-.215, 0, .17)] + [(-.215 * math.cos(a), 0, -.08 - .215 * math.sin(a)) for a in np.linspace(0, math.pi, 17)] + [(.215, 0, .17)]
    out = [tube('u', path, [.115] * len(path), red, 18)]
    for x in (-.215, .215):
        out.append(tube('tip', [(x, 0, .17), (x, 0, .19), (x, 0, .33), (x, 0, .35)], [.11, .125, .125, .1], hexc('#e8f2ff'), 18, flat=True))
        out.append(tube('tb', [(x, 0, .15), (x, 0, .19)], [.128, .128], hexc('#4a2a3c'), 18, flat=True))
    # little sparks between the poles
    for x0, z0 in ((0, .28),):
        pts = [(-.08, 0, .24), (.01, 0, .34), (-.01, 0, .26), (.08, 0, .36)]
        out.append(tube('zap', pts, [.014, .03, .03, .012], hexc('#ffe93a'), 6, flat=True))
    return out


def shield():
    """A scalloped teal shell crest with a gold rim."""
    M, K = 49, 7
    a = np.linspace(0, TAU, M)[:-1]

    def outline(t):          # heraldic shell: scalloped top, pointed base
        s, c = math.sin(t), math.cos(t)
        x = .34 * math.copysign(abs(s) ** .8, s)
        if c >= 0: z = .06 + .27 * c ** .55 + .045 * abs(math.sin(x / .34 * math.pi * 2.5 + math.pi / 2)) * c ** .25
        else: z = .06 - .43 * (-c) ** 1.15
        return V(x, 0, z)
    O = np.array([outline(t) for t in a]); ctr = V(0, 0, .02)
    out = []
    for face in (-1, 1):
        R, C = [], []
        for i in range(K):
            k = 1 - i / (K - 1) * .985
            P = ctr + (O - ctr) * k * .9
            ang = np.arctan2(P[:, 0], P[:, 2] + .4)
            ridge = np.abs(np.cos(ang * 6.5))
            P[:, 1] = face * (.06 + .09 * math.sin((1 - k) * math.pi / 2) + .035 * ridge ** .5 * math.sin(k * math.pi))
            R.append(P)
            C.append(mix(mix(hexc('#04686e'), hexc('#27e0c6'), ridge ** 1.5), hexc('#b8fff0'), .5 * (1 - k)))
        out.append(rings('sh', R, C, caps=False))
        pc = V(0, face * .17, .02)
        out.append(ball('pearl', pc, (.09, .06, .09), lambda P, R: mix(hexc('#ffd9a0'), hexc('#fffdf2'), smooth(-.5, .7, P[..., 2])), 14, 9))
    loop = np.vstack([O * .94 + ctr * .06, (O * .94 + ctr * .06)[:2]])
    out.append(tube('rim', loop, [.052] * len(loop), lambda k, r, R: mix(hexc('#e08a0c'), hexc('#ffe060'), smooth(-.2, .3, R[..., 2])), 10))
    return out


def boost():
    """Signal bars with a radio wave off the tallest."""
    out = []
    for i, (h, col) in enumerate(zip((.17, .3, .44, .6), ('#ff5a2a', '#ff9d12', '#ffd21a', '#b6ee22'))):
        x = -.27 + i * .18
        out.append(box('bar', (x, 0, -.35 + h / 2), (.073, .095, h / 2), hexc(col), bevel=.038))
    for rr, col in ((.14, '#37e6ff'), (.27, '#7deeff')):
        pts = [(-.09 - rr * math.cos(a), 0, .07 + rr * math.sin(a)) for a in np.linspace(math.radians(55), math.radians(140), 12)]
        out.append(tube('wave', pts, [.025] + [.048] * 10 + [.025], hexc(col), 10))
    out.append(ball('dot', (-.1, 0, .05), .07, hexc('#37e6ff'), 12, 8))
    return out


BUILD = {f.__name__: f for f in (barrel, prickly, saguaro, boulder, wagon, log, ribs, slab, egg, magnet, shield, boost)}
PICKUPS = ('egg', 'magnet', 'shield', 'boost')
AO = {'slab': (.7, .55), 'ribs': (.4, .55), 'wagon': (.7, .65), 'log': (.45, .7), 'saguaro': (.5, .65), 'boulder': (.7, .65)}


SIZE = {'barrel': (1.7, .9, .95), 'prickly': (1.8, .9, 1.05), 'saguaro': (1.8, .9, 3.4), 'boulder': (2.1, 2.0, 2.6),
        'wagon': (2.05, 3.4, 2.7), 'slab': (2.12, 26.0, 2.1)}


def build(name):
    before = set(bpy.data.objects)
    BUILD[name]()
    o = join(name, [x for x in bpy.data.objects if x not in before])
    if name in SIZE:
        co = np.array([v.co for v in o.data.vertices]); lo, hi = co.min(0), co.max(0)
        k = np.array(SIZE[name]) / (hi - np.maximum(lo, (-9, -9, 0)))
        o.data.transform(Matrix.Diagonal((*k, 1))); o.data.update()
    if name in PICKUPS:
        ao(o, .2, .45, ground=False, rays=20)
    else:
        d, s = AO.get(name, (.4, .65)); ao(o, d, s, rays=20)
    return o


def road():
    def col(p, n):
        c = mix(hexc('#b9794c'), hexc('#cf9260'), smooth(-.4, .5, noise(p, .7)))
        for x in (-1.15, 1.15): c = mix(c, hexc('#f0cf98'), (np.abs(p[:, 0] - x) < .08) & (p[:, 1] % 3 < 1.8))
        return mix(c, hexc('#e3ae6e'), np.abs(p[:, 0]) > 3.9)
    xs = np.r_[np.arange(-14, 14.1, 1.4), -3.9, -1.23, -1.15, -1.07, 1.07, 1.15, 1.23, 3.9]; xs.sort()
    ys = np.arange(-12, 70, .6)
    Vt = [(x, y, -.002) for y in ys for x in xs]; m = len(xs)
    F = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(len(ys) - 1) for j in range(m - 1)]
    return make('road', Vt, F, col)


names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
full = not names
names = names or list(BUILD)
objs = {n: build(n) for n in names}
if full:
    export('props.glb', list(objs.values()))
else:
    for o in objs.values(): print('ASSET', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris', [round(x, 2) for x in o.dimensions])
for o in objs.values():
    co = np.array([v.co for v in o.data.vertices]); print('BOUNDS', o.name, co.min(0).round(2), co.max(0).round(2))

# ---------- previews ----------
ground = road()
spots = {'barrel': (-4.6, -3), 'prickly': (-2.2, -3), 'log': (1.0, 6), 'saguaro': (.3, -1), 'boulder': (3.1, -1), 'wagon': (6.2, 0),
         'ribs': (0, 10), 'slab': (-8, 0), 'egg': (-1.4, -5.6), 'magnet': (-.3, -5.6), 'shield': (.9, -5.6), 'boost': (2.1, -5.6)}


def place(name, x, y, z=0):
    objs[name].location = (x, y, z + (.6 if name in PICKUPS else 0))


for n in objs: place(n, *spots[n])
preview(list(objs.values()) + [ground], 'props/lineup.png', (0, -21, 7.5), (0, 0, 1), (1600, 800), 50)
pk = [n for n in PICKUPS if n in objs]
if pk:
    for i, n in enumerate(pk): place(n, -1.5 + i, -5, 0)
    preview([objs[n] for n in pk] + [ground], 'props/pickups.png', (0, -12, 2), (0, -5, .55), (1200, 500), 70)
rest = [n for n in objs if n not in PICKUPS]
if rest:
    for n in rest:
        o = objs[n]; o.location = (0, 0, 0)
    cols = [n for n in rest if n not in ('log', 'ribs', 'slab')]
    for i, n in enumerate(cols): objs[n].location = ((i % 3 - 1) * 3.0, (i // 3) * 5, 0)
    preview([objs[n] for n in cols] + [ground], 'props/close.png', (3.5, -9.5, 4), (0, 1.5, .8), (1400, 900), 48)
if full:
    # road views: camera 3.6 up, items in lanes at about 10, 20, 35 m ahead of the runner (y = 0)
    def view(file, layout):
        for o in objs.values(): o.location = (0, -100, 0)
        used = []
        for n, lane, y in layout:
            o = objs[n]
            if o in used:
                o = o.copy(); bpy.context.scene.collection.objects.link(o)
            o.location = (lane * 2.3, y, .9 if n in PICKUPS else 0); used.append(o)
        preview(used + [ground], file, (0, -7, 3.6), (0, 8, .6), (1200, 760), 32)
        for o in used:
            if o.name not in objs: bpy.data.objects.remove(o)
    view('props/road_a.png', [('barrel', -1, 9), ('saguaro', 0, 12), ('egg', 1, 7), ('egg', 1, 9), ('prickly', 1, 17), ('boulder', -1, 22), ('wagon', 1, 30), ('log', 0, 38), ('magnet', 0, 6)])
    view('props/road_b.png', [('log', 0, 8), ('ribs', 0, 22), ('slab', -1, 28), ('shield', 0, 4), ('boost', 1, 4), ('wagon', 1, 36)])
    view('props/road_c.png', [('ribs', 0, 8), ('slab', 1, 13), ('prickly', -1, 16), ('boulder', 0, 25), ('saguaro', -1, 34)])
