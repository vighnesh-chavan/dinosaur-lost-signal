"""Medieval kingdom, 1200 AD -> assets/era-medieval.glb
blender -b --factory-startup --python-exit-code 1 --python blender/era_medieval.py [-- name ...]
With names: only those are built and previewed. Without: everything is built and exported.
Blender axes: Z up, -Y is the game's +Z (towards the player). Roadside buildings face +X, far models face -Y."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from mathutils import Matrix, Euler
import random

TAU = math.tau
SHOTS = os.path.join(ROOT, 'shots', 'medieval'); os.makedirs(SHOTS, exist_ok=True)
H = hexc
WOOD, WOOD_D, WOOD_L, TIMBER = H('#9a653a'), H('#63402a'), H('#c08a50'), H('#4a3125')
IRON, STEEL, STEEL_D = H('#4a4d58'), H('#b9c2d0'), H('#7d8798')
STONE, STONE_D, STONE_L = H('#a9a39a'), H('#77746f'), H('#cfc6b6')
CREAM, PLASTER2, RED, RED_D = H('#f3e4bf'), H('#e8c99a'), H('#c9352c'), H('#8e2226')
BLUE, GOLD, STRAW, STRAW_D = H('#2e55a8'), H('#f0b43a'), H('#e9bd4f'), H('#b98a32')
TILE, TILE_D, SLATE, THATCH = H('#b4503a'), H('#8c3a30'), H('#4f5f80'), H('#b8893f')
LEAF, LEAF_D, LEAF_L, PINE, PINE_D = H('#4f8a32'), H('#35662b'), H('#7fae3c'), H('#2f6440'), H('#21482f')
GRASS, DIRT, SACK = H('#6f9a3a'), H('#7a5a3c'), H('#c9ab78')
WARM, FLAME = H('#ffb347'), H('#ffd27a')


def g(c, a=1.0): return glow(c, a)


class B:
    """Parts gathered into one mesh. Colour: 3 values, or 4 with glow."""
    def __init__(s, seed=1, shade=(.62, 1.6), lift=0.0):
        s.lift = lift; s.V, s.F, s.C, s.S, s.U = [], [], [], [], set(); s.r = random.Random(seed); s.shade = shade

    def add(s, V, F, col, smooth_=False, jit=.0, up=False):
        b = len(s.V); s.V += [tuple(map(float, v)) for v in V]
        if up: s.U.update(range(len(s.F), len(s.F) + len(F)))
        for f in F:
            c = np.asarray(col, float)
            if jit:
                c = c.copy(); c[:3] *= 1 + s.r.uniform(-jit, jit)
            s.F.append([b + i for i in f]); s.C.append(np.append(c[:3], c[3] if len(c) > 3 else 0)); s.S.append(smooth_)

    def box(s, c, h, col, rot=(0, 0, 0), jit=.06, taper=1.0):
        M = Euler(rot).to_matrix()
        V = [Vector(c) + M @ Vector((x * h[0] * (taper if z > 0 else 1), y * h[1] * (taper if z > 0 else 1), z * h[2]))
             for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
        s.add(V, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], col, jit=jit)

    def beam(s, a, b, w, col, d=None, jit=.08):
        a, b = Vector(a), Vector(b); e = b - a; q = e.to_track_quat('Z', 'Y')
        s.box((a + b) / 2, (w, d or w, e.length / 2), col, tuple(q.to_euler()), jit)

    def lathe(s, prof, col, at=(0, 0, 0), seg=12, rot=(0, 0, 0), smooth_=False, jit=.0, sq=(1, 1), phase=0.0):
        """prof: [(radius, z)...] revolved; col: colour or list with one per band."""
        M = Euler(rot).to_matrix(); n = len(prof)
        V = [Vector(at) + M @ Vector((r * math.cos(TAU * k / seg + phase) * sq[0], r * math.sin(TAU * k / seg + phase) * sq[1], z))
             for r, z in prof for k in range(seg)]
        for i in range(n - 1):
            F = [[i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k] for k in range(seg)]
            s.add_shared(V, F, col[i] if isinstance(col, list) else col, smooth_, jit)
        for i, flip in ((0, True), (n - 1, False)):
            if prof[i][0] > .005:
                f = [i * seg + k for k in range(seg)]
                s.add([V[v] for v in f], [list(range(seg))[::-1] if flip else list(range(seg))], (col[min(i, n - 2)] if isinstance(col, list) else col))

    def add_shared(s, V, F, col, smooth_, jit):
        used = sorted({i for f in F for i in f}); m = {v: k for k, v in enumerate(used)}
        s.add([V[i] for i in used], [[m[i] for i in f] for f in F], col, smooth_, jit)

    def extrude(s, pts, y0, y1, col, jit=0.0):
        """polygon in (x, z), extruded along y."""
        n = len(pts); V = [(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts]
        F = [list(range(n))[::-1], [n + i for i in range(n)]] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
        s.add(V, F, col, jit=jit)

    def blob(s, c, r, col, sub=2, rough=.18, smooth_=True, jit=0.0):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); bm.verts.index_update()
        r = np.broadcast_to(np.array(r, float), 3)
        V = [np.array(c) + np.array(v.co) * r * (1 + s.r.uniform(-rough, rough)) for v in bm.verts]
        F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
        s.add(V, F, col, smooth_, jit)

    def obj(s, name):
        o = make(name, s.V, s.F, (1, 1, 1))
        me = o.data
        assert len(me.polygons) == len(s.F)
        me.polygons.foreach_set('use_smooth', s.S)
        for i in s.U:
            if me.polygons[i].normal.z < 0: me.polygons[i].flip()
        me.update()
        cols = np.zeros((len(me.loops), 4), np.float32); lo, hi = s.shade
        zmin = min(v[2] for v in s.V)
        for p in me.polygons:
            c = s.C[p.index]; up = p.normal.z
            for li in p.loop_indices:
                z = me.vertices[me.loops[li].vertex_index].co.z
                k = lo + (1 - lo) * float(smooth(0, 1, (z - max(zmin, 0)) / hi)) if c[3] == 0 else 1
                if c[3] == 0 and up < -.5: k *= .72
                cols[li] = (*np.clip(c[:3] * k, 0, 1), 1 - max(c[3], s.lift))
        at = me.color_attributes['Col']; at.data.foreach_set('color', cols.ravel()); me.color_attributes.active_color = at
        return o


# ============================================================ hazards (front is -Y)
def barrel_part(b, x, y, z, r, h, wood=WOOD, rot=(0, 0, 0), seg=14):
    M = Euler(rot).to_matrix()
    prof = [(r * .78, 0), (r * .93, h * .2), (r, h * .5), (r * .93, h * .8), (r * .78, h)]
    b.lathe(prof, wood, (x, y, z), seg, rot, jit=.16)
    for f, rr in ((.08, .84), (.3, .985), (.7, .985), (.92, .84)):
        b.lathe([(r * rr, h * f - .028), (r * rr + .022, h * f), (r * rr, h * f + .028)], IRON, (x, y, z), seg, rot)
    top = Vector((x, y, z)) + M @ Vector((0, 0, h))
    b.lathe([(r * .66, -.005), (r * .66, .008)], WOOD_L, top, seg, rot)


def h_barrel():
    b = B(2, (.6, .7), .07)
    barrel_part(b, -.42, 0, 0, .43, .92, WOOD)
    barrel_part(b, .43, .02, 0, .41, .84, H('#a8713c'))
    # red band and a brass tap so they read at a glance
    b.lathe([(.438, .38), (.45, .46), (.438, .54)], RED, (-.42, 0, 0), 14)
    b.lathe([(.418, .34), (.43, .42), (.418, .50)], RED, (.43, .02, 0), 14)
    b.beam((.43, -.38, .25), (.43, -.47, .25), .035, GOLD)
    return b.obj('barrel')


def bale(b, c, h, rot=0.0, cuts=3):
    """a ragged straw bale tied with dark twine"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True); bm.verts.index_update()
    M = Matrix.Rotation(rot, 3, 'Z'); V = []
    for v in bm.verts:
        p = np.array(v.co); soft = 1 - .09 * max(0, np.sum(np.abs(p) > .99) - 1)
        q = p * np.array(h) * soft * (1 + b.r.uniform(-.05, .05))
        V.append(Vector(c) + M @ Vector(q))
    F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    for f in F:
        b.add([V[i] for i in f], [list(range(len(f)))], mix(STRAW, H('#ffe07a') if b.r.random() > .5 else STRAW_D, b.r.random()))
    for dx in (-.5, .5):
        x = dx * h[0]
        for y, z, hy, hz in ((-h[1] - .012, 0, .012, h[2]), (h[1] + .012, 0, .012, h[2]), (0, h[2] + .004, h[1], .014)):
            b.box(Vector(c) + M @ Vector((x, y, z)), (.028, hy, hz), WOOD_D, (0, 0, rot))


