"""Outfits, one set per era for every dinosaur.  blender -b --factory-startup --python blender/outfits.py [-- species.. [pics]]
No argument builds all six: assets/outfits.glb (Pip) and assets/outfits-<id>.glb.  'pics' adds contact sheets in shots/dinos-b/.
Node names are <era>_<bone> (rigid on that bone) or <era>_cape1..3 (a jointed cape; the node origin is its hinge).
The clothes are modelled on Pip, then re-fitted to the others by ray casting onto both bodies."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from mathutils import Matrix, Euler

V = lambda *a: np.array(a, float)
rad = math.radians

ORDER = ('pip', 'raptor', 'trex', 'trike', 'stego', 'para')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
BODY = TREE = None


def tree_of(objs):
    V_, F = [], []
    for o in objs:
        base = len(V_); mw = o.matrix_world
        V_ += [mw @ v.co for v in o.data.vertices]; F += [[base + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(V_, F)


def load(file):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets', file))
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        for m in list(o.modifiers): o.modifiers.remove(m)
    bpy.context.view_layer.update()
    return {o.name: o for o in new}


def surface(c, d, far=.5):
    """distance from the inside point c to the skin going along d"""
    hit = TREE.ray_cast(Vector(c), Vector(d).normalized(), 2.0)
    return far if hit[0] is None else min(hit[3], far)


# ---------------------------------------------------------------- shapes
def sheet(name, pts, colour, flat=False, wrap=False):
    """surface through a grid of points pts[i][j]; the colour function gets (positions, normals)"""
    n, m = len(pts), len(pts[0]); v = [p for row in pts for p in row]; f = []
    for i in range(n if wrap else n - 1):
        k = (i + 1) % n
        for j in range(m - 1): f.append((i * m + j, k * m + j, k * m + j + 1, i * m + j + 1))
    return make(name, v, f, colour, flat)


def tube(name, pts, radii, colour, seg=8, up=None, closed=False, flat=False):
    pts = [Vector(p) for p in pts]; n = len(pts); v, f = [], []
    radii = radii if isinstance(radii, list) else [radii] * n
    for i, p in enumerate(pts):
        t = (pts[(i + 1) % n if closed else min(i + 1, n - 1)] - pts[(i - 1) % n if closed else max(i - 1, 0)]).normalized()
        u = Vector(up(i)) if up else (Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((0, 1, 0)))
        a = t.cross(u).normalized(); b = a.cross(t).normalized()
        r = radii[i] if isinstance(radii[i], tuple) else (radii[i], radii[i])
        v += [p + a * math.cos(2 * math.pi * k / seg) * r[0] + b * math.sin(2 * math.pi * k / seg) * r[1] for k in range(seg)]
    for i in range(n if closed else n - 1):
        for k in range(seg):
            a, b = i * seg, (i + 1) % n * seg; f.append((a + k, a + (k + 1) % seg, b + (k + 1) % seg, b + k))
    if not closed: f += [tuple(range(seg))[::-1], tuple(range((n - 1) * seg, n * seg))]
    return make(name, v, f, colour, flat)


def ball(name, c, axes, colour, seg=12, rings=8):
    """ellipsoid; axes: radii, or a 3x3 of scaled local axes as columns"""
    A = np.diag(axes) if np.ndim(axes) == 1 else np.asarray(axes)
    v, f = [(0, 0, 1)], []
    for i in range(1, rings):
        a = math.pi * i / rings
        v += [(math.sin(a) * math.cos(2 * math.pi * k / seg), math.sin(a) * math.sin(2 * math.pi * k / seg), math.cos(a)) for k in range(seg)]
    v.append((0, 0, -1)); last = len(v) - 1
    for k in range(seg):
        k2 = (k + 1) % seg; f.append((0, 1 + k, 1 + k2)); f.append((last, 1 + (rings - 2) * seg + k2, 1 + (rings - 2) * seg + k))
        for i in range(rings - 2):
            a = 1 + i * seg; f.append((a + k, a + seg + k, a + seg + k2, a + k2))
    return make(name, np.array(v) @ A.T + c, f, colour)


def basis(n, up=(0, 0, 1)):
    n = Vector(n).normalized(); u = Vector(up); u = (u - n * u.dot(n)).normalized(); r = u.cross(n).normalized()
    return np.array(r), np.array(u), np.array(n)


# ---------------------------------------------------------------- fitted to the head
HC = V(0, -.60, 1.48)


def head_dir(az, el):                      # az 0 = face, pi = back of the head
    return V(math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))


def head_point(az, el, off):
    d = head_dir(az, el)
    r = surface(HC, d, .42 if d[2] > .2 else .31 if d[2] > -.2 else .27)      # the brows stand proud
    return HC + d * (max(r, .22) + off)


def skull(name, edge, off, colour, na=32, ne=7, top=rad(88), flat=False):
    """a cap over the head from the crown down to elevation edge(az); off(az, t) is the clearance, t 0 crown .. 1 rim"""
    rows = []
    for i in range(na):
        az = 2 * math.pi * i / na
        rows.append([head_point(az, top + (edge(az) - top) * j / ne, off(az, j / ne)) for j in range(ne + 1)])
    o = sheet(name, rows, colour, flat, wrap=True)
    cap = ball(name + 'top', head_point(0, rad(90), off(0, 0)) - V(0, 0, .012), (.05, .05, .018), colour, 10, 5)
    return [o, cap]


def rim(name, edge, off, r, colour, na=28, seg=6):
    pts = [head_point(a, edge(a), off) for a in np.linspace(0, 2 * math.pi, na, endpoint=False)]
    return tube(name, pts, r, colour, seg, lambda i: pts[i] - HC, True)


def by_az(*keys):
    """elevation (degrees) keyed on degrees away from the face"""
    x, y = zip(*keys)
    return lambda az: rad(float(np.interp(abs((math.degrees(az) + 180) % 360 - 180), x, y)))


# ---------------------------------------------------------------- fitted round the neck
NECK_A, NECK_B = Vector((0, -.36, 1.10)), Vector((0, -.48, 1.36))
AXIS = np.array((NECK_B - NECK_A).normalized())


def neck_point(a, h, off, far=.34):
    """a: angle round the neck, 0 = left (+x), 90 = back; h: height along the neck from its middle"""
    c = V(0, -.42, 1.23) + AXIS * h
    e1 = V(1, 0, 0); e2 = np.cross(e1, AXIS); e2 = e2 / np.linalg.norm(e2)
    if e2[1] < 0: e2 = -e2                                   # towards the back
    d = e1 * math.cos(a) + e2 * math.sin(a)
    return c + d * (surface(c, d, far) + off), d


def mantle(name, hi, lo, off, colour, n=34, m=6, droop=.03, flare=.03):
    """a wide collar lying over the shoulders"""
    rows = []
    for i in range(n):
        a = 2 * math.pi * i / n; front = max(0, -math.sin(a)); row = []
        for j in range(m + 1):
            t = j / m; h = hi + (lo - hi) * t - droop * front * t
            p, d = neck_point(a, h, off + flare * t, .30)
            row.append(p)
        rows.append(row)
    return sheet(name, rows, colour, wrap=True)


def stripes(colours, fn):
    cols = np.array([hexc(c) for c in colours])
    return lambda P, N: cols[np.floor(fn(P)).astype(int) % len(cols)]


def bands(o, lo, hi, m, colours):
    """colour a swept grid by its cross rows: vertex j of each column"""
    cols = [hexc(c) for c in colours]
    at = o.data.color_attributes['Col']
    for poly in o.data.polygons:
        j = min(o.data.loops[k].vertex_index % (m + 1) for k in poly.loop_indices)
        for k in poly.loop_indices: at.data[k].color = (*cols[j % len(cols)], 1)
        poly.use_smooth = True


def recolour(o, fn):
    """paint a fitted part by the face's own centre, so borders stay crisp"""
    at = o.data.color_attributes['Col']
    for p in o.data.polygons:
        c = fn(np.array(p.center))
        for k in p.loop_indices: at.data[k].color = (*c[:3], 1 - (c[3] if len(c) > 3 else 0))


