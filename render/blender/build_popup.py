# -*- coding: utf-8 -*-
# 人教版·化学选择性必修1 P96 「图4-1 锌铜原电池」书页立体(pop-up book)复刻
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix

RNG = random.Random(7)
S = bpy.context.scene

PG    = r"C:\Users\ncx\Documents\deepseek-harness\default-workspace\chem-popup\pages"
IMG_L = PG + r"\p101_300.png"
IMG_R = PG + r"\p102_300.png"
FONT  = r"C:\Windows\Fonts\simhei.ttf"

PW, PH = 0.210, 0.297
ZPAGE  = 0.0206
FX, FY = -0.1663, -0.0100
BR, BH, BW, BX = 0.0172, 0.0298, 0.0011, 0.0210
ZLIQ_L = 0.0192

def clear():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)
    for grp in (bpy.data.meshes, bpy.data.curves, bpy.data.materials,
                bpy.data.lights, bpy.data.cameras, bpy.data.images, bpy.data.fonts):
        for b in list(grp):
            if b.users == 0:
                try: grp.remove(b)
                except Exception: pass

def col(name):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name); S.collection.children.link(c)
    return c

clear()
C_STAGE = col("00_Stage"); C_BOOK = col("01_Book"); C_HERO = col("02_Hero")
C_DET = col("03_Details"); C_LIT = col("04_Lighting"); C_CAM = col("05_Cameras")

# ---------------- materials ----------------
def nm(name):
    m = bpy.data.materials.get(name)
    if m: return m, m.node_tree, None
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])
    return m, nt, b

def sk(b, val, *names):
    for n in names:
        s = b.inputs.get(n)
        if s is not None:
            try:
                s.default_value = val; return True
            except Exception: pass
    return False

def eevee_glass(m):
    try: m.surface_render_method = 'DITHERED'
    except Exception:
        try: m.blend_method = 'HASHED'
        except Exception: pass
    for a in ('use_screen_refraction', 'use_raytrace_refraction'):
        try: setattr(m, a, True)
        except Exception: pass
    try: m.use_transparent_shadow = True
    except Exception: pass

def _blend(m):
    for a, v in (('surface_render_method', 'BLENDED'), ('blend_method', 'BLEND')): 
        try: setattr(m, a, v); return
        except Exception: pass

def mat_glass(name, tint=(0.86, 0.93, 0.98), rough=0.010, a_in=0.000, a_edge=0.55):
    """Fresnel-driven alpha glass: clear in the middle, bright at the silhouette."""
    m, nt, b = nm(name)
    if b is None: return m
    sk(b, (tint[0], tint[1], tint[2], 1.0), "Base Color")
    sk(b, 0.0, "Metallic"); sk(b, 1.45, "IOR"); sk(b, rough, "Roughness")
    sk(b, 0.0, "Transmission Weight", "Transmission")
    sk(b, 0.42, "Specular IOR Level", "Specular")
    lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.30
    pw = nt.nodes.new('ShaderNodeMath'); pw.operation = 'POWER'
    pw.inputs[1].default_value = 1.9
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['To Min'].default_value = a_in
    mr.inputs['To Max'].default_value = a_edge
    nt.links.new(lw.outputs['Facing'], pw.inputs[0])
    nt.links.new(pw.outputs[0], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], b.inputs['Alpha'])
    _blend(m)
    try: m.use_transparent_shadow = False
    except Exception: pass
    return m

def mat_liquid(name, color, trans=0.10, rough=0.14, alpha=0.72):
    m, nt, b = nm(name)
    if b is None: return m
    sk(b, (color[0], color[1], color[2], 1.0), "Base Color")
    sk(b, 0.0, "Metallic"); sk(b, 1.33, "IOR"); sk(b, 0.06, "Roughness")
    sk(b, trans, "Transmission Weight", "Transmission")
    sk(b, alpha, "Alpha")
    _blend(m)
    try: m.use_transparent_shadow = True
    except Exception: pass
    return m


def mat_glass_edge(name, tint=(0.82, 0.91, 0.97)):
    """Thin ring standing in for the glass silhouette: solid, glossy, catches highlights."""
    m, nt, b = nm(name)
    if b is None: return m
    sk(b, (tint[0], tint[1], tint[2], 1.0), "Base Color")
    sk(b, 0.0, "Metallic"); sk(b, 1.46, "IOR"); sk(b, 0.045, "Roughness")
    sk(b, 0.62, "Specular IOR Level", "Specular")
    return m

