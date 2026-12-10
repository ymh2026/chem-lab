# 抗酸剂超级实验室 —— 丁腈手套 / 3M 式护目镜 / 台式 pH 计（Blender 5.x，headless 安全）
import bpy, bmesh, math
from mathutils import Matrix, Vector

# ---------- 基础工具 ----------
def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)
    for g in (bpy.data.meshes, bpy.data.materials, bpy.data.metaballs):
        for b in list(g):
            if b.users == 0:
                g.remove(b)

def col(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c

def link(obj, c):
    c.objects.link(obj)
    return obj

def mat(name, base, rough=0.5, metal=0.0, trans=0.0, emit=None, emit_str=0.0, ior=1.45, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    def setv(*names, v):
        for n in names:
            s = b.inputs.get(n)
            if s is not None:
                s.default_value = v
                return
    setv("Base Color", v=(*base, 1.0))
    setv("Roughness", v=rough)
    setv("Metallic", v=metal)
    setv("IOR", v=ior)
    if trans > 0:
        setv("Transmission Weight", "Transmission", v=trans)
        m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else m.blend_method
    if emit:
        setv("Emission Color", "Emission", v=(*emit, 1.0))
        setv("Emission Strength", v=emit_str)
    if coat > 0:
        setv("Coat Weight", "Clearcoat", v=coat)
    return m

def smooth(obj):
    me = obj.data
    if len(me.polygons):
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update()

def bevel(obj, w=0.0015, seg=2):
    md = obj.modifiers.new("Bevel", 'BEVEL')
    md.width = w; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(45)

def box(name, sx, sy, sz, loc=(0,0,0), rot=(0,0,0), m=None, c=None, bev=0.0):
    me = bpy.data.meshes.new(name + "_M")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc; o.rotation_euler = rot
    if m: o.data.materials.append(m)
    if bev: bevel(o, bev, 2)
    return link(o, c) if c else o

def cyl(name, r1, r2, h, loc=(0,0,0), rot=(0,0,0), seg=32, m=None, c=None, bev=0.0):
    me = bpy.data.meshes.new(name + "_M")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg,
                          radius1=r1, radius2=r2, depth=h)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc; o.rotation_euler = rot
    if m: o.data.materials.append(m)
    if bev: bevel(o, bev, 2)
    return link(o, c) if c else o

def sph(name, r, loc=(0,0,0), scale=(1,1,1), m=None, c=None, seg=24, ring=16):
    me = bpy.data.meshes.new(name + "_M")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=r)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc; o.scale = scale
    if m: o.data.materials.append(m)
    smooth(o)
    return link(o, c) if c else o

def torus(name, R, r, loc=(0,0,0), rot=(0,0,0), seg=48, mseg=12, m=None, c=None, arc=2*math.pi):
    me = bpy.data.meshes.new(name + "_M")
    bm = bmesh.new()
    segs = max(8, int(seg * arc / (2*math.pi)))
    rings = []
    for i in range(segs + (0 if arc >= 2*math.pi - 1e-6 else 1)):
        a = arc * i / segs
        cx, cy = math.cos(a) * R, math.sin(a) * R
        ring = []
        for j in range(mseg):
            b = 2 * math.pi * j / mseg
            rr = r
            x = (R + rr * math.cos(b)) * math.cos(a)
            y = (R + rr * math.cos(b)) * math.sin(a)
            z = rr * math.sin(b)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    bm.verts.ensure_lookup_table()
    closed = arc >= 2*math.pi - 1e-6
    for i in range(len(rings) - (0 if closed else 1)):
        a, b = rings[i], rings[(i+1) % len(rings)]
        for j in range(mseg):
            j2 = (j + 1) % mseg
            try: bm.faces.new((a[j], a[j2], b[j2], b[j]))
            except ValueError: pass
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc; o.rotation_euler = rot
    if m: o.data.materials.append(m)
    smooth(o)
    return link(o, c) if c else o

