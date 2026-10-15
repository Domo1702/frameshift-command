"""Compose the actual native window capture with a clearly marked outside-app region."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
source = root / 'docs/screenshots/console/native/window-1200x960.png'
target = root / 'docs/screenshots/console/monitor-layout-1200x1920.png'
with Image.open(source) as window:
    assert window.size == (1200, 960), 'Use the full native capture without resizing'
    monitor = Image.new('RGB', (1200, 1920), '#17212b')
    monitor.paste(window.convert('RGB'), (0, 0))
draw = ImageDraw.Draw(monitor)
font_path = 'C:/Windows/Fonts/segoeui.ttf'
heading = ImageFont.truetype(font_path, 30)
body = ImageFont.truetype(font_path, 21)
draw.line((0, 960, 1200, 960), fill='#46d4ed', width=3)
draw.text((60, 1040), 'BOTTOM HALF — OUTSIDE FRAMESHIFT COMMAND', font=heading, fill='#cfdee9')
draw.text((60, 1100), 'Reserved for your other application.', font=body, fill='#a4bac9')
draw.text((60, 1790), 'Layout composition: actual 1200 × 960 Windows capture above.', font=body, fill='#a4bac9')
draw.text((60, 1830), 'This lower area is illustrative; no other app or desktop was captured.', font=body, fill='#a4bac9')
monitor.save(target, optimize=True)
print(target)
