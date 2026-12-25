"""All scenery for assets/scenery.glb. Run:
blender -b --factory-startup --python-exit-code 1 --python blender/scenery.py [-- name ...]
With names it only builds and previews those; the GLB is written on a full run only."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import random

TAU = math.tau
SHOTS = os.path.join(ROOT, 'shots', 'scenery'); os.makedirs(SHOTS, exist_ok=True)

# warm strata, bottom to top
RED, RUST, ORANGE, AMBER, TAN, CREAM, PLUM, PINK = [hexc(h) for h in
    ('#a8432c', '#bd532d', '#d9722f', '#e8933f', '#dba866', '#f2d7a4', '#7e3a34', '#cf7a5c')]
SAND = hexc('#d09a5f')
STONE, STONE2 = hexc('#b4603a'), hexc('#d08a52')
BONE, BONE_D = hexc('#ecd3a2'), hexc('#a9845a')
WOOD, WOOD_D = hexc('#9a6b41'), hexc('#5f3f2a')
METAL, RUSTY, WHITE, DARK = hexc('#8d9298'), hexc('#9b4a2b'), hexc('#e4ddcd'), hexc('#2b2627')


def lin(a, b, t):
    return a * (1 - t) + b * t


def fnoise(p, freq, seed=0, octaves=3):
    return float(noise(np.array(p, float), freq, seed, octaves))


def obj(name, V, F, C, flat=False, per_face=False):
    """One mesh from lists; C is one colour per vertex, or per face."""
    o = make(name, V, F, (1, 1, 1), flat)
    me = o.data; n = len(me.loops); idx = np.empty(n, int)
    if per_face:
        for p in me.polygons: idx[p.loop_start:p.loop_start + p.loop_total] = p.index
    else:
        me.loops.foreach_get('vertex_index', idx)
    c = np.clip(np.asarray(C, float)[idx], 0, 1)
    me.color_attributes['Col'].data.foreach_set('color', np.c_[c, np.ones(n)].astype(np.float32).ravel())
    return o


class B:
    """Accumulates closed parts with per-vertex colours."""
    def __init__(s): s.V, s.F, s.C = [], [], []

    def add(s, V, F, colour):
        b = len(s.V); s.V += [tuple(v) for v in V]; s.F += [[b + i for i in f] for f in F]
        cs = colour if isinstance(colour, list) else [colour] * len(V)
        s.C += cs

    def tube(s, pts, radii, colour, sides=8, rib=0.0, round_end=True, squash=1.0):
        """colour: (3,) or fn(t, point, k) -> (3,)."""
        P = [Vector(p) for p in pts]; R = list(radii)
        if round_end:
            d = (P[-1] - P[-2]).normalized(); r = R[-1]
            P += [P[-1] + d * r * .55, P[-1] + d * r * .9]; R += [r * .75, r * .35]
        V, C, F = [], [], []; prev = None
        for i, p in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            a = prev if prev else d.orthogonal().normalized()
            a = (a - d * a.dot(d)).normalized(); b = d.cross(a); prev = a
            for k in range(sides):
                th = TAU * k / sides; r = R[i] * (1 + (rib if k % 2 == 0 else -rib))
                v = p + a * math.cos(th) * r + b * math.sin(th) * r * squash
                V.append(v); C.append(colour(i / (len(P) - 1), v, k) if callable(colour) else colour)
        n = len(P)
        for i in range(n - 1):
            for k in range(sides):
                j = (k + 1) % sides
                F.append([i * sides + k, i * sides + j, (i + 1) * sides + j, (i + 1) * sides + k])
        F.append([k for k in range(sides)][::-1]); F.append([(n - 1) * sides + k for k in range(sides)])
        s.add(V, F, C)

    def obox(s, c, half, colour, rot=(0, 0, 0)):
        from mathutils import Euler
        M = Euler(rot).to_matrix()
        V = [Vector(c) + M @ Vector((x * half[0], y * half[1], z * half[2])) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
        s.add(V, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], colour)

    def obj(s, name, flat=False): return obj(name, s.V, s.F, s.C, flat)


# ---------------------------------------------------------------- mesas
def mesa_body(V, F, C, cx, cy, rx, ry, H, levels, seed, seg=68, lean=(0, 0)):
    """levels: (height fraction, radius fraction, colour of the band ABOVE this ring)."""
    rng = random.Random(seed); base = len(V)
    outline = []
    for k in range(seg):
        th = TAU * k / seg; d = np.array([math.cos(th), math.sin(th), 0])
        ex = abs(d[0]) ** .75 * np.sign(d[0]); ey = abs(d[1]) ** .75 * np.sign(d[1])   # squarish plan
        lob = fnoise(d * 1.9, 1, seed, 2)                  # big bays and headlands
        but = 1 - 2 * abs(fnoise(d * 4.6, 1, seed + 3, 2))  # sharp vertical flutes
        gul = max(0, 1 - abs(fnoise(d * 2.7, 1, seed + 4, 2)) * 7)   # a few deep clefts
        outline.append((ex, ey, lob, but, d, gul))
    rows = len(levels)
    for i, (hf, rf, _) in enumerate(levels):
        cliff = float(smooth(.12, .3, hf))
        for k, (ex, ey, lob, but, d, gul) in enumerate(outline):
            m = (1 + lob * .42 + but * (.04 + .08 * cliff) - gul * (.04 + .15 * float(smooth(.25, 1, hf)))
                 + fnoise(d * 3.5 + hf * 5, 1, seed + 9, 2) * .11 * cliff + fnoise(d * 8 + hf * 17, 1, seed + 11, 2) * .045)
            z = H * hf
            if 0 < i:
                z += H * .014 * fnoise(d * 2.2, 1, seed + 5) * min(1, hf * 4)
                if hf > .85: z -= H * .045 * gul * (hf - .85) / .15                   # notched rim
                if i == rows - 1: z += H * .045 * fnoise(d * 4, 1, seed + 7)
            V.append((cx + lean[0] * hf + ex * rx * rf * m, cy + lean[1] * hf + ey * ry * rf * m, z))
    for i in range(rows - 1):
        col = levels[i][2]
        flatish = (levels[i][1] - levels[i + 1][1]) > .03   # ledge or slope: dusted with sand
        for k in range(seg):
            j = (k + 1) % seg; but = outline[k][3]
            a, b = base + i * seg, base + (i + 1) * seg
            F.append([a + k, a + j, b + j, b + k])
            c = col * (1 + .15 * (but - .35) - .3 * outline[k][5] + rng.uniform(-.06, .06))
            if flatish and levels[i][0] > .2: c = lin(c, SAND, .4)
            C.append(c)
    top = base + (rows - 1) * seg; tz = levels[-1][0] * H
    mid = len(V)
    mx, my = cx + lean[0], cy + lean[1]
    for k in range(seg):
        v = V[top + k]
        V.append((mx + (v[0] - mx) * .62, my + (v[1] - my) * .62, tz + H * .016 + H * .012 * fnoise(outline[k][4] * 4, 1, seed + 8)))
    V.append((mx, my, tz + H * .03))
    for k in range(seg):
        j = (k + 1) % seg
        F.append([top + k, top + j, mid + j, mid + k]); C.append(lin(levels[-2][2], SAND, .45) * (1 + rng.uniform(-.05, .05)))
        F.append([mid + k, mid + j, len(V) - 1]); C.append(SAND * (1 + rng.uniform(-.05, .05)))


TALUS = [(0, 1.0, lin(SAND, RED, .3)), (.07, .9, lin(SAND, RED, .5)), (.15, .80, PLUM), (.23, .735, RED)]


def finish_mesa(name, V, F, C):
    o = obj(name, V, F, C, True, True); ao(o, 9, .6); return o


def buttress(V, F, C, x, y, rx, ry, H, frac, L, seed, seg=24):
    """A partly detached fin of the lower strata, so the bands line up with the parent."""
    mesa_body(V, F, C, x, y, rx, ry, H, [(h, r * 1.08, c) for h, r, c in L if h <= frac], seed, seg)


def mesaA():
    V, F, C = [], [], []
    L = TALUS + [(.33, .725, CREAM), (.37, .73, RUST), (.46, .715, RUST), (.47, .665, ORANGE), (.57, .655, AMBER),
                 (.63, .65, PLUM), (.66, .662, ORANGE), (.73, .645, CREAM), (.79, .635, RUST), (.80, .60, ORANGE),
                 (.89, .59, PINK), (.91, .625, TAN), (.955, .63, CREAM), (1.0, .60, CREAM)]
    mesa_body(V, F, C, 0, 0, 39, 27, 34, L, 11, 72)
    buttress(V, F, C, 36, -9, 10, 10, 34, .66, L, 71)
    buttress(V, F, C, -19, -19, 12, 10, 34, .47, L, 77)
    return finish_mesa('mesaA', V, F, C)


def mesaB():
    V, F, C = [], [], []
    low = TALUS + [(.31, .72, CREAM), (.345, .725, RUST), (.43, .705, ORANGE), (.50, .70, AMBER), (.53, .715, TAN), (.56, .69, TAN)]
    mesa_body(V, F, C, 0, 0, 38, 29, 42, low, 23, 56)
    up = [(.50, 1.03, RED), (.60, .93, RED), (.66, .915, PLUM), (.69, .93, ORANGE), (.79, .89, CREAM), (.83, .88, RUST),
          (.84, .81, ORANGE), (.93, .80, PINK), (.95, .85, CREAM), (1.0, .82, CREAM)]
    mesa_body(V, F, C, -7, 1, 19, 18, 42, up, 31, 44, lean=(1, 0))
    buttress(V, F, C, 27, -17, 11, 10, 42, .345, low, 83)
    buttress(V, F, C, -30, -12, 9, 11, 42, .5, low, 89)
    return finish_mesa('mesaB', V, F, C)


def mesaC():
    V, F, C = [], [], []
    butte = TALUS + [(.34, .70, CREAM), (.375, .71, RUST), (.50, .68, ORANGE), (.60, .665, PLUM), (.635, .68, AMBER),
                     (.74, .655, ORANGE), (.75, .60, CREAM), (.82, .59, RUST), (.92, .565, TAN), (.94, .61, CREAM), (1.0, .57, CREAM)]
    mesa_body(V, F, C, -8, 0, 27, 25, 43, butte, 42, 56)
    spire = [(0, 1.7, lin(SAND, RED, .3)), (.12, 1.2, PLUM), (.22, .95, RED), (.34, .86, CREAM), (.38, .88, RUST), (.52, .76, ORANGE),
             (.62, .70, PLUM), (.655, .76, AMBER), (.77, .60, ORANGE), (.82, .52, CREAM), (.88, .66, RUST), (.95, .72, TAN), (1.0, .55, TAN)]
    buttress(V, F, C, -24, -18, 10, 9, 43, .50, butte, 97)
    mesa_body(V, F, C, 23, -3, 8, 8.5, 37, spire, 53, 32, lean=(1.5, 0))
    return finish_mesa('mesaC', V, F, C)


# ---------------------------------------------------------------- arch and rocks
def strata_cut(o, levels, colour_of, jitter=.04, seed=1):
    """Slice the mesh at horizontal band edges so strata stay crisp, then colour faces."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for z in levels:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1), dist=1e-4)
    bm.to_mesh(o.data); bm.free(); me = o.data; me.update()
    rng = random.Random(seed); C = np.empty((len(me.loops), 3))
    for p in me.polygons:
        c = colour_of(np.array(p.center), np.array(p.normal)) * (1 + rng.uniform(-jitter, jitter))
        C[p.loop_start:p.loop_start + p.loop_total] = c
    me.polygons.foreach_set('use_smooth', [False] * len(me.polygons))
    me.color_attributes['Col'].data.foreach_set('color', np.c_[np.clip(C, 0, 1), np.ones(len(C))].astype(np.float32).ravel())