def mat_shadow(name, strength):
    """Radial contact shadow: transparent BSDF mixed with a dark diffuse disc."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    dif = nt.nodes.new('ShaderNodeBsdfDiffuse')
    dif.inputs['Color'].default_value = (0.012, 0.010, 0.009, 1.0)
    dif.inputs['Roughness'].default_value = 1.0
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vs = nt.nodes.new('ShaderNodeVectorMath'); vs.operation = 'SUBTRACT'
    vs.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(tc.outputs['Generated'], vs.inputs[0])
    ln = nt.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'
    nt.links.new(vs.outputs['Vector'], ln.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 0.06
    mr.inputs['From Max'].default_value = 0.49
    mr.inputs['To Min'].default_value = 1.0
    mr.inputs['To Max'].default_value = 0.0
    nt.links.new(ln.outputs['Value'], mr.inputs['Value'])
    pw = nt.nodes.new('ShaderNodeMath'); pw.operation = 'MULTIPLY'
    pw.inputs[1].default_value = strength
    nt.links.new(mr.outputs['Result'], pw.inputs[0])
    nt.links.new(pw.outputs[0], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(dif.outputs['BSDF'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    _blend(m)
    try: m.use_transparent_shadow = False
    except Exception: pass
    return m

def mat_metal(name, color, rough=0.30):
    m, nt, b = nm(name)
    if b is None: return m
    sk(b, (color[0], color[1], color[2], 1.0), "Base Color")
    sk(b, 1.0, "Metallic")
    tex = nt.nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 260.0; tex.inputs['Detail'].default_value = 8.0
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 0.0; mr.inputs['From Max'].default_value = 1.0
    mr.inputs['To Min'].default_value = max(0.02, rough - 0.10)
    mr.inputs['To Max'].default_value = rough + 0.10
    nt.links.new(tex.outputs['Fac'], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], b.inputs['Roughness'])
    return m

def mat_paper(name, color=(0.87, 0.855, 0.82), rough=0.82, bump=0.055):
    m, nt, b = nm(name)
    if b is None: return m
    sk(b, (color[0], color[1], color[2], 1.0), "Base Color")
    sk(b, 0.0, "Metallic"); sk(b, rough, "Roughness")
    sk(b, 0.35, "Specular IOR Level", "Specular")
    sk(b, 0.22, "Sheen Weight", "Sheen")
    tex = nt.nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 900.0; tex.inputs['Detail'].default_value = 6.0
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.0004
    nt.links.new(tex.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def mat_page(name, path):
    m, nt, b = nm(name)
    if b is None: return m
    tex = nt.nodes.new('ShaderNodeTexImage')
    try: tex.image = bpy.data.images.load(path, check_existing=True)
    except Exception: pass
    tex.interpolation = 'Linear'
    nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
    sk(b, 0.70, "Roughness"); sk(b, 0.0, "Metallic")
    sk(b, 0.16, "Sheen Weight", "Sheen")
    sk(b, 0.20, "Specular IOR Level", "Specular")
    return m

def mat_desk():
    m, nt, b = nm("MAT_Desk")
    if b is None: return m
    sk(b, (0.055, 0.035, 0.026, 1.0), "Base Color")
    sk(b, 0.0, "Metallic"); sk(b, 0.40, "Roughness")
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (2.0, 16.0, 1.0)
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 22.0; nz.inputs['Detail'].default_value = 10.0
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.40
    ramp.color_ramp.elements[0].color = (0.030, 0.018, 0.013, 1)
    ramp.color_ramp.elements[1].position = 0.64
    ramp.color_ramp.elements[1].color = (0.105, 0.062, 0.040, 1)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = 0.14; bp.inputs['Distance'].default_value = 0.0012
    nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def mat_emissive(name, color, strength=14.0):
    m, nt, b = nm(name)
    if b is None: return m
    sk(b, (color[0], color[1], color[2], 1.0), "Emission Color", "Emission")
    sk(b, strength, "Emission Strength")
    sk(b, (color[0], color[1], color[2], 1.0), "Base Color")
    return m

# ---------------- mesh ----------------
def mk(name, verts, faces, c, mat=None, smooth=False, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate(verbose=False)
    if uvs:
        ul = me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            for li in poly.loop_indices:
                ul.data[li].uv = uvs[me.loops[li].vertex_index]
    if smooth and len(me.polygons):
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update()
    ob = bpy.data.objects.new(name, me); c.objects.link(ob)
    if mat: ob.data.materials.append(mat)
    return ob

def recalc(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data); bm.free(); ob.data.update()

def rbox(name, sx, sy, sz, r, c, mat):
    """centred in X/Y, base at local z = 0"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, sz * 0.5), verts=bm.verts)
    if r > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=3,
                        affect='EDGES', clamp_overlap=True)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); c.objects.link(ob)
    if mat: ob.data.materials.append(mat)
    return ob