def h_prickly():
    """two stacked straw bales with a pitchfork leant in low"""
    b = B(3, (.72, .6), .07)
    bale(b, (0, .02, .255), (.82, .38, .255))
    bale(b, (-.12, .06, .65), (.52, .32, .14), .08, 2)
    for i in range(56):                                  # loose straw
        x = b.r.uniform(-.82, .8)
        p = Vector((x, -b.r.uniform(.39, .47), b.r.uniform(.02, .5))) if i % 3 else Vector((b.r.uniform(.45, .8), b.r.uniform(-.3, .3), .52))
        d = Vector((b.r.uniform(-.18, .18), b.r.uniform(-.06, .02), b.r.uniform(-.05, .1)))
        b.beam(p, p + d, .012, H('#ffe998') if i % 2 else STRAW_D)
    b.beam((.83, -.5, .06), (.1, -.5, .62), .036, WOOD_D)
    b.beam((.1, -.5, .62), (-.04, -.5, .72), .048, IRON)
    b.beam((-.04, -.5, .55), (-.04, -.5, .9), .032, STEEL)
    for z in (.565, .725, .885):
        b.beam((-.04, -.5, z), (-.46, -.5, z + .03), .027, STEEL)
    return b.obj('prickly')


def h_log():
    b = B(4, (.75, .6), .08)
    b.beam((-3.9, 0, .42), (3.9, 0, .42), .13, WOOD_D)
    n = 11
    for i in range(n):
        x = -3.55 + i * 7.1 / (n - 1)
        for sy in (-1, 1):                               # crossed sharpened stakes
            a, e = Vector((x - .08 * sy, sy * .36, 0)), Vector((x + .08 * sy, -sy * .34, .70))
            b.beam(a, e, .085, H('#b97c46'))
            d = (e - a).normalized(); q = d.to_track_quat('Z', 'Y').to_euler()
            b.lathe([(.11, 0), (.001, .17)], H('#f6dfb0'), e, 4, tuple(q), phase=TAU / 8)
    for i in range(12):                                  # warning paint on the rail
        x = -3.6 + i * .655
        b.box((x, 0, .42), (.17, .145, .145), RED if i % 2 == 0 else CREAM)
    for x in (-3.82, 3.82):
        b.box((x, 0, .42), (.08, .17, .17), IRON)
    return b.obj('log')


def lantern(b, x, y, z, s=1.0):
    b.box((x, y, z), (.11 * s, .11 * s, .15 * s), g(FLAME, 1))
    for dx in (-1, 1):
        for dy in (-1, 1): b.box((x + dx * .115 * s, y + dy * .115 * s, z), (.018 * s, .018 * s, .16 * s), IRON)
    b.lathe([(.19 * s, .15 * s), (.02 * s, .30 * s)], IRON, (x, y, z), 4, phase=TAU / 8)
    b.box((x, y, z - .17 * s), (.14 * s, .14 * s, .025 * s), IRON)


def shield(b, x, y, z0, w, hgt, field, charge, kind):
    """heater shield, lowest point at z0, facing -Y"""
    pts = [(x - w, z0 + hgt), (x + w, z0 + hgt), (x + w, z0 + hgt * .55), (x + w * .6, z0 + hgt * .2), (x, z0),
           (x - w * .6, z0 + hgt * .2), (x - w, z0 + hgt * .55)]
    b.extrude(pts, y, y + .1, IRON)
    inner = [(x + (px - x) * .84, z0 + .07 + (pz - z0) * .86) for px, pz in pts]
    b.extrude(inner, y - .025, y, field)
    c = z0 + hgt * .58
    if kind == 0:
        b.box((x, y - .04, c), (w * .16, .015, hgt * .3), charge); b.box((x, y - .04, c + .03), (w * .62, .015, hgt * .1), charge)
    elif kind == 1:
        b.extrude([(x - w * .84, c + .02), (x, c + .26), (x + w * .84, c + .02), (x + w * .84, c - .18), (x, c + .06), (x - w * .84, c - .18)], y - .05, y - .025, charge)
    else:
        b.extrude([(x, c - .24), (x + .2, c), (x, c + .24), (x - .2, c)], y - .05, y - .025, charge)


def h_ribs():
    b = B(5, (.75, 1.2), .07)
    for sx in (-1, 1):
        x = 4.25 * sx
        b.box((x, 0, .14), (.3, .3, .14), STONE_D)
        b.box((x, 0, 1.36), (.17, .17, 1.24), TIMBER)
        b.beam((x, 0, 1.75), (x - .62 * sx, 0, 2.3), .08, WOOD_D)
        b.lathe([(.24, 0), (.02, .26)], RED, (x, 0, 2.6), 4, phase=TAU / 8)
        lantern(b, x - .02 * sx, -.36, 1.85, 1.1)
        b.beam((x, -.1, 2.14), (x, -.38, 2.14), .025, IRON)
    b.box((0, 0, 2.34), (4.5, .16, .17), WOOD)
    b.box((0, -.175, 2.34), (4.2, .012, .045), GOLD)
    b.box((0, 0, 2.55), (4.6, .2, .045), TIMBER)
    cols = [(RED, CREAM), (BLUE, GOLD), (CREAM, RED), (GOLD, BLUE), (BLUE, CREAM), (RED, GOLD), (CREAM, BLUE)]
    for i, x in enumerate((-3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3)):
        z0 = 1.3 if i % 2 == 0 else 1.36
        shield(b, x, -.07, z0, .44, .80, *cols[i], i % 3)
        for dx in (-.28, .28): b.beam((x + dx, -.02, z0 + .76), (x + dx, -.02, 2.2), .018, IRON)
    for i in range(14):                                  # little pennants between them
        x = -3.85 + i * .592
        b.extrude([(x - .11, 2.19), (x + .11, 2.19), (x, 1.87)], -.2, -.185, RED if i % 2 else GOLD)
    o = b.obj('ribs')
    low = min(v.co.z for v in o.data.vertices if abs(v.co.x) < 3.95)
    print('CHECK ribs lowest between posts', round(low, 4))
    assert abs(low - 1.3) < .002
    return o