ARCH_BANDS = [(1.3, RED), (2.5, RUST), (3.0, CREAM), (4.4, ORANGE), (5.3, RED), (6.6, AMBER), (7.2, PLUM), (8.4, ORANGE),
              (9.5, RUST), (10.1, CREAM), (11.3, ORANGE), (12.1, PINK), (13.0, AMBER), (99, CREAM)]
HARD = [(2.75, .28), (5.9, .2), (9.8, .34), (12.0, .2), (13.4, .25)]


def arch():
    f = Field((-14, -3, -.6), (14, 3, 15.2), .2)
    for sg, lean in ((-1, 0), (1, .25)):
        f.limb((sg * 9.6, 0, -.3), (sg * 8.1, lean * .4, 4.2), 2.9, 1.75, .6)
        f.limb((sg * 8.1, lean * .4, 4.2), (sg * 7.9, 0, 9), 1.75, 2.1, .6)
        f.ball((sg * 10.3, .3 * sg, .5), (2.5, 2.3, 2.2), .8)
        f.ball((sg * 11.6, -.6, .2), (1.6, 1.7, 1.2), .3)
    top = [(-7.9, 0, 8.6), (-5.2, 0, 10.7), (-1.8, 0, 11.45), (2, 0, 11.7), (5.4, 0, 11.0), (7.9, 0, 8.8)]
    rad = [2.35, 1.9, 1.6, 1.8, 2.05, 2.4]
    for i in range(5): f.limb(top[i], top[i + 1], rad[i], rad[i + 1], .9)
    f.ball((3.3, 0, 12.5), (2.6, 1.9, 1.3), .6); f.ball((-6.6, 0, 11.2), (1.9, 1.8, 1.5), .5)
    x, y, z = f.P[..., 0], f.P[..., 1], f.P[..., 2]
    ledge = np.zeros_like(z)
    for h, a in HARD: ledge += a * np.exp(-((z - h) / .38) ** 2)
    for h in (1.3, 4.6, 7.2, 11.0): ledge -= .2 * np.exp(-((z - h) / .25) ** 2)    # soft seams recess
    f.D -= ledge * 1.15
    f.D += noise(f.P * [1, 1, .35], .75, 4, 3) * .6 + noise(f.P, 1.9, 8, 2) * .14  # vertical fluting
    f.D = np.maximum(f.D, np.abs(y) - (2.05 + noise(f.P * [1, 0, 1], .5, 6) * .3))   # about 4 m deep
    f.D = np.maximum(f.D, z - (14.0 + noise(f.P, .4, 2) * .25))
    open_d = np.maximum(f.d_box((0, 0, 2.5), (6.1, 9, 5.6), 3.2), -9)              # guaranteed opening
    f.cut(open_d, .5)
    o = f.mesh('arch', (1, 1, 1), 1750, True)

    def col(c, n):
        band = next(cc for h, cc in ARCH_BANDS if c[2] + .12 * math.sin(c[0] * .5) < h)
        if n[2] > .65: band = lin(band, SAND, .4)
        return band * (1 + .1 * fnoise(c * [1, 1, .15], 1.1, 12))
    strata_cut(o, [h for h, _ in ARCH_BANDS[:-1]], col)
    ao(o, 3, .65, rays=24); return o