def lathe(name, profile, segs, c, mat, smooth=True):
    verts, faces, rings = [], [], []
    for (r, z) in profile:
        if r < 1e-7:
            rings.append(('p', len(verts))); verts.append((0.0, 0.0, z))
        else:
            idx = []
            for s in range(segs):
                a = 2 * math.pi * s / segs
                idx.append(len(verts)); verts.append((r * math.cos(a), r * math.sin(a), z))
            rings.append(('r', idx))
    for i in range(len(rings) - 1):
        t0, t1 = rings[i], rings[i + 1]
        if t0[0] == 'r' and t1[0] == 'r':
            a, b = t0[1], t1[1]
            for s in range(segs):
                s2 = (s + 1) % segs
                faces.append((a[s], a[s2], b[s2], b[s]))
        elif t0[0] == 'p' and t1[0] == 'r':
            b = t1[1]
            for s in range(segs):
                s2 = (s + 1) % segs
                faces.append((t0[1], b[s2], b[s]))
        elif t0[0] == 'r' and t1[0] == 'p':
            a = t0[1]
            for s in range(segs):
                s2 = (s + 1) % segs
                faces.append((a[s], a[s2], t1[1]))
    ob = mk(name, verts, faces, c, mat, smooth)
    recalc(ob); return ob

def catmull(pts, n_seg=10):
    P = [Vector(p) for p in pts]
    P = [P[0] + (P[0] - P[1])] + P + [P[-1] + (P[-1] - P[-2])]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for s in range(n_seg):
            t = s / n_seg; t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t +
                              (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
                              (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-2]); return out

def tube(name, pts, radius, c, mat, segs=16, caps=True, smooth=True):
    pts = [Vector(p) for p in pts]; n = len(pts); tans = []
    for i in range(n):
        if i == 0: t = pts[1] - pts[0]
        elif i == n - 1: t = pts[-1] - pts[-2]
        else: t = pts[i + 1] - pts[i - 1]
        tans.append(t.normalized() if t.length > 1e-9 else Vector((0, 0, 1)))
    ref = Vector((0, 0, 1))
    if abs(tans[0].dot(ref)) > 0.9: ref = Vector((1, 0, 0))
    nrm = (ref - tans[0] * tans[0].dot(ref)).normalized()
    verts, faces, rings = [], [], []
    for i in range(n):
        if i > 0:
            ax = tans[i - 1].cross(tans[i])
            if ax.length > 1e-9:
                ang = math.atan2(ax.length, tans[i - 1].dot(tans[i]))
                nrm = Matrix.Rotation(ang, 3, ax.normalized()) @ nrm
            nrm = (nrm - tans[i] * tans[i].dot(nrm)).normalized()
        bn = tans[i].cross(nrm).normalized()
        idx = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            idx.append(len(verts))
            verts.append(tuple(pts[i] + nrm * (math.cos(a) * radius) + bn * (math.sin(a) * radius)))
        rings.append(idx)
    for i in range(n - 1):
        a, b = rings[i], rings[i + 1]
        for s in range(segs):
            s2 = (s + 1) % segs
            faces.append((a[s], a[s2], b[s2], b[s]))
    if caps:
        faces.append(tuple(reversed(rings[0]))); faces.append(tuple(rings[-1]))
    ob = mk(name, verts, faces, c, mat, smooth)
    recalc(ob); return ob

def helix(cx, cy, z0, z1, turns, rad, n=40):
    return [(cx + rad * math.cos(2 * math.pi * turns * i / n),
             cy + rad * math.sin(2 * math.pi * turns * i / n),
             z0 + (z1 - z0) * i / n) for i in range(n + 1)]

def gutter(x):
    g = -0.0042 * math.exp(-(x / 0.0135) ** 2)
    o = max(0.0, abs(x) - 0.163) / 0.047
    return g + 0.0019 * (o ** 1.8)

