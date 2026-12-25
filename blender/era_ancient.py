"""Ancient river-valley era -> assets/era-ancient.glb
blender -b --factory-startup --python-exit-code 1 --python blender/era_ancient.py [-- name ...]
With names it only builds and previews those (shots/eras/ancient/m_<name>.png); the GLB is written on a full run only.
Parts: helpers, hazards, scenery, far ring and gate."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from mathutils import Euler, Matrix

TAU = math.tau
rng = np.random.default_rng(11)
V = lambda *a: np.array(a, float)

LIME, SAND, SAND_D, OCHRE = [hexc(h) for h in ('#f0dcae', '#dcab68', '#b07a45', '#d98e36')]
GRANITE, GRANITE_D, BASALT, BASALT_L = [hexc(h) for h in ('#a8473a', '#6f2c2b', '#2b2734', '#4a4358')]
TURQ, TURQ_D, RED, GOLD, LAPIS, LINEN = [hexc(h) for h in ('#17b3a8', '#0c6f73', '#c2321f', '#ffbb26', '#1f3f9e', '#f6ecd2')]
CLAY, CLAY_D, CLAY_L, DARK = [hexc(h) for h in ('#c2623a', '#7e3524', '#e39560', '#33201c')]
LEAF, LEAF_D, LEAF_L, TRUNK, TRUNK_L, WOOD, WOOD_D = [hexc(h) for h in ('#3f9440', '#1e5c36', '#93bf3d', '#8a5a34', '#b98650', '#9a5a2c', '#5a331f')]
WATER, WATER_D = hexc('#35b7c4'), hexc('#146a86')


class B:
    """Parts gathered into one mesh: one colour per face (4th value = glow), smooth per face."""
    def __init__(s): s.V, s.F, s.C, s.S = [], [], [], []

    def add(s, verts, faces, colour, smooth=False):
        b = len(s.V); s.V += [tuple(map(float, v)) for v in verts]
        for i, f in enumerate(faces):
            c = colour[i] if isinstance(colour, list) else colour
            c = np.asarray(c, float)
            s.F.append([b + j for j in f]); s.C.append(np.r_[c[:3], c[3] if len(c) > 3 else 0]); s.S.append(smooth)

    def box(s, c, half, colour, rot=(0, 0, 0), top=(1, 1), shift=(0, 0)):
        """top: size of the upper face relative to the lower; shift moves it (battered walls, wedges)."""
        M = np.array(Euler(rot).to_matrix()); c = np.asarray(c, float)
        v = []
        for z, (tx, ty), (sx, sy) in ((-1, (1, 1), (0, 0)), (1, top, shift)):
            for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                v.append(c + M @ V(x * half[0] * tx + sx, y * half[1] * ty + sy, z * half[2]))
        s.add(v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], colour)

    def lathe(s, profile, seg, colour, at=(0, 0, 0), rot=None, smooth=False, flute=0, caps=True):
        """profile: [(radius, z)]; colour: one, or a list per band."""
        M = np.eye(3) if rot is None else np.array(Euler(rot).to_matrix())
        v = []
        for r, z in profile:
            for k in range(seg):
                a = TAU * (k + .5) / seg; rr = r * (1 - flute * (k % 2))
                v.append(np.asarray(at) + M @ V(math.cos(a) * rr, math.sin(a) * rr, z))
        F, C = [], []
        for i in range(len(profile) - 1):
            c = colour[i] if isinstance(colour, list) else colour
            for k in range(seg):
                j = (k + 1) % seg
                F.append((i * seg + k, i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k)); C.append(c)
        if caps:
            F.append(tuple(range(seg))[::-1]); C.append(colour[0] if isinstance(colour, list) else colour)
            F.append(tuple(range((len(profile) - 1) * seg, len(profile) * seg))); C.append(colour[-1] if isinstance(colour, list) else colour)
        s.add(v, F, C, smooth)

    def tube(s, path, rad, colour, seg=6, smooth=True):
        P = [V(*p) for p in path]; n = len(P)
        if not hasattr(rad, '__len__'): rad = [rad] * n
        v, a = [], None
        for i, p in enumerate(P):
            d = P[min(i + 1, n - 1)] - P[max(i - 1, 0)]; d /= np.linalg.norm(d) + 1e-9
            if a is None: a = np.cross(d, V(0, 0, 1) if abs(d[2]) < .9 else V(1, 0, 0))
            a = a - d * (a @ d); a /= np.linalg.norm(a) + 1e-9; b = np.cross(d, a)
            v += [p + (a * math.cos(TAU * k / seg) + b * math.sin(TAU * k / seg)) * rad[i] for k in range(seg)]
        F, C = [], []
        for i in range(n - 1):
            for k in range(seg):
                j = (k + 1) % seg
                F.append((i * seg + k, i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k)); C.append(colour[i] if isinstance(colour, list) else colour)
        F += [tuple(range(seg))[::-1], tuple(range((n - 1) * seg, n * seg))]
        C += [colour[0], colour[-1]] if isinstance(colour, list) else [colour, colour]
        s.add(v, F, C, smooth)

    def ball(s, c, r, colour, seg=9, row=6, rot=None, smooth=True):
        r = np.broadcast_to(np.asarray(r, float), 3)
        M = np.eye(3) if rot is None else np.array(Euler(rot).to_matrix())
        v = []
        for ph in np.linspace(.12, math.pi - .12, row):
            for k in range(seg):
                a = TAU * k / seg
                v.append(np.asarray(c) + M @ (r * V(math.sin(ph) * math.cos(a), math.sin(ph) * math.sin(a), -math.cos(ph))))
        F = [(i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k) for i in range(row - 1) for k in range(seg)]
        F += [tuple(range(seg))[::-1], tuple(range((row - 1) * seg, row * seg))]
        s.add(v, F, colour, smooth)

    def slabx(s, pts, x0, x1, colour):
        """polygon in (y, z) extruded along x"""
        n = len(pts)
        v = [(x, y, z) for x in (x0, x1) for y, z in pts]
        F = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        s.add(v, F, colour)

    def slaby(s, pts, y0, y1, colour):
        """polygon in (x, z) extruded along y"""
        n = len(pts)
        v = [(x, y, z) for y in (y0, y1) for x, z in pts]
        F = [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
        s.add(v, F, colour)

    def make(s, name, ao_d=.5, ao_s=.5):
        me = bpy.data.meshes.new(name); me.from_pydata(s.V, [], s.F)
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        from lib import _mat
        me.materials.append(_mat())
        me.polygons.foreach_set('use_smooth', s.S); me.update()
        col = []
        for p, c in zip(me.polygons, s.C):
            col += [np.r_[np.clip(c[:3], 0, 1), 1 - min(max(c[3], 0), 1)]] * p.loop_total
        at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        at.data.foreach_set('color', np.array(col, np.float32).ravel()); me.color_attributes.active_color = at
        if ao_s: ao(o, ao_d, ao_s, rays=20)
        return o


def jit(c, a=.08):
    return np.asarray(c) * (1 + rng.uniform(-a, a))


def band(b, x, y0, y1, z, h, cols, step, depth=.04, face=1):
    """a painted strip of alternating blocks on a wall facing +X (face=1) or -X"""
    n = max(1, int(round((y1 - y0) / step))); w = (y1 - y0) / n
    for i in range(n):
        b.box((x + face * depth / 2, y0 + w * (i + .5), z), (depth / 2, w * .5 - .012, h / 2), cols[i % len(cols)])


def bandy(b, y, x0, x1, z, h, cols, step, depth=.04, face=-1):
    """same on a wall facing -Y (or +Y with face=1)"""
    n = max(1, int(round((x1 - x0) / step))); w = (x1 - x0) / n
    for i in range(n):
        b.box((x0 + w * (i + .5), y + face * depth / 2, z), (w * .5 - .012, depth / 2, h / 2), cols[i % len(cols)])


# =============================================================== hazards
def jar(b, x, y, r, h, body, lean=0, lid=False):
    prof = [(.42, 0), (.78, .10), (1.0, .34), (.98, .46), (.90, .56), (.74, .66), (.46, .77), (.40, .86), (.56, .93), (.58, 1.0)]
    cols = [CLAY_D, body, body, TURQ, body, GOLD, body, body, LINEN]
    b.lathe([(k * r, z * h) for k, z in prof], 12, cols, at=(x, y, 0), rot=(0, lean, 0), smooth=True, caps=True)
    M = np.array(Euler((0, lean, 0)).to_matrix())
    top = V(x, y, 0) + M @ V(0, 0, h)
    b.lathe([(.44 * r, 0), (.30 * r, .012)], 12, DARK, at=top, rot=(0, lean, 0))
    if lid:
        b.lathe([(.6 * r, 0), (.45 * r, .05), (.12 * r, .08), (.14 * r, .13)], 12, [LAPIS, LAPIS, GOLD], at=top, rot=(0, lean, 0))
    for k in range(10):                                     # painted triangles round the shoulder
        a = TAU * k / 10
        p = V(x, y, 0) + M @ V(math.cos(a) * r * 1.005, math.sin(a) * r * 1.005, .40 * h)
        b.ball(p, (.04, .04, .065), LINEN if k % 2 else DARK, 4, 3)
    for side in (-1, 1):
        b.tube([V(x, y, 0) + M @ V(side * r * u, 0, h * z) for u, z in ((.52, .86), (.9, .84), (1.0, .72), (.82, .60))], .032, CLAY_L, 4)


def barrel():
    """clay jars"""
    b = B()
    jar(b, -.36, .02, .42, .80, CLAY, -.02, True)
    jar(b, .40, -.04, .37, .66, CLAY_L, .06)
    jar(b, .05, -.28, .19, .40, TURQ_D, 0)
    jar(b, .66, .22, .17, .42, RED, .12, True)
    b.lathe([(.17, 0), (.21, .09), (.14, .17)], 10, CLAY_D, at=(-.72, -.22, .02), rot=(1.2, 0, .5))
    for x, y in ((-.1, -.4), (.65, -.33), (-.58, -.34)):
        b.box((x, y, .025), (.07, .05, .02), CLAY, (0, 0, rng.uniform(0, 3)))
    return b.make('barrel')


def prickly():
    """broken column drum lying across a lane, with the chunk that split off"""
    b = B(); q = math.pi / 2
    prof = [(.38, -.74), (.45, -.70), (.45, -.54), (.43, -.52), (.43, -.36), (.45, -.34), (.45, -.14), (.41, -.12), (.41, .30), (.45, .32), (.45, .44), (.40, .50)]
    cols = [GRANITE_D, GOLD, GRANITE_D, TURQ, GOLD, RED, GOLD, GRANITE, GOLD, TURQ, GRANITE]
    b.lathe(prof, 20, cols, at=(-.13, 0, .46), rot=(0, q, 0), flute=.05)
    for x, d in ((-.88, -1), (.38, 1)):                     # end rosettes
        b.lathe([(.30, 0), (.22, .03)], 14, LINEN, at=(x, 0, .46), rot=(0, d * q, 0))
        b.lathe([(.16, 0), (.08, .055)], 10, LAPIS, at=(x, 0, .46), rot=(0, d * q, 0))
    b.lathe([(.31, 0), (.33, .30), (.27, .34)], 10, [GRANITE, SAND], at=(.66, -.06, 0), rot=(.0, .12, .3), flute=.1)
    b.lathe([(.16, 0), (.2, .16), (.12, .2)], 8, GRANITE, at=(.55, -.02, .36), rot=(.3, -.25, 0))
    for x, y, r in ((-.6, -.42, .1), (.3, -.4, .08), (.82, -.35, .07), (.1, .42, .09)):
        b.box((x, y, r * .6), (r, r * .8, r * .6), GRANITE, (.3, .2, rng.uniform(0, 3)), (.6, .7))
    b.V = [(x * .9, y * .9, z) for x, y, z in b.V]
    return b.make('prickly')


def log():
    """toppled painted column across the road"""
    b = B(); q = math.pi / 2
    edges = [-3.34, -1.72, -.2, 1.35, 2.9]
    for i, (a, c) in enumerate(zip(edges, edges[1:])):
        a += .03; c -= .03; L = c - a
        prof = [(.38, 0), (.405, .04), (.405, L * .12), (.37, L * .13), (.37, L * .2), (.405, L * .21), (.405, L * .27),
                (.375, L * .28), (.375, L * .72), (.405, L * .73), (.405, L * .86), (.37, L * .87), (.40, L - .04), (.37, L)]
        cols = [SAND, GOLD, GRANITE, TURQ, GRANITE, RED, GRANITE_D, GRANITE, GRANITE_D, GOLD, GRANITE, GRANITE, SAND]
        b.lathe(prof, 18, cols, at=(a, rng.uniform(-.03, .03), .405), rot=(0, q, 0), flute=.035)
        for side in (-1, 1):                                # gold eye-like glyphs on the face toward the runner
            if side > 0: continue
            for t, c2 in ((.4, LINEN), (.5, TURQ), (.6, LINEN)):
                b.box((a + L * t, -.385, .46), (.05, .02, .12 if c2 is TURQ else .07), c2)
    # base at one end, lotus capital at the other
    b.box((-3.62, 0, .41), (.26, .45, .41), SAND)
    b.box((-3.62, -.46, .41), (.18, .015, .28), TURQ)
    b.box((-3.62, -.48, .41), (.09, .012, .14), GOLD)
    b.lathe([(.38, 0), (.34, .2), (.40, .5), (.46, .8), (.43, .9)], 16, [GOLD, TURQ, GOLD, RED], at=(2.92, 0, .43), rot=(0, q, 0), flute=.14)
    b.box((3.86, 0, .43), (.05, .43, .43), LAPIS)
    for x, y in ((-1.74, -.38), (-.2, -.36), (1.4, -.38), (3.0, -.37), (-2.7, .38)):
        b.box((x, y, .06), (.11, .08, .06), SAND, (.2, .3, rng.uniform(0, 3)), (.6, .6))
    return b.make('log')


def ribs():
    """painted beam on two columns, cloths hanging to exactly 1.3"""
    b = B()
    for s in (-1, 1):
        x = s * 4.25
        b.box((x, 0, .14), (.36, .36, .14), LAPIS)
        b.lathe([(.26, .28), (.29, .42), (.29, .5), (.27, .52), (.27, 1.5), (.29, 1.52), (.29, 1.64), (.25, 1.66), (.25, 1.84), (.36, 2.12)], 14,
                [TURQ, GOLD, GOLD, LINEN, RED, GOLD, TURQ, GOLD, TURQ], at=(x, 0, 0), flute=.06)
        b.ball((x, 0, 2.6), (.14, .14, .1), GOLD)
    b.box((0, 0, 2.34), (4.55, .24, .2), RED)
    b.box((0, 0, 2.58), (4.62, .3, .05), GOLD)
    b.box((0, 0, 2.11), (4.55, .27, .035), GOLD)
    bandy(b, -.24, -4.5, 4.5, 2.34, .26, [TURQ, GOLD, LAPIS, LINEN], .3, .035)
    # winged sun at the middle
    b.lathe([(.25, 0), (.2, .08)], 18, glow(RED, .25), at=(0, -.27, 2.34), rot=(math.pi / 2, 0, 0))
    for s in (-1, 1):
        b.slaby([(s * .2, 2.42), (s * 1.25, 2.56), (s * 1.15, 2.40), (s * .9, 2.30), (s * .2, 2.24)], -.33, -.3, GOLD)
    # cloths
    xs = np.linspace(-3.45, 3.45, 9)
    for i, x in enumerate(xs):
        main, trim = ((RED, GOLD), (TURQ, LINEN), (LINEN, LAPIS))[(0, 1, 2, 1)[i % 4]]
        w = .34
        for j in range(5):
            u0, u1 = x - w + j * w * .4, x - w + (j + 1) * w * .4
            yy = -.06 + (.055 if j % 2 else -.02)
            z0 = 1.42
            b.add([(u0, yy, 2.1), (u1, -yy - .12, 2.1), (u1, -yy - .12, z0), (u0, yy, z0)], [(0, 1, 2, 3)], jit(main, .1))
            b.add([(u0, yy, z0), (u1, -yy - .12, z0), ((u0 + u1) / 2, -.06, 1.30)], [(0, 1, 2)], trim)
        b.box((x, -.14, 1.9), (w, .012, .05), trim)
        b.lathe([(.11, 0), (.07, .03)], 8, GOLD if main is not LINEN else RED, at=(x, -.14, 1.66), rot=(math.pi / 2, 0, 0))
    return b.make('ribs', .35, .35)


def falcon():
    """a great falcon with a gold collar; wingL/wingR are flapped by the game. Faces -Y."""
    body = B()
    body.ball((0, .04, 0), (.19, .36, .18), LAPIS, 14, 10)
    body.ball((0, -.10, -.05), (.155, .24, .13), LINEN, 12, 8)
    body.lathe([(.175, 0), (.19, .05), (.165, .1)], 14, [GOLD, TURQ], at=(0, -.20, .02), rot=(math.pi / 2, 0, 0), smooth=True)
    body.ball((0, -.33, .12), (.14, .15, .14), LAPIS, 14, 10)
    body.ball((0, -.37, .08), (.10, .11, .09), LINEN)
    body.tube([(0, -.44, .13), (0, -.53, .12), (0, -.58, .08), (0, -.585, .025)], [.065, .045, .028, .006], GOLD, 8)
    for s in (-1, 1):
        body.ball((s * .10, -.41, .15), .043, glow(GOLD, .7), 8, 6)
        body.ball((s * .12, -.44, .15), .02, DARK, 6, 5)
        body.tube([(s * .12, -.43, .12), (s * .14, -.38, .05), (s * .13, -.36, -.01)], [.022, .018, .005], DARK, 5)
        body.tube([(s * .08, .12, -.14), (s * .09, .06, -.24), (s * .09, -.02, -.27)], [.035, .025, .02], GOLD, 6)
    for i, a in enumerate((-.42, -.21, 0, .21, .42)):       # tail fan
        d = V(math.sin(a), math.cos(a), 0); p = V(0, .3, -.01 - .004 * abs(i - 2))
        sd = V(math.cos(a), -math.sin(a), 0) * .065
        body.add([p - sd * .4, p + sd * .4, p + d * .30 + sd, p + d * .36, p + d * .30 - sd], [(0, 1, 2, 3, 4)], TURQ if i % 2 else LAPIS)
        body.add([p + d * .26 + sd * .9 + V(0, 0, .004), p + d * .36 + V(0, 0, .004), p + d * .26 - sd * .9 + V(0, 0, .004)], [(0, 1, 2)], GOLD)
    body.V = [(x * 1.15, y * 1.05, z * 1.2) for x, y, z in body.V]
    root = body.make('ptero', .25, .35)
    out = [root]
    for s, name in ((1, 'wingL'), (-1, 'wingR')):
        w = B(); sh = V(s * .15, -.04, .05)
        P = lambda x, y, z=0: V(s * x, y, z + (y + .08) * .7)   # trailing edge raised, faces the runner
        w.tube([P(0, -.04), P(.22, -.11, .06), P(.46, -.07, .09), P(.72, -.01, .10)], [.075, .06, .045, .02], GOLD, 8)
        for i in range(6):                                  # secondaries
            x = .02 + i * .085
            z = .02 + i * .012
            w.add([P(x, -.07, z), P(x + .095, -.08, z), P(x + .12, .24 + i * .008, z - .02), P(x + .06, .30 + i * .008, z - .03), P(x + .01, .25, z - .02)],
                  [(0, 1, 2, 3, 4)], TURQ if i % 2 else LAPIS)
            w.add([P(x + .012, .2, z - .012), P(x + .11, .2, z - .012), P(x + .06, .315 + i * .008, z - .024)], [(0, 1, 2)], LINEN)
            w.add([P(x, -.075, z + .012), P(x + .095, -.085, z + .012), P(x + .09, .07, z + .006), P(x + .01, .07, z + .006)], [(0, 1, 2, 3)], RED if i % 2 else GOLD)
        for i in range(5):                                  # primaries, spread like fingers
            a = .15 + i * .29
            base = P(.48 + .04 * (4 - i), -.03 + .03 * i, .09 - .006 * i)
            d = P(math.cos(a), math.sin(a) * .8); sd = P(-math.sin(a), math.cos(a)) * .05
            L = .26 - .022 * i
            w.add([base - sd, base + sd, base + d * L * .75 + sd * .9, base + d * L, base + d * L * .75 - sd * .5], [(0, 1, 2, 3, 4)], LAPIS if i % 2 == 0 else TURQ_D)
        o = w.make(name, .2, .25)
        o.location = sh; o.parent = root; out.append(o)
    return out


def obelisk_shape(b, z0, h, w0, w1, stone, inset, gold_glow=.35):
    b.box((0, 0, z0 + h / 2), (w0, w0, h / 2), stone, top=(w1 / w0, w1 / w0))
    tip = w1 * 1.9
    b.box((0, 0, z0 + h + tip / 2), (w1, w1, tip / 2), glow(GOLD, gold_glow), top=(.04, .04))
    tilt = math.atan((w0 - w1) / h)
    for k, (dx, dy) in enumerate(((0, -1), (1, 0), (-1, 0), (0, 1))):
        for i, f in enumerate(np.linspace(.10, .88, 9)):
            w = w0 + (w1 - w0) * f
            p = (dx * (w + .008), dy * (w + .008), z0 + h * f)
            rot = (-dy * -tilt, -dx * tilt, 0)
            gh = h * .032
            c = [GOLD, inset, LINEN, GOLD, inset][i % 5]
            size = (.012 if dx else w * (.55 if i % 3 else .3), w * (.55 if i % 3 else .3) if dx else .012, gh * (1.0 if i % 2 else .6))
            b.box(p, size, c, rot)


def saguaro():
    """obelisk"""
    b = B()
    b.box((0, 0, .12), (.80, .45, .12), SAND)
    b.box((0, 0, .34), (.66, .42, .10), TURQ)
    b.box((0, 0, .47), (.60, .40, .035), GOLD)
    b.box((0, 0, 1.66), (.42, .34, 1.16), GRANITE, top=(.72, .75))
    b.box((0, 0, 3.06), (.305, .255, .24), glow(GOLD, .35), top=(.03, .03))
    b.box((0, 0, 2.77), (.325, .275, .05), LINEN)
    for i, z in enumerate(np.linspace(.72, 2.5, 7)):
        t = (z - .5) / 2.32
        yf = -(.34 * (1 - .25 * t)) - .012
        xf = .42 * (1 - .28 * t)
        c = [GOLD, TURQ, LINEN][i % 3]
        if i % 3 == 0:
            b.lathe([(.14, 0), (.11, .035)], 14, GOLD, at=(0, yf + .01, z), rot=(math.pi / 2, 0, 0))
            b.ball((0, yf - .03, z), .05, TURQ, 8, 5)
        elif i % 3 == 1:
            b.box((0, yf, z), (xf * .62, .014, .045), c)
            b.box((0, yf, z + .11), (xf * .14, .014, .06), c)
        else:
            for k in (-1, 0, 1):
                b.box((k * xf * .42, yf, z), (.035, .014, .09), c)
        for s in (-1, 1):
            b.box((s * (xf + .008), 0, z), (.012, .14, .05), c, (0, -s * .05, 0))
    return b.make('saguaro')


def boulder():
    """seated cat guardian in black stone on a painted plinth"""
    b = B()
    b.box((0, 0, .10), (1.05, 1.0, .10), SAND_D)
    b.box((0, 0, .45), (.94, .92, .26), LIME)
    b.box((0, 0, .74), (1.0, .97, .045), GOLD)
    bandy(b, -.92, -.9, .9, .46, .30, [TURQ, GOLD, RED, GOLD], .22)
    for s in (-1, 1):
        band(b, s * .94, -.88, .88, .46, .30, [TURQ, GOLD, RED, GOLD], .25, face=s)
    K = BASALT
    b.ball((0, .28, 1.20), (.66, .62, .52), K, 12, 9)                      # haunches
    b.ball((0, -.06, 1.42), (.44, .42, .66), K, 12, 9)                     # chest
    for s in (-1, 1):
        b.ball((s * .52, .25, 1.02), (.30, .46, .36), K)
        b.tube([(s * .24, -.28, 1.55), (s * .26, -.46, 1.15), (s * .27, -.52, .86)], [.17, .13, .12], K, 10)
        b.ball((s * .28, -.62, .85), (.17, .24, .11), K)
        for t in (-.07, .0, .07):
            b.box((s * .28 + t, -.83, .84), (.012, .03, .05), GOLD)
        b.tube([(s * .27, -.52, 1.0), (s * .27, -.52, 1.06)], .15, GOLD, 10)
    b.tube([(.55, .55, .9), (.85, .2, .88), (.82, -.35, .9), (.55, -.62, .9)], [.12, .11, .09, .07], K, 8)
    b.lathe([(.43, 0), (.38, .08), (.31, .17), (.27, .23)], 18, [GOLD, TURQ, GOLD], at=(0, -.11, 1.72), smooth=True)
    b.ball((0, -.50, 1.72), (.085, .06, .10), glow(RED, .4))
    b.ball((0, -.14, 2.15), (.40, .34, .31), K, 12, 9)                     # head
    b.ball((0, -.43, 2.04), (.19, .12, .11), BASALT_L)
    b.ball((0, -.545, 2.09), (.055, .03, .032), GOLD, 8, 5)
    for s in (-1, 1):
        b.ball((s * .165, -.435, 2.21), (.095, .05, .062), glow(hexc('#3dffd8'), .9), 10, 7, rot=(0, s * -.22, 0))
        b.ball((s * .165, -.482, 2.21), (.018, .012, .055), DARK, 6, 5)
        b.tube([(s * .09, -.47, 2.28), (s * .27, -.43, 2.30), (s * .35, -.33, 2.24)], .016, GOLD, 5)
        # ears
        b.add([(s * .09, -.2, 2.36), (s * .38, -.1, 2.30), (s * .34, -.14, 2.60), (s * .22, .02, 2.34)], [(0, 1, 2), (1, 3, 2), (3, 0, 2)], K)
        b.add([(s * .15, -.215, 2.38), (s * .33, -.15, 2.34), (s * .315, -.165, 2.53)], [(0, 1, 2)], GOLD)
        b.tube([(s * .37, -.16, 2.10), (s * .41, -.16, 2.0), (s * .40, -.16, 1.94)], [.02, .045, .015], GOLD, 7)
    b.ball((0, -.45, 2.36), (.06, .03, .085), GOLD)
    return b.make('boulder', .5, .45)


def wheel(b, c, r, seg=16):
    """axle along X"""
    ring = lambda rad, th, col: b.tube([(c[0], c[1] + math.cos(a) * rad, c[2] + math.sin(a) * rad) for a in np.linspace(0, TAU, seg + 1)], th, col, 5)
    ring(r - .06, .06, WOOD_D); ring(r - .14, .028, GOLD)
    for i in range(8):
        a = TAU * i / 8 + .2
        b.tube([c, (c[0], c[1] + math.cos(a) * (r - .1), c[2] + math.sin(a) * (r - .1))], .034, GOLD if i % 2 else RED, 5)
    b.tube([(c[0] - .12, c[1], c[2]), (c[0] + .12, c[1], c[2])], .13, TURQ, 10, False)
    b.ball((c[0] + .14 * (1 if c[0] > 0 else -1), c[1], c[2]), .07, GOLD, 8, 6)


def wagon():
    """royal chariot, parked, with a fringed parasol"""
    b = B()
    wheel(b, (-.90, .35, .74), .74); wheel(b, (.90, .35, .74), .74)
    b.tube([(-.95, .35, .74), (.95, .35, .74)], .06, WOOD_D, 8, False)
    b.box((0, .25, .80), (.68, .82, .07), WOOD)
    # the curved front shield, toward the runner
    front = []
    for u in np.linspace(-1, 1, 13):
        front.append((u * .70, -.57 - .30 * (1 - u * u) + .0, 1.66 + .24 * (1 - u * u)))
    for (x0, y0, z0), (x1, y1, z1) in zip(front, front[1:]):
        for lo, hi, c, off in ((0, .16, GOLD, .01), (.16, .66, RED, 0), (.66, .8, TURQ, .01), (.8, 1, GOLD, .015)):
            a0, a1 = .80 + (z0 - .80) * lo, .80 + (z1 - .80) * lo; b0, b1 = .80 + (z0 - .80) * hi, .80 + (z1 - .80) * hi
            b.add([(x0, y0 - off, a0), (x1, y1 - off, a1), (x1, y1 - off, b1), (x0, y0 - off, b0)], [(0, 1, 2, 3)], c)
    b.tube([(x, y - .02, z + .02) for x, y, z in front], .045, GOLD, 6)
    for s in (-1, 1):
        pts = [(s * .70, -.57, 1.66), (s * .71, .05, 1.62), (s * .71, .6, 1.34), (s * .70, 1.05, .95)]
        b.slabx([(-.57, .80), (-.57, 1.66), (.05, 1.62), (.6, 1.34), (1.05, .9), (1.05, .80)], s * .68, s * .72, RED)
        b.tube(pts, .045, GOLD, 6)
        b.lathe([(.22, 0), (.16, .05)], 14, GOLD, at=(s * .72, -.1, 1.22), rot=(0, s * math.pi / 2, 0))
        b.ball((s * .78, -.1, 1.22), .075, TURQ, 8, 6)
    b.lathe([(.26, 0), (.20, .08)], 18, glow(GOLD, .3), at=(0, -.875, 1.34), rot=(math.pi / 2, 0, 0))
    b.ball((0, -.96, 1.34), (.09, .05, .09), LAPIS)
    for s in (-1, 1):
        b.slaby([(s * .2, 1.42), (s * .62, 1.55), (s * .5, 1.36), (s * .2, 1.26)], -.90 + .05, -.90 + .08, TURQ)
    # pole and yoke resting on the ground
    b.tube([(0, -.55, .78), (0, -1.25, .55), (0, -1.75, .12)], .065, WOOD, 7)
    b.tube([(-.6, -1.68, .14), (0, -1.75, .17), (.6, -1.68, .14)], .055, GOLD, 7)
    # spears, quiver, chest
    for x, c in ((-.55, RED), (.55, TURQ)):
        b.tube([(x, .75, .85), (x * 1.15, 1.25, 2.45)], .028, WOOD_D, 5, False)
        b.lathe([(.06, 0), (.085, .08), (.005, .3)], 6, GOLD, at=(x * 1.15, 1.25, 2.45), rot=(-.3, 0, 0))
        b.add([(x * 1.12, 1.17, 2.2), (x * 1.14, 1.22, 2.42), (x * 1.14, 1.65, 2.24)], [(0, 1, 2)], c)
    b.box((-.25, .6, 1.12), (.28, .3, .26), LAPIS); b.box((-.25, .6, 1.4), (.31, .33, .04), GOLD)
    b.tube([(0, .25, .85), (0, .25, 2.36)], .05, GOLD, 8, False)
    # parasol
    n = 16
    for k in range(n):
        a0, a1 = TAU * k / n, TAU * (k + 1) / n
        P = lambda a, r, z: (math.cos(a) * r, .25 + math.sin(a) * r, z)
        c = RED if k % 2 else LINEN
        b.add([(0, .25, 2.64), P(a0, .55, 2.53), P(a1, .55, 2.53)], [(0, 1, 2)], c)
        b.add([P(a0, .55, 2.53), P(a0, .92, 2.27), P(a1, .92, 2.27), P(a1, .55, 2.53)], [(0, 1, 2, 3)], c)
        b.add([P(a0, .92, 2.27), P(a1, .92, 2.27), P((a0 + a1) / 2, .93, 2.09)], [(0, 1, 2)], GOLD if k % 2 else TURQ)
    b.ball((0, .25, 2.68), .075, GOLD, 8, 6)
    return b.make('wagon', .4, .45)


def slab():
    """temple ledge: ramp, then a painted terrace. Runs along +Y (three -Z)."""
    b = B()
    H, W = 2.1, 1.05
    top = lambda y: max(H * min(y / 6, 1), .02)
    deck, deck2, edge = hexc('#cc7f42'), hexc('#b96c38'), GOLD
    Y = [0, 1.5, 3, 4.5, 6] + [6 + 2 * i for i in range(1, 11)]
    for i, (a, c) in enumerate(zip(Y, Y[1:])):
        za, zc = top(a), top(c)
        col = deck if i % 2 else deck2
        for x0, x1, cl, up in ((-W, -.84, edge, 0), (-.84, -.72, TURQ, 0), (-.72, .72, col, 0), (.72, .84, TURQ, 0), (.84, W, edge, 0)):
            b.add([(x0, a, za), (x1, a, za), (x1, c, zc), (x0, c, zc)], [(0, 1, 2, 3)], cl)
        for s in (-1, 1):                                    # wall below, in painted registers
            x = s * W
            for f0, f1, cl, o in ((0, .14, SAND_D, .0), (.14, .72, LIME, -.03), (.72, .80, GOLD, 0), (.80, .93, TURQ, -.015), (.93, 1, GOLD, 0)):
                b.add([(x + s * o, a, za * f0), (x + s * o, c, zc * f0), (x + s * o, c, zc * f1), (x + s * o, a, za * f1)], [(0, 1, 2, 3)], cl)
    for s in (-1, 1):                                        # engaged pillars and painted panels
        for y in np.arange(7, 26, 3.0):
            b.box((s * (W - .03), y, .92), (.075, .2, .92), RED)
            b.box((s * (W - .02), y, 1.66), (.09, .27, .07), GOLD)
            if y + 1.5 < 26:
                b.box((s * (W - .02), y + 1.5, .87), (.02, .72, .48), TURQ_D)
                b.box((s * W, y + 1.5, .87), (.025, .3, .3), LAPIS)
                b.lathe([(.2, 0), (.15, .025)], 10, GOLD, at=(s * (W + .01), y + 1.5, .9), rot=(0, s * math.pi / 2, 0))
    b.add([(-W, 26, 0), (W, 26, 0), (W, 26, H), (-W, 26, H)], [(0, 1, 2, 3)], LIME)
    b.box((0, 26.0, 1.7), (W, .03, .12), TURQ)
    # ramp: chevrons and cross-cleats
    for k, y0 in enumerate((.7, 2.2, 3.7)):
        for off, cl in ((0, TURQ), (.5, LINEN)):
            a, m = y0 + off, y0 + off + .55
            z = lambda y: top(y) + .016
            for s in (-1, 1):
                b.add([(0, m, z(m)), (s * .62, a, z(a)), (s * .62, a + .26, z(a + .26)), (0, m + .26, z(m + .26))], [(0, 1, 2, 3)], cl)
    b.box((0, 6.0, H - .025), (W, .09, .035), GOLD)
    for y in np.arange(9.2, 25, 3.4):                        # sun discs set in the deck
        b.lathe([(.42, 0), (.40, .012)], 16, GOLD, at=(0, y, H - .004))
        b.lathe([(.24, 0), (.22, .014)], 14, TURQ_D, at=(0, y, H + .001))
    return b.make('slab', .5, .4)


# =============================================================== scenery (front faces +X)
def frond(b, root, az, lift, L, col, col2):
    d = V(math.cos(az), math.sin(az), 0); sd = V(-d[1], d[0], 0)
    pts = [V(*root) + d * L * t + V(0, 0, L * (lift * t - .95 * t * t)) for t in np.linspace(0, 1, 6)]
    for i in range(5):
        w0, w1 = .62 * math.sin(math.pi * (.08 + .92 * i / 5)), .62 * math.sin(math.pi * min(.08 + .92 * (i + 1) / 5, .999))
        w0 *= L / 3; w1 *= L / 3
        for s, c in ((-1, col), (1, col2)):
            # ragged leaflets: the outer edge sags and notches
            mid = (pts[i] + pts[i + 1]) / 2 + sd * s * (w0 + w1) * .28 - V(0, 0, .05 * L)
            b.add([pts[i], pts[i + 1], pts[i + 1] + sd * s * w1 - V(0, 0, w1 * .45), mid, pts[i] + sd * s * w0 - V(0, 0, w0 * .45)], [(0, 1, 2, 3, 4)], c)


def trunk(b, x, y, h, lean, az, crown=2.9, dates=True):
    d = V(math.cos(az), math.sin(az), 0)
    path = [V(x, y, -.3) + d * lean * t * t + V(0, 0, (h + .3) * t) for t in np.linspace(0, 1, 8)]
    b.tube(path, list(np.linspace(.27, .17, 8)), [TRUNK if i % 2 else TRUNK_L for i in range(7)], 7, False)
    for i in range(1, 7):
        b.lathe([(.29 - .016 * i, 0), (.20 - .012 * i, .16)], 7, TRUNK_L, at=path[i] - V(0, 0, .08), caps=False)
    t = path[-1]
    b.ball(t + V(0, 0, .1), (.28, .28, .34), LEAF_D, 7, 5)
    for i in range(9):
        frond(b, t + V(0, 0, .2), i * TAU / 9 + rng.uniform(-.2, .2), rng.uniform(.35, .85), crown * rng.uniform(.85, 1.05), LEAF if i % 3 else LEAF_L, LEAF_D if i % 2 else LEAF)
    for i in range(3):
        frond(b, t + V(0, 0, .35), i * TAU / 3 + 1, 1.35, crown * .7, LEAF_L, LEAF)
    if dates:
        for i in range(3):
            a = i * TAU / 3
            b.ball(t + V(math.cos(a) * .3, math.sin(a) * .3, -.28), (.15, .15, .3), OCHRE, 6, 5)


def palm():
    b = B(); trunk(b, 0, 0, 6.6, .9, 0, 3.1); return b.make('palm', .5, .35)


def palms():
    b = B()
    trunk(b, -.4, .1, 4.6, -1.0, 0, 2.3); trunk(b, .5, -.2, 3.2, .8, -.5, 2.0, False)
    for i in range(10):
        a = i * TAU / 10; r = 1.0
        for k in (-1, 0, 1):
            b.tube([(math.cos(a) * r, math.sin(a) * r, -.1), (math.cos(a + k * .25) * (r + .35), math.sin(a + k * .25) * (r + .35), .55)], [.07, .004], LEAF_L if k else LEAF, 3)
    return b.make('palms', .5, .35)


def reeds():
    b = B()
    for i in range(17):
        a, r = rng.uniform(0, TAU), math.sqrt(rng.uniform(0, 1)) * .75
        x, y = math.cos(a) * r, math.sin(a) * r; h = rng.uniform(1.0, 2.2)
        tip = V(x * 1.5 + rng.uniform(-.2, .2), y * 1.5 + rng.uniform(-.2, .2), h)
        b.tube([(x, y, -.1), (x * 1.15, y * 1.15, h * .6), tip], [.035, .028, .018], LEAF if i % 3 else LEAF_L, 3)
        if i % 2 == 0:                                       # papyrus head
            for k in range(7):
                an = k * TAU / 7
                e = tip + V(math.cos(an) * .3, math.sin(an) * .3, .16 + .08 * (k % 2))
                sd = V(-math.sin(an), math.cos(an), 0) * .045
                b.add([tip, e - sd, e + sd], [(0, 1, 2)], LEAF_L if k % 2 else hexc('#c9c24a'))
        else:
            b.add([(x - .05, y, 0), (x + .05, y, 0), (x * 2.2, y * 2.2, h * .55)], [(0, 1, 2)], LEAF_D)
    return b.make('reeds', .4, .4)


def pond():
    """stone-rimmed lily pool with a painted kerb"""
    b = B(); RX, RY = 2.7, 4.2
    n = 24
    def P(a, k, z):
        c, s = math.cos(a), math.sin(a)
        return (math.copysign(abs(c) ** .5, c) * (RX + k), math.copysign(abs(s) ** .5, s) * (RY + k), z)
    for i in range(n):
        a0, a1 = TAU * i / n, TAU * (i + 1) / n
        for k0, z0, k1, z1, c in ((.45, -.4, .45, .34, SAND), (.45, .34, 0, .34, LIME), (0, .34, 0, .12, TURQ if i % 2 else GOLD)):
            b.add([P(a0, k0, z0), P(a1, k0, z0), P(a1, k1, z1), P(a0, k1, z1)], [(0, 1, 2, 3)], c)
        b.add([(0, 0, .16), P(a0, -.7, .16), P(a1, -.7, .16)], [(0, 1, 2)], glow(WATER_D, .15))
        b.add([P(a0, -.7, .16), P(a0, 0, .16), P(a1, 0, .16), P(a1, -.7, .16)], [(0, 1, 2, 3)], glow(WATER, .12))
    for x, y, r, fl in ((-.9, 1.2, .55, True), (.8, -.6, .48, False), (.2, 2.6, .42, True), (-.4, -2.2, .6, True), (1.3, 1.1, .35, False), (-1.4, -.4, .3, False)):
        a0 = rng.uniform(0, TAU)
        ring = [(x, y, .19)] + [(x + math.cos(a0 + t) * r, y + math.sin(a0 + t) * r, .19) for t in np.linspace(0, TAU * .88, 9)]
        b.add(ring, [(0, i, i + 1) for i in range(1, 9)], LEAF)
        if fl:
            for k in range(8):
                an = k * TAU / 8
                b.add([(x, y, .24), (x + math.cos(an - .3) * .17, y + math.sin(an - .3) * .17, .34), (x + math.cos(an) * .28, y + math.sin(an) * .28, .42),
                       (x + math.cos(an + .3) * .17, y + math.sin(an + .3) * .17, .34)], [(0, 1, 2, 3)], glow(hexc('#ff9ec4') if k % 2 else LINEN, .15))
            b.ball((x, y, .33), .08, GOLD, 6, 4)
    for x, y in ((-2.3, 3.3), (-2.4, -3.1), (2.1, -3.6)):     # reed tufts in the corners
        for i in range(6):
            dx, dy = rng.uniform(-.35, .35), rng.uniform(-.35, .35); h = rng.uniform(.9, 1.6)
            b.tube([(x + dx, y + dy, 0), (x + dx * 1.8, y + dy * 1.8, h)], [.04, .008], LEAF_L if i % 2 else LEAF, 3)
    return b.make('pond', .3, .25)


def brazier():
    b = B()
    b.box((0, 0, .02), (.55, .55, .3), SAND)
    b.box((0, 0, .5), (.34, .34, .2), LIME)
    b.box((0, -.345, .5), (.22, .01, .11), TURQ); b.box((.345, 0, .5), (.01, .22, .11), TURQ)
    b.box((0, 0, .73), (.42, .42, .045), RED)
    b.lathe([(.16, .76), (.11, 1.35), (.14, 1.6), (.5, 1.88), (.56, 1.98), (.5, 2.0)], 12, [GOLD, TURQ, BASALT, GOLD, GOLD], caps=True)
    b.lathe([(.44, 2.0), (.3, 2.08), (.05, 2.1)], 10, [glow(hexc('#ff5a12'), 1), glow(hexc('#ffb02a'), 1)])
    for i, (x, y, r, h) in enumerate(((0, 0, .26, .8), (.18, .08, .15, .55), (-.17, .05, .14, .48), (.02, -.19, .13, .5), (-.05, .18, .12, .4))):
        b.lathe([(r * .6, 2.02), (r, 2.02 + h * .3), (r * .55, 2.02 + h * .62), (.01, 2.02 + h)], 6,
                [glow(hexc('#ff4a0a'), .9), glow(hexc('#ff8a12'), 1), glow(hexc('#ffd046'), 1)], at=(x, y, 0), caps=False)
    return b.make('brazier', .35, .35)


def lotus_column(b, x, y, h, r, z0=0, seg=12):
    """painted column with a flaring lotus capital"""
    b.lathe([(r * 1.5, z0 - .1), (r * 1.4, z0 + .3), (r * 1.05, z0 + .4)], seg, [SAND, SAND], at=(x, y, 0))
    s = h - z0
    zs = lambda t: z0 + s * t
    b.lathe([(r * .92, zs(.05)), (r * 1.06, zs(.14)), (r, zs(.30)), (r * .99, zs(.34)), (r * .95, zs(.55)), (r * .94, zs(.59)), (r * .9, zs(.72)),
             (r * .96, zs(.73)), (r * .96, zs(.76)), (r * .86, zs(.77)), (r * 1.5, zs(.93)), (r * 1.55, zs(.95))], seg,
            [RED, LIME, TURQ, LIME, GOLD, LIME, GOLD, RED, GOLD, TURQ, GOLD], at=(x, y, 0), flute=.05)
    for k in range(seg // 2 if seg > 8 else 0):               # petals on the capital
        a = TAU * (k * 2 + 1) / seg if seg > 8 else (k - 1) * .9
        d = V(math.cos(a), math.sin(a), 0); sd = V(-d[1], d[0], 0) * r * .34
        p = V(x, y, zs(.775)) + d * r * .9; q = V(x, y, zs(.945)) + d * r * 1.6
        b.add([p - sd * .5, p + sd * .5, (p + q) / 2 + sd + d * .03, q, (p + q) / 2 - sd + d * .03], [(0, 1, 2, 3, 4)], LAPIS if k % 2 else LEAF)
    b.box((x, y, zs(.975)), (r * 1.25, r * 1.25, s * .025), SAND)


def column():
    b = B()
    b.box((0, 0, -.15), (1.0, 1.0, .35), SAND_D)
    lotus_column(b, 0, 0, 7.2, .55, .2, 16)
    b.box((0, 0, 7.45), (.45, .45, .25), LIME)
    b.lathe([(.55, 7.7), (.3, 8.0), (.42, 8.2)], 10, [GOLD, glow(GOLD, .3)])
    b.ball((0, 0, 8.5), .36, glow(hexc('#ff9b2a'), .7), 10, 7)
    return b.make('column', .6, .45)


def temple():
    """columned hall facing +X, about 7 deep, 13 long, 8 high"""
    b = B()
    b.box((-.3, 0, .0), (3.7, 6.7, .5), SAND)
    b.box((-.3, 0, .62), (3.5, 6.5, .14), LIME)
    for i in range(3):                                        # steps
        b.box((3.5 + i * .35, 0, .5 - i * .2), (.2, 2.0, .12), LIME)
    b.box((-2.4, 0, 3.4), (1.2, 6.1, 2.65), LIME)             # back hall
    # painted inner wall
    band(b, -1.2, -6.0, 6.0, 1.25, .5, [RED, GOLD], 1.0)
    band(b, -1.2, -6.0, 6.0, 4.9, .45, [TURQ, GOLD, LAPIS, GOLD], 1.5)
    for i, y in enumerate((-3.3, 3.3)):
        b.box((-1.17, y, 3.0), (.03, .66, 1.25), [TURQ_D, RED][i % 2])
        figure(b, -1.13, y, 1.9, 2.1, i)
    b.box((-1.17, 0, 2.3), (.04, .9, 1.55), DARK)
    b.box((-1.13, 0, 2.0), (.02, .62, 1.2), glow(hexc('#ff9a2e'), .65))
    for y in (-5.4, -3.3, -1.3, 1.3, 3.3, 5.4):
        lotus_column(b, 2.0, y, 5.9, .42, .72, 8)
    b.box((.0, 0, 6.3), (2.8, 6.45, .4), LIME)
    band(b, 2.8, -6.45, 6.45, 6.15, .28, [TURQ, RED, TURQ, GOLD], 1.3)
    band(b, 2.8, -6.45, 6.45, 6.5, .1, [GOLD], 3)
    b.box((0, 0, 6.82), (3.0, 6.65, .12), RED)
    b.box((0, 0, 7.18), (3.0, 6.65, .25), LIME, top=(1.14, 1.06))   # flared cornice
    band(b, 3.3, -6.8, 6.8, 7.28, .2, [TURQ, LAPIS], 1.15)
    b.box((0, 0, 7.5), (3.45, 7.05, .08), GOLD)
    b.lathe([(.7, 0), (.55, .12)], 16, glow(GOLD, .35), at=(2.85, 0, 6.35), rot=(0, math.pi / 2, 0))
    for s in (-1, 1):
        b.slabx([(s * .6, 6.55), (s * 2.6, 6.7), (s * 2.3, 6.35), (s * .6, 6.1)], 2.82, 2.9, TURQ)
    for s in (-1, 1):                                         # painted end walls
        for z, h, c in ((1.3, .22, RED), (4.6, .2, TURQ), (4.95, .08, GOLD)):
            b.box((-2.4, s * 6.12, z), (1.19, .03, h), c)
        b.box((-2.4, s * 6.12, 3.0), (.7, .03, 1.1), TURQ_D)
        b.box((-2.4, s * 6.16, 3.0), (.28, .02, .28), GOLD, (0, math.pi / 4, 0))
    return b.make('temple', .9, .4)


def figure(b, x, y, z, h, i=0):
    """a flat painted attendant on a wall facing +X: own design, frontal, holding a sun"""
    skin, cloth = (CLAY, LINEN) if i % 2 == 0 else (hexc('#e3a24e'), GOLD)
    P = lambda u, v: (y + u * h, z + v * h)
    for pts, c, dx in (
        ([P(-.10, 0), P(.10, 0), P(.07, .22), P(-.07, .22)], skin, 0),
        ([P(-.17, .2), P(.17, .2), P(.085, .45), P(-.085, .45)], cloth, .008),
        ([P(-.09, .45), P(.09, .45), P(.17, .68), P(-.17, .68)], skin, 0),
        ([P(-.15, .63), P(.15, .63), P(.09, .70), P(-.09, .70)], GOLD, .012),
        ([P(-.13, .70), P(.13, .70), P(.10, .86), P(0, .9), P(-.10, .86)], DARK, .004),
        ([P(-.065, .71), P(.065, .71), P(.065, .83), P(-.065, .83)], skin, .016),
        ([P(.14, .66), P(.27, .80), P(.23, .83), P(.11, .71)], skin, .006),
        ([P(-.14, .66), P(-.27, .80), P(-.23, .83), P(-.11, .71)], skin, .006),
        ([P(-.085, .93), P(0, .90), P(.085, .93), P(.085, .99), P(0, 1.03), P(-.085, .99)], GOLD, .006),
    ):
        b.slabx(pts, x - .02, x + dx + .015, c)


def wall():
    """painted precinct wall, 9 m long, facing +X"""
    b = B()
    b.box((0, 0, 1.7), (.55, 4.5, 2.2), LIME, top=(.7, 1))
    x = .55
    b.box((.52, 0, .5), (.08, 4.5, .55), RED)
    band(b, .6, -4.45, 4.45, 1.2, .2, [GOLD, TURQ], .34)
    for i, y in enumerate((-3.0, 0, 3.0)):
        b.box((.50, y, 2.3), (.05, 1.18, .9), [TURQ, LINEN, TURQ][i])
        figure(b, .57, y - .52, 1.45, 1.6, i)
        figure(b, .57, y + .52, 1.45, 1.6, i + 1)
        b.lathe([(.22, 0), (.17, .04)], 14, glow(GOLD, .25), at=(.55, y, 3.0), rot=(0, math.pi / 2, 0))
    for y in (-4.35, -1.5, 1.5, 4.35):
        b.box((.48, y, 1.8), (.14, .16, 2.0), RED)
        b.box((.5, y, 3.75), (.19, .23, .12), GOLD)
    b.box((0, 0, 3.98), (.46, 4.55, .1), RED)
    b.box((0, 0, 4.2), (.46, 4.55, .13), LIME, top=(1.35, 1.01))
    b.box((0, 0, 4.37), (.66, 4.62, .05), GOLD)
    for y in np.arange(-4.2, 4.3, .7):
        b.ball((.0, y, 4.55), (.2, .2, .2), TURQ, 8, 5)
    return b.make('wall', .7, .4)


def house():
    """two-storey mud-brick house with a striped awning and market jars, facing +X"""
    b = B()
    wallc, wall2 = hexc('#e8b878'), hexc('#f2d9a8')
    b.box((-.6, 0, 1.55), (2.0, 2.9, 2.05), wallc, top=(.95, .97))
    b.box((-.6, 0, 3.68), (2.05, 2.95, .13), RED)
    b.box((-1.3, -.9, 4.8), (1.25, 1.75, 1.05), wall2, top=(.94, .95))
    b.box((-1.3, -.9, 5.92), (1.3, 1.82, .1), TURQ)
    for y in np.arange(-2.6, 2.7, .65):                        # roof beam ends
        b.lathe([(.09, 0), (.08, .25)], 6, WOOD_D, at=(1.3, y, 3.35), rot=(0, math.pi / 2, 0))
    b.box((1.36, -.9, 1.1), (.05, .72, 1.1), TURQ); b.box((1.39, -.9, 1.02), (.04, .52, 1.0), DARK)
    for y, z in ((1.3, 2.6), (-2.1, 2.6)):
        b.box((1.37, y, z), (.05, .45, .42), LINEN); b.box((1.41, y, z), (.03, .34, .31), glow(hexc('#ffa332'), .55))
        b.box((1.45, y, z), (.02, .025, .31), WOOD_D)
    for y in (-1.6, -.2):
        b.box((-.02, y, 4.85), (.04, .26, .34), glow(hexc('#ffa332'), .55))
    for i in range(8):                                         # awning
        y0, y1 = .2 + i * .34, .2 + (i + 1) * .34
        c = RED if i % 2 else LINEN
        b.add([(1.33, y0, 2.45), (1.33, y1, 2.45), (2.65, y1, 1.95), (2.65, y0, 1.95)], [(0, 1, 2, 3)], c)
        b.add([(2.65, y0, 1.95), (2.65, y1, 1.95), (2.66, (y0 + y1) / 2, 1.66)], [(0, 1, 2)], c)
    for y in (.3, 2.85):
        b.tube([(2.58, y, -.1), (2.58, y, 1.97)], .06, WOOD, 6, False)
    b.box((2.0, 1.55, .45), (.45, 1.1, .06), WOOD)
    for y in (.6, 2.5):
        b.box((2.0, y, .18), (.35, .06, .25), WOOD_D)
    for i, y in enumerate((.75, 1.3, 1.9, 2.4)):
        b.lathe([(.1, .5), (.22, .7), (.2, .85), (.09, .98), (.13, 1.04)], 8, [CLAY, [TURQ, GOLD, RED, LAPIS][i], CLAY_L, CLAY_D], at=(2.0, y, 0))
    for y, r in ((-2.3, .34), (-2.85, .24), (-1.95, .2)):
        b.lathe([(r * .5, -.05), (r, r * 1.2), (r * .9, r * 1.9), (r * .45, r * 2.4), (r * .6, r * 2.7)], 10, [CLAY, CLAY_L, CLAY, CLAY_D], at=(1.75, y, 0))
    b.box((-.6, -2.92, 1.4), (1.7, .04, .14), TURQ); b.box((-.6, 2.92, 1.4), (1.7, .04, .14), TURQ)
    for s in (-1, 1):                                          # shuttered windows and paint on the end walls
        for x in (-1.45, .25):
            b.box((x, s * 2.87, 2.35), (.42, .05, .46), LINEN); b.box((x, s * 2.91, 2.35), (.31, .03, .35), glow(hexc('#ffa332'), .4))
            b.box((x, s * 2.94, 2.35), (.025, .02, .35), WOOD_D)
        b.box((-.6, s * 2.93, .45), (1.85, .04, .45), CLAY)
        for i in range(5):
            b.box((-1.9 + i * .65, s * 2.9, 3.2), (.17, .03, .17), [TURQ, RED][i % 2], (0, math.pi / 4, 0))
    return b.make('house', .7, .45)


def colossus():
    """colossal seated king of stone on a throne, facing +X"""
    b = B()
    S, S2, skin = hexc('#d89a5c'), LIME, hexc('#c4744a')
    b.box((.2, 0, .45), (2.6, 2.5, .95), S)
    band(b, 2.8, -2.45, 2.45, .95, .5, [TURQ, GOLD, RED, GOLD], .45, .08)
    b.box((.2, 0, 1.5), (2.7, 2.6, .12), GOLD)
    b.box((-.9, 0, 3.0), (1.15, 1.8, 1.4), S2)                        # throne
    b.box((-1.75, 0, 5.6), (.4, 1.6, 2.6), S2, top=(1, .8))
    for s in (-1, 1):
        b.box((-.9, s * 1.82, 3.0), (.9, .04, 1.0), TURQ_D)
        b.box((-.9, s * 1.87, 3.0), (.5, .03, .55), GOLD)
    for s in (-1, 1):
        b.box((1.5, s * .62, 2.75), (.45, .48, 1.2), S, top=(.82, .9))  # shins
        b.box((1.95, s * .62, 1.82), (.75, .45, .22), S, top=(.8, .9))  # feet
        b.box((1.5, s * .62, 2.3), (.47, .5, .1), GOLD)
        b.box((.55, s * .66, 4.2), (1.35, .55, .48), S)                 # thighs
    b.box((.75, 0, 4.55), (1.0, 1.28, .2), LINEN)                       # kilt
    b.box((1.9, 0, 3.6), (.08, .36, 1.0), GOLD, top=(1, .55))
    band(b, 1.99, -.3, .3, 3.0, .2, [TURQ, RED], .2)
    b.box((-.35, 0, 5.6), (.72, 1.0, 1.25), skin, top=(1.1, 1.35))      # torso
    b.lathe([(1.35, 0), (1.1, .3), (.75, .55), (.5, .65)], 18, [GOLD, TURQ, GOLD], at=(-.3, 0, 6.35))
    for s in (-1, 1):
        b.tube([(-.4, s * 1.42, 6.6), (-.2, s * 1.58, 5.3), (.55, s * 1.28, 4.9), (1.55, s * .75, 4.9)], [.46, .36, .33, .26], skin, 10)
        b.tube([(-.3, s * 1.53, 5.95), (-.28, s * 1.55, 5.65)], .41, GOLD, 10)
        b.box((1.75, s * .72, 4.86), (.35, .28, .16), skin)
    b.tube([(-.3, 0, 6.8), (-.25, 0, 7.4)], .42, skin, 10)
    b.ball((-.15, 0, 7.85), (.72, .68, .82), skin, 16, 11)
    for s in (-1, 1):                                                   # face
        b.box((.52, s * .25, 7.98), (.06, .17, .075), LINEN); b.box((.585, s * .25, 7.98), (.02, .075, .075), DARK)
        b.box((.55, s * .26, 8.13), (.05, .24, .04), DARK)
        # headcloth lappets
        b.slaby([(-.7, 8.3), (-.05, 8.3), (.25, 6.75), (-.6, 6.75)], s * .62, s * 1.0, GOLD)
        for k in range(3):
            z = 7.05 + k * .38
            b.box((-.22 - k * .08, s * 1.015, z), (.36 - k * .02, .012, .07), LAPIS)
            b.box((.17 - k * .09, s * .81, z), (.04, .2, .07), LAPIS)
    b.box((.56, 0, 7.73), (.12, .1, .19), skin, top=(.6, .6))
    b.box((.56, 0, 7.43), (.04, .24, .05), RED)
    b.box((.4, 0, 6.95), (.13, .15, .42), LAPIS, top=(1.4, 1.4))        # beard
    b.ball((-.4, 0, 8.3), (.8, .9, .55), GOLD, 16, 8)
    b.box((.28, 0, 8.45), (.2, .72, .13), LAPIS)
    for k in range(3):                                                  # tall triple crown, gold sun
        y = (k - 1) * .42
        b.box((-.45, y, 9.25 - abs(k - 1) * .2), (.14, .18, .7 - abs(k - 1) * .2), [LINEN, TURQ, RED][k], top=(.8, .5))
    b.lathe([(.48, 0), (.36, .14)], 18, glow(GOLD, .45), at=(.0, 0, 9.15), rot=(0, math.pi / 2, 0))
    return b.make('colossus', .9, .4)


def stele():
    """a tall hero obelisk on a stepped base"""
    b = B()
    b.box((0, 0, .1), (1.9, 1.9, .5), SAND)
    b.box((0, 0, .85), (1.45, 1.45, .3), LIME)
    b.box((0, 0, 1.25), (1.2, 1.2, .1), TURQ)
    obelisk_shape(b, 1.35, 11.5, .9, .55, GRANITE, TURQ, .55)
    for s in (-1, 1):
        for t in (-1, 1):
            b.ball((s * 1.55, t * 1.55, .85), .28, GOLD, 8, 6)
    return b.make('stele', .8, .4)


def guardian():
    """roadside couchant ram-lion on a plinth, facing +X"""
    b = B()
    b.box((0, 0, .25), (1.6, .7, .55), LIME)
    band(b, 1.6, -.66, .66, .42, .3, [TURQ, GOLD, RED], .22)
    for s in (-1, 1):
        bandy(b, s * .7, -1.5, 1.5, .42, .3, [TURQ, GOLD, RED, GOLD], .3, face=s)
    b.box((0, 0, .86), (1.7, .78, .07), GOLD)
    S = hexc('#cf8e55')
    b.ball((-.55, 0, 1.4), (.85, .5, .52), S, 12, 9)
    b.ball((.2, 0, 1.5), (.62, .44, .55), S, 12, 9)
    for s in (-1, 1):
        b.ball((-.8, s * .42, 1.25), (.5, .22, .36), S, 8, 6)
        b.tube([(.45, s * .3, 1.25), (1.0, s * .3, 1.05), (1.55, s * .3, 1.03)], [.19, .14, .13], S, 8)
    b.tube([(.35, 0, 1.75), (.62, 0, 2.2)], [.33, .27], S, 10)
    b.ball((.75, 0, 2.33), (.38, .3, .3), S, 10, 8)
    b.ball((1.05, 0, 2.24), (.2, .18, .17), S, 8, 6)
    for s in (-1, 1):
        b.tube([(.66, s * .26, 2.52), (.36, s * .42, 2.55), (.33, s * .48, 2.2), (.62, s * .48, 2.06), (.8, s * .45, 2.24)], [.13, .13, .11, .08, .03], GOLD, 8)
        b.ball((1.04, s * .17, 2.36), .05, glow(TURQ, .5), 6, 5)
    b.slaby([(.1, 2.3), (.55, 2.45), (.7, 1.5), (-.05, 1.6)], -.34, .34, LAPIS)
    b.lathe([(.26, 0), (.2, .1)], 14, glow(hexc('#ff6a20'), .5), at=(.62, -.05, 2.88), rot=(math.pi / 2, 0, 0))
    # a cedar mast with a pennant stands behind each
    b.tube([(-1.95, 0, -.2), (-1.95, 0, 6.6)], [.11, .06], WOOD, 6, False)
    b.lathe([(.11, 6.6), (.18, 6.8), (.02, 7.15)], 6, glow(GOLD, .4), at=(-1.95, 0, 0))
    for k, c in enumerate((RED, GOLD, TURQ)):
        z0, z1 = 6.4 - k * .9, 6.4 - (k + 1) * .9
        w = lambda z: .8 - .15 * (6.4 - z) / 2.7
        b.add([(-1.95, 0, z0), (-1.95, w(z0), z0 - .08), (-1.95, w(z1), z1 - .08), (-1.95, 0, z1)], [(0, 1, 2, 3)], c)
    return b.make('guardian', .5, .45)


# =============================================================== gate and far ring
def gate():
    """painted pylon gate: opening 12 wide, 7.8 high; front toward -Y"""
    b = B()
    for s in (-1, 1):
        cx = s * 8.6
        b.box((cx, 0, -.2), (2.75, 1.9, .35), SAND_D)
        b.box((cx, 0, 5.2), (2.6, 1.6, 5.2), LIME, top=(.82, .7))
        # relief on the face
        for f in (-1,):
            yat = lambda z: f * (1.6 - .48 * z / 10.4 + .03)
            tilt = f * math.atan(.48 / 10.4)
            def plate(x, z, hx, hz, c, out=0):
                b.box((x, yat(z) + f * out, z), (hx, .04, hz), c, (tilt, 0, 0))
            plate(cx, 1.0, 2.2, .35, RED)
            for i in range(8): plate(cx - 1.92 + i * .55, 1.55, .2, .14, TURQ if i % 2 else GOLD)
            plate(cx, 5.0, 1.55, 2.9, TURQ_D)
            plate(cx, 5.0, 1.38, 2.72, TURQ, .02)
            # a great sun bird in the panel
            plate(cx, 4.2, .28, 1.2, GOLD, .07)
            plate(cx, 5.65, .25, .28, RED, .09)
            for k in range(4):
                for t in (-1, 1):
                    b.box((cx + t * (.78 - k * .05), yat(5.0 - k * .45) + f * .06, 5.05 - k * .46), (.62 - k * .09, .03, .17), [GOLD, LINEN, RED, LAPIS][k], (tilt, t * -.22, 0))
            b.lathe([(.55, 0), (.45, .09)], 18, glow(GOLD, .4), at=(cx, yat(6.75), 6.75), rot=(-f * math.pi / 2, 0, 0))
            for i in range(6): plate(cx - 1.55 + i * .62, 8.6, .22, .3, [LAPIS, RED][i % 2], .0)
            plate(cx, 9.25, 2.0, .14, GOLD)
        b.box((cx, 0, 10.55), (2.2, 1.18, .15), RED)
        b.box((cx, 0, 11.0), (2.2, 1.18, .32), LIME, top=(1.16, 1.2))
        b.box((cx, 0, 11.4), (2.6, 1.46, .09), GOLD)
        # corner rolls
        for t in (-1, 1):
            for u in (-1, 1):
                b.tube([(cx + u * 2.6, t * 1.6, 0), (cx + u * 2.13, t * 1.12, 10.45)], .14, GOLD, 6, False)
        # flag masts
        b.tube([(s * 6.4, -1.9, 0), (s * 6.4, -1.55, 13.4)], .13, WOOD, 6, False)
        b.add([(s * 6.4, -1.55, 13.3), (s * 6.4, -1.58, 12.3), (s * 3.9, -1.55, 12.55)], [(0, 1, 2)], RED if s < 0 else TURQ)
        # fire bowls on top
        b.lathe([(.3, 11.45), (.75, 11.95), (.8, 12.05)], 10, [BASALT, GOLD], at=(cx, 0, 0))
        for x, r, h in ((0, .5, 1.3), (.3, .28, .9), (-.3, .26, .8)):
            b.lathe([(r * .7, 12.0), (r, 12.0 + h * .3), (.02, 12.0 + h)], 6, [glow(hexc('#ff5a10'), 1), glow(hexc('#ffc23a'), 1)], at=(cx + x, 0, 0), caps=False)
    # lintel
    b.box((0, 0, 8.25), (6.6, 1.0, .45), LIME)
    for f in (-1,):
        bandy(b, f * 1.0, -6.0, 6.0, 8.25, .5, [TURQ, GOLD, RED, GOLD], .6, .06, f)
    b.box((0, 0, 8.82), (6.6, 1.05, .13), GOLD)
    b.box((0, 0, 9.2), (6.55, 1.0, .25), LIME, top=(1.0, 1.25))
    b.box((0, 0, 9.5), (6.6, 1.3, .06), RED)
    for f in (-1,):
        b.lathe([(.95, 0), (.75, .2)], 22, glow(hexc('#ff5a22'), .55), at=(0, f * 1.15, 9.5), rot=(-f * math.pi / 2, 0, 0))
        for t in (-1, 1):
            for k, c in enumerate((GOLD, TURQ, LAPIS)):
                x1 = 4.6 - k * .9
                b.slaby([(t * .8, 9.85 - k * .32), (t * x1, 10.3 - k * .4), (t * (x1 - .5), 9.98 - k * .42), (t * .8, 9.55 - k * .3)], f * 1.12 - .06, f * 1.12 + .06, c)
    return b.make('gate', .9, .35)


def pyramid():
    """far: stepped-faced great pyramid with a gilded cap, two companions"""
    b = B()
    def one(cx, cy, half, h, n, rot=0):
        for i in range(n):
            t0 = i / n
            z = h * t0; dz = h / n
            w = half * (1 - t0); w1 = half * (1 - (i + 1) / n)
            c = mix(hexc('#e0a35c'), hexc('#f6d491'), (i % 2) * .7 + rng.uniform(0, .3))
            top = (w1 + (w - w1) * .35) / w
            if i >= n - 3: c, = [glow(GOLD, .4)]
            b.box((cx, cy, z + dz / 2), (w, w, dz / 2), c, (0, 0, rot), (top, top))
    one(0, 0, 55, 70, 22, .5)
    one(72, 22, 32, 41, 14, .35)
    one(-64, 30, 24, 30, 11, .65)
    b.box((0, 0, 1), (100, 55, 4), hexc('#c98a4c'))
    return b.make('pyramid', 6, .25)


def ziggurat():
    """far: temple mountain with painted terraces, a great stair and a lit shrine"""
    b = B()
    tiers = [(44, 34, 14), (35, 27, 12), (27, 21, 11), (20, 16, 10), (13, 11, 9)]
    z = -2
    for i, (w, d, h) in enumerate(tiers):
        c = [hexc('#c9764a'), hexc('#dd9458'), hexc('#c9764a'), hexc('#e8ac68'), hexc('#2f8f96')][i]
        b.box((0, 0, z + h / 2), (w, d, h / 2), c, top=(.93, .93))
        yf = -d * .94
        for k in range(int(w / 4)):
            x = -w * .84 + (k + .5) * (w * 1.68 / int(w / 4))
            if abs(x) > 8:
                b.box((x, -d * .975, z + h * .45), (.9, 1.0, h * .42), hexc('#a3543a'), (-.0, 0, 0))
        b.box((0, 0, z + h + .5), (w * .97, d * .97, .8), [TURQ, GOLD, LAPIS, RED, GOLD][i])
        z += h + 1
    # stair up the middle
    n = 26
    for k in range(n):
        t = k / n
        b.box((0, -42 + 30 * t, t * (z - 9) - 1), (6.5 - 2.5 * t, 2.2, 1.6 + t), hexc('#f2cd8e') if k % 2 else hexc('#d99e62'))
    b.box((0, 0, z + 4), (8, 7, 4), LINEN)
    for x in (-6, -3, 3, 6):
        b.box((x, -7.4, z + 3.6), (.6, .6, 3.6), RED)
    b.box((0, -7.3, z + 3), (2, .4, 3), glow(hexc('#ffa326'), .9))
    b.box((0, 0, z + 8.8), (9.5, 8.5, .9), GOLD)
    b.box((0, 0, z + 11), (6, 5.5, 2), TURQ, top=(.6, .6))
    b.ball((0, 0, z + 15), 2.4, glow(GOLD, .6), 10, 7)
    for s in (-1, 1):
        for x, y, zz in ((s * 33, -26, 27), (s * 19, -16, 49)):
            b.lathe([(1.2, 0), (2.2, 2), (2.3, 2.4)], 8, BASALT, at=(x, y, zz - 1))
            b.lathe([(1.8, 2.3), (2.1, 3.6), (.05, 7.5)], 6, [glow(hexc('#ff6010'), 1), glow(hexc('#ffc040'), 1)], at=(x, y, zz - 1), caps=False)
    return b.make('ziggurat', 4, .3)


def acropolis():
    """far: a temple city on a mesa, obelisks and colonnades"""
    b = B()
    b.box((0, 0, 9), (52, 18, 12), hexc('#c58650'), top=(.86, .8))
    b.box((0, 0, 21.6), (45, 15, .8), TURQ)
    b.box((-8, 0, 25), (24, 10, 3), LIME)
    for x in np.arange(-30, 15, 5.5):
        b.lathe([(1.5, 28), (1.3, 40), (2.3, 42.5)], 8, [LINEN, RED], at=(x, -7, 0))
    b.box((-8, -1, 44), (25, 9, 1.7), LIME)
    b.box((-8, -1, 46.2), (25.6, 9.6, .7), RED)
    b.box((-8, 1, 34), (22, 5, 9), hexc('#a85a3c'))
    b.box((-8, -4.2, 33), (3, .5, 6), glow(hexc('#ffa030'), .8))
    for x, h in ((24, 42), (34, 30), (-42, 36)):
        b.box((x, -5, 21 + h / 2), (2.2, 2.2, h / 2), GRANITE, top=(.6, .6))
        b.box((x, -5, 21 + h + 2), (1.32, 1.32, 2.4), glow(GOLD, .55), top=(.05, .05))
    for x in (40, 46, -48):
        b.tube([(x, -6, 20), (x + 1, -6, 33)], [1.0, .6], TRUNK, 5, False)
        for i in range(7):
            frond(b, (x + 1, -6, 33), i * TAU / 7, .7, 9, LEAF, LEAF_D)
    return b.make('acropolis', 4, .25)


HAZARDS = dict(barrel=barrel, prickly=prickly, log=log, ribs=ribs, ptero=falcon, saguaro=saguaro, boulder=boulder, wagon=wagon, slab=slab)
SCENERY = dict(palm=palm, palms=palms, reeds=reeds, pond=pond, brazier=brazier, column=column, temple=temple, wall=wall, house=house,
               colossus=colossus, stele=stele, guardian=guardian, gate=gate, pyramid=pyramid, ziggurat=ziggurat, acropolis=acropolis)
BUILD = {**HAZARDS, **SCENERY}


def main():
    want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    names = want or list(BUILD)
    if want == ['hazards']: names = list(HAZARDS)
    if want == ['scenery']: names = list(SCENERY)
    built = {}
    for n in names:
        o = BUILD[n](); built[n] = o if isinstance(o, list) else [o]
    everything = [o for l in built.values() for o in l]
    if not want:
        export('era-ancient.glb', everything)
        return
    os.makedirs(os.path.join(ROOT, 'shots', 'eras', 'ancient'), exist_ok=True)
    for n, objs in built.items():
        bpy.context.view_layer.update()
        pts = np.array([o.matrix_world @ v.co for o in objs for v in o.data.vertices])
        lo, hi = pts.min(0), pts.max(0)
        print('BOUNDS', n, 'x', lo[0].round(2), hi[0].round(2), 'y', lo[1].round(2), hi[1].round(2), 'z', lo[2].round(2), hi[2].round(2),
              'tris', sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons))
        c = (lo + hi) / 2; r = np.linalg.norm(hi - lo) / 2
        side = n in SCENERY and n not in ('gate', 'pyramid', 'ziggurat', 'acropolis', 'brazier', 'palm', 'palms', 'reeds')
        d = V(1.0, -.6, .45) if side else V(.45, -1.0, .42)
        d /= np.linalg.norm(d)
        preview(objs, f'eras/ancient/m_{n}.png', tuple(c + d * r * 2.9), tuple(c), (600, 500), 50)


main()