# ======================= 1. 丁腈手套 =======================
def build_gloves(c):
    blue = mat("Nitrile_Blue", (0.045, 0.16, 0.55), rough=0.68, coat=0.10)
    # 用「胶囊体拼装 + 体素重构」得到一体的手套表面（比 metaball 稳）
    parts = bpy.data.meshes.new("GloveParts")
    bm = bmesh.new()
    def capsule(p0, p1, r, seg=20, rings=10):
        p0 = Vector(p0); p1 = Vector(p1)
        d = p1 - p0; L = d.length
        if L < 1e-6: return
        zaxis = d.normalized()
        # 正交基
        up = Vector((0, 0, 1)) if abs(zaxis.z) < 0.9 else Vector((1, 0, 0))
        xa = zaxis.cross(up).normalized(); ya = zaxis.cross(xa).normalized()
        ring_list = []
        # 两端半球 + 中间圆柱
        steps = [(-r, 0.0)] + [(L * t, r) for t in (0.0, 1.0)] + [(L + r, 0.0)]
        nseg = 14
        verts_rings = []
        for (dist, rad) in steps:
            ctr = p0 + zaxis * dist
            ring = []
            for k in range(nseg):
                a = 2 * math.pi * k / nseg
                ring.append(bm.verts.new(ctr + xa * (math.cos(a) * rad) + ya * (math.sin(a) * rad)))
            verts_rings.append(ring)
        # 端面
        cap0 = bm.verts.new(p0 - zaxis * r)
        cap1 = bm.verts.new(p1 + zaxis * r)
        for k in range(nseg):
            k2 = (k + 1) % nseg
            bm.faces.new((cap0, verts_rings[0][k2], verts_rings[0][k]))
            bm.faces.new((cap1, verts_rings[-1][k], verts_rings[-1][k2]))
        for a in range(len(verts_rings) - 1):
            for k in range(nseg):
                k2 = (k + 1) % nseg
                bm.faces.new((verts_rings[a][k], verts_rings[a][k2], verts_rings[a+1][k2], verts_rings[a+1][k]))
    def ellipsoid(c, rx, ry, rz, nu=24, nv=16):
        c = Vector(c)
        grid = []
        for i in range(nv + 1):
            th = math.pi * i / nv
            row = []
            for k in range(nu):
                ph = 2 * math.pi * k / nu
                row.append(bm.verts.new((c.x + rx * math.sin(th) * math.cos(ph),
                                          c.y + ry * math.sin(th) * math.sin(ph),
                                          c.z + rz * math.cos(th))))
            grid.append(row)
        for i in range(nv):
            for k in range(nu):
                k2 = (k + 1) % nu
                try: bm.faces.new((grid[i][k], grid[i][k2], grid[i+1][k2], grid[i+1][k]))
                except ValueError: pass

    def one(oy, flip=1):
        # 掌心
        ellipsoid((0.004, oy, 0.0), 0.042, 0.055, 0.017)
        ellipsoid((-0.034, oy, 0.0), 0.036, 0.046, 0.016)
        # 腕
        capsule((-0.055, oy, 0.0), (-0.105, oy, 0.0), 0.026)
        # 四指（各两段，微屈）
        F = [(-0.030, 0.0082, 0.040, 0.030), (-0.010, 0.0088, 0.046, 0.034),
             (0.010, 0.0086, 0.044, 0.032), (0.029, 0.0076, 0.036, 0.026)]
        for (zz, rr, l1, l2) in F:
            x0 = 0.040
            p0 = (x0, oy + zz * flip, 0.0)
            p1 = (x0 + l1, oy + zz * flip, -0.004)
            p2 = (x0 + l1 + l2, oy + zz * flip, -0.013)
            capsule(p0, p1, rr); capsule(p1, p2, rr * 0.92)
        # 拇指
        t0 = (0.010, oy + 0.040 * flip, -0.004)
        t1 = (0.030, oy + 0.058 * flip, -0.012)
        t2 = (0.052, oy + 0.066 * flip, -0.020)
        capsule(t0, t1, 0.0110); capsule(t1, t2, 0.0098)

    one(-0.056, 1)
    one(0.056, -1)
    bm.to_mesh(parts); bm.free()
    go = bpy.data.objects.new("Gloves", parts)
    c.objects.link(go)
    # 体素重构：把重叠实体融成一整块手套
    md = go.modifiers.new("Remesh", 'REMESH')
    md.mode = 'VOXEL'
    md.voxel_size = 0.0016
    bpy.context.view_layer.objects.active = go
    go.select_set(True)
    with bpy.context.temp_override(selected_objects=[go], active_object=go, object=go):
        bpy.ops.object.modifier_apply(modifier=md.name)
    dm = go.modifiers.new("Decimate", 'DECIMATE')
    dm.ratio = 0.28
    with bpy.context.temp_override(selected_objects=[go], active_object=go, object=go):
        bpy.ops.object.modifier_apply(modifier=dm.name)
    go.data.materials.append(blue)
    smooth(go)
    sm = go.modifiers.new("Smooth", 'SMOOTH')
    sm.factor = 0.6; sm.iterations = 6
    return go