# ---------------------------------------------------------------- capes: three hinged panels flowing back
def cape(era, colour, trim, lining, z0=1.265, y0=.015, length=.66, w0=.20, w1=.36, lift=.10, ragged=0.0):
    nx, per = 10, 3
    def at(u, t):                              # u -1..1 across, t 0..1 from the shoulders to the hem
        w = w0 + (w1 - w0) * t ** .8
        y = y0 + length * t - .05 * (u * u) * (1 - t)
        z = z0 + lift * t - .10 * u * u * (.35 + .65 * t) + .022 * math.sin(u * 7.5 + .6) * t + .012 * math.sin(t * 9) * t
        if t > .99: y += ragged * (abs(math.sin(u * 8.3)) - .5) + .03 * u * u
        return V(u * w, y, z)
    parts = []
    for k in range(3):
        t0, t1 = k / 3, (k + 1) / 3
        rows = [[at(u, t0 + (t1 - t0) * j / per) for j in range(per + 1)] for u in np.linspace(-1, 1, nx + 1)]
        o = sheet('%s_cape%d' % (era, k + 1), rows, hexc(colour))
        def paint_(c, k=k):
            t = (c[1] - y0) / length; u = c[0] / (w0 + (w1 - w0) * max(t, 0) ** .8)
            if k == 2 and t > .88: return hexc(trim)
            return mix(hexc(colour), hexc(lining), .55 * max(0, math.sin(u * 7.5 + 2.2)))
        recolour(o, paint_)
        edges = [tube('e', [at(s, t0 + (t1 - t0) * j / per) for j in range(per + 1)], .012, hexc(trim), 5) for s in (-1, 1)]
        if k == 0:
            edges.append(tube('bar', [at(u, 0) + V(0, 0, .006) for u in np.linspace(-1, 1, 7)], .024, hexc(trim), 6))
        o = join(o.name, [o] + edges)
        hinge = V(0, at(0, t0)[1], at(0, t0)[2])
        o.data.transform(Matrix.Translation(-Vector(hinge))); o.location = hinge
        parts.append(o)
    return parts