def curved_slab(name, x0, x1, y0, y1, top_fn, bot_fn, nx, ny, c, mat):
    verts, faces = [], []
    for fn in (top_fn, bot_fn):
        for j in range(ny + 1):
            y = y0 + (y1 - y0) * j / ny
            for i in range(nx + 1):
                x = x0 + (x1 - x0) * i / nx
                verts.append((x, y, fn(x)))
    N = (nx + 1) * (ny + 1)
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
            faces.append((a + N, a + N + nx + 1, a + N + nx + 2, a + N + 1))
    edge = []
    for i in range(nx + 1): edge.append(i)
    for j in range(1, ny + 1): edge.append(j * (nx + 1) + nx)
    for i in range(nx - 1, -1, -1): edge.append(ny * (nx + 1) + i)
    for j in range(ny - 1, 0, -1): edge.append(j * (nx + 1))
    m = len(edge)
    for k in range(m):
        a = edge[k]; b = edge[(k + 1) % m]
        faces.append((a, b, b + N, a + N))
    ob = mk(name, verts, faces, c, mat, False)
    recalc(ob); return ob

def empty(name, loc, c):
    ob = bpy.data.objects.new(name, None); c.objects.link(ob); ob.location = loc
    return ob

# ================= build =================
M_DESK  = mat_desk()
M_COVER = mat_paper("MAT_Cover_Cloth", (0.020, 0.050, 0.060), 0.74, 0.03)
M_EDGE  = mat_paper("MAT_PageStack", (0.795, 0.780, 0.750), 0.90, 0.02)
M_PAPER = mat_paper("MAT_Paper", (0.865, 0.850, 0.820), 0.85, 0.06)
M_PGL   = mat_page("MAT_Page_L", IMG_L)
M_PGR   = mat_page("MAT_Page_R", IMG_R)
M_GLASS = mat_glass("MAT_Glass")
M_RIM   = mat_glass_edge("MAT_GlassEdge")
M_AGAR  = mat_liquid("MAT_Agar", (0.93, 0.42, 0.44), 0.20, 0.26, 0.96)
M_ZN    = mat_metal("MAT_Zinc", (0.640, 0.660, 0.695), 0.44)
M_CU    = mat_metal("MAT_Copper", (0.880, 0.375, 0.165), 0.30)
M_WIRE  = mat_metal("MAT_Wire", (0.720, 0.320, 0.170), 0.24)
M_ZNSOL = mat_liquid("MAT_ZnSO4", (0.60, 0.76, 0.86), 0.14, 0.05, 0.60)
M_CUSOL = mat_liquid("MAT_CuSO4", (0.020, 0.150, 0.540), 0.18, 0.04, 0.62)
M_BODY  = mat_paper("MAT_Meter_Body", (0.900, 0.895, 0.875), 0.42, 0.01)
M_FACE  = mat_paper("MAT_Meter_Face", (0.945, 0.940, 0.915), 0.55, 0.01)
M_NEED  = mat_metal("MAT_Needle", (0.620, 0.070, 0.040), 0.30)
M_DARK  = mat_paper("MAT_Ink", (0.030, 0.032, 0.035), 0.55, 0.01)
M_E     = mat_emissive("MAT_Electron", (1.0, 0.58, 0.16), 18.0)

# desk
dv = [(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)]
mk("GEO_Desk", dv, [(0, 1, 2, 3)], C_STAGE, M_DESK)

BOOK = empty("CTL_Book", (0, 0, 0), C_BOOK)
BOOK.rotation_euler = (0.0, 0.0, math.radians(-6.0))

def under_book(ob):
    ob.parent = BOOK
    ob.matrix_parent_inverse = Matrix.Identity(4)
    return ob

for sgn, sx_ in ((-1, "L"), (1, "R")):
    x0 = -0.216 if sgn < 0 else 0.0
    x1 = 0.0 if sgn < 0 else 0.216
    under_book(curved_slab("GEO_Cover_" + sx_, x0, x1, -0.152, 0.152,
                           lambda x: 0.0032, lambda x: 0.0, 6, 6, C_BOOK, M_COVER))

under_book(curved_slab("GEO_PageBlock", -0.2075, 0.2075, -0.1465, 0.1465,
                       lambda x: ZPAGE - 0.0005 + gutter(x),
                       lambda x: 0.0031, 48, 8, C_BOOK, M_EDGE))

def page_mesh(name, x0, x1, mat):
    nx, ny = 44, 56
    verts, uvs = [], []
    for j in range(ny + 1):
        v = j / ny; y = -PH / 2 + v * PH
        for i in range(nx + 1):
            u = i / nx; x = x0 + u * (x1 - x0)
            verts.append((x, y, ZPAGE + gutter(x))); uvs.append((u, v))
    faces = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    return mk(name, verts, faces, C_BOOK, mat, True, uvs)

under_book(page_mesh("GEO_PageL", -PW, 0.0, M_PGL))
under_book(page_mesh("GEO_PageR", 0.0, PW, M_PGR))