def h_ptero():
    """a small crimson dragon, nose towards -Y"""
    red, red_d, belly = H('#e2382a'), H('#8c1c24'), H('#ffc14a')
    b = B(6, (1, 1), .12)
    def seg(a, e, ra, rb, col, n=9):
        a, e = Vector(a), Vector(e); q = (e - a).to_track_quat('Z', 'Y').to_euler(); L = (e - a).length
        b.lathe([(ra * .75, -L * .06), (ra, L * .15), (rb, L * .9), (rb * .7, L * 1.06)], col, a, n, tuple(q), smooth_=True)
    seg((0, .18, -.02), (0, -.20, 0), .12, .17, red)
    seg((0, .14, -.075), (0, -.2, -.06), .09, .12, belly, 7)
    seg((0, -.18, .01), (0, -.37, .13), .11, .075, red)
    seg((0, -.34, .13), (0, -.50, .14), .105, .085, red)
    seg((0, -.48, .12), (0, -.64, .09), .07, .045, red)
    seg((0, -.45, .07), (0, -.60, .03), .045, .025, belly, 6)
    for sx in (-1, 1):
        b.blob((sx * .075, -.48, .175), .03, g(H('#fff27a'), 1), 1, 0)
        b.beam((sx * .058, -.42, .2), (sx * .12, -.27, .33), .016, CREAM)
        b.beam((sx * .1, .02, -.09), (sx * .13, .12, -.19), .026, red_d)
        b.beam((sx * .13, .12, -.19), (sx * .14, .06, -.24), .02, GOLD)
        b.blob((sx * .028, -.645, .105), .013, red_d, 1, 0)
    path = [(0, .15, -.02), (0, .30, .0), (0, .43, .06), (0, .52, .13)]
    for i, (a, e) in enumerate(zip(path, path[1:])):
        seg(a, e, .09 - i * .028, .065 - i * .027, red, 7)
    b.extrude([(0, .08), (.11, .14), (0, .25), (-.11, .14)], .50, .54, GOLD)
    for y, z in ((-.30, .20), (-.14, .17), (.02, .14), (.17, .11), (.30, .07)):
        b.add([(0, y - .06, z - .02), (0, y + .02, z + .09), (0, y + .07, z - .03)], [[0, 1, 2]], GOLD)
    body = b.obj('ptero')
    nodes = [body]
    for side, sx in (('L', 1), ('R', -1)):
        w = B(7, (1, 1), .12)
        sh = Vector((0.12 * sx, -.05, .05))
        def P(x, y, z): return Vector((x * sx, y, z)) - sh
        elbow, wrist, tip = P(.46, -.16, .27), P(.70, -.14, .34), P(1.06, .02, .36)
        fingers = [tip, P(.86, .22, .12), P(.60, .27, -.01), P(.36, .23, -.07)]
        root_f, root_b = P(.08, -.10, .08), P(.08, .16, -.06)
        # scalloped membrane
        rim = [fingers[0]]
        for a, e in zip(fingers, fingers[1:] + [root_b]):
            m = (a + e) / 2; m = m + (wrist - m) * .2; rim += [m, e]
        pts = [root_f, elbow, wrist] + rim
        hub = P(.45, .02, .12)
        for i in range(len(pts)):
            a, e = pts[i], pts[(i + 1) % len(pts)]
            w.add([hub, a, e], [[0, 1, 2]], H('#ff6a2e') if i > 2 else red)
        for a, e, r in ((root_f, elbow, .035), (elbow, wrist, .028), (wrist, tip, .018)):
            w.beam(a, e, r, red_d)
        for f in fingers[1:]: w.beam(wrist, f, .012, red_d)
        w.beam(wrist, wrist + Vector((.02 * sx, -.1, .03)), .014, CREAM)
        o = w.obj('wing' + side)
        o.parent = body; o.location = sh; nodes.append(o)
    bpy.context.view_layer.update()
    return nodes


def h_saguaro():
    """a tall knight statue with a halberd"""
    b = B(8, (.7, 1.4), .05)
    stone, dark, light = H('#cdc8bd'), H('#8f8b86'), H('#ece5d4')
    b.box((0, 0, .18), (.78, .45, .18), dark)
    b.box((0, 0, .5), (.62, .38, .15), stone)
    b.box((0, -.385, .5), (.3, .012, .08), GOLD)
    for sx in (-1, 1):
        b.box((sx * .18, 0, 1.02), (.13, .15, .38), dark, taper=1.1)
        b.box((sx * .18, -.08, .72), (.14, .22, .08), dark)
    b.box((0, 0, 1.9), (.34, .22, .52), stone, taper=1.2)
    b.box((0, -.245, 1.72), (.24, .03, .52), RED)                    # tabard
    b.box((0, -.285, 2.0), (.055, .012, .2), GOLD); b.box((0, -.285, 2.06), (.17, .012, .055), GOLD)
    b.box((0, 0, 1.45), (.38, .25, .07), GOLD)
    for sx in (-1, 1): b.blob((sx * .44, 0, 2.34), (.2, .24, .18), light, 2, .0, False)
    b.lathe([(.2, 2.42), (.24, 2.6), (.23, 2.82), (.15, 2.96), (.02, 3.02)], light, (0, 0, 0), 10)
    b.box((0, -.235, 2.7), (.17, .012, .028), TIMBER)
    b.beam((0, 0, 2.95), (0, .14, 3.2), .05, RED); b.beam((0, .14, 3.2), (0, .34, 3.05), .045, RED)
    # halberd on the right, shield on the left
    b.beam((.64, -.14, .65), (.64, -.14, 3.0), .038, TIMBER)
    b.lathe([(.07, 2.96), (.001, 3.3)], STEEL, (.64, -.14, 0), 4, sq=(1, .45))
    b.extrude([(.66, 2.62), (.80, 2.52), (.80, 3.04), (.66, 2.9)], -.17, -.11, STEEL)
    b.extrude([(.62, 2.72), (.45, 2.80), (.62, 2.86)], -.16, -.12, STEEL)
    b.beam((.42, -.02, 2.28), (.64, -.14, 1.9), .09, stone); b.box((.64, -.14, 1.9), (.1, .1, .09), dark)
    b.beam((-.42, -.02, 2.28), (-.52, -.2, 1.8), .09, stone)
    shield(b, -.45, -.4, .95, .34, .95, BLUE, GOLD, 0)
    return b.obj('saguaro')


def crate(b, c, h, rot=0.0, col=WOOD_L):
    M = Matrix.Rotation(rot, 3, 'Z'); C = Vector(c)
    def at(x, y, z): return C + M @ Vector((x, y, z))
    b.box(C, (h * .93, h * .93, h * .93), col, (0, 0, rot))
    t = h * .11
    for sx in (-1, 1):
        for sy in (-1, 1): b.box(at(sx * (h - t), sy * (h - t), 0), (t, t, h), WOOD_D, (0, 0, rot))
        for z in (-h + t, h - t):
            b.box(at(sx * (h - t), 0, z), (t, h - 2 * t, t), WOOD_D, (0, 0, rot))
            b.box(at(0, sx * (h - t), z), (h - 2 * t, t, t), WOOD_D, (0, 0, rot))
    L = (h - 2 * t)
    b.beam(at(-L, -h + .02, -L), at(L, -h + .02, L), t * .8, WOOD, .03)
    b.beam(at(-h + .02, -L, L), at(-h + .02, L, -L), t * .8, WOOD, .03)
    b.beam(at(h - .02, -L, -L), at(h - .02, L, L), t * .8, WOOD, .03)


def sack(b, x, y, z, s=1.0, col=SACK):
    b.lathe([(.2 * s, 0), (.33 * s, .12 * s), (.31 * s, .34 * s), (.19 * s, .52 * s), (.07 * s, .6 * s), (.12 * s, .72 * s), (.03 * s, .74 * s)],
            col, (x, y, z), 9, smooth_=True)
    b.lathe([(.082 * s, .575 * s), (.082 * s, .625 * s)], RED_D, (x, y, z), 9)


def h_boulder():
    b = B(9, (.6, 1.2), .06)
    crate(b, (-.48, .35, .56), .56, .06)
    crate(b, (.55, .48, .50), .50, -.12, H('#b5804a'))
    crate(b, (-.34, .30, 1.60), .48, -.16, H('#c9955a'))
    crate(b, (-.28, .32, 2.34), .26, .35)
    crate(b, (.56, .50, 1.36), .36, .22, WOOD)
    barrel_part(b, .58, -.45, 0, .42, .98, WOOD)
    sack(b, -.62, -.55, 0, 1.25); sack(b, -.05, -.63, 0, 1.05, H('#b89765')); sack(b, -.34, -.52, .62, .9)
    sack(b, .56, .48, 1.72, 1.0)
    b.box((-.34, -.215, 1.6), (.2, .012, .2), RED, (0, 0, -.16))
    lantern(b, .56, -.45, 1.17, 1.0)
    return b.obj('boulder')


def wheel(b, x, y, z, r, spokes=8):
    seg = 14
    for k in range(seg):
        a, e = TAU * k / seg, TAU * (k + 1) / seg
        b.beam((x, y + math.cos(a) * r * .9, z + math.sin(a) * r * .9), (x, y + math.cos(e) * r * .9, z + math.sin(e) * r * .9), .07, WOOD_D, r * .1)
    for k in range(spokes):
        a = TAU * k / spokes
        b.beam((x, y, z), (x, y + math.cos(a) * r * .85, z + math.sin(a) * r * .85), .035, WOOD_L)
    b.lathe([(.13, -.13), (.15, 0), (.13, .13)], IRON, (x, y, z), 8, (0, math.pi / 2, 0))