# ================================================================ ancient: sun-cloth headdress and broad collar
def ancient():
    gold, deep, lapis, turq, red = '#ffc53a', '#d98d14', '#2447b8', '#27c2b4', '#c8402c'
    edge = by_az((0, 45), (30, 42), (55, 34), (80, 5), (110, -22), (180, -34))
    head = skull('cloth', edge, lambda a, t: .040 + .030 * t * t * (1 - math.cos(a)) / 2, hexc(gold), 30, 9)
    bands(head[0], 0, 1, 9, [gold, gold, lapis, gold, lapis, gold, lapis, gold, lapis])
    head.append(rim('band', edge, .047, .022, hexc(deep), 30))
    # the cloth falls in two broad lappets behind the cheeks
    for s in (1, -1):
        rows = []
        for i in range(5):
            u = i / 4; row = []
            for j in range(8):
                t = j / 7
                y = -.60 + .17 * u + .02 * t - .06 * t * (1 - u)
                x = s * (.305 + .045 * math.sin(math.pi * u) + .035 * math.sin(math.pi * t) - .06 * t * t)
                z = 1.56 - .38 * t - .025 * u * t
                row.append(V(x, y, z))
            rows.append(row)
        o = sheet('lappet', rows, hexc(gold))
        recolour(o, lambda c: hexc(lapis) if math.floor((1.56 - c[2]) / .055) % 2 else hexc(gold))
        head.append(o)
        head.append(tube('hem', [rows[i][-1] for i in range(5)], .018, hexc(deep), 6))
    # a sun disc on the brow and a little rearing crest over it
    p = head_point(0, rad(50), .075); r, u, n = basis(head_dir(0, rad(30)))
    M = lambda a, b, c: np.array([r * a, u * b, n * c]).T
    head.append(ball('sunrim', p, M(.085, .085, .022), hexc(gold), 16, 7))
    head.append(ball('sun', p + n * .016, M(.050, .050, .022), glow(hexc('#ff5a2a'), .45), 12, 6))
    for s in (1, -1):
        head.append(tube('wing', [p + r * s * .06, p + r * s * .14 + u * .012, p + r * s * .20 + u * .055], [(.020, .030), (.015, .022), (.003, .004)], hexc(gold), 6))
    ridge = [head_point(0, rad(e), .072) for e in (62, 78, 90)] + [head_point(math.pi, rad(e), .072) for e in (75, 58, 40)]
    head.append(tube('ridge', ridge, [(.018, .012), (.030, .022), (.032, .024), (.030, .022), (.024, .016), (.010, .008)], hexc(gold), 8))
    # collar: rings of gold, lapis, turquoise and red with gold beads round the outer edge
    col = mantle('collar', .03, -.17, .028, hexc(gold), 30, 6, .05, .055)
    bands(col, 0, 1, 6, [gold, lapis, gold, turq, red, gold])
    beads = []
    for i in range(22):
        a = 2 * math.pi * i / 22; front = max(0, -math.sin(a))
        p, d = neck_point(a, -.19 - .05 * front, .085, .30)
        beads.append(ball('bead', p, (.028, .028, .036), hexc(gold if i % 2 else turq), 5, 4))
    inner = [neck_point(a, .035, .038, .30)[0] for a in np.linspace(0, 2 * math.pi, 22, endpoint=False)]
    return [('head', head), ('chest', [col, tube('torc', inner, .024, hexc(deep), 6, None, True)] + beads)]


# ================================================================ medieval: helmet, plume, red cape
def medieval():
    steel, light, dark, gold, red = '#aab6c8', '#dfe7f2', '#59647a', '#f4bc3c', '#d8262f'
    edge = by_az((0, 46), (30, 43), (52, 32), (72, -8), (100, -20), (180, -30))
    head = skull('dome', edge, lambda a, t: .042 + .014 * t ** 4, hexc(steel), 30, 7)
    for o in head: recolour(o, lambda c: mix(hexc(dark), mix(hexc(steel), hexc(light), smooth(1.66, 1.84, c[2])), smooth(1.45, 1.62, c[2])))
    head.append(rim('brow', edge, .058, .024, hexc(gold), 28))
    for a in (-150, -115, -80, -45, 45, 80, 115, 150, 180):
        head.append(ball('rivet', head_point(rad(a), edge(rad(a)) + rad(10), .058), (.020,) * 3, hexc(gold), 5, 4))
    for s in (1, -1):                                    # round ear guards
        p = head_point(rad(98) * s, rad(2), .07); r, u, n = basis(head_dir(rad(98) * s, rad(5)))
        head.append(ball('ear', p, np.array([r * .082, u * .082, n * .030]).T, hexc(dark), 11, 5))
        head.append(ball('boss', p + n * .03, np.array([r * .032, u * .032, n * .022]).T, hexc(gold), 8, 5))
    ridge = [head_point(0, rad(e), .062) for e in (48, 62, 76, 90)] + [head_point(math.pi, rad(e), .062) for e in (74, 56, 38, 18)]
    head.append(tube('ridge', ridge, [(.020, .026)] * 7 + [(.006, .008)], hexc(gold), 7))
    # the plume: a fan of feathers out of a gold socket, arching back
    base = head_point(0, rad(84), .07)
    head.append(tube('socket', [base, base + V(0, .012, .060)], [.040, .030], hexc(gold), 10))
    s0 = base + V(0, .012, .050)
    for k, (dx, high, back, col) in enumerate(((0, .155, .34, red), (.04, .12, .37, '#f04a3a'), (-.04, .12, .37, '#f04a3a'),
                                               (.018, .065, .40, '#a8141f'), (-.018, .065, .40, '#a8141f'), (0, .11, .42, red))):
        a, b, c = s0, s0 + V(dx * .6, back * .25, high * 1.35), s0 + V(dx * 1.6, back, high * .25 - .03)
        pts = [a + (b - a) * t + ((b + (c - b) * t) - (a + (b - a) * t)) * t for t in np.linspace(0, 1, 8)]
        head.append(tube('feather', pts, [(.016, .02), (.04, .042), (.052, .055), (.056, .058), (.052, .052), (.042, .040), (.026, .024), (.003, .003)], hexc(col), 5))
    col = mantle('mantle', .0, -.15, .030, hexc(red), 34, 5, .04, .05)
    bands(col, 0, 1, 5, [red, red, red, red, gold])
    clasps = [ball('clasp', neck_point(rad(a), -.08, .085, .30)[0], (.034, .034, .034), hexc(gold), 6, 4) for a in (-35, -145)]
    return [('head', head), ('chest', [col] + clasps)] + [('cape', cape('medieval', red, gold, '#8e1220', length=.74, w1=.50, lift=.03))]