# ---- pop-up root ----
PUP = empty("CTL_Popup", (FX, FY, ZPAGE), C_HERO)
PUP.parent = BOOK
PUP.matrix_parent_inverse = Matrix.Identity(4)
PUP.scale = (1.82, 1.82, 1.82)

def hero(ob, local):
    ob.parent = PUP
    ob.matrix_parent_inverse = Matrix.Identity(4)
    ob.location = local
    return ob

# ---- beakers ----
def torus(name, r, z, tube, mat_, segs=64, sides=12):
    r = max(tube * 1.02, r)
    prof = [(r + tube * math.cos(2 * math.pi * i / sides),
             z + tube * math.sin(2 * math.pi * i / sides)) for i in range(sides + 1)]
    return lathe(name, prof, segs, C_HERO, mat_)

def beaker(tag, x, lmat, level):
    # 玻璃只保留杯沿、杯底棱线与液面线，换取干净的轮廓
    hero(torus("GEO_Beaker_" + tag, BR, BH, 0.00062, M_RIM, 72, 12), (x, 0, 0))
    lr = BR - BW - 0.0007
    liq = lathe("GEO_Liquid_" + tag,
                [(0.0, 0.0), (lr * 0.6, 0.0), (lr, 0.0012), (lr, level - 0.0014),
                 (lr - 0.0003, level), (0.0, level)], 64, C_HERO, lmat)
    hero(liq, (x, 0, BW + 0.0002))
    hero(torus("GEO_LiqEdge_" + tag, lr - 0.0004, level, 0.00030, M_RIM, 64, 8), (x, 0, BW + 0.0002))

def shadow_blob(name, x, y, rx, ry, strength, zz=0.00018):
    v = [(-rx, -ry, 0.0), (rx, -ry, 0.0), (rx, ry, 0.0), (-rx, ry, 0.0)]
    ob = mk(name, v, [(0, 1, 2, 3)], C_HERO, mat_shadow("MAT_" + name, strength), False)
    hero(ob, (x, y, zz))
    return ob

if os.environ.get("POPUP_SH", "0") == "1":
    shadow_blob("SH_Zn", -BX, 0.0, 0.0230, 0.0215, 0.55)
    shadow_blob("SH_Cu",  BX, 0.0, 0.0230, 0.0215, 0.55)
    shadow_blob("SH_All", 0.0, 0.002, 0.0480, 0.0360, 0.26, zz=0.00010)
beaker("Zn", -BX, M_ZNSOL, ZLIQ_L)
beaker("Cu",  BX, M_CUSOL, ZLIQ_L)

# electrodes (base at the beaker floor)
for tag, x, mat_, h in (("Zn", -BX, M_ZN, 0.0312), ("Cu", BX, M_CU, 0.0306)):
    e = rbox("GEO_Electrode_" + tag, 0.0132, 0.0016, h, 0.0006, C_HERO, mat_)
    hero(e, (x, 0.0050, BW + 0.0008))

# coils + wire
for sx in (-1, 1):
    x = sx * BX
    hero(tube("GEO_Clamp_" + ("Zn" if sx < 0 else "Cu"),
              [(x, 0.0050, 0.0300), (x, 0.0050, 0.0328)], 0.00115, C_DET, M_WIRE, segs=12, caps=True), (0, 0, 0))

MZ = 0.0432
for sx in (-1, 1):
    x = sx * BX
    seg = [(x, 0.0050, 0.0328), (x, 0.0058, 0.0356),
           (sx * 0.0122, 0.0064, 0.0392), (sx * 0.0098, 0.0066, MZ)]
    hero(tube("GEO_Wire_" + ("Zn" if sx < 0 else "Cu"),
              catmull(seg, 8), 0.00082, C_DET, M_WIRE, segs=12, caps=True), (0, 0, 0))

# ---- ammeter (face toward -Y, i.e. toward camera) ----
MB = 0.0086
body = lathe("GEO_Meter_Body",
             [(0.0, -0.0036), (MB * 0.80, -0.0036), (MB, -0.0016), (MB, 0.0036),
              (MB * 0.94, 0.0038), (0.0, 0.0038)], 48, C_HERO, M_BODY)
body.rotation_euler = (math.radians(90), 0, 0)
YF = 0.0068
body.location = (0, YF + 0.0038, MZ)
face = lathe("GEO_Meter_Face",
             [(0.0, 0.0), (MB * 0.80, 0.0), (MB * 0.855, 0.0006), (0.0, 0.0006)],
             48, C_HERO, M_FACE)
