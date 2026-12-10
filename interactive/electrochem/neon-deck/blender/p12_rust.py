# -*- coding: utf-8 -*-
"""P12 · 铁钉与液滴（吸氧腐蚀）静帧。用法：blender -b -P p12_rust.py -- out.png"""
import os
import sys
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (cleanup, mat, neon_mat, tube, sphere, box,
                    area_light, world_dark, camera, setup_render, output_arg, render,
                    ACCENT)

cleanup()
OUT = output_arg("p12-rust.png")

m_iron = mat("Iron", base=(0.40, 0.41, 0.43, 1), metallic=1.0, roughness=0.34)
m_rust = mat("Rust", base=(0.30, 0.11, 0.045, 1), metallic=0.15, roughness=0.72)
m_water = mat("Water", base=(0.80, 0.90, 0.95, 1), roughness=0.03, ior=1.33,
              transmission=0.95, alpha=0.35)
m_neon = neon_mat("M_NeonRing", 3.4)

# 钉身：沿 X 轴横放
N = 0.0
shaft = tube("Nail_Shaft", 0.0042, 0.115, (N, 0.0, 0.0042), segments=48, m=m_iron)
shaft.rotation_euler = (0.0, math.radians(90), 0.0)
# 钉头
head = tube("Nail_Head", 0.0088, 0.0035, (N - 0.060, 0.0, 0.0042), segments=48, m=m_iron)
head.rotation_euler = (0.0, math.radians(90), 0.0)
# 钉尖
tip = tube("Nail_Tip", 0.0042, 0.016, (N + 0.065, 0.0, 0.0042), segments=48,
           m=m_iron, r2=0.0006)
tip.rotation_euler = (0.0, math.radians(90), 0.0)

# 锈斑（钉身两侧，扁球）
for i, (dx, dy) in enumerate([(-0.018, 0.0025), (-0.004, -0.0022), (0.010, 0.0018),
                              (0.024, -0.0016), (-0.030, -0.0014)]):
    s = sphere("Rust_%d" % i, 0.0052, (N + dx, dy, 0.0042), m_rust, segments=24, rings=12)
    s.scale = (1.35, 0.75, 0.35)

# 液滴：扁球，骑在钉身上
drop = sphere("Droplet", 0.0115, (N, 0.0, 0.0125), m_water, segments=64, rings=32)
drop.scale = (1.0, 1.0, 0.46)

# 霓虹提示环：液滴边缘（表示"水膜边缘优先腐蚀"的观察位置）
ring = tube("NeonRing", 0.0128, 0.0009, (N, 0.0, 0.0072), segments=64,
            m=m_neon, caps=False)
ring.scale = (1.0, 1.0, 1.0)

area_light("Key", (0.10, -0.16, 0.22), 9.0, 0.30, (1.0, 0.97, 0.92), target=(0, 0, 0.008))
area_light("RimL", (-0.22, 0.14, 0.12), 6.0, 0.20, ACCENT, target=(0, 0, 0.008))
area_light("RimR", (0.24, 0.12, 0.10), 5.5, 0.20, ACCENT, target=(0, 0, 0.008))
area_light("Top", (0.0, -0.02, 0.26), 7.0, 0.22, (1.0, 0.99, 0.96), target=(0, 0, 0.010))

world_dark()
camera((0.085, -0.145, 0.085), (0.002, 0.0, 0.012), lens=68.0, fstop=3.2)
setup_render(OUT)
render(OUT)