# ================================================================ frontier: wide hat and a blue bandana
def frontier():
    felt, felt2, band, gold, blue, blue2 = '#a8682f', '#8a5122', '#3b2418', '#ffc53a', '#2f6fd0', '#1d4a94'
    tilt = Matrix.Translation((0, -.56, 1.695)) @ Matrix.Rotation(rad(-9), 4, 'X')      # pushed back on his head
    T = lambda x, y, z: np.array(tilt @ Vector((x, y, z)))
    na = 30
    brim = []
    for i in range(na):
        a = 2 * math.pi * i / na; c, s = math.cos(a), math.sin(a); row = []
        for j in range(6):
            t = j / 5
            rx, ry = .165 + (.385 - .165) * t, .185 + (.40 - .185) * t
            z = .105 * c * c * t ** 2.2 - .03 * s * s * t ** 1.5 - .004            # sides rolled up, front and back dipped
            row.append(T(c * rx, s * ry, z))
        brim.append(row)
    hat = [sheet('brim', brim, hexc(felt), wrap=True), tube('lip', [r[-1] for r in brim], .017, hexc(felt2), 6, None, True)]
    crown = []
    for i in range(na):
        a = 2 * math.pi * i / na; c, s = math.cos(a), math.sin(a); row = []
        for j, (rx, ry, z) in enumerate(((.182, .205, -.01), (.176, .198, .055), (.162, .190, .14), (.150, .180, .195), (.115, .145, .222), (.055, .09, .205), (.0, .0, .192))):
            z2 = z - (.035 * math.exp(-(c * c) * 7) if j >= 4 else 0)
            row.append(T(c * rx, s * ry, z2))
        crown.append(row)
    hat.append(sheet('crown', crown, hexc(felt), wrap=True))
    hat.append(tube('hatband', [T(math.cos(a) * .183, math.sin(a) * .204, .040) for a in np.linspace(0, 2 * math.pi, na, endpoint=False)], (.012, .032), hexc(band), 8, lambda i: (0, 0, 1), True))
    r, u, n = basis((0, -1, .1))
    for k in range(5):                                    # a little star on the band
        a = 2 * math.pi * k / 5
        d = r * math.sin(a) + u * math.cos(a)
        hat.append(tube('star', [T(0, -.212, .045), T(0, -.214, .045) + d * .052], [(.017, .008), (.002, .002)], hexc(gold), 4))
    # bandana: rolled band over the old scarf, a big dotted kerchief on the chest, knot and tails at the side
    ring = [neck_point(a, .022 - .045 * max(0, -math.sin(a)), .062, .30)[0] for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)]
    chest = [tube('roll', ring, (.040, .052), hexc(blue), 8, lambda i: ring[i] - V(0, -.42, 1.23), True)]
    rows = []
    for i in range(11):
        u_ = -1 + i / 5; a = rad(-90 + u_ * 74); row = []
        for j in range(7):
            t = j / 6
            h = -.02 - t * (.30 * (1 - abs(u_) ** 1.25) + .025)
            p, d = neck_point(a, h, .062 + .012 * math.sin(math.pi * t), .34)
            row.append(p)
        rows.append(row)
    kerchief = sheet('kerchief', rows, hexc(blue))
    chest.append(kerchief)
    chest.append(tube('edge', [r_[-1] for r_ in rows], .012, hexc('#f4ead8'), 5))
    for i in (2, 4, 6, 8):
        for j in (2, 4):
            p = rows[i][j]; _, d = neck_point(rad(-90 + (-1 + i / 5) * 74), -.1, 0)
            chest.append(ball('dot', p + d * .006, (.016, .016, .016), hexc('#f4ead8'), 6, 4))
    knot, d = neck_point(rad(12), -.01, .10, .30)
    tails = [ball('knot', knot, (.062, .062, .06), hexc(blue2), 10, 7)]
    for dy, dz, dx, w in ((.30, .02, .17, .074), (.27, -.12, .12, .062)):
        pts = [knot, knot + V(dx * .5, dy * .3, dz * .1 + .015), knot + V(dx * .85, dy * .65, dz * .5), knot + V(dx, dy, dz)]
        tails.append(tube('tie', pts, [(.026, .020), (w * .8, .014), (w, .012), (w * .2, .006)], hexc(blue if dz > 0 else blue2), 6, lambda i: (.5, 0, 1)))
    return [('head', hat), ('chest', chest + tails)]


