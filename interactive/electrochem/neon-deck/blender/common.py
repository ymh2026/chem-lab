# -*- coding: utf-8 -*-
"""
Blender 场景公用件（霓虹制图 · 电化学课件）
============================================
被 p04/p07/p10/p12 等场景脚本 import。约束同 P04：
  · 颜色槽是线性空间：sRGB #0a0a0a → 0.00303（写死成 BG_LINEAR）
  · headless 一律 CYCLES/CPU（EEVEE 无 GPU 会卡在 GL 上下文）
  · 只用 bpy.data / bmesh，不用上下文敏感的 bpy.ops（render 除外）
"""
import bpy
import bmesh
import sys
from mathutils import Vector

ACCENT = (0.980, 0.800, 0.082)        # #facc15
BG_LINEAR = (0.00303, 0.00303, 0.00303)  # sRGB #0a0a0a


# ------------------------------------------------------------------ 基础
def set_in(node, names, value):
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


def mat(name, base=(0.5, 0.5, 0.5, 1.0), metallic=0.0, roughness=0.5,
        transmission=None, alpha=None, ior=None, emission=None, emit_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    set_in(b, "Base Color", base)
    set_in(b, "Metallic", metallic)
    set_in(b, "Roughness", roughness)
    if transmission is not None:
        set_in(b, ("Transmission Weight", "Transmission"), transmission)
    if alpha is not None:
        set_in(b, "Alpha", alpha)
    if ior is not None:
        set_in(b, "IOR", ior)
    if emission is not None:
        set_in(b, ("Emission Color", "Emission"), emission)
        set_in(b, "Emission Strength", emit_strength)
    return m


def neon_mat(name="M_Neon", strength=4.2):
    return mat(name, base=ACCENT + (1.0,), emission=ACCENT + (1.0,), emit_strength=strength)


# ------------------------------------------------------------------ 几何
def _obj(name, bm, m=None, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    if m:
        ob.data.materials.append(m)
    return ob


def tube(name, r, depth, loc=(0, 0, 0), segments=72, m=None, caps=False, r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=segments,
                          radius1=r, radius2=(r if r2 is None else r2), depth=depth)
    return _obj(name, bm, m, loc)


def box(name, size, loc, m=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    return _obj(name, bm, m, loc)


def sphere(name, r, loc, m=None, segments=48, rings=24):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=r)
    return _obj(name, bm, m, loc)


def curve_tube(name, pts, radius, m, res=16):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.resolution_u = res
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
    ob.data.materials.append(m)
    return ob


def beaker(name, cx, radius, height, m_glass, m_sol, sol_level, m_neon, wall=0.0022):
    """开口烧杯 + 溶液 + 杯口霓虹环。返回 (wall_obj,)"""
    wall_ob = tube(name + "_wall", radius, height, (cx, 0.0, height * 0.5), m=m_glass)
    mod = wall_ob.modifiers.new("Solidify", "SOLIDIFY")
    mod.thickness = wall
    mod.offset = -1.0
    mod.use_rim = True
    sol_h = sol_level - 0.004
    tube(name + "_sol", radius - wall - 0.0012, sol_h,
         (cx, 0.0, sol_h * 0.5 + 0.004), segments=64, m=m_sol, caps=True)
    tube(name + "_rim", radius + 0.0016, 0.0028, (cx, 0.0, height), m=m_neon)
    return wall_ob


# ------------------------------------------------------------------ 灯光 / 世界 / 相机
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


def world_dark():
    w = bpy.data.worlds.new("NeonWorld")
    bpy.context.scene.world = w
    w.use_nodes = True
    b = w.node_tree.nodes.get("Background")
    if b:
        b.inputs["Color"].default_value = BG_LINEAR + (1.0,)
        b.inputs["Strength"].default_value = 1.0


def camera(loc, target, lens=58.0, fstop=5.6):
    cd = bpy.data.cameras.new("Cam")
    cd.lens = lens
    cam = bpy.data.objects.new("Cam", cd)
    cam.location = loc
    bpy.context.scene.collection.objects.link(cam)
    t = Vector(target)
    cam.rotation_euler = (t - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    cd.dof.use_dof = True
    cd.dof.focus_distance = (t - Vector(loc)).length
    cd.dof.aperture_fstop = fstop
    return cam


# ------------------------------------------------------------------ 清场 + 渲染
def cleanup():
    for coll in (bpy.data.objects, bpy.data.meshes, bpy.data.materials,
                 bpy.data.curves, bpy.data.lights, bpy.data.cameras, bpy.data.worlds):
        for item in list(coll):
            coll.remove(item)


def setup_render(out, rx=1200, ry=780, samples=16):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.05
    sc.cycles.use_denoising = True
    if hasattr(sc.cycles, "denoiser"):
        try:
            sc.cycles.denoiser = "OPENIMAGEDENOISE"
        except Exception:
            pass
    sc.cycles.max_bounces = 4
    sc.cycles.transmission_bounces = 4
    sc.render.resolution_x = rx
    sc.render.resolution_y = ry
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    sc.render.threads_mode = "AUTO"
    try:
        sc.view_settings.view_transform = "Standard"
        sc.view_settings.look = "None"
        sc.view_settings.exposure = 0.0
        sc.view_settings.gamma = 1.0
    except Exception:
        pass
    sc.render.filepath = out
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGB"
    return sc


def output_arg(default="out.png"):
    argv = sys.argv
    if "--" in argv:
        rest = argv[argv.index("--") + 1:]
        if rest:
            return rest[0]
    return default


def render(out):
    bpy.ops.render.render(write_still=True)
    print("RENDER_DONE out=%s" % out)