def rock_mesh(name, blobs, seed, bands):
    """Faceted boulder(s): jittered icospheres with a few flat fracture planes."""
    rng = random.Random(seed); V, F = [], []
    for c, r, sub in blobs:
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        planes = []
        for i in range(11):
            n = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-.2, .5))).normalized(); planes.append((n, rng.uniform(.56, .8)))
        planes.append((Vector((rng.uniform(-.2, .2), rng.uniform(-.2, .2), 1)).normalized(), .7))
        base = len(V); bm.verts.index_update()
        for v in bm.verts:
            p = v.co.copy()
            for n, d in planes:
                over = p.dot(n) - d
                if over > 0: p -= n * over
            p *= 1 + .2 * fnoise(p * 1.6, 1, seed, 3)
            V.append((c[0] + p.x * r[0], c[1] + p.y * r[1], max(-.06, c[2] + p.z * r[2])))
        F += [[base + v.index for v in f.verts] for f in bm.faces]; bm.free()
    o = make(name, V, F, STONE, True)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 230 / len(F)); bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='d')
    top = max(v[2] for v in V)

    def col(c, n):
        h = c[2] / top + .03 * math.sin(c[0] * 3)
        band = next(cc for t, cc in bands if h < t)
        return lin(band, SAND, .45) if n[2] > .75 else band
    strata_cut(o, [t * top for t, _ in bands[:-1]], col, .09, seed)
    ao(o, .7, .65); return o


