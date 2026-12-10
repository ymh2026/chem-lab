# -*- coding: utf-8 -*-
"""
P04 · 铜锌原电池 —— Blender 静帧渲染（霓虹制图 视觉基调）
============================================================
用途：给 P04 页提供「实拍级锚点」渲染图，配合 SVG 剖面与动效层使用。
      不是照片级产品渲染，只求在 #0a0a0a 底上呈现可信的装置体积与霓虹轮廓。

运行（headless）：
  blender -b -P p04_galvanic.py -- <输出png路径>

设计约束（对齐课件视觉规范）：
  底色 #0a0a0a · 唯一强调色 #facc15（发光）· 灰色 #737373/#a8a29e
  图层：网格(网页层)→装置轮廓(霓虹环/边缘光)→主体(玻璃/金属)→前景标注(网页层)

headless 安全：几何全部走 bmesh / bpy.data，不用 bpy.ops 的上下文敏感算子。
              渲染用 CYCLES/CPU —— EEVEE 在无 GPU 的 -b 环境会卡死（实测 0% CPU）。
"""
import bpy
import bmesh
import sys
from mathutils import Vector

# ---------------------------------------------------------------- 参数
ACCENT = (0.980, 0.800, 0.082)      # #facc15 → sRGB（发光材质按线性近似即可）
# Blender 的颜色槽是线性空间：sRGB #0a0a0a(10/255) 转线性 ≈ 0.00303。
# 直接把 0.0392 塞进去，渲染出来是 #383838 的灰，不是黑。
BG_LINEAR = (0.00303, 0.00303, 0.00303)
RES_X, RES_Y = 1200, 780            # 页面里只占 582×359，够用且渲染快
SAMPLES = 16                        # 低样 + OIDN 降噪

BEAKER_R = 0.055
BEAKER_H = 0.115
WALL = 0.0022
LEFT_X, RIGHT_X = -0.092, 0.092
SOL_LEVEL = 0.082                   # 液面高度


# ---------------------------------------------------------------- 工具
def set_in(node, names, value):
    """按候选名设 Principled BSDF 输入；找不到就静默跳过（跨版本兼容）。"""
    if isinstance(names, str):
        names = (names,)
    for n in names:
        sock = node.inputs.get(n)
        if sock is not None:
            try:
                sock.default_value = value
                return True
            except (TypeError, ValueError):
                pass
    return False