def h_wagon():
    """a heaped hay cart"""
    b = B(10, (.65, 1.3), .06)
    for sx in (-1, 1):
        wheel(b, sx * .9, .35, .68, .68)
        b.box((sx * .76, .1, 1.02), (.05, 1.5, .06), WOOD_D)
        b.box((sx * .76, .1, 1.45), (.05, 1.5, .07), RED)
        for y in (-1.35, -.65, .05, .75, 1.45): b.box((sx * .76, y, 1.24), (.065, .055, .38), WOOD_D)
    b.beam((-.9, .35, .68), (.9, .35, .68), .06, IRON)
    b.box((0, .1, .96), (.74, 1.48, .06), WOOD)
    for y in (-1.4, 1.58):
        b.box((0, y, 1.24), (.74, .045, .26), WOOD_L)
        b.box((0, y - .05 * (1 if y < 0 else -1), 1.24), (.74, .012, .05), IRON)
    for c, r in (((0, .1, 1.72), (.84, 1.45, .58)), ((-.12, -.45, 2.08), (.66, .8, .48)), ((.14, .65, 2.12), (.64, .76, .5))):
        b.blob(c, r, STRAW, 3 if c[0] == 0 else 2, .09, False, .24)
    for i in range(70):
        th, ph = b.r.uniform(0, TAU), b.r.uniform(.1, 1.35)
        p = Vector((math.cos(th) * math.cos(ph) * .82, .1 + math.sin(th) * math.cos(ph) * 1.45, 1.75 + math.sin(ph) * .72))
        d = Vector((b.r.uniform(-.1, .1), b.r.uniform(-.1, .1), b.r.uniform(-.06, .12)))
        b.beam(p, p + d * 1.4, .013, H('#ffe493'))
    for sx in (-1, 1):
        b.beam((sx * .5, -1.35, .92), (sx * .42, -1.7, .12), .05, WOOD_D)
    b.box((0, -1.5, .5), (.56, .045, .06), WOOD_D)
    lantern(b, .62, -1.5, 1.68, .9)
    return b.obj('wagon')


def h_slab():
    """rampart walk: ramp 0..6 then a flat top at 2.1 up to y = 26"""
    b = B(11, (.68, 1.6), .04)
    hz = lambda y: 2.1 * min(1, y / 6)
    ys = [i * 1.0 for i in range(27)]
    for y0, y1 in zip(ys, ys[1:]):                      # core and walkway, cut every metre so it bends
        z0, z1 = hz(y0), hz(y1)
        V = [(x, y, z) for y, zz in ((y0, z0), (y1, z1)) for x, z in ((-.96, 0), (.96, 0), (.96, max(zz - .06, .01)), (-.96, max(zz - .06, .01)))]
        b.add(V, [[0, 1, 2, 3], [4, 7, 6, 5], [1, 5, 6, 2], [0, 3, 7, 4]], STONE_D)
        for i, x in enumerate((-.4, .4)):
            col = H('#e2d5b8') if (int(y0) + i) % 2 else H('#d2c3a4')
            V = [(x + dx, y, zz + dz) for y, zz in ((y0 + .02, hz(y0 + .02)), (y1 - .02, hz(y1 - .02)))
                 for dx, dz in ((-.385, -.08), (.385, -.08), (.385, 0), (-.385, 0))]
            b.add(V, [[0, 1, 2, 3], [4, 7, 6, 5], [1, 5, 6, 2], [0, 3, 7, 4], [3, 2, 6, 7]], col, jit=.04)
        for x0, x1, col, lift in ((-.42, .42, RED, .012), (-.5, -.42, GOLD, .014), (.42, .5, GOLD, .014)):      # a red runner up the ramp
            b.add([(x0, y0, z0 + lift), (x1, y0, z0 + lift), (x1, y1, z1 + lift), (x0, y1, z1 + lift)], [[0, 1, 2, 3]], col, up=True)
        for sx in (-1, 1):                              # pale coping
            V = [(sx * x, y, zz + dz) for y, zz in ((y0, z0), (y1, z1)) for x, dz in ((.80, -.14), (1.05, -.14), (1.05, .012), (.80, .012))]
            b.add(V, [[0, 1, 2, 3], [4, 7, 6, 5], [1, 5, 6, 2], [0, 3, 7, 4], [3, 2, 6, 7]], H('#fff0cc'))
    for row in range(4):                                # dressed blocks on both sides
        z = .24 + row * .5
        y = .2 + (row % 2) * .45
        while y < 25.9:
            L = min(b.r.uniform(1.1, 1.8), 26 - y)
            if hz(y) > z + .3:
                for sx in (-1, 1):
                    b.box((sx * .975, y + L / 2, z), (.045, L / 2 - .04, .21), mix(STONE, STONE_L, b.r.random()), jit=.05)
            y += L
    for y in (8.5, 14.5, 20.5):
        for sx in (-1, 1):
            b.box((sx * 1.035, y, 1.86), (.02, .42, .03), GOLD)
            V = [(sx * 1.035, y + dy, z) for dy, z in ((-.36, 1.84), (.36, 1.84), (.36, .8), (0, 1.05), (-.36, .8))]
            b.add(V, [[0, 1, 2, 3, 4]], RED if y != 14.5 else BLUE)
    b.extrude([(-.96, 0), (.96, 0), (.96, .02), (-.96, .02)], 0, .05, STONE_L)
    return b.obj('slab')


# ============================================================ scenery (front is +X)
def shingle_roof(b, x0, x1, y0, y1, ze, zr, col, col2, rows=6, sag=.18, over=.35, axis='x'):
    """gable roof; ridge runs along x (gables face +-x). Crooked: ridge sags, rows overlap."""
    ym = (y0 + y1) / 2; nseg = 4
    xs = [x0 - over + (x1 - x0 + 2 * over) * i / nseg for i in range(nseg + 1)]
    ridge = [zr + (-sag if 0 < i < nseg else sag * .6 * (i == 0)) + b.r.uniform(-.06, .06) for i in range(nseg + 1)]
    for side in (-1, 1):
        ye = ym + side * ((y1 - y0) / 2 + over)
        for r in range(rows):
            t0, t1 = r / rows, (r + 1) / rows
            c = mix(col, col2, b.r.random() * .9)
            V = []
            for i, x in enumerate(xs):
                ez = ze - .05 + b.r.uniform(-.03, .03)
                for t, lift in ((t0, .09), (t1, .015)):
                    V.append((x, ye + (ym - ye) * t, ez + (ridge[i] - ez) * t + lift))
            F = [[i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1] for i in range(nseg)]
            b.add(V, F, c, jit=.07, up=True)
            F2 = []; V2 = []                             # front lip of each row
            for i, x in enumerate(xs):
                p = V[i * 2]; V2 += [p, (p[0], p[1], p[2] - .11)]
            b.add(V2, [[i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2] for i in range(nseg)], c * .65)
    for i in range(nseg):
        b.beam((xs[i], ym, ridge[i] + .06), (xs[i + 1], ym, ridge[i + 1] + .06), .1, col2 * .7)
    return ridge


def window(b, x, y, z, w=.36, h=.46, lit=1.0, shutters=None):
    b.box((x, y, z), (.04, w, h), TIMBER)
    b.box((x + .045, y, z), (.012, w - .07, h - .07), g(WARM, lit) if lit else H('#33465e'))
    b.box((x + .065, y, z), (.014, .025, h - .05), TIMBER); b.box((x + .065, y, z + h * .1), (.014, w - .05, .025), TIMBER)
    b.box((x + .09, y, z - h - .05), (.11, w + .08, .05), WOOD_L)
    if shutters is not None:
        for s in (-1, 1): b.box((x + .05, y + s * (w + .18), z), (.03, .16, h), shutters)


def timber_wall(b, x, y0, y1, z0, z1, bays, braces=True):
    """frame on a +X wall"""
    b.box((x, (y0 + y1) / 2, z0 + .07), (.05, (y1 - y0) / 2 + .06, .09), TIMBER)
    b.box((x, (y0 + y1) / 2, z1 - .07), (.05, (y1 - y0) / 2 + .06, .09), TIMBER)
    ys = [y0 + (y1 - y0) * i / bays for i in range(bays + 1)]
    for y in ys: b.box((x, y, (z0 + z1) / 2), (.055, .08, (z1 - z0) / 2), TIMBER)
    if braces:
        for i in (0, bays - 1):
            a, e = (ys[i], ys[i + 1]) if i == 0 else (ys[i + 1], ys[i])
            b.beam((x, a, z0 + .1), (x, e, z1 - .1), .045, TIMBER, .06)


