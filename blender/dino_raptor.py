"""Dash, the velociraptor: lean, long snout, swept-back feather crest, feather fans on arms and tail, sickle claws,
courier satchel.  blender -b ... --python blender/dino_raptor.py [-- back rear34 front side duck swing]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dino_common import *

TAIL = [((0, .08, .87), .215), ((0, .45, .87), .145), ((0, .80, .91), .095), ((0, 1.12, .99), .058), ((0, 1.40, 1.07), .030)]

S = dict(
    id='raptor', colours=('#ee6a3a', '#ffdfae', '#8e2338'),
    bones=skeleton(dict(
        chest=((0, -.12, .94), (0, -.34, 1.10)), neck=((0, -.34, 1.10), (0, -.50, 1.40)),
        head=((0, -.50, 1.40), (0, -1.02, 1.45)), jaw=((0, -.57, 1.385), (0, -1.02, 1.36)),
        arm=((.19, -.34, 1.03), (.28, -.42, .87)), hand=((.28, -.42, .87), (.25, -.60, .83)),
        tail4=((0, 1.12, .98), (0, 1.40, 1.07)))),
    rad=dict(hips=.25, chest=.22, neck=.14, head=.19, jaw=0, tail1=.17, tail2=.115, tail3=.075, tail4=.042,
             thigh=.16, shin=.085, foot=.062, toes=.07, arm=.065, hand=.055),
    armr=.085, armx=.21,
    mouth=[(-1.30, 1.385), (-1.02, 1.375), (-.82, 1.385), (-.70, 1.41), (-.60, 1.45)], corner=-.66, chin=1.24,
    head_region=lambda x, y, z: np.maximum(smooth(1.30, 1.40, z) * smooth(-.50, -.60, y), smooth(1.22, 1.30, z) * smooth(-.66, -.76, y)),
    spine=lambda y: np.interp(y, [-1.0, -.6, -.48, -.3, -.05, .1, .45, .8, 1.12, 1.4], [1.52, 1.52, 1.34, 1.10, .93, .89, .87, .91, .99, 1.07]),
    bands=[(-.30, .030), (-.15, .040), (.03, .048), (.23, .046), (.45, .044), (.66, .040), (.86, .036), (1.05, .032), (1.23, .028)],
    bellyw=.15, headz=1.55, headbars=((-.50, .022), (-.43, .02)),
    crown=(0, -.66, 1.675), tailtip=(0, 1.50, 1.10),
)


def field():
    f = Field((-.48, -1.34, -.03), (.48, 1.48, 1.82), .0175)
    f.ball((0, -.05, .89), (.225, .31, .235), .01)                       # lean belly
    f.ball((0, -.27, 1.02), (.200, .22, .225), .12)                      # deep, narrow chest
    f.ball((0, .09, .91), (.205, .24, .195), .12)
    f.limb((0, -.32, 1.09), (0, -.52, 1.40), .145, .115, .09)            # slim neck
    for (a, ra), (b, rb) in zip(TAIL, TAIL[1:]): f.limb(a, b, ra, rb, .06)
    # head: a neat round skull and a long narrow snout that dips and lifts at the nose
    f.ball((0, -.64, 1.50), (.215, .21, .19), .06)
    f.limb((0, -.70, 1.47), (0, -1.14, 1.425), .145, .082, .05)
    f.ball((0, -1.14, 1.44), (.095, .11, .075), .04)
    f.limb((0, -.62, 1.355), (0, -1.10, 1.338), .105, .058, .035)        # lower jaw
    for x in (1, -1):
        f.ball((.125 * x, -.66, 1.42), (.09, .12, .082), .05)            # cheek
        f.ball((.115 * x, -.70, 1.62), (.085, .085, .055), .045)         # brow
        f.ball((.042 * x, -1.17, 1.497), .030, .025)
        f.limb((.19 * x, -.34, 1.03), (.29 * x, -.42, .88), .072, .048, .022)
        f.limb((.29 * x, -.42, .88), (.255 * x, -.58, .835), .048, .044, .015)
        f.ball((.253 * x, -.605, .832), (.052, .062, .046), .02)
    legs(f, thick=.90, foot=.95, toes=.95)
    return f


def gear(G):
    G.eyes((-.68, 1.535), (.74, -.64, .18), k=.94, iris='#d99a12', brow=(.016, '#6a1830'), browtilt=.012)
    G.mouth(-1.16, teeth=[(y, l, 'up') for y, l in ((-1.13, .030), (-1.06, .022), (-.99, .028), (-.92, .022), (-.85, .024))], size=.8)
    G.nostrils((.02, -1.12, 1.45), (.45, -.6, .55), (.015, .016, .010))
    G.foot_claws()
    G.hand_claws((.253, -.645, .825), length=1.25)
    # the big sickle claw: raised on the inner side of each foot
    claw, base_c = hexc('#fff3d6'), hexc('#5a2130')
    for sx in (1, -1):
        way = [(.135, -.06, .11), (.11, -.13, .20), (.10, -.215, .215), (.098, -.285, .165), (.098, -.305, .095)]
        pts = [Vector((x * sx, y, z)) for x, y, z in way]
        o = tube('sickle', pts, [(.026, .044), (.024, .040), (.019, .030), (.011, .017), (.002, .002)], claw, 7, lambda i: (0, -.4, 1))
        paint(o, lambda P, N: mix(base_c, claw, smooth(-.09, -.15, P[:, 1])))
        G.add(o, 'toes' + ('L' if sx > 0 else 'R'))

    deep, mid, tip = hexc('#8e2338'), hexc('#d0442f'), hexc('#ffd36b')
    teal = hexc('#2fb8b0')
    # ---- crest: swept back from the forehead, fanned wide enough to read from behind
    for x, y, z, tx, ty, tz, w, c0, c1 in (
            (0, -.72, 1.65, 0, -.24, 1.915, .085, deep, tip),
            (.05, -.69, 1.645, .22, -.27, 1.885, .080, mid, tip),
            (.085, -.64, 1.615, .36, -.31, 1.775, .070, deep, tip),
            (.11, -.60, 1.56, .37, -.33, 1.62, .052, mid, teal)):
        for sx in ((1, -1) if x else (1,)):
            G.feather((x * sx, y, z), (tx * sx, ty, tz), w, c0, c1, 'head', up=(.25 * sx * bool(x), .65, 1), sag=.05, thick=.018, cut=.6)
    # ---- arm fans: plumes off the forearm, sweeping back and out past the flanks
    for sx in (1, -1):
        side, hand = 'L' if sx > 0 else 'R', None
        for root, end, w, bone, c0 in (
                ((.262, -.57, .84), (.55, -.25, .87), .062, 'hand', deep),
                ((.275, -.50, .855), (.56, -.15, .96), .070, 'hand', mid),
                ((.285, -.43, .875), (.50, -.09, 1.05), .064, 'arm', deep),
                ((.265, -.39, .93), (.41, -.11, 1.14), .052, 'arm', mid)):
            G.feather((root[0] * sx, root[1], root[2]), (end[0] * sx, end[1], end[2]), w, c0, tip, bone + side,
                      up=(.25 * sx, .1, 1), sag=.02, cut=.66)
    # ---- tail fan: a broad flat diamond of plumes
    for x0, y0, z0, x, y, z, w, c0 in (
            (0, 1.27, 1.04, 0, 1.64, 1.135, .085, deep),
            (.025, 1.23, 1.025, .19, 1.56, 1.105, .075, mid),
            (.03, 1.16, 1.00, .27, 1.43, 1.065, .066, deep),
            (.03, 1.06, .985, .25, 1.27, 1.035, .050, mid)):
        for sx in ((1, -1) if x else (1,)):
            G.feather((x0 * sx, y0, z0), (x * sx, y, z), w, c0, tip, 'tail4', up=(0, -.2, 1), sag=.012, cut=.64)
    G.marks['mark_tail'] = (Vector((0, 1.62, 1.13)), (1, 1, 1))
    # little plumes down the nape, so the back is not bare
    for y, h in ((-.44, .12), (-.33, .10)):
        p = G.outer((0, y, 1.0), (0, .35, 1))
        G.feather(p + Vector((0, -.03, -.035)), p + Vector((0, .14, h * .55)), .034, deep, tip, None, up=(0, -.4, 1), sag=.02)

    # ---- courier satchel on the left hip, on a strap over the back
    leather, dark, gold, paper = hexc('#2f6f78'), hexc('#173c47'), hexc('#ffc845'), hexc('#f4e8c8')
    G.strap([(-.10, -.42, 1.30), (-.20, -.24, 1.35), (-.04, -.12, 1.40), (.14, -.02, 1.33), (.28, .03, 1.14), (.36, .05, .98)],
            (0, -.14, .98), .030, dark)
    G.strap([(-.10, -.42, 1.30), (-.25, -.27, 1.13), (-.24, -.24, .86), (-.10, -.24, .66), (.10, -.24, .67), (.26, -.18, .78), (.36, -.02, .91)],
            (0, -.20, .97), .028, dark, .010)
    C = Vector((.275, .075, .955)); rot = (-.12, .08, .06); R = Euler(rot).to_matrix()
    at = lambda x, y, z: C + R @ Vector((x, y, z))
    G.add(soft_box('bag', C, (.062, .155, .115), .045, leather, rot, .011, 300), 'hips')
    G.add(soft_box('flap', at(.022, 0, .048), (.060, .164, .075), .035, dark, rot, .010, 240), 'hips')
    G.add(soft_box('buckle', at(.085, 0, .005), (.012, .030, .032), .010, gold, rot, .006, 60), 'hips')
    G.add(tube('letter', [at(.0, -.06, .09), at(.0, -.02, .165)], [(.012, .055), (.012, .055)], paper, 4, lambda i: R @ Vector((0, 1, -.4))), 'hips')
    # ---- neckerchief: a thin teal band
    G.ring((0, -.415, 1.235), (0, -.45, .9), -.006, (.024, .040), teal, droop=.04)


build(S, field, gear, 8400)