# ======================= 2. 3M 式护目镜 =======================
def build_goggles(c):
    # 3M 式一体护目镜：实心乳白外框 + 淡蓝镜片 + 顶部通气条 + 黑头带
    lens_m = mat("Gog_Lens", (0.58, 0.80, 0.92), rough=0.14, coat=1.0)   # 浅蓝实心镜片
    bsdf = lens_m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Alpha"].default_value = 1.0   # 实心淡蓝，引擎里稳定可见
    if hasattr(lens_m, "blend_method"): lens_m.blend_method = 'OPAQUE'
    rim = mat("Gog_Rim", (0.97, 0.98, 0.99), rough=0.38, coat=0.4)     # 外侧厚白框
    strapm = mat("Gog_Strap", (0.05, 0.05, 0.06), rough=0.75)
    ventm = mat("Gog_Vent", (0.88, 0.90, 0.92), rough=0.5)

    R, H = 0.085, 0.050            # 弧半径 / 高（宽约 0.15、高 0.05）
    ARC = math.radians(104)
    N = 36
    T = 0.022                       # 镜片体厚（径向）
    # ---- 镜片：实心弧形块（内外弧 + 上下端面 + 两侧端面全封闭）----
    me = bpy.data.meshes.new("Lens_M"); bm = bmesh.new()
    rows = 5
    ring = []
    for i2 in range(rows):
        t = i2 / (rows - 1); z = -H/2 + H*t
        rr = T * (1 - 0.28 * math.sin(t*math.pi))   # 中间略薄
        ring.append((R - rr, z))
    grid = []   # [i][k] -> (outer, inner)
    for (r_out, z) in ring:
        r_in = r_out - 0.006
        o_row, i_row = [], []
        for k in range(N + 1):
            a = -ARC/2 + ARC*k/N
            o_row.append(bm.verts.new((math.sin(a)*r_out, math.cos(a)*r_out, z)))
            i_row.append(bm.verts.new((math.sin(a)*r_in, math.cos(a)*r_in, z)))
        grid.append((o_row, i_row))
    # 外表面 / 内表面
    for i2 in range(rows - 1):
        o1, i1 = grid[i2]; o2, i2v = grid[i2+1]
        for k in range(N):
            bm.faces.new((o1[k], o1[k+1], o2[k+1], o2[k]))
            bm.faces.new((i2v[k+1], i2v[k], i1[k], i1[k+1]))
    # 上下端面（环带）
    o0, i0 = grid[0]; oL, iL = grid[-1]
    for k in range(N):
        bm.faces.new((o0[k+1], o0[k], i0[k], i0[k+1]))
        bm.faces.new((oL[k], oL[k+1], iL[k+1], iL[k]))
    # 两端面
    for i2 in range(rows - 1):
        o1, i1 = grid[i2]; o2, i2v = grid[i2+1]
        bm.faces.new((o1[0], o2[0], i2v[0], i1[0]))
        bm.faces.new((i1[N], i2v[N], o2[N], o1[N]))
    bm.normal_update(); bm.to_mesh(me); bm.free()
    lens = bpy.data.objects.new("Gog_Lens", me); lens.data.materials.append(lens_m)
    smooth(lens); c.objects.link(lens)

    # ---- 实心乳白外框：上下厚边 + 两侧立柱（保证轮廓清楚）----
    for zz in (H/2 + 0.002, -H/2 - 0.002):
        torus("Gog_Rim", R + 0.004, 0.0080, loc=(0, 0, zz),
              rot=(math.pi/2, 0, math.pi/2 - ARC/2), seg=56, mseg=10, m=rim, c=c, arc=ARC)
    for sgn in (-1, 1):
        a = sgn * ARC/2
        box("Gog_Side", 0.016, 0.018, H + 0.016,
            loc=(math.sin(a)*(R+0.004), math.cos(a)*(R+0.004), 0),
            rot=(0, 0, a), m=rim, c=c, bev=0.002)
    # ---- 顶部通气条 + 孔 ----
    box("Gog_VentBar", 0.096, 0.010, 0.006, loc=(0, (R-0.002)*0.60, H/2 + 0.006),
        rot=(math.radians(-14), 0, 0), m=ventm, c=c, bev=0.0015)
    for k in range(5):
        cyl("Gog_Vent", 0.0032, 0.0032, 0.004,
            loc=(-0.032 + k*0.016, (R-0.002)*0.60, H/2 + 0.009),
            rot=(math.radians(76), 0, 0), seg=12, m=ventm, c=c)
    # ---- 黑色头带（后侧半环，扁平）----
    torus("Gog_Strap", R*0.66, 0.0075, loc=(0, 0.012, -0.002), rot=(math.pi/2, 0, 0),
          seg=48, mseg=8, m=strapm, c=c, arc=math.pi*1.0)
    for sgn in (-1, 1):
        box("Gog_Clip", 0.010, 0.016, 0.012, loc=(sgn*(R*0.66), 0.012, 0), m=rim, c=c, bev=0.002)
    return lens