# ================================================================ modern: backwards cap and big headphones
def modern():
    pink, pink2, white, ink, cyan = '#ff3d77', '#c9205a', '#f6f4f0', '#22243a', '#37e6ff'
    edge = by_az((0, 46), (40, 40), (75, 30), (120, 16), (150, 12), (180, 18))
    head = skull('cap', edge, lambda a, t: .040, hexc(pink), 36, 8)
    for o in head: recolour(o, lambda c: hexc(white) if (abs(c[0]) < .11 and c[1] < -.70) else hexc(pink))
    head.append(rim('capband', edge, .044, .016, hexc(pink2), 36))
    head.append(ball('button', head_point(0, rad(90), .052), (.032, .032, .020), hexc(white), 10, 6))
    # the peak, round at the back
    rows = []
    for i in range(13):
        u = -1 + i / 6; az = math.pi + u * rad(54); row = []
        base = head_point(az, edge(az) + rad(3), .046)
        reach = .23 * math.cos(u * 1.25) ** .7 if abs(u) < 1 else .03
        for j in range(5):
            t = j / 4
            row.append(base + V(-u * .02 * t, reach * t, -.055 * t * t - .030 * u * u * t + .012 * t))
        rows.append(row)
    peak = sheet('peak', rows, hexc(pink))
    head.append(peak)
    head.append(tube('peakedge', [r[-1] for r in rows], .016, hexc(white), 6))
    # headphones over the lot
    for s in (1, -1):
        c = V(s * .345, -.575, 1.545)
        head.append(tube('cushion', [c + V(-s * .055, 0, 0), c], [(.098, .11), (.11, .122)], hexc(ink), 14))
        head.append(tube('shell', [c, c + V(s * .060, 0, 0)], [(.118, .132), (.092, .104)], hexc(white), 14))
        ring = [c + V(s * .064, math.cos(a) * .058, math.sin(a) * .066) for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)]
        head.append(tube('light', ring, .014, glow(hexc(cyan), .85), 6, lambda i: (s, 0, 0), True))
        head.append(ball('hub', c + V(s * .062, 0, 0), (.016, .034, .038), hexc(pink), 8, 6))
    arc = [V(math.sin(a) * .365, -.575, 1.545 + math.cos(a) * .335) for a in np.linspace(-rad(80), rad(80), 17)]
    head.append(tube('bandphones', arc, [(.042, .022)] * 17, hexc(ink), 8, lambda i: arc[i] - V(0, -.575, 1.545)))
    head.append(tube('stripe', [p + (p - V(0, -.575, 1.545)) / np.linalg.norm(p - V(0, -.575, 1.545)) * .024 for p in arc[3:-3]], [(.014, .006)] * 11, hexc(white), 6,
                     lambda i: arc[i + 3] - V(0, -.575, 1.545)))
    return [('head', head)]


# ================================================================ future: light visor and pack fins
def future():
    shell, dark, cyan, mag = '#e9eef8', '#2b3150', '#2ef2ff', '#ff4fd8'
    head = []
    pts = []
    for a in np.linspace(-rad(100), rad(100), 21):
        el = rad(33 - 9 * min(1, abs(a) / rad(100)))
        pts.append(head_point(a, el, .066 if abs(a) < rad(75) else .050))
    out_ = lambda p: (p - HC) / np.linalg.norm(p - HC)
    head.append(tube('visor', pts, [(.020, .052)] * 21, hexc('#1a2a6e'), 8, lambda i: (0, 0, 1)))
    head.append(tube('beam', [p + out_(p) * .024 for p in pts], .016, glow(hexc('#00d8ff'), .9), 6))
    head.append(tube('visortop', [p + V(0, 0, .056) for p in pts], .014, hexc(shell), 5))
    for s in (1, -1):
        p = head_point(rad(104) * s, rad(22), .06); r, u, n = basis(head_dir(rad(104) * s, rad(8)))
        M = lambda a, b, c: np.array([r * a, u * b, n * c]).T
        head.append(ball('pod', p, M(.085, .095, .040), hexc(shell), 12, 7))
        head.append(ball('core', p + n * .034, M(.042, .048, .020), glow(hexc(mag), .9), 10, 6))
        head.append(tube('aerial', [p + u * .05, p + u * .20 + V(s * .05, .10, 0)], [(.030, .012), (.004, .004)], hexc(shell), 6))
    band = [head_point(a, rad(20), .030) for a in np.linspace(rad(108), rad(252), 17)]
    head.append(tube('backband', band, (.020, .012), hexc(dark), 6, lambda i: band[i] - HC))
    head.append(tube('backlight', [p + (p - HC) / np.linalg.norm(p - HC) * .012 for p in band[3:-3]], .009, glow(hexc(mag), .8), 5))
    # two swept fins off the pack, edged with light
    fins = []
    for s in (1, -1):
        root0, root1 = V(s * .17, -.17, 1.20), V(s * .17, .04, 1.42)
        tip0, tip1 = V(s * .54, .12, 1.28), V(s * .62, .26, 1.42)
        rows = [[root0 + (tip0 - root0) * t, root1 + (tip1 - root1) * t] for t in np.linspace(0, 1, 5)]
        rows = [[a, a + (b - a) * .5 + V(0, 0, .014), b] for a, b in rows]
        fin = sheet('fin', rows, hexc(shell)); bands(fin, 0, 1, 2, [shell, '#4a63c8']); fins.append(fin)
        fins.append(tube('lead', [r[0] for r in rows], .024, glow(hexc('#00c2f0'), .9), 7))
        fins.append(tube('trail', [r[-1] for r in rows], .017, hexc(dark), 6))
        fins.append(tube('tipl', [tip0, tip1], .024, glow(hexc('#ff2fc0'), .9), 7))
        fins.append(tube('slash', [rows[1][1] + V(0, 0, .012), rows[3][1] + V(0, 0, .012)], [(.022, .006)] * 2, glow(hexc(cyan), .7), 5))
        fins.append(box('mount', (s * .19, -.07, 1.30), (.035, .085, .06), hexc(dark), (rad(-17), 0, 0), .015))
    fins.append(box('cell', (0, .050, 1.25), (.070, .022, .030), glow(hexc(cyan), .75), (rad(-17), 0, 0), .010))
    collar = [neck_point(a, .0, .060, .30)[0] for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)]
    chest = fins + [tube('collar', collar, (.028, .040), hexc(shell), 8, lambda i: collar[i] - V(0, -.42, 1.23), True),
                    tube('collarlight', [p + (p - V(0, -.42, 1.23)) / np.linalg.norm(p - V(0, -.42, 1.23)) * .030 for p in collar], .010, glow(hexc(cyan), .8), 5, None, True)]
    return [('head', head), ('chest', chest)]


