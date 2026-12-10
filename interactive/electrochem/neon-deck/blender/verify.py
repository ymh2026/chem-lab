# -*- coding: utf-8 -*-
"""渲染图定量核验 + 导出内联用 JPEG。
用法：python verify.py <png路径> [...]
输出：尺寸 / 平均亮度 / 近黑占比 / HSV 判黄占比 / 四角颜色，并在同目录写同名 .jpg
"""
import os
import sys
import colorsys
from PIL import Image


def check(p):
    im = Image.open(p).convert("RGB")
    W, H = im.size
    px = im.load()
    tot = dark = yellow = 0
    lum_sum = 0.0
    for y in range(0, H, 3):
        for x in range(0, W, 3):
            r, g, b = px[x, y]
            tot += 1
            lum_sum += 0.2126 * r + 0.7152 * g + 0.0722 * b
            if (0.2126 * r + 0.7152 * g + 0.0722 * b) < 12:
                dark += 1
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if 0.10 <= h <= 0.185 and s > 0.35 and v > 0.45:
                yellow += 1
    corners = [px[3, 3], px[W - 4, 3], px[3, H - 4], px[W - 4, H - 4]]
    jp = os.path.splitext(p)[0] + ".jpg"
    im.save(jp, "JPEG", quality=88, optimize=True, progressive=True)
    print("%-22s %dx%d  mean=%5.1f  black=%5.1f%%  yellow=%5.2f%%  jpg=%5.1fKB"
          % (os.path.basename(p), W, H, lum_sum / tot, 100 * dark / tot,
             100 * yellow / tot, os.path.getsize(jp) / 1024))
    print("   corners:", corners)


if __name__ == "__main__":
    for path in sys.argv[1:]:
        if os.path.exists(path):
            check(path)
        else:
            print("MISSING:", path)
