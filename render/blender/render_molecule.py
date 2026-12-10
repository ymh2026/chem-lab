# -*- coding: utf-8 -*-
"""用 Molecular Nodes 导入分子并渲染一张静帧，验证「导入 → 材质 → 渲染」整条链路。

用法：
  blender -b --python scripts/render_molecule.py -- <pdb> <out.png> [samples]

机器只有核显，这里走 Cycles CPU，采样数给小一点，能看清结构即可。
"""
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv
args = argv[argv.index("--") + 1:] if "--" in argv else []
if len(args) < 2:
    print("RENDER FAIL 用法: -- <pdb> <out.png> [samples]")
    raise SystemExit(1)
pdb, out_png = args[0], args[1]
samples = int(args[2]) if len(args) > 2 else 24

MODULE = "bl_ext.blender_org.molecularnodes"
if MODULE not in [a.module for a in bpy.context.preferences.addons]:
    bpy.ops.preferences.addon_enable(module=MODULE)

for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)

# ---- 导入分子 ----
bpy.ops.mn.import_molecule(
    method="local", filepath=pdb, file_format="pdb",
    style="ball_and_stick", node_setup=True,
)
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
if not meshes:
    print("RENDER FAIL 没有导入到网格")
    raise SystemExit(1)

# 合并为一个物体便于取包围盒
bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
mol = bpy.context.view_layer.objects.active

# ---- 用 MN 写入的顶点色做材质 ----
# Molecular Nodes 会把元素颜色写进名为 "Color" 的顶点色属性，
# 默认物体没有材质，所以直接渲染是白模。
mat = bpy.data.materials.new("MN_Elements")
mat.use_nodes = True
nt = mat.node_tree
bsdf = nt.nodes.get("Principled BSDF")
bsdf.inputs["Roughness"].default_value = 0.38
if "Specular IOR Level" in bsdf.inputs:
    bsdf.inputs["Specular IOR Level"].default_value = 0.5

attr = nt.nodes.new("ShaderNodeAttribute")
attr.attribute_name = "Color"
attr.location = (-320, 200)
nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])

mol.data.materials.clear()
mol.data.materials.append(mat)

# ---- 场景包围盒 → 相机 ----
coords = [mol.matrix_world @ v.co for v in mol.data.vertices]
center = sum(coords, Vector()) / len(coords)
radius = max((c - center).length for c in coords) or 1.0

cam_data = bpy.data.cameras.new("Cam")
cam = bpy.data.objects.new("Cam", cam_data)
bpy.context.scene.collection.objects.link(cam)
bpy.context.scene.camera = cam
direction = Vector((1.0, -1.4, 0.9)).normalized()
cam.location = center + direction * radius * 3.6
look = (center - cam.location).normalized()
cam.rotation_euler = look.to_track_quat("-Z", "Y").to_euler()
cam_data.lens = 55

# ---- 灯光（三点光，保证球面有层次）----
def add_light(name, loc, energy, size):
    data = bpy.data.lights.new(name, type="AREA")
    data.energy = energy
    data.size = size
    obj = bpy.data.objects.new(name, data)
    obj.location = center + Vector(loc) * radius * 3
    d = (center - obj.location).normalized()
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(obj)
    return obj

add_light("Key", (1.6, -1.6, 1.8), 900, 4)
add_light("Fill", (-2.0, -0.6, 0.4), 350, 5)
add_light("Rim", (0.2, 2.2, 1.0), 600, 3)

world = bpy.data.worlds.new("W")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.06, 0.09, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
bpy.context.scene.world = world

# ---- 渲染设置（核显机器走 CPU Cycles）----
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = samples
scene.cycles.use_denoising = True
scene.render.resolution_x = 720
scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = out_png
scene.view_settings.view_transform = "AgX"

bpy.ops.render.render(write_still=True)
print("RENDER OK", out_png, "objects", len(meshes), "verts", len(mol.data.vertices))
