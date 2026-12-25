"""The 2026 downtown avenue -> assets/era-modern.glb.
blender -b --factory-startup --python-exit-code 1 --python blender/era_modern.py [-- name ...]
With names given, only those are built and previewed (shots/eras/modern/model_*.png), nothing is exported.
Road-side buildings: front on +X, 10 m wide along Y. Hazards: face -Y."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from mathutils import Matrix

TAU = math.tau
BUILD, NOGROUND = {}, {'ptero'}
AO = {}


def model(fn):
    BUILD[fn.__name__] = fn; return fn


def H(c): return hexc(c)
def G(c, a=1.0): return glow(hexc(c), a)


def B(x0, x1, y0, y1, z0, z1, col, bevel=0.0):
    return box('b', ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), ((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), col, bevel=bevel)


def C(a, b, r0, col, r1=None, seg=8, flat=False):
    return cyl('c', a, b, r0, r0 if r1 is None else r1, col, seg, flat)


def poly(verts, faces, col, flat=True):
    return make('p', verts, faces, col, flat)


def prism(pts, axis, a, b, col):
    """Extrude a 2D outline. axis 'x': pts are (y,z); 'y': (x,z); 'z': (x,y)."""
    n = len(pts)
    def v(p, t): return {'x': (t, p[0], p[1]), 'y': (p[0], t, p[1]), 'z': (p[0], p[1], t)}[axis]
    V = [v(p, a) for p in pts] + [v(p, b) for p in pts]
    F = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return poly(V, F, col)


def pick(seq, i): return seq[i % len(seq)]


# ================================================================ hazards
def cone(x, y, s=1.0):
    orange, white = G('#ff6a13', .22), G('#f4f6ff', .45)
    B(x - .27 * s, x + .27 * s, y - .27 * s, y + .27 * s, 0, .07 * s, H('#2a2a33'), .02)
    z = [.07, .30, .45, .60, .72, .93]; r = [.22, .170, .137, .104, .078, .032]
    for i in range(5):
        C((x, y, z[i] * s), (x, y, z[i + 1] * s), r[i] * s, white if i in (1, 3) else orange, r[i + 1] * s, 12)


@model
def barrel():
    """three traffic cones"""
    cone(-.56, .02, 1.02); cone(.02, -.14, .94); cone(.56, .08, 1.0)


@model
def prickly():
    """fire hydrant beside a street bin"""
    red, gold = G('#f0322c', .15), G('#ffd23a', .3)
    x = -.42
    C((x, 0, 0), (x, 0, .09), .30, H('#8f1f24'), seg=12)
    C((x, 0, .09), (x, 0, .60), .21, red, seg=12)
    for z in (.12, .58): C((x, 0, z), (x, 0, z + .08), .26, gold, seg=12)
    C((x, 0, .66), (x, 0, .80), .23, red, .13, 12); C((x, 0, .80), (x, 0, .93), .07, gold, seg=8)
    for s in (-1, 1):
        C((x + s * .18, 0, .42), (x + s * .36, 0, .42), .10, red, seg=10); C((x + s * .36, 0, .42), (x + s * .42, 0, .42), .12, gold, seg=8)
    C((x, -.18, .34), (x, -.31, .34), .13, gold, seg=10)
    x = .46
    C((x, 0, 0), (x, 0, .72), .30, H('#14a7a0'), .36, 14)
    for z in (.14, .60): C((x, 0, z), (x, 0, z + .06), .375, H('#0d6f73'), seg=14)
    for i in range(14):
        a = i / 14 * TAU
        C((x + math.cos(a) * .325, math.sin(a) * .325, .22), (x + math.cos(a) * .36, math.sin(a) * .36, .58), .022, H('#7ce0d6'), seg=4)
    C((x, 0, .72), (x, 0, .80), .40, H('#d9e2ea'), seg=14); C((x, 0, .80), (x, 0, .90), .34, H('#8fa0b0'), .1, 14)
    B(x - .16, x + .16, -.395, -.34, .36, .50, G('#eaffff', .5))


def stripes(x0, x1, y0, y1, z0, z1, a, b, w=.34, slant=None):
    """a band of slanted stripes built as slices"""
    sl = (z1 - z0) if slant is None else slant
    n = int(round((x1 - x0) / w)); w = (x1 - x0) / n
    for i in range(n):
        u0, u1 = x0 + i * w, x0 + (i + 1) * w
        prism([(u0, z0), (u1, z0), (min(u1 + sl, x1), z1), (min(u0 + sl, x1) if i else x0, z1)], 'y', y0, y1, a if i % 2 == 0 else b)


@model
def log():
    """striped road barrier right across"""
    red, white = G('#ff3b30', .3), G('#fff6e8', .3)
    for k in range(3):
        x0 = -3.9 + k * 2.6 + .04; x1 = x0 + 2.52
        stripes(x0, x1, -.11, .11, .40, .72, red, white, .36, .24)
        for px in (x0 + .28, x1 - .28):
            B(px - .07, px + .07, -.06, .06, .05, .42, H('#c9ced8'), .01)
            B(px - .13, px + .13, -.45, .45, 0, .09, H('#ffb020'), .02)
            C((px, 0, .72), (px, 0, .76), .09, H('#2a2a33'), seg=8)
            C((px, 0, .755), (px, 0, .85), .085, G('#ffc21a', 1), .05, 8)
        B(x0, x1, -.09, .09, .14, .26, G('#ffb020', .2), .015)


@model
def ribs():
    """overhead sign gantry: nothing below 1.3 between the posts"""
    steel, dark, yellow = H('#aeb6c6'), H('#3a3f50'), G('#ffd21f', .55)
    for s in (-1, 1):
        x = s * 4.3
        B(x - .3, x + .3, -.34, .34, 0, .22, H('#8d93a0'), .04)
        B(x - .14, x + .14, -.14, .14, .2, 2.5, steel, .03)
        for i in range(4):
            B(x - .16, x + .16, -.16, .16, .3 + i * .22, .41 + i * .22, pick([yellow, dark], i))
        C((x, 0, 2.5), (x, 0, 2.62), .12, G('#ff3b30', 1), .07, 8)
    stripes(-4.16, 4.16, -.16, .16, 1.3, 1.52, yellow, dark, .26, .16)
    B(-4.16, 4.16, -.08, .08, 2.38, 2.5, steel, .02)
    for i in range(17):
        x = -4.0 + i * .5
        C((x, 0, 1.52), (x + (.25 if i % 2 else -.25) * (abs(x) < 3.9), 0, 2.4), .035, steel, seg=4)
    white = G('#eef8ff', .75)
    for cx, w, face in ((-2.3, 1.95, '#0f8f63'), (0, 2.1, '#1667d9'), (2.3, 1.95, '#0f8f63')):
        B(cx - w / 2, cx + w / 2, -.19, -.10, 1.58, 2.46, white, .02)
        B(cx - w / 2 + .06, cx + w / 2 - .06, -.215, -.17, 1.64, 2.40, G(face, .35))
        if cx:        # a big downward chevron: duck
            prism([(cx - .42, 2.22), (cx - .22, 2.30), (cx, 2.06), (cx + .22, 2.30), (cx + .42, 2.22), (cx, 1.76)], 'y', -.25, -.205, white)
        else:
            prism([(-.14, 2.30), (.14, 2.30), (.14, 2.02), (.38, 2.02), (0, 1.72), (-.38, 2.02), (-.14, 2.02)], 'y', -.25, -.205, G('#ffe14a', .9))
    for x in (-3.5, -1.15, 1.15, 3.5):
        B(x - .12, x + .12, -.2, -.02, 2.48, 2.6, dark, .02); B(x - .09, x + .09, -.22, -.19, 2.50, 2.57, G('#ffb020', 1))


@model
def ptero():
    """delivery drone, origin at body centre; the rotors are children"""
    white, dark, teal = H('#eef1f8'), H('#2b2f40'), H('#14c2b8')
    box('b', (0, 0, .03), (.27, .30, .13), white, bevel=.08)
    box('b', (0, 0, .17), (.17, .20, .04), teal, bevel=.03)
    B(-.17, .17, -.335, -.29, -.01, .09, dark, .02)
    for s in (-1, 1):
        C((s * .09, -.335, .04), (s * .09, -.37, .04), .048, G('#ff2e62', 1), seg=10)
    hubs = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            hx, hy = sx * .70, sy * .26
            C((sx * .2, sy * .14, .04), (hx, hy, .08), .042, teal, seg=6)
            C((hx, hy, .0), (hx, hy, .16), .09, dark, .075, 8)
            C((hx, hy, -.03), (hx, hy, .0), .05, G('#38ff8a' if sy > 0 else '#ff3355', 1), seg=6)
            # guard ring
            for i in range(14):
                a, b = i / 14 * TAU, (i + 1) / 14 * TAU
                C((hx + math.cos(a) * .345, hy + math.sin(a) * .345, .17), (hx + math.cos(b) * .345, hy + math.sin(b) * .345, .17), .018, G('#ff9a2a', .5), seg=4)
            for a in (.0, math.pi):
                C((hx + math.cos(a) * .08, hy, .07), (hx + math.cos(a) * .345, hy, .17), .014, dark, seg=4)
            hubs.append((hx, hy, .19))
    # parcel in a cradle
    for s in (-1, 1): C((s * .19, 0, -.08), (s * .23, 0, -.28), .022, dark, seg=5)
    box('b', (0, 0, -.27), (.21, .23, .13), H('#d79a52'), bevel=.02)
    B(-.045, .045, -.238, .238, -.405, -.135, H('#ff4d7a')); B(-.216, .216, -.045, .045, -.405, -.135, H('#ff4d7a'))


def rotor(i, hub):
    before = set(bpy.data.objects)
    for s in (-1, 1):
        a = i * .7
        d = (math.cos(a) * s, math.sin(a) * s); n = (-d[1] * .045, d[0] * .045)
        poly([(0 + n[0] * .4, n[1] * .4, 0), (d[0] * .31 + n[0], d[1] * .31 + n[1], 0), (d[0] * .31 - n[0], d[1] * .31 - n[1], 0), (-n[0] * .4, -n[1] * .4, 0)],
             [(0, 1, 2, 3)], G('#d8f4ff', .35))
    C((0, 0, -.02), (0, 0, .025), .035, H('#ffffff'), seg=6)
    o = join('rotor' + 'ABCD'[i], [x for x in bpy.data.objects if x not in before])
    return o


@model
def saguaro():
    """traffic signal on a striped concrete foot: tall and slim"""
    dark, pole, yellow = H('#2b2f3d'), H('#e6b21c'), G('#ffd21f', .4)
    B(-.48, .48, -.42, .42, 0, .5, H('#c9c6c0'), .07)
    stripes(-.46, .46, -.45, -.41, .08, .42, yellow, dark, .18, .2)
    C((0, 0, .45), (0, 0, 1.0), .15, dark, .12, 10)
    C((0, 0, .95), (0, 0, 3.0), .09, pole, seg=10)

    def head(x, z, h, lit):
        B(x - .25, x + .25, -.20, .14, z, z + h, dark, .05)
        B(x - .28, x + .28, -.21, -.19, z - .03, z + h + .03, G('#ffd21f', .5))
        B(x - .235, x + .235, -.232, -.2, z + .02, z + h - .02, dark)
        for i, c in enumerate(('#ff2a2a', '#ffb31a', '#28ff7a')):
            zz = z + h - .19 - i * (h - .36) / 2
            C((x, -.22, zz), (x, -.275, zz), .115, G(c, 1) if i == lit else H(c) * .22, seg=12)
            B(x - .14, x + .14, -.36, -.23, zz + .12, zz + .145, dark)
    head(0, 2.15, 1.1, 0)
    C((0, 0, 1.75), (.52, 0, 1.75), .05, pole, seg=6)
    head(.52, 1.22, .86, 0)
    B(-.78, -.06, -.12, -.07, 1.4, 1.95, G('#f4f8ff', .35), .02)
    prism([(-.66, 1.68), (-.42, 1.9), (-.42, 1.77), (-.16, 1.77), (-.16, 1.59), (-.42, 1.59), (-.42, 1.46)], 'y', -.14, -.115, G('#1667d9', .4))
    C((0, 0, 3.0), (0, 0, 3.3), .07, dark, .02, 6); C((0, 0, 3.2), (0, 0, 3.3), .07, G('#ffb020', 1), seg=8)


@model
def boulder():
    """concrete mixer"""
    frame, dark, drum, band = H('#2f6fd6'), H('#262a36'), G('#ff9d17', .12), G('#fff4dc', .25)
    for s in (-1, 1):
        for y in (-.62, .62):
            C((s * .72, y, .36), (s * 1.02, y, .36), .36, dark, seg=14)
            C((s * 1.02, y, .36), (s * 1.06, y, .36), .17, H('#d5dae4'), seg=10)
        B(s * .56 - .1, s * .56 + .1, -.95, .95, .36, .58, frame, .03)
        prism([(-.55, .55), (-.12, 1.55), (.12, 1.55), (.55, .55), (.36, .55), (0, 1.3), (-.36, .55)], 'x', s * .88 - .07, s * .88 + .07, frame)
    B(-.66, .66, -.86, -.66, .40, .62, frame, .03); B(-.66, .66, .66, .86, .40, .62, frame, .03)
    stripes(-.8, .8, -1.0, -.93, .34, .62, G('#ffd21f', .45), dark, .2, .18)
    # drum, tipped toward the player
    a, b = Vector((-.34, .5, .98)), Vector((.42, -.34, 2.16)); d = (b - a)
    prof = [(0, .42), (.14, .78), (.42, .96), (.55, .98), (.82, .66), (1.0, .50)]
    for i in range(len(prof) - 1):
        (t0, r0), (t1, r1) = prof[i], prof[i + 1]
        C(a + d * t0, a + d * t1, r0, drum, r1, 20)
    n = d.normalized()
    for i in range(3):        # spiral blades painted round the drum
        for k in range(12):
            t = .2 + i * .2 + k * .012; ang = k / 12 * TAU
            u = n.orthogonal().normalized(); v = n.cross(u)
            rad = float(np.interp(t, [q[0] for q in prof], [q[1] for q in prof])) + .012
            def at(t_, a_):
                r_ = float(np.interp(t_, [q[0] for q in prof], [q[1] for q in prof])) + .012
                return a + d * t_ + (u * math.cos(a_) + v * math.sin(a_)) * r_
            C(at(t, ang), at(t + .012, ang + TAU / 12), .035, band, seg=4)
    C(b, b + n * .07, .54, H('#d5dae4'), seg=20); C(b + n * .07, b + n * .075, .40, H('#14151c'), seg=20)
    for t, r in ((.42, .965), (.55, .985)):
        C(a + d * (t - .012), a + d * (t + .012), r + .025, H('#c9530f'), seg=20)
    for s in (-1, 1): C((s * .9, 0, 1.45), (s * 1.02, 0, 1.45), .14, H('#d5dae4'), seg=10)
    B(-.14, .14, .5, .85, 1.55, 2.02, frame, .04); C((0, .68, 2.02), (0, .68, 2.14), .09, G('#ffb020', 1), .06, 8)


@model
def wagon():
    """yellow cab van, seen from behind"""
    body, dark, glass, trim = G('#ffc414', .14), H('#20222e'), H('#2d4a6e'), H('#d8dde8')
    B(-.95, .95, -1.66, 1.02, .42, 1.34, body, .1)
    prism([(-1.62, 1.3), (-1.54, 2.34), (.72, 2.34), (1.05, 1.3)], 'x', -.91, .91, body)
    prism([(1.0, .42), (1.0, 1.36), (1.62, 1.14), (1.7, .42)], 'x', -.91, .91, body)
    B(-.84, .84, -1.56, .66, 2.3, 2.4, body, .04)
    # rear window, tail lights, plate, bumper
    prism([(-1.66, 1.44), (-1.60, 2.14), (-1.55, 2.14), (-1.55, 1.44)], 'x', -.68, .68, glass)
    for s in (-1, 1):
        B(s * .76 - .14, s * .76 + .14, -1.71, -1.64, .86, 1.16, G('#ff2233', 1), .03)
        B(s * .76 - .12, s * .76 + .12, -1.71, -1.64, .68, .82, G('#ffb020', .8), .02)
    B(-.34, .34, -1.69, -1.65, .78, 1.0, G('#f4f8ff', .4))
    for i in range(4): B(-.25 + i * .14, -.16 + i * .14, -1.7, -1.69, .85, .93, H('#33508a'))
    B(-1.0, 1.0, -1.7, -1.5, .34, .56, dark, .05)
    for i in range(12):   # checker band
        for s in (-1, 1):
            y = -1.55 + i * .21
            B(s * .945 - .015, s * .945 + .015, y, y + .21, 1.12 + .09 * (i % 2), 1.21 + .09 * (i % 2), dark)
    for i in range(10): B(-.9 + i * .18, -.72 + i * .18, -1.675, -1.66, 1.2 + .08 * (i % 2), 1.28 + .08 * (i % 2), dark)
    for s in (-1, 1):
        for y0, y1 in ((-1.3, -.55), (-.45, .3), (.38, .78)):
            B(s * .915 - .012, s * .915 + .012, y0, y1, 1.52, 2.14, glass)
        for y in (-1.02, 1.05):
            C((s * .7, y, .40), (s * 1.0, y, .40), .40, dark, seg=16)
            C((s * 1.0, y, .40), (s * 1.02, y, .40), .2, trim, seg=10)
        B(s * 1.02 - .06, s * 1.02 + .06, .9, 1.05, 1.36, 1.52, dark, .02)
        B(s * .6 - .15, s * .6 + .15, 1.68, 1.73, .72, .94, G('#fff3c4', 1))
    # roof lamp with abstract bars
    B(-.42, .42, -.55, -.25, 2.40, 2.70, G('#fff1c8', .4), .06)
    for i, c in enumerate(('#ff2e9a', '#20222e', '#18c8ff')):
        B(-.27 + i * .2, -.13 + i * .2, -.565, -.55, 2.47, 2.63, G(c, .7))


@model
def slab():
    """car-ramp onto a row of parked flatbeds with containers: run along the top"""
    deck, edge, dark, rub = H('#aab3c4'), G('#ffd21f', .5), H('#2a2d3a'), H('#191a22')
    # ramp: y 0..6, z 0..2.1
    prism([(0, 0), (6, 2.1), (6, 1.86), (.5, 0)], 'x', -1.05, 1.05, H('#8f98ac'))
    sl = 2.1 / 6
    for i in range(11):
        y = .35 + i * .52
        prism([(y, y * sl - .01), (y + .16, (y + .16) * sl - .01), (y + .16, (y + .16) * sl + .025), (y, y * sl + .025)], 'x', -.86, .86, H('#d4dae6'))
    for s in (-1, 1):
        x = s * .97
        for i in range(10):
            a, b = i * .6, (i + 1) * .6
            prism([(a, a * sl - .02), (b, b * sl - .02), (b, b * sl + .06), (a, a * sl + .06)], 'x', x - .08, x + .08, edge if i % 2 == 0 else dark)
        for y in (2.4, 4.2): B(x - .1, x + .1, y, y + .14, 0, y * sl - .15, dark, .02)
    # containers from 6 to 26
    cols = ('#e0463c', '#127f93', '#e58a1f', '#5a57c9')
    y = 6.0
    for k, L in enumerate((4.9, 4.9, 4.9, 4.9)):
        y0, y1 = y + .06, y + L; y += L + .133
        c = H(cols[k])
        B(-.97, .97, y0, y1, .72, 1.98, c, .02)
        for s in (-1, 1):
            for i in range(7):
                yy = y0 + .24 + i * (L - .5) / 7
                B(s * 1.0 - .03, s * 1.0 + .03, yy, yy + .28, .84, 1.86, c * .72)
            B(s * 1.0 - .05, s * 1.0 + .05, y0, y1, 1.90, 2.06, edge if k % 2 == 0 else G('#f4f6ff', .35), .015)
            mid = y0 + L * .5
            prism([(mid - .42, 1.35), (mid, 1.72), (mid + .42, 1.35), (mid, .98)], 'x', s * 1.02, s * 1.05, G('#fff2d8', .3))
            for wy in (y0 + .7, y1 - 1.35, y1 - .55):
                C((s * .68, wy, .34), (s * .98, wy, .34), .34, rub, seg=10); C((s * .98, wy, .34), (s * .995, wy, .34), .15, H('#c4cad6'), seg=8)
        # door end facing the player
        for x in (-.55, -.2, .2, .55): B(x - .025, x + .025, y0 - .04, y0, .8, 1.9, H('#d4dae6'))
        B(-.97, .97, y0 - .06, y0 + .02, 1.9, 2.04, edge)
        B(-.8, .8, y0 + .1, y1 - .1, .5, .74, dark)
        for s in (-1, 1): B(s * .8 - .13, s * .8 + .13, y0 - .04, y0 + .02, .56, .7, G('#ff2233', 1))
    # walkable deck, flush at exactly 2.1
    y = 6.0
    for i in range(10):
        B(-.95, .95, y, y + 1.97, 1.97, 2.1, deck, .02); y += 2.0
    for s in (-1, 1): B(s * 1.0 - .055, s * 1.0 + .055, 6.0, 26.0, 2.03, 2.1, edge)
    for i in range(5):     # arrows: run this way
        y = 7.6 + i * 4.0
        prism([(-.5, y), (0, y + .5), (.5, y), (.5, y + .3), (0, y + .8), (-.5, y + .3)], 'z', 2.085, 2.106, G('#ffe14a', .45))


# ================================================================ buildings (front +X at x = 3, 10 wide)
rng = np.random.default_rng(11)
F = 3.0                                                        # the front face
DARKGLASS = ('#263a5c', '#2f4668', '#1f3050')


def lit(p=.55):
    r = rng.random()
    if r < p * .62: return G(pick(('#ffc46a', '#ffd896', '#ffae52'), rng.integers(3)), .42 + .2 * rng.random())
    if r < p * .9: return G(pick(('#86d6ff', '#a8e8ff'), rng.integers(2)), .36)
    if r < p: return G(pick(('#ff7ac8', '#b48cff'), rng.integers(2)), .45)
    return H(pick(DARKGLASS, rng.integers(3)))


def fwin(y, z, w, h, frame, p=.55, sill=True, x=F):
    B(x - .05, x + .07, y - w / 2 - .09, y + w / 2 + .09, z - .09, z + h + .09, frame)
    B(x, x + .10, y - w / 2, y + w / 2, z, z + h, lit(p))
    B(x + .06, x + .12, y - .03, y + .03, z, z + h, frame)
    if sill: B(x - .05, x + .2, y - w / 2 - .14, y + w / 2 + .14, z - .19, z - .08, frame)


def swin(s, x, z, w, h, frame, p=.5):
    """window on the side wall y = s*5"""
    y = s * 5.0
    B(x - w / 2 - .08, x + w / 2 + .08, y - .06, y + .06, z - .08, z + h + .08, frame)
    B(x - w / 2, x + w / 2, y - .09, y + .09, z, z + h, lit(p))


def shop(y0, y1, frame, glass, h=2.7, awn=None, sign=None, mark=0):
    B(F - .04, F + .08, y0, y1, 0, h + .2, frame)
    door = y0 + .25
    B(F, F + .11, door, door + .95, 0, 2.25, H('#3a2b3c')); B(F, F + .13, door + .15, door + .8, 1.0, 2.05, G('#ffd28a', .45))
    a, b = door + 1.15, y1 - .2
    B(F, F + .11, a, b, .55, h - .25, glass)
    n = max(2, int((b - a) / 1.1))
    for i in range(n + 1): B(F + .08, F + .14, a + (b - a) * i / n - .035, a + (b - a) * i / n + .035, .55, h - .25, frame)
    for i in range(n):   # goods in the window
        c = a + (b - a) * (i + .5) / n
        B(F + .1, F + .12, c - .28, c + .28, .55, .9 + .5 * rng.random(), H(pick(('#c9457a', '#2f9d8f', '#d9822b', '#5a63c8'), rng.integers(4))))
    if awn:
        m = max(4, int((y1 - y0) / .55)); w = (y1 - y0) / m
        for i in range(m):
            u, v = y0 + i * w, y0 + (i + 1) * w
            c = H(awn[i % 2])
            prism([(F, h + .15), (F + 1.15, h - .38), (F + 1.15, h - .28), (F, h + .29)], 'y', u, v, c)
            prism([(u, h - .36), (v, h - .36), (v, h - .5), ((u + v) / 2, h - .66), (u, h - .5)], 'x', F + 1.12, F + 1.17, c)
    if sign:
        yc = (y0 + y1) / 2; hw = (y1 - y0) / 2 - .25
        B(F, F + .16, yc - hw, yc + hw, h + .36, h + 1.14, H('#1b1d2e'), .02)
        neon(F + .2, yc, h + .75, hw - .2, .26, sign, mark)


def neon(x, yc, zc, hw, hh, colour, kind):
    """abstract glowing shapes: never letters"""
    c = G(colour, 1); c2 = G(pick(('#ffe14a', '#3ff0e0', '#ff4fa8', '#fff1d0'), kind + 1), .9)

    def tube_(pts, col, r=.045):
        for a, b in zip(pts, pts[1:]): C((x, a[0], a[1]), (x, b[0], b[1]), r, col, seg=4)
    def disc(y, r, col, seg):
        C((x - .03, y, zc), (x + .02, y, zc), r, col, seg=seg)
    if kind % 3 == 0:          # a little sun between dots
        disc(yc, hh * .55, c2, 12)
        for i in range(8):
            t = i / 8 * TAU
            tube_([(yc + hh * .75 * math.cos(t), zc + hh * .75 * math.sin(t)), (yc + hh * 1.1 * math.cos(t), zc + hh * 1.1 * math.sin(t))], c2, .03)
        for i in (1, 2):
            for sd in (-1, 1): disc(yc + sd * (hh + .1 + i * hw * .24), hh * (.5 - i * .13), c, 8)
    elif kind % 3 == 1:        # solid gems
        for i, (col, seg) in enumerate(((c, 4), (c2, 10), (c, 4))):
            disc(yc - hw * .65 + i * hw * .65, hh * (.9 if seg == 4 else .65), col, seg)
    else:                      # two flowing waves
        for k, col in enumerate((c, c2)):
            tube_([(yc - hw + i * hw * 2 / 14, zc + (k - .5) * hh + hh * .38 * math.sin(i * .9)) for i in range(15)], col, .035)


def shell(h, wall, x0=-3.0):
    B(x0, F, -5.0, 5.0, -.5, h, wall)


def watertower(x, y, z):
    wood, dark = H('#a86a46'), H('#332a30')
    for dx in (-.7, .7):
        for dy in (-.7, .7): C((x + dx, y + dy, z), (x + dx * .8, y + dy * .8, z + 1.4), .07, dark, seg=4)
    C((x, y, z + 1.35), (x, y, z + 3.4), 1.1, wood, seg=12)
    for zz in (1.6, 2.4, 3.15): C((x, y, z + zz), (x, y, z + zz + .09), 1.14, dark, seg=12)
    C((x, y, z + 3.4), (x, y, z + 4.3), 1.28, H('#4a3a48'), .06, 12)


@model
def brick():
    """brick walk-up with fire escape and water tower"""
    wall, trim, dk = H('#b4503c'), H('#ecd9bd'), H('#242532')
    shell(13.6, wall)
    for z in (3.95, 13.5): B(F - .1, F + .28, -5.0, 5.0, z, z + .26, trim)
    B(F - .2, F + .42, -5.0, 5.0, 13.76, 14.0, H('#7c3328'))
    for i in range(7): B(F, F + .24, -4.8 + i * 1.5, -4.2 + i * 1.5, 13.24, 13.5, trim)
    for y in (-4.85, -1.68, 1.68, 4.85): B(F - .05, F + .1, y - .15, y + .15, 4.2, 13.3, H('#97402f'))
    for row in range(3):
        z = 4.9 + row * 2.9
        for y in (-3.3, 0, 3.3): fwin(y, z, 1.35, 1.75, trim)
        B(F - .02, F + .16, -4.0, -2.6, z + 1.85, z + 2.05, trim); B(F - .02, F + .16, -.7, .7, z + 1.85, z + 2.05, trim); B(F - .02, F + .16, 2.6, 4.0, z + 1.85, z + 2.05, trim)
    for row in range(2):                                        # fire escape
        z = 7.5 + row * 2.9
        B(F, F + .9, -1.2, 4.2, z, z + .09, dk)
        for i in range(7): B(F + .84, F + .88, -1.2 + i * .89, -1.15 + i * .89, z, z + .9, dk)
        B(F + .82, F + .9, -1.2, 4.2, z + .86, z + .94, dk)
        C((F + .45, -.9 if row else 3.9, z - 2.8), (F + .45, 1.8 if row else 1.2, z), .05, dk, seg=4)
        C((F + .75, -.9 if row else 3.9, z - 2.8), (F + .75, 1.8 if row else 1.2, z), .05, dk, seg=4)
    shop(-4.8, .1, H('#f2e3c8'), G('#ffcf80', .55), awn=('#e03e3e', '#fff0d8'), sign='#ff4f8f', mark=0)
    shop(.3, 4.8, H('#2b6f6a'), G('#9fe6ff', .42), awn=('#1f8f86', '#f4efe0'), sign='#3ff0e0', mark=1)
    for s in (-1, 1):
        B(-3.0, F, s * 5.0 - .08, s * 5.0 + .08, 13.6, 13.95, trim)
        for x in (-1.2, 1.3): swin(s, x, 10.7, 1.1, 1.6, trim)
    watertower(-.9, 1.6, 13.6)
    B(-.6, 1.4, -3.6, -1.9, 13.6, 14.6, H('#8d8f99'), .05); C((2.0, -.6, 13.6), (2.0, -.6, 15.0), .12, dk, seg=6)


@model
def shops():
    """two-storey shop row with a roof billboard"""
    wall, trim = H('#f0b96a'), H('#fff2da')
    shell(7.2, wall)
    B(F - .1, F + .3, -5.0, 5.0, 7.0, 7.35, trim); B(F - .1, F + .2, -5.0, 5.0, 3.95, 4.2, trim)
    for y in (-3.75, -1.25, 1.25, 3.75):
        fwin(y, 4.75, 1.4, 1.6, H('#8c3f55'), .7)
        prism([(y - .85, 6.45), (y + .85, 6.45), (y, 6.85)], 'x', F - .02, F + .14, trim)
    for y in (-4.9, -2.5, 0, 2.5, 4.9): B(F - .04, F + .1, y - .1, y + .1, 4.2, 7.0, H('#d9954c'))
    shop(-4.85, -1.7, H('#5a3d7a'), G('#ffc9e4', .5), awn=('#8a4fd0', '#f4eaff'), sign='#ffe14a', mark=2)
    shop(-1.55, 1.6, H('#fff0d0'), G('#ffd78c', .6), awn=('#ff8a2a', '#fff0d8'), sign='#3ff0e0', mark=0)
    shop(1.75, 4.85, H('#2e4f9a'), G('#b8f0ff', .48), awn=('#2f6fe0', '#f4f6ff'), sign='#ff4f8f', mark=1)
    for s in (-1, 1):
        for x in (-1.3, 1.2): swin(s, x, 4.8, 1.2, 1.5, trim)
    # vertical blade sign
    B(F, F + 1.0, -.06, .06, 6.4, 6.55, H('#2a2b3a'))
    B(F + .3, F + 1.05, -.14, .14, 4.1, 6.6, H('#1b1d2e'), .05)
    for s in (-1, 1):
        for i, c in enumerate(('#ff4f8f', '#ffe14a', '#3ff0e0')):
            C((F + .68, s * .14, 4.6 + i * .7), (F + .68, s * .19, 4.6 + i * .7), .24, G(c, 1), seg=8 - i * 2)
    # billboard with an abstract sunset
    for y in (-2.9, 2.9): C((1.6, y, 7.2), (1.6, y, 8.6), .1, H('#3a3d4c'), seg=6)
    B(1.45, 1.72, -4.3, 4.3, 8.4, 11.9, H('#e9ecf4'), .05)
    B(1.6, 1.78, -4.05, 4.05, 8.62, 11.68, G('#5b2e9e', .55))
    for i, c in enumerate(('#ff5a7a', '#ff8a4a', '#ffc04a')):
        rr = 2.0 - i * .55
        prism([(-1.3 + rr * math.cos(t), 8.65 + rr * math.sin(t)) for t in np.linspace(0, math.pi, 12)], 'x', 1.7, 1.8 + i * .03, G(c, .8))
    prism([(.2, 8.62), (2.2, 10.7), (4.05, 8.62)], 'x', 1.7, 1.86, G('#1fc9b4', .65))
    prism([(-4.05, 8.62), (-4.05, 9.3), (-2.6, 9.9), (-.2, 8.62)], 'x', 1.7, 1.9, G('#2e7ae0', .65))
    for i in range(2): C((1.72, 1.6 + i * 1.3, 11.15), (1.86, 1.6 + i * 1.3, 11.15), .17, G('#fff1d0', .9), seg=8)
    for y in (-3.0, 0, 3.0):
        C((1.7, y, 11.9), (2.5, y, 12.1), .04, H('#3a3d4c'), seg=4); B(2.4, 2.65, y - .18, y + .18, 11.98, 12.14, G('#fff3d0', 1))


@model
def glass():
    """glass office tower"""
    frame = H('#c3d2e6')
    shell(23.0, H('#33507e'))
    B(F - .1, F + .18, -5.0, 5.0, -.3, 3.6, H('#d8dde8'))
    B(F, F + .22, -4.3, 4.3, .1, 3.0, G('#3f6f9e', .25))
    B(F + .1, F + .235, -4.3, 4.3, 2.35, 2.95, G('#ffd690', .55))
    for y in (-3.25, -1.05, 1.05, 3.25):
        B(F + .1, F + .24, y - .7, y + .7, .1, 1.0, G(pick(('#ffc46a', '#ff9a6a'), int(y > 0)), .4))
    for y in (-4.3, -3.22, -2.15, -1.07, 0, 1.07, 2.15, 3.22, 4.3): B(F + .1, F + .3, y - .05, y + .05, 0, 3.0, H('#aab6cc'))
    B(F + .1, F + .3, -4.3, 4.3, 2.3, 2.4, H('#aab6cc'))
    B(F, F + 1.2, -2.3, 2.3, 3.1, 3.32, H('#eef1f8'), .03); B(F + 1.14, F + 1.22, -2.3, 2.3, 3.14, 3.24, G('#3ff0e0', 1))
    for fl in range(8):
        z = 3.9 + fl * 2.35
        B(F - .05, F + .12, -5.0, 5.0, z - .2, z, frame)
        for k in range(4):
            y = -3.6 + k * 2.4
            B(F, F + .08, y - 1.13, y + 1.13, z + .04, z + 2.1, lit(.5) if rng.random() < .75 else H(pick(('#5d86bd', '#7aa6d6', '#46699e'), k + fl)))
        for s in (-1, 1):
            B(-3.0, F, s * 5.0 - .07, s * 5.0 + .07, z - .2, z, frame)
            if fl > 2:
                for x in (-1.45, 1.45): B(x - 1.3, x + 1.3, s * 5.0 - .05, s * 5.0 + .05, z + .1, z + 2.0, lit(.45))
    for y in (-4.9, -2.4, 0, 2.4, 4.9): B(F, F + .2, y - .07, y + .07, 3.7, 22.9, frame)
    B(-3.1, F + .2, -5.05, 5.05, 22.7, 23.1, frame)
    B(-2.2, 2.0, -3.6, 3.6, 23.0, 26.0, H('#466696'))
    B(1.95, 2.08, -3.2, 3.2, 24.2, 24.6, G('#ff4fa8', 1)); B(1.95, 2.08, -3.2, 3.2, 24.9, 25.15, G('#3ff0e0', 1))
    B(-2.3, 2.1, -3.7, 3.7, 25.9, 26.2, frame)
    C((0, 0, 26.2), (0, 0, 31.0), .14, frame, .04, 6); C((0, 0, 31.0), (0, 0, 31.35), .18, G('#ff3344', 1), seg=6)


@model
def cinema():
    """picture house with a marquee and a tall neon fin"""
    wall, trim, gold = H('#6a4a9c'), H('#ffdcae'), G('#ffd23a', .95)
    shell(10.0, wall)
    for i, (hw, z) in enumerate(((4.9, 10.0), (3.4, 10.7), (1.9, 11.4))):
        B(1.6, F + .12, -hw, hw, z, z + .7, pick((H('#7d5ab4'), trim), i))
    for y in (-4.7, -3.9, 3.9, 4.7): B(F - .04, F + .2, y - .2, y + .2, 4.4, 10.0, trim)
    for y in (-2.6, 2.6):
        for z in (5.0, 7.5): fwin(y, z, 1.4, 1.7, trim, .65)
    # marquee
    prism([(F, -4.6), (F + 1.2, -3.6), (F + 1.45, 0), (F + 1.2, 3.6), (F, 4.6)], 'z', 3.15, 4.2, H('#e23a6e'))
    prism([(F, -4.7), (F + 1.26, -3.67), (F + 1.52, 0), (F + 1.26, 3.67), (F, 4.7)], 'z', 3.05, 3.16, gold)
    prism([(F, -4.7), (F + 1.26, -3.67), (F + 1.52, 0), (F + 1.26, 3.67), (F, 4.7)], 'z', 4.2, 4.32, trim)
    for i in range(17):
        y = -3.5 + i * .4375; x = F + 1.2 + .25 * (1 - abs(y) / 3.6)
        B(x - .02, x + .1, y - .07, y + .07, 3.2, 3.34, G('#fff3c4', 1)); 
        if i % 2 == 0: B(x - .02, x + .06, y - .28, y + .28, 3.55, 3.95, G(pick(('#fff1d0', '#3ff0e0', '#ffe14a'), i // 2), .8))
    B(F - .02, F + .1, -4.2, 4.2, 0, 3.05, H('#3a2250'))
    B(F, F + .14, -.9, .9, 0, 2.6, G('#ffc870', .6)); B(F + .1, F + .18, -.04, .04, 0, 2.6, gold)
    for y in (-2.9, -1.7, 1.7, 2.9): B(F, F + .14, y - .45, y + .45, .7, 2.6, G(pick(('#ff7a5a', '#4ac8ff', '#c86aff', '#5affa0'), int(y + 3)), .55))
    # tall fin
    B(F, F + 1.15, -.22, .22, 4.4, 12.6, H('#2a1d44'), .06)
    C((F + .6, -.22, 12.6), (F + .6, .22, 12.6), .55, H('#2a1d44'), seg=14)
    for s in (-1, 1):
        C((F + .6, s * .22, 12.6), (F + .6, s * .28, 12.6), .36, G('#ff4fa8', 1), seg=12)
        for i in range(5):
            z = 5.1 + i * 1.35
            prism([(F + .6, z - .48), (F + .98, z), (F + .6, z + .48), (F + .22, z)], 'y', s * .22, s * .27, G(pick(('#3ff0e0', '#ffe14a'), i), 1))
    for s in (-1, 1):
        B(F + 1.12, F + 1.2, s * .2 - .03, s * .2 + .03, 4.5, 12.6, G('#ff4fa8', 1))
        for x in (-1.0, 1.2): swin(s, x, 6.6, 1.1, 1.5, trim)


# ================================================================ street furniture
@model
def lamp():
    """street lamp, arm toward +X, with a banner"""
    iron = H('#2c3350')
    C((0, 0, -.2), (0, 0, .5), .18, iron, .14, 8); C((0, 0, .5), (0, 0, 5.8), .085, iron, .06, 8)
    pts = [(0, 5.75), (.3, 6.2), (.8, 6.38), (1.35, 6.3)]
    for a, b in zip(pts, pts[1:]): C((a[0], 0, a[1]), (b[0], 0, b[1]), .05, iron, seg=5)
    C((1.35, 0, 6.06), (1.35, 0, 6.34), .3, iron, .09, 8); C((1.35, 0, 5.98), (1.35, 0, 6.08), .24, G('#ffd58a', 1), seg=8)
    B(.06, .72, -.02, .02, 3.6, 5.0, G('#e83e7c', .25)); B(.2, .58, -.035, .035, 4.1, 4.5, G('#ffe14a', .7))


@model
def tree():
    """street tree in a square planter, with fairy lights"""
    B(-.62, .62, -.62, .62, -.1, .55, H('#b9b4ae'), .06); B(-.5, .5, -.5, .5, .5, .58, H('#4a3428'))
    C((0, 0, .5), (0, 0, 2.3), .12, H('#5a3c2c'), .08, 6)
    greens = ('#2f8a58', '#47a860', '#236f55', '#5cbc66')
    for i, (c, r) in enumerate((((0, 0, 2.9), .82), ((.35, .25, 3.35), .6), ((-.4, -.15, 3.3), .58), ((.05, -.35, 2.75), .55), ((0, .05, 3.85), .48))):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
        P = np.array([v.co for v in bm.verts]); bm.verts.index_update(); faces = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
        P = P * (1 + .22 * noise(P, 2.4, i))[:, None] * r + np.array(c)
        poly(P, faces, H(greens[i % 4]))
    for i in range(16):
        a, z = i * 2.4, 2.5 + (i % 8) * .2
        rr = .84 if i % 3 else .7
        B(math.cos(a) * rr - .035, math.cos(a) * rr + .035, math.sin(a) * rr - .035, math.sin(a) * rr + .035, z, z + .07, G('#ffd97a', 1))


@model
def stop():
    """bus stop shelter, open toward +X, with a lit poster"""
    steel = H('#46506c')
    for y in (-1.8, 1.8):
        for x in (-.6, .55): C((x, y, -.1), (x, y, 2.55), .055, steel, seg=6)
    B(-.85, .8, -2.05, 2.05, 2.5, 2.66, H('#e6e9f2'), .04); B(.76, .82, -2.0, 2.0, 2.52, 2.6, G('#3ff0e0', 1))
    B(-.66, -.6, -1.75, 1.75, .5, 2.3, H('#5b86a8'))
    for z in (.5, 2.3): B(-.68, -.58, -1.8, 1.8, z - .04, z + .04, steel)
    B(-.55, -.12, -1.3, 1.1, .45, .55, H('#d99a52'), .02)
    for y in (-1.1, .9): B(-.45, -.25, y - .05, y + .05, 0, .46, steel)
    B(-.5, .45, 1.74, 1.86, .45, 2.15, H('#20222e'), .02)
    for s in (1.73, 1.875):
        B(-.42, .37, s - .012, s + .012, .53, 2.07, G('#ffcf66', .75))
        for i, (c, r) in enumerate((('#ff4f8f', .28), ('#5a57c9', .17))):
            C((-.02 + i * .1, s - .02, 1.45 - i * .35), (-.02 + i * .1, s + .02, 1.45 - i * .35), r, G(c, .6), seg=12)
    C((.55, -2.4, -.1), (.55, -2.4, 2.7), .04, steel, seg=6); C((.55, -2.46, 2.75), (.55, -2.34, 2.75), .24, G('#2f8fff', .7), seg=12)


@model
def parked():
    """little hatchback parked at the kerb, nose along +Y"""
    body, dark, glass = G('#ffffff', .03), H('#1d1f2a'), H('#31507c')
    B(-.8, .8, -1.5, 1.5, .32, .92, body, .12)
    prism([(-1.42, .88), (-1.12, 1.55), (.35, 1.55), (1.0, .88)], 'x', -.74, .74, body)
    prism([(-1.3, .98), (-1.08, 1.46), (.3, 1.46), (.76, .98)], 'x', -.755, .755, glass)
    B(-.76, .76, -.3, -.2, .98, 1.47, body)
    for s in (-1, 1):
        for y in (-.95, .95): C((s * .62, y, .32), (s * .84, y, .32), .32, dark, seg=10); C((s * .84, y, .32), (s * .855, y, .32), .15, H('#c8cedb'), seg=8)
        B(s * .55 - .15, s * .55 + .15, -1.53, -1.47, .62, .78, G('#ff2a3a', .9)); B(s * .55 - .15, s * .55 + .15, 1.47, 1.53, .6, .76, G('#fff2c0', .9))


@model
def signal():
    """traffic light at the crossing corners"""
    dark = H('#2b2f3d')
    C((0, 0, -.1), (0, 0, 3.0), .09, H('#e6b21c'), .07, 6)
    B(-.22, .22, -.16, .14, 2.9, 3.95, dark)
    for i, c in enumerate(('#ff2a2a', '#ffb31a', '#28ff7a')):
        C((0, -.15, 3.72 - i * .3), (0, -.2, 3.72 - i * .3), .11, G(c, 1) if i == 0 else H(c) * .22, seg=8)


@model
def bridge():
    """elevated railway across the avenue, with a train on it"""
    green, rust, dark = H('#3f7f86'), H('#2c565f'), H('#232733')
    paint_, road_ = H('#e8e6da'), H('#353746')
    for s in (-1, 1):                                           # the cross street and its zebra crossings
        for j in range(4): B(min(s * 7.8, s * 23), max(s * 7.8, s * 23), -7.0 + j * 3.5, -3.5 + j * 3.5, -.04, .04, road_)
        for i in range(5): B(s * (8.6 + i * 3) - .8, s * (8.6 + i * 3) + .8, -.07, .07, .02, .055, paint_)
        for i in range(6): B(s * 4.75 - .65, s * 4.75 + .65, -6.3 + i * 2.4, -5.5 + i * 2.4, -.02, .025, paint_)
    for y in (-6.2, 6.2):
        for i in range(6): B(-3.4 + i * 1.25, -2.85 + i * 1.25, y - .9, y + .9, -.02, .014, paint_)
    for s in (-1, 1):
        x = s * 6.9
        for y in (-1.6, 1.6):
            B(x - .3, x + .3, y - .25, y + .25, -.5, 7.3, green, .04)
            B(x - .45, x + .45, y - .4, y + .4, -.5, .7, H('#aaa49c'), .06)
        for z in (2.6, 5.0): B(x - .12, x + .12, -1.5, 1.5, z, z + .24, rust)
        C((x, -1.6, 2.8), (x, 1.6, 5.0), .09, rust, seg=4); C((x, 1.6, 2.8), (x, -1.6, 5.0), .09, rust, seg=4)
        prism([(x - s * .25, 6.0), (x - s * 1.8, 7.3), (x - s * .25, 7.3)], 'y', -1.75, -1.45, green)
        prism([(x - s * .25, 6.0), (x - s * 1.8, 7.3), (x - s * .25, 7.3)], 'y', 1.45, 1.75, green)
    for y in (-1.85, 1.85):
        B(-24, 24, y - .12, y + .12, 7.25, 8.15, green)
        B(-24, 24, y - .2, y + .2, 8.1, 8.25, rust); B(-24, 24, y - .2, y + .2, 7.15, 7.3, rust)
        for i in range(17): B(-24 + i * 3.0 - .06, -24 + i * 3.0 + .06, y - .17, y + .17, 7.3, 8.1, rust)
    B(-24, 24, -1.75, 1.75, 7.7, 7.95, dark)
    for i in range(9): B(-6.4 + i * 1.6 - .25, -6.4 + i * 1.6 + .25, -2.02, -1.9, 7.55, 7.85, G(pick(('#ffc21a', '#ff4f8f'), i), 1))
    for k in range(3):                                          # carriages
        x0 = -14.6 + k * 9.9; x1 = x0 + 9.4
        B(x0, x1, -1.35, 1.35, 8.45, 10.85, H('#d7dde9'), .22)
        B(x0 + .2, x1 - .2, -1.3, 1.3, 10.8, 11.05, H('#8b95ab'), .08)
        for y in (-1.36, 1.36):
            for i in range(7): B(x0 + .55 + i * 1.22, x0 + 1.5 + i * 1.22, y - .03, y + .03, 9.45, 10.35, G('#ffd890', .45))
            B(x0 + .2, x1 - .2, y - .025, y + .025, 8.95, 9.2, G('#ff4f5f', .45))
        for x in (x0 + 1.4, x1 - 1.4): B(x - .8, x + .8, -1.1, 1.1, 8.0, 8.5, dark)


# ================================================================ far skyline
def tower(x, w, h, col, win, step=4.0, crown=True):
    B(x - w / 2, x + w / 2, -w / 2, w / 2, -2, h, H(col))
    n = int(h / step)
    for i in range(1, n):
        for k in range(3):
            if rng.random() < .62:
                u = x - w / 2 + w * (.08 + k * .31)
                B(u, u + w * .22, -w / 2 - .3, -w / 2, i * step, i * step + step * .42, G(pick(('#ffc46a', '#ffd896', '#86d6ff', '#ff7ac8'), rng.integers(4)) if win is None else win, .55))
    if crown:
        B(x - w * .34, x + w * .34, -w * .34, w * .34, h, h + w * .35, H(col))
        B(x - w * .35, x + w * .35, -w * .36, -w * .33, h + w * .2, h + w * .25, G(pick(('#ff4fa8', '#3ff0e0', '#ffe14a'), int(h) % 3), 1))


@model
def skyA():
    for x, w, h, c in ((-34, 18, 62, '#4a5a86'), (-12, 16, 96, '#3d4a78'), (7, 20, 48, '#5d5c8a'), (27, 13, 78, '#44628e'), (44, 16, 38, '#56507e')):
        tower(x, w, h, c, None, 5.0)
    C((-12, 0, 101), (-12, 0, 124), 1.0, H('#3d4a78'), .2, 6); C((-12, 0, 124), (-12, 0, 126), 1.6, G('#ff3344', 1), seg=6)


@model
def skyB():
    """needle tower with a saucer, among lower blocks"""
    c = H('#56679a')
    C((0, 0, -2), (0, 0, 112), 5.5, c, 2.2, 10)
    C((0, 0, 84), (0, 0, 92), 4, c, 15, 16); C((0, 0, 92), (0, 0, 95), 15, G('#3ff0e0', .8), seg=16); C((0, 0, 95), (0, 0, 101), 15, c, 5, 16)
    C((0, 0, 112), (0, 0, 140), 1.1, c, .2, 6); C((0, 0, 139), (0, 0, 142), 1.6, G('#ff3344', 1), seg=6)
    for x, w, h in ((-32, 18, 40), (-14, 12, 26), (18, 14, 54), (36, 19, 33)): tower(x, w, h, '#4d5282', None, 5.0, False)


# ================================================================ build
def build(name):
    before = set(bpy.data.objects)
    BUILD[name]()
    parts = [x for x in bpy.data.objects if x not in before]
    o = join(name, parts)
    d, s = AO.get(name, (.5, .6))
    if name.startswith('sky'):
        return [o]
    ao(o, d, s, ground=name not in NOGROUND, rays=16)
    if name == 'ptero':
        out = [o]
        for i, hub in enumerate([(sx * .70, sy * .26, .19) for sx in (-1, 1) for sy in (-1, 1)]):
            r = rotor(i, hub); r.parent = o; r.location = hub; out.append(r)
        return out
    return [o]


names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
full = not names
names = names or list(BUILD)
built = {n: build(n) for n in names}
everything = [o for objs in built.values() for o in objs]
for n, objs in built.items():
    co = np.array([v.co for v in objs[0].data.vertices])
    print('BOUNDS', n, co.min(0).round(2).tolist(), co.max(0).round(2).tolist(), sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons), 'tris')
if full:
    export('era-modern.glb', everything)
else:
    for i, n in enumerate(names):
        objs = built[n]; o = objs[0]
        b = [Vector(c) for c in o.bound_box]; lo = Vector([min(c[k] for c in b) for k in range(3)]); hi = Vector([max(c[k] for c in b) for k in range(3)])
        mid, r = (lo + hi) / 2, (hi - lo).length
        d = Vector((1, -.75, .45)) if n in ('brick', 'shops', 'glass', 'cinema', 'lamp', 'stop', 'tree') else Vector((.45, -1, .4))
        preview(objs, f'eras/modern/model_{n}.png', tuple(mid + d.normalized() * r * 1.45), tuple(mid), (800, 700), 50)