face.rotation_euler = (math.radians(90), 0, 0)
face.location = (0, YF - 0.0026, MZ)
bez = tube("GEO_Meter_Bezel",
           [(MB * 0.90 * math.cos(a), 0.0, MB * 0.90 * math.sin(a))
            for a in [2 * math.pi * i / 64 for i in range(65)]],
           0.00095, C_HERO, M_BODY, segs=10, caps=False)
bez.location = (0, YF - 0.0030, MZ)
NPIV_Z = MZ - MB * 0.42
need = rbox("GEO_Meter_Needle", 0.00042, 0.00030, 0.0078, 0.0, C_HERO, M_NEED)
need.rotation_euler = (0, math.radians(-40), 0)
need.location = (0, YF - 0.0036, NPIV_Z)
arcl = tube("GEO_Meter_Scale",
            [(MB * 0.72 * math.sin(math.radians(-54 + i * 5.4)), 0.0,
              MB * 0.72 * math.cos(math.radians(-54 + i * 5.4))) for i in range(21)],
            0.00034, C_DET, M_DARK, segs=8, caps=False)
arcl.location = (0, YF - 0.0037, NPIV_Z)
for sx in (-1, 1):
    p = lathe("GEO_Post_" + str(sx),
              [(0.0, 0.0), (0.0011, 0.0), (0.0011, 0.0018), (0.0, 0.0018)],
              20, C_DET, M_CU)
    hero(p, (sx * 0.0070, YF + 0.0030, MZ - MB * 0.98))
hero(body, (0, YF + 0.0038, MZ))
hero(face, (0, YF - 0.0026, MZ))
hero(bez, (0, YF - 0.0030, MZ))
hero(need, (0, YF - 0.0036, NPIV_Z))
hero(arcl, (0, YF - 0.0037, NPIV_Z))

# ---- salt bridge ----
BY = 0.0105
BP = [(-BX, BY, 0.0090), (-BX, BY, 0.0180), (-BX + 0.0010, BY, 0.0285),
      (-0.0110, BY, 0.0350), (0.0, BY, 0.0362),
      (0.0110, BY, 0.0350), (BX - 0.0010, BY, 0.0285),
      (BX, BY, 0.0180), (BX, BY, 0.0090)]
bpath = catmull(BP, 9)
hero(tube("GEO_SaltBridge", bpath, 0.00245, C_HERO, M_GLASS, segs=20, caps=True), (0, 0, 0))
hero(tube("GEO_SaltBridge_Agar", bpath[2:-2], 0.00185, C_HERO, M_AGAR, segs=16, caps=True), (0, 0, 0))

# ---- electrons path ----
E_PATH = []
for sx in (-1, 1):
    E_PATH += [(sx * BX, 0.0052, 0.0328), (sx * BX, 0.0056, 0.0356),
               (sx * 0.0122, 0.0063, 0.0392), (sx * 0.0098, 0.0066, MZ)]
EP = catmull(E_PATH, 14)

ELECTRONS = []
for k in range(9):
    s = lathe("GEO_E_%02d" % k,
              [(0.0, -0.00105), (0.00085, -0.00058), (0.00105, 0.0),
               (0.00085, 0.00058), (0.0, 0.00105)], 16, C_DET, M_E)
    hero(s, (0, 0, 0))
    ELECTRONS.append(s)

# ---- labels ----
def txt(name, body_text, size, mat, ext=0.00012):
    cu = bpy.data.curves.new("TXT_" + name, 'FONT')
    cu.body = body_text
    try: cu.font = bpy.data.fonts.load(FONT)
    except Exception:
        try: cu.font = bpy.data.fonts.load("C:/Windows/Fonts/arial.ttf")
        except Exception: pass
    cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.extrude = ext
    ob = bpy.data.objects.new("TXT_" + name, cu)
    C_DET.objects.link(ob)
    ob.data.materials.append(mat)
    return ob

# ================= lighting =================
def area(name, loc, target, energy, sx, sy, color):
    ld = bpy.data.lights.new(name, 'AREA'); ld.energy = energy; ld.color = color
    ld.shape = 'RECTANGLE'; ld.size = sx; ld.size_y = sy
    ob = bpy.data.objects.new(name, ld); C_LIT.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return ob

TGT = (FX + 0.01, FY, 0.030)
area("LGT_Key",  (-0.62, -0.58, 0.55), TGT, 11.0, 0.20, 0.20, (1.0, 0.93, 0.84))
area("LGT_Fill", (0.58, -0.46, 0.40),  TGT,  2.4, 1.40, 1.40, (0.80, 0.88, 1.0))
area("LGT_Rim",  (0.30, 0.70, 0.52),   TGT,  5.0, 1.00, 0.34, (1.0, 0.85, 0.68))
area("LGT_Top",  (FX + 0.01, -0.04, 0.86), TGT, 3.2, 1.70, 1.70, (1.0, 0.97, 0.92))
_EMUL = float(os.environ.get("POPUP_ENER", "1.0"))
if _EMUL != 1.0:
    for _o in C_LIT.objects:
        _o.data.energy *= _EMUL

