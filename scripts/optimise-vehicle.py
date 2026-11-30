# Turn a raw text-to-3D GLB (Higgsfield / Tripo, see data/CREDITS.md) into a
# small street asset for src/vehicle-models.js:
#
#   blender -b --factory-startup -P scripts/optimise-vehicle.py -- \
#     in.glb assets/vehicles/out.glb --length 4.0 [--flip] [--tris 2400] \
#     [--tex 256] [--seat 0.17]
#
# One mesh, one material with the colour map only (WebP), metres, standing on
# y = 0, centred in x, front to +z (the traffic's and the people's forward).
# --length: the real length in metres. --flip: the raw model faces the other
# way. --seat: the saddle sits this fraction of the length behind the centre;
# it becomes z = 0, so a rider's hips stay at the origin.
import bpy, sys, math, argparse
from mathutils import Vector, Matrix

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--length', type=float, required=True)
ap.add_argument('--flip', action='store_true')
ap.add_argument('--tris', type=int, default=0)
ap.add_argument('--tex', type=int, default=256)
ap.add_argument('--seat', type=float, default=0.0)
ap.add_argument('--quality', type=int, default=80)
a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a.src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = ob.data


def bounds():
    xs = [v.co for v in me.vertices]
    lo = Vector((min(v.x for v in xs), min(v.y for v in xs), min(v.z for v in xs)))
    hi = Vector((max(v.x for v in xs), max(v.y for v in xs), max(v.z for v in xs)))
    return lo, hi


# Blender: length along y, front to -y (glTF +z after export), up z
if a.flip:
    me.transform(Matrix.Rotation(math.pi, 4, 'Z'))
lo, hi = bounds()
k = a.length / (hi.y - lo.y)
c = (lo + hi) / 2
me.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-c.x, -c.y - a.seat * (hi.y - lo.y), -lo.z)))
me.update()

me.calc_loop_triangles()
n0 = len(me.loop_triangles)
if a.tris and n0 > a.tris:
    mod = ob.modifiers.new('dec', 'DECIMATE')
    mod.ratio = a.tris / n0
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
me.calc_loop_triangles()

# the colour map only, small
img = None
for im in bpy.data.images:
    if im.name.lower().startswith('color') or 'basecolor' in im.name.lower():
        img = im
if img is None:
    img = max(bpy.data.images, key=lambda i: i.size[0])
img.scale(a.tex, a.tex)
px = img.pixels[:]
alpha = min(px[3::4])
mat = bpy.data.materials.new('vehicle')
mat.use_nodes = True
nt = mat.node_tree
bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
tex = nt.nodes.new('ShaderNodeTexImage')
tex.image = img
nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.5
bsdf.inputs['Metallic'].default_value = 0.0
if alpha < 0.5:
    nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    try:
        mat.blend_method = 'CLIP'
    except Exception:
        pass
me.materials.clear()
me.materials.append(mat)
for im in list(bpy.data.images):
    if im is not img:
        bpy.data.images.remove(im)

lo, hi = bounds()
print('OUT tris', n0, '->', len(me.loop_triangles), 'size m (w, l, h)', round(hi.x - lo.x, 2), round(hi.y - lo.y, 2), round(hi.z - lo.z, 2), 'min alpha', round(alpha, 2))
bpy.ops.export_scene.gltf(
    filepath=a.out,
    export_format='GLB',
    use_selection=False,
    export_image_format='WEBP',
    export_image_quality=a.quality,
    export_tangents=False,
    export_animations=False,
    export_yup=True,
)