def rockA():
    return rock_mesh('rockA', [((0, 0, .42), (.72, .62, .6), 3), ((.68, -.25, .14), (.3, .28, .25), 2)], 3,
                     [(.25, RED), (.52, STONE), (.64, CREAM), (9, STONE2)])


def rockB():
    return rock_mesh('rockB', [((0, 0, .75), (1.25, .85, 1.0), 3), ((-1.1, .1, .25), (.55, .5, .42), 2)], 14,
                     [(.2, PLUM), (.42, RUST), (.52, CREAM), (.76, STONE), (9, STONE2)])


def rockC():
    return rock_mesh('rockC', [((0, 0, 1.3), (.72, .65, 1.6), 3), ((.65, .15, .45), (.55, .55, .75), 2)], 27,
                     [(.18, RED), (.34, STONE), (.42, CREAM), (.66, RUST), (.74, TAN), (9, STONE2)])


# ---------------------------------------------------------------- plants
def blade(b, base, az, lean, length, width, c0, c1, droop, sides=3, segs=3, thick=.45):
    d = Vector((math.cos(az), math.sin(az), 0)); side = Vector((-d.y, d.x, 0)); p = Vector(base)
    V, C, F = [], [], []; ang = lean; step = length / segs
    for i in range(segs + 1):
        t = i / segs; up = d * math.sin(ang) + Vector((0, 0, math.cos(ang))); nrm = up.cross(side).normalized()
        w = width * (1 - t ** 1.6) * (.75 + .5 * math.sin(math.pi * min(t * 1.3, 1))) + width * .04
        ring = ([side * w, -side * w, -nrm * w * thick] if sides == 3 else
                [side * w, nrm * w * thick * .15, -side * w, -nrm * w * thick])
        for r in ring: V.append(p + r); C.append(lin(c0, c1, t))
        p = p + up * step; ang += droop / segs
    for i in range(segs):
        for k in range(sides):
            j = (k + 1) % sides
            F.append([i * sides + k, i * sides + j, (i + 1) * sides + j, (i + 1) * sides + k])
    F.append(list(range(sides))[::-1]); F.append([segs * sides + k for k in range(sides)])
    b.add(V, F, C)


def tuft():
    b = B(); rng = random.Random(5); root = hexc('#8a6a34'); tips = [hexc(h) for h in ('#f0cf7a', '#e2b85c', '#f7dfa0')]
    for i in range(29):
        az = i * 2.399; q = (i / 29) ** .5
        blade(b, (math.cos(az) * q * .16, math.sin(az) * q * .16, -.02), az + rng.uniform(-.3, .3), .1 + q * .75,
              rng.uniform(.45, .8) * (1.1 - .3 * q), .022, root, tips[i % 3], rng.uniform(.2, .8))
    o = b.obj('tuft', True); ao(o, .3, .45, rays=20); return o


def agave():
    b = B(); rng = random.Random(9)
    c0, c1, c2 = hexc('#4f7a63'), hexc('#8fb59a'), hexc('#c9b36a')
    for i in range(16):
        az = i * 2.399; q = i / 15
        lean = .12 + q * 1.15
        blade(b, (math.cos(az) * .08 * q, math.sin(az) * .08 * q, .05), az, lean, rng.uniform(.75, .95) * (.75 + .35 * q), .14,
              lin(c0, c1, .15), lin(c1, c2, .15 + .4 * q * rng.random()), -.45 * q, 4, 4, .5)
    o = b.obj('agave', True); ao(o, .5, .65); return o