# ================================================================ dunes: hood, goggles and a weathered cloak
def dunes():
    sand, sand2, rust, leather, brass, glass = '#e3c08a', '#c2975f', '#a84a2a', '#4a2c20', '#d6a13c', '#ff9a2a'
    edge = by_az((0, 45), (30, 43), (55, 33), (80, -6), (105, -30), (180, -42))
    back = lambda a: (1 - math.cos(a)) / 2
    folds = lambda a, t: .050 + .045 * t * back(a) + .022 * t * math.sin(a * 6) * back(a) + .075 * back(a) ** 3 * math.sin(math.pi * min(1, t * 1.2))
    head = skull('hood', edge, folds, hexc(sand), 32, 8)
    bands(head[0], 0, 1, 8, [sand, sand, sand, sand, sand, sand, sand2, rust])
    head.append(rim('hoodlip', edge, .066, .030, hexc(rust), 32, 6))
    seam = [head_point(0, rad(e), folds(0, 0) + .006) for e in (66, 90)] + [head_point(math.pi, rad(e), folds(math.pi, t) + .006) for e, t in ((68, .2), (48, .42))]
    head.append(tube('seam', seam, .016, hexc(rust), 5))
    # a soft point of cloth falling off the back
    tip = [head_point(math.pi, rad(44), .10), V(0, -.17, 1.66), V(0, -.08, 1.55), V(0, -.05, 1.50)]
    head.append(tube('point', tip, [(.15, .07), (.10, .05), (.05, .03), (.008, .008)], hexc(sand), 10))
    # goggles pushed up on the hood
    for s in (1, -1):
        c = head_point(rad(25) * s, rad(57), .085); r, u, n = basis(head_dir(rad(20) * s, rad(38)))
        ring = [c + (r * math.cos(a) + u * math.sin(a)) * .078 for a in np.linspace(0, 2 * math.pi, 16, endpoint=False)]
        head.append(tube('goggle', ring, .022, hexc(brass), 7, lambda i: n, True))
        head.append(ball('lens', c - n * .004, np.array([r * .072, u * .072, n * .030]).T, glow(hexc(glass), .35), 12, 6))
        head.append(ball('shine', c + n * .026 + u * .024 + r * .02, (.014, .014, .014), glow((1, .95, .8), .5), 6, 4))
    a, b = head_point(rad(25), rad(57), .085), head_point(-rad(25), rad(57), .085)
    head.append(tube('bridge', [a * .65 + b * .35, b * .65 + a * .35], .018, hexc(brass), 6))
    for s in (1, -1):
        strap = [head_point(rad(a) * s, rad(float(np.interp(a, [38, 70, 112], [57, 40, 18]))), .082) for a in np.linspace(38, 112, 8)]
        head.append(tube('strap', strap, (.028, .012), hexc(leather), 6, lambda i: strap[i] - HC))
    wrap = mantle('wrap', .06, -.17, .040, hexc(sand), 30, 6, .09, .055)
    bands(wrap, 0, 1, 6, [sand, sand2, sand, sand, rust, sand2])
    return [('head', head), ('chest', [wrap])] + [('cape', cape('dunes', '#c99a5c', rust, '#8f5f35', 1.265, .015, .80, .23, .52, .03, .08))]


# ================================================================ refit for the other dinosaurs
# drop: parts (by name) that would hide what makes the species itself
DROP = dict(
    pip=(), trex=(),
    raptor=('socket', 'feather', 'ridge', 'seam', 'button'),
    trike=('peak', 'point', 'backband', 'backlight', 'lappet', 'hem'),
    stego=('fin', 'lead', 'trail', 'tipl', 'slash', 'mount', 'cell'),
    para=('socket', 'feather', 'ridge', 'seam', 'button', 'visortop'))
NO_CAPE = ('stego',)                                  # it would lie right over the plates
ON_BACK = ('fin', 'lead', 'trail', 'tipl', 'slash', 'mount', 'cell')     # they rode on Pip's backpack
AXIS_V = Vector(AXIS)
NE1 = Vector((1, 0, 0)); NE2 = NE1.cross(AXIS_V).normalized()
if NE2.y < 0: NE2 = -NE2
NMID = Vector((0, -.42, 1.23))


class Shell:
    """radius of a body in (angle, height) coordinates, plus a smoothed copy used to move clothes from one body to another"""
    def __init__(s, tree, na, us, ray):
        s.tree, s.ray, s.na, s.us = tree, ray, na, us
        R = np.array([[s.raw(2 * math.pi * i / na, u)[0] for u in us] for i in range(na)])
        for op in (np.max, np.mean, np.mean):
            stack = [np.roll(np.pad(R, ((0, 0), (1, 1)), 'edge'), k, 0)[:, 1 + j:1 + j + len(us)] for k in (-1, 0, 1) for j in (-1, 0, 1)]
            R = op(np.stack(stack), 0)
        s.R = R

    def raw(s, a, u):
        c, d, far = s.ray(a, u)
        hit = s.tree.ray_cast(c, d, 2.0)
        return (far, False) if hit[0] is None or hit[3] > far else (max(hit[3], .12), True)

    def at(s, a, u):
        x = (a / (2 * math.pi)) % 1 * s.na; i = int(x); fx = x - i
        col = lambda k: np.interp(u, s.us, s.R[k % s.na])
        return col(i) * (1 - fx) + col(i + 1) * fx


