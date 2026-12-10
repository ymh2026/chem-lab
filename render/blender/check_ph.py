import bpy, math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="C:/tmp/ppe.glb")
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in {i.identifier for i in sc.render.bl_rna.properties['engine'].enum_items} else 'BLENDER_EEVEE'
sc.render.resolution_x = 760
sc.render.resolution_y = 700
w = bpy.data.worlds.new("W"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.06, 0.07, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.9

def L(loc, e):
    ld = bpy.data.lights.new("L", 'AREA'); ld.energy = e; ld.size = 1.0
    o = bpy.data.objects.new("L", ld); o.location = loc
    o.rotation_euler = (Vector((0, 0, 0.05)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(o)

L((0.5, -0.5, 0.6), 260); L((-0.6, -0.3, 0.4), 140); L((0.0, 0.7, 0.5), 100)
for o in bpy.data.objects:
    if o.type == 'MESH' and not o.name.startswith('PH_'):
        o.hide_render = True
cam_d = bpy.data.cameras.new("C"); cam_d.lens = 52
cam = bpy.data.objects.new("C", cam_d); sc.collection.objects.link(cam); sc.camera = cam
tgt = Vector((0.09, 0.0, 0.10))
cam.location = Vector((0.46, -0.40, 0.34))
cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.filepath = "C:/Users/ncx/Documents/deepseek-harness/default-workspace/superlab/shots/ph_holder.png"
bpy.ops.render.render(write_still=True)
print("RENDERED")
