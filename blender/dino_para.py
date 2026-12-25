"""Toot, the Parasaurolophus: long backwards-curving hollow crest, duck bill, gentle eyes, deep smooth tail,
a rolled blanket strapped across the back.  blender -b ... --python blender/dino_para.py [-- back rear34 front side duck swing]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dino_common import *

#      centre            half width, half height: a tall, smooth, deep tail
TAIL = [((0, .08, .88), .245, .265), ((0, .45, .87), .165, .235), ((0, .80, .88), .108, .200), ((0, 1.10, .92), .070, .150),
        ((0, 1.38, .99), .030, .060)]

S = dict(
    id='para', colours=('#e8a93a', '#fff3cf', '#a13f6b'),
    bones=skeleton(dict(
        head=((0, -.48, 1.36), (0, -.93, 1.40)), jaw=((0, -.55, 1.31), (0, -.93, 1.28)),
        tail3=((0, .80, .88), (0, 1.10, .92)), tail4=((0, 1.10, .92), (0, 1.40, .99)),
        tail2=((0, .45, .86), (0, .80, .88)))),
    rad=dict(hips=.30, chest=.27, neck=.17, head=.22, jaw=0, tail1=.23, tail2=.185, tail3=.135, tail4=.07,
             thigh=.17, shin=.09, foot=.065, toes=.075, arm=.072, hand=.06),
    armr=.09, armx=.22,
    mouth=[(-1.26, 1.318), (-1.02, 1.318), (-.84, 1.322), (-.70, 1.350), (-.61, 1.40)], corner=-.68, chin=1.19,
    head_region=lambda x, y, z: np.maximum(smooth(1.27, 1.38, z) * smooth(-.48, -.60, y), smooth(1.18, 1.26, z) * smooth(-.65, -.76, y)),
    spine=lambda y: np.interp(y, [-1.0, -.6, -.48, -.3, -.05, .1, .45, .8, 1.1, 1.4], [1.45, 1.50, 1.36, 1.14, .97, .92, .93, .95, .99, 1.02]),
    bands=[(-.30, .034), (-.13, .042), (.07, .052), (.31, .058), (.57, .058), (.83, .054), (1.08, .046), (1.30, .040)],
    bellyw=.19, headz=1.50, headbars=(),
    crown=(0, -.70, 1.63), tailtip=(0, 1.44, 1.00),
)


def field():
    f = Field((-.52, -1.30, -.03), (.52, 1.50, 1.80), .019)
    f.ball((0, -.04, .90), (.295, .35, .29), .01)
    f.ball((0, -.27, 1.03), (.250, .25, .255), .12)
    f.ball((0, .10, .93), (.26, .29, .245), .12)
    f.limb((0, -.33, 1.10), (0, -.52, 1.38), .175, .145, .09)
    # deep tail: flattened ellipsoids strung close together
    for (a, wa, ha), (b, wb, hb) in zip(TAIL, TAIL[1:]):
        for t in np.linspace(0, 1, 7):
            f.ball(tuple(np.array(a) * (1 - t) + np.array(b) * t), (wa + (wb - wa) * t, max(wa + (wb - wa) * t, .10), ha + (hb - ha) * t), .05)
    # head: a small round skull and a long face that flares into a wide flat bill
    f.ball((0, -.62, 1.43), (.215, .21, .19), .06)
    f.limb((0, -.66, 1.42), (0, -.98, 1.375), .150, .090, .05)
    f.ball((0, -1.10, 1.358), (.175, .14, .050), .06)                    # duck bill
    f.ball((0, -1.02, 1.375), (.12, .13, .062), .05)
    f.limb((0, -.60, 1.30), (0, -.96, 1.275), .115, .062, .035)          # lower jaw
    f.ball((0, -1.09, 1.275), (.140, .13, .036), .045)
    for x in (1, -1):
        f.ball((.135 * x, -.64, 1.37), (.095, .12, .09), .06)            # cheek
        f.ball((.125 * x, -.68, 1.555), (.085, .09, .058), .045)         # soft brow
        f.limb((.215 * x, -.36, 1.03), (.30 * x, -.43, .88), .088, .060, .022)
        f.limb((.30 * x, -.43, .88), (.255 * x, -.59, .825), .060, .052, .015)
        f.ball((.253 * x, -.615, .82), (.062, .065, .055), .02)
    legs(f, thick=1.0, foot=1.05, toes=1.08)
    return f


def gear(G):
    G.eyes((-.66, 1.475), (.76, -.62, .19), k=.92, iris='#3f9a8c', brow=(.010, '#6b2a4a'), browtilt=-.012)
    G.mouth(-1.20, teeth=(), tongue=True)
    G.nostrils((.02, -1.08, 1.38), (.45, -.3, .84), (.016, .022, .010))
    G.foot_claws('#8a3a5c', fat=1.15, foot=1.05)
    G.hand_claws((.253, -.66, .815), length=.7, colour='#8a3a5c')
    # warm rim of the bill
    horn, horn2 = hexc('#c2571f'), hexc('#8d3216')
    for up, z in ((True, 1.345), (False, 1.290)):
        pts = []
        for a in np.linspace(-1.30, 1.30, 13):
            pts.append(G.outer((0, -1.07, z), (math.sin(a), -math.cos(a), 0), .000))
        G.add(tube('bill', pts, [(.018, .016)] + [(.026, .020)] * 11 + [(.018, .016)], horn if up else horn2, 7), 'head' if up else 'jaw')

    # ---- the crest: a fat hollow horn sweeping up and back over the neck, flaring at its open end
    plum, plum2, pale, gold = hexc('#a13f6b'), hexc('#6d2450'), hexc('#f07aa0'), hexc('#ffd36b')
    way = [(0, -.82, 1.50), (0, -.73, 1.625), (0, -.60, 1.725), (0, -.45, 1.790), (0, -.30, 1.820), (0, -.16, 1.826),
           (0, -.03, 1.818), (0, .07, 1.800), (0, .14, 1.782), (0, .17, 1.775)]
    rad = [(.050, .040), (.060, .056), (.056, .062), (.056, .060), (.076, .062), (.120, .068), (.162, .074), (.158, .068), (.112, .048), (.030, .016)]
    o = tube('crest', way, rad, plum, 12)

    def stripes(P, N):
        y = P[:, 1]
        c = mix(plum, pale, smooth(.35, .85, N[:, 2]) * smooth(-.66, -.50, y))
        for at_ in (-.46, -.30):
            c = mix(c, gold, smooth(.040, .022, np.abs(y - at_)))
        c = mix(c, pale, smooth(-.24, -.14, y) * smooth(-.2, .2, N[:, 2] + N[:, 1]))
        c = mix(c, gold, smooth(.045, .075, y))                                   # pale tip, seen first from behind
        return mix(c, plum2, smooth(-.2, -.7, N[:, 2]))
    paint(o, stripes); G.add(o, 'head')
    # a soft web under the crest, down to the back of the head
    v, f = [], []
    top = [Vector(p) for p in ((0, -.72, 1.59), (0, -.60, 1.69), (0, -.45, 1.76), (0, -.28, 1.80))]
    low = [Vector(p) for p in ((0, -.64, 1.54), (0, -.54, 1.545), (0, -.42, 1.60), (0, -.27, 1.77))]
    for sx in (1, -1):
        for a, b in zip(top, low):
            v += [a + Vector((.018 * sx, 0, 0)), a.lerp(b, .5) + Vector((.014 * sx, 0, 0)), b + Vector((.010 * sx, 0, 0))]
    for s in (0, 12):
        for i in range(3):
            for j in range(2):
                a = s + i * 3 + j; f.append((a, a + 1, a + 4, a + 3))
    for i in range(3):
        for j in (0, 2): f.append((i * 3 + j, (i + 1) * 3 + j, 12 + (i + 1) * 3 + j, 12 + i * 3 + j))
    for j in range(2): f.append((9 + j, 9 + j + 1, 21 + j + 1, 21 + j))
    G.add(make('web', v, f, hexc('#d65a82')), 'head')
    G.marks['mark_crown'] = (Vector(S['crown']), (1, 1, 1))

    # ---- a rolled blanket across the small of the back, with two straps round the body
    teal, teal2, cream, leather, goldb = hexc('#2f8fb0'), hexc('#1c5f7d'), hexc('#fff0cc'), hexc('#6b3a24'), hexc('#f0b93a')
    centre = Vector((0, .08, 1.18))
    xs = (-.34, -.33, -.29, -.18, -.06, .06, .18, .29, .33, .34)
    rs = (.055, .092, .108, .112, .106, .106, .112, .108, .092, .055)
    roll = tube('roll', [centre + Vector((x, 0, 0)) for x in xs], list(rs), teal, 14, lambda i: (0, 0, 1))

    def weave(P, N):
        x = np.abs(P[:, 0])
        c = mix(teal, cream, smooth(.014, .006, np.abs(x - .235)))
        return mix(c, cream, smooth(.008, .003, np.abs(x - .275)))
    paint(roll, weave); G.add(roll, {'chest': .5, 'hips': .5})
    for sx in (1, -1):
        e = centre + Vector((.338 * sx, 0, 0))
        curl = [e + Vector((.010 * sx, math.cos(a) * r, math.sin(a) * r)) for a, r in zip(np.linspace(0, 4.2 * math.pi, 30), np.linspace(.006, .070, 30))]
        G.add(tube('curl', curl, .009, cream, 5, lambda i: (1, 0, 0)), {'chest': .5, 'hips': .5})
        band = [centre + Vector((.13 * sx, math.cos(a) * .122, math.sin(a) * .122)) for a in np.linspace(0, 2 * math.pi, 18, endpoint=False)]
        G.add(tube('band', band, [(.030, .012)] * 18, leather, 6, lambda i: band[i] - (centre + Vector((.13 * sx, 0, 0))), True), {'chest': .5, 'hips': .5})
        G.add(soft_box('buckle', centre + Vector((.13 * sx, .134, .01)), (.030, .012, .030), .010, goldb, (0, 0, 0), .006, 60), {'chest': .5, 'hips': .5})
        G.strap([(.13 * sx, -.02, 1.32), (.27 * sx, -.17, 1.19), (.36 * sx, -.24, .99), (.26 * sx, -.24, .74), (.0, -.23, .54)],
                (0, -.20, .98), .026, leather, .010)


build(S, field, gear, 8600)