def move(src, dst, a, u, r):
    """new radius for a point that is r from the axis of the source body"""
    new = r + dst.at(a, u) - src.at(a, u)
    r0, hit0 = src.raw(a, u); r1, hit1 = dst.raw(a, u)
    if hit0 and hit1 and r > r0 - .005: new = max(new, r1 + min(r - r0, .035))        # what was outside stays outside
    return max(new, .05)


def head_ray(hc):
    c = Vector(hc)
    def ray(az, el):
        d = Vector(head_dir(az, el))
        return c, d, .50 if d.z > .2 else .42 if d.z > -.2 else .32
    return ray


def neck_ray(a, h):
    return NMID + AXIS_V * h, NE1 * math.cos(a) + NE2 * math.sin(a), .45


def edit(o, fn):
    """moves every vertex, in world space"""
    loc = o.location
    for v in o.data.vertices: v.co = Vector(fn(Vector(v.co) + loc)) - loc
    o.data.update()


def top_of(tree, y):
    hit = tree.ray_cast(Vector((0, y, 1.56)), Vector((0, 0, -1)), 1.0)     # from below any crest
    return 1.56 - hit[3] if hit[0] is not None else None


FRILL_O, FRILL_BACK = Vector((0, -.485, 1.43)), Vector((0, math.cos(math.radians(31)), -math.sin(math.radians(31))))


def through_frill(p):
    """how far behind Tank's frill (dino_trike.py) a point is"""
    return (p - FRILL_O).dot(FRILL_BACK) + .13 * (p.x / .55) ** 2


class Fit:
    def __init__(f, sid, pip_tree):
        f.sid = sid
        sp = load('dino-%s.glb' % sid)
        f.body, f.gear = sp['body'], sp['gear']
        eye = sp['mark_eyeL'].matrix_world.translation
        f.hc = Vector((0, eye.y + .20, eye.z - .05))              # the middle of the skull, as Pip's HC is to his eyes
        f.tree = tree_of([f.body]); f.back = tree_of([f.body, f.gear]); f.pip = pip_tree
        els = np.linspace(-math.pi / 2, math.pi / 2, 25); hs = np.linspace(-.5, .25, 16)
        f.head0, f.head1 = Shell(pip_tree, 48, els, head_ray(HC)), Shell(f.tree, 48, els, head_ray(f.hc))
        f.neck0, f.neck1 = Shell(pip_tree, 40, hs, neck_ray), Shell(f.tree, 40, hs, neck_ray)
        ys = np.linspace(-.15, .75, 19)
        dz = np.array([(top_of(f.back, y) or 0) - (top_of(pip_tree, y) or 0) if top_of(f.back, y) and top_of(pip_tree, y) else 0 for y in ys])
        dz = np.clip(dz, -.08, .25)
        f.ys, f.dz = ys, np.array([dz[max(0, i - 2):i + 3].max() for i in range(len(dz))])
    def head_point(f, p):
        d = p - Vector(HC); r = d.length; d.normalize()
        az, el = math.atan2(d.x, -d.y), math.asin(max(-1, min(1, d.z)))
        q = f.hc + d * move(f.head0, f.head1, az, el, r)
        if f.sid == 'trike':                                      # nothing may pass through the frill
            over = through_frill(q) + .06
            if over > 0 and q.z > 1.2: q -= FRILL_BACK * over
        return q

    def neck_point(f, p):
        q = p - NMID; h = q.dot(AXIS_V); d = q - AXIS_V * h; r = d.length; d.normalize()
        a = math.atan2(d.dot(NE2), d.dot(NE1))
        return NMID + AXIS_V * h + d * move(f.neck0, f.neck1, a, h, r)

    def on_back(f, p):
        return p + Vector((0, 0, (top_of(f.back, -.02) or 1.2) - (top_of(f.pip, -.02) or 1.14) - .02))

    def cape_point(f, p):
        if f.sid == 'trike': p = Vector((p.x * .82, p.y * .9, p.z))        # a shorter cape, so the saddle still shows
        return p + Vector((0, 0, float(np.interp(p.y, f.ys, f.dz)) + (.015 if p.y > .02 else 0)))

    def parts(f, era, bone, parts):
        base = lambda o: o.name.split('.')[0]
        if bone == 'cape':
            if f.sid in NO_CAPE: return drop(parts)
            for o in parts:
                edit(o, f.cape_point)
            return parts
        keep = []
        for o in parts:
            n = base(o)
            if n.startswith(DROP[f.sid]): drop([o]); continue
            if bone == 'head':
                if n in ('socket', 'feather') and f.sid == 'trike':           # a short upright plume clears the frill
                    root = Vector(head_point(0, rad(84), .07))
                    edit(o, lambda p: root + Vector(((p - root).x * .7, (p - root).y * .28, (p - root).z * .55)))
                edit(o, f.head_point)                # horns and crests simply poke through the cloth
            elif n.startswith(ON_BACK): edit(o, f.on_back)
            else: edit(o, f.neck_point)
            lighten(o); keep.append(o)
        if era == 'future' and bone == 'chest' and f.sid not in NO_CAPE:      # something for the fins to sit on
            z = top_of(f.back, -.02) or 1.2
            keep.append(ball('pod', (0, -.01, z - .01), (.20, .13, .065), hexc('#2b3150'), 14, 8))
            keep.append(ball('podlight', (0, .03, z + .045), (.06, .05, .022), glow(hexc('#2ef2ff'), .8), 8, 5))
        return keep


