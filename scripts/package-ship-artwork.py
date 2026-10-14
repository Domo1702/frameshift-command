"""Encode built-in image_gen outputs as local WebP assets and build visual QA sheets.

This script never generates or changes the design of artwork. Originals remain
at their built-in generated-image paths. Preview thumbnails are QA evidence only.
"""
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
progress = json.loads((ROOT / '.tools/ship-artwork-progress.json').read_text(encoding='utf-8-sig'))
jobs = {job['key']: job for job in progress['jobs']}
destination = ROOT / 'public/ships/artwork'
destination.mkdir(parents=True, exist_ok=True)
entries = []
for output in progress['outputs']:
    job = jobs[output['key']]
    source = Path(output['generated'])
    target = destination / (output['key'] + '.webp')
    with Image.open(source) as image:
        image.convert('RGB').save(target, 'WEBP', quality=88, method=6)
        width, height = image.size
    entries.append({
        'name': job['name'], 'symbols': job['symbols'],
        'local': '/ships/artwork/' + target.name,
        'width': width, 'height': height, 'bytes': target.stat().st_size,
        'sha256': hashlib.sha256(target.read_bytes()).hexdigest(),
        'original_sha256': hashlib.sha256(source.read_bytes()).hexdigest(),
        'reference': job['local'], 'reference_sha256': job['sha256'],
        'reference_profile': job['profile'], 'reference_source': job['source'],
        'prompt': output['prompt'],
        'review': output.get('review', 'Reference and generated output visually compared for silhouette, proportions and distinctive features. AI artwork is not an exact in-game render.'),
        **({'supporting_reference': output['supportingReference']} if output.get('supportingReference') else {}),
    })
entries.sort(key=lambda item: item['name'].casefold())
manifest = {
    'version': 1, 'created': '2026-10-14', 'generator': 'Built-in image_gen',
    'notice': 'AI artwork based on bundled Elite Dangerous ship references. Elite Dangerous ship designs and original reference artwork belong to Frontier Developments; source notices remain applicable. These images are not official in-game renders.',
    'artworks': entries,
}
(ROOT / 'data/ship-artwork.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
(ROOT / 'data/ship-artwork-index.json').write_text(json.dumps([
    {key: entry[key] for key in ('name', 'symbols', 'local', 'width', 'height')}
    for entry in entries
], indent=2) + '\n', encoding='utf-8')

# Read-only comparison evidence: original on left, encoded generated asset on right.
qa = ROOT / 'docs/artwork-previews/comparisons'
qa.mkdir(parents=True, exist_ok=True)
for start in range(0, len(entries), 8):
    group = entries[start:start + 8]
    sheet = Image.new('RGB', (1440, len(group) * 264), '#07101a')
    draw = ImageDraw.Draw(sheet)
    for row, entry in enumerate(group):
        y = row * 264
        draw.text((12, y + 5), entry['name'] + ' | reference / cinematic artwork', fill='white')
        for column, local in enumerate([entry['reference'], entry['local']]):
            with Image.open(ROOT / 'public' / local.lstrip('/')) as image:
                thumbnail = ImageOps.contain(image.convert('RGB'), (704, 235))
                sheet.paste(thumbnail, (column * 720 + 8, y + 25 + (235 - thumbnail.height) // 2))
    sheet.save(qa / f'reference-comparison-{start // 8 + 1:02d}.jpg', quality=92)
print(json.dumps({'ships': len(entries), 'bytes': sum(entry['bytes'] for entry in entries)}))