w = bpy.data.worlds.new("W"); S.world = w; w.use_nodes = True
nt = w.node_tree; nt.nodes.clear()
bgn = nt.nodes.new('ShaderNodeBackground')
bgn.inputs['Color'].default_value = (0.155, 0.165, 0.190, 1.0)
bgn.inputs['Strength'].default_value = 0.80
wo = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(bgn.outputs['Background'], wo.inputs['Surface'])

# ================= camera =================
CAMT = empty("CTL_Cam_Target", (FX + 0.006, FY + 0.004, 0.062), C_CAM)
cd = bpy.data.cameras.new("CAM_Hero")
cd.lens = 85.0; cd.sensor_width = 36.0; cd.clip_start = 0.02; cd.clip_end = 20.0
cam = bpy.data.objects.new("CAM_Hero", cd); C_CAM.objects.link(cam)
S.camera = cam
tr = cam.constraints.new(type='TRACK_TO'); tr.target = CAMT
tr.track_axis = 'TRACK_NEGATIVE_Z'; tr.up_axis = 'UP_Y'
cd.dof.use_dof = True; cd.dof.focus_object = CAMT; cd.dof.aperture_fstop = 5.6

def cam_at(az_deg, el_deg, dist, tgt):
    az, el = math.radians(az_deg), math.radians(el_deg)
    return (tgt[0] + dist * math.cos(el) * math.sin(az),
            tgt[1] - dist * math.cos(el) * math.cos(az),
            tgt[2] + dist * math.sin(el))

cam.location = cam_at(-28, 24, 0.500, CAMT.location)

# ================= render =================
def engine():
    items = {i.identifier for i in S.render.bl_rna.properties['engine'].enum_items}
    if 'BLENDER_EEVEE' in items: return 'BLENDER_EEVEE'
    if 'BLENDER_EEVEE_NEXT' in items: return 'BLENDER_EEVEE_NEXT'
    return 'CYCLES'
S.render.engine = engine()
S.render.resolution_x = 1080; S.render.resolution_y = 1350
S.render.resolution_percentage = 100
S.render.film_transparent = False
try: S.eevee.taa_render_samples = 64
except Exception: pass
try: S.eevee.use_raytracing = bool(int(os.environ.get("POPUP_RT", "0")))
except Exception: pass
S.view_settings.view_transform = 'AgX'
try: S.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass

# ================= animation =================
S.frame_start = 1; S.frame_end = 120
PUP_OBJS = [o for o in C_HERO.objects if o.parent is PUP]

def fcurves(ob):
    ad = ob.animation_data
    if not ad or not ad.action: return []
    a = ad.action
    if hasattr(a, 'fcurves') and len(a.fcurves): return list(a.fcurves)
    out = []
    if hasattr(a, 'layers'):
        slot = getattr(ad, 'action_slot', None)
        for layer in a.layers:
            for st in layer.strips:
                try:
                    bag = st.channelbag(slot) if slot else None
                    if bag: out.extend(bag.fcurves)
                except Exception: pass
    return out

def pop(ob, f0, dur=18):
    ob.scale = (1, 1, 0.001)
    ob.keyframe_insert("scale", index=2, frame=f0)
    ob.scale = (1, 1, 1.0)
    ob.keyframe_insert("scale", index=2, frame=f0 + dur)

GROUPS = [("Beaker", 16), ("Liquid", 18), ("Electrode", 26), ("Coil", 40),
          ("SaltBridge", 46), ("Wire", 54), ("Meter", 58), ("Needle", 62),
          ("Post", 62), ("Card", 72), ("TXT", 78)]
for key, f0 in GROUPS:
    for ob in PUP_OBJS:
        if key in ob.name:
            pop(ob, f0)

for ob in PUP_OBJS:
    for fc in fcurves(ob):
        for kp in fc.keyframe_points:
            kp.interpolation = 'BACK'
            try: kp.easing = 'EASE_OUT'
            except Exception: pass