def house(name, seed, W, D, floors, wall, roof, roof2, roof_h, chimney=True, jetty=.35, shut=RED_D):
    """W along the road (y), D away from it (x); front +X."""
    b = B(seed, (.6, 2.2))
    hw, hd = W / 2, D / 2
    b.box((0, 0, .1), (hd + .08, hw + .08, .65), STONE_D)
    for i in range(int(W / 1.0)):
        b.box((hd + .09, -hw + .5 + i * 1.0, .33 + b.r.uniform(-.04, .04)), (.05, .42, .2), mix(STONE, STONE_L, b.r.random()))
    z = .7; x = hd
    heights = [2.3] + [1.9] * (floors - 1)
    for i, h in enumerate(heights):
        if i: x += jetty
        cx = (x - hd) / 2
        b.box((cx, 0, z + h / 2), (hd + cx, hw, h / 2), wall, jit=.02)
        timber_wall(b, x + .02, -hw, hw, z, z + h, 4)
        for sy in (-1, 1):                               # side frames
            for px in (-hd, 0, x): b.box((px, sy * (hw + .02), z + h / 2), (.08, .05, h / 2), TIMBER)
            b.box((cx, sy * (hw + .02), z + h - .07), (hd + cx + .05, .05, .09), TIMBER)
            b.beam((-hd, sy * (hw + .02), z + .1), (0, sy * (hw + .02), z + h - .1), .05, TIMBER)
            b.box((hd * .45, sy * (hw + .03), z + h * .52), (.3, .03, .36), TIMBER)
            b.box((hd * .45, sy * (hw + .065), z + h * .52), (.23, .012, .29), g(WARM, .85 if (sy + i) % 2 else .0) if (sy + i) % 2 else H('#3b5270'))
        if i == 0:
            dy = -hw * .48
            b.box((x + .05, dy, z + .88), (.05, .52, .9), TIMBER)
            b.box((x + .09, dy, z + .85), (.03, .41, .83), WOOD)
            for k in (-.2, .02, .24): b.box((x + .122, dy + k, z + .85), (.006, .012, .8), WOOD_D)
            b.box((x + .14, dy + .26, z + .85), (.02, .04, .04), GOLD)
            b.box((x + .3, dy, z - .06), (.3, .66, .1), STONE)
            window(b, x + .03, hw * .42, z + 1.2, .52, .5, 1.0, shut)
            lantern(b, x + .32, dy + .84, z + 1.45, .9); b.beam((x, dy + .84, z + 1.72), (x + .34, dy + .84, z + 1.72), .03, IRON)
        else:
            for k, y in enumerate((-hw * .5, hw * .5)):
                window(b, x + .03, y, z + h * .52, .34, .46, 1.0 if (k + seed) % 3 else .55, shut)
            for y in (-hw + .1, -hw / 3, hw / 3, hw - .1):
                b.beam((x - jetty - .02, y, z - .45), (x - .06, y, z - .03), .07, TIMBER)
        z += h
    # gables
    for gx in (x - .02, -hd + .02):
        b.add([(gx, -hw, z), (gx, hw, z), (gx, 0, z + roof_h)], [[0, 1, 2]], wall)
    gx = x + .03
    b.beam((gx, -hw, z), (gx, 0, z + roof_h - .1), .06, TIMBER, .08); b.beam((gx, hw, z), (gx, 0, z + roof_h - .1), .06, TIMBER, .08)
    b.box((gx, 0, z + roof_h * .5), (.05, .07, roof_h * .45), TIMBER)
    window(b, gx + .02, hw * .24, z + roof_h * .3, .2, .26, .8)
    shingle_roof(b, -hd, x, -hw, hw, z, z + roof_h + .12, roof, roof2, 5)
    if chimney:
        cy = hw * .5; top = z + roof_h + .65
        b.box((-hd * .35, cy, (z + top) / 2), (.3, .3, (top - z) / 2), STONE, (0, .03, .06))
        b.box((-hd * .35, cy, top + .06), (.38, .38, .09), STONE_D)
        b.box((-hd * .35, cy, top + .26), (.13, .13, .13), TILE_D)
    return b.obj(name)


def s_houseA(): return house('houseA', 21, 5.6, 4.6, 2, CREAM, TILE, TILE_D, 2.7, True, .42, BLUE)
def s_houseB(): return house('houseB', 34, 4.6, 4.2, 3, PLASTER2, SLATE, H('#39466a'), 2.5, True, .28, RED_D)
def s_cottage(): return house('cottage', 47, 5.0, 3.8, 1, H('#efd9ac'), THATCH, H('#8f6a32'), 2.8, True, 0, LEAF_D)


def well_part(b, ox, oy):
    seg = 11
    for k in range(seg):
        a = TAU * k / seg
        for j, z in enumerate((.18, .54, .88)):
            aa = a + (j % 2) * TAU / seg / 2
            b.box((ox + math.cos(aa) * .82, oy + math.sin(aa) * .82, z), (.17, .23, .19 if j else .35), mix(STONE, STONE_L, b.r.random()), (0, 0, aa))
    b.lathe([(.72, .8), (.72, .84)], H('#2b5a7a'), (ox, oy, 0), seg)
    for y in (-.82, .82): b.box((ox, oy + y, 1.7), (.09, .09, .85), WOOD_D)
    b.beam((ox, oy - .82, 2.05), (ox, oy + .82, 2.05), .055, WOOD)
    b.beam((ox, oy, 2.05), (ox, oy, 1.5), .015, SACK)
    b.lathe([(.15, 1.18), (.2, 1.46)], WOOD, (ox, oy, 0), 9)
    shingle_roof(b, ox - .62, ox + .62, oy - .98, oy + .98, 2.4, 3.1, TILE, TILE_D, 3, .05, .18)


def s_stall():
    b = B(22, (.6, 1.4))
    for y in (-1.6, 1.6):
        for x, z in ((-.9, 3.0), (.9, 2.45)):
            b.box((x, y, z / 2 - .2), (.09, .09, z / 2 + .2), WOOD_D)
    n = 8
    for i in range(n):
        y0, y1 = -1.85 + i * 3.7 / n, -1.85 + (i + 1) * 3.7 / n
        col = RED if i % 2 == 0 else CREAM
        V = [(-1.15, y0, 3.12), (-1.15, y1, 3.12), (0, y1, 2.98), (0, y0, 2.98), (1.25, y1, 2.45), (1.25, y0, 2.45)]
        b.add(V, [[0, 1, 2, 3], [3, 2, 4, 5]], col, up=True)
        b.add([(1.25, y0, 2.45), (1.25, y1, 2.45), (1.27, (y0 + y1) / 2, 2.1)], [[0, 1, 2]], col)
    b.box((.45, 0, .55), (.55, 1.7, .55), WOOD)
    b.box((.47, 0, 1.13), (.66, 1.82, .05), WOOD_L)
    for y in (-1.1, 0, 1.1): b.box((1.02, y, .55), (.03, .5, .42), WOOD_D)
    goods = [H('#d8402f'), GOLD, H('#7fb13a'), H('#e8862a'), H('#8a3f7a')]
    for k, y in enumerate((-1.3, -.65, 0, .65, 1.3)):
        b.box((.55, y, 1.26), (.42, .28, .09), WOOD_D)
        for i in range(7):
            b.blob((.55 + b.r.uniform(-.28, .28), y + b.r.uniform(-.18, .18), 1.39 + b.r.uniform(0, .07)), .11, goods[k], 1, .08)
    sack(b, 1.25, -1.9, 0, 1.2); barrel_part(b, .8, 2.3, 0, .4, .9, seg=10)
    lantern(b, 1.0, 1.6, 2.05, .9)
    well_part(b, 0, -3.7)
    return b.obj('stall')


def stonework(b, x, y0, y1, z0, z1, n, col=STONE_L, w=.5):
    for _ in range(n):
        b.box((x, b.r.uniform(y0 + w / 2, y1 - w / 2), b.r.uniform(z0, z1)), (.05, b.r.uniform(.6, 1) * w / 2, .14), mix(STONE_D, col, b.r.random()), jit=.05)