def new_mat(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    return mat, nt, bsdf


def mesh_obj(name, bm, mat=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if mat:
        ob.data.materials.append(mat)
    return ob


def tube(name, radius, depth, z, segments=72, mat=None, caps=False):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=caps, cap_tris=False, segments=segments,
        radius1=radius, radius2=radius, depth=depth,
    )
    ob = mesh_obj(name, bm, mat)
    ob.location = (0.0, 0.0, z)
    return ob


def box(name, size, loc, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    ob = mesh_obj(name, bm, mat)
    ob.location = loc
    return ob


def curve_tube(name, pts, radius, mat):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.resolution_u = 16
    cu.bevel_depth = radius
    cu.bevel_resolution = 8
    cu.fill_mode = "FULL"
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, co in zip(sp.bezier_points, pts):
        bp.co = Vector(co)
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    if mat:
        ob.data.materials.append(mat)
    return ob


# ---------------------------------------------------------------- 清场
for coll in (bpy.data.objects, bpy.data.meshes, bpy.data.materials,
             bpy.data.curves, bpy.data.lights, bpy.data.cameras):
    for item in list(coll):
        coll.remove(item)

scene = bpy.context.scene

# ---------------------------------------------------------------- 材质
# 玻璃（烧杯壁）
m_glass, _, b_glass = new_mat("M_BeakerGlass")
set_in(b_glass, "Base Color", (0.82, 0.90, 0.95, 1.0))
set_in(b_glass, "Roughness", 0.045)
set_in(b_glass, "IOR", 1.46)
set_in(b_glass, ("Transmission Weight", "Transmission"), 0.96)
set_in(b_glass, "Alpha", 0.22)
m_glass.use_backface_culling = False

# 左侧 ZnSO4 溶液（浅灰蓝，近乎无色）
m_zn_sol, _, b_zn = new_mat("M_SolZnSO4")
set_in(b_zn, "Base Color", (0.72, 0.80, 0.84, 1.0))
set_in(b_zn, "Roughness", 0.08)
set_in(b_zn, "IOR", 1.33)
set_in(b_zn, ("Transmission Weight", "Transmission"), 0.93)
set_in(b_zn, "Alpha", 0.55)

# 右侧 CuSO4 溶液（蓝）
m_cu_sol, _, b_cu = new_mat("M_SolCuSO4")
set_in(b_cu, "Base Color", (0.10, 0.36, 0.72, 1.0))
set_in(b_cu, "Roughness", 0.06)
set_in(b_cu, "IOR", 1.34)
set_in(b_cu, ("Transmission Weight", "Transmission"), 0.88)
set_in(b_cu, "Alpha", 0.72)

# 锌板
m_zn, _, b_znm = new_mat("M_Zinc")
set_in(b_znm, "Base Color", (0.70, 0.73, 0.75, 1.0))
set_in(b_znm, "Metallic", 0.92)
set_in(b_znm, "Roughness", 0.42)

# 铜板
m_cu, _, b_cum = new_mat("M_Copper")
set_in(b_cum, "Base Color", (0.76, 0.42, 0.20, 1.0))
set_in(b_cum, "Metallic", 1.0)
set_in(b_cum, "Roughness", 0.24)

# 霓虹黄（发光）
m_neon, _, b_neon = new_mat("M_NeonAccent")
set_in(b_neon, "Base Color", ACCENT + (1.0,))
set_in(b_neon, ("Emission Color", "Emission"), ACCENT + (1.0,))
set_in(b_neon, "Emission Strength", 4.2)

# 仪表外壳
m_body, _, b_body = new_mat("M_MeterBody")
set_in(b_body, "Base Color", (0.105, 0.098, 0.094, 1.0))   # #1b1917
set_in(b_body, "Roughness", 0.52)
set_in(b_body, "Metallic", 0.15)

# 导线（暗铜）
m_wire, _, b_wire = new_mat("M_Wire")
set_in(b_wire, "Base Color", (0.34, 0.24, 0.14, 1.0))
set_in(b_wire, "Metallic", 0.85)
set_in(b_wire, "Roughness", 0.45)

# 盐桥（乳白半透明）
m_bridge, _, b_br = new_mat("M_SaltBridge")
set_in(b_br, "Base Color", (0.90, 0.92, 0.90, 1.0))
set_in(b_br, "Roughness", 0.18)
set_in(b_br, ("Transmission Weight", "Transmission"), 0.55)
set_in(b_br, "Alpha", 0.85)

# 台面（同样转线性，保持深色）
m_ground, _, b_g = new_mat("M_Ground")
set_in(b_g, "Base Color", (0.0022, 0.0022, 0.0022, 1.0))
set_in(b_g, "Roughness", 0.62)
set_in(b_g, "Metallic", 0.0)

# ---------------------------------------------------------------- 几何
# 不放台面：装置直接浮在 #0a0a0a 黑场里，和课件底色连成一片（有台面会把下半幅照成灰）
# box("Ground", (2.4, 2.4, 0.004), (0.0, 0.0, -0.002), m_ground)

for tag, cx in (("L", LEFT_X), ("R", RIGHT_X)):
    # 杯壁（开口圆筒 + Solidify 得到壁厚）
    wall = tube("Beaker_%s" % tag, BEAKER_R, BEAKER_H, BEAKER_H * 0.5, mat=m_glass)
    wall.location.x = cx
    mod = wall.modifiers.new("Solidify", "SOLIDIFY")
    mod.thickness = WALL
    mod.offset = -1.0
    mod.use_rim = True

    # 液面（带盖圆柱）
    sol_h = SOL_LEVEL - 0.004
    sol = tube("Solution_%s" % tag, BEAKER_R - WALL - 0.0012, sol_h,
               sol_h * 0.5 + 0.004, segments=64,
               mat=(m_zn_sol if tag == "L" else m_cu_sol), caps=True)
    sol.location.x = cx

    # 杯口霓虹环
    ring = tube("RimNeon_%s" % tag, BEAKER_R + 0.0016, 0.0028, BEAKER_H, mat=m_neon)
    ring.location.x = cx

    # 电极板（略薄的长方体，浸入液面）
    plate_w, plate_t, plate_h = 0.030, 0.0035, 0.086
    plate = box("Electrode_%s" % tag, (plate_w, plate_t, plate_h),
                (cx, 0.0, plate_h * 0.5 + 0.006),
                (m_zn if tag == "L" else m_cu))

# 盐桥：U 形拱（两端插入两侧液面）
bridge_pts = [
    (LEFT_X, 0.0, 0.030),
    (LEFT_X, 0.0, 0.128),
    (0.0, 0.0, 0.150),
    (RIGHT_X, 0.0, 0.128),
    (RIGHT_X, 0.0, 0.030),
]
curve_tube("SaltBridge", bridge_pts, 0.0072, m_bridge)

# 导线：两电极顶部 → 中央仪表
curve_tube("Wire_L", [(LEFT_X, 0.0, 0.092), (LEFT_X, 0.0, 0.150),
                      (-0.032, 0.0, 0.180)], 0.0022, m_wire)
curve_tube("Wire_R", [(RIGHT_X, 0.0, 0.092), (RIGHT_X, 0.0, 0.150),
                      (0.032, 0.0, 0.180)], 0.0022, m_wire)

# 仪表（电压表）：外壳 + 霓虹读数条 + 指针横条
meter = box("Meter", (0.072, 0.030, 0.052), (0.0, 0.0, 0.196), m_body)
bev = meter.modifiers.new("Bevel", "BEVEL")
bev.width = 0.004
bev.segments = 3
box("MeterScreen", (0.050, 0.0018, 0.020), (0.0, -0.0155, 0.204), m_neon)
box("MeterNeedle", (0.0022, 0.0012, 0.014), (0.0, -0.0155, 0.190), m_neon)

# ---------------------------------------------------------------- 灯光
def area_light(name, loc, energy, size, color, target=(0.0, 0.0, 0.10)):
    li = bpy.data.lights.new(name, "AREA")
    li.energy = energy
    li.size = size
    li.color = color
    ob = bpy.data.objects.new(name, li)
    ob.location = loc
    bpy.context.scene.collection.objects.link(ob)
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return ob


# 灯位按「暗场 + 边缘光」设计：主光克制，霓虹边缘光负责轮廓
area_light("Key", (0.34, -0.62, 0.68), 20.0, 0.55, (1.0, 0.97, 0.92))
area_light("RimL", (-0.55, 0.35, 0.30), 14.0, 0.35, ACCENT)
area_light("RimR", (0.58, 0.32, 0.26), 12.0, 0.35, ACCENT)
area_light("FillCyan", (0.0, -0.30, 0.12), 3.0, 0.60, (0.12, 0.62, 0.80))

# 世界底色
world = bpy.data.worlds.new("NeonWorld")
scene.world = world
world.use_nodes = True
bg_node = world.node_tree.nodes.get("Background")
if bg_node:
    bg_node.inputs["Color"].default_value = BG_LINEAR + (1.0,)
    bg_node.inputs["Strength"].default_value = 1.0

# 视图变换：Standard 保持纯黑与霓虹黄的纯度（AgX 会把黑抬灰、把黄压暗）
try:
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
except Exception:
    pass

# ---------------------------------------------------------------- 相机
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 58.0
cam = bpy.data.objects.new("Cam", cam_data)
cam.location = (0.335, -0.635, 0.300)
bpy.context.scene.collection.objects.link(cam)
target = Vector((0.0, 0.0, 0.098))
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam
cam_data.dof.use_dof = True
cam_data.dof.focus_distance = (target - cam.location).length
cam_data.dof.aperture_fstop = 5.6

# ---------------------------------------------------------------- 渲染设置
# headless 优先 CYCLES/CPU：EEVEE 在无 GPU 的 -b 环境会卡在 GL 上下文（实测 CPU 0%）。
engine = "CYCLES"
scene.render.engine = engine
scene.cycles.device = "CPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.05
scene.cycles.use_denoising = True
if hasattr(scene.cycles, "denoiser"):
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
scene.cycles.max_bounces = 4
scene.cycles.transmission_bounces = 4
scene.render.threads_mode = "AUTO"

scene.render.resolution_x = RES_X
scene.render.resolution_y = RES_Y
scene.render.resolution_percentage = 100
scene.render.film_transparent = False

# 输出路径：-- 之后的第一个参数
argv = sys.argv
out = "p04-cell.png"
if "--" in argv:
    rest = argv[argv.index("--") + 1:]
    if rest:
        out = rest[0]
scene.render.filepath = out
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"

bpy.ops.render.render(write_still=True)
print("RENDER_DONE engine=%s out=%s" % (engine, out))