def joshua():
    b = B(); rng = random.Random(21)
    bark, bark2 = hexc('#8d6a48'), hexc('#66492f'); leaf, leaf2, dry = hexc('#4e6b3a'), hexc('#a9bd62'), hexc('#b08d55')

    def shag(t, v, k): return lin(bark2, bark, .5 + .5 * math.sin(v.z * 17 + k * 2.1))

    def branch(pts, r0, r1):
        P = [Vector(p) for p in pts]; path, rad = [], []
        for i in range(len(P) - 1):
            for j in range(3):
                t = j / 3; path.append(P[i].lerp(P[i + 1], t))
        path.append(P[-1])
        for i in range(len(path)):
            rad.append(lin(r0, r1, i / (len(path) - 1)) * (1 + (.14 if i % 2 else -.06)))
        b.tube(path, rad, shag, 7)

    def rosette(c, axis, size):
        c, axis = Vector(c), Vector(axis).normalized()
        b.tube([c - axis * .22, c, c + axis * .08], [.11, .2, .12], lin(leaf, dry, .5), 6)
        n = 34
        for i in range(n):
            z = 1 - 1.55 * (i + .5) / n; th = i * 2.399; r = math.sqrt(max(0, 1 - z * z))
            d = axis.rotation_difference(Vector((0, 0, 1))).inverted() @ Vector((r * math.cos(th), r * math.sin(th), z))
            tip = c + d * size * rng.uniform(.82, 1.1); s = d.orthogonal().normalized(); t = d.cross(s); w = .045
            base = c + d * .1
            col = dry if z < -.2 else lin(leaf, leaf2, max(0, z) * rng.uniform(.6, 1))
            b.add([base + s * w, base + t * w * .9, base - s * w, tip], [[0, 1, 3], [1, 2, 3], [2, 0, 3], [0, 2, 1]],
                  [col * .7, col * .7, col * .7, lin(col, leaf2, .5 if z >= -.2 else 0)])

    branch([(0, 0, -.05), (.08, 0, 1.0), (0, .03, 1.9)], .27, .2)
    branch([(0, .03, 1.9), (-.55, 0, 2.45), (-.78, -.05, 3.15)], .18, .12)
    branch([(0, .03, 1.9), (.5, .1, 2.55), (.55, .15, 3.05)], .18, .13)
    branch([(.5, .1, 2.55), (1.05, 0, 2.8), (1.2, -.05, 3.2)], .12, .1)
    branch([(.55, .15, 3.05), (.25, .1, 3.5)], .11, .09)
    branch([(.05, 0, 1.2), (.55, -.25, 1.55), (.72, -.35, 2.0)], .13, .09)
    for c, ax in (((-.8, -.05, 3.35), (-.25, 0, 1)), ((1.23, -.06, 3.4), (.35, 0, 1)), ((.18, .1, 3.65), (-.15, 0, 1)),
                  ((.75, -.37, 2.17), (.4, -.3, 1))):
        rosette(c, ax, .46)
    o = b.obj('joshua', True); ao(o, .5, .6); return o


def cactusFar():
    b = B(); g, g2 = hexc('#4c7d4a'), hexc('#77a358')

    def col(t, v, k): return g2 if k % 2 == 0 else g
    b.tube([(0, 0, -.05), (0, 0, 1.0), (0, 0, 2.0), (0, 0, 2.75)], [.27, .3, .29, .25], col, 10, .12)
    b.tube([(-.1, 0, 1.15), (-.55, 0, 1.2), (-.72, 0, 1.45), (-.73, 0, 2.15)], [.16, .18, .18, .16], col, 8, .12)
    b.tube([(.1, 0, 1.55), (.5, 0, 1.62), (.64, 0, 1.85), (.65, 0, 2.3)], [.14, .16, .16, .14], col, 8, .12)
    fl = hexc('#f2607a')
    b.tube([(0, 0, 2.93), (0, 0, 3.0)], [.07, .09], fl, 6)
    o = b.obj('cactusFar', True); ao(o, .6, .6); return o


# ---------------------------------------------------------------- bones
def skull():
    f = Field((-1.3, -1.35, -.15), (1.3, 1.1, 1.8), .032)
    f.ball((0, .35, .78), (.6, .62, .52))
    f.limb((0, .15, .72), (0, -.85, .42), .45, .25, .22)
    f.ball((0, -.9, .4), (.28, .27, .22), .12)
    for s in (-1, 1):
        f.ball((s * .38, -.02, .95), (.3, .25, .2), .14)          # brow ridge
        f.limb((s * .44, .15, .6), (s * .33, -.45, .4), .17, .12, .12)   # cheek bar
        f.limb((s * .38, .05, 1.08), (s * .72, -.02, 1.38), .14, .08, .08)  # horns
        f.limb((s * .72, -.02, 1.38), (s * .82, -.34, 1.6), .08, .025, .03)
        f.limb((s * .4, .55, .6), (s * .62, .78, .12), .2, .12, .12)
    f.limb((0, -.62, .66), (0, -.82, .9), .11, .025, .06)          # nose horn
    for s in (-1, 1):
        f.cut(f.d_ball((s * .46, -.2, .72), (.24, .24, .21)), .05)
        f.cut(f.d_ball((s * .42, .28, .62), (.22, .17, .2)), .04)
        f.cut(f.d_ball((s * .14, -1.08, .5), (.09, .17, .08)), .03)
    f.cut(f.d_box((0, -.55, -.05), (1.0, .75, .34), .15), .04)     # flat underside of the jaw line
    f.D += noise(f.P, 7, 2, 2) * .012

    def col(p, n):
        c = mix(BONE_D, BONE, smooth(.1, .9, p[:, 2] + noise(p, 3, 5) * .3))
        hole = np.zeros(len(p))
        for s in (-1, 1):
            hole = np.maximum(hole, 1 - smooth(.19, .29, np.linalg.norm(p - [s * .42, -.14, .72], axis=1)))
            hole = np.maximum(hole, 1 - smooth(.1, .18, np.linalg.norm(p - [s * .14, -1.06, .5], axis=1)))
            hole = np.maximum(hole, 1 - smooth(.14, .22, np.linalg.norm(p - [s * .38, .28, .62], axis=1)))
        return mix(c * [.82, .78, .7], hexc('#4a3226'), hole)
    head = f.mesh('skull', col, 1400)
    b = B()
    for s in (-1, 1):
        for i, (y, x, z) in enumerate([(-1.04, .12, .3), (-.88, .22, .29), (-.7, .26, .29), (-.52, .29, .29), (-.34, .32, .3)]):
            ln = .24 - .02 * i + (.05 if i == 1 else 0)
            b.tube([(s * x, y, z + .06), (s * x * 1.05, y, z - ln * .5), (s * x * 1.04, y + .04, max(-.02, z - ln))],
                   [.062, .045, .008], BONE, 5, round_end=False)
    o = join('skull', [head, b.obj('teeth', True)]); ao(o, .45, .7, rays=32); return o


