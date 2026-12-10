import bpy, math
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="C:/tmp/ppe.glb")

sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in {i.identifier for i in sc.render.bl_rna.properties['engine'].enum_items} else 'BLENDER_EEVEE'
sc.render.resolution_x = 700
sc.render.resolution_y = 560
sc.render.film_transparent = False
w = bpy.data.worlds.new("W"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.06, 0.07, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.8

def add_light(loc, energy, size=1.2):
    ld = bpy.data.lights.new("L", 'AREA'); ld.energy = energy; ld.size = size
    lo = bpy.data.objects.new("L", ld); lo.location = loc
    d = Vector((0, 0, 0)) - Vector(loc)
    lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(lo)

add_light((0.5, -0.6, 0.7), 260)
add_light((-0.5, -0.4, 0.5), 120)
add_light((0.0, 0.8, 0.6), 90)

# 只显示护目镜
for o in bpy.data.objects:
    if o.type == 'MESH' and not any(k in o.name for k in ("Gog_", "Lens")):
        o.hide_render = True

# 相机：从上方 45° 俯视
cam_d = bpy.data.cameras.new("C"); cam_d.lens = 55
cam = bpy.data.objects.new("C", cam_d); sc.collection.objects.link(cam); sc.camera = cam
target = Vector((0.0, 0.0, 0.0))
cam.location = Vector((0.26, -0.30, 0.30))
d = target - cam.location
cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

sc.render.filepath = "C:/Users/ncx/Documents/deepseek-harness/default-workspace/superlab/shots/gog_check.png"
bpy.ops.render.render(write_still=True)
print("RENDERED")