def build_ph(c):
    # 台式 pH 计：白上身 + 蓝底座，前倾操作面，一块大屏 + 一排蓝键 + 橙色圆键
    white = mat("PH_White", (0.93, 0.94, 0.95), rough=0.32, coat=0.6)
    blue  = mat("PH_Blue", (0.02, 0.08, 0.26), rough=0.34, coat=0.5)
    keyb  = mat("PH_Key", (0.02, 0.07, 0.30), rough=0.42)
    orange= mat("PH_Orange", (0.88, 0.34, 0.04), rough=0.42, coat=0.4)
    dark  = mat("PH_Dark", (0.015, 0.02, 0.03), rough=0.5)
    scr   = mat("PH_LCD", (0.86, 0.92, 0.80), rough=0.6, emit=(0.90, 0.97, 0.84), emit_str=2.2)
    glass = mat("PH_Glass", (0.85, 0.95, 1.0), rough=0.05, trans=1.0, ior=1.5, coat=1.0)

    W, D = 0.210, 0.160
    TILT = math.radians(9)
    # 底座
    box("PH_Base", W, D, 0.030, loc=(0, 0, 0.015), m=blue, c=c, bev=0.005)
    # 上身（前低后高：用一个楔形近似——底块 + 斜面块）
    box("PH_Body", W*0.985, D*0.975, 0.012, loc=(0, 0, 0.036), m=white, c=c, bev=0.004)
    panel = box("PH_Panel", W*0.96, D*0.94, 0.012, loc=(0, 0, 0.0465), rot=(TILT, 0, 0), m=white, c=c, bev=0.004)
    # 倾斜面坐标系：所有面板元素挂在这个 Empty 上
    # 直接把倾斜量烘焙进每个面板件的世界坐标（不走父级空物体，避免导出丢层级）
    def onpanel(obj, lx, ly, lz=0.0105):
        cy, sy = math.cos(TILT), math.sin(TILT)
        obj.location = (lx,
                        ly * cy - lz * sy,
                        ly * sy + lz * cy + 0.0465)
        obj.rotation_euler = (TILT, 0, 0)
        return obj
    # 屏框 + 屏幕
    onpanel(box("PH_Bezel", 0.116, 0.070, 0.004, m=dark, c=c, bev=0.0015), -0.010, 0.014, 0.0062)
    me = bpy.data.meshes.new("PH_LCD_M"); bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    bm.to_mesh(me); bm.free()
    lcd = bpy.data.objects.new("PH_LCD", me)
    lcd.scale = (0.112, 0.066, 1); lcd.rotation_euler = (-math.pi/2, 0, 0)
    lcd.data.materials.append(scr); c.objects.link(lcd)
    onpanel(lcd, -0.010, 0.014, 0.0074)
    # 按键排：6 颗蓝键 + 1 颗橙色圆键
    for k in range(3):
        onpanel(box("PH_Key", 0.021, 0.014, 0.006, m=keyb, c=c, bev=0.0022), -0.078 + k*0.026, -0.046)
    onpanel(cyl("PH_KeyOr", 0.0105, 0.0105, 0.007, seg=28, m=orange, c=c), 0.004, -0.046)
    for k in range(3):
        onpanel(box("PH_Key", 0.021, 0.014, 0.006, m=keyb, c=c, bev=0.0022), 0.030 + k*0.026, -0.046)
    # 品牌条（屏上沿）
    onpanel(box("PH_Brand", 0.104, 0.008, 0.0022, m=keyb, c=c), -0.010, 0.054, 0.0066)
    # 支臂立柱（右侧）+ 双节臂 + 电极夹 + 玻璃电极
    cyl("PH_Post", 0.012, 0.013, 0.145, loc=(0.088, -0.028, 0.114), seg=32, m=white, c=c)
    sph("PH_PostCap", 0.013, loc=(0.088, -0.028, 0.188), m=white, c=c)
    cyl("PH_Joint1", 0.012, 0.012, 0.028, loc=(0.088, -0.028, 0.184), rot=(0, math.pi/2, 0), seg=24, m=orange, c=c)
    box("PH_Arm1", 0.017, 0.140, 0.014, loc=(0.104, 0.012, 0.232), rot=(math.radians(22), 0, 0), m=white, c=c, bev=0.004)
    cyl("PH_Joint2", 0.0115, 0.0115, 0.026, loc=(0.104, 0.078, 0.206), rot=(0, math.pi/2, 0), seg=24, m=orange, c=c)
    box("PH_Arm2", 0.015, 0.110, 0.013, loc=(0.108, 0.108, 0.170), rot=(math.radians(-32), 0, 0), m=white, c=c, bev=0.0035)
    box("PH_Clamp", 0.030, 0.020, 0.030, loc=(0.112, 0.146, 0.148), m=white, c=c, bev=0.003)
    torus("PH_ClampRing", 0.011, 0.0045, loc=(0.112, 0.146, 0.132), rot=(math.pi/2, 0, 0), seg=28, mseg=10, m=white, c=c)
    cyl("PH_ElBody", 0.0064, 0.0064, 0.120, loc=(0.112, 0.146, 0.072), seg=24, m=glass, c=c)
    cyl("PH_ElBand", 0.0068, 0.0068, 0.012, loc=(0.112, 0.146, 0.098), seg=24, m=keyb, c=c)
    sph("PH_ElBulb", 0.0060, loc=(0.112, 0.146, 0.014), m=glass, c=c)
    cyl("PH_ElCap", 0.0066, 0.0066, 0.014, loc=(0.112, 0.146, 0.132), seg=24, m=white, c=c)
    # 接线柱交由 app 端在机身左侧底座处生成（GLB 里不再放）

    # ===== 侧边 pH 电极支架（与机身一体：底座凸台 + 立柱 + 横臂 + 橙色关节 + 开口夹）=====
    box("PH_HoldBase", 0.036, 0.036, 0.018, loc=(0.092, 0.044, 0.038), m=white, c=c, bev=0.003)
    cyl("PH_HoldPost", 0.0072, 0.0084, 0.150, loc=(0.092, 0.044, 0.114), seg=24, m=white, c=c)
    sph("PH_HoldCap", 0.0094, loc=(0.092, 0.044, 0.190), m=white, c=c)
    torus("PH_HoldRing", 0.0094, 0.0032, loc=(0.092, 0.044, 0.174), rot=(math.pi/2, 0, 0), seg=24, mseg=8, m=orange, c=c)
    cyl("PH_HoldArm", 0.0058, 0.0058, 0.060, loc=(0.092, 0.014, 0.188), rot=(math.pi/2, 0, 0), seg=18, m=white, c=c)
    cyl("PH_HoldElbow", 0.0088, 0.0088, 0.014, loc=(0.092, -0.017, 0.188), rot=(math.pi/2, 0, 0), seg=18, m=orange, c=c)
    cyl("PH_HoldArm2", 0.0052, 0.0052, 0.050, loc=(0.092, -0.026, 0.170), rot=(math.radians(18), 0, 0), seg=16, m=white, c=c)
    # 夹持环：完整圆环套住电极杆 + 与斜臂的短连接块 + 拇指螺钉
    torus("PH_HoldClip", 0.0105, 0.0032, loc=(0.092, -0.040, 0.148), rot=(math.pi/2, 0, 0), seg=30, mseg=8, m=white, c=c)
    box("PH_HoldNeck", 0.014, 0.012, 0.016, loc=(0.092, -0.030, 0.156), m=white, c=c, bev=0.002)
    cyl("PH_HoldScrew", 0.0024, 0.0024, 0.009, loc=(0.1055, -0.040, 0.148), rot=(0, math.pi/2, 0), seg=12, m=orange, c=c)
    cyl("PH_HoldKnob", 0.0042, 0.0042, 0.005, loc=(0.1115, -0.040, 0.148), rot=(0, math.pi/2, 0), seg=14, m=orange, c=c)

    return lcd


