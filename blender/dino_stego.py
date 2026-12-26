"""Spike the stegosaurus -> assets/dino-stego.glb.   blender ... --python blender/dino_stego.py [-- pics]
The plates are the only ORANGE thing in `gear` (hue 8..40 degrees, saturation over .75), so the game can find them and light them."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dino_trike import *

BODY_C, BELLY_C, STRIPE_C = '#74b04a', '#f7efb5', '#2f6a3a'
ARM_OUT = .045
TAIL = [(.10, .86), (.48, .84), (.85, .855), (1.20, .925), (1.50, 1.03)]
TAIL_R = (.265, .20, .14, .09, .05)
RADII = dict(rig.RAD, hips=.33, chest=.30, neck=.17, head=.19, tail1=.23, tail2=.17, tail3=.12, tail4=.07,
             thigh=.175, shin=.095, foot=.068, arm=.078)


MOUTH = dict(mouth=[(-1.20, 1.366), (-.87, 1.360), (-.80, 1.363), (-.73, 1.380), (-.66, 1.42)], corner=-.69, chin=1.235)


def body_field():
    f = Field((-.54, -1.08, -.03), (.54, 1.60, 1.78), .018)
    f.ball((0, -.04, .91), (.33, .36, .31), .01)                        # round belly
    f.ball((0, -.26, 1.02), (.27, .25, .255), .12)
    f.ball((0, .09, .97), (.30, .31, .27), .12)                         # hips ride high: the arched back
    f.limb((0, -.33, 1.09), (0, -.55, 1.40), .165, .125, .09)           # slim neck
    for i in range(4):
        f.limb((0, *TAIL[i]), (0, *TAIL[i + 1]), TAIL_R[i], TAIL_R[i + 1], .07)
    f.ball((0, -.64, 1.475), (.20, .20, .175), .06)                     # small round head
    f.ball((0, -.82, 1.43), (.14, .165, .11), .06)                      # short muzzle
    f.limb((0, -.65, 1.34), (0, -.87, 1.335), .105, .062, .03)
    for x in (1, -1):
        f.ball((.12 * x, -.68, 1.41), (.095, .11, .085), .05)
        f.ball((.11 * x, -.72, 1.61), (.085, .085, .05), .04)
    legs_and_arms(f, 1.05, ARM_OUT)
    common.cut_mouth(f, MOUTH)
    return f


def body_mask(P, N):
    x, y, z = P.T; nx, ny, nz = N.T
    belly = belly_of(P, N, MOUTH)
    # tail rings on the upper half, soft spots on the flanks and leg bands
    stripe = 0
    for c, w in ((.62, .05), (.86, .045), (1.09, .04), (1.30, .034)):
        stripe = np.maximum(stripe, smooth(w + .012, w - .012, np.abs(y + .3 * np.abs(x) - c)))
    stripe = stripe * smooth(-.3, .0, nz)
    side = smooth(.35, .65, np.abs(nx))
    for c, r in (((-.22, 1.07), .055), ((-.04, .95), .07), ((.14, 1.07), .06), ((.27, .90), .05), ((.04, 1.14), .04), ((-.17, .93), .038)):
        d = np.hypot(y - c[0], z - c[1])
        stripe = np.maximum(stripe, smooth(r + .012, r - .012, d) * side * smooth(.19, .25, np.abs(x)))
    stripe = np.maximum(stripe, leg_bands(P, N))
    return np.c_[belly, stripe * (1 - belly), np.ones(len(P))]


def plate(g, y, x, H, W, splay, yaw, name='plate'):
    """a big rounded leaf standing on the back. x: side of the spine; splay: leans outward; yaw: trailing edge swings out,
    so it shows its face to the camera behind"""
    s = 1 if x > 0 else -1
    base = g.outer((x, y, .87), (0, 0, 1), -.035)
    R = Matrix.Rotation(-yaw * s, 3, 'Z')
    # the plate leans along the slope of the back, so tail plates point up and back
    a, b = g.outer((0, y - .08, .87), (0, 0, 1)), g.outer((0, y + .08, .87), (0, 0, 1))
    slope = math.atan2(b.z - a.z, b.y - a.y)
    up = R @ Vector((math.sin(splay) * s, -math.sin(slope) * .6, math.cos(splay))).normalized()
    wide = R @ Vector((0, 1, 0)); wide = (wide - up * wide.dot(up)).normalized()
    nrm = up.cross(wide).normalized()
    lo, mid, hi = hexc('#dc6612'), hexc('#ff7a10'), hexc('#ffa51e')
    NS, NT = 8, 8
    v, f, cols = [], [], []
    def half(q):                                         # half width at height q: narrow foot, broad round top
        return W / 2 * float(np.interp(q, [0, .15, .35, .55, .72, .86, .95, 1.03], [.54, .78, .98, 1.0, .80, .55, .30, .03]))
    qs = [0, .15, .35, .55, .72, .86, .95, 1.03]
    for layer in (1, -1):
        for q in qs:
            for j in range(NT + 1):
                t = -math.cos(math.pi * j / NT)
                th = .036 * (1 - .55 * q) * math.sqrt(max(0, 1 - t * t)) + .009 * (1 - q)
                p = base + up * (q * H) + wide * (t * half(q)) + nrm * (layer * th)
                v.append(p)
                rim = max(abs(t) ** 3, smooth(.7, 1.0, q))
                cols.append(mix(mix(lo, mid, smooth(0, .55, q)), hi, rim * smooth(.15, .45, q)))
    M, L = NT + 1, len(qs)
    ix = lambda l, i, j: l * L * M + i * M + j
    for i in range(L - 1):
        for j in range(NT):
            f.append((ix(0, i, j), ix(0, i + 1, j), ix(0, i + 1, j + 1), ix(0, i, j + 1)))
            f.append((ix(1, i, j), ix(1, i, j + 1), ix(1, i + 1, j + 1), ix(1, i + 1, j)))
        for j in (0, NT): f.append((ix(0, i, j), ix(1, i, j), ix(1, i + 1, j), ix(0, i + 1, j)))
    for j in range(NT):
        for i in (0, L - 1): f.append((ix(0, i, j), ix(0, i, j + 1), ix(1, i, j + 1), ix(1, i, j)))
    o = make(name, v, f, mid)
    at = o.data.color_attributes['Col']
    for loop in o.data.loops: at.data[loop.index].color = (*cols[loop.vertex_index], 1)
    g.add(o, g.near(base))                               # one weight for the whole plate: it never shears
    return max(p.z for p in v)


def plates(g):
    # two rows, staggered: (y, height, width). Biggest over the hips.
    left = [(-.40, .13, .14), (-.20, .24, .23), (.06, .37, .33), (.35, .39, .34), (.64, .29, .27), (.91, .21, .19), (1.14, .14, .13)]
    right = [(-.30, .18, .18), (-.07, .31, .29), (.21, .40, .35), (.50, .35, .31), (.78, .25, .23), (1.03, .175, .16)]
    top = 0
    for row, s in ((left, 1), (right, -1)):
        for y, H, W in row:
            x = .10 * s * float(np.interp(y, [-.4, .1, .6, 1.2], [.6, 1.0, .8, .25]))
            top = max(top, plate(g, y, x, H * 1.46, W * 1.08, math.radians(44), math.radians(38)))
    return top


def thagomizer(g):
    """four long spikes at the end of the tail"""
    ivory, dark, tipc = hexc('#fff0cf'), hexc('#8d8a5c'), hexc('#fffaf0')
    for y, out, rise, back, L in ((1.29, 1.0, .72, .25, .37), (1.45, .85, .55, .55, .38)):
        for s in (1, -1):
            base = g.outer((0, y, float(np.interp(y, [1.2, 1.5], [.925, 1.03]))), (s * .8, 0, .55), -.035)
            d = Vector((out * s, back, rise)).normalized()
            mid = base + d * L * .5 + Vector((0, 0, .012)); tip = base + d * L + Vector((0, .02, .045))
            o = tube('thag', [base, mid, tip], [.060, .040, .004], ivory, 8)
            paint(o, lambda P, N, b=np.array(base), d=np.array(d), L=L: mix(mix(dark, ivory, smooth(.1, .4, (P - b) @ d / L)), tipc, smooth(.7, 1, (P - b) @ d / L)))
            g.add(o, g.near(base))
            g.add(tube('ring', [base + d * .03, base + d * .065], [.062, .055], hexc(STRIPE_C), 8), g.near(base))


def water_bottle(g):
    teal, cap, plum, cream = hexc('#22a7c4'), hexc('#f4ead8'), hexc('#5b2d6e'), hexc('#d9f4f6')
    # belt round the waist
    centres = [Vector((0, -.10 - .16 * (1 - math.cos(a)) / 2, .97)) for a in np.linspace(0, 2 * math.pi, 30, endpoint=False)]     # dips ahead of the thighs
    ring = [g.inner(c, (math.sin(a), 0, math.cos(a)), .014) for c, a in zip(centres, np.linspace(0, 2 * math.pi, 30, endpoint=False))]
    g.add(tube('belt', ring, [(.012, .032)] * 30, plum, 6, lambda i: ring[i] - centres[i], True), None)
    side = g.outer((0, -.08, .90), (1, 0, 0), 0)
    P = Vector((min(side.x + .075, .43), -.07, .84)); hips = {'hips': 1.0}
    at = lambda z: P + Vector((0, 0, z))
    g.add(tube('bottle', [at(-.13), at(-.115), at(.05), at(.085), at(.115), at(.135)], [.055, .082, .082, .062, .036, .034], teal, 14), hips)
    g.add(tube('label', [at(-.07), at(.02)], [.086, .086], cream, 14), hips)
    g.add(tube('cap', [at(.13), at(.175)], [.046, .043], cap, 12), hips)
    g.add(tube('holder', [at(-.105), at(-.085)], [.090, .090], plum, 14), hips)
    g.add(tube('hanger', [g.outer((0, -.10, .98), (1, 0, .15), .02), at(.11) + Vector((.035, 0, 0)), at(.02) + Vector((.084, 0, 0))],
               [(.022, .009)] * 3, plum, 5), hips)


def build():
    set_bones(TAIL, ARM_OUT)
    body = body_field().mesh('body', (1, 1, 1), 8800)
    paint(body, body_mask)
    bw = weights(body, RADII, MOUTH, ARM_OUT); set_weights(body, bw)
    g = Gear(body, bw)
    g.eyes((0, -.66, 1.50), (.64, -.74, .16), (.076, .088, .052), hexc('#2f8f6a'), hexc(STRIPE_C))
    g.mouth(MOUTH, -.97, -.90)
    g.nails(hexc('#fff0cc'), ARM_OUT, .95)
    for x in (1, -1):
        q = g.inner((.02 * x, -.86, 1.47), (.45 * x, -.8, .3))
        g.add(sphere('nostril', q, np.diag((.012, .011, .009)), hexc('#1b1420'), 8, 6), 'head')
    print('PLATES top', round(plates(g), 3))
    thagomizer(g)
    water_bottle(g)
    g.marks['crown'] = (0.0, -.66, 1.65)
    g.marks['tail'] = (0.0, TAIL[-1][0] + .045, TAIL[-1][1] + .02)
    assemble('stego', body, g, (BODY_C, BELLY_C, STRIPE_C), PICS)


if __name__ == '__main__': build()
