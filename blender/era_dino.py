"""Era "dino" (66 million BC) -> assets/era-dino.glb.
  blender -b --factory-startup --python-exit-code 1 --python blender/era_dino.py                build everything and export
  ... -- name ...                                                                              build, cache (shots/dino/cache) and preview those
  ... -- pack                                                                                  export the cached models
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from mathutils import Matrix

TAU = math.tau
CACHE = os.path.join(ROOT, 'shots', 'dino', 'cache')
rng = np.random.default_rng(11)
V = lambda *a: np.array(a, float)
unit = lambda a: a / (np.linalg.norm(a) + 1e-12)
H = hexc


# ================================================================ mesh helpers
def rings(name, R, cols, caps=True, flat=False, wrap=True):
    """R: (rows, seg, 3) rings joined into a skin. cols may carry a 4th glow value."""
    R = np.asarray(R, float); n, m = R.shape[:2]; F = []
    for i in range(n - 1):
        for j in range(m if wrap else m - 1):
            a, b = i * m + j, i * m + (j + 1) % m
            F.append((a, b, b + m, a + m))
    if caps:
        F.append(tuple(range(m))[::-1]); F.append(tuple(range((n - 1) * m, n * m)))
    o = make(name, R.reshape(-1, 3), F, (1, 1, 1))
    cols = np.asarray(cols, float); k = cols.shape[-1]
    c = np.broadcast_to(cols, (n, m, k)).reshape(-1, k)
    vi = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', vi)
    paint(o, lambda p, nr: c[vi], False)
    if flat: o.data.polygons.foreach_set('use_smooth', [False] * len(o.data.polygons))
    return o


def frames(path):
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    ref = V(0, 1, 0) if abs(T[0][1]) < .9 else V(1, 0, 0)
    a = unit(np.cross(ref, T[0])); A, B = [], []
    for t in T:
        a = unit(a - t * (a @ t)); A.append(a); B.append(np.cross(t, a))
    return np.array(A), np.array(B)


def tube(name, path, rad, colour, seg=8, flat=False, caps=True):
    """colour: (3,) or fn(pos (n,seg,3), k 0..1 (n,seg)) -> (n,seg,c)"""
    path = np.asarray(path, float); n = len(path); A, B = frames(path)
    th = np.arange(seg) / seg * TAU
    R = np.array([path[i] + rad[i] * (np.cos(th)[:, None] * A[i] + np.sin(th)[:, None] * B[i]) for i in range(n)])
    c = colour(R, np.linspace(0, 1, n)[:, None] * np.ones(seg)) if callable(colour) else colour
    return rings(name, R, c, flat=flat, caps=caps)


def bez(pts, n):
    """smooth curve through control points (Catmull-Rom)"""
    P = np.array(pts, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for t in np.linspace(0, len(P) - 3, n):
        i = min(int(t), len(P) - 4); u = t - i; a, b, c, d = P[i:i + 4]
        out.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out)


def ball(name, c, r, colour, seg=12, row=8, rot=None):
    r = np.broadcast_to(np.asarray(r, float), 3)
    ph = np.linspace(.08, math.pi - .08, row); th = np.arange(seg) / seg * TAU
    P = np.stack([np.sin(ph)[:, None] * np.cos(th), np.sin(ph)[:, None] * np.sin(th), -np.cos(ph)[:, None] * np.ones(seg)], -1)
    R = P * r
    if rot is not None: R = R @ np.asarray(rot).T
    R = R + np.asarray(c, float)
    return rings(name, R, colour(P, R) if callable(colour) else colour)


def cone(name, p, n, l, w, c0, c1, seg=5, bend=0):
    """pointed spike from p along n, dark base to bright tip"""
    n = unit(np.asarray(n, float)); p = np.asarray(p, float)
    a = unit(np.cross(n, V(.31, .57, .76))); b = np.cross(n, a); th = np.arange(seg) / seg * TAU
    R = [p + n * l * k + V(0, 0, bend * k * k) + w * r * (np.cos(th)[:, None] * a + np.sin(th)[:, None] * b) for k, r in ((0, 1), (.55, .62), (1, .03))]
    return rings(name, R, np.array([[c0] * seg, [mix(c0, c1, .5)] * seg, [c1] * seg]), caps=False)


def rock(name, c, r, colour, seed=0, cuts=10, sub=3, rough=.14, flat=True):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    g = np.random.default_rng(seed); P = np.array([v.co for v in bm.verts])
    for _ in range(cuts):
        d = unit(g.normal(size=3)); lim = g.uniform(.68, .92)
        P -= np.maximum(P @ d - lim, 0)[:, None] * d
    P *= (1 + rough * noise(P, 2.1, seed))[:, None]
    P = P * np.asarray(r) + np.asarray(c)
    bm.verts.index_update(); F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    return make(name, P, F, colour, flat)


def mossy(base, dark, moss=('#4f8f1c', '#b9d830'), line=.45, seed=2, nf=2.2):
    """colour fn: stone or bark with moss lying on whatever faces up"""
    def f(p, n):
        c = mix(H(base), H(dark), smooth(-.25, .5, noise(p, nf, seed)))
        m = mix(H(moss[0]), H(moss[1]), smooth(-.4, .6, noise(p, nf * 2.3, seed + 3)))
        return mix(c, m, smooth(line - .12, line + .12, n[:, 2] + .45 * noise(p, nf * 1.3, seed + 7)))
    return f


def frond(base, yaw, up, length, width, droop, c0, c1, n=8, jag=.45, fold=.18, name='fr'):
    """a feathery or broad leaf: midrib arching out from base, folded in a shallow V.
    jag < 1 cuts the edge into leaflets."""
    base = np.asarray(base, float); d = V(math.cos(yaw), math.sin(yaw), 0); s = V(-d[1], d[0], 0)
    R, C = [], []; pos = base.copy(); N = n * 2 if jag < 1 else n
    for i in range(N + 1):
        k = i / N; a = up - droop * k ** 1.3
        step = d * math.cos(a) + V(0, 0, math.sin(a))
        if i: pos = pos + step * length / N
        w = width * math.sin(min(.12 + k * .88, .995) * math.pi) ** .7 * (1 if i % 2 == 0 or jag >= 1 else jag)
        lift = V(0, 0, fold * w)
        tipw = step * (width * .35 if jag < 1 and i % 2 == 0 and i < N else 0)
        R.append([pos + s * w + lift + tipw, pos, pos - s * w + lift + tipw])
        c = mix(H(c0), H(c1), smooth(.1, 1, k))
        C.append([mix(c, (1, 1, .5), .08), c * .62, mix(c, (1, 1, .5), .08)])
    return rings(name, R, np.array(C), caps=False, wrap=False)


def shine(o, amount):
    """make a finished piece glow a little (alpha is stored as 1 - glow)"""
    at = o.data.color_attributes['Col']; c = np.empty(len(at.data) * 4, np.float32); at.data.foreach_get('color', c)
    c[3::4] = 1 - amount; at.data.foreach_set('color', c); return o


def vine(path, r, seed, leaves=6, lc=('#3f8a20', '#a6d63a'), size=.16, flower=None):
    g = np.random.default_rng(seed); P = bez(path, max(5, len(path) * 2))
    out = [tube('vine', P, [r] * len(P), H('#4c5a1e'), 4, caps=False)]
    for i in range(leaves):
        p = P[int((i + .5) / leaves * (len(P) - 1))]
        out.append(frond(p, g.uniform(0, TAU), g.uniform(-.5, .4), size * g.uniform(.8, 1.3), size * .45, .8, *lc, n=3, jag=1))
    if flower:
        p = P[-1]
        for i in range(5):
            out.append(shine(frond(p, i / 5 * TAU, .15, size, size * .42, .3, flower, '#fff3b0', n=2, jag=1), .3))
    return out


def shelf(p, out_dir, r, seed=0):
    """orange bracket fungus sticking out of bark"""
    d = unit(np.asarray(out_dir, float)); s = unit(np.cross(V(0, 0, 1), d)); p = np.asarray(p, float)
    a = np.linspace(-math.pi / 2, math.pi / 2, 7)
    R = []
    for k, z, dz in ((0.02, .34, 0), (.55, .28, 0), (.92, .12, 0), (1.0, 0, 0), (.8, -.08, 0), (.05, -.22, 0)):
        R.append([p + d * math.cos(t) * r * k + s * math.sin(t) * r * 1.25 * max(k, .2) + V(0, 0, z * r) for t in a])
    cols = [H('#c4440c'), H('#ff7a12'), H('#ffae1f'), H('#fff0b8'), H('#ffd27a'), H('#d98a30')]
    return rings('shelf', R, np.array([[c] * 7 for c in cols]), caps=False, wrap=False)


BARK = lambda p, n: mix(H('#6e4a2c'), H('#3d2718'), smooth(-.3, .4, noise(p * V(1, 1, .25), 5, 5)))


# ================================================================ hazards  (Blender: -Y faces the runner)
def barrel():
    """two sawn mossy stumps: pale ringed tops and orange fungus"""
    out = []
    for cx, cy, r, h, seed in ((-.36, .02, .42, .9, 1), (.45, -.06, .34, .7, 2)):
        seg = 20; th = np.arange(seg) / seg * TAU
        zs = np.r_[0, .07, .17, .34, np.linspace(.55, 1, 5) ]
        flare = np.r_[1.34, 1.2, 1.06, .97, .94, .93, .93, .95, 1.0]
        butt = np.clip(np.cos(th * 5 + seed), 0, 1) ** 2
        R = []
        for i, (z, f) in enumerate(zip(zs, flare)):
            rr = r * (f + butt * max(0, .35 - z) * 1.2 + .07 * noise(np.c_[np.cos(th), np.sin(th), np.full(seg, z)], 3, seed))
            zz = z * h + (.05 * h * noise(np.c_[np.cos(th), np.sin(th), th * 0], 2, seed + 4) if i == len(zs) - 1 else 0)
            R.append(np.c_[cx + rr * np.cos(th), cy + rr * np.sin(th), np.broadcast_to(zz, seg)])
        R = np.array(R)
        c = mix(H('#7a4f2b'), H('#412716'), smooth(-.2, .3, np.sin(np.arange(seg) * 2.4)[None] + noise(R * V(1, 1, .3), 6, seed)))
        c = mix(c, mix(H('#57941c'), H('#b4d32c'), smooth(-.3, .5, noise(R, 9, 3))), smooth(.05, .35, noise(R, 3.5, seed + 9) + .35 * (R[..., 2] < h * .3)))
        c[-1] = H('#b9ec34'); c[-2] = mix(c[-2], H('#8cc022'), .7)
        out.append(rings('stump', R, c, caps=False))
        top = R[-1]; ctr = V(cx, cy, h + .015)
        ks = (1, .86, .68, .64, .46, .42, .24, .02)
        cols = ['#c78b47', '#fff0c2', '#f8dca0', '#b87a3c', '#ffeab4', '#b87a3c', '#ffe3a4', '#8e5328']
        E = [ctr + (top - ctr) * k + V(0, 0, (1 - k) * .02) * (1 if k < 1 else 0) for k in ks]
        out.append(rings('cut', E, np.array([[H(q)] * seg for q in cols]), caps=False))
        for a in (-2.0, -.9, .4, 2.3):
            a += seed * .3; d = V(math.cos(a), math.sin(a), 0)
            out.append(tube('root', [V(cx, cy, .2) + d * r * .8, V(cx, cy, .08) + d * r * 1.35, V(cx, cy, -.01) + d * r * 1.75], [.13, .09, .02], BARK(np.zeros((1, 3)), None)[0], 6))
    for p, d, r in (((-.5, -.36, .5), (-.3, -1, 0), .2), ((-.22, -.38, .32), (.2, -1, 0), .15), ((-.55, -.36, .24), (-.4, -1, 0), .13), ((.6, -.36, .38), (.4, -1, 0), .15), ((.42, -.38, .2), (0, -1, 0), .12)):
        out.append(shelf(p, d, r))
    for x, y in ((-.78, -.25), (.12, -.32), (.76, .1), (-.05, .2)):
        for j in range(5):
            out.append(frond((x, y, 0), j * 1.26 + x, 1.0, .34, .055, 1.5, '#2f7a1c', '#9fd43a', n=4))
    return out


def prickly():
    """a spiky fern-cycad thicket: stiff blades tipped red and orange, golden fiddleheads"""
    out = []
    g = np.random.default_rng(5)
    for cx, cy, sc in ((-.48, .02, 1.0), (.46, -.04, .9), (0, .1, 1.12)):
        for ring, (count, up, ln, col) in enumerate(((6, .42, .62, ('#5a1f6e', '#ff3d5a')), (7, .85, .74, ('#8a1f5a', '#ff6a1c')), (5, 1.3, .7, ('#c22a30', '#ffc21f')))):
            for i in range(count):
                a = i / count * TAU + ring * .4 + g.uniform(-.2, .2); l = ln * sc * g.uniform(.85, 1.15)
                out.append(frond((cx, cy, .06), a, up + g.uniform(-.1, .1), l, .085 * sc, .5, *col, n=3, jag=.6, fold=.7) )
                d = V(math.cos(a), math.sin(a), 0); e = up - .5
                tip = V(cx, cy, .06) + d * l * math.cos(up - .22) * .97 + V(0, 0, l * math.sin(up - .22) * .97)
                out.append(cone('thorn', tip - unit(d * math.cos(e) + V(0, 0, math.sin(e))) * .05, d * math.cos(e) + V(0, 0, math.sin(e)), .15, .028, glow(H('#ff9a2a'), .12), glow(H('#fff6c8'), .4), 4))
        out.append(ball('heart', (cx, cy, .16), (.2 * sc, .2 * sc, .17), lambda P, R: mix(H('#4a1d3c'), H('#d1582a'), smooth(-.3, .9, P[..., 2])), 10, 7))
    for x, y, h, s in ((-.22, -.2, .72, 1), (.22, -.24, .6, -1), (.04, .05, .88, 1)):
        path = [(x, y, .1), (x, y - .02, h * .6)]
        for k in np.linspace(0, 1, 6):
            a = math.pi - k * 4.4
            path.append((x + s * (.1 + math.cos(a) * .1 * (1 - .5 * k)), y - .03, h * .72 + math.sin(a) * .11 * (1 - .5 * k)))
        out.append(tube('curl', path, np.linspace(.05, .028, len(path)), lambda R, k: mix(H('#8a3a12'), H('#ffd42a'), smooth(.1, .8, k)), 7))
    return out


def log():
    """fallen mossy trunk right across the road: pale splintered ends, orange fungus along the front"""
    out = []
    xs = np.linspace(-3.82, 3.82, 40); seg = 20; th = np.arange(seg) / seg * TAU
    R = []
    for i, x in enumerate(xs):
        r = .37 * (1 + .12 * noise(np.stack([x * np.ones(seg), np.cos(th), np.sin(th)], -1), 1.7, 3) + .05 * np.cos(th * 9 + x * 1.2) + .06 * math.sin(x * 1.1))
        if i in (0, len(xs) - 1): r = r * .97
        jag = .09 * noise(np.c_[th, th * 0, th * 0], 3, 8 if x < 0 else 9) if i in (0, len(xs) - 1) else 0
        R.append(np.c_[x + jag * np.ones(seg), r * np.cos(th), .4 + r * np.sin(th)])
    R = np.array(R)
    nz = np.sin(th)[None] + .5 * noise(R, 2.4, 4)
    c = mix(H('#8a5a30'), H('#4a2c18'), smooth(-.2, .3, np.sin(th * 9 + R[..., 0] * 1.2) + noise(R * V(.3, 1, 1), 5, 1)))
    c = mix(c, H('#c48a4c'), .7 * smooth(.2, .7, noise(R * V(.5, 1, 1), 2.2, 12)))
    moss = mix(H('#66a81c'), H('#d2ee3a'), smooth(-.35, .55, noise(R, 7, 3)))
    c = mix(c, moss, smooth(.3, .55, nz))
    out.append(rings('trunk', R, c, caps=False))
    for i, d in ((0, -1), (len(xs) - 1, 1)):
        ctr = R[i].mean(0)
        ks = (1, .86, .8, .62, .56, .36, .3, .02); cols = ['#7a4a26', '#e8b470', '#fff0c0', '#ffe2a0', '#c88a48', '#ffeab0', '#f6cd80', '#8a5028']
        E = [ctr + (R[i] - ctr) * k + V(d * .03 * (1 - k), 0, 0) for k in ks]
        out.append(rings('end', E, np.array([[H(q)] * seg for q in cols]), caps=False))
        for j in range(7):
            a = j * TAU / 7
            out.append(cone('splinter', ctr + V(-d * .05, math.cos(a) * .31, math.sin(a) * .31), (d, math.cos(a) * .15, math.sin(a) * .15), .12 + .1 * (j % 3 == 0), .06, H('#b97c40'), H('#fff0c0'), 4))
    for x, z, r in ((-3.25, .4, .17), (-2.95, .22, .13), (-1.55, .5, .15), (-.15, .34, .2), (.16, .18, .13), (1.5, .48, .16), (2.85, .3, .19), (3.2, .5, .12)):
        out.append(shelf((x, -.37, z), (0, -1, 0), r))
    g = np.random.default_rng(3)
    for x in (-2.4, -.9, .75, 2.2):
        for j in range(4):
            out.append(frond((x + g.uniform(-.2, .2), .05, .66), g.uniform(0, TAU), 1.0, .3, .05, 1.6, '#3a8a1c', '#b4e040', n=4))
    out += vine([(-2.1, -.3, .72), (-1.75, -.44, .45), (-1.9, -.45, .05)], .025, 4, 5, size=.14)
    out += vine([(1.9, -.3, .72), (2.3, -.43, .4), (2.15, -.46, .06)], .025, 8, 5, size=.14)
    return out


def ribs():
    """a vine-hung trunk carried on two forked posts: duck under it"""
    out = []
    for side in (-1, 1):
        x = side * 4.25
        P = bez([(x + side * .1, 0, -.1), (x, 0, .7), (x - side * .03, 0, 1.6), (x, 0, 2.2)], 10)
        out.append(tube('post', P, [.46, .36, .31, .29, .28, .28, .27, .26, .25, .24], lambda R, k: mix(mix(H('#7a5030'), H('#432918'), smooth(-.2, .3, noise(R * V(3, 3, .6), 3, 2))), H('#79a822'), smooth(.1, .45, noise(R, 2.5, 6))), 12))
        for a in (-1.2, .1, 1.3):
            d = V(math.cos(a) * side, math.sin(a), 0)
            out.append(tube('root', [V(x, 0, .55) + d * .22, V(x, 0, .15) + d * .5, V(x, 0, -.05) + d * .75], [.17, .11, .03], H('#5c3b22'), 6))
        for dx in (-.3, .3):
            out.append(tube('fork', [(x, 0, 1.9), (x + dx, 0, 2.3), (x + dx * 1.15, 0, 2.55)], [.16, .12, .06], H('#6b4529'), 7))
        for i in range(4):
            out.append(frond((x + side * .2, -.1, 2.25), (0 if side > 0 else math.pi) + (i - 1.5) * .7, .5, .75, .12, 1.3, '#2c7a22', '#93d238', n=5))
    xs = np.linspace(-4.6, 4.6, 24); seg = 16; th = np.arange(seg) / seg * TAU
    zc = lambda x: 2.06 + .08 * (1 - (x / 4.6) ** 2)
    R = []
    for i, x in enumerate(xs):
        r = .34 * (1 + .1 * noise(np.stack([x * np.ones(seg), np.cos(th), np.sin(th)], -1), 1.6, 9)) * (.75 if i in (0, 23) else 1)
        R.append(np.c_[np.full(seg, x), r * np.cos(th), zc(x) + r * np.sin(th)])
    R = np.array(R)
    c = mix(H('#94603a'), H('#4f301b'), smooth(-.2, .3, np.sin(th * 8 + R[..., 0]) + noise(R * V(.3, 1, 1), 5, 1)))
    c = mix(c, mix(H('#63a41c'), H('#cbe838'), smooth(-.3, .5, noise(R, 7, 3))), smooth(.3, .55, np.sin(th)[None] + .55 * noise(R, 2, 4)))
    c = mix(c, H('#f0c078'), smooth(-.55, -.85, np.sin(th))[None] * .75 * np.ones((24, 1)))   # pale underside marks the height to duck
    out.append(rings('beam', R, c, caps=False))
    for i, d in ((0, -1), (23, 1)):
        ctr = R[i].mean(0); ks = (1, .75, .5, .02)
        out.append(rings('end', [ctr + (R[i] - ctr) * k for k in ks], np.array([[H(q)] * seg for q in ('#7a4a26', '#ffe6ac', '#c88a48', '#f6cd80')]), caps=False))
    g = np.random.default_rng(12)
    for i, x in enumerate(np.linspace(-3.85, 3.85, 15)):
        low = 1.42 + (i % 3) * .09 + g.uniform(0, .05)
        fl = '#ff2f7e' if i % 2 == 0 else '#ffc81c'
        out += vine([(x + .08, -.22, 1.95), (x + g.uniform(-.12, .12), -.34, (1.95 + low) / 2), (x + g.uniform(-.08, .08), -.3, low)], .032, i, 2, size=.28, flower=fl)
    for i, x in enumerate(np.linspace(-3.6, 3.6, 5)):                          # a second, leafy curtain behind
        out += vine([(x, .12, 1.9), (x + g.uniform(-.2, .2), .2, 1.45 + g.uniform(0, .2))], .022, i + 40, 3, ('#2a6a1c', '#6ab02c'), .28)
    # sagging garlands on top and along the front
    for a, b in ((-4.3, -1.6), (-1.6, 1.3), (1.3, 4.3)):
        out += vine([(a, -.28, zc(a) + .22), ((a + b) / 2, -.4, zc(0) - .16), (b, -.28, zc(b) + .22)], .05, int(a * 7) % 97, 7, size=.24)
    for x, r in ((-2.9, .22), (2.3, .2)):
        out.append(shelf((x, -.33, zc(x)), (0, -1, 0), r))
    # trim: nothing below 1.30 between the posts, and the lowest thing exactly there
    mid = [v for o in out if o.name.startswith(('vine', 'fr')) for v in o.data.vertices if abs(v.co.x) < 3.95 and v.co.z < 1.9]
    low = min(v.co.z for v in mid)
    for v in mid: v.co.z = 1.9 - (1.9 - v.co.z) * (1.9 - 1.3) / (1.9 - low)
    return out


def saguaro():
    """termite mound: a fluted ochre spire with pale tips and dark doorways"""
    out = []

    def mound(cx, cy, h, r, seed, seg=20, rows=15):
        th = np.arange(seg) / seg * TAU; R = []
        for i, t in enumerate(np.linspace(0, 1, rows)):
            prof = np.interp(t, [0, .08, .25, .5, .75, .9, .97, 1], [1.3, 1.05, .82, .66, .48, .33, .18, .02])
            flute = 1 + .28 * np.abs(np.sin(th * 3.5 + seed + t * 2.2)) - .14 + .16 * noise(np.c_[np.cos(th) * 2, np.sin(th) * 2, np.full(seg, t * 6)], 1, seed)
            rr = r * prof * flute
            R.append(np.c_[cx + rr * np.cos(th) + .07 * math.sin(t * 5 + seed) * t, cy + rr * np.sin(th) * .9, np.full(seg, t * h)])
        R = np.array(R); t = (R[..., 2] / h)
        c = mix(H('#a9461c'), H('#e48a30'), smooth(-.4, .5, noise(R * V(3, 3, .8), 2, seed)))
        c = mix(c, H('#7c2c18'), .65 * smooth(.3, .7, np.sin(R[..., 2] * 11 + noise(R, 2, 3) * 3)))
        c = mix(c, H('#ffd27c'), smooth(.55, 1, t) * .85)
        c = mix(c, H('#fff0c0'), smooth(.9, 1, t))
        return rings('mound', R, c, caps=False)
    out.append(mound(0, 0, 3.3, .46, 1))
    out.append(mound(-.45, -.04, 2.25, .3, 4, 14, 11))
    out.append(mound(.47, .02, 1.75, .27, 7, 14, 10))
    out.append(mound(.22, -.28, 1.0, .2, 9, 10, 8))
    for x, y, z, r in ((-.04, -.44, 1.05, .1), (.12, -.33, 1.85, .075), (-.5, -.28, .85, .07), (.5, -.25, .6, .065), (-.02, -.27, 2.4, .05)):
        out.append(ball('hole', (x, y, z), (r, .05, r * 1.35), H('#2a0c06'), 8, 5))
        a = np.linspace(-.3, math.pi + .3, 7)
        out.append(tube('lip', [(x + math.cos(t) * r * 1.25, y - .03, z + math.sin(t) * r * 1.6) for t in a], [.025] * 7, H('#ffc86a'), 5))
    for x, y, r in ((-.62, -.2, .14), (.62, -.16, .12), (.0, -.46, .1)):
        out.append(rock('pb', (x, y, r * .5), (r, r, r * .7), mossy('#c98a50', '#8a5230'), int(r * 100), 6, 2))
        for j in range(4):
            out.append(frond((x, y, .05), j * 1.6 + x, .9, .36, .06, 1.4, '#3a8a1c', '#b4e040', n=4))
    return out


def boulder():
    """great blue-grey rock with a lime moss cap and a pale fossil spiral on its face"""
    stone = mossy('#8d93a6', '#4f5270', ('#5c9c18', '#c6e632'), .58, 4, 1.7)
    out = [rock('m', (0, 0, 1.1), (1.12, 1.05, 1.3), stone, 21, 14, 3, .09),
           rock('t', (-.1, .08, 2.05), (.8, .76, .68), stone, 6, 10, 3, .12),
           rock('l', (-.75, -.5, .38), (.44, .44, .5), stone, 2, 8, 2),
           rock('r', (.76, -.48, .3), (.38, .36, .4), stone, 8, 8, 2)]
    bpy.context.view_layer.update()
    trees = [BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()) for o in out[:2]]

    def face(x, z):
        ys = [h.y for h in (t.ray_cast(Vector((x, -4, z)), Vector((0, 1, 0)))[0] for t in trees) if h is not None]
        return min(ys) if ys else -.9
    path, rad = [], []
    for i in range(48):                       # ammonite
        a = i / 47 * TAU * 2.6; r = .52 * math.exp(-.2 * a) ** 1.0 * 1.0
        x, z = .08 + r * math.cos(a), 1.18 + r * math.sin(a)
        path.append((x, face(x, z) - .035, z)); rad.append(.012 + r * .12)
    out.append(tube('fossil', path, rad, lambda R, k: mix(H('#fff4d0'), H('#f0b45c'), smooth(-.2, .5, np.sin(k * 90))), 6))
    for x, z, r in ((-.72, 1.45, .2), (-.82, 1.18, .14), (.8, 1.0, .17)):
        out.append(shelf((x, face(x, z) + .03, z), (x * .5, -1, 0), r))
    out += vine([(.5, -.3, 2.6), (.75, -.9, 1.9), (.9, -.98, .9)], .03, 9, 9, size=.2)
    out += vine([(-.45, -.4, 2.55), (-.6, -.95, 2.0), (-.45, -1.1, 1.45)], .025, 19, 6, size=.17, flower='#ff3d86')
    for x, y in ((-.95, -.55), (.95, -.4), (.1, -1.05), (-.3, -1.0)):
        for j in range(4):
            out.append(frond((x, y, 0), j * 1.6 + x, .9, .42, .07, 1.5, '#2f7a1c', '#a6da3a', n=4))
    return out


def wagon():
    """a sleeping ankylosaur, chin on the ground facing the runner"""
    f = Field((-1.35, -2.05, -.15), (1.35, 1.95, 2.45), .06)
    f.ball((0, .15, .98), (.98, 1.2, .98), .1)
    f.ball((0, -.45, .8), (.82, .8, .8), .35)
    f.limb((0, -.8, .75), (0, -1.33, .5), .44, .34, .25)                        # neck
    f.ball((0, -1.45, .48), (.47, .44, .38), .14)                                # head
    f.ball((0, -1.73, .34), (.3, .25, .22), .14)                                 # snout
    for s in (-1, 1):
        f.limb((s * .7, -.62, .65), (s * .93, -.9, .18), .34, .21, .14); f.ball((s * .9, -1.12, .14), (.23, .3, .15), .08)
        f.limb((s * .75, .75, .6), (s * .98, .5, .2), .38, .23, .14); f.ball((s * .97, .28, .14), (.23, .32, .15), .08)
        f.ball((s * .27, -1.6, .66), (.15, .15, .13), .07)                        # brow
    f.limb((0, 1.1, .75), (.55, 1.6, .35), .42, .22, .2); f.limb((.55, 1.6, .35), (-.15, 1.72, .28), .22, .16, .08)

    def skin(p, n):
        c = mix(H('#c4682a'), H('#e8963c'), smooth(-.3, .5, noise(p, 2.4, 3)))
        c = mix(c, H('#7c341c'), smooth(.0, .35, np.sin(p[:, 1] * 6.5 + noise(p, 1.5, 1) * 1.5)) * smooth(.8, 1.3, p[:, 2]))
        c = mix(c, H('#ffdc98'), smooth(.75, .2, p[:, 2]) * .85)
        return mix(c, H('#fff0c0'), smooth(-1.62, -1.85, p[:, 1]) * .6)
    out = [f.mesh('body', skin, 1500)]
    tips = (H('#d9a45c'), H('#fff6d2'))
    for j, y in enumerate(np.linspace(-.65, 1.0, 5)):                          # plate rows over the back
        for i, a in enumerate((-.95, -.45, 0, .45, .95)):
            ex = math.sqrt(max(.05, 1 - ((y - .15) / 1.25) ** 2))
            n = V(math.sin(a), (y - .15) * .5, math.cos(a))
            p = V(math.sin(a) * .93 * ex, y, .98 + math.cos(a) * .94 * ex)
            tall = .5 if abs(a) < .1 and 0 < j < 4 else (.34 if abs(a) < .6 else .25)
            out.append(cone('plate', p - unit(n) * .08, n, tall * (.7 + .3 * ex), .15 * (.7 + .3 * ex), *tips, 6, -.03))
    for s in (-1, 1):
        for j, y in enumerate(np.linspace(-.55, .9, 5)):                        # side spikes
            out.append(cone('side', (s * .9, y, .78), (s, -.1, .25), .36, .13, *tips, 6, -.05))
        out.append(cone('horn', (s * .34, -1.4, .72), (s * .7, .4, .6), .4, .11, *tips, 6))
        out.append(cone('cheek', (s * .42, -1.42, .45), (s, .3, -.1), .26, .09, *tips, 5))
        out.append(tube('lid', [(s * (.27 + .13 * math.cos(t)), -1.79 - .0, .68 - .055 * math.sin(t)) for t in np.linspace(0, math.pi, 8)], [.022] * 8, H('#3a1408'), 5))
        out.append(ball('nostril', (s * .1, -1.965, .4), (.04, .03, .03), H('#4a1c0c'), 8, 5))
        for k in (-.09, .03, .15):
            out.append(cone('toe', (s * (.9 + k * .5), -1.36, .1), (0, -1, -.1), .13, .055, *tips, 5))
    out.append(rock('club', (-.3, 1.72, .34), (.34, .27, .26), lambda p, n: mix(H('#8a4420'), H('#ffe2a0'), smooth(.3, .9, n[:, 2])), 5, 6, 2))
    out.append(cone('z', (-.3, 1.72, .5), (-.2, .1, 1), .26, .1, *tips, 5))
    return out


def slab():
    """rock ledge bound with roots: earthen ramp up to a long flat top"""
    levels = np.array([0, .18, .45, .62, .95, 1.2, 1.5, 1.72, 1.94, 2.1])
    cols = ['#3f2a22', '#6a4634', '#8a5c3e', '#553628', '#7c5238', '#9a6a44', '#5e3c2a', '#8c6040', '#7a5232', '#7a5232']
    Y = np.r_[0, np.arange(.5, 5.6, .5), 5.95, 6.0, np.arange(7.0, 25.9, 1.9), 25.95, 26.0]
    xs = [-.93, -.82, -.62, -.36, -.12, .12, .36, .62, .82, .93]
    R, C = [], []
    for y in Y:
        h = max(2.1 * min(y / 6, 1), .03); ring, col, side = [], [], []
        for i, (z, c) in enumerate(zip(levels, cols)):
            zz = max(min(z, h - .11 - (len(levels) - 1 - i) * .0006), i * .0003)
            wob = .075 * float(noise(V(y, z * 2.5, 0), 1.4, 3))
            side.append((1.02 + min(wob, .03), zz, H(c) * (1 + .25 * float(noise(V(y, z * 3, 1), 2, 8)))))
        for x, z, c in side: ring.append((-x, y, z)); col.append(c)
        ring.append((-1.05, y, h - .06)); col.append(H('#8fd020'))
        ring.append((-1.0, y, h)); col.append(H('#d4f23c'))
        for x in xs:
            ring.append((x, y, h))
            if abs(x) > .8: c = mix(H('#a6d42a'), H('#c89a58'), smooth(-.2, .5, float(noise(V(x, y * 2, 0), 2, 9))))
            else:
                c = mix(H('#e0ac66'), H('#f8d494'), smooth(-.4, .5, float(noise(V(x * 2, y, 0), 1.3, 4))))
                c = mix(c, H('#a86c3a'), float(smooth(.2, .6, float(noise(V(x * 3, y * 2, 3), 1.4, 2)))) * .7)
            col.append(c)
        ring.append((1.0, y, h)); col.append(H('#d4f23c'))
        ring.append((1.05, y, h - .06)); col.append(H('#8fd020'))
        for x, z, c in side[::-1]: ring.append((x, y, z)); col.append(c)
        R.append(ring); C.append(col)
    out = [rings('s', R, np.array(C), caps=True)]
    g = np.random.default_rng(8)
    for s in (-1, 1):
        for k in range(6):                                          # thick pale roots clambering down the sides
            y = 3.0 + k * 4.2 + g.uniform(-.7, .7); h = 2.1 * min(y / 6, 1)
            out.append(tube('root', bez([(s * .9, y, h - .05), (s * 1.05, y + .3, h - .12), (s * 1.06, y + g.uniform(-.2, .9), h * .5), (s * 1.05, y + g.uniform(.2, 1.3), .0)], 7),
                            np.linspace(.1, .045, 7), lambda R, k: mix(H('#d0a064'), H('#8a5c34'), smooth(0, 1, k)), 6))
        P = bez([(s * 1.02, y, max(2.1 * min(y / 6, 1) - .28 + .16 * math.sin(y * 1.9), .02)) for y in np.arange(.3, 26, 1.6)], 30)
        out.append(tube('rail', P, [.06] * 30, H('#b98a52'), 4))
        for y in (1.5, 8.0, 14.5, 21.0):
            out.append(rock('rb', (s * .95, y + g.uniform(-.5, .5), .2), (.2, .5, .3), mossy('#8d93a6', '#4f5270'), int(y), 8, 2))
        for y in np.arange(2.4, 25, 4.3):
            h = 2.1 * min(y / 6, 1)
            for j in range(3):
                out.append(frond((s * 1.0, y, h - .05), (0 if s > 0 else math.pi) + (j - 1) * .8, .2, .42, .075, 1.5, '#3a8a1c', '#b4e040', n=2))
    for y0 in (.8, 2.5, 4.2):                                       # pale leaf chevrons pointing up the ramp
        S = np.array([[(x, y0 + (.55 if x == 0 else 0) + dy, 2.1 * (y0 + (.55 if x == 0 else 0) + dy) / 6 + .016) for x in (-.66, 0, .66)] for dy in (0, .36)])
        out.append(rings('chev', S, H('#fff2b8'), caps=False, wrap=False))
    out.append(tube('nose', [(-1.0, .05, .05), (0, -.02, .07), (1.0, .05, .05)], [.07, .09, .07], H('#d0a064'), 6))
    return out


# ---------------------------------------------------------------- the flyer
def ptero():
    coral = lambda P, R: mix(mix(H('#ff5a3c'), H('#ff9a62'), smooth(-.2, .5, noise(R, 5, 1))), H('#ffe6b0'), smooth(.0, -.7, P[..., 2]))
    body = [ball('b', (0, .03, 0), (.17, .34, .17), coral, 16, 10),
            tube('neck', [(0, -.22, .02), (0, -.33, .1), (0, -.43, .15)], [.11, .08, .085], H('#ff6a48'), 10),
            ball('head', (0, -.47, .16), (.11, .15, .11), coral, 14, 9),
            tube('beak', [(0, -.55, .15), (0, -.7, .11), (0, -.86, .06)], [.072, .04, .004], lambda R, k: mix(H('#ffb02a'), H('#6a1e30'), smooth(.55, .95, k)), 8),
            tube('crest', [(0, -.42, .21), (0, -.3, .3), (0, -.12, .37)], [.065, .045, .006], lambda R, k: mix(H('#8a1f4a'), H('#ffd23a'), smooth(.5, .9, k)), 8),
            tube('tail', [(0, .32, .0), (0, .46, .02), (0, .6, .06)], [.07, .035, .008], H('#d63a3a'), 8)]
    for s in (-1, 1):
        body.append(ball('eye', (s * .09, -.53, .2), (.045, .045, .05), H('#fffbe8'), 10, 7))
        body.append(ball('pup', (s * .105, -.568, .198), (.022, .018, .028), H('#1a0810'), 8, 6))
        body.append(tube('leg', [(s * .08, .22, -.1), (s * .1, .34, -.19), (s * .1, .44, -.2)], [.035, .022, .016], H('#8a1f4a'), 6))
        for t in (-.04, .04):
            body.append(cone('claw', (s * .1 + t, .44, -.2), (t * 2, .6, -.4), .07, .016, H('#ffb02a'), H('#fff0c0'), 4))
    o = join('ptero', body)
    wings = []
    for s, nm in ((-1, 'wingL' if False else 'wingR'), (1, 'wingL')):
        # leading edge shoulder -> wrist -> tip, scalloped trailing edge back to the hip
        lead = bez([(s * .12, -.1, .03), (s * .34, -.21, .1), (s * .56, -.16, .12), (s * .82, -.02, .1), (s * 1.05, .2, .07)], 13)
        trail = bez([(s * .1, .26, -.02), (s * .3, .28, .02), (s * .52, .24, .05), (s * .78, .24, .06), (s * 1.05, .2, .07)], 13)
        R, C = [], []
        for i in range(13):
            sc = 1 - .2 * abs(math.sin(i / 12 * math.pi * 3)) if 0 < i < 12 else 1
            row = [lead[i] + (trail[i] - lead[i]) * k * sc + V(0, 0, .035 * math.sin(k * math.pi)) for k in (0, .12, .4, .72, .9, 1)]
            R.append(row)
            tipc = smooth(.55, 1, i / 12)
            C.append([mix(H(c), H('#6a1650'), tipc * .7) for c in ('#ff5436', '#ff7a40', '#ffa24c', '#ff6a58', '#d92f5c', '#8a1f4a')])
        parts = [rings('mem', R, np.array(C), caps=False, wrap=False),
                 tube('arm', lead, np.linspace(.05, .012, 13), H('#c92f3c'), 7)]
        for k in (-.035, .0, .035):
            parts.append(cone('fc', lead[6] + V(k, -.02, 0), (k * 4, -1, -.1), .09, .016, H('#ffb02a'), H('#fff0c0'), 4))
        w = join(nm, parts)
        hinge = Vector((s * .12, -.04, .03))
        w.data.transform(Matrix.Translation(-hinge)); w.location = hinge; w.parent = o
        wings.append(w)
    for part in [o] + wings: shine(part, .18)
    return [o] + wings


HAZARDS = ('barrel', 'prickly', 'log', 'ribs', 'ptero', 'saguaro', 'boulder', 'wagon', 'slab')
SIZE = {'barrel': (1.7, .9, .95), 'prickly': (1.7, .9, .95), 'log': (7.8, .9, .85), 'saguaro': (1.6, .9, 3.3),
        'boulder': (2.1, 2.0, 2.6), 'wagon': (2.0, 3.4, 2.7)}


# ================================================================ scenery  (front of roadside pieces faces +X)
def trunkbark(seed):
    def f(R, k):
        c = mix(H('#7a5234'), H('#3f291a'), smooth(-.2, .35, noise(R * V(2.2, 2.2, .35), 2, seed)))
        return mix(c, mix(H('#4c8a1c'), H('#a8c830'), smooth(-.3, .5, noise(R, 3, 5))), smooth(.0, .4, noise(R, 1.1, seed + 2) + (.45 - k) * .5))
    return f


def treefern():
    g = np.random.default_rng(3)
    P = bez([(0, 0, -.1), (.12, 0, 1.6), (.05, .1, 3.2), (-.15, .05, 4.7)], 9)
    out = [tube('t', P, [.34, .25, .21, .19, .18, .18, .19, .21, .15], lambda R, k: mix(mix(H('#6c482a'), H('#2f1e12'), smooth(-.2, .3, np.sin(R[..., 2] * 17) * np.sin(np.arange(9) * 2.1))), H('#5e8a1e'), smooth(.15, .5, noise(R, 2, 4))), 9)]
    top = P[-1]
    for i in range(9):
        out.append(frond(top, i / 9 * TAU + g.uniform(-.15, .15), .55 + g.uniform(-.2, .3), 2.6 * g.uniform(.85, 1.1), .5, 1.5, '#2a7a1e', '#9ed236', n=6, jag=.42))
    for i in range(4):
        out.append(frond(top, i / 4 * TAU + .4, 1.25, 1.5, .32, 1.3, '#4c9a1e', '#d2e84a', n=4, jag=.45))
    for i in range(3):
        out.append(frond(top - V(0, 0, .2), i / 3 * TAU + 1, -.25, 1.4, .2, 1.0, '#8a5a1e', '#c99a34', n=4, jag=.45))
    return out


def cycad():
    g = np.random.default_rng(9)
    out = [tube('t', [(0, 0, -.1), (0, 0, .3), (.03, 0, .7), (.04, 0, 1.0), (.04, 0, 1.12)], [.34, .36, .3, .24, .08],
                lambda R, k: mix(H('#8a5a2c'), H('#3d2614'), smooth(-.2, .3, np.sin(R[..., 2] * 26 + np.arange(10) * 2.2))), 10)]
    top = (.04, 0, 1.08)
    for i in range(12):
        out.append(frond(top, i / 12 * TAU + g.uniform(-.1, .1), .65 + g.uniform(-.25, .2), 1.55 * g.uniform(.85, 1.1), .2, 1.1, '#1f6a28', '#7cc436', n=6, jag=.35, fold=.5))
    for i in range(6):
        out.append(frond(top, i / 6 * TAU + .3, 1.3, .8, .1, .5, '#8aa81e', '#e8d840', n=4, jag=.5))
    out.append(cone('seed', top, (0, 0, 1), .55, .15, H('#c2561a'), H('#ffb83a'), 8))
    return out


def fern():
    g = np.random.default_rng(4)
    out = []
    for i in range(7):
        out.append(frond((0, 0, .02), i / 7 * TAU + g.uniform(-.2, .2), 1.05 + g.uniform(-.3, .2), 1.2 * g.uniform(.75, 1.1), .25, 1.7, '#1f6420', '#8cca30', n=4, jag=.4))
    return out


def bigleaf():
    """huge broad leaves on short stalks, the lush edge of the road"""
    g = np.random.default_rng(6)
    out = []
    for i in range(6):
        a = i / 6 * TAU + g.uniform(-.25, .25); h = g.uniform(.45, 1.25); d = V(math.cos(a), math.sin(a), 0)
        tip = d * .35 + V(0, 0, h)
        out.append(tube('st', [(0, 0, 0), d * .12 + V(0, 0, h * .7), tip], [.05, .038, .03], H('#5a8a20'), 4, caps=False))
        ln = g.uniform(.9, 1.35)
        out.append(frond(tip - d * .12, a, g.uniform(.25, .7), ln, ln * .34, 1.25, '#1c6e30', '#62bc34', n=6, jag=1, fold=.22))
    return out


def horsetail():
    g = np.random.default_rng(8)
    out = []
    for i in range(7):
        x, y = g.uniform(-.45, .45), g.uniform(-.45, .45); h = g.uniform(1.0, 2.3); lx, ly = x * .15, y * .15
        z = np.linspace(0, 1, 4)
        P = [(x + lx * t, y + ly * t, h * t) for t in z]
        out.append(tube('s', P, [.055, .048, .038, .016], lambda R, k: mix(H('#4f8a1e'), H('#9cc83a'), k), 4))
        for t in (.33, .66):
            c = V(x + lx * t, y + ly * t, h * t); th = np.arange(5) / 5 * TAU
            R = [[c + V(math.cos(a) * r, math.sin(a) * r, dz) for a in th] for r, dz in ((.055, 0), (.15 * (1 - t * .5), .12), (.04, .03))]
            out.append(rings('w', R, np.array([[H(q)] * 5 for q in ('#2a2a10', '#c8dc58', '#3a5a14')]), caps=False))
        out.append(cone('cap', (x + lx, y + ly, h - .03), (0, 0, 1), .2, .055, H('#a8641e'), H('#f0b848'), 4))
    out += flowers()
    return out


def flowers():
    g = np.random.default_rng(13)
    out = []
    for i in range(4):
        x, y = g.uniform(-.6, .6), g.uniform(-.6, .6); h = g.uniform(.25, .65)
        x, y = x * 1.3, y * 1.3
        out.append(tube('s', [(x * .6, y * .6, 0), (x, y, h)], [.022, .018], H('#4f8a1e'), 3, caps=False))
        col = ('#ff2f7e', '#ff8a1c', '#ffd21f', '#d94cff')[i % 4]
        for j in range(5):
            out.append(frond((x, y, h), j / 5 * TAU + i, .45, .17, .075, .5, col, '#fff0c8', n=2, jag=1))
        out.append(cone('c', (x, y, h), (0, 0, 1), .07, .05, H('#ffb020'), H('#ffe860'), 4))
    for i in range(5):
        out.append(frond((0, 0, 0), i * 1.26, .8, .6, .1, 1.5, '#2a6a1c', '#78b82c', n=3, jag=1))
    return out


def grass():
    g = np.random.default_rng(43)
    out = []
    for i in range(10):
        a = i * 2.4; r = g.uniform(0, .28)
        out.append(frond((math.cos(a) * r, math.sin(a) * r, -.02), a + g.uniform(-.5, .5), g.uniform(.95, 1.4), g.uniform(.4, .8), .055, g.uniform(.5, 1.2), '#2c6418', '#a8d440', n=2, jag=1))
    return out


def shrub():
    """a low rounded bush of broad leaves"""
    g = np.random.default_rng(47)
    out = []
    for c, r in (((0, 0, .12), 1.0), ((.8, .25, .04), .7), ((-.7, -.3, .04), .65)):
        out.append(rock('b', c, (r * .55, r * .55, r * .48), lambda p, n: mix(H('#144a20'), H('#48902a'), smooth(-.2, .9, n[:, 2])), int(r * 100), 0, 2, .3, False))
    for i in range(15):
        a = i * 2.4; z = .08 + .48 * g.uniform(); rr = g.uniform(.35, .85)
        out.append(frond((math.cos(a) * rr, math.sin(a) * rr, z), a, g.uniform(.1, .8), g.uniform(.65, 1.0), .25, 1.1, '#24662a', '#90c836', n=3, jag=1))
    return out


def thicket():
    """a knot of forest crowns that clothes the valley sides"""
    g = np.random.default_rng(53)
    out = []
    for c, r in (((0, 0, .8), 2.7), ((2.8, 1.0, .2), 2.0), ((-2.8, -.6, .2), 2.1), ((-.5, .3, 2.5), 1.8)):
        out.append(rock('b', c, (r * .78, r * .78, r * .58), lambda p, n: mix(mix(H('#123e24'), H('#4a8e30'), smooth(-.2, .95, n[:, 2])), H('#86ac34'), .5 * smooth(.2, .7, noise(p, .8, 3))), int(r * 100), 0, 2, .55, True))
    for i in range(30):
        a = i * 2.4; rr = g.uniform(1.2, 3.6); z = g.uniform(.9, 3.6) - rr * .4
        out.append(frond((math.cos(a) * rr, math.sin(a) * rr, z), a, g.uniform(.2, .8), g.uniform(1.3, 2.1), .5, 1.1, '#1c5c2a', '#8cc43a', n=2, jag=1))
    for x, y, h in ((1.8, -.5, 6.2), (-2.2, .8, 5.6)):
        for j in range(6):
            out.append(frond((x, y, h), j * 1.05, .55, 2.2, .34, 1.4, '#22702a', '#a0d038', n=2, jag=.45))
        out.append(tube('t', [(x * .8, y, 1), (x, y, h)], [.22, .12], H('#4a3020'), 4, caps=False))
    return out


def nest():
    """a straw ring with speckled eggs"""
    g = np.random.default_rng(15)
    out = []
    for i in range(46):
        a = g.uniform(0, TAU); r = g.uniform(.72, 1.02); z = g.uniform(.05, .38)
        p = [(math.cos(a + k) * r * (1 + .08 * k), math.sin(a + k) * r * (1 + .08 * k), z + .12 * k * g.uniform(-1, 1)) for k in (-.4, 0, .4)]
        col = H(('#8a5a28', '#b98a44', '#d8b060')[i % 3])
        out.append(tube('tw', p, [.04, .05, .02], col, 4, caps=False))
    out.append(ball('bed', (0, 0, .02), (.9, .9, .14), H('#5a3a1e'), 14, 5))
    for i, (x, y, tl) in enumerate(((-.3, -.1, .3), (.25, -.25, -.4), (.12, .3, .15), (-.25, .34, -.2), (.42, .12, .5))):
        def col(P, R, i=i):
            c = mix(H('#fff1cc'), H('#f4cf90'), smooth(.3, -.8, P[..., 2]))
            return mix(c, H('#b0602c'), smooth(.25, .5, noise(R, 11, i)))
        M = np.array(Matrix.Rotation(tl, 3, 'Y'))
        out.append(ball('egg', (x, y, .42), (.21, .21, .3), col, 12, 9, rot=M))
    for i in range(7):
        a = i / 7 * TAU
        out.append(frond((math.cos(a) * 1.0, math.sin(a) * 1.0, 0), a, .8, .8, .14, 1.6, '#2a701e', '#90cc30', n=4))
    return out


def leafclump(c, r, n, g, c0, c1):
    """a puff of broad leaves: a dark core and a fringe"""
    c = np.asarray(c, float)
    out = [rock('core', c, (r * .72, r * .72, r * .42), lambda p, nr: mix(H(c0) * .75, H(c1) * .7, smooth(-.3, .9, nr[:, 2])), int(g.integers(999)), 0, 2, .3, False)]
    for i in range(n):
        a = i / n * TAU + g.uniform(-.3, .3); z = g.uniform(-.15, .15)
        p = c + V(math.cos(a) * r * .5, math.sin(a) * r * .5, z * r)
        out.append(frond(p, a, g.uniform(-.2, .3), r * g.uniform(.6, .9), r * .28, 1.1, c0, c1, n=3, jag=1))
    return out


def giant():
    """hero tree: a vast mossy trunk on big roots, hung with vines"""
    g = np.random.default_rng(17)
    P = bez([(0, 0, -.3), (.15, 0, 3), (-.1, .1, 7), (.1, 0, 11.5)], 11)
    out = [tube('t', P, [1.15, .82, .72, .66, .62, .6, .57, .54, .5, .44, .3], trunkbark(3), 14, caps=False)]
    for i in range(6):
        a = i / 6 * TAU + g.uniform(-.2, .2); d = V(math.cos(a), math.sin(a), 0); l = g.uniform(1.7, 2.7)
        out.append(tube('r', bez([d * .45 + V(0, 0, 2.1), d * .95 + V(0, 0, .8), d * l * .8 + V(0, 0, .22), d * l + V(0, 0, -.2)], 7), [.38, .34, .28, .23, .18, .12, .05], trunkbark(7), 7, caps=False))
    for i in range(5):
        a = i / 5 * TAU + .5; d = V(math.cos(a), math.sin(a), 0); z = 8 + i * .7
        end = d * 2.6 + V(0, 0, z + 1.6)
        out.append(tube('br', [(0, 0, z - .3), d * 1.4 + V(0, 0, z + .9), end], [.3, .18, .09], H('#5a3c26'), 5, caps=False))
        out += leafclump(end, 1.55, 7, g, '#1d5e28', '#76bc30')
        out += vine([end + V(0, 0, -.2), end * V(.85, .85, 1) + V(0, 0, -2), end * V(.9, .9, 1) + V(0, 0, -g.uniform(3, 5))], .035, i, 4, size=.4)
    out += leafclump((0, 0, 12.4), 2.3, 9, g, '#24682a', '#9ccc34')
    for z, a, r in ((2.6, .3, .45), (3.1, .55, .34), (2.2, -.2, .3), (5.2, -.7, .36)):
        out.append(shelf((math.cos(a) * .72, math.sin(a) * .72, z), (math.cos(a), math.sin(a), 0), r))
    for i in range(6):
        a = i / 6 * TAU
        out.append(frond((math.cos(a) * 1.3, math.sin(a) * 1.3, 0), a, 1.0, 1.0, .17, 1.6, '#2a701e', '#8cc630', n=5))
    return out


def canopy():
    """cheap broad tree for the crowded distance"""
    g = np.random.default_rng(23)
    out = [tube('t', [(0, 0, -.3), (.2, 0, 3), (0, 0, 5.6)], [.45, .28, .18], H('#5c4028'), 7, caps=False)]
    for c, r in (((0, 0, 6.6), 2.0), ((-1.6, .4, 5.1), 1.35), ((1.5, -.3, 4.6), 1.2)):
        out.append(tube('br', [(0, 0, c[2] - 1.6), c], [.15, .08], H('#5c4028'), 5, caps=False))
        out += leafclump(c, r, 8, g, '#1f5c2e', '#7ab434')
    return out


def cliff():
    """a mossy crag with a waterfall pouring down its road side (+X)"""
    f = mossy('#c49878', '#7e5a5a', ('#3c8c24', '#b4dc34'), .42, 8, .5)
    out = []
    for c, r, s in (((-1, -5.5, 3), (3.8, 3.8, 5.5), 41), ((-1, 5.4, 3.4), (3.8, 4.2, 6.4), 42), ((-3.6, 0, 4), (3.6, 4.6, 8), 43), ((1.6, -7.6, .8), (2.4, 2.4, 2.8), 44), ((1.4, 7.8, 1), (2.6, 2.4, 3.2), 45),
                    ((-1.6, -3.3, 9.2), (2.5, 2.4, 2.8), 46), ((-1.6, 3.3, 9.8), (2.5, 2.4, 3.0), 47)):
        out.append(rock('c', c, r, f, s, 16, 3 if r[2] > 4 else 2, .14))
    ys = np.linspace(-1.5, 1.5, 9)
    path = [(-2.6, 9.9), (-.6, 10.1), (.2, 9.3), (.5, 7.4), (.8, 5), (1.15, 2.4), (1.7, .5), (2.4, .28)]
    R, C = [], []
    for i, (x, z) in enumerate(path):
        w = .55 + .12 * i
        R.append([(x + .22 * math.sin(j * 2.1 + i), y * w, z) for j, y in enumerate(ys)])
        C.append([glow(mix(H('#54b4cc'), H('#f4ffff'), min(1, abs(math.sin(j * 2.3 + i * .6)) * .75 + (.5 if i > 5 else 0))), .22) for j in range(9)])
    out.append(rings('fall', R, np.array(C), caps=False, wrap=False))
    out.append(ball('pool', (2.4, 0, .1), (2.3, 3.2, .22), lambda P, R: mix(H('#1f7c86'), H('#bfeee8'), smooth(.55, .1, np.hypot(P[..., 0] + .4, P[..., 1]))), 18, 6))
    g = np.random.default_rng(29)
    for i in range(9):
        a = -1.3 + i * .32
        out.append(ball('foam', (1.9 + math.cos(a) * .7, math.sin(a) * 1.9, .35), (.5, .5, .32), glow(H('#eafcff'), .2), 6, 4))
    for x, y, z in ((-1, -5, 8.4), (-2, 5, 12.8), (-3.6, 0, 11.6), (-1.4, -2.6, 11), (0, 6.4, 9)):
        for i in range(6):
            out.append(frond((x, y, z), i / 6 * TAU, .7, 2.0, .32, 1.5, '#1f6a26', '#86c432', n=5))
    for y in (-3.4, -2.4, 2.6, 4.2):
        out += vine([(.4, y, 9), (1.6, y + .3, 6), (1.8, y, g.uniform(2.5, 4))], .06, int(y * 9) % 31, 5, size=.55)
    return out


def rootarch():
    """two strangler trunks meeting over the road"""
    g = np.random.default_rng(31)
    out = []
    for s in (-1, 1):
        for k, (dx, dy, r, peak) in enumerate(((0, 0, .95, 10.6), (.7, .9, .55, 9.8), (.4, -.9, .5, 11.4))):
            P = bez([(s * (8.6 + dx), dy, -.4), (s * (7.6 + dx * .5), dy * .5, 3.2), (s * (7.0 + dx * .3), -dy * .5, 6.8), (s * 4.4, dy * .8, peak - .4), (s * .6, -dy * .4, peak), (-s * 2.0, dy * .3, peak - .3)], 12)
            out.append(tube('t', P, np.linspace(r, r * .42, 12), trunkbark(11 + k + s), 7, caps=False))
        for i in range(5):
            a = i / 5 * TAU; d = V(math.cos(a) * .8, math.sin(a), 0); b = V(s * 8.6, 0, 0)
            out.append(tube('r', bez([b + d * .3 + V(0, 0, 2.2), b + d * 1.2 + V(0, 0, .6), b + d * 2.3 + V(0, 0, -.2)], 6), [.42, .36, .28, .2, .13, .05], trunkbark(2), 6, caps=False))
        out += leafclump((s * 8.0, 0, 9.6), 1.9, 7, g, '#1d5e28', '#80c030')
        out += leafclump((s * 4.2, .3, 12.0), 1.7, 6, g, '#24682a', '#9ccc34')
        out.append(shelf((s * 6.6, -.9, 3.6), (-s * .5, -1, 0), .55)); out.append(shelf((s * 6.7, -.9, 3.0), (-s * .4, -1, 0), .4))
        for i in range(5):
            out.append(frond((s * 7.4, -.6, 7.4), -math.pi / 2 + (i - 2) * .75, .4, 1.6, .28, 1.5, '#2a701e', '#96ce32', n=5))
    out += leafclump((0, 0, 11.6), 1.8, 7, g, '#1d5e28', '#86c232')
    for i, x in enumerate((-5.4, -4.3, -2.9, -1.2, .4, 2.1, 3.5, 4.8, 5.5)):
        low = 7.7 + g.uniform(0, 1.0) + (i % 2) * .4
        out += vine([(x, g.uniform(-.6, .6), 10.3), (x + .25, -.3, (10.3 + low) / 2), (x, -.2, low)], .05, i + 60, 4, size=.46, flower='#ff3d86' if i % 3 == 0 else None)
    return out


def volcano():
    """far silhouette: smoking cone, streaked with glowing lava"""
    seg = 64; th = np.arange(seg) / seg * TAU
    prof = [(96, 0), (74, 10), (54, 22), (40, 34), (29, 46), (21, 57), (15.5, 66), (13, 70), (10.5, 67), (8, 61), (0.5, 60)]
    def radius(a, i):
        r = prof[i][0]; p = np.c_[np.cos(a) * 3, np.sin(a) * 3, np.full(len(a), i * .35)]
        return r * (1 + .13 * noise(p, 1.2, 5) + (.07 * np.abs(np.sin(a * 9 + 2 * noise(p, 1, 2)))) * (i < 7))
    R = []
    for i, (r, z) in enumerate(prof):
        rr = radius(th, i)
        zz = z + (3.2 * noise(np.c_[np.cos(th) * 4, np.sin(th) * 4, th * 0], 1, 9) if 5 < i < 9 else 0)
        R.append(np.c_[rr * np.cos(th), rr * np.sin(th) * .85, np.broadcast_to(zz, seg)])
    R = np.array(R)
    c = mix(H('#2f6a3a'), H('#1f4a3c'), smooth(-.3, .4, noise(R, .09, 2)))
    c = mix(c, H('#6a4a52'), smooth(20, 40, R[..., 2] + 8 * noise(R, .12, 3)))
    c = mix(c, H('#3a2638'), smooth(48, 62, R[..., 2]))
    c = np.concatenate([c, np.zeros(c.shape[:2] + (1,))], -1)
    c[8:, :] = glow(H('#ff7a14'), 1.0)
    out = [rings('cone', R, c, caps=False)]
    g = np.random.default_rng(37)
    for k, (a0, z_end, w) in enumerate(((-1.75, 16, 2.0), (-1.2, 34, 1.5), (-2.25, 30, 1.3), (-.55, 44, 1.0), (-2.9, 40, .9), (-1.5, 46, .8))):
        pts, rad = [], []
        for j, t in enumerate(np.linspace(0, 1, 16)):
            z = 69 - (69 - z_end) * t
            i = next(i for i in range(7) if prof[i][1] <= z <= prof[i + 1][1])
            u = (z - prof[i][1]) / (prof[i + 1][1] - prof[i][1])
            a = a0 + .13 * math.sin(t * 8 + k * 2) * t + g.uniform(-.015, .015)
            r = radius(V(a), i)[0] * (1 - u) + radius(V(a), i + 1)[0] * u
            pts.append((math.cos(a) * (r + .5), math.sin(a) * (r + .5) * .85, z)); rad.append(w * (1 - .75 * t) + .15)
        out.append(tube('lava', pts, rad, lambda R, kk: np.concatenate([mix(H('#ffd23a'), H('#e8320c'), smooth(0, .8, kk)), (np.full(kk.shape, 0.) + 1)[..., None] - .25 * kk[..., None]], -1), 4, caps=False))
    return out


def ridge():
    """far silhouette: a jungle-clad massif with a waterfall"""
    out = []
    def col(p, n):
        c = mix(H('#1f5a40'), H('#4c8c3c'), smooth(-.3, .6, noise(p, .12, 4) + n[:, 2] * .4))
        return mix(c, H('#8a6a58'), smooth(.45, .1, n[:, 2]) * smooth(-.1, .3, noise(p, .07, 9)))
    for c, r, s in (((-30, 0, 6), (30, 20, 22), 51), ((0, 4, 10), (26, 20, 40), 52), ((28, -2, 4), (34, 22, 26), 53), ((56, 4, 0), (24, 16, 16), 54), ((-58, 0, 0), (22, 14, 14), 55)):
        out.append(rock('m', c, r, col, s, 5, 3, .3, False))
    bpy.context.view_layer.update()
    trees = [BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()) for o in out]
    def top(x, y):
        z = [h.z for h in (t.ray_cast(Vector((x, y, 90)), Vector((0, 0, -1)))[0] for t in trees) if h is not None]
        return max(z) if z else 0
    g = np.random.default_rng(41)
    for i in range(20):
        x = g.uniform(-60, 62); y = g.uniform(-8, 4); z = top(x, y)
        out.append(rock('tc', (x, y, z + 1), (g.uniform(3, 5), 3.5, g.uniform(2.6, 4.6)), H('#2a6438') if i % 2 else H('#3c7a3a'), i, 0, 2, .35, False))
    pts = []
    for z in np.linspace(34, 2, 12):
        hits = [h.y for h in (t.ray_cast(Vector((4, -90, z)), Vector((0, 1, 0)))[0] for t in trees) if h is not None]
        if hits: pts.append((4 + .8 * math.sin(z * .4), min(hits) - .6, z))
    out.append(tube('fall', pts, np.linspace(.9, 2.4, len(pts)), glow(H('#e4fbff'), .35), 5))
    return out


def longneck():
    """body, legs and tail of a grazing sauropod; the neck is separate so it can sway"""
    f = Field((-3.2, -3.4, -.3), (3.2, 8.4, 6.4), .14)
    f.ball((0, 0, 3.5), (1.55, 2.3, 1.6), .2); f.ball((0, -1.2, 3.8), (1.25, 1.3, 1.35), .6)
    f.limb((0, 1.6, 3.6), (.3, 4.4, 2.4), 1.05, .5, .6); f.limb((.3, 4.4, 2.4), (1.2, 6.2, 1.2), .5, .24, .25); f.limb((1.2, 6.2, 1.2), (2.3, 7.4, 1.0), .24, .08, .12)
    for x, y in ((-1.05, -1.3), (1.05, -1.5), (-1.1, 1.3), (1.1, 1.0)):
        f.limb((x * .85, y, 3.0), (x, y - .1, 1.4), .7, .42, .3); f.limb((x, y - .1, 1.4), (x, y - .05, .25), .42, .38, .15); f.ball((x, y - .15, .2), (.48, .52, .28), .12)

    def skin(p, n):
        c = mix(H('#b06a3c'), H('#d8914c'), smooth(-.4, .4, noise(p, .9, 2)))
        c = mix(c, H('#6e3a30'), smooth(.1, .5, np.sin(p[:, 1] * 3 + noise(p, .6, 3) * 2)) * smooth(3.2, 4.6, p[:, 2]))
        return mix(c, H('#f4cf94'), smooth(3.2, 1.8, p[:, 2]) * smooth(1.5, .5, np.abs(p[:, 0])) * .9)
    return [f.mesh('body', skin, 2200)]


def longneckHead():
    """origin at the base of the neck"""
    f = Field((-1.0, -5.4, -1.0), (1.0, 1.0, 5.2), .11)
    pts = [(0, .3, 0), (0, -1.2, .8), (0, -2.0, 2.2), (0, -2.6, 3.6)]
    for (a, b), (ra, rb) in zip(zip(pts, pts[1:]), ((.85, .6), (.6, .42), (.42, .3))): f.limb(a, b, ra, rb, .3)
    f.ball((0, -3.0, 3.95), (.42, .62, .4), .25); f.ball((0, -3.55, 3.75), (.3, .42, .24), .2)

    def skin(p, n):
        c = mix(H('#b06a3c'), H('#d8914c'), smooth(-.4, .4, noise(p, .9, 2)))
        c = mix(c, H('#6e3a30'), smooth(.2, .6, np.sin(p[:, 2] * 4.5)) * smooth(.0, .5, n[:, 1] + n[:, 2] * .3))
        return mix(c, H('#f4cf94'), smooth(.1, -.5, n[:, 1] * .7 + n[:, 2]) * .9)
    out = [f.mesh('neck', skin, 1100)]
    for s in (-1, 1):
        out.append(ball('e', (s * .35, -3.2, 4.08), (.12, .12, .13), H('#fff6dc'), 8, 6))
        out.append(ball('p', (s * .45, -3.25, 4.07), (.05, .07, .08), H('#160a06'), 8, 6))
    out += vine([(-.35, -3.85, 3.66), (0, -4.0, 3.55), (.4, -3.8, 3.2), (.5, -3.7, 2.7)], .05, 2, 8, size=.42)
    return out


# ================================================================ build
SCENERY = ('treefern', 'cycad', 'fern', 'grass', 'shrub', 'thicket', 'bigleaf', 'horsetail', 'nest', 'giant', 'canopy', 'cliff', 'rootarch', 'volcano', 'ridge', 'longneck', 'longneckHead')
BUILD = {n: globals()[n] for n in HAZARDS + SCENERY}
# ambient occlusion (distance, strength)
AO = {'slab': (.6, .5), 'ribs': (.3, .45), 'wagon': (.6, .6), 'log': (.35, .55), 'saguaro': (.5, .6), 'boulder': (.7, .6), 'barrel': (.35, .55), 'prickly': (.3, .5), 'ptero': (.15, .35),
      'treefern': (.8, .4), 'cycad': (.6, .45), 'fern': (.4, .4), 'grass': (.3, .3), 'shrub': (.8, .5), 'thicket': (2.5, .55), 'bigleaf': (.6, .4), 'horsetail': (.4, .4), 'flowers': (.3, .35), 'nest': (.35, .55),
      'giant': (1.6, .5), 'canopy': (1.6, .45), 'cliff': (3, .6), 'rootarch': (1.4, .5), 'volcano': (10, .35), 'ridge': (12, .55), 'longneck': (1.5, .55), 'longneckHead': (.9, .4)}


def report(objs):
    bpy.context.view_layer.update()
    for o in objs:
        P = np.array([o.matrix_world @ v.co for v in o.data.vertices])
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        extra = f' min z between posts {P[(np.abs(P[:, 0]) < 3.7) & (P[:, 2] > .5), 2].min():.3f}' if o.name == 'ribs' else ''
        print('MODEL', o.name, tris, 'tris  x', np.round([P[:, 0].min(), P[:, 0].max()], 2), 'y', np.round([P[:, 1].min(), P[:, 1].max()], 2), 'z', np.round([P[:, 2].min(), P[:, 2].max()], 2), extra)


def build(name):
    before = set(bpy.data.objects)
    result = BUILD[name]()
    if name == 'ptero':
        objs = result
    else:
        o = join(name, [x for x in bpy.data.objects if x not in before])
        if name in SIZE:
            co = np.array([v.co for v in o.data.vertices]); lo, hi = co.min(0), co.max(0)
            lo[2] = max(lo[2], 0)
            o.data.transform(Matrix.Diagonal((*(np.array(SIZE[name]) / (hi - lo)), 1))); o.data.update()
        objs = [o]
    bpy.context.view_layer.update()
    d, s = AO.get(name, (.4, .5))
    ao(objs, d, s, rays=18, ground=name not in ('ptero', 'longneckHead'))
    report(objs)
    bpy.data.libraries.write(os.path.join(CACHE, name + '.blend'), set(objs))
    return objs


def show(name, objs):
    P = np.array([o.matrix_world @ v.co for o in objs for v in o.data.vertices])
    lo, hi = P.min(0), P.max(0); c = (lo + hi) / 2; r = np.linalg.norm(hi - lo) / 2
    d = V(.75, -1, .45) if name in SCENERY else V(.45, -1, .35)
    preview(objs, f'dino/{name}.png', tuple(c + unit(d) * r * 3.1), tuple(c), (560, 460), 50)


def pack():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)   # or appended names get .001 suffixes
    objs = []
    for n in HAZARDS + SCENERY:
        with bpy.data.libraries.load(os.path.join(CACHE, n + '.blend')) as (src, dst): dst.objects = src.objects
        for o in dst.objects: bpy.context.scene.collection.objects.link(o)
        objs += dst.objects
    bpy.context.view_layer.update()
    export('era-dino.glb', objs)


names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else list(BUILD) + ['pack']
for n in names:
    if n == 'pack': pack()
    else:
        objs = build(n)
        if os.environ.get('NOPREVIEW') != '1': show(n, objs)
