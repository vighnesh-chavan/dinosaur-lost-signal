"""Rexy, the T-Rex: huge head and jaw, little teeth, thick neck, barrel body, tiny two-fingered arms, thick tail,
brow ridges, a teal bandana.  blender -b ... --python blender/dino_trex.py [-- back rear34 front side duck swing]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dino_common import *

TAIL = [((0, .08, .88), .31), ((0, .45, .87), .235), ((0, .80, .90), .168), ((0, 1.12, .96), .105), ((0, 1.40, 1.04), .040)]

S = dict(
    id='trex', colours=('#c8434a', '#ffe0b8', '#5e1a35'),
    bones=skeleton(dict(
        head=((0, -.48, 1.36), (0, -1.02, 1.45)), jaw=((0, -.55, 1.34), (0, -1.00, 1.28)),
        arm=((.29, -.42, 1.00), (.42, -.48, .91)), hand=((.42, -.48, .91), (.40, -.61, .90)),
        tail4=((0, 1.12, .98), (0, 1.40, 1.04)))),
    rad=dict(hips=.36, chest=.34, neck=.27, head=.31, jaw=0, tail1=.26, tail2=.20, tail3=.135, tail4=.075,
             thigh=.19, shin=.10, foot=.07, toes=.085, arm=.07, hand=.055),
    armr=.09, armx=.33,
    mouth=[(-1.34, 1.355), (-1.05, 1.335), (-.84, 1.345), (-.70, 1.385), (-.58, 1.445)], corner=-.64, chin=1.11,
    head_region=lambda x, y, z: np.maximum(smooth(1.24, 1.38, z) * smooth(-.46, -.60, y), smooth(1.12, 1.22, z) * smooth(-.64, -.76, y)),
    spine=lambda y: np.interp(y, [-1.0, -.6, -.48, -.3, -.05, .1, .45, .8, 1.12, 1.4], [1.56, 1.60, 1.45, 1.20, 1.04, .98, .92, .95, 1.01, 1.06]),
    bands=[(-.30, .045), (-.11, .050), (.10, .056), (.33, .056), (.57, .054), (.80, .048), (1.02, .042), (1.22, .038)],
    bellyw=.24, headz=1.60, headbars=((-.66, .028), (-.555, .028), (-.45, .026)),
    crown=(0, -.66, 1.79), tailtip=(0, 1.44, 1.045),
)


def field():
    f = Field((-.60, -1.38, -.03), (.60, 1.50, 1.94), .020)
    f.ball((0, -.03, .91), (.385, .39, .335), .01)                       # barrel
    f.ball((0, -.25, 1.04), (.345, .30, .31), .12)
    f.ball((0, .10, .93), (.33, .30, .28), .12)
    f.limb((0, -.32, 1.12), (0, -.55, 1.38), .265, .25, .09)             # bull neck
    for (a, ra), (b, rb) in zip(TAIL, TAIL[1:]): f.limb(a, b, ra, rb, .08)
    # head: broad dome, deep square snout
    f.ball((0, -.66, 1.52), (.385, .29, .265), .08)
    f.box((0, -.97, 1.445), (.195, .24, .130), .11, .07)
    f.ball((0, -1.14, 1.45), (.19, .14, .13), .05)
    f.box((0, -.91, 1.265), (.170, .27, .085), .075, .04)                # lower jaw
    f.limb((0, -.60, 1.30), (0, -.82, 1.24), .20, .14, .05)
    for x in (1, -1):
        f.ball((.252 * x, -.64, 1.39), (.140, .16, .135), .06)           # jaw muscle
        f.ball((.215 * x, -.74, 1.715), (.135, .125, .080), .04)         # heavy brow ridge
        f.ball((.085 * x, -1.20, 1.555), .048, .03)
        # tiny arms, two fingers
        f.limb((.29 * x, -.42, 1.00), (.43 * x, -.48, .915), .085, .060, .022)
        f.limb((.43 * x, -.48, .915), (.40 * x, -.59, .905), .060, .048, .015)
        for t in (-1, 1):
            f.limb((.40 * x + .022 * t, -.59, .905), (.40 * x + .042 * t, -.66, .885), .031, .022, .012)
    legs(f, thick=1.12, foot=1.08, toes=1.12)
    return f


def gear(G):
    G.eyes((-.71, 1.58), (.62, -.75, .17), k=.92, iris='#f0a21c', brow=(.024, '#4a1228'), browtilt=.018)
    y_up = (-1.24, -1.17, -1.09, -1.01, -.93, -.85, -.77)
    G.mouth(-1.24, teeth=[(y, .050 if i % 2 == 0 else .036, 'up') for i, y in enumerate(y_up)]
            + [(y, .032, 'low') for y in (-1.13, -1.03, -.94, -.85)], size=1.35, inset=.84)
    # two front fangs
    for sx in (1, -1):
        base = G.inner((.06 * sx, -1.15, 1.40), (0, -1, -.05), -.012); base.z = float(mouth_z(S, base.y)) + .03
        G.add(tube('fang', [base, base + Vector((0, -.010, -.028)), base + Vector((0, -.008, -.050))], [.024, .016, .002], hexc('#fff6e0'), 5), 'head')
    G.nostrils((.02, -1.14, 1.46), (.42, -.8, .5), (.024, .020, .016))
    G.foot_claws(fat=1.2, foot=1.08)
    for sx in (1, -1):
        for t in (-1, 1):
            a = Vector((.40 * sx + .042 * t, -.665, .884))
            G.add(tube('fclaw', [a, a + Vector((.004 * t, -.035, -.010)), a + Vector((.006 * t, -.050, -.040))], [.019, .012, .002], hexc('#f3e6c8'), 5),
                  'hand' + ('L' if sx > 0 else 'R'))

    # ---- a double row of blunt knobs down the back and one ridge on the tail: reads as "armour" from behind
    lo, hi = hexc('#4a1228'), hexc('#ffb04a')

    def knob(x, y, r, h, lean=.5):
        p = G.outer((x * .2, y, .93), (x * .8 if x else 0, 0, 1))
        n = Vector((x * 1.2, .0, 1)).normalized()
        o = tube('knob', [p - n * .03, p + n * h * .5 + Vector((0, h * lean * .4, 0)), p + n * h + Vector((0, h * lean, 0))],
                 [(r, r * 1.3), (r * .72, r * .9), (.008, .010)], lo, 7)
        paint(o, lambda P, N: mix(lo, hi, smooth(.25, .95, (P - np.array(p)) @ np.array(n) / h)))
        G.add(o, None)
    for y, r, h in ((-.20, .044, .078), (-.04, .050, .090), (.14, .052, .095)):
        for x in (.14, -.14): knob(x, y, r, h)
    for y, r, h in ((.30, .055, .105), (.46, .050, .098), (.62, .045, .090), (.78, .040, .080), (.93, .034, .070), (1.07, .029, .060), (1.20, .023, .048)):
        knob(0, y, r, h)
    for x, y, r, h in ((0, -.58, .048, .075), (0, -.45, .055, .082)):
        knob(x, y, r, h, .7)
    # horned knobs over the brows, so the wide head has corners from behind
    for sx in (1, -1):
        p = G.outer((.18 * sx, -.70, 1.55), (.62 * sx, .2, .76))
        n = Vector((.66 * sx, .30, .69)).normalized()
        o = tube('browhorn', [p - n * .035, p + n * .045 + Vector((0, .015, 0)), p + n * .095 + Vector((0, .055, 0))],
                 [(.060, .075), (.040, .048), (.006, .008)], lo, 8)
        paint(o, lambda P, N, p=p, n=n: mix(lo, hi, smooth(.2, .9, (P - np.array(p)) @ np.array(n) / .095)))
        G.add(o, 'head')

    # ---- teal bandana: a fat band round the neck, knot and two flying ends at the back
    teal, teal2, dot = hexc('#22b5b0'), hexc('#137d86'), hexc('#fff3cf')
    mid, axis = Vector((0, -.43, 1.245)), Vector((0, -.62, .78)).normalized()
    ring = G.ring(mid, axis, .006, (.040, .066), teal, droop=.07, n=28)
    for k in range(2, 28, 4):
        p = ring[k]; out = (p - mid).normalized()
        G.add(sphere('dot', p + out * .040, np.diag((.017,) * 3), dot, 8, 5), None)
    knot = G.outer(mid, (0, .76, .65), .020)
    held = G.bw[G.kd.find(knot)[1]]               # moves as the skin under it does
    G.add(sphere('knot', knot, np.diag((.085, .060, .058)), teal, 14, 8), held)
    for sx in (1, -1):
        pts = [knot, knot + Vector((.09 * sx, .09, .025)), knot + Vector((.17 * sx, .17, -.005)), knot + Vector((.24 * sx, .23, -.075))]
        G.add(tube('end', pts, [(.030, .022), (.070, .014), (.078, .011), (.012, .006)], teal if sx > 0 else teal2, 6, lambda i: (0, -.45, 1)), held)


build(S, field, gear, 8600)
