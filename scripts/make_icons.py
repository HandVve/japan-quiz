"""生成 PWA 图标：朱红底 + 白色假名「あ」。运行：python scripts/make_icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public"
OUT.mkdir(exist_ok=True)

SIZE = 1024
top = (214, 92, 58)
bottom = (170, 52, 32)
base = Image.new("RGB", (SIZE, SIZE), top)
draw = ImageDraw.Draw(base)
for y in range(SIZE):
    t = y / (SIZE - 1)
    color = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
    draw.line([(0, y), (SIZE, y)], fill=color)

# 柔和的高光圆
overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
od = ImageDraw.Draw(overlay)
od.ellipse([-220, -300, 720, 420], fill=(255, 255, 255, 26))

font_path = Path(r"C:\Windows\Fonts\YuGothB.ttc")
if not font_path.exists():
    font_path = Path(r"C:\Windows\Fonts\msgothic.ttc")
font = ImageFont.truetype(str(font_path), 610)
od.text((512, 540), "あ", font=font, anchor="mm", fill=(255, 250, 244, 255))

img = Image.alpha_composite(base.convert("RGBA"), overlay).convert("RGB")
for name, size in [
    ("icon-512.png", 512),
    ("icon-192.png", 192),
    ("apple-touch-icon.png", 180),
]:
    img.resize((size, size), Image.LANCZOS).save(OUT / name)
# 浏览器 tab 用的小图标
img.resize((64, 64), Image.LANCZOS).save(OUT / "favicon-64.png")
print("icons written to", OUT)
