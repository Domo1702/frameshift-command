"""Transcode original generated rasters without altering their contents or old assets."""
from pathlib import Path
import hashlib
import json
from PIL import Image, ImageOps, ImageDraw

root = Path(__file__).resolve().parents[1]
records = json.loads((root / '.tools/dashboard-console/generation.json').read_text(encoding='utf-8'))
assert len(records) == 30 and len({r['id'] for r in records}) == 30
out = root / 'public/art/console'
out.mkdir(parents=True, exist_ok=True)
manifest = []
sheet = Image.new('RGB', (1500, 10 * 147), '#06111b')
draw = ImageDraw.Draw(sheet)
for n, record in enumerate(sorted(records, key=lambda r: r['id'])):
    source = Path(record['source'])
    target = out / f"{record['id']}.webp"
    with Image.open(source) as im:
        im = im.convert('RGB')
        im.thumbnail((1600, 800), Image.Resampling.LANCZOS)
        im.save(target, 'WEBP', quality=86, method=6)
        width, height = im.size
        thumb = ImageOps.fit(im, (496, 120), method=Image.Resampling.LANCZOS)
        x, y = (n % 3) * 500, (n // 3) * 147
        sheet.paste(thumb, (x, y))
        draw.text((x + 5, y + 124), record['title'], fill='#b4d3e1')
    manifest.append({
        'id': record['id'], 'category': record['category'], 'title': record['title'],
        'filename': f"/art/console/{target.name}", 'width': width, 'height': height,
        'bytes': target.stat().st_size, 'sha256': hashlib.sha256(target.read_bytes()).hexdigest(),
        'source_sha256': hashlib.sha256(source.read_bytes()).hexdigest(),
        'source': 'Original AI-generated background using the built-in imagegen tool',
        'intended_use': 'Thematic dashboard background; not an exact representation of a specific location',
        'prompt': record['prompt'],
        'rights': 'Generated for this project. No downloaded stock imagery; not official Frontier station photography.'
    })
preview = root / 'docs/artwork-previews/console'
preview.mkdir(parents=True, exist_ok=True)
sheet.save(preview / 'background-collection.jpg', quality=90)
(root / 'data/dashboard-backgrounds.json').write_text(json.dumps({'generator': 'Built-in imagegen', 'assets': manifest}, indent=2) + '\n', encoding='utf-8')
print(json.dumps({'assets': len(manifest), 'bytes': sum(r['bytes'] for r in manifest), 'categories': {c: sum(r['category'] == c for r in manifest) for c in ['system', 'orbital', 'surface']}}))
