"""Future era (2400) -> assets/era-future.glb.
blender -b --factory-startup --python-exit-code 1 --python blender/era_future.py [-- name ...]
With names given, only those are built and previewed and nothing is exported."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *

TAU = math.tau
rng = np.random.default_rng(2400)

W = hexc('#d3dae8'); W2 = hexc('#9aa6c2'); G = hexc('#2b3150'); M = hexc('#737f9e'); GL = hexc('#236a96'); GL2 = hexc('#4aa3bd')
CY = glow(hexc('#2fe8ff')); MG = glow(hexc('#ff2fbe')); AM = glow(hexc('#ffae1f')); RED = glow(hexc('#ff1a2c')); HOT = glow(hexc('#ffb4b4'))
VI = glow(hexc('#9a5cff'))
ORANGE = hexc('#f08a1e'); CRIMSON = hexc('#d0204e'); LEAF = hexc('#3fbf86'); LEAF2 = hexc('#a6e86c')


# ---------- helpers ----------
def rings(name, R, colour, caps=True, flat=True):
    R = np.asarray(R, float); n, m = R.shape[:2]; F = []
    for i in range(n - 1):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            F.append((a, b, b + m, a + m))
    if caps:
        F.append(tuple(range(m))[::-1]); F.append(tuple(range((n - 1) * m, n * m)))
    return make(name, R.reshape(-1, 3), F, colour, flat)


def lathe(name, rows, colour, seg=12, c=(0, 0), sq=1.0, flat=True, caps=True):
    """rows: (z, rx, ry[, twist, dx, dy]). sq < 1 squares the section."""
    th = (np.arange(seg) + .5) / seg * TAU
    R = []
    for row in rows:
        z, rx, ry = row[:3]; tw, dx, dy = (list(row[3:]) + [0, 0, 0])[:3]
        cs, sn = np.cos(th), np.sin(th)
        x = np.sign(cs) * np.abs(cs) ** sq * rx; y = np.sign(sn) * np.abs(sn) ** sq * ry
        ct, st = math.cos(tw), math.sin(tw)
        R.append(np.stack([c[0] + dx + x * ct - y * st, c[1] + dy + x * st + y * ct, np.full(seg, z)], 1))
    return rings(name, R, colour, caps, flat)


def tube(name, path, rad, colour, seg=8, flat=False, caps=True):
    path = np.asarray(path, float); n = len(path); rad = np.broadcast_to(np.asarray(rad, float), n)
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    ref = np.array([0, 1.0, 0]) if abs(T[0][1]) < .9 else np.array([1.0, 0, 0])
    a = np.cross(ref, T[0]); th = np.arange(seg) / seg * TAU; R = []
    for i in range(n):
        a = a - T[i] * (a @ T[i]); a /= np.linalg.norm(a); b = np.cross(T[i], a)
        R.append(path[i] + rad[i] * (np.cos(th)[:, None] * a + np.sin(th)[:, None] * b))
    return rings(name, R, colour, caps, flat)


def torus(name, c, R, r, colour, plane='xy', seg=24, sub=6, sx=1, sy=1, a0=0, a1=TAU):
    full = a1 - a0 >= TAU - .01; t = np.linspace(a0, a1, seg + 1); c = np.array(c, float)
    u, v = {'xy': ((1, 0, 0), (0, 1, 0)), 'xz': ((1, 0, 0), (0, 0, 1)), 'yz': ((0, 1, 0), (0, 0, 1))}[plane]
    P = c + np.cos(t)[:, None] * np.array(u) * R * sx + np.sin(t)[:, None] * np.array(v) * R * sy
    return tube(name, P, r, colour, sub, caps=not full)


def B(c, half, colour, bevel=0, rot=(0, 0, 0)):
    return box('b', c, half, colour, rot, bevel)


def C(a, b, ra, rb, colour, seg=12):
    return cyl('c', a, b, ra, rb, colour, seg, True)


def quad(pts, colour):
    return make('q', pts, [tuple(range(len(pts)))], colour, True)


def windows(floor_h, base, lit, glass=GL, frame=W, seed=0, p=.34):
    """face colour for a shell: thin floor bands, glass rows with some lit panes"""
    def f(pos, nr):
        z = pos[:, 2]; k = ((z - base) / floor_h); frac = k - np.floor(k)
        h = np.sin(np.floor(k) * 12.9898 + np.round(np.arctan2(nr[:, 1], nr[:, 0]) * 7) * 78.233 + seed * 3.1) * 43758.5453
        h = h - np.floor(h)
        out = np.tile(np.r_[frame, 0.0], (len(pos), 1))    # 4th value is glow
        g = frac > .42
        out[g] = np.r_[glass, 0.0]
        on = g & (h < p)
        out[on] = np.r_[lit[:3], .55]
        return out
    return f


def floors(z0, z1, fh, rad):
    """rows alternating thin band / tall glass; rad(t) -> (rx, ry, twist)"""
    rows = []; n = int(round((z1 - z0) / fh))
    for i in range(n):
        for dz in (0, .42):
            z = z0 + (i + dz) * fh; rx, ry, tw = rad((z - z0) / (z1 - z0))
            rows.append((z, rx, ry, tw))
    rx, ry, tw = rad(1); rows.append((z1, rx, ry, tw))
    return rows


def tree(x, y, z, s, col=LEAF):
    return [C((x, y, z), (x, y, z + .7 * s), .09 * s, .06 * s, G, 5),
            lathe('t', [(z + .45 * s, .15 * s, .15 * s), (z + .8 * s, .6 * s, .6 * s), (z + 1.2 * s, .48 * s, .48 * s), (z + 1.6 * s, .08 * s, .08 * s)], col, 7, (x, y))]


# ---------- hazards (front is -Y) ----------
def barrel():
    """energy cell pair"""
    s, g = [], []
    for cx, h in ((-.43, .95), (.43, .9)):
        s += [lathe('base', [(0, .40, .40), (.14, .41, .41), (.2, .33, .33)], G, 14, (cx, 0)),
              lathe('cap', [(h - .24, .33, .33), (h - .2, .40, .40), (h - .07, .38, .38), (h, .2, .2)], W, 14, (cx, 0))]
        g.append(lathe('core', [(.19, .29, .29), (h - .23, .29, .29)], AM, 14, (cx, 0)))
        for k in range(4):
            a = k * TAU / 4 + TAU / 8
            s.append(C((cx + .33 * math.cos(a), .33 * math.sin(a), .15), (cx + .33 * math.cos(a), .33 * math.sin(a), h - .2), .045, .045, G, 6))
        g += [torus('r', (cx, 0, (h - .04) / 2), .32, .028, glow(hexc('#fff0a0')), seg=18, sub=4),
              lathe('dot', [(h, .1, .1), (h + .025, .07, .07)], CY, 8, (cx, 0))]
    return s, g, dict(dist=.35, strength=.5)


def prickly():
    """security puck robots"""
    s, g = [], []
    for cx, cy, r, z in ((-.42, .02, .43, 0), (.45, -.02, .39, 0)):
        s += [lathe('skirt', [(z + .08, r * .7, r * .7), (z + .14, r, r), (z + .34, r, r), (z + .37, r * .93, r * .93)], G, 16, (cx, cy)),
              lathe('dome', [(z + .42, r * .93, r * .93), (z + .56, r * .88, r * .88), (z + .72, r * .6, r * .6), (z + .8, r * .2, r * .2)], glow(W, .16), 16, (cx, cy), flat=False)]
        g += [lathe('band', [(z + .36, r * .97, r * .97), (z + .43, r * .97, r * .97)], MG, 16, (cx, cy)),
              lathe('pad', [(z + .01, r * .5, r * .5), (z + .09, r * .62, r * .62)], MG, 12, (cx, cy))]
        # eye visor on the front
        g.append(B((cx, cy - r * .86, z + .55), (r * .45, .05, .065), RED, .025))
        g.append(B((cx - r * .18, cy - r * .93, z + .57), (.04, .02, .025), HOT))
        s.append(C((cx, cy, z + .78), (cx, cy, z + .92), .022, .018, G, 6))
        g.append(lathe('tip', [(z + .9, .03, .03), (z + .93, .055, .055), (z + .96, .02, .02)], AM, 8, (cx, cy)))
    return s, g, dict(dist=.3, strength=.5)


def log():
    """low laser barrier across the road"""
    s, g = [], []
    for x in (-3.64, -1.22, 1.22, 3.64):
        end = abs(x) > 2; w = .26 if end else .1; h = .85 if end else .8
        s += [B((x, 0, .08), (w + .0, .42 if end else .3, .08), G, .03), B((x, 0, h / 2), (w * .75, .2 if end else .1, h / 2 - .02), W, .04),
              B((x, 0, h - .03), (w * .9, .24 if end else .13, .045), G, .02)]
        for z in (.24, .48, .72):
            g.append(B((x, -(.21 if end else .11), z), (w * .5, .025, .055), AM))
    for z in (.24, .48, .72):
        g.append(B((0, 0, z), (3.6, .05, .062), RED))
        g.append(B((0, -.056, z), (3.55, .008, .018), HOT))
    for i in range(24):                                  # hazard stripes on the floor strip
        x = -3.45 + i * .3
        g.append(quad([(x, -.3, .012), (x + .15, -.3, .012), (x + .25, -.08, .012), (x + .1, -.08, .012)], glow(hexc('#ffae1f'), .5)))
    return s, g, dict(dist=.3, strength=.45)


def ribs():
    """high laser gate on pylons: duck"""
    s, g = [], []
    for x in (-4.25, 4.25):
        s += [B((x, 0, .14), (.35, .45, .14), G, .05),
              lathe('pyl', [(.2, .32, .36), (1.3, .2, .24), (2.45, .27, .3)], W, 10, (x, 0), .7),
              B((x, 0, 2.52), (.33, .36, .08), G, .03)]
        g += [B((x, -.29, 1.0), (.05, .03, .55), CY), lathe('lamp', [(2.6, .15, .15), (2.72, .12, .12), (2.78, .04, .04)], RED, 10, (x, 0))]
        for z in (1.36, 1.62):
            s.append(B((x * .95, 0, z), (.1, .16, .06), G, .015))
    # laser bars, lowest face exactly 1.3
    for z, h in ((1.355, .055), (1.62, .05)):
        g.append(B((0, 0, z), (4.0, .055, h), RED))
        g.append(B((0, -.061, z), (3.95, .008, h * .3), HOT))
    s += [B((0, 0, 2.17), (4.1, .18, .34), W, .07), B((0, 0, 1.83), (4.05, .14, .035), G), B((0, 0, 2.53), (4.05, .2, .03), G)]
    g.append(B((0, -.19, 2.43), (3.9, .012, .025), CY))
    for x in (-2.3, 0, 2.3):                             # down arrows: duck
        s.append(B((x, -.19, 2.16), (.78, .015, .27), G))
        for off, col in ((.1, AM), (-.11, AM)):
            z = 2.16 + off
            g.append(quad([(x - .5, -.215, z + .08), (x - .28, -.215, z + .08), (x, -.215, z - .02), (x + .28, -.215, z + .08), (x + .5, -.215, z + .08), (x, -.215, z - .11)][::-1], col))
    return s, g, dict(dist=.3, strength=.45, ground=False)


def rotor(name, at):
    parts = [C((0, 0, -.03), (0, 0, .05), .055, .04, G, 8)]
    for k in range(3):
        a = k * TAU / 3; u = np.array([math.cos(a), math.sin(a), 0]); v = np.array([-u[1], u[0], 0])
        parts.append(quad([u * .04 - v * .02, u * .25 - v * .055, u * .25 + v * .055, u * .04 + v * .02], W2))
    o = join(name, parts); o.location = at; return o


def ptero():
    """patrol drone, origin at body centre, faces -Y"""
    s, g = [], []
    sec = lambda y, rx, rz, z=0: [(rx * math.cos(a), y, z + rz * math.sin(a)) for a in np.arange(14) / 14 * TAU]
    hull = lambda p, n: np.where((p[:, 2] < -.04)[:, None], np.r_[G, 0], np.r_[W, 0])
    s.append(rings('hull', [sec(-.58, .1, .07, -.02), sec(-.48, .26, .18), sec(-.2, .36, .25, .01), sec(.15, .32, .22, .02), sec(.44, .18, .13, .04), sec(.6, .05, .04, .05)], hull))
    g.append(B((0, -.515, .02), (.2, .06, .065), RED, .03))
    g.append(B((-.07, -.58, .035), (.04, .01, .022), HOT))
    g.append(torus('eye', (0, -.55, -.11), .055, .022, CY, 'xz', 10, 5))
    s.append(B((0, .2, .27), (.025, .17, .06), CRIMSON, .012))
    g.append(B((0, .3, .33), (.03, .03, .025), AM))
    for sx in (-1, 1):
        s += [B((sx * .42, .02, .02), (.13, .09, .032), G, .012), torus('duct', (sx * .755, 0, .06), .272, .045, CRIMSON, 'xy', 22, 6)]
        g += [torus('ledr', (sx * .755, 0, .007), .272, .022, MG, 'xy', 22, 4), B((sx * .755, -.305, .06), (.05, .02, .022), AM),
              B((sx * .26, -.36, -.05), (.035, .07, .02), MG)]
        s.append(C((sx * .2, .05, -.2), (sx * .28, -.05, -.33), .025, .018, G, 6))
    s.append(C((0, -.1, -.2), (0, -.1, -.3), .09, .06, M, 10))
    g.append(lathe('jet', [(-.33, .05, .05), (-.3, .07, .07)], CY, 8, (0, -.1)))
    return s, g, dict(dist=.25, strength=.45, ground=False, children=[('rotorA', (-.755, 0, .065)), ('rotorB', (.755, 0, .065))])


def saguaro():
    """plasma pillar, 1.6 x 3.3"""
    s, g = [], []
    s += [lathe('base', [(0, .8, .45), (.22, .78, .44), (.42, .52, .36)], G, 16, sq=.7),
          lathe('cup', [(.42, .34, .3), (.62, .42, .36)], W, 16),
          lathe('top', [(2.92, .5, .38), (3.08, .62, .44), (3.22, .42, .32)], W, 16),
          lathe('crown', [(3.22, .26, .22), (3.3, .12, .1)], G, 12)]
    n = 17
    rows = [(.6 + 2.34 * i / (n - 1), .27 + .055 * math.sin(i * 1.55), .25 + .05 * math.sin(i * 1.55)) for i in range(n)]
    g.append(lathe('plasma', rows, glow(hexc('#e02cff'), .85), 14, flat=False))
    for k, col in ((0, glow(hexc('#ffc6ff'))), (math.pi, CY)):
        P = [((.36 + .02 * math.sin(t * 9)) * math.cos(t * 6 + k), (.34) * math.sin(t * 6 + k), .65 + t * 2.25) for t in np.linspace(0, 1, 40)]
        g.append(tube('arc', P, .03, col, 4))
    for sx in (-1, 1):
        P = [(sx * x, 0, z) for x, z in ((.6, .3), (.73, .9), (.76, 1.75), (.72, 2.6), (.52, 3.05))]
        s.append(tube('prong', P, [.1, .085, .07, .085, .1], W, 8))
        g.append(B((sx * .77, -.06, 1.75), (.035, .045, .4), AM, .012))
    for x in (-.45, 0, .45):
        g.append(B((x, -.44, .17), (.13, .02, .05), AM))
    return s, g, dict(dist=.4, strength=.5)


def cube(c, hx, hy, hz, body, s, g, light):
    x, y, z = c
    s.append(B(c, (hx - .07, hy - .07, hz - .07), body, .04))
    for a in (-1, 1):
        for b in (-1, 1):
            s += [B((x + a * (hx - .08), y + b * (hy - .08), z), (.08, .08, hz), W, .025),
                  B((x, y + a * (hy - .08), z + b * (hz - .08)), (hx - .16, .075, .075), W, .02),
                  B((x + a * (hx - .08), y, z + b * (hz - .08)), (.075, hy - .16, .075), W, .02)]
    for ysign in (-1,):                                  # front face: ribs and a lit label
        fy = y + ysign * (hy - .06)
        for dz in (-.45, .45):
            s.append(B((x, fy, z + dz * hz), (hx - .2, .03, hz * .09), G, .012))
        s.append(B((x, fy - .015, z), (hx * .42, .03, hz * .24), G, .015))
        g.append(B((x, fy - .05, z), (hx * .34, .008, hz * .05), light))
        for dx in (-1, 1):
            g.append(quad([(x + dx * hx * .6, fy - .03, z - hz * .2), (x + dx * hx * .48, fy - .03, z), (x + dx * hx * .6, fy - .03, z + hz * .2), (x + dx * hx * .72, fy - .03, z)], light))
    for a in (-1, 1):
        g.append(B((x + a * (hx + .002), y, z), (.008, hy * .6, hz * .06), light))


def boulder():
    """cargo cubes, 2.1 x 2.6 x 2.0"""
    s, g = [], []
    cube((0, 0, 1.0), 1.05, 1.0, .82, glow(ORANGE, .22), s, g, CY)
    cube((-.18, .05, 2.21), .62, .6, .39, glow(hexc('#1f9fb8'), .25), s, g, AM)
    for a in (-1, 1):
        for b in (-1, 1):
            s.append(C((a * .72, b * .68, 0), (a * .72, b * .68, .2), .28, .2, G, 10))
        g.append(B((a * .72, -.96, .12), (.14, .02, .035), MG))
    return s, g, dict(dist=.5, strength=.5)


def wagon():
    """hover transport, 2.0 x 2.7 x 3.4, nose toward -Y"""
    s, g = [], []

    def sec(y, hw, z0, z1, tw):
        return [(-hw * .8, y, z0), (hw * .8, y, z0), (hw, y, z0 + .28), (hw, y, z0 + (z1 - z0) * .62), (tw, y, z1), (-tw, y, z1), (-hw, y, z0 + (z1 - z0) * .62), (-hw, y, z0 + .28)]
    body = lambda p, n: np.where((p[:, 2] < .72)[:, None], np.r_[G, 0], np.r_[CRIMSON, 0])
    s.append(rings('hull', [sec(-1.7, .55, .52, 1.0, .4), sec(-1.45, .9, .4, 1.34, .66), sec(-.8, 1.0, .38, 1.5, .78), sec(1.55, 1.0, .38, 1.55, .8), sec(1.7, .85, .5, 1.4, .66)], body))
    # cabin glass and cargo pod
    s.append(rings('glass', [sec(-.95, .8, 1.42, 1.6, .7), sec(-.55, .84, 1.42, 2.25, .6), sec(.05, .84, 1.42, 2.3, .6)], GL2))
    s.append(rings('pod', [sec(.05, .9, 1.45, 2.45, .66), sec(.2, .94, 1.45, 2.56, .7), sec(1.55, .94, 1.45, 2.56, .7), sec(1.68, .86, 1.55, 2.4, .6)], W))
    s += [B((0, -.3, 2.36), (.66, .3, .06), W, .025)]
    for x, col in ((-.34, RED), (0, AM), (.34, RED)):
        g.append(B((x, -.3, 2.56), (.14, .1, .13), col, .04))
    for sx in (-1, 1):
        g += [B((sx * .55, -1.69, .82), (.17, .04, .06), glow(hexc('#fff6c0')), .02), B((sx * 1.005, .1, .9), (.012, 1.35, .04), CY),
              B((sx * .945, .9, 2.02), (.012, .6, .2), MG), B((sx * .72, -1.6, 1.08), (.07, .04, .12), AM, .02)]
        for y in (-1.05, 1.1):
            s.append(lathe('pad', [(.12, .26, .34), (.3, .34, .44), (.46, .3, .38)], G, 12, (sx * .68, y)))
            g.append(lathe('jet', [(.03, .18, .24), (.12, .24, .31)], CY, 12, (sx * .68, y)))
    s.append(B((0, -1.71, .66), (.4, .03, .1), G, .015))
    for dz in (-.04, .04):
        g.append(B((0, -1.745, .66 + dz), (.3, .008, .016), CY))
    return s, g, dict(dist=.5, strength=.5)


def slab():
    """runnable platform: ramp over y 0..6 to z 2.1, flat to y 26"""
    s, g = [], []
    top = hexc('#c3ccdf')
    Y = [0, 2, 4, 6] + list(np.arange(9.33, 26.1, 3.333))
    H = [max(.03, 2.1 * min(y / 6, 1)) for y in Y]

    def strip(x0, x1, z0, z1, colour, lists):
        """solid running along the ledge; z0, z1 are functions of the top height"""
        lists.append(rings('st', [[(x0, y, z0(h)), (x1, y, z0(h)), (x1, y, z1(h)), (x0, y, z1(h))] for y, h in zip(Y, H)], colour))
    strip(-1.0, 1.0, lambda h: h - min(h * .5, .34), lambda h: h - .012, W2, s)        # deck
    strip(-.62, .62, lambda h: h - .01, lambda h: h, top, s)
    for x in (-.81, .81):
        strip(x - .19, x + .19, lambda h: h - .03, lambda h: h - .002, W, s)
    for sx in (-1, 1):
        strip(sx * .985 - .065, sx * .985 + .065, lambda h: h - min(h * .5, .13), lambda h: h + .006, AM, g)
        strip(sx * 1.01 - .025, sx * 1.01 + .025, lambda h: h - min(h * .8, .3), lambda h: h - min(h * .6, .24), CY, g)
    strip(-.72, .72, lambda h: 0, lambda h: max(.01, h - .3), G, s)                     # solid keel to the ground
    for y in (6.6, 10.4, 14.2, 18, 21.8, 25.4):
        for sx in (-1, 1):
            s.append(B((sx * .84, y, .9), (.14, .26, .9), W, .05))
            g.append(B((sx * .99, y, .9), (.012, .09, .62), MG))
    for y in (8.5, 12.3, 16.1, 19.9, 23.6):
        for sx in (-1, 1):
            for z in (.4, .78, 1.16):
                g.append(B((sx * .725, y, z), (.012, 1.2, .055), glow(hexc('#2fb8ff'), .8)))
    for y0 in (1.3, 3.0, 4.7):                                                          # arrows up the ramp
        z = lambda y: 2.1 * y / 6 + .016
        for x0 in (-1, 1):
            g.append(quad([(0, y0, z(y0)), (x0 * .55, y0 - .55, z(y0 - .55)), (x0 * .55, y0 - .92, z(y0 - .92)), (0, y0 - .37, z(y0 - .37))], glow(hexc('#ff8a12'), .55)))
    for y in np.arange(8, 25, 3.4):
        g.append(B((0, y, 2.104), (.6, .08, .004), glow(hexc('#2fe8ff'), .7)))
    g.append(B((0, 26.0, 1.95), (.95, .02, .09), MG))
    return s, g, dict(dist=.4, strength=.35)


# ---------- scenery (buildings face +X) ----------
def towerA():
    """tapered white tower with cyan seams"""
    def rad(t):
        r = 3.9 - 1.3 * t + .35 * math.sin(t * math.pi); return r, r, 0
    s = [lathe('plinth', [(-.5, 4.5, 4.5), (1.6, 4.4, 4.4), (2.4, 3.8, 3.8)], W, 16, sq=.75),
         lathe('shell', floors(2.4, 33, 1.7, rad), windows(1.7, 2.4, AM, seed=1), 16, sq=.75),
         lathe('crown', [(33, 2.9, 2.9), (34, 3.0, 3.0), (35.2, 1.8, 1.8)], W, 16, sq=.75),
         C((0, 0, 35), (0, 0, 42), .28, .06, W, 6)]
    g = [lathe('lobby', [(.3, 4.53, 4.53), (1.25, 4.5, 4.5)], glow(hexc('#7fd8ee'), .35), 16, sq=.75, caps=False),
         lathe('halo', [(33.9, 3.1, 3.1), (34.3, 3.1, 3.1)], CY, 16, sq=.75),
         lathe('tip', [(41.8, .2, .2), (42.4, .3, .3), (42.9, .05, .05)], MG, 8)]
    for a in (0, math.pi / 2, math.pi, -math.pi / 2):
        P = []
        for t in np.linspace(0, 1, 8):
            r = rad(t)[0] + .03; P.append((r * math.cos(a), r * math.sin(a), 2.4 + 30.6 * t))
        g.append(tube('seam', P, .13, CY, 4))
    return s, g, dict(dist=1.5, strength=.3, ground=True)


def towerB():
    """twisting glass tower with magenta ribbons"""
    def rad(t):
        r = 3.1 + .7 * math.sin(t * math.pi * 1.1) - .9 * t; return r, r * .82, t * 1.5
    s = [lathe('plinth', [(-.5, 3.9, 3.5), (1.3, 3.8, 3.4), (1.8, 3.0, 2.6)], G, 14),
         lathe('shell', floors(1.8, 27, 1.5, rad), windows(1.5, 1.8, CY, glass=hexc('#34487e'), frame=W, seed=2, p=.28), 14, sq=.85),
         lathe('crown', [(27, 2.3, 1.9, 1.5), (28.5, 1.7, 1.3, 1.65), (30.5, .25, .2, 1.8)], W, 14, sq=.85)]
    g = []
    for k in (0, math.pi):
        P = []
        for t in np.linspace(0, 1, 20):
            rx, ry, tw = rad(t); a = k + tw; P.append(((rx + .05) * math.cos(k) * math.cos(tw) - (ry + .05) * math.sin(k) * math.sin(tw),
                                                     (rx + .05) * math.cos(k) * math.sin(tw) + (ry + .05) * math.sin(k) * math.cos(tw), 1.8 + 25.2 * t))
        g.append(tube('rib', P, .2, MG, 4))
    g.append(torus('ring', (0, 0, 24), 3.5, .14, MG, 'xy', 24, 4))
    return s, g, dict(dist=1.5, strength=.3)


def midrise():
    """terraced block with balconies and roof garden, front +X"""
    s, g = [], []
    tiers = ((-.5, 4.4, 3.2, 5.6, 0), (4.4, 8.0, 2.6, 4.6, -.6), (8.0, 11.0, 2.0, 3.4, -1.2))
    for i, (z0, z1, hx, hy, dx) in enumerate(tiers):
        rows = [(z, hx, hy, 0, dx, 0) for z in sorted(set([z0, z1 - .45] + [v for v in np.arange(max(z0, 0), z1 - .45, 1.2)] + [v + .36 for v in np.arange(max(z0, 0), z1 - .8, 1.2)]))]
        s.append(lathe('body', rows, windows(1.2, max(z0, 0), AM if i != 1 else CY, seed=3 + i, p=.4), 20, sq=.35))
        s.append(lathe('slab', [(z1 - .45, hx + .28, hy + .28, 0, dx, 0), (z1, hx + .28, hy + .28, 0, dx, 0)], W, 20, sq=.35))
        g.append(lathe('lip', [(z1 - .34, hx + .31, hy + .31, 0, dx, 0), (z1 - .2, hx + .31, hy + .31, 0, dx, 0)], (CY, MG, AM)[i], 20, sq=.35, caps=False))
    for y in (-4.2, -1.4, 1.4, 4.2):
        s += tree(2.7, y, 4.4, .9, LEAF if y % 2 > 1 else LEAF2)
    for y in (-2.2, 0, 2.2):
        s += tree(1.5, y, 8, 1.1, LEAF2 if y == 0 else LEAF)
    s += tree(-1.6, .8, 11, 1.5) + tree(-.8, -1.4, 11, 1.1, LEAF2)
    g.append(B((3.23, 0, 1.25), (.04, 1.1, 1.25), glow(hexc('#7fd8ee'), .4)))
    s.append(B((3.5, 0, 2.7), (.5, 1.6, .1), W, .04))
    g.append(B((3.98, 0, 2.7), (.03, 1.5, .06), MG))
    return s, g, dict(dist=1.0, strength=.4)


def garden():
    """floating garden held by a light beam"""
    s, g = [], []
    s += [lathe('pad', [(-.3, 1.6, 1.6), (.3, 1.5, 1.5), (.55, .8, .8)], W, 14),
          lathe('bowl', [(4.4, .5, .5), (5.2, 1.9, 1.9), (6.0, 2.9, 2.9), (6.5, 3.0, 3.0)], W, 16),
          lathe('soil', [(6.5, 2.75, 2.75), (6.75, 2.6, 2.6)], LEAF, 16)]
    g += [lathe('beam', [(.55, .42, .42), (2.6, .14, .14), (4.4, .34, .34)], glow(hexc('#8ff4ff'), .9), 10, caps=False),
          torus('r1', (0, 0, 1.7), .95, .06, CY, 'xy', 18, 4), torus('r2', (0, 0, 3.1), .75, .06, CY, 'xy', 18, 4),
          torus('r3', (0, 0, 6.05), 2.99, .09, MG, 'xy', 28, 4), lathe('under', [(4.36, .3, .3), (4.42, .5, .5)], CY, 10),
          torus('r4', (0, 0, .34), 1.45, .06, CY, 'xy', 20, 4)]
    for x, y, sc, col in ((0, 0, 1.9, LEAF), (1.6, .6, 1.2, LEAF2), (-1.4, 1.1, 1.3, LEAF), (-.8, -1.6, 1.1, LEAF2), (1.1, -1.5, .9, LEAF)):
        s += tree(x, y, 6.6, sc, col)
    for k in range(5):
        a = k * TAU / 5 + .4; x, y = 2.55 * math.cos(a), 2.55 * math.sin(a)
        s.append(tube('vine', [(x, y, 6.6), (x * 1.18, y * 1.18, 6.2), (x * 1.17, y * 1.17, 5.0 - (k % 2) * .5)], [.16, .12, .03], LEAF, 5))
    return s, g, dict(dist=1.0, strength=.45)


def pylon():
    """energy pylon"""
    s = [lathe('base', [(-.5, 1.4, 1.4), (.5, 1.3, 1.3), (1.1, .7, .7)], G, 10),
         lathe('mast', [(1.0, .55, .55), (7, .3, .3), (13, .2, .2), (14, .3, .3)], W, 8)]
    g = [lathe('orb', [(14.0, .3, .3), (14.5, .85, .85), (15.1, .85, .85), (15.6, .3, .3)], CY, 10, flat=False)]
    for k in range(3):
        a = k * TAU / 3 + .3; c, si = math.cos(a), math.sin(a)
        s.append(tube('fin', [(1.5 * c, 1.5 * si, .2), (.75 * c, .75 * si, 3.5), (.42 * c, .42 * si, 6)], [.18, .13, .08], W, 5))
        s.append(tube('claw', [(.25 * c, .25 * si, 13.4), (1.25 * c, 1.25 * si, 14.6), (.7 * c, .7 * si, 16.2)], [.15, .11, .03], W, 5))
    for z, r in ((8, 1.0), (10, .85), (12, .7)):
        g.append(torus('ring', (0, 0, z), r, .09, AM, 'xy', 18, 5))
    return s, g, dict(dist=.8, strength=.35)


def billboard():
    """holographic sign, faces +X"""
    s, g = [], []
    for y in (-1.9, 1.9):
        s += [C((0, y, -.5), (0, y, 3.2), .17, .12, W, 8), B((0, y, .1), (.35, .35, .2), G, .04)]
    s += [B((0, 0, 5.4), (.14, 2.75, 2.25), G, .05), B((0, 0, 7.72), (.2, 2.8, .08), W, .02), B((0, 0, 3.08), (.2, 2.8, .08), W, .02)]
    q = lambda pts, col: g.append(quad([(.16 + d, y, z) for y, z, d in pts], col))
    q([(-2.55, 3.35, 0), (2.55, 3.35, 0), (2.55, 7.45, 0), (-2.55, 7.45, 0)], glow(hexc('#2a1470'), .75))
    # an original picture: a ringed planet rising over bars
    disc = lambda cy, cz, r, col, d, n=20: q([(cy + r * math.cos(a), cz + r * math.sin(a), d) for a in np.arange(n) / n * TAU], col)
    disc(.75, 5.75, 1.15, glow(hexc('#ff9a3c'), .9), .01)
    disc(.45, 6.0, .55, glow(hexc('#ffe27a'), .9), .02)
    g.append(torus('orbit', (.2, .75, 5.75), 1.7, .055, CY, 'yz', 30, 4, sy=.32))
    for i, w in enumerate((1.7, 1.25, 1.5, .8)):
        q([(-2.25, 6.75 - i * .45, .012), (-2.25 + w, 6.75 - i * .45, .012), (-2.25 + w, 6.98 - i * .45, .012), (-2.25, 6.98 - i * .45, .012)], (CY, MG, CY, MG)[i])
    for i in range(12):
        y = -2.3 + i * .4; h = .3 + .75 * abs(math.sin(i * 1.7))
        q([(y, 3.5, .03), (y + .25, 3.5, .03), (y + .25, 3.5 + h, .03), (y, 3.5 + h, .03)], glow(hexc('#ff4fd0') if i % 3 else hexc('#48f0ff'), .85))
    return s, g, dict(dist=.5, strength=.3)


def pod():
    """parked hover pod on a lit landing pad"""
    s = [lathe('pad', [(-.3, 1.75, 1.75), (.18, 1.7, 1.7), (.24, 1.5, 1.5)], M, 16),
         lathe('hull', [(.65, .5, .75), (.85, .95, 1.45), (1.2, 1.02, 1.55), (1.45, .85, 1.35)], W, 16, flat=False),
         lathe('glass', [(1.45, .7, .95, 0, 0, -.15), (1.8, .5, .7, 0, 0, -.2), (2.0, .18, .25, 0, 0, -.2)], GL2, 14, flat=False)]
    g = [torus('padring', (0, 0, .25), 1.55, .06, AM, 'xy', 24, 4), lathe('jet', [(.45, .3, .45), (.66, .45, .65)], CY, 12),
         lathe('belt', [(1.1, 1.04, 1.57), (1.19, 1.04, 1.57)], MG, 16, caps=False)]
    for sx in (-1, 1):
        s.append(B((sx * 1.05, .9, 1.25), (.3, .42, .05), CRIMSON, .02, (0, -sx * .35, sx * .35)))
    return s, g, dict(dist=.6, strength=.45)


def lamp():
    """curved street light, arm reaches to +X"""
    P = [(0, 0, -.2), (0, 0, 2.8), (.12, 0, 3.7), (.5, 0, 4.25), (1.1, 0, 4.4)]
    s = [tube('post', P, [.13, .085, .075, .065, .06], W, 8), lathe('foot', [(-.3, .34, .34), (.25, .3, .3), (.45, .14, .14)], G, 10),
         B((1.3, 0, 4.42), (.42, .18, .07), W, .035)]
    g = [B((1.33, 0, 4.335), (.32, .13, .022), glow(hexc('#ffd27a'))), C((0, 0, 1.0), (0, 0, 1.22), .135, .135, CY, 8), C((0, 0, 2.3), (0, 0, 2.4), .11, .11, CY, 8)]
    return s, g, dict(dist=.4, strength=.4)


def planter():
    """sculpted planter with small trees"""
    s = [lathe('tub', [(-.3, .75, 1.35), (.45, .9, 1.55), (.62, .88, 1.52)], W, 14, sq=.6),
         lathe('soil', [(.62, .72, 1.34), (.72, .66, 1.28)], LEAF, 14, sq=.6)]
    s += tree(0, -.6, .7, 1.25, LEAF2) + tree(.05, .55, .7, 1.6, LEAF)
    g = [lathe('lip', [(.3, .89, 1.54), (.39, .9, 1.55)], CY, 14, sq=.6, caps=False)]
    return s, g, dict(dist=.6, strength=.5)


def arch():
    """light arch over the road: opening 12 wide, 8 high"""
    s, g = [], []
    def curve(rx, rz, y, n=28):
        return [(rx * np.sign(math.cos(a)) * abs(math.cos(a)) ** .7, y, rz * abs(math.sin(a)) ** .7) for a in np.linspace(0, math.pi, n)]
    for y in (-1.3, 1.3):
        s.append(tube('rib', curve(7.0, 9.1, y), .5, W, 8))
        g.append(tube('in', curve(6.42, 8.5, y), .1, CY if y < 0 else MG, 6))
        g.append(tube('out', curve(7.52, 9.66, y), .07, MG if y < 0 else CY, 4))
    P, Q = curve(7.0, 9.1, -1.3, 13), curve(7.0, 9.1, 1.3, 13)
    for i in range(1, 12):
        s.append(C(P[i], Q[i], .14, .14, G, 6))
    for x in (-7.05, 7.05):
        s.append(lathe('foot', [(-.5, 1.05, 2.2), (.7, .95, 2.0), (1.5, .6, 1.6)], G, 12, (x, 0), .6))
        g.append(lathe('footl', [(.55, 1.0, 2.07), (.75, .96, 2.02)], AM, 12, (x, 0), .6, caps=False))
    s.append(B((0, 0, 9.35), (2.3, .5, .55), W, .2))
    for x in (-1.3, 0, 1.3):
        g.append(B((x, -.52, 9.35), (.45, .03, .2), AM, .02))
    return s, g, dict(dist=.8, strength=.35, ground=False)


def twin():
    """two slim towers joined by sky bridges"""
    s, g = [], []
    for x, h, r in ((-7, 34, 2.6), (7, 26, 2.3)):
        rad = lambda t, r=r: (r * (1 - .25 * t), r * (1 - .25 * t), 0)
        s += [lathe('sh', floors(-.5, h, 2.2, rad), windows(2.2, -.5, AM if x < 0 else CY, seed=int(h), p=.3), 12, (x, 0)),
              lathe('cr', [(h, r * .85, r * .85), (h + 1.5, r * .9, r * .9), (h + 3.5, .3, .3)], W, 12, (x, 0))]
        g += [lathe('halo', [(h + .2, r * .92, r * .92), (h + .7, r * .92, r * .92)], MG, 12, (x, 0)),
              tube('seam', [(x, -r - .02, 0), (x, -r * .75 - .02, h)], .16, CY, 4)]
    for z, col in ((11, CY), (21, MG)):
        s += [B((0, 0, z), (5.4, 1.0, .5), W, .2), B((0, 0, z + .75), (5.2, .75, .3), GL)]
        g.append(B((0, -1.02, z - .1), (5.2, .03, .12), col))
    return s, g, dict(dist=1.5, strength=.3)


def ring():
    """the great ring, front -Y"""
    s = [torus('main', (0, 0, 33), 30, 2.3, W, 'xz', 56, 8)]
    g = [torus('lit', (0, -2.0, 33), 30, .55, CY, 'xz', 56, 4), torus('in', (0, -1.0, 33), 26, .35, MG, 'xz', 56, 4)]
    for k in range(5):
        a = k * TAU / 5 + math.pi / 2
        p = lambda r: (r * math.cos(a), 0, 33 + r * math.sin(a))
        s.append(B(p(30), (2.6, 2.7, 2.6), W2, .5, (0, -a, 0)))
        g.append(B((p(30)[0], -2.75, p(30)[2]), (.9, .1, .9), AM, 0, (0, -a, 0)))
    for x in (-16, 16):
        s.append(lathe('leg', [(-2, 5, 4), (8, 2.6, 2.4), (9.5, 3.2, 3)], W2, 10, (x, 0)))
        g.append(lathe('legl', [(5, 3.6, 3.2), (5.8, 3.4, 3.05)], CY, 10, (x, 0), caps=False))
    for k, (r, col) in enumerate(((35, AM), (22.5, CY))):                       # broken outer and inner arcs
        for j in range(3):
            a0 = j * TAU / 3 + k * 1.1 + .25
            g.append(torus('arc', (0, 0, 33), r, .3, col, 'xz', 14, 4, a0=a0, a1=a0 + 1.25))
    return s, g, dict(dist=3, strength=.2, ground=False)


def spire():
    """needle cluster for the far skyline"""
    s, g = [], []
    for x, y, h, r, col in ((0, 0, 70, 5, CY), (-7.5, 2, 44, 3.5, MG), (8, -1, 52, 3.8, AM), (14, 3, 28, 3, CY), (-13, -2, 24, 2.8, AM)):
        rad = lambda t, r=r: (r * (1 - .7 * t ** 1.6), r * (1 - .7 * t ** 1.6), 0)
        s += [lathe('n', floors(-1, h, max(3.2, h / 14), rad), windows(max(3.2, h / 14), -1, col, seed=int(h), p=.35), 10, (x, y)),
              C((x, y, h), (x, y, h + h * .14), r * .2, .05, W, 6)]
        g.append(lathe('band', [(h - .8, r * .36, r * .36), (h, r * .36, r * .36)], col, 10, (x, y)))
    return s, g, dict(dist=2, strength=.2)


def flyer():
    """small traffic craft, nose +Y (flies away) - instanced by extra()"""
    s = [rings('h', [[(-w, y, z0), (w, y, z0), (w * .6, y, z1), (-w * .6, y, z1)] for y, w, z0, z1 in ((-1.3, .55, -.2, .2), (-.3, .85, -.3, .35), (.6, .65, -.25, .35), (1.4, .12, -.08, .08))], W)]
    g = [B((0, -1.32, 0), (.45, .03, .12), MG), B((0, .2, -.31), (.5, .8, .02), CY), B((0, .55, .33), (.32, .22, .05), AM)]
    return s, g, dict(dist=.3, strength=.3, ground=False)


HAZARDS = [barrel, prickly, log, ribs, ptero, saguaro, boulder, wagon, slab]
SCENERY = [towerA, towerB, midrise, garden, pylon, billboard, pod, lamp, planter, arch, twin, ring, spire, flyer]


def build(fn):
    s, g, opt = fn(); kids = opt.pop('children', [])
    ao(s, **opt)
    o = join(fn.__name__, s + g)
    out = [o]
    for name, at in kids:
        r = rotor(name, at); r.parent = o; out.append(r)
    return out


only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
todo = [f for f in HAZARDS + SCENERY if not only or f.__name__ in only]
built = {f.__name__: build(f) for f in todo}
objs = [o for l in built.values() for o in l]
if not only:
    export('era-future.glb', objs)
else:
    for o in objs:
        if o.type == 'MESH': print('ASSET', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), [round(v, 2) for v in o.dimensions])


def sheet(names, file, spots, cam, look, lens=45):
    have = [n for n in names if n in built]
    if not have: return
    for n in have:
        built[n][0].location = spots[n]
    preview([o for n in have for o in built[n]], file, cam, look, (1600, 900), lens)


if only:
    for i, n in enumerate(built):
        built[n][0].location = ((i - (len(built) - 1) / 2) * 5, 0, 0)
    w = max(5, len(built) * 5)
    preview(objs, 'eras/future/pick.png', (w * .35, -w * 1.3, w * .5 + 3), (0, 0, 2), (1400, 900), 45)
