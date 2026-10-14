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
encoded_families = {
    'Encoded Firmware': 'firmware',
    'Encryption Files': 'encryption', 'Data Archives': 'archives',
    'Wake Scans': 'wake', 'Emission Data': 'emission', 'Shield Data': 'shield-data',
}
assignments = {symbol: key for key, symbols in raw_groups.items() for symbol in symbols.split()}
for m in catalog:
    if m['category'] == 'Raw':
        continue
    if m['category'] == 'Manufactured' and m['family'] != 'None':
        assignments[m['symbol']] = 'manufactured-' + m['symbol']
        continue
    if m['family'] != 'None':
        assignments[m['symbol']] = encoded_families[m['family']]
    else:
        guardian = m['symbol'].startswith(('guardian_', 'ancient'))
        assignments[m['symbol']] = ('guardian' if guardian else 'thargoid') + ('-data' if m['category'] == 'Encoded' else '-component')

assert set(assignments) == {m['symbol'] for m in catalog}, 'All catalog symbols must have an assignment'
assert len(progress) == len({p['id'] for p in progress}), 'Duplicate generation output'
outputs = {p['id']: p for p in progress}
needed = set(assignments.values())
assert needed.issubset(outputs), 'Missing generated artwork: ' + ', '.join(sorted(needed - outputs.keys()))
destination = ROOT / 'public/materials/artwork'
destination.mkdir(parents=True, exist_ok=True)
entries = []
for key in sorted(needed):
    output = outputs[key]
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
    'version': 2, 'created': '2026-10-14', 'generator': 'Built-in image_gen',
    'manufactured_reference': {
        'file': 'docs/artwork-previews/materials/manufactured-reference.png',
        'sha256': hashlib.sha256((ROOT / 'docs/artwork-previews/materials/manufactured-reference.png').read_bytes()).hexdigest(),
        'role': 'User-provided style and item appearance reference only; mock-up data and categories are not authoritative.',
    },
    'notice': 'Original AI-generated inventory illustrations matching the user-supplied mock-ups. The 50 standard manufactured materials have individual industrial-part artwork. Raw, encoded and special alien materials retain shared related-family artwork. These are illustrative UI assets, not official Elite Dangerous icons or scientific depictions. Material identities and grades remain catalog-derived.',
    'artworks': entries,
}
(ROOT / 'data/material-artwork.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
(ROOT / 'data/material-artwork-index.json').write_text(json.dumps([
    {k: entry[k] for k in ('id', 'local', 'symbols')} for entry in entries
], indent=2) + '\n', encoding='utf-8')

# QA contact sheets only; packaged artwork is not composited or recoloured.
import textwrap
names = {m['symbol']: m['name'].strip() for m in catalog}
def contact_sheet(items, target):
    sheet = Image.new('RGB', (1000, ((len(items) + 4) // 5) * 200), '#06151d')
    draw = ImageDraw.Draw(sheet)
    for i, entry in enumerate(items):
        x, y = (i % 5) * 200, (i // 5) * 200
        with Image.open(ROOT / 'public' / entry['local'].lstrip('/')) as img:
            thumb = ImageOps.contain(img, (150, 150))
            sheet.paste(thumb, (x + (200 - thumb.width) // 2, y + 4), thumb)
        label = names[entry['symbols'][0]] if len(entry['symbols']) == 1 else entry['id']
        for line, value in enumerate(textwrap.wrap(label, width=28)):
            draw.text((x + 10, y + 156 + line * 12), value, fill='#d4e7f0')
        if len(entry['symbols']) > 1:
            draw.text((x + 10, y + 180), str(len(entry['symbols'])) + ' materials', fill='#73bacf')
    sheet.save(target, quality=92)
qa = ROOT / 'docs/artwork-previews/materials'
qa.mkdir(parents=True, exist_ok=True)
contact_sheet(entries, qa / 'contact-sheet.jpg')
standard = [e for e in entries if e['id'].startswith('manufactured-')]
ordered = sorted(standard, key=lambda e: next((m['family'], m['grade']) for m in catalog if m['symbol'] == e['symbols'][0]))
contact_sheet(ordered, qa / 'manufactured-contact-sheet.jpg')
print(json.dumps({'artworks': len(entries), 'materials': len(assignments), 'bytes': sum(e['bytes'] for e in entries)}))