def spline(pts, radii, n=3):
    """Catmull-Rom through pts."""
    P = [Vector(p) for p in pts]; P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]; out, rr = [], []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for j in range(n):
            t = j / n
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t))
            rr.append(lin(radii[i - 1], radii[i], t))
    return out + [P[-2]], rr + [radii[-1]]


def ribcage():
    b = B(); rng = random.Random(8)

    def col(t, v, k): return lin(BONE_D, BONE, float(smooth(0, .9, v.z)) * (.85 + .15 * math.sin(k * 3 + v.x * 5)))
    spine = lambda y: .55 + .35 * math.sin((y + 1.5) / 3 * 2.6)
    for i in range(9):
        y = -1.3 + i * .32; z = spine(y)
        b.tube([(0, y - .12, spine(y - .12)), (0, y + .1, spine(y + .1))], [.13, .12], col, 6)
        b.tube([(0, y, z + .08), (0, y + .08, z + .28), (0, y + .18, z + .42)], [.07, .045, .02], col, 4)
    for i in range(6):
        y = -1.2 + i * .5; z = spine(y); w = 1.0 + .35 * math.sin((i + .7) / 6 * math.pi)
        for s in (-1, 1):
            broken = (i, s) in ((0, 1), (4, -1), (5, 1))
            pts = [(s * .06, y, z), (s * w * .55, y + .02, z + .34), (s * w * .95, y + .08, z + .12),
                   (s * w * 1.08, y + .14, z * .5), (s * w * .98, y + .2, -.08)]
            r = [.1, .095, .085, .07, .05]
            if broken: pts, r = pts[:3], [.1, .095, .06]; pts[2] = (s * w * .82, y + .08, z + .3)
            p, q = spline(pts, r, 2 if broken else 2)
            b.tube(p, q, col, 4, squash=.7)
    for i in range(8):                                          # drifted sand stones over the buried ends
        s = -1 if i % 2 else 1; y = -1.15 + (i // 2) * .75 + rng.uniform(-.1, .1); x = s * rng.uniform(.95, 1.25)
        b.tube([(x, y, -.08), (x + .03, y, rng.uniform(.04, .11))], [rng.uniform(.16, .28), .08], lin(SAND, STONE2, rng.random() * .5), 5, round_end=False)
    o = b.obj('ribcage', False); ao(o, .6, .65)
    # crisp ends, soft sides
    o.data.set_sharp_from_angle(angle=math.radians(55))
    return o


# ---------------------------------------------------------------- relics
def mast():
    b = B(); rng = random.Random(3)
    lean = lambda z: Vector((z * .17 + max(0, z - 6.3) * .55, z * .02, z - max(0, z - 6.3) * .2))

    def leg(k, z):
        r = .62 - .045 * z; th = TAU * k / 3 + .4
        return lean(z) + Vector((math.cos(th) * r, math.sin(th) * r, 0))
    hs = [0, 1.05, 2.1, 3.15, 4.2, 5.25, 6.3, 7.3, 8.3, 9.2]
    for i in range(len(hs) - 1):
        c = RUSTY if i % 2 == 0 else WHITE
        for k in range(3):
            if i == 8 and k == 1: continue                      # snapped leg
            b.tube([leg(k, hs[i] - (.1 if i == 0 else 0)), leg(k, hs[i + 1])], [.075, .072], c, 5, round_end=False)
            b.tube([leg(k, hs[i + 1]), leg((k + 1) % 3, hs[i + 1])], [.035, .035], lin(c, METAL, .35), 4, round_end=False)
            if not (i in (5, 7) and k == 2):
                a, d = (k, (k + 1) % 3) if i % 2 else ((k + 1) % 3, k)
                b.tube([leg(a, hs[i]), leg(d, hs[i + 1])], [.03, .03], METAL, 4, round_end=False)
    for z, k in ((5.6, 0), (7.6, 2), (8.3, 1)):               # antenna panels, one hanging
        p = leg(k, z); d = (p - lean(z)).normalized(); tilt = .5 if z == 8.3 else 0
        c = p + d * .28 - Vector((0, 0, .25 if tilt else 0))
        b.obox(c, (.07, .17, .5), WHITE, (tilt, tilt * .7, math.atan2(d.y, d.x)))
        b.tube([p, c], [.03, .03], DARK, 4, round_end=False)
    drum = leg(2, 4.3) + Vector((-.1, -.3, 0))
    b.tube([drum, drum + Vector((-.1, -.24, 0))], [.42, .45], WHITE, 12, round_end=False)
    b.tube([drum + Vector((-.1, -.24, 0)), drum + Vector((-.13, -.3, 0))], [.3, .08], METAL, 12, round_end=False)
    top = leg(0, 9.2); b.tube([top, top + Vector((.35, 0, .55)), top + Vector((.85, 0, .4))], [.035, .025, .02], DARK, 4)
    for k, end, z in ((2, (-3.2, -.5, 0), 6.3), (1, (2.2, 1.6, 0), 3.15)):   # slack and fallen cables
        a, e = leg(k, z), Vector(end)
        pts = [a.lerp(e, t) - Vector((0, 0, math.sin(t * math.pi) * .9)) for t in (0, .2, .4, .6, .8, 1)]
        for p in pts: p.z = max(p.z, .02)
        b.tube(pts, [.022] * 6, DARK, 4)
    for k in range(3):
        p = leg(k, 0); b.obox((p.x, p.y, .08), (.22, .22, .16), hexc('#a79a86'), (0, 0, .4 + k))
    o = b.obj('mast', True); ao(o, .5, .55, rays=20); return o


def dish():
    b = B()
    tilt = Vector((.28, -.72, .64)).normalized(); c = Vector((0, -.1, 2.35))
    u = Vector((0, 0, 1)).cross(tilt).normalized(); v = tilt.cross(u)
    R, depth, n, rings = 1.85, .55, 24, 4
    rng = random.Random(4)

    def pt(i, k, off):
        r = R * i / rings; th = TAU * k / n
        if i == rings and k in (3, 4, 5): r *= (.72, .62, .8)[k - 3]     # broken rim
        return c + u * math.cos(th) * r + v * math.sin(th) * r + tilt * (depth * (r / R) ** 2 - .3 - off)
    V, F, FC = [], [], []                                  # one closed shell, so normals are sound
    for off in (0, .09):
        V.append(pt(0, 0, off)); V += [pt(i, k, off) for i in range(1, rings + 1) for k in range(n)]
    half = len(V) // 2

    def vid(side, i, k):
        return side * half + (0 if i == 0 else 1 + (i - 1) * n + k % n)
    for side in (0, 1):
        for i in range(rings):
            for k in range(n):
                front = lin(WHITE, METAL, .25 * ((k // 3 + i // 2) % 2))
                if (i, k) in ((2, 14), (3, 14), (3, 15)): front = DARK
                elif (i, k) in ((3, 4), (2, 4), (3, 9), (1, 20)) or (i == 3 and k in (19, 20)): front = lin(RUSTY, WHITE, .25 + rng.random() * .2)
                q = [vid(side, i, k), vid(side, i + 1, k), vid(side, i + 1, k + 1), vid(side, i, k + 1)]
                if i == 0: q = q[:3]
                F.append(q[::-1] if side else q); FC.append(lin(METAL, DARK, .25) if side else front)
    for k in range(n):
        F.append([vid(0, rings, k + 1), vid(0, rings, k), vid(1, rings, k), vid(1, rings, k + 1)]); FC.append(RUSTY)
    bowl = obj('bowl', V, F, FC, True, True)
    rim = [pt(rings, k % n, .045) for k in range(n + 1)]
    b.tube(rim, [.075] * len(rim), RUSTY, 5, round_end=False)
    hub = c - tilt * .35
    focus = c + tilt * 1.0
    for k in (1, 9, 17):
        b.tube([pt(rings, k, -.03), focus], [.035, .03], METAL, 4, round_end=False)
    b.tube([focus - tilt * .12, focus + tilt * .18], [.16, .11], DARK, 8)
    b.tube([hub + tilt * .05, hub - tilt * .35], [.45, .34], METAL, 10, round_end=False)
    knee = Vector((0, .42, 1.45))
    b.tube([hub - tilt * .2, knee], [.24, .26], METAL, 8)
    b.tube([(0, .42, -.05), (0, .42, 1.5)], [.34, .25], lin(WHITE, METAL, .5), 10)
    b.tube([(0, .42, -.05), (0, .42, .28)], [.75, .65], hexc('#a79a86'), 8, round_end=False)
    for x in (-.7, .7):
        b.tube([(x, -.05, 0), (0, .42, 1.1)], [.07, .07], RUSTY, 5, round_end=False)
    o = join('dish', [b.obj('dish', True), bowl]); ao(o, .8, .6, rays=20); return o


def sign():
    b = B(); rng = random.Random(6)
    b.tube([(0, .1, -.05), (.04, .1, .8), (.02, .1, 1.72)], [.1, .09, .085], lambda t, v, k: WOOD_D if k % 3 else WOOD, 7, round_end=False)
    for i, (z, tone) in enumerate(((1.07, .92), (1.45, 1.06), (1.83, .98))):    # three planks
        b.obox((rng.uniform(-.03, .03), 0, z), (.66 + rng.uniform(-.03, .03), .055, .18), WOOD * tone, (0, rng.uniform(-.025, .025), 0))
    for x in (-.5, .5):
        for z in (1.11, 1.79): b.tube([(x, -.05, z), (x, -.08, z)], [.028, .022], DARK, 6, round_end=False)
    ink = hexc('#fff3d6'); cz = 1.09; y = -.08

    def bar(a, e, w, col, yy=y):
        a, e = Vector((a[0], yy, a[1])), Vector((e[0], yy, e[1])); d = e - a
        b.obox((a + e) / 2, (d.length / 2 + w * .25, .016, w), col, (0, -math.atan2(d.z, d.x), 0))
    for r in (.28, .52, .76):                                     # wifi arcs
        pts = [(math.cos(t) * r, cz + math.sin(t) * r) for t in np.linspace(math.radians(44), math.radians(136), 2 + int(r * 7))]
        for p, q in zip(pts, pts[1:]): bar(p, q, .065, ink)
    b.tube([(0, y + .02, cz + .03), (0, y - .02, cz + .03)], [.1, .1], ink, 10, round_end=False)
    bar((-.5, 1.86), (.5, .98), .11, DARK, -.105)
    bar((-.5, 1.86), (.5, .98), .065, hexc('#e8392a'), -.125)
    for i in range(5):
        a = i * 1.3
        b.tube([(math.cos(a) * .19, .1 + math.sin(a) * .19, -.02), (math.cos(a) * .2, .1 + math.sin(a) * .2, .06)], [.11, .07], STONE, 6)
    o = b.obj('sign', True); ao(o, .25, .5); return o


# ---------------------------------------------------------------- build
ORDER = [mesaA, mesaB, mesaC, arch, rockA, rockB, rockC, tuft, agave, joshua, cactusFar, skull, ribcage, mast, dish, sign]
LIMIT = dict(mesaA=4000, mesaB=4000, mesaC=4000, arch=4000, rockA=600, rockB=600, rockC=600, tuft=600, agave=600,
             cactusFar=600, sign=600, joshua=1800, skull=1800, ribcage=1800, mast=1800, dish=1800)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
objs = {}
for fn in ORDER:
    if not args or fn.__name__ in args:
        objs[fn.__name__] = fn()
for n, o in objs.items():
    t = sum(len(p.vertices) - 2 for p in o.data.polygons)
    co = np.array([v.co for v in o.data.vertices])
    print('CHECK', n, t, 'tris', 'OK' if t <= LIMIT[n] else 'OVER', 'dim', np.round(np.ptp(co, axis=0), 2), 'minz', round(float(co[:, 2].min()), 2))
if not args:
    export('scenery.glb', list(objs.values()))


def shot(names, file, cam, look, size=(1200, 700), lens=45, xs=None, ground=True):
    names = [n for n in names if n in objs]
    if not names: return
    shown = [objs[n] for n in names]
    for n, o, x in zip(names, shown, xs or [0] * len(names)): o.location.x = x
    g = box('ground', (0, 0, -.5), (900, 900, .5), hexc('#c99a64'), bevel=0)
    preview(shown + ([g] if ground else []), 'scenery/' + file, cam, look, size, lens)
    bpy.data.objects.remove(g)
    for o in shown: o.location.x = 0


shot(['mesaA', 'mesaB', 'mesaC'], 'mesas.png', (0, -330, 30), (0, 0, 20), (1600, 520), 50, (-105, 5, 110))
for m in ('mesaA', 'mesaB', 'mesaC'):
    if args: shot([m], m + '.png', (70, -135, 45), (0, 0, 17), (1000, 620))
shot(['arch'], 'arch.png', (7, -36, 4), (0, 0, 6.8), (1000, 700))
shot(['arch'], 'arch_side.png', (-27, -25, 12), (0, 0, 6), (900, 700))
shot(['rockA', 'rockB', 'rockC'], 'rocks.png', (1, -10, 4), (0, 0, .9), (1200, 520), 50, (-3.3, 0, 3.1))
shot(['tuft', 'agave', 'cactusFar', 'joshua'], 'plants.png', (.5, -10.5, 3.6), (0, 0, 1.6), (1200, 700), 48, (-3.3, -1.6, .5, 3.0))
shot(['tuft', 'agave'], 'small.png', (0, -3.6, 1.6), (0, 0, .4), (900, 500), 50, (-.9, .8))
shot(['skull'], 'skull.png', (2.2, -4.2, 2.0), (0, 0, .7), (900, 650), 55)
shot(['ribcage'], 'ribcage.png', (3.8, -4.8, 2.8), (0, 0, .5), (900, 650), 50)
shot(['mast', 'dish', 'sign'], 'relics.png', (-1, -19, 5), (0, 0, 3.4), (1200, 800), 48, (-4.6, 1.5, 5.8))
shot(['sign', 'dish'], 'signdish.png', (0, -8.5, 2.6), (0, 0, 1.6), (1200, 700), 48, (-2, 1.6))
