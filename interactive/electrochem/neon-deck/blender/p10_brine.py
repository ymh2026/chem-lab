# -*- coding: utf-8 -*-
"""P10 · 氯碱电解（饱和食盐水）静帧。用法：blender -b -P p10_brine.py -- out.png"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (cleanup, mat, neon_mat, tube, box, curve_tube, beaker,
                    area_light, world_dark, camera, setup_render, output_arg, render,
                    ACCENT)

cleanup()
OUT = output_arg("p10-brine.png")

m_glass = mat("Glass", base=(0.82, 0.90, 0.95, 1), roughness=0.045, ior=1.46,
              transmission=0.96, alpha=0.22)
m_sol = mat("Brine", base=(0.62, 0.72, 0.78, 1), roughness=0.07, ior=1.34,
            transmission=0.92, alpha=0.60)
m_graphite = mat("Graphite", base=(0.055, 0.055, 0.060, 1), metallic=0.35, roughness=0.62)
m_steel = mat("Steel", base=(0.52, 0.54, 0.56, 1), metallic=1.0, roughness=0.30)
m_gas = mat("GasTube", base=(0.86, 0.90, 0.92, 1), roughness=0.10, ior=1.45,
            transmission=0.85, alpha=0.40)
m_body = mat("Body", base=(0.105, 0.098, 0.094, 1), roughness=0.52, metallic=0.15)
m_wire = mat("Wire", base=(0.34, 0.24, 0.14, 1), metallic=0.85, roughness=0.45)
m_neon = neon_mat()

# 电解槽 + 盐水
beaker("Cell", 0.0, 0.078, 0.135, m_glass, m_sol, 0.104, m_neon)

# 阳极（石墨，左）/ 阴极（铁，右）
box("Anode_C", (0.026, 0.010, 0.095), (-0.036, 0.0, 0.054), m_graphite)
box("Cathode_Fe", (0.026, 0.010, 0.095), (0.036, 0.0, 0.054), m_steel)

# 集气管：两根玻璃管罩在电极上方，向上出液面
tube("Tube_Cl2", 0.0135, 0.115, (-0.036, 0.0, 0.150), segments=48, m=m_gas, caps=False)
tube("Tube_H2", 0.0135, 0.115, (0.036, 0.0, 0.150), segments=48, m=m_gas, caps=False)

# 顶部电源 + 霓虹读数
box("Psu", (0.104, 0.034, 0.052), (0.0, 0.0, 0.238), m_body)
box("PsuScreen", (0.070, 0.0018, 0.020), (0.0, -0.0175, 0.246), m_neon)

curve_tube("Wire_L", [(-0.036, 0.0, 0.101), (-0.036, 0.0, 0.170), (-0.034, 0.0, 0.216)],
           0.0022, m_wire)
curve_tube("Wire_R", [(0.036, 0.0, 0.101), (0.036, 0.0, 0.170), (0.034, 0.0, 0.216)],
           0.0022, m_wire)

area_light("Key", (0.32, -0.62, 0.70), 20.0, 0.55, (1.0, 0.97, 0.92), target=(0, 0, 0.11))
area_light("RimL", (-0.60, 0.34, 0.32), 14.0, 0.35, ACCENT, target=(0, 0, 0.11))
area_light("RimR", (0.62, 0.32, 0.28), 12.0, 0.35, ACCENT, target=(0, 0, 0.11))
area_light("Fill", (0.0, -0.30, 0.12), 3.0, 0.60, (0.12, 0.62, 0.80), target=(0, 0, 0.11))

world_dark()
camera((0.345, -0.650, 0.310), (0.0, 0.0, 0.105))
setup_render(OUT)
render(OUT)