# ---------- 执行 ----------
clear()
c1 = col("Gloves"); c2 = col("Goggles"); c3 = col("PH_Meter")
build_gloves(c1)
build_goggles(c2)
build_ph(c3)


# ---------- 每个资产挂到一个空物体下，导出后就是三个根节点 ----------
def group_under(name, coll):
    objs = [o for o in coll.objects if not o.name.startswith('PPE_')]
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.02
    coll.objects.link(e)
    for o in objs:
        o.parent = e
        o.matrix_parent_inverse = e.matrix_world.inverted()
    return e

group_under("PPE_Gloves", c1)
group_under("PPE_Goggles", c2)
group_under("PPE_PHMeter", c3)

# 把三组零件挂到具名空物体下，导出后 app 端按名字取整组
def group(name, prefixes):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    for o in list(bpy.data.objects):
        if o is e or o.parent is not None: continue
        if any(o.name.startswith(pf) for pf in prefixes):
            o.parent = e
            o.matrix_parent_inverse = e.matrix_world.inverted()
    return e

group("PPE_Gloves", ["Gloves"])
group("PPE_Goggles", ["Gog_", "Lens"])
group("PPE_PHMeter", ["PH_"])

sc = bpy.context.scene
for o in list(bpy.data.objects):
    o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath="/tmp/ppe.glb",
    export_format='GLB',
    use_selection=False,
    export_apply=True,
    export_yup=True,
)
print("EXPORTED", "/tmp/ppe.glb")