def s_wall():
    b = B(23, (.55, 2.0))
    b.box((0, 0, 1.4), (.6, 4.0, 1.9), STONE)
    b.box((0, 0, .15), (.78, 4.05, .65), STONE_D)
    b.box((0, 0, 3.36), (.78, 4.02, .14), STONE_L)
    for i in range(6):
        y = -3.4 + i * 1.36
        b.box((.42, y, 3.85), (.3, .42, .36), STONE); b.box((.42, y, 4.25), (.36, .47, .06), STONE_L)
    stonework(b, .61, -3.9, 3.9, .95, 3.05, 24)
    for y in (-1.9, 1.9):
        b.box((.68, y, 3.1), (.05, .62, .04), GOLD)
        V = [(.69, y + dy, z) for dy, z in ((-.52, 3.08), (.52, 3.08), (.52, 1.35), (0, 1.75), (-.52, 1.35))]
        b.add(V, [[0, 1, 2, 3, 4]], BLUE if y < 0 else RED)
        b.add([(.70, y, 2.82), (.70, y + .27, 2.48), (.70, y, 2.14), (.70, y - .27, 2.48)], [[0, 1, 2, 3]], GOLD)
    return b.obj('wall')


def cone_roof(b, c, r, h, col, col2, seg=14):
    n = 5
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        r0, r1 = r * (1 - t0) ** 1.12, r * (1 - t1) ** 1.12
        b.lathe([(r0 + .1, h * t0 - .04), (max(r1, .001), h * t1)], mix(col, col2, (i % 2) * .8), c, seg, jit=.09)


def flag(b, x, y, z, col, s=1.0, pole=1.4):
    b.beam((x, y, z), (x, y, z + pole * s), .05 * s, TIMBER)
    b.blob((x, y, z + pole * s + .08 * s), .1 * s, GOLD, 1, 0)
    V = [(x, y, z + pole * s), (x + .1 * s, y - .7 * s, z + (pole - .08) * s), (x - .05 * s, y - 1.45 * s, z + (pole - .28) * s),
         (x + .1 * s, y - .7 * s, z + (pole - .5) * s), (x, y, z + (pole - .55) * s)]
    b.add(V, [[0, 1, 3, 4], [1, 2, 3]], col)


def s_tower():
    b = B(24, (.55, 3.0))
    b.lathe([(2.1, -.5), (2.05, .7), (1.75, 1.0), (1.62, 6.6)], [STONE_D, STONE_D, STONE], seg=16)
    b.lathe([(1.62, 6.5), (2.0, 7.0), (2.0, 7.7)], [STONE_D, STONE_L], seg=16)
    for k in range(10):
        a = TAU * k / 10
        b.box((math.cos(a) * 1.85, math.sin(a) * 1.85, 8.0), (.2, .36, .32), STONE, (0, 0, a))
    b.lathe([(1.4, 7.6), (1.4, 8.5)], PLASTER2, seg=14)
    cone_roof(b, (0, 0, 8.45), 2.05, 3.4, TILE, TILE_D)
    flag(b, 0, 0, 11.7, RED, 1.1)
    for _ in range(28):
        a, z = b.r.uniform(-2, 2), b.r.uniform(1.2, 6.3)
        rr = np.interp(z, [1.0, 6.6], [1.76, 1.63])
        b.box((math.cos(a) * rr, math.sin(a) * rr, z), (.04, b.r.uniform(.17, .3), .13), mix(STONE_D, STONE_L, b.r.random()), (0, 0, a))
    for a, z in ((0, 2.6), (0, 4.9), (.9, 3.8), (-.9, 5.4)):
        r = 1.73
        b.box((math.cos(a) * r, math.sin(a) * r, z), (.06, .28, .48), STONE_L, (0, 0, a))
        b.box((math.cos(a) * (r + .05), math.sin(a) * (r + .05), z), (.03, .17, .37), g(WARM, 1), (0, 0, a))
    b.box((1.82, 0, .95), (.27, .55, .95), TIMBER); b.box((2.06, 0, .9), (.05, .42, .86), WOOD)
    lantern(b, 2.2, .85, 1.9, 1.0)
    return b.obj('tower')


def s_windmill():
    b = B(25, (.55, 3.0))
    b.lathe([(2.7, -.5), (2.55, 1.0), (1.85, 6.6)], [STONE_D, H('#efe2c2')], seg=12, jit=.04)
    b.lathe([(2.62, .7), (2.66, 1.15)], STONE, seg=12)
    b.lathe([(1.95, 6.4), (2.1, 6.75), (1.95, 7.0)], TIMBER, seg=12)
    cone_roof(b, (0, 0, 6.95), 2.25, 2.6, SLATE, H('#39466a'), 12)
    for a, z in ((0, 4.4), (.95, 2.9), (-.95, 2.9)):
        r = float(np.interp(z, [1.0, 6.6], [2.55, 1.85]))
        b.box((math.cos(a) * r, math.sin(a) * r, z), (.14, .32, .4), TIMBER, (0, 0, a))
        b.box((math.cos(a) * (r + .14), math.sin(a) * (r + .14), z), (.03, .23, .31), g(WARM, 1), (0, 0, a))
    b.box((2.45, 0, .95), (.2, .6, .95), TIMBER); b.box((2.67, 0, .9), (.03, .46, .85), WOOD)
    b.beam((1.6, 0, 5.9), (2.75, 0, 5.9), .2, TIMBER)    # axle; sails are drawn by the game at (2.8, 0, 5.9)
    return b.obj('windmill')


def s_sails():
    """turns about the X axis, origin at the hub"""
    b = B(26, (1, 1))
    b.lathe([(.32, -.12), (.26, .2), (.05, .34)], TIMBER, seg=8, rot=(0, math.pi / 2, 0))
    for k in range(4):
        M = Matrix.Rotation(k * TAU / 4 + .5, 3, 'X')
        P = lambda y, z, x=0: M @ Vector((x, y, z))
        b.beam(P(0, 0), P(0, 4.7), .07, WOOD_D)
        for z in np.linspace(1.0, 4.6, 7): b.beam(P(.05, z), P(1.08, z), .03, WOOD_D)
        b.beam(P(1.05, 1.0), P(1.05, 4.6), .04, WOOD_D)
        b.add([P(.1, 1.1, -.03), P(1.0, 1.1, -.03), P(1.0, 4.5, -.03), P(.1, 4.5, -.03)], [[0, 1, 2, 3]], H('#f4ead0'))
    return b.obj('sails')


def s_oak():
    b = B(27, (.8, 2.5))
    b.lathe([(.75, -.5), (.46, .5), (.33, 2.2), (.28, 3.3)], WOOD_D, seg=8, jit=.1)
    for a, e in (((0, 0, 2.3), (1.3, .3, 3.9)), ((0, 0, 2.6), (-1.2, -.5, 4.0)), ((0, 0, 3.0), (.2, 1.0, 4.4))):
        b.beam(a, e, .14, WOOD_D)
    for c, r, col in (((0, 0, 5.0), (1.9, 1.9, 1.55), LEAF), ((1.45, .3, 4.3), (1.35, 1.35, 1.05), LEAF_D), ((-1.45, -.4, 4.45), (1.4, 1.35, 1.1), LEAF),
                      ((.25, 1.35, 4.6), (1.2, 1.2, .95), LEAF_D), ((-.2, -1.25, 4.4), (1.15, 1.15, .9), LEAF_L), ((.5, -.4, 6.0), (1.2, 1.2, 1.0), LEAF_L), ((-.8, .5, 5.6), (1.1, 1.1, .95), LEAF)):
        b.blob(c, r, col, 2, .14, False, .1)
    return b.obj('oak')


