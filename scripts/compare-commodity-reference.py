"""Diagnostic reference comparison. This does not assert pixel equivalence."""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat
import json, sys

root = Path(__file__).resolve().parents[1]
reference_path = Path(sys.argv[1])
actual_path = root / 'docs/screenshots/commodities/native/populated-reference-1448x1086.png'
out = root / 'docs/screenshots/commodities/comparison'
out.mkdir(parents=True, exist_ok=True)
reference = Image.open(reference_path).convert('RGB')
actual = Image.open(actual_path).convert('RGB')
reference.save(out / 'approved-reference.png')
# The reference is a chrome-free concept; actual is the real WebView client.
# Resizing is ONLY for this diagnostic overlay, never the delivered app captures.
normalized = actual.resize(reference.size, Image.Resampling.LANCZOS)
Image.blend(reference, normalized, .5).save(out / 'overlay-50-percent.png')
diff = ImageChops.difference(reference, normalized)
diff.save(out / 'absolute-difference.png')
font = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 24)
sheet = Image.new('RGB', (reference.width * 2, reference.height + 48), '#07111a')
sheet.paste(reference, (0, 48)); sheet.paste(normalized, (reference.width, 48))
draw = ImageDraw.Draw(sheet)
draw.text((15, 10), 'Approved concept', fill='#ffa332', font=font)
draw.text((reference.width + 15, 10), 'Actual native client — resized for comparison only', fill='#4bddff', font=font)
sheet.save(out / 'side-by-side.jpg', quality=90)
report = {
    'referenceSize': list(reference.size), 'actualClientSize': list(actual.size),
    'requestedOuterWindow': [1448, 1086],
    'diagnosticResizingOnly': True, 'pixelEquivalent': False,
    'meanAbsoluteRgbDifference': ImageStat.Stat(diff).mean,
    'assessment': {
        'preserved': ['Orange bordered workspace', 'Cinematic right-side header artwork', 'Four horizontal trading tabs', 'Unified search toolbar', 'Dominant eight-row results table', 'Station/system dual-line cells and copy controls', 'Three lower columns and AI below the right-hand planner', 'Grouped collapsible sidebar'],
        'intentionalDifferences': ['Existing native Windows title bar and preview identity', 'Real sourced prices and truthful unknowns', 'Buy uses supply; Sell uses demand', 'Provider/consent/offline settings are in a compact disclosure', 'Pagination and freshness/source labels', 'Reused bundled illustrative artwork instead of reproducing fictional station images', 'Current-system and ship telemetry instead of mock-up Commander data', 'Unknown plotted jumps; lower bounds only with known unboosted range'],
        'limits': ['Dynamic source text is not a pixel-comparison acceptance target', 'Full docked/mining/AI content may require vertical scrolling, especially at 1200x960', 'No 100% pixel-fidelity claim']
    }
}
(root / 'docs/commodities-reference-comparison.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf8')
print(json.dumps({'comparison': str(out), 'pixelEquivalent': False, 'reference': reference.size, 'actualClient': actual.size}))
