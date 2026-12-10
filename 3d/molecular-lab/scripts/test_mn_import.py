# -*- coding: utf-8 -*-
"""Molecular Nodes 端到端验证：把本地 PDB 导入 Blender 并检查生成的对象。

用法：
  blender -b --python scripts/test_mn_import.py -- <pdb 路径>

注意：不要在脚本里调用 read_factory_settings —— 它会触发扩展重装/清理，
把扩展依赖 wheel 解出来的 *.libs 目录删掉，导致 scipy 的 _fblas 加载失败。
"""
import os
import sys

import bpy

argv = sys.argv
pdb = argv[argv.index("--") + 1] if "--" in argv else None
if not pdb or not os.path.exists(pdb):
    print("MN_TEST FAIL 缺少 PDB 路径")
    raise SystemExit(1)

MODULE = "bl_ext.blender_org.molecularnodes"
if MODULE not in [a.module for a in bpy.context.preferences.addons]:
    bpy.ops.preferences.addon_enable(module=MODULE)
print("MN_TEST enabled", MODULE in [a.module for a in bpy.context.preferences.addons])

# 清掉默认场景对象（Cube/Camera/Light），不重置偏好
for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)

res = bpy.ops.mn.import_molecule(
    method="local",
    filepath=pdb,
    file_format="pdb",
    style="ball_and_stick",
    node_setup=True,
)
print("MN_TEST import_result", res)

meshes = [o for o in bpy.data.objects if o.type == "MESH"]
print("MN_TEST objects", [(o.name, len(o.data.vertices)) for o in meshes])
print("MN_TEST node_groups", [n.name for n in bpy.data.node_groups][:6])

total = sum(len(o.data.vertices) for o in meshes)
ok = len(meshes) >= 1 and total >= 3
print("MN_TEST RESULT", "PASS" if ok else "FAIL", "verts", total)
