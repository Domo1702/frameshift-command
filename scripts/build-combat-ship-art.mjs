// Derive Combat-only transparent illustrations from the existing licensed SVG hulls.
// This edits native vector artwork; it does not alter photographs or generate a guessed hull.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
const root = 'public/ships',
  output = root + '/combat';
fs.mkdirSync(output, { recursive: true });
const selected = process.argv.find((s) => s.startsWith('--hull='))?.slice(7);
const files = fs
  .readdirSync(root)
  .filter((s) => s.endsWith('.svg') && (!selected || s === selected + '.svg'))
  .sort();
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const entries = [];
try {
  for (const file of files) {
    const source = fs.readFileSync(path.join(root, file), 'utf8'),
      symbol = file.slice(0, -4);
    const body = source.replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '');
    for (const mode of ['cutout', 'schematic']) {
      const tones =
        mode === 'cutout'
          ? {
              'deep-shadow': '#0a1826',
              shadow: '#1d3348',
              mid: '#3b586f',
              light: '#91b5d1',
              highlight: '#d1e7f6',
            }
          : {
              'deep-shadow': '#061321',
              shadow: '#0a1d2d',
              mid: '#102a3d',
              light: '#15354b',
              highlight: '#214960',
            };
      let paths = body.replace(/<path\b[^>]*data-comic-tone="([^"]+)"[^>]*>/g, (p, tone) =>
        p
          .replace(/fill="[^"]+"/, `fill="${tones[tone] || tones.mid}"`)
          .replace(/stroke="[^"]+"/, `stroke="${tones[tone] || tones.mid}"`),
      );
      paths = paths
        .replace(/stroke="currentColor"/g, `stroke="${mode === 'cutout' ? '#8cb0cb' : '#75caff'}"`)
        .replace(/stroke-width="4.25"/g, `stroke-width="${mode === 'cutout' ? '1.35' : '1.6'}"`);
      const own = mode === 'cutout';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 ${own ? 900 : 1500}"><g transform="translate(750 ${own ? 450 : 750}) ${own ? 'scale(1 .65) rotate(135)' : 'rotate(225)'} translate(-600 -400)">${paths}</g></svg>`;
      const bytes = await page.evaluate(
        async ({ svg, own }) => {
          const image = new Image();
          image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = 1000;
          canvas.height = own ? 600 : 1000;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/webp', 0.93).split(',')[1];
        },
        { svg, own },
      );
      const target = `${output}/${symbol}-${mode}.webp`;
      fs.writeFileSync(target, Buffer.from(bytes, 'base64'));
    }
    const cutout = `/ships/combat/${symbol}-cutout.webp`,
      schematic = `/ships/combat/${symbol}-schematic.webp`;
    entries.push({
      symbol,
      source: `/ships/${file}`,
      source_sha256: createHash('sha256').update(source.replace(/\r\n/g, '\n')).digest('hex'),
      cutout: fs.existsSync(`${output}/${symbol}-cutout-ai.png`)
        ? `/ships/combat/${symbol}-cutout-ai.png`
        : cutout,
      schematic: fs.existsSync(`${output}/${symbol}-schematic-ai.png`)
        ? `/ships/combat/${symbol}-schematic-ai.png`
        : schematic,
      fallback_cutout: cutout,
      fallback_schematic: schematic,
    });
  }
} finally {
  await browser.close();
}
if (!selected) {
  const index = 'data/combat-ship-art.json';
  // Keep reference-derived illustrations for hulls that have no bundled vector source.
  const previous = fs.existsSync(index) ? JSON.parse(fs.readFileSync(index, 'utf8')) : [];
  const bySymbol = new Map(
    previous.filter(({ source }) => !source.endsWith('.svg')).map((entry) => [entry.symbol, entry]),
  );
  for (const entry of entries) bySymbol.set(entry.symbol, entry);
  const manifest = [...bySymbol.keys()].sort().map((symbol) => bySymbol.get(symbol));
  fs.writeFileSync(index, JSON.stringify(manifest, null, 2) + '\n');
}
console.log(
  `Rendered transparent cut-out and schematic variants for ${entries.length} exact hulls.`,
);