# painted per face: merging faces would tear their stripes and hems, so these are never thinned
PAINTED = ('cloth', 'collar', 'mantle', 'wrap', 'dome', 'hood', 'cap', 'lappet', 'kerchief', 'fin', 'brim', 'crown', 'peak')


def lighten(o):
    """the game holds six of these files: thin the round one-colour parts"""
    if o.name.split('.')[0].startswith(PAINTED) or len(o.data.polygons) < 24: return
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = .4; bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='d')


def drop(objs):
    for o in objs: bpy.data.objects.remove(o)
    return []


# ================================================================ contact sheets
def look_material(name):
    m = bpy.data.materials.new('look_' + name); m.use_nodes = True
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = name
    nt.links.new(a.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .85
    return m


def pictures(sid, body, gear, nodes):
    colours = dict(pip=('#1fae9f', '#ffe6b0', '#0d5f6e'), raptor=('#ee6a3a', '#ffdfae', '#8e2338'), trex=('#c8434a', '#ffe0b8', '#5e1a35'),
                   trike=('#5b7be0', '#e6ecff', '#2b2f7d'), stego=('#74b04a', '#f7efb5', '#2f6a3a'), para=('#e8a93a', '#fff3cf', '#a13f6b'))[sid]
    at = body.data.color_attributes[0]
    c = np.empty(len(at.data) * 4, np.float32); at.data.foreach_get('color', c); c = c.reshape(-1, 4)
    base, belly, stripe = (hexc(h) for h in colours)
    c[:, :3] = mix(mix(base, belly, c[:, 0]), stripe, c[:, 1]) * c[:, 2:3]; at.data.foreach_set('color', c.ravel())
    shown = [body, gear] + nodes
    for o in shown:
        o.data.materials.clear(); o.data.materials.append(look_material(o.data.color_attributes[0].name))
    os.makedirs(os.path.join(ROOT, 'shots', 'dinos-b'), exist_ok=True)
    tiles = []
    for era in ERAS:
        worn = [o for o in nodes if o.name.startswith(era + '_')]
        for n, cam in (('b', (.9, 4.7, 3.0)), ('f', (-1.7, -4.5, 2.1))):
            file = 'dinos-b/_%s_%s%s.png' % (sid, era, n)
            preview([body, gear] + worn, file, cam, (0, 0, 1.12), (400, 420), 66)
            tiles.append(os.path.join(ROOT, 'shots', file))
    ims = []
    for p in tiles:
        im = bpy.data.images.load(p); w, h = im.size
        a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); ims.append(a.reshape(h, w, 4)); bpy.data.images.remove(im); os.remove(p)
    S = np.concatenate([np.concatenate(ims[i:i + 4], 1) for i in (8, 4, 0)], 0)
    out = bpy.data.images.new('sheet', S.shape[1], S.shape[0], alpha=True); out.pixels.foreach_set(S.ravel())
    out.filepath_raw = os.path.join(ROOT, 'shots', 'dinos-b', 'outfits_%s.png' % sid); out.file_format = 'PNG'; out.save()


# ================================================================ assemble
ERAS = {'ancient': ancient, 'medieval': medieval, 'frontier': frontier, 'modern': modern, 'future': future, 'dunes': dunes}


def build(sid):
    global BODY, TREE
    bpy.ops.wm.read_factory_settings(use_empty=True)
    pip = load('creatures.glb')
    BODY = pip['pip']; TREE = tree_of([BODY])
    made = [(era, fn()) for era, fn in ERAS.items()]
    fit = Fit(sid, TREE) if sid != 'pip' else None
    out = []
    for era, groups in made:
        nodes = []
        for bone, parts in groups:
            if fit: parts = fit.parts(era, bone, parts)
            if bone == 'cape': nodes += parts
            elif parts: nodes.append(join('%s_%s' % (era, bone), parts))
        ao(nodes, dist=.14, strength=.5, ground=False, rays=20)
        tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in nodes)
        top = max((o.matrix_world @ v.co).z for o in nodes for v in o.data.vertices)
        print('OUTFIT', sid, era, tris, 'tris, top', round(top, 3))
        hc, tree = (fit.hc, fit.tree) if fit else (Vector(HC), TREE)
        for o in nodes:                                       # nothing worn on the head may sink into the skin
            if not o.name.endswith('_head'): continue
            pts = [o.matrix_world @ v.co for v in o.data.vertices] + [o.matrix_world @ p.center for p in o.data.polygons]
            deep = []
            for q in pts:
                d = q - hc; n = d.length
                if d.z / n > .45:                             # crown and brow: the region a ray from the middle measures fairly
                    hit = tree.ray_cast(hc, d.normalized(), 2.0)
                    gap = n - (hit[3] if hit[0] is not None else 2.0)
                    if gap < 0 and gap > -.08: deep.append(gap)
            print('SINK', sid, era, len(deep), 'of', len(pts), 'worst', round(float(min(deep, default=0)), 3))
        out += nodes
    file = 'outfits.glb' if sid == 'pip' else 'outfits-%s.glb' % sid
    export(file, out)
    if 'pics' in ARGS:
        pictures(sid, fit.body if fit else BODY, fit.gear if fit else pip['pipgear'], out)


missing = []
for sid in [a for a in ARGS if a in ORDER] or ORDER:
    if sid != 'pip' and not os.path.exists(os.path.join(ROOT, 'assets', 'dino-%s.glb' % sid)):
        print('MISSING assets/dino-%s.glb: no outfits for %s' % (sid, sid)); missing.append(sid); continue
    build(sid)
print('OUTFITS done', 'missing: %s' % missing if missing else '')
