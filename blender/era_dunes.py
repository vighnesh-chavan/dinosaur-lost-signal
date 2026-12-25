"""Era "dunes" (12,000 AD): hazards, scenery, far silhouettes -> assets/era-dunes.glb.
  blender -b --factory-startup --python-exit-code 1 --python blender/era_dunes.py [-- name ...]
With names, only those are built and previewed (shots/eras/dunes/model.png) and nothing is exported."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *

TAU = math.tau
rng = np.random.default_rng(11)
V = lambda *a: np.array(a, float)
unit = lambda a: a / (np.linalg.norm(a) + 1e-12)

SAND, ASH = hexc('#e2bd7a'), hexc('#bfae98')
BLACK, BASALT, STONE = hexc('#211d22'), hexc('#3b3237'), hexc('#6a5650')
RUST, ORANGE, CRIMSON = hexc('#9a4a28'), hexc('#ee7a22'), hexc('#c8361e')
IVORY, BONE, STEEL, DSTEEL = hexc('#ece2ca'), hexc('#efe3c4'), hexc('#7c828c'), hexc('#363a44')
TURQ, TDEEP, AMBER = hexc('#2ee6d4'), hexc('#0b6f76'), hexc('#ffb043')


def sandy(base, amount=.85, freq=1.3, seed=0, lo=.45, to=SAND):
    """paint with blown sand settling on whatever faces up, and a little weathering"""
    def f(p, n):
        c = base(p, n)[:, :3] if callable(base) else np.broadcast_to(np.asarray(base)[:3], p.shape).copy()
        c = c * (1 + .16 * noise(p, freq * 1.7, seed + 3))[:, None]
        k = smooth(lo, .95, n[:, 2] + .45 * noise(p, freq, seed)) * amount
        return mix(c, to, k)
    return f


def B(c, half, colour, rot=(0, 0, 0), bevel=0.0):
    return box('b', c, half, colour, rot, bevel)


def C(a, b, ra, rb, colour, seg=8, flat=True):
    return cyl('c', a, b, ra, rb, colour, seg, flat)


def loft(R, colour, flat=True, caps=True, name='l'):
    """R: (rows, seg, 3) rings joined into a skin."""
    R = np.asarray(R, float); n, m = R.shape[:2]; F = []
    for i in range(n - 1):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            F.append((a, b, b + m, a + m))
    if caps:
        F.append(tuple(range(m))[::-1]); F.append(tuple(range((n - 1) * m, n * m)))
    return make(name, R.reshape(-1, 3), F, colour, flat)


def tube(path, rad, colour, seg=6, flat=False, squash=1.0):
    path = np.asarray(path, float); n = len(path); rad = np.broadcast_to(np.asarray(rad, float), n)
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    a = unit(np.cross(T[0], V(0, 1, 0) if abs(T[0][1]) < .9 else V(1, 0, 0))); R = []
    th = np.arange(seg) / seg * TAU
    for i in range(n):
        a = unit(a - T[i] * (a @ T[i])); b = np.cross(T[i], a)
        R.append(path[i] + rad[i] * (np.cos(th)[:, None] * a + np.sin(th)[:, None] * b * squash))
    return loft(R, colour, flat)


def slabrings(rows, colour, flat=True):
    """stacked outlines: rows of (pts (N,2), z)."""
    return loft([np.c_[p, np.full(len(p), z)] for p, z in rows], colour, flat)


def rock(c, r, colour, seed=0, sub=2, rough=.28, cuts=8):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    g = np.random.default_rng(seed)
    P = np.array([v.co for v in bm.verts])
    for _ in range(cuts):
        d = unit(g.normal(size=3)); lim = g.uniform(.62, .9)
        P -= np.maximum(P @ d - lim, 0)[:, None] * d
    P *= (1 + rough * noise(P, 2.0, seed))[:, None]
    P = P * np.asarray(r) + np.asarray(c)
    bm.verts.index_update(); F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    return make('rock', P, F, colour, True)


def prism(base, axis, r, length, colour, seg=6, tip=.3):
    """a faceted crystal"""
    a = unit(np.asarray(axis, float)); u = unit(np.cross(a, V(.31, .9, .2))); w = np.cross(a, u)
    th = np.arange(seg) / seg * TAU
    ring = lambda k, rr: np.asarray(base) + a * length * k + rr * (np.cos(th)[:, None] * u + np.sin(th)[:, None] * w)
    return loft([ring(0, r * .8), ring(1 - tip, r), ring(1, r * .04)], colour, True)


def crystal_col(base, h):
    def f(p, n):
        k = smooth(0, h, p[:, 2] - base)
        c = mix(TDEEP, TURQ, k)
        c = mix(c, hexc('#dffff6'), smooth(.65, 1, k) * .8)
        return np.c_[c, .18 + .55 * smooth(.2, 1, k)]
    return f


# ====================================================================== hazards
def barrel():
    """scrap canisters: two drums and a tipped one, jump them"""
    out = []
    def drum(cx, cy, r, h, col, lean):
        def body(p, n):
            z = p[:, 2] / h
            c = np.broadcast_to(col, p.shape).copy()
            c[z > .7] = IVORY
            c = c * (1 + .22 * noise(p, 7, 3))[:, None]
            c = mix(c, RUST, smooth(.35, .65, noise(p, 5, 8)) * .35)
            return np.c_[c, np.full(len(p), .13)]
        ax = V(math.sin(lean), 0, math.cos(lean))
        a = V(cx, cy, 0)
        out.append(C(a, a + ax * h, r, r, body, 12, False))
        for k in (.06, .38, .68, .97):
            out.append(C(a + ax * (h * k - .03), a + ax * (h * k + .03), r + .035, r + .035, DSTEEL, 12, True))
        out.append(C(a + ax * h, a + ax * (h + .04), r * .72, r * .66, sandy(STEEL, .5), 10))
        out.append(C(a + ax * (h + .03), a + ax * (h + .09), r * .24, r * .2, glow(TURQ, .9), 8))
        out.append(B(a + ax * h * .53 + V(0, -r - .012, 0), (r * .42, .018, h * .085), glow(AMBER, .55), (0, lean, 0)))
    drum(-.42, .0, .37, .84, hexc('#ff9a1f'), -.05)
    drum(.36, .06, .34, .74, hexc('#f04a2a'), .1)
    # tipped canister in front
    a, b = V(-.1, -.3, .2), V(.72, -.22, .2)
    out.append(C(a, b, .2, .2, sandy(hexc('#2f9a93'), .5), 10, False))
    for k in (.12, .88):
        m = a + (b - a) * k; d = unit(b - a) * .035
        out.append(C(m - d, m + d, .225, .225, IVORY, 10))
    for i, (x, y, r) in enumerate([(-.7, -.22, .15), (.68, .22, .16), (-.02, .24, .13)]):
        out.append(rock((x, y, r * .35), (r, r * .8, r * .55), sandy(BASALT), 20 + i, 1))
    return out


def prickly():
    """crystal cluster, jump it"""
    out = [rock((0, 0, .06), (.82, .42, .22), sandy(BLACK, .55, 2), 3, 2, .3)]
    spec = [(-.02, .02, .0, -.05, .155, .9), (-.42, -.02, -.5, -.1, .135, .72), (.4, .0, .45, -.15, .14, .78),
            (-.2, -.2, -.25, -.6, .1, .52), (.2, -.2, .3, -.55, .095, .48), (.64, -.08, .9, -.2, .09, .44),
            (-.66, -.06, -.95, -.2, .085, .42), (.14, .18, .25, .4, .12, .7), (-.3, .18, -.45, .4, .1, .6),
            (.02, -.3, .05, -.9, .075, .34), (.5, .14, .7, .3, .08, .46)]
    for x, y, lx, ly, r, l in spec:
        ax = unit(V(lx * .7, ly * .6, 1))
        out.append(prism((x, y, .08), ax, r, l * .95, crystal_col(.08, .85)))
    return out


def log():
    """a half buried pipeline across the road, jump it"""
    out = []
    R = .36

    def pipe(p, n):
        c = np.broadcast_to(hexc('#c9c0ae'), p.shape).copy()
        x = p[:, 0]
        c = mix(c, RUST, smooth(-.05, .5, noise(p, 2.2, 5)) * .85)
        k = smooth(.35, .95, n[:, 2] + .5 * noise(p, 3, 2)) * .75
        return mix(c, SAND, k)
    xs = np.linspace(-3.9, 3.9, 27); th = np.arange(14) / 14 * TAU
    out.append(loft([np.c_[np.full(14, x), R * np.cos(th), .41 + R * np.sin(th)] for x in xs], pipe, False))
    for x in (-3.7, -1.85, 0, 1.85, 3.7):
        out.append(C((x - .09, 0, .41), (x + .09, 0, .41), .43, .43, DSTEEL, 14))
        for k in range(6):
            a = k / 6 * TAU
            out.append(B((x, .4 * math.cos(a), .41 + .4 * math.sin(a)), (.12, .035, .035), STEEL))
    # warning stripes and marker lamps: the thing you read at speed
    for x in (-2.78, -.93, .93, 2.78):
        for j, off in enumerate((-.3, -.1, .1, .3)):
            col = glow(ORANGE, .4) if j % 2 == 0 else BLACK
            out.append(C((x + off - .1, 0, .41), (x + off + .1, 0, .41), R + .012, R + .012, col, 14))
        out.append(B((x, 0, .81), (.09, .09, .035), glow(TURQ, 1)))
    for sg in (-1, 1):
        out.append(rock((sg * 3.85, 0, .0), (.55, .55, .3), sandy(SAND, 0), 31 + sg, 2, .12, 3))
    return out


def ribs():
    """a broken hull beam on struts, duck under it. Nothing below 1.3 between the posts."""
    out = []

    def hull(p, n):
        c = np.broadcast_to(IVORY, p.shape).copy()
        c = mix(c, RUST, smooth(.1, .6, noise(p, 1.3, 4)) * .8)
        return mix(c, SAND, smooth(.6, .95, n[:, 2]) * .7)
    for sg in (-1, 1):
        x = sg * 4.25
        for dy, lean in ((-.3, .22), (.3, -.22)):
            out.append(C((x + sg * .15, dy * 1.5, 0), (x, dy * .4, 2.1), .13, .1, sandy(DSTEEL, .4), 6))
        out.append(C((x, 0, 0), (x, 0, 2.35), .17, .14, sandy(STEEL, .5), 8))
        out.append(B((x, 0, 1.78), (.26, .34, .42), sandy(ORANGE, .6), bevel=.05))
        out.append(rock((x + sg * .2, 0, .05), (.55, .6, .34), sandy(BASALT), 40 + sg, 1))
        out.append(C((x, 0, 2.3), (x, 0, 2.55), .05, .04, DSTEEL, 5))
        out.append(B((x, 0, 2.58), (.09, .09, .06), glow(CRIMSON, 1)))
    # main girder in two plates with a torn gap of struts
    out.append(B((-2.15, 0, 1.78), (1.95, .2, .38), hull, bevel=.06))
    out.append(B((2.35, 0, 1.8), (1.75, .2, .36), hull, bevel=.06))
    for z in (1.5, 2.08):
        out.append(C((-.3, 0, z), (.7, 0, z), .065, .065, DSTEEL, 6))
    for i in range(4):
        x = -.2 + i * .25
        out.append(C((x, 0, 1.5 if i % 2 else 2.08), (x + .25, 0, 2.08 if i % 2 else 1.5), .035, .035, STEEL, 5))
    # ragged upper plating
    for x, w, h, r in ((-3.1, .55, .17, -.05), (-1.5, .6, .24, .08), (1.5, .45, .16, -.12), (3.0, .62, .2, .06)):
        out.append(B((x, .02, 2.22), (w, .14, h), sandy(ASH * .9, .6), (0, r, 0), .04))
    # lit bottom edge at exactly 1.3 and hazard chevrons on the face
    out.append(B((0, 0, 1.345), (4.05, .23, .045), glow(TURQ, .85)))
    for i in range(16):
        x = -3.75 + i * .5
        if -.45 < x < .8: continue
        out.append(B((x, -.215, 1.6), (.09, .02, .17), BLACK, (0, .6, 0)))
        out.append(B((x + .22, -.212, 1.6), (.09, .018, .17), ORANGE, (0, .6, 0)))
    for x in (-3.3, -2.3, -1.3, 1.45, 2.45, 3.4):
        out.append(B((x, -.215, 1.99), (.17, .02, .065), glow(AMBER, .7)))
    return out


def ptero():
    """desert manta flyer, child wings flap. Origin at the body centre, faces -Y."""
    def skin(p, n):
        up = smooth(-.2, .35, n[:, 2])
        c = mix(IVORY, CRIMSON, up)
        c = mix(c, BLACK, smooth(.15, .35, noise(p, 4.5, 6)) * up * .85)
        return mix(c, ORANGE, smooth(.5, 1.0, np.abs(p[:, 0])) * up)

    def body_rings():
        ys = np.array([-.5, -.43, -.28, -.05, .2, .38, .5]); rx = np.array([.06, .2, .34, .36, .24, .11, .04]); rz = np.array([.035, .09, .16, .18, .12, .07, .03])
        th = np.arange(12) / 12 * TAU
        return [np.c_[x * np.cos(th), np.full(12, y), z * np.sin(th)] for y, x, z in zip(ys, rx, rz)]
    out = [loft(body_rings(), skin, False)]
    for sg in (-1, 1):
        out.append(tube([(sg * .14, -.4, .0), (sg * .22, -.62, .02), (sg * .15, -.74, .0)], (.07, .045, .012), IVORY, 5))   # feeding horns
        out.append(ball((sg * .17, -.44, .09), .058, glow(TURQ, 1)))
    out.append(tube([(0, .45, 0), (0, .56, .03), (0, .66, .08)], (.05, .028, .01), BLACK, 5))
    out.append(B((0, -.08, .19), (.022, .24, .02), glow(TURQ, 1)))
    body = out
    wings = []
    for sg, nm in ((1, 'wingL'), (-1, 'wingR')):
        parts = []
        xs = [0, .2, .42, .62, .76]; lead = [-.3, -.27, -.14, .05, .24]; trail = [.34, .27, .26, .28, .29]; thick = [.075, .055, .038, .022, .008]; lift = [0, .02, .03, .02, -.01]
        rows = []
        for x, a, b, t, z in zip(xs, lead, trail, thick, lift):
            m = a + (b - a) * .35
            rows.append(np.array([(sg * x, a, z), (sg * x, m, z + t), (sg * x, b, z), (sg * x, m, z - t * .6)]))
        parts.append(loft(rows, skin, True))
        parts.append(tube([(sg * x, a - .005, z) for x, a, z in zip(xs, lead, lift)], (.03, .027, .022, .017, .01), IVORY, 5))
        parts.append(tube([(sg * .15, .1, .085), (sg * .5, .14, .07)], .014, glow(TURQ, .9), 4))
        o = join('w', parts) ; o.name = o.data.name = nm
        o.location = (sg * .29, 0, 0); wings.append(o)
    return body, wings


def ball(c, r, colour, sub=1):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    P = np.array([v.co for v in bm.verts]) + np.asarray(c, float)
    bm.verts.index_update(); F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    return make('ball', P, F, colour)


def saguaro():
    """a wind vane pole, tall and slim: dodge"""
    out = [rock((0, 0, .08), (.62, .45, .3), sandy(BASALT, .7), 50, 2)]
    for k in range(3):
        a = k / 3 * TAU + .3
        out.append(C((math.cos(a) * .55, math.sin(a) * .4, 0), (0, 0, 1.1), .055, .04, sandy(DSTEEL, .3), 6))

    def banded(p, n):
        return np.where(((p[:, 2] / .42).astype(int) % 2 == 0)[:, None], CRIMSON, IVORY) * (1 + .12 * noise(p, 6))[:, None]
    for i in range(7):
        z = .2 + i * .42
        out.append(C((0, 0, z), (0, 0, z + .42), .14 - i * .006, .134 - i * .006, IVORY if i % 2 else CRIMSON, 8, False))
    # sails
    def sail(z, w, h, sg, col):
        v = [(0, 0, z), (sg * w, 0, z + h * .12), (sg * w * .82, 0, z + h * .8), (0, 0, z + h)]
        o = make('s', v + [(x, .05, zz) for x, _, zz in v], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], col, True)
        out.append(o)
        for t in (.3, .6):
            out.append(C((0, -.01, z + h * t), (sg * w * .93, -.01, z + h * (t + .05)), .022, .022, DSTEEL, 4))
    sail(2.05, .76, .8, 1, ORANGE); sail(2.25, .68, .7, -1, glow(TURQ, .35))
    sail(1.25, .42, .48, -1, IVORY)
    out.append(C((0, 0, 3.0), (0, 0, 3.14), .15, .15, DSTEEL, 8))
    out.append(ball((0, 0, 3.23), .13, glow(AMBER, 1), 2))
    return out


def boulder():
    """a fallen meteorite with glowing veins and a sand cap: dodge"""
    def col(p, n):
        c = mix(hexc('#80604f'), hexc('#d09a6c'), smooth(-.2, .45, noise(p, 1.4, 9)))
        c = mix(c, SAND, smooth(.55, .9, n[:, 2] + .35 * noise(p, 2.5, 4)) * .9)
        vein = smooth(.075, .02, np.abs(noise(p, 1.05, 14, 2)))
        c = mix(c, TURQ, vein)
        return np.c_[c, np.maximum(vein * .8, .12)]
    out = [rock((0, 0, 1.22), (1.05, 1.0, 1.38), col, 5, 4, .2, 12)]
    for i, (x, y, z, r) in enumerate([(-.72, -.55, .3, .42), (.75, -.45, .24, .34), (.6, .55, .35, .45), (-.55, .65, .22, .3)]):
        out.append(rock((x, y, z), (r, r, r * .85), col, 60 + i, 2, .25))
    for x, y, z, ax in ((-.62, -.6, 1.6, (-.7, -.6, .5)), (.66, -.55, 1.1, (.8, -.6, .3)), (-.8, -.2, .9, (-1, -.3, .5))):
        out.append(prism((x * .9, y * .9, z), ax, .11, .4, crystal_col(z - .2, .6)))
    return out


def wagon():
    """a six wheeled dune crawler, nose toward the runner (-Y): dodge"""
    out = []
    paint_a = sandy(hexc('#d9791f'), .7, 1.6, 2); ivory = sandy(IVORY, .7, 1.4, 5)
    for sg in (-1, 1):
        for y in (-1.15, .0, 1.15):
            x = sg * .76
            out.append(C((x - .22, y, .45), (x + .22, y, .45), .45, .45, sandy(BLACK, .35, 3), 12, True))
            out.append(C((x + sg * .2, y, .45), (x + sg * .25, y, .45), .21, .15, STEEL, 8))
            for k in range(8):
                a = k / 8 * TAU
                out.append(B((x, y + .45 * math.cos(a), .45 + .45 * math.sin(a)), (.23, .06, .045), DSTEEL, (a - math.pi / 2, 0, 0)))
        out.append(B((sg * .76, 0, .98), (.26, 1.68, .07), ivory, bevel=.03))
    out.append(B((0, .05, .78), (.56, 1.55, .26), sandy(DSTEEL, .3), bevel=.05))

    def shell(y0z, w, col):                 # profile in (y, z), extruded across x with chamfered sides
        P = np.array(y0z, float)
        rows = []
        for x, s in ((-w, .9), (-w * .82, 1), (w * .82, 1), (w, .9)):
            c = P.mean(0); Q = c + (P - c) * s
            rows.append(np.c_[np.full(len(P), x), Q])
        return loft(rows, col, True)
    out.append(shell([(-1.68, .9), (-1.6, 1.35), (-1.05, 1.62), (-.72, 2.28), (.15, 2.3), (.38, 1.75), (.38, .95)], .86, paint_a))
    out.append(shell([(.45, 1.0), (.45, 2.1), (.7, 2.36), (1.5, 2.36), (1.7, 2.0), (1.7, 1.0)], .8, ivory))
    # windscreen, lamps, grille
    out.append(B((0, -.92, 1.98), (.62, .03, .26), glow(TURQ, .5), (-.46, 0, 0)))
    out.append(B((0, -.93, 1.98), (.03, .045, .28), BLACK, (-.46, 0, 0)))
    for sg in (-1, 1):
        out.append(C((sg * .52, -1.72, 1.18), (sg * .52, -1.6, 1.18), .17, .17, DSTEEL, 10))
        out.append(C((sg * .52, -1.76, 1.18), (sg * .52, -1.7, 1.18), .12, .12, glow(AMBER, 1), 10))
        out.append(B((sg * .88, -.25, 1.55), (.02, .3, .13), glow(TURQ, .5)))
        out.append(B((sg * .83, 1.1, 1.6), (.02, .4, .06), BLACK))
    for k in range(3):
        out.append(B((0, -1.71, 1.0 + k * .11), (.27, .03, .028), BLACK))
    out.append(B((0, -1.7, .82), (.9, .09, .09), STEEL, bevel=.03))
    # roof rack with cargo, mast
    for x, y, c in ((-.36, .9, CRIMSON), (.3, 1.2, TDEEP), (.34, .66, ASH)):
        out.append(C((x - .28, y, 2.48), (x + .28, y, 2.48), .14, .14, sandy(c, .5), 8))
    out.append(C((-.55, .0, 2.3), (-.55, .05, 2.7), .025, .018, DSTEEL, 5))
    out.append(ball((-.55, .05, 2.7), .06, glow(CRIMSON, 1)))
    out.append(C((.35, -.2, 2.3), (.35, -.2, 2.42), .2, .24, ivory, 10))
    return out


def slab():
    """a fallen hull plate: ramp over y 0..6 then a deck at z 2.1 to y 26 (three: toward -Z)"""
    out = []

    def deck(p, n):
        c = mix(ASH * 1.05, IVORY, smooth(-.3, .4, noise(p, 1.1, 7)))
        return mix(c, SAND, smooth(.05, .5, noise(p, .9, 2)) * .8)

    def side(p, n):
        c = mix(hexc('#7a3a24'), hexc('#c0662e'), smooth(.2, 1.9, p[:, 2]))
        return c * (1 + .25 * noise(p, 1.7, 3))[:, None]
    W = 1.05
    # deck: an eased profile swept along y
    ys = [0, .35, 6, 6.35, 26]; zs = [.02, .14, 2.02, 2.1, 2.1]
    rows = [np.array([(-W, y, z - .09), (-W + .08, y, z), (W - .08, y, z), (W, y, z - .09), (W, y, max(z - .24, 0)), (-W, y, max(z - .24, 0))]) for y, z in zip(ys, zs)]
    out.append(loft(rows, deck, True))
    # walls under it
    zt = lambda y: float(np.interp(y, ys, zs))
    for sg in (-1, 1):
        x = sg * .9
        v = [(x, y, z) for y, z in ((.3, 0), (.35, .02), (6.2, 1.88), (26, 1.88), (26, 0))]
        out.append(make('w', v + [(x - sg * .12, y, z) for _, y, z in v], [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5), (0, 5, 6, 1), (1, 6, 7, 2), (2, 7, 8, 3), (3, 8, 9, 4), (4, 9, 5, 0)], side, True))
        for y in (3.2, 5.6, 8.5, 11.5, 14.5, 17.5, 20.5, 23.5, 25.8):
            h = zt(y) - .2
            out.append(B((sg * .99, y, h / 2), (.06, .16, h / 2), sandy(DSTEEL, .3)))
        for y in (7.0, 10.0, 13.0, 16.0, 19.0, 22.0, 24.6):
            out.append(B((sg * .97, y, 1.25), (.02, .5, .18), glow(TDEEP, .4)))
            out.append(B((sg * .985, y, 1.25), (.02, .38, .07), glow(TURQ, .9)))
        # bright rails on the deck edges
        out.append(tube([(sg * (W - .05), y, zt(y) + .02) for y in ys], .05, glow(ORANGE, .45), 4, True))
    # seams and tread bars
    for k in range(12):
        y = .6 + k * .46; z = zt(y)
        out.append(B((0, y, z + .012), (.8, .05, .014), DSTEEL, (math.atan2(1.88, 5.65), 0, 0)))
    for y in (8.6, 11.8, 15, 18.2, 21.4, 24.6):
        out.append(B((0, y, 2.103), (.93, .035, .008), DSTEEL))
        for x in (-.6, .6):
            out.append(B((x, y + .4, 2.104), (.09, .09, .006), STEEL))
    # front lip and the ragged far end
    out.append(B((0, .08, .07), (W, .08, .07), glow(ORANGE, .45)))
    out.append(B((0, 25.95, 1.0), (.88, .05, .9), sandy(BLACK, .3)))
    return out


HAZARDS = [barrel, prickly, log, ribs, ptero, saguaro, boulder, wagon, slab]
AO = {'slab': .9}


def build_hazard(fn):
    name = fn.__name__
    if name == 'ptero':
        body, wings = fn(); o = join(name, body)
        ao([o] + wings, .25, .45, False, 14)
        for w in wings:
            w.parent = o
        return [o] + wings
    o = join(name, fn()); ao(o, AO.get(name, .55), .7, True, 16); return [o]


# ====================================================================== main
#@SCENERY
def outline(n, rx, ry, seed, rough=.14, power=.7):
    th = np.arange(n) / n * TAU
    d = np.c_[np.cos(th), np.sin(th)]
    d = np.sign(d) * np.abs(d) ** power
    return d * V(rx, ry) * (1 + rough * noise(np.c_[d, np.zeros(n)], 2.3, seed))[:, None]


def strata(base, z0=0, z1=20, seed=0, step=1.7, top=ASH):
    """banded carved rock"""
    def f(p, n):
        z = p[:, 2] + .5 * noise(p, .25, seed)
        band = noise(np.c_[z * 0, z * 0, z], 1 / step, seed + 2)
        c = mix(base, base * 1.9, smooth(-.3, .4, band))
        c = c * (1 + .2 * noise(p, .8, seed + 5))[:, None]
        c = mix(c, hexc('#5a3326'), smooth(.1, .6, noise(p, .2, seed + 9)) * .5)
        return mix(c, top, smooth(.55, .92, n[:, 2]) * .9)
    return f


def block(cx, cy, rx, ry, z0, z1, taper, colour, seed, n=14, lean=0):
    a = outline(n, rx, ry, seed) + V(cx, cy)
    b = (a - V(cx, cy)) * taper + V(cx + lean, cy)
    rows = [(a, z0), (a * .5 + b * .5 + (a - V(cx, cy)) * .03, (z0 + z1) / 2), (b, z1 - .25), ((b - V(cx + lean, cy)) * .9 + V(cx + lean, cy), z1)]
    return slabrings(rows, colour)


def windows(out, x, ys, zs, h=.62, w=.2, col=AMBER, frac=.75, seed=0):
    g = np.random.default_rng(seed)
    for z in zs:
        for y in ys:
            if g.random() < frac:
                c = col if g.random() < .8 else TURQ
                out.append(B((x, y, z), (.07, w, h / 2), glow(c, .85)))
                out.append(B((x + .03, y, z + h / 2 + .09), (.12, w + .1, .06), BLACK))


def seat(glows, walls, side):
    """slide each glowing part along X until it sits on the wall it belongs to (side: the way it faces)"""
    V_, F = [], []
    for o in walls:
        b = len(V_); V_ += [v.co.copy() for v in o.data.vertices]; F += [[b + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(V_, F)
    for o in glows:
        co = np.array([v.co for v in o.data.vertices]); c = (co.min(0) + co.max(0)) / 2; hz = (co[:, 2].max() - co[:, 2].min()) / 2
        hits = [tree.ray_cast(Vector((side * 30, c[1], z)), Vector((-side, 0, 0)))[0] for z in (c[2] - hz * .8, c[2], c[2] + hz * .8)]
        xs = [h.x * side for h in hits if h is not None]
        if xs:
            face = co[:, 0].max() if side > 0 else -co[:, 0].min()
            dx = (max(xs) + .06 - face) * side
            for v in o.data.vertices:
                v.co.x += dx


def citadel():
    """a citadel carved out of one black rock, front on +X"""
    out = []
    col = strata(BASALT * 2.1, seed=1)
    out.append(block(0, 0, 5.4, 6.6, -.6, 5.2, .9, col, 2, 18))
    out.append(block(-.7, .5, 4.2, 5.0, 5.0, 11.5, .86, col, 7, 16))
    out.append(block(-1.3, -.8, 2.8, 3.2, 11.3, 18, .84, col, 9, 14))
    out.append(block(-1.6, -1.2, 1.3, 1.5, 17.8, 23, .55, col, 12, 10))
    out.append(block(-.4, 4.3, 1.8, 1.9, 4, 15.5, .6, col, 15, 10, -.3))
    out.append(block(.6, -5.6, 2.0, 2.1, -.6, 8.6, .66, col, 19, 10))
    # carved flat facade, gate and ribs
    out.append(B((4.75, -.2, 2.55), (.45, 3.5, 3.0), strata(STONE, seed=4, step=.9), bevel=.12))
    for y in (-3.3, -1.75, 1.35, 2.9):
        out.append(B((5.28, y, 2.5), (.16, .24, 2.8), sandy(STONE * 1.25, .4)))
    out.append(B((5.22, -.2, 1.55), (.06, .9, 1.55), glow(AMBER, .45)))
    out.append(B((5.3, -.2, 1.55), (.04, .1, 1.55), BLACK))
    out.append(B((5.3, -.2, 3.25), (.22, 1.15, .18), sandy(IVORY, .3), bevel=.05))
    out.append(B((5.2, -.2, 5.7), (.55, 3.9, .24), sandy(STONE * 1.3, .9), bevel=.06))
    windows(out, 5.22, (-2.5, 2.15), (4.2,), 1.0, .22, seed=3)
    for z, y0, ry in ((5.15, 0, 6.3), (11.45, .4, 4.6), (17.9, -.9, 2.7)):     # pale carved ledges
        cx = 0 if z < 6 else (-.7 if z < 12 else -1.3)
        a = outline(18, ry * .86 if z < 6 else ry * .85, ry * 1.02, 2 if z < 6 else (7 if z < 12 else 9)) + V(cx, y0)
        out.append(slabrings([(a, z - .22), (a, z + .12)], sandy(STONE * 1.5, .9)))
    walls = list(out); first = len(out)
    windows(out, 3.62, (-2.7, -1.35, 0, 1.35, 2.7), (7.2, 9.2), seed=5)
    windows(out, 1.55, (-2.1, -.9, .3), (13, 14.7, 16.2), .55, .15, seed=8)
    seat(out[first:], walls, 1)
    out.append(C((-1.6, -1.2, 23), (-1.6, -1.2, 25.6), .09, .03, DSTEEL, 5))
    out.append(ball((-1.6, -1.2, 25.7), .24, glow(TURQ, 1)))
    seat_bar = B((3.75, -.2, 10.4), (.18, 1.3, .09), glow(TURQ, .7)); seat([seat_bar], walls, 1); out.append(seat_bar)
    for i, (x, y, r) in enumerate([(4.6, -4.6, 1.2), (4.2, 4.9, 1.5), (-3, 6, 2), (-4.5, -4.5, 2.2)]):
        out.append(rock((x, y, r * .2), (r, r * 1.1, r * .75), sandy(BASALT, .8, .7), 70 + i, 2))
    return out


HUB = 15.0


def tower():
    """wind harvester mast; the blades are their own model"""
    out = [rock((0, 0, .1), (2.2, 2.0, .8), sandy(BASALT, .8), 80, 2)]
    zs = [0, 4, 9, HUB]; rs = [1.05, .72, .48, .3]
    th = np.arange(9) / 9 * TAU
    out.append(loft([np.c_[r * np.cos(th), r * np.sin(th), np.full(9, z)] for z, r in zip(zs, rs)], sandy(IVORY, .4, .6, 3), True))
    for z in (3.2, 7.4, 11.6):
        r = np.interp(z, zs, rs) + .12
        out.append(C((0, 0, z), (0, 0, z + .55), r, r - .02, ORANGE, 9))
        out.append(C((0, 0, z + .55), (0, 0, z + .66), r + .16, r + .16, DSTEEL, 9))
        out.append(B((0, -r - .03, z + .28), (.16, .03, .09), glow(TURQ, 1)))
    out.append(B((0, -.05, HUB), (.48, .62, .45), sandy(IVORY, .3), bevel=.14))
    out.append(C((0, -.6, HUB), (0, -.86, HUB), .26, .2, DSTEEL, 10))
    out.append(B((0, .9, HUB), (.05, .6, .6), ORANGE))
    out.append(B((0, -.02, HUB + .56), (.1, .1, .1), glow(CRIMSON, 1)))
    out.append(B((0, -1.0, 1.05), (.5, .06, .8), glow(AMBER, .35)))
    out.append(B((0, -1.06, 1.95), (.7, .16, .09), DSTEEL))
    return out


def blades():
    """origin at the hub; spins about Blender Y (three Z)"""
    out = [C((0, -.16, 0), (0, .06, 0), .34, .34, ORANGE, 10), C((0, -.34, 0), (0, -.16, 0), .06, .24, glow(TURQ, .6), 8)]
    for i in range(3):
        a = i / 3 * TAU
        d = V(math.sin(a), 0, math.cos(a)); s = V(d[2], 0, -d[0])
        rows = []
        for k, w, t in ((.25, .12, .07), (1.3, .62, .06), (3.6, .36, .04), (6.2, .06, .015)):
            c = d * k + s * w * .35
            rows.append([c + s * w * .6, c + V(0, -t, 0), c - s * w * .6, c + V(0, t, 0)])
        out.append(loft(np.array(rows), IVORY, True))
        out.append(loft(np.array([[d * k + s * q + V(0, -.012, 0) for q in (.0, .06)] + [d * k + s * q + V(0, .012, 0) for q in (.06, .0)] for k in (5.0, 6.25)]), CRIMSON, True))
    return out


def outpost():
    """a lived-in dome dwelling with an awning, front on +X"""
    out = []
    th = np.arange(16) / 16 * TAU
    prof = [(-.5, 3.1), (.9, 3.05), (1.9, 2.65), (2.6, 1.85), (2.95, .8)]

    def dome(p, n):
        c = mix(hexc('#c7a680'), IVORY, smooth(-.2, .4, noise(p, .9, 6)))
        c = mix(c, RUST, smooth(1.0, .2, p[:, 2]) * .45)
        return c
    out.append(loft([np.c_[r * np.cos(th), r * np.sin(th), np.full(16, z)] for z, r in prof], dome, True))
    out.append(B((2.8, 0, .9), (.55, .9, 1.0), sandy(STONE, .6), bevel=.18))
    out.append(B((3.37, 0, .8), (.03, .5, .8), glow(AMBER, .75)))
    for sg in (-1, 1):
        out.append(B((2.45, sg * 1.75, 1.3), (.12, .34, .26), glow(AMBER, .9), (0, -.25, sg * .62)))
        out.append(C((4.6, sg * 1.3, 0), (4.6, sg * 1.3, 1.85), .06, .05, DSTEEL, 5))
    for i in range(6):
        y = -1.5 + i * .5
        v = [(3.0, y, 2.15), (4.75, y, 1.82), (4.75, y + .5, 1.82), (3.0, y + .5, 2.15)]
        out.append(make('a', v + [(x, yy, z - .05) for x, yy, z in v], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], CRIMSON if i % 2 else ORANGE, True))
    out.append(C((0, 0, 2.9), (0, 0, 3.3), .9, .75, DSTEEL, 10))
    out.append(C((0, 0, 3.3), (0, 0, 3.42), .55, .55, glow(TURQ, .7), 10))
    out.append(C((-.9, .8, 2.4), (-.9, .8, 5.6), .06, .03, DSTEEL, 5))
    out.append(ball((-.9, .8, 5.65), .13, glow(CRIMSON, 1)))
    for i, (x, y, c) in enumerate([(3.9, 2.3, TDEEP), (3.4, 2.75, ORANGE), (3.8, -2.4, ASH)]):
        out.append(C((x, y, 0), (x, y, .85), .34, .3, sandy(c, .6), 9))
    out.append(B((2.6, -2.8, .4), (.5, .45, .42), sandy(RUST, .7), (0, 0, .4), .05))
    return out


def hullcol(p, n):
    c = mix(hexc('#77717a'), hexc('#d6cbb8'), smooth(-.15, .35, noise(p, .45, 4)))
    c = mix(c, RUST, smooth(.05, .5, noise(p, .7, 8)) * .8)
    c = np.where((np.floor(p[:, 1] / 1.9 + 40).astype(int) % 4 == 0)[:, None], c * .68, c)
    return mix(c, SAND, smooth(.6, .95, n[:, 2] + .5 * noise(p, .6, 1)) * .9)


def wreck():
    """half buried starship hull, nose up out of the sand"""
    out = []
    th = np.arange(12) / 12 * TAU
    ys = [-8, -6.5, -3.5, 0, 2.5]; rs = [.25, 1.5, 2.6, 2.9, 2.75]; zc = [5.4, 4.4, 2.8, 1.2, .2]
    R = [np.c_[r * np.cos(th) * 1.15, np.full(12, y), z + r * np.sin(th) * .82] for y, r, z in zip(ys, rs, zc)]
    out.append(loft(R, hullcol, True))
    # torn mid section: bare frames
    for y, r, z in ((3.7, 2.7, -.1), (5.0, 2.55, -.35), (6.3, 2.35, -.6)):
        a = np.linspace(-.1, math.pi + .1, 11)
        out.append(tube(np.c_[r * np.cos(a) * 1.15, np.full(11, y), z + r * np.sin(a) * .9], .14, sandy(DSTEEL, .4), 4, True))
    out.append(tube([(0, 2.4, 2.5), (0, 6.4, 1.55)], .12, sandy(DSTEEL, .4), 4, True))
    out.append(loft([np.c_[r * np.cos(th) * 1.15, np.full(12, y), z + r * np.sin(th) * .82] for y, r, z in ((7.4, 2.1, -.6), (10, 1.6, -.8), (11.5, 1.0, -.9))], hullcol, True))
    # armour bands and a lit cockpit on the nose
    for y, r, z, c in ((-6.4, 1.56, 4.35, ORANGE), (-3.4, 2.66, 2.75, IVORY), (.2, 2.95, 1.15, ORANGE)):
        out.append(tube(np.c_[r * np.cos(np.linspace(-.4, math.pi + .4, 15)) * 1.15, np.full(15, y), z + r * np.sin(np.linspace(-.4, math.pi + .4, 15)) * .82], .17, sandy(c, .35), 4, True))
    for x in (-.62, 0, .62):
        out.append(B((x * 1.15, -6.15, 5.55 - abs(x) * .35), (.28, .42, .07), glow(TURQ, .8), (-.62, x * .5, 0)))
    out.append(prism((0, -7.8, 5.4), (0, -.9, .5), .2, 2.4, sandy(STEEL, .2), 5, .7))
    # bridge, portholes, fins
    out.append(B((0, -2.4, 5.0), (1.0, 1.7, .55), hullcol, (-.34, 0, 0), .3))
    for sg in (-1, 1):
        for y, z in ((-4.3, 3.55), (-2.6, 2.75), (-.9, 2.0), (.8, 1.35)):
            out.append(B((sg * (2.83 + min(0, y + 1) * .14), y, z), (.09, .32, .17), glow(TURQ if y < 0 else AMBER, .6), (-.42, 0, 0)))
        v = [(sg * 2.3, -1.5, 1.6), (sg * 6.4, 2.6, 3.3), (sg * 6.6, 3.8, 3.2), (sg * 2.5, 2.4, .4)]
        out.append(make('f', v + [(x, y, z - .3) for x, y, z in v], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], hullcol, True))
        out.append(B((sg * 6.45, 3.0, 3.25), (.12, .5, .12), glow(CRIMSON, .8)))
    for i, (x, y, r) in enumerate([(2.6, -2, 1.3), (-2.9, 1.5, 1.6), (2.4, 5, 1.2), (-1.8, 9, 1.4), (.5, -6, 1.5)]):
        out.append(rock((x, y, -.1), (r, r * 1.3, r * .5), sandy(SAND, 0), 90 + i, 2, .15, 3))
    return out


def fin():
    """a tail fin and engine ring standing out of the sand"""
    out = []
    pts = [(-2.6, -.5), (2.8, -.5), (2.2, 3.5), (1.5, 8.5), (.5, 11.6), (-.7, 11.2), (-.6, 7), (-1.6, 3)]
    rows = []
    for y, s in ((-.34, .93), (-.18, 1.0), (.18, 1.0), (.34, .93)):
        rows.append([(x * s + .05 * z, y, z) for x, z in pts])
    out.append(loft(np.array(rows), hullcol, True))
    out.append(B((.55, -.36, 8.4), (.75, .04, .28), CRIMSON, (0, .22, 0)))
    out.append(B((.35, -.36, 7.3), (.85, .04, .16), IVORY, (0, .2, 0)))
    for z in (2.2, 4.2, 6.0):
        out.append(B((.3, -.37, z), (.22, .05, .22), glow(TURQ, .55)))
    out.append(ball((0, 0, 11.6), .2, glow(CRIMSON, 1)))
    a = np.linspace(-.25, math.pi + .25, 17)
    for r, t, c in ((2.5, .5, sandy(DSTEEL, .5)), (1.7, .22, sandy(RUST, .5))):
        out.append(tube(np.c_[4.4 + r * np.cos(a) * .9, np.full(17, -.9), r * np.sin(a) - .15], t, c, 8, True))
    for i in range(7):
        q = .25 + i * .44
        out.append(B((4.4 + 2.05 * math.cos(q), -.9, 2.05 * math.sin(q)), (.06, .2, .4), glow(AMBER, .25), (0, math.pi / 2 - q, 0)))
    for i, (x, y, r) in enumerate([(-1.5, .4, 1.3), (1.6, -.5, 1.1), (6.3, -.7, 1.1)]):
        out.append(rock((x, y, -.1), (r, r, r * .55), sandy(BASALT, .9), 95 + i, 2))
    return out


def bones():
    """bleached ribs and skull of an enormous creature"""
    out = []

    def bone(p, n):
        c = mix(BONE, hexc('#c19d6d'), smooth(2.5, 0, p[:, 2]) * .8 + .25 * noise(p, 1.4, 3))
        return c * (1 + .1 * noise(p, 4, 6))[:, None]
    for i, (y, h) in enumerate(zip((-4.6, -2.5, -.4, 1.7, 3.8, 5.7), (5.0, 6.6, 7.2, 6.3, 4.9, 3.4))):
        for sg in (-1, 1):
            t = np.linspace(0, 1, 8); a = t * 2.35
            keep = .78 if (i + sg) % 5 == 0 else 1
            x = sg * (h * .34 + h * .2 * np.sin(a * 1.25) - h * .52 * smooth(.45, 1, t))
            path = np.c_[x, y + t * .9, h * np.sin(t * 1.9) / .99 - .4]
            path = path[:int(len(path) * keep)]
            out.append(tube(path, np.linspace(.36, .06, len(path)), bone, 6, False))
    spine = np.c_[np.zeros(9), np.linspace(-6, 9, 9), [.9, 1.0, 1.0, .9, .8, .7, .45, .2, -.1]]
    out.append(tube(spine, np.linspace(.55, .2, 9), bone, 7, False))
    for y in np.linspace(-5.4, 7, 9):
        out.append(prism((0, y, 1.1), (0, .45, 1), .22, 1.0, bone, 5, .6))
    # skull with a long snout
    th = np.arange(9) / 9 * TAU
    rows = [np.c_[rx * np.cos(th), np.full(9, y), z + rz * np.sin(th)] for y, rx, rz, z in
            ((-10.8, .25, .2, .35), (-9.6, .75, .5, .7), (-8.3, 1.35, .95, 1.1), (-7.2, 1.55, 1.2, 1.35), (-6.2, .7, .6, 1.1))]
    out.append(loft(rows, bone, True))
    for sg in (-1, 1):
        out.append(ball((sg * 1.18, -7.9, 1.6), .38, hexc('#32231c')))
        out.append(tube([(sg * 1.0, -7.0, 2.1), (sg * 2.0, -6.2, 3.3), (sg * 1.9, -5.6, 4.6)], (.34, .2, .03), bone, 5))
        for k in range(5):
            out.append(prism((sg * (.45 + k * .19), -10.3 + k * .72, .4), (sg * .25, -.1, -1), .11, .5, bone, 4, .7))
    return out


def crag(out, cx, cy, r, H, lean, seed, n=9):
    """a jagged, ledged pinnacle of black rock"""
    g = np.random.default_rng(seed)
    rows = []
    for z, k in ((-.06, 1.35), (.08, 1.0), (.22, .82), (.25, .63), (.46, .6), (.5, .43), (.7, .4), (.74, .27), (.9, .2), (1.0, .05)):
        a = outline(n, r * k, r * k * 1.15, seed, .3) + V(cx + lean * z * z, cy)
        rows.append(np.c_[a, np.full(n, z * H) + (g.uniform(-.035, .035, n) * H if z > 0 else 0)])
    out.append(loft(rows, strata(BASALT * 2.0, seed=seed, step=.9, top=hexc('#d0a870')), True))


def spire():
    """black rock knives"""
    out = []
    crag(out, 0, 0, 1.7, 9.2, 1.1, 22)
    crag(out, -1.5, .9, 1.0, 5.4, -.8, 24, 8)
    crag(out, 1.5, -.6, .85, 3.4, .6, 26, 7)
    out.append(rock((0, -.2, .05), (2.8, 2.4, 1.0), sandy(BASALT, .95, .8), 28, 2))
    return out


def shard():
    """small wind cut black stones"""
    out = []
    for i, (x, y, r, h) in enumerate([(0, 0, .6, .8), (.75, .25, .34, .38), (-.62, -.3, .3, .3), (.2, -.65, .18, .18)]):
        out.append(rock((x, y, h * .35), (r, r * .8, h), sandy(BASALT, .65, 2), 100 + i, 2 if i < 2 else 1, .2, 9))
    return out


def crystal():
    out = [rock((0, 0, .02), (.8, .65, .24), sandy(BLACK, .7, 2), 110, 1)]
    for x, y, lx, ly, r, l in [(0, 0, .05, .02, .18, 1.35), (-.3, .1, -.5, .1, .13, .85), (.33, -.05, .55, -.2, .12, .8), (.05, -.3, .1, -.7, .09, .55), (-.1, .32, -.2, .6, .1, .65)]:
        out.append(prism((x, y, .05), (lx, ly, 1), r, l, crystal_col(.05, 1.2), 5))
    return out


def grass():
    """pale wind combed dry grass"""
    out = []
    for i in range(34):
        a = rng.uniform(0, TAU); r = rng.uniform(0, .3); h = rng.uniform(.3, .75)
        p = V(math.cos(a) * r, math.sin(a) * r, -.05); d = V(math.cos(a) * .35 + .3, math.sin(a) * .35, 1)
        s = V(-math.sin(a), math.cos(a), 0) * .022
        mid = p + d * h * .6; tip = p + d * h + V(.14, 0, -.05)
        col = mix(hexc('#8d6d45'), hexc('#f0dcae'), rng.random())
        out.append(make('g', [p - s, p + s, mid + s * .6, mid - s * .6, tip], [(0, 1, 2, 3), (3, 2, 4)], col, True))
    return out


def debris():
    """torn plates and a lost cargo pod"""
    out = []
    out.append(B((0, 0, .3), (.85, .55, .06), hullcol, (.5, -.25, .4), .02))
    out.append(B((.9, .5, .18), (.45, .35, .05), sandy(ORANGE, .5), (-.35, .2, 1.1)))
    out.append(C((-1.0, .25, .22), (-.25, .75, .34), .28, .28, sandy(IVORY, .55), 10))
    out.append(C((-.72, .44, .26), (-.55, .55, .29), .3, .3, TDEEP, 10))
    out.append(tube([(.2, -.6, 0), (.35, -.5, .7), (.9, -.45, 1.05)], .06, sandy(DSTEEL, .3), 5, True))
    out.append(B((.92, -.45, 1.07), (.09, .09, .07), glow(AMBER, 1)))
    out.append(rock((0, .1, -.05), (1.3, 1.0, .25), sandy(SAND, 0), 115, 1, .1, 2))
    return out


def gate():
    """carved pylons with a fallen ship spar across the road: opening 17 wide, over 7.5 high"""
    out = []
    col = strata(BASALT * 2.2, seed=31)
    for sg in (-1, 1):
        out.append(block(sg * 10.6, 0, 2.1, 2.4, -.6, 8.4, .76, col, 33 + sg, 11))
        out.append(block(sg * 10.6, 0, 1.55, 1.7, 8.2, 13.5 + sg * .9, .45, col, 37 + sg, 9, sg * .3))
        walls = out[-2:]
        lights = [B((sg * 8.6, -.6, z), (.1, .2, .55), glow(TURQ, .75)) for z in (2.2, 3.9, 5.6)]
        seat(lights, walls, -sg); out += lights
        for z, k in ((1.2, 1.0), (7.0, .84)):
            a = outline(11, 2.14 * k, 2.44 * k, 33 + sg) + V(sg * 10.6, 0)
            out.append(slabrings([(a, z), (a, z + .3)], sandy(STONE * 1.5, .9)))
        out.append(rock((sg * 12.4, -.8, .2), (2.0, 1.8, 1.3), sandy(BASALT, .85, .7), 41 + sg, 2))
    xs = np.linspace(-10.4, 10.4, 15); th = np.arange(8) / 8 * TAU + TAU / 16
    z = lambda x: 9.0 + 1.0 * (1 - (x / 10.4) ** 2)
    out.append(loft([np.c_[np.full(8, x), .8 * np.cos(th), z(x) + .72 * np.sin(th)] for x in xs], hullcol, True))
    for x in (-7, -3.5, 0, 3.5, 7):
        out.append(C((x - .22, 0, z(x)), (x + .22, 0, z(x)), .98, .98, sandy(ORANGE, .4), 8))
        out.append(B((x, -.99, z(x)), (.12, .04, .12), glow(AMBER, 1)))
    out.append(tube([(x, -.78, z(x) - .1) for x in xs], .05, glow(TURQ, .85), 4, True))
    for x, l in ((-5.3, 1.2), (1.8, .8), (5.4, 1.35)):
        out.append(tube([(x, 0, z(x) - .6), (x + .1, 0, z(x) - .6 - l)], .04, DSTEEL, 4, True))
        out.append(ball((x + .1, 0, z(x) - .65 - l), .11, glow(AMBER, 1)))
    return out


# ---------- far silhouettes ----------
def dune_mesh(seed, w, h, depth, nx=10):
    """a star dune: one knife arete runs from the summit toward the viewer (-Y), lit on the left, deep shade on the right"""
    g = np.random.default_rng(seed)
    T = np.linspace(-1, .5, 13)                                 # 0 = summit, -1 = nearest foot
    phase = g.uniform(0, 6)
    xr = w * .14 * np.sin(T * 4.2 + phase) - w * .14 * math.sin(phase)
    Hy = h * np.clip(1 - np.abs(T) ** 1.35, 0, 1)
    out = []
    for sgn, col in ((-1, hexc('#eec47c')), (1, hexc('#7c3f2e'))):
        U = np.linspace(0, 1, nx)
        wid = w * .5 * (.35 + .65 * np.clip(1 - np.abs(T), 0, 1) ** .5) * (1.0 if sgn < 0 else .8)
        P = np.array([np.c_[x + sgn * wd * U, np.full(nx, t * depth) - 14 * U * sgn * (t > 0), H * (1 - U) ** 1.75 - 1.5 * U]
                      for t, x, wd, H in zip(T, xr, wid, Hy)])
        F = [(i * nx + j, i * nx + j + 1, (i + 1) * nx + j + 1, (i + 1) * nx + j) for i in range(len(T) - 1) for j in range(nx - 1)]
        out.append(make('d', P.reshape(-1, 3), F, lambda p, n, col=col: col * (1 + .1 * noise(p, .045, seed) + .07 * np.sin(p[:, 2] * .8 + p[:, 0] * .16 + p[:, 1] * .05))[:, None], False))
    out.append(tube(np.c_[xr, T * depth, Hy + .1], .2 + Hy * .012, hexc('#ffeec4'), 3, True))
    return out


def farDune():
    return dune_mesh(3, 190, 48, 80) + _shift(dune_mesh(8, 120, 30, 55), (78, -20, 0)) + _shift(dune_mesh(9, 130, 24, 50), (-85, -30, 0))


def farDune2():
    return dune_mesh(12, 150, 62, 75) + _shift(dune_mesh(17, 140, 36, 55), (-80, -18, 0)) 


def _shift(objs, d):
    for o in objs:
        for v in o.data.vertices:
            v.co.x += d[0]; v.co.y += d[1]; v.co.z += d[2]
    return objs


def farCitadel():
    out = []
    col = strata(BASALT, seed=51, step=7, top=hexc('#c99f72'))
    out.append(block(0, 0, 52, 34, -2, 34, .84, col, 52, 30))
    out.append(block(-8, 0, 32, 24, 33, 70, .8, col, 53, 22))
    out.append(block(-14, 0, 17, 14, 69, 103, .74, col, 54, 16))
    out.append(block(-17, 0, 6, 6, 102, 132, .3, col, 55, 10))
    out.append(block(32, 2, 11, 11, 20, 84, .42, col, 56, 12, 2))
    out.append(block(-52, -4, 13, 12, -2, 58, .34, col, 57, 12, -2))
    g = np.random.default_rng(5)
    for z0, x0, x1, y in ((12, -36, 40, -34), (25, -34, 36, -32), (48, -30, 14, -23.5), (60, -28, 12, -22.5), (86, -23, -5, -13.5)):
        for x in np.arange(x0, x1, 5.5):
            if g.random() < .7:
                out.append(B((x, y, z0), (.9, .7, 2.0), glow(AMBER if g.random() < .8 else TURQ, .9)))
    out.append(B((-17, -5, 131), (2.2, 2.2, 2.2), glow(TURQ, 1)))
    return out


def farWreck():
    """the spine and broken ring of a huge starship"""
    out = []
    th = np.arange(10) / 10 * TAU
    rows = [np.c_[np.full(10, x), r * np.cos(th), z + r * np.sin(th)] for x, r, z in
            ((-70, 3, -2), (-52, 13, 8), (-24, 18, 24), (6, 16, 40), (30, 11, 56), (46, 3, 68))]
    out.append(loft(rows, hullcol, True))
    a = np.linspace(-.3, 3.8, 24)
    out.append(tube(np.c_[-22 + 34 * np.cos(a), np.zeros(24), 16 + 40 * np.sin(a)], 3.6, sandy(DSTEEL, .5), 6, True))
    for q in (.4, 1.2, 2.0, 2.8):
        out.append(B((-22 + 34 * math.cos(q), -3.8, 16 + 40 * math.sin(q)), (1.4, .5, 1.4), glow(TURQ, .9)))
    for x, z in ((-40, 14), (-18, 26), (4, 39), (22, 50)):
        out.append(B((x, -17, z), (2.2, 1.2, .9), glow(AMBER, .8)))
    return out


def whale():
    """the dune whale, bent along a circle of radius ARC about the origin (XZ plane), head toward +X.
    The game rotates it about that centre so it rises and dives."""
    out = []
    ARC = 90.0

    def on(a, off=0.0, y=0.0):
        r = ARC + off
        return V(r * math.sin(a), y, r * math.cos(a))
    A = np.linspace(-.82, .72, 34); u = (A - A[0]) / (A[-1] - A[0])
    rad = np.interp(u, [0, .08, .3, .58, .78, .9, .96, 1], [.5, 2.0, 7.0, 11.5, 10.5, 8.0, 5.0, 1.2])
    th = np.arange(14) / 14 * TAU
    R = []
    for i, a in enumerate(A):
        rr = rad[i] * (1 - .09 * (i % 3 == 0))        # armour segments
        out_dir = V(math.sin(a), 0, math.cos(a))
        R.append(on(a) + rr * (np.cos(th)[:, None] * out_dir + np.sin(th)[:, None] * V(0, .72, 0)))

    def skin(p, n):
        r = np.hypot(p[:, 0], p[:, 2])
        c = mix(hexc('#b9835a'), hexc('#46262f'), smooth(ARC - 3, ARC + 5, r))
        band = ((np.arctan2(p[:, 0], p[:, 2]) * 22 + 60).astype(int) % 3 == 0)
        return np.where(band[:, None], c * .7, c)
    out.append(loft(R, skin, True))

    def fin(pts, th_=.5, col=hexc('#8a4a3c')):
        v = [p + V(0, th_, 0) for p in pts] + [p - V(0, th_, 0) for p in pts]; n = len(pts)
        F = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
        out.append(make('f', v, F, col, True))
    # sail of dorsal spines
    for k, a in enumerate(np.linspace(-.42, .4, 8)):
        i = int(np.argmin(np.abs(A - a))); h = 4 + 8 * math.sin((k + .8) / 9 * math.pi)
        fin([on(a - .05, rad[i] * .85), on(a - .12, rad[i] + h), on(a + .045, rad[i] * .88)], .45)
        out.append(ball(on(a - .02, rad[i] * .62, -rad[i] * .58), .9, glow(TURQ, 1)))
    # flippers, tail flukes, tusked jaw and eye
    for sg in (-1, 1):
        out.append(make('p', [on(.34, -6, sg * 7), on(.14, -26, sg * 18), on(.03, -23, sg * 17), on(.16, -7, sg * 7)],
                        [(0, 1, 2, 3)], hexc('#7a3f39'), True))
        out.append(ball(on(.58, 2.2, sg * 6.4), 1.5, glow(AMBER, 1)))
        out.append(tube([on(.63, -5, sg * 4.5), on(.73, -8.5, sg * 4), on(.8, -5, sg * 3)], (1.4, .9, .15), BONE, 5))
    fin([on(-.78, 0), on(-1.0, 13), on(-.93, 2), on(-1.02, -10), on(-.8, -1)], .8)
    return out


SCENERY = [citadel, tower, blades, outpost, wreck, fin, bones, spire, shard, crystal, grass, debris, gate, farDune, farDune2, farCitadel, farWreck, whale]
AOD = {'citadel': 1.2, 'tower': 1.0, 'outpost': .8, 'wreck': 1.8, 'fin': 1.4, 'bones': 1.2, 'spire': .8, 'gate': 1.0, 'farCitadel': 12, 'farWreck': 10, 'whale': 6}


def build_scenery(fn):
    name = fn.__name__
    if name == 'grass':
        return [join(name, fn())]
    o = join(name, fn())
    if name not in ('farDune', 'farDune2'):
        ao(o, AOD.get(name, .6), .4 if name in ('citadel', 'gate', 'spire') else .65, name not in ('blades', 'whale'), 12)
    return [o]


# ====================================================================== main
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
objs, roots = [], []
for fn in HAZARDS + SCENERY:
    if args and fn.__name__ not in args:
        continue
    made = build_hazard(fn) if fn in HAZARDS else build_scenery(fn)
    objs += made; roots.append(made[0])
    t = sum(len(p.vertices) - 2 for o in made for p in o.data.polygons)
    co = np.array([o.matrix_world @ v.co for o in made for v in o.data.vertices]) if False else None
    bpy.context.view_layer.update()
    co = np.array([o.matrix_world @ v.co for o in made for v in o.data.vertices])
    print('CHECK', fn.__name__, t, 'tris  w', np.round(co[:, 0].min(), 2), np.round(co[:, 0].max(), 2), ' d', np.round(co[:, 1].min(), 2), np.round(co[:, 1].max(), 2), ' h', np.round(co[:, 2].min(), 2), np.round(co[:, 2].max(), 2))
    if fn.__name__ == 'ribs':
        low = co[(np.abs(co[:, 0]) < 3.9), 2].min()
        print('CHECK ribs lowest between posts', round(float(low), 3))

if not args:
    export('era-dunes.glb', objs)
else:
    os.makedirs(os.path.join(ROOT, 'shots', 'eras', 'dunes'), exist_ok=True)
    x = 0; boxes = []
    for o in roots:
        fam = [o] + list(o.children)
        co = np.array([f.matrix_world @ v.co for f in fam for v in f.data.vertices])
        w = co[:, 0].max() - co[:, 0].min()
        o.location.x = x - co[:, 0].min(); x += w * 1.12
        boxes.append(co[:, 2].max() - min(0, co[:, 2].min()))
    H = max(boxes); dist = max(x * .95, H * 2.1)
    preview(objs, 'eras/dunes/model.png', (x / 2 + dist * .28, -dist, H * .6 + dist * .3), (x / 2, 0, H * .35), (1400, 700))