def s_pine():
    b = B(28, (.8, 2.0))
    b.lathe([(.34, -.5), (.22, 1.6)], WOOD_D, seg=7)
    for i, (z, r, h) in enumerate(((1.1, 1.75, 2.0), (2.3, 1.45, 1.9), (3.45, 1.15, 1.75), (4.55, .82, 1.7))):
        seg = 11
        V = []
        for k in range(seg * 2):
            a = TAU * k / (seg * 2) + i * .4; rr = r * (1 if k % 2 == 0 else .68) * b.r.uniform(.9, 1.1)
            V.append((math.cos(a) * rr, math.sin(a) * rr, z + (0 if k % 2 == 0 else .25)))
        V.append((0, 0, z + h)); V.append((0, 0, z + .4)); n = seg * 2
        for k in range(n):
            b.add([V[k], V[(k + 1) % n], V[n]], [[0, 1, 2]], PINE if (k // 2) % 2 else mix(PINE, LEAF_D, .5), jit=.08)
            b.add([V[(k + 1) % n], V[k], V[n + 1]], [[0, 1, 2]], PINE_D)
    return b.obj('pine')


def s_haystack():
    b = B(29, (.6, 1.2))
    b.lathe([(1.35, -.2), (1.45, .5), (1.2, 1.3), (.7, 2.1), (.08, 2.6)], [STRAW_D, STRAW, STRAW, mix(STRAW, CREAM, .2)], seg=14, jit=.1)
    b.beam((0, 0, 2.3), (.05, 0, 3.1), .05, WOOD_D)
    for i in range(60):
        a, z = b.r.uniform(0, TAU), b.r.uniform(.1, 2.0); rr = float(np.interp(z, [0, .5, 1.3, 2.1], [1.4, 1.45, 1.2, .7]))
        p = Vector((math.cos(a) * rr, math.sin(a) * rr, z))
        b.beam(p, p + Vector((math.cos(a) * .2, math.sin(a) * .2, -.18)), .018, H('#ffe08a'))
    for x, y, rz in ((1.7, .6, .3), (1.5, -1.2, -.5)):
        b.box((x, y, .3), (.6, .36, .34), STRAW, (0, 0, rz))
        b.box((x, y, .3), (.05, .372, .352), RED_D, (0, 0, rz))
    return b.obj('haystack')


def s_lamp():
    """roadside post with a banner and a lantern; the arm reaches +X"""
    b = B(31, (.7, 1.5))
    b.box((0, 0, .12), (.26, .26, .3), STONE_D)
    b.box((0, 0, 1.9), (.09, .09, 1.85), TIMBER)
    b.blob((0, 0, 3.86), .15, GOLD, 1, 0)
    b.beam((0, 0, 3.55), (.85, 0, 3.55), .045, TIMBER); b.beam((0, 0, 3.05), (.5, 0, 3.53), .035, TIMBER)
    b.beam((.82, 0, 3.55), (.82, 0, 3.3), .015, IRON); lantern(b, .82, 0, 3.02, 1.25)
    b.beam((0, -.05, 3.35), (0, -.95, 3.35), .03, TIMBER)
    V = [(.01, y, z) for y, z in ((-.14, 3.32), (-.9, 3.32), (-.9, 1.75), (-.52, 2.1), (-.14, 1.75))]
    b.add(V, [[0, 1, 2, 3, 4]], RED)
    b.add([(.03, -.52, 3.0), (.03, -.3, 2.7), (.03, -.52, 2.4), (.03, -.74, 2.7)], [[0, 1, 2, 3]], GOLD)
    return b.obj('lamp')


def s_fence():
    b = B(32, (.65, .9))
    for i in range(4):
        y = -2.1 + i * 1.4
        b.box((0, y, .4), (.09, .09, .65), WOOD_D, (b.r.uniform(-.06, .06), b.r.uniform(-.06, .06), 0))
    for z in (.45, .85):
        b.beam((0, -2.25, z + b.r.uniform(-.05, .05)), (0, 2.25, z + b.r.uniform(-.05, .05)), .05, WOOD, .07)
    return b.obj('fence')


def s_tuft():
    b = B(33, (.8, .5))
    for i in range(16):
        a, r = b.r.uniform(0, TAU), b.r.uniform(0, .3)
        x, y = math.cos(a) * r, math.sin(a) * r; h = b.r.uniform(.22, .5)
        tip = (x * 2.1, y * 2.1, h)
        px, py = -math.sin(a) * .045, math.cos(a) * .045
        b.add([(x - px, y - py, -.05), (x + px, y + py, -.05), tip], [[0, 1, 2]], LEAF_L if i % 2 else GRASS)
    for i, col in enumerate((CREAM, GOLD, RED, CREAM)):
        x, y = b.r.uniform(-.34, .34), b.r.uniform(-.34, .34)
        b.lathe([(.07, .28), (.001, .35)], col, (x, y, 0), 5)
    return b.obj('tuft')


def s_gate():
    """gatehouse over the road: opening 12 wide, 7.4 high. Faces -Y."""
    b = B(35, (.55, 3.5))
    for sx in (-1, 1):
        cx = sx * 8.3
        b.lathe([(2.45, -.6), (2.4, .8), (2.15, 1.2), (2.05, 9.6)], [STONE_D, STONE_D, STONE], (cx, 0, 0), 12)
        b.lathe([(2.05, 9.5), (2.45, 10.1), (2.45, 10.8)], [STONE_D, STONE_L], (cx, 0, 0), 12)
        for k in range(8):
            a = TAU * k / 8 + .3
            b.box((cx + math.cos(a) * 2.28, math.sin(a) * 2.28, 11.15), (.2, .42, .38), STONE, (0, 0, a))
        cone_roof(b, (cx, 0, 10.9), 2.35, 3.8, TILE, TILE_D, 12)
        flag(b, cx, 0, 14.5, RED if sx < 0 else BLUE, 1.3)
        for _ in range(20):
            a, z = -math.pi / 2 + b.r.uniform(-1.2, 1.2), b.r.uniform(1.4, 9.0)
            b.box((cx + math.cos(a) * 2.11, math.sin(a) * 2.11, z), (.05, b.r.uniform(.2, .36), .16), mix(STONE_D, STONE_L, b.r.random()), (0, 0, a))
        for z in (4.4, 7.4):
            for y in (-2.13,):
                b.box((cx, y, z), (.34, .08, .62), STONE_L); b.box((cx, y - .09, z), (.2, .02, .48), g(WARM, 1))
        lantern(b, sx * 5.75, -1.75, 3.4, 1.7); b.beam((sx * 6.3, -1.45, 3.75), (sx * 5.75, -1.75, 3.75), .07, IRON)
    # arch: stepped voussoirs from x = +-6 at z 7.4 up
    n = 18
    for i in range(n):
        x0, x1 = -6.3 + 12.6 * i / n, -6.3 + 12.6 * (i + 1) / n
        under = lambda x: 7.4 + 1.15 * math.sqrt(max(0, 1 - (x / 6.3) ** 2))
        pts = [(x0, under(x0)), (x1, under(x1)), (x1, 10.1), (x0, 10.1)]
        b.extrude(pts, -1.1, 1.1, STONE)
        b.extrude([(x0 + .03, under(x0)), (x1 - .03, under(x1)), (x1 - .03, under(x1) + .48), (x0 + .03, under(x0) + .48)], -1.22, -1.1,
                  STONE_L if i % 2 else mix(STONE_L, STONE, .5))
    b.box((0, 0, 10.2), (6.4, 1.3, .14), STONE_L)
    for i in range(8):
        b.box((-5.25 + i * 1.5, -1.0, 10.75), (.45, .3, .42), STONE); b.box((-5.25 + i * 1.5, -1.0, 11.2), (.5, .36, .06), STONE_L)
    for x, col, ch in ((-3.6, RED, GOLD), (0, BLUE, GOLD), (3.6, RED, GOLD)):
        b.box((x, -1.3, 10.0), (.95, .05, .05), GOLD)
        V = [(x + dx, -1.3, z) for dx, z in ((-.8, 9.98), (.8, 9.98), (.8, 8.75 if x else 8.95), (0, 9.15 if x else 9.3), (-.8, 8.75 if x else 8.95))]
        b.add(V, [[0, 1, 2, 3, 4]], col)
        b.add([(x, -1.32, 9.8), (x + .3, -1.32, 9.52), (x, -1.32, 9.3), (x - .3, -1.32, 9.52)], [[0, 1, 2, 3]], ch)
    for i in range(13):                                  # raised portcullis teeth
        x = -5.1 + i * .85
        under = 7.4 + 1.15 * math.sqrt(1 - (x / 6.3) ** 2)
        b.box((x, .2, under - .1), (.07, .07, .3), IRON)
        b.lathe([(.11, 0), (.001, -.28)], IRON, (x, .2, under - .38), 4)
    o = b.obj('gate')
    low = min(v.co.z for v in o.data.vertices if abs(v.co.x) < 5.3 and v.co.z > .5)
    print('CHECK gate lowest over road', round(low, 2))
    return o


# ============================================================ far ring (front is -Y)
def far_tree(b, x, y, z, s, col=PINE_D):
    b.lathe([(s * .55, z), (.02, z + s * 1.8)], col, (x, y, 0), 6)


def hill(b, R, Hh, col, col2, seg=28, rings_=6, squash=.6, seed=1):
    rr = random.Random(seed)
    jit = [rr.uniform(.85, 1.15) for _ in range(seg)]
    V = []
    for i in range(rings_):
        t = i / (rings_ - 1); r = R * (1 - t ** 1.5 * .72); z = Hh * t ** .9 - (8 if i == 0 else 0)
        for k in range(seg):
            a = TAU * k / seg
            V.append((math.cos(a) * r * jit[k], math.sin(a) * r * jit[(k + i) % seg] * squash, z + rr.uniform(-.03, .03) * Hh * (0 < i < rings_ - 1)))
    for i in range(rings_ - 1):
        for k in range(seg):
            j = (k + 1) % seg
            b.add([V[i * seg + k], V[i * seg + j], V[(i + 1) * seg + j], V[(i + 1) * seg + k]], [[0, 1, 2, 3]], mix(col, col2, rr.random()))
    top = V[-seg:]
    b.add(top, [list(range(seg))], col2)
    return lambda x, y: Hh * max(0, min(1, (1 - math.hypot(x, y / squash) / R) / .72)) ** .62


def s_castle():
    b = B(40, (1, 1))
    hill(b, 110, 30, H('#56803a'), H('#74994a'), 30, 6, .6, 3)
    wall, lit, roof, roof2 = H('#d9d0c0'), H('#b9b1a6'), H('#3f5890'), H('#c04a38')
    def turret(x, y, r, h, rc, win=2):
        b.lathe([(r * 1.1, 24), (r, 30 + h)], wall, (x, y, 0), 8)
        b.lathe([(r, 30 + h), (r * 1.22, 31 + h), (r * 1.22, 32.5 + h)], lit, (x, y, 0), 8)
        b.lathe([(r * 1.3, 32.5 + h), (.05, 32.5 + h + r * 3.4)], rc, (x, y, 0), 8)
        flag(b, x, y, 32.5 + h + r * 3.3, RED, 3.2, 1.6)
        for k in range(win):
            z = 30 + h - 4 - k * 7
            b.box((x, y - r - .15, z), (.75, .3, 1.5), g(WARM, 1), jit=0)
    def curtain(x0, x1, y, z1, merl=True):
        b.box(((x0 + x1) / 2, y, (22 + z1) / 2), ((x1 - x0) / 2, 2.2, (z1 - 22) / 2), wall)
        n = int((x1 - x0) / 5.5)
        for i in range(n):
            x = x0 + (i + .5) * (x1 - x0) / n
            b.box((x, y - 1.7, z1 + 1.1), (1.1, .6, 1.1), lit)
            if i % 2: b.box((x, y - 2.35, z1 - 4), (.55, .2, 1.1), g(WARM, 1), jit=0)
    curtain(-40, 40, -14, 39)
    for x in (-40, -20, 20, 40): turret(x, -14, 4.6 if abs(x) == 40 else 4.0, 16 if abs(x) == 40 else 13, roof)
    b.box((0, -17, 33), (6, 2, 9), lit); b.box((0, -19.1, 28), (2.6, .2, 4.2), g(WARM, .8), jit=0)
    b.extrude([(-7, 42), (7, 42), (0, 51)], -19, -15, roof2)
    b.box((0, 4, 42), (20, 9, 16), wall)                              # keep
    for x in (-12, -4, 4, 12):
        for z in (44, 52):
            b.box((x, -5.2, z), (.9, .25, 1.7), g(WARM, 1), jit=0)
    V = [(-22, -7, 58), (22, -7, 58), (22, 15, 58), (-22, 15, 58), (-14, 4, 73), (14, 4, 73)]
    b.add(V, [[0, 1, 5, 4], [1, 2, 5], [2, 3, 4, 5], [3, 0, 4]], roof2)
    turret(-22, 2, 5.5, 34, roof, 3); turret(21, 4, 6.5, 44, roof, 3); turret(6, 12, 4.2, 55, roof2, 2)
    # village on the slopes
    for i in range(11):
        x = b.r.uniform(-80, 80); y = b.r.uniform(-48, -30)
        z = 30 * max(0, min(1, (1 - math.hypot(x, y / .6) / 110) / .72)) ** .9
        b.box((x, y, z + 1), (2.6, 2.2, 3), CREAM)
        b.extrude([(x - 3.1, z + 4), (x + 3.1, z + 4), (x, z + 7.6)], y - 2.6, y + 2.6, TILE if i % 3 else THATCH)
        b.box((x + .8, y - 2.35, z + 1.6), (.65, .2, .8), g(WARM, 1), jit=0)
    for i in range(28):
        x = b.r.uniform(-95, 95); y = b.r.uniform(-52, -24)
        z = 30 * max(0, min(1, (1 - math.hypot(x, y / .6) / 110) / .72)) ** .9
        far_tree(b, x, y, z - 1.5, b.r.uniform(2.4, 4), PINE_D if i % 3 else LEAF_D)
    return b.obj('castle')


def s_hills():
    b = B(41, (1, 1))
    f = hill(b, 120, 36, H('#4c7a38'), H('#6f9848'), 30, 6, .55, 5)
    for i in range(48):
        x = b.r.uniform(-100, 100); y = b.r.uniform(-50, 5)
        z = 36 * max(0, min(1, (1 - math.hypot(x, y / .55) / 120) / .72)) ** .9
        if z > 2: far_tree(b, x, y, z - 2, b.r.uniform(3, 5.5), PINE_D if i % 4 else LEAF_D)
    for x, y in ((-30, -34), (10, -40), (18, -36)):
        z = 36 * max(0, min(1, (1 - math.hypot(x, y / .55) / 120) / .72)) ** .9
        b.box((x, y, z + 1), (3, 2.4, 3.4), CREAM); b.extrude([(x - 3.6, z + 4.4), (x + 3.6, z + 4.4), (x, z + 8.4)], y - 3, y + 3, TILE)
        b.box((x, y - 2.55, z + 2), (.8, .2, 1), g(WARM, 1), jit=0)
    return b.obj('hills')


def s_watch():
    b = B(42, (1, 1))
    hill(b, 55, 22, H('#54803a'), H('#779c4c'), 22, 5, .7, 8)
    wall = H('#cfc7b8')
    b.lathe([(7, 18), (6, 52)], wall, seg=10)
    b.lathe([(6, 52), (7.6, 54), (7.6, 57)], H('#aaa297'), seg=10)
    b.lathe([(7.8, 57), (.05, 72)], H('#b4503a'), seg=10)
    flag(b, 0, 0, 71, BLUE, 4.5, 1.6)
    for z in (30, 42, 50): b.box((0, -6.5, z), (.9, .4, 1.6), g(WARM, 1), jit=0)
    for i in range(30):
        x, y = b.r.uniform(-40, 40), b.r.uniform(-28, -8)
        z = 22 * max(0, min(1, (1 - math.hypot(x, y / .7) / 55) / .72)) ** .9
        far_tree(b, x, y, z - 1.5, b.r.uniform(2.6, 4.4))
    return b.obj('watch')


# ============================================================ build
HAZARDS = {'barrel': h_barrel, 'prickly': h_prickly, 'log': h_log, 'ribs': h_ribs, 'ptero': h_ptero, 'saguaro': h_saguaro,
           'boulder': h_boulder, 'wagon': h_wagon, 'slab': h_slab}
SCENERY = {n[2:]: f for n, f in list(globals().items()) if n.startswith('s_')}
ALL = {**HAZARDS, **SCENERY}
ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
bpy.context.scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'

built = {}
for name, fn in ALL.items():
    if ONLY and name not in ONLY: continue
    r = fn(); built[name] = r if isinstance(r, list) else [r]
    o = built[name][0]
    pts = [o2.matrix_world @ v.co for o2 in built[name] for v in o2.data.vertices]
    lo = [round(min(p[i] for p in pts), 2) for i in range(3)]; hi = [round(max(p[i] for p in pts), 2) for i in range(3)]
    print('BOX', name, 'x', lo[0], hi[0], 'y', lo[1], hi[1], 'z', lo[2], hi[2], 'tris', sum(len(p.vertices) - 2 for o2 in built[name] for p in o2.data.polygons))

if not ONLY:
    objs = [o for v in built.values() for o in v]
    export('era-medieval.glb', objs)
else:
    for name, objs in built.items():
        pts = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
        lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
        c = (lo + hi) / 2; r = (hi - lo).length / 2
        d = Vector((.55, -1, .45)) if name in HAZARDS or name in ('gate', 'castle', 'hills', 'watch') else Vector((1, -.6, .4))
        cam = c + d.normalized() * r * 2.9
        preview(objs, f'medieval/{name}.png', cam, c, (640, 520))
