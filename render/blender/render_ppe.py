import bpy, math, os
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="C:/tmp/ppe.glb")

sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in {i.identifier for i in sc.render.bl_rna.properties['engine'].enum_items} else 'BLENDER_EEVEE'
sc.render.resolution_x = 900
sc.render.resolution_y = 700
sc.render.film_transparent = False
sc.world = bpy.data.worlds.new("W")
sc.world.use_nodes = True
sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.06, 0.07, 0.08, 1)
sc.world.node_tree.nodes["Background"].inputs[1].default_value = 1.2

# 灯光
for loc, e in (((1.2, -1.2, 1.6), 900), ((-1.2, -0.8, 1.2), 500), ((0, 1.4, 1.0), 300)):
    ld = bpy.data.lights.new("L", 'AREA'); ld.energy = e; ld.size = 1.6
    lo = bpy.data.objects.new("L", ld); lo.location = loc
    lo.rotation_euler = (math.radians(55), 0, math.atan2(loc[0], -loc[1]))
    sc.collection.objects.link(lo)

cam_d = bpy.data.cameras.new("C"); cam_d.lens = 60
cam = bpy.data.objects.new("C", cam_d); sc.collection.objects.link(cam); sc.camera = cam

targets = [
    ("gloves",  Vector((0.0, 0.0, 0.0)), 0.62),
    ("goggles", Vector((0.0, 0.0, 0.0)), 0.55),
    ("ph",      Vector((0.0, 0.0, 0.15)), 0.75),
]
groups = {
    "gloves": ["Gloves"],
    "goggles": ["Lens", "Gog_FrameTop", "Gog_FrameBot", "Gog_Side", "Gog_Vent", "Gog_Strap", "Gog_Buckle"],
    "ph": [o.name for o in bpy.data.objects if o.name.startswith("PH_")],
}
# 计算每个组合的世界包围盒中心
def bounds(names):
    objs = [o for o in bpy.data.objects if any(o.name.startswith(n) for n in names) and o.type == 'MESH']
    if not objs: return Vector((0,0,0)), 0.2
    mn = Vector((1e9,1e9,1e9)); mx = Vector((-1e9,-1e9,-1e9))
    for o in objs:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            mn = Vector((min(mn.x,w.x), min(mn.y,w.y), min(mn.z,w.z)))
            mx = Vector((max(mx.x,w.x), max(mx.y,w.y), max(mx.z,w.z)))
    ctr = (mn+mx)/2; size = max((mx-mn).x, (mx-mn).y, (mx-mn).z)
    return ctr, size

os.makedirs("C:/Users/ncx/Documents/deepseek-harness/default-workspace/superlab/shots", exist_ok=True)
for name, _t, _d in targets:
    ctr, size = bounds(groups[name])
    dist = max(0.28, size * 2.1)
    cam.location = ctr + Vector((dist * 0.62, -dist * 0.72, dist * 0.55))
    d = ctr - cam.location
    cam.rotation_euler = (math.acos(d.z / d.length), 0, math.atan2(d.y, d.x) + math.pi/2)
    sc.render.filepath = f"C:/Users/ncx/Documents/deepseek-harness/default-workspace/superlab/shots/ppe_{name}.png"
    bpy.ops.render.render(write_still=True)
    print("RENDER", name, "size", round(size, 3))
print("DONE")
