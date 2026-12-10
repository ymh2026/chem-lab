# -*- coding: utf-8 -*-
"""P07 · 电镀装置（铁件镀铜）静帧。用法：blender -b -P p07_plating.py -- out.png"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (cleanup, mat, neon_mat, tube, box, curve_tube, beaker,
                    area_light, world_dark, camera, setup_render, output_arg, render,
                    ACCENT)

cleanup()
OUT = output_arg("p07-plating.png")

# 材质
m_glass = mat("Glass", base=(0.82, 0.90, 0.95, 1), roughness=0.045, ior=1.46,
              transmission=0.96, alpha=0.22)
m_sol = mat("CuSO4", base=(0.10, 0.36, 0.72, 1), roughness=0.06, ior=1.34,
            transmission=0.88, alpha=0.72)
m_cu = mat("Copper", base=(0.76, 0.42, 0.20, 1), metallic=1.0, roughness=0.24)
m_fe = mat("Iron", base=(0.46, 0.46, 0.48, 1), metallic=0.95, roughness=0.36)
m_body = mat("Body", base=(0.105, 0.098, 0.094, 1), roughness=0.52, metallic=0.15)
m_wire = mat("Wire", base=(0.34, 0.24, 0.14, 1), metallic=0.85, roughness=0.45)
m_neon = neon_mat()

# 烧杯 + 溶液
beaker("Bath", 0.0, 0.075, 0.130, m_glass, m_sol, 0.100, m_neon)

# 阳极（铜板）/ 阴极（铁件）
box("Anode_Cu", (0.030, 0.0035, 0.092), (-0.034, 0.0, 0.052), m_cu)
box("Cathode_Fe", (0.030, 0.0035, 0.092), (0.034, 0.0, 0.052), m_fe)
# 阴极上已镀出的一层铜（薄片贴在铁件表面）
box("Plated", (0.026, 0.0012, 0.080), (0.034, -0.0022, 0.050), m_cu)

# 直流电源（顶部）：外壳 + 霓虹读数条
box("Psu", (0.090, 0.032, 0.050), (0.0, 0.0, 0.205), m_body)
box("PsuScreen", (0.060, 0.0018, 0.018), (0.0, -0.0165, 0.212), m_neon)

# 导线
curve_tube("Wire_L", [(-0.034, 0.0, 0.098), (-0.034, 0.0, 0.150), (-0.030, 0.0, 0.190)],
           0.0022, m_wire)
curve_tube("Wire_R", [(0.034, 0.0, 0.098), (0.034, 0.0, 0.150), (0.030, 0.0, 0.190)],
           0.0022, m_wire)

# 灯光
area_light("Key", (0.30, -0.60, 0.66), 18.0, 0.55, (1.0, 0.97, 0.92), target=(0, 0, 0.09))
area_light("RimL", (-0.58, 0.34, 0.30), 13.0, 0.35, ACCENT, target=(0, 0, 0.09))
area_light("RimR", (0.60, 0.32, 0.26), 11.0, 0.35, ACCENT, target=(0, 0, 0.09))
area_light("Fill", (0.0, -0.28, 0.10), 2.6, 0.60, (0.12, 0.62, 0.80), target=(0, 0, 0.09))

world_dark()
camera((0.320, -0.600, 0.290), (0.0, 0.0, 0.095))
setup_render(OUT)
render(OUT)
