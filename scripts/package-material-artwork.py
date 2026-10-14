"""Package generated illustrations without changing their design; preserve alpha.

The source PNGs remain at their built-in image_gen locations. The tracked manifest
contains prompts and hashes, but never user-specific local generation paths.
"""
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
progress = json.loads((ROOT / '.tools/material-artwork-progress.json').read_text(encoding='utf-8-sig'))
catalog = json.loads((ROOT / 'data/catalog.json').read_text(encoding='utf-8'))['materials']
raw_groups = {
    'raw-metal': 'iron nickel tin zinc chromium tungsten molybdenum lead',
    'raw-cyan': 'phosphorus vanadium germanium zirconium',
    'raw-violet': 'manganese yttrium technetium ruthenium',
    'raw-red': 'carbon arsenic mercury rhenium',
    'raw-green': 'selenium cadmium niobium antimony',
    'raw-gold': 'sulphur polonium tellurium boron',
}
families = {
    'Capacitors': 'capacitors', 'Crystals': 'raw-violet', 'Thermic': 'thermic',
    'Conductive': 'conductive', 'Mechanical Components': 'mechanical',
    'Heat': 'heat', 'Shielding': 'shielding', 'Composite': 'composite',
    'Alloys': 'alloys', 'Chemical': 'chemical', 'Encoded Firmware': 'firmware',
    'Encryption Files': 'encryption', 'Data Archives': 'archives',
    'Wake Scans': 'wake', 'Emission Data': 'emission', 'Shield Data': 'shield-data',
}
assignments = {symbol: key for key, symbols in raw_groups.items() for symbol in symbols.split()}
for m in catalog:
    if m['category'] == 'Raw':
        continue
    if m['family'] != 'None':
        assignments[m['symbol']] = families[m['family']]
    else:
        guardian = m['symbol'].startswith(('guardian_', 'ancient'))
        assignments[m['symbol']] = ('guardian' if guardian else 'thargoid') + ('-data' if m['category'] == 'Encoded' else '-component')

assert set(assignments) == {m['symbol'] for m in catalog}, 'All catalog symbols must have an assignment'
assert len(progress) == len({p['id'] for p in progress}), 'Duplicate generation output'
outputs = {p['id']: p for p in progress}
assert set(assignments.values()) == set(outputs), 'Missing or unused generated artwork'
destination = ROOT / 'public/materials/artwork'
destination.mkdir(parents=True, exist_ok=True)
entries = []
for key, output in sorted(outputs.items()):
    source = Path(output['generated'])
    target = destination / f'{key}.webp'
    with Image.open(source) as original:
        assert 'A' in original.getbands(), f'{key}: missing transparency'
        assert original.getchannel('A').getextrema() == (0, 255), f'{key}: invalid alpha'
        artwork = original.convert('RGBA')
        artwork.thumbnail((256, 256), Image.Resampling.LANCZOS)
        artwork.save(target, 'WEBP', quality=88, method=6)
    with Image.open(target) as encoded:
        assert encoded.mode == 'RGBA', f'{key}: transparency lost'
        assert encoded.width == encoded.height == 256, f'{key}: non-square artwork'
    entries.append({
        'id': key, 'local': '/materials/artwork/' + target.name,
        'symbols': sorted(s for s, value in assignments.items() if value == key),
        'width': 256, 'height': 256, 'bytes': target.stat().st_size,
        'sha256': hashlib.sha256(target.read_bytes()).hexdigest(),
        'original_sha256': hashlib.sha256(source.read_bytes()).hexdigest(),
        'prompt': output['prompt'],
    })
manifest = {
    'version': 1, 'created': '2026-10-14', 'generator': 'Built-in image_gen',
    'notice': 'Original AI-generated inventory illustrations matching the user-supplied mock-up style. Related materials share family artwork. These are illustrative UI assets, not official Elite Dangerous icons or scientific depictions. Material identities and grades remain catalog-derived.',
    'artworks': entries,
}
(ROOT / 'data/material-artwork.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
(ROOT / 'data/material-artwork-index.json').write_text(json.dumps([
    {k: entry[k] for k in ('id', 'local', 'symbols')} for entry in entries
], indent=2) + '\n', encoding='utf-8')

# QA contact sheet only; the packaged artwork is not composited or recoloured.
sheet = Image.new('RGB', (1000, ((len(entries) + 4) // 5) * 188), '#06151d')
draw = ImageDraw.Draw(sheet)
for i, entry in enumerate(entries):
    x, y = (i % 5) * 200, (i // 5) * 188
    with Image.open(ROOT / 'public' / entry['local'].lstrip('/')) as img:
        thumb = ImageOps.contain(img, (150, 150))
        sheet.paste(thumb, (x + (200 - thumb.width) // 2, y + 4), thumb)
    draw.text((x + 10, y + 158), entry['id'], fill='#d4e7f0')
    draw.text((x + 10, y + 173), str(len(entry['symbols'])) + ' materials', fill='#73bacf')
qa = ROOT / 'docs/artwork-previews/materials'
qa.mkdir(parents=True, exist_ok=True)
sheet.save(qa / 'contact-sheet.jpg', quality=92)
print(json.dumps({'artworks': len(entries), 'materials': len(assignments), 'bytes': sum(e['bytes'] for e in entries)}))
