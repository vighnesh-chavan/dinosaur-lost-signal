"""Shared modelling toolkit. Blender axes: Z up, models face -Y. Exported: Y up, facing +Z.
Colours are linear floats stored in the face-corner colour attribute 'Col'."""
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree



def _slot(n=2):
    """waits for one of n machine-wide places, so parallel builds do not swamp the computer; freed when Blender exits"""
    import fcntl, tempfile, time
    files = [open(os.path.join(tempfile.gettempdir(), f'lost-signal-blender-{i}.lock'), 'w') for i in range(n)]
    while True:
        for f in files:
            try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB); return f
            except OSError: pass
        time.sleep(.3)


_place = _slot()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)


def hexc(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def mix(a, b, t):
    t = np.asarray(t)[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def glow(c, amount=1.0):
    """colour that shines by itself"""
    return np.append(np.asarray(c, float)[:3], amount)


def noise(p, freq=1.0, seed=0, octaves=3):
    """Smooth value noise, about -1..1. p is (..., 3)."""
    p = np.asarray(p, float) * freq + seed * 17.31
    out, amp, tot = 0, 1.0, 0
    for _ in range(octaves):
        i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f); v = 0
        for c in range(8):
            o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); q = i + o
            n = (q[..., 0] * 374761393 + q[..., 1] * 668265263 + q[..., 2] * 2147483647) & 0xffffffff
            n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
            v = v + ((n ^ (n >> 16)) & 0xffff) / 32767.5 * np.prod(np.where(o, f, 1 - f), -1)
        out = out + (v - 1) * amp; tot += amp; amp *= .5; p = p * 2.03 + 5.1
    return out / tot