# needle swing
need.animation_data_clear()
need.rotation_euler = (0, math.radians(-40), 0)
need.keyframe_insert("rotation_euler", index=1, frame=1)
need.keyframe_insert("rotation_euler", index=1, frame=80)
need.rotation_euler = (0, math.radians(24), 0)
need.keyframe_insert("rotation_euler", index=1, frame=94)
need.rotation_euler = (0, math.radians(14), 0)
need.keyframe_insert("rotation_euler", index=1, frame=102)
need.rotation_euler = (0, math.radians(19), 0)
need.keyframe_insert("rotation_euler", index=1, frame=110)
for fc in fcurves(need):
    for kp in fc.keyframe_points:
        kp.interpolation = 'BEZIER'

# electrons
N = len(EP)
for k, s in enumerate(ELECTRONS):
    s.keyframe_insert("scale", frame=1)
    s.scale = (1, 1, 1)
    s.keyframe_insert("scale", frame=86)
    s.scale = (0, 0, 0)
    s.keyframe_insert("scale", frame=86)
    s.scale = (1, 1, 1)
    for step in range(14):
        fr = 86 + step * 3
        idx = int((((step / 13.0) + k * 0.11) % 1.0) * (N - 2))
        p = EP[idx]
        s.location = (p.x, p.y, p.z)
        s.keyframe_insert("location", frame=fr)
    for fc in fcurves(s):
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'

# camera push-in
cam.animation_data_clear()
for fr, dist in ((1, 0.545), (60, 0.520), (120, 0.500)):
    cam.location = cam_at(-28 - fr * 0.020, 24 - fr * 0.008, dist, CAMT.location)
    cam.keyframe_insert("location", frame=fr)
for fc in fcurves(cam):
    for kp in fc.keyframe_points:
        kp.interpolation = 'BEZIER'

S.frame_set(120)

# ---- diagnostics ----
def bbox(names):
    xs, ys, zs = [], [], []
    for n in names:
        o = bpy.data.objects.get(n)
        if not o: continue
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            xs.append(w.x); ys.append(w.y); zs.append(w.z)
    if not xs: return None
    return (round(min(xs), 3), round(max(xs), 3), round(min(ys), 3),
            round(max(ys), 3), round(min(zs), 3), round(max(zs), 3))

print("DBG cam_loc", tuple(round(v, 3) for v in cam.location))
print("DBG cam_rot", tuple(round(v, 3) for v in cam.rotation_euler))
print("DBG book", bbox(["GEO_PageL", "GEO_PageR", "GEO_PageBlock"]))
print("DBG popup", bbox(["GEO_Beaker_Zn", "GEO_SaltBridge", "GEO_Meter_Body"]))
print("DBG desk", bbox(["GEO_Desk"]))
for im in bpy.data.images:
    print("DBG img", im.name, im.size[:], im.has_data)
print("DBG lights", [round(o.data.energy, 1) for o in C_LIT.objects])
print("BUILD_OK objs=%d polys=%d" % (len(bpy.data.objects),
      sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')))

# ---- optional self-render with the scene's own camera + lights ----
import sys as _sys, time as _time
if ("--render" in _sys.argv) or os.environ.get("POPUP_RENDER") == "1":
    S.render.resolution_x = int(os.environ.get("POPUP_W", "720"))
    S.render.resolution_y = int(os.environ.get("POPUP_H", "900"))
    S.render.resolution_percentage = 100
    S.render.image_settings.color_mode = 'RGBA'
    _pass = os.environ.get("POPUP_PASS", "full")
    if _pass == "page":
        for _o in C_HERO.objects:
            _o.hide_render = True
    elif _pass == "pop":
        for _o in C_BOOK.objects:
            _o.hide_render = True
        for _o in C_STAGE.objects:
            _o.hide_render = True
        S.render.film_transparent = True
    try: S.eevee.taa_render_samples = int(os.environ.get("POPUP_SPP", "32"))
    except Exception: pass
    _fr = int(os.environ.get("POPUP_FRAME", "120"))
    _seq = os.environ.get("POPUP_SEQ", "").strip()
    _frames = [int(v) for v in _seq.split(",") if v.strip()] if _seq else [_fr]
    _shot = os.environ.get("POPUP_SHOT", "edit_a.png")
    S.render.image_settings.file_format = 'PNG'
    _base = os.path.join(PG + r"\..\out", _shot)
    for _f in _frames:
        S.frame_set(_f)
        if len(_frames) > 1:
            _stem, _ext = os.path.splitext(_base)
            S.render.filepath = "%s_f%03d%s" % (_stem, _f, _ext or ".png")
        else:
            S.render.filepath = _base
        _t0 = _time.time()
        bpy.ops.render.render(write_still=True)
        print("RENDER_DONE", S.render.filepath, round(_time.time() - _t0, 1), flush=True)