def _mat():
    m = bpy.data.materials.get('paint')
    if not m:
        m = bpy.data.materials.new('paint'); m.use_nodes = True
        nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
        nt.links.new(a.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .85
    return m


def make(name, verts, faces, colour, flat=False):
    """Mesh object. colour: (3,) or fn(positions (N,3), normals (N,3)) -> (N,3), or 4 values where the 4th is glow 0..1 (lit windows, lava, neon)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(_mat()); paint(o, colour, flat)
    return o


def paint(o, colour, flat=False):
    me = o.data; n = len(me.loops)
    me.polygons.foreach_set('use_smooth', [not flat] * len(me.polygons)); me.update()
    vi = np.empty(n, int); me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); pos = co.reshape(-1, 3)[vi]
    nr = np.empty(n * 3); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
    if flat:                                  # one colour per face
        for p in me.polygons:
            s = slice(p.loop_start, p.loop_start + p.loop_total); pos[s] = pos[s].mean(0)
    c = colour(pos, nr) if callable(colour) else np.broadcast_to(np.asarray(colour, float), (n, len(colour)))
    at = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    at.data.foreach_set('color', np.c_[np.clip(c[:, :3], 0, 1), 1 - np.clip(c[:, 3], 0, 1) if c.shape[1] > 3 else np.ones(n)].astype(np.float32).ravel())
    me.color_attributes.active_color = at


class Field:
    """Distance field: blend soft shapes together, then mesh() it."""
    def __init__(s, lo, hi, h):
        s.lo, s.h = np.array(lo, float), h
        ax = [np.arange(lo[i], hi[i] + h, h) for i in range(3)]
        s.P = np.stack(np.meshgrid(*ax, indexing='ij'), -1); s.D = np.full(s.P.shape[:3], 9.0)

    def add(s, d, k=.05):                     # smooth union
        t = np.clip(.5 + .5 * (s.D - d) / k, 0, 1); s.D = s.D * (1 - t) + d * t - k * t * (1 - t); return s

    def cut(s, d, k=.02):                     # smooth subtract
        t = np.clip(.5 - .5 * (s.D + d) / k, 0, 1); s.D = s.D * (1 - t) - d * t + k * t * (1 - t); return s

    def d_limb(s, a, b, ra, rb):
        a, b = np.array(a, float), np.array(b, float); ab = b - a
        t = np.clip(((s.P - a) @ ab) / (ab @ ab), 0, 1)
        return np.linalg.norm(s.P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)

    def d_ball(s, c, r):                      # r: number or (rx, ry, rz)
        r = np.broadcast_to(np.array(r, float), 3); q = s.P - np.array(c)
        k0 = np.linalg.norm(q / r, axis=-1); return k0 * (k0 - 1) / (np.linalg.norm(q / r ** 2, axis=-1) + 1e-9)

    def d_box(s, c, half, round=.02):
        q = np.abs(s.P - np.array(c)) - np.array(half) + round
        return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - round

    def limb(s, a, b, ra, rb, k=.05): return s.add(s.d_limb(a, b, ra, rb), k)
    def ball(s, c, r, k=.05): return s.add(s.d_ball(c, r), k)
    def box(s, c, half, round=.02, k=.02): return s.add(s.d_box(c, half, round), k)

    def mesh(s, name, colour, tris, flat=False):
        import openvdb
        g = openvdb.FloatGrid(9.0); g.copyFromArray(s.D.astype(np.float32))
        v, q = g.convertToQuads(isovalue=0.0)
        o = make(name, v * s.h + s.lo, q, (1, 1, 1))
        if len(q) * 2 > tris:
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / (len(q) * 2); bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier='d')
        paint(o, colour, flat); return o


def box(name, c, half, colour, rot=(0, 0, 0), bevel=.02):
    return _prim(name, lambda bm: bmesh.ops.create_cube(bm, size=2), c, half, colour, rot, bevel, True)


def cyl(name, a, b, ra, rb, colour, seg=12, flat=False):
    a, b = Vector(a), Vector(b); e = (b - a).to_track_quat('Z', 'Y').to_euler()
    return _prim(name, lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=ra, radius2=rb, depth=(b - a).length),
                 (a + b) / 2, (1, 1, 1), colour, e, 0, flat)


def _prim(name, fn, c, scale, colour, rot, bevel, flat):
    from mathutils import Matrix, Euler
    bm = bmesh.new(); fn(bm); bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect='EDGES')
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4(), verts=bm.verts)
    v = [x.co[:] for x in bm.verts]; bm.verts.index_update(); f = [[x.index for x in p.verts] for p in bm.faces]; bm.free()
    return make(name, v, f, colour, flat)


def join(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    objs[0].name = objs[0].data.name = name; objs[0].select_set(False); return objs[0]


def ao(objs, dist=.6, strength=.7, ground=True, rays=28, only_blue=False):
    """Bakes soft contact shading into 'Col'. All objs shade each other."""
    objs = objs if isinstance(objs, (list, tuple)) else [objs]; V, F = [], []
    for o in objs:
        b = len(V); V += [o.matrix_world @ v.co for v in o.data.vertices]; F += [[b + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(V, F); ga = math.pi * (3 - 5 ** .5)
    dirs = [Vector((math.sqrt(1 - z * z) * math.cos(i * ga), math.sqrt(1 - z * z) * math.sin(i * ga), z))
            for i in range(rays) for z in [(i + .5) / rays]]
    for o in objs:
        me = o.data; mw = o.matrix_world; occ = np.zeros(len(me.vertices))
        for v in me.vertices:
            n = (mw.to_3x3() @ v.normal).normalized(); q = Vector((0, 0, 1)).rotation_difference(n); p = mw @ v.co + n * .004; s = 0
            for d in dirs:
                r = q @ d; hit = tree.ray_cast(p, r, dist)[3]
                if ground and r.z < 0:
                    g = max(p.z, 0) / -r.z
                    if g < dist and (hit is None or g < hit): hit = g
                if hit is not None: s += (1 - hit / dist) * d.z
            occ[v.index] = s / (rays * .5)
        n = len(me.loops); c = np.empty(n * 4, np.float32); at = me.color_attributes['Col']; at.data.foreach_get('color', c)
        vi = np.empty(n, int); me.loops.foreach_get('vertex_index', vi); c = c.reshape(-1, 4)
        c[:, 2 if only_blue else 0:3] *= (1 - strength * np.clip(occ, 0, 1))[vi, None]; at.data.foreach_set('color', c.ravel())


def export(file, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    path = os.path.join(ROOT, 'assets', file)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                              export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    for o in objs:
        if o.type == 'MESH': print('ASSET', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris', [round(x, 2) for x in o.dimensions])
    print('FILE', file, os.path.getsize(path) // 1024, 'KB')


def preview(objs, file, cam, look, size=(900, 700), lens=45):
    """Quick EEVEE picture into shots/ so you can judge the model. Call after export."""
    s = bpy.context.scene
    for o in bpy.data.objects:
        if o.type == 'MESH': o.hide_render = o not in objs
    for n in ('pcam', 'psun'):
        if n in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[n])
    c = bpy.data.objects.new('pcam', bpy.data.cameras.new('pcam')); c.data.lens = lens; c.location = cam
    c.rotation_euler = (Vector(look) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler()
    l = bpy.data.objects.new('psun', bpy.data.lights.new('psun', 'SUN')); l.data.energy = 3.5; l.rotation_euler = (.8, .2, -.6)
    for o in (c, l): s.collection.objects.link(o)
    w = bpy.data.worlds.get('pw') or bpy.data.worlds.new('pw'); s.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .62, .75, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    s.camera = c; s.render.resolution_x, s.render.resolution_y = size; s.view_settings.view_transform = 'Standard'
    s.render.filepath = os.path.join(ROOT, 'shots', file); s.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
