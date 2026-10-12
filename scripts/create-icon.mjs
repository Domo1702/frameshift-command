import { mkdirSync, writeFileSync } from 'node:fs';
const size = 64;
const pixels = Buffer.alloc(size * size * 4);
for (let y = 0; y < size; y++)
  for (let x = 0; x < size; x++) {
    const wing =
      y > 12 &&
      y < 47 &&
      ((x > 10 && x < 29 && y > x / 2 + 8 && y < x / 2 + 24) ||
        (x > 35 && x < 54 && y > (64 - x) / 2 + 8 && y < (64 - x) / 2 + 24));
    const center = x > 28 && x < 35 && y > 17 && y < 53;
    const p = ((size - 1 - y) * size + x) * 4;
    pixels[p] = wing || center ? 20 : 18;
    pixels[p + 1] = wing || center ? 113 : 13;
    pixels[p + 2] = wing || center ? 255 : 7;
    pixels[p + 3] = 255;
  }
const dib = Buffer.alloc(40);
dib.writeUInt32LE(40);
dib.writeInt32LE(size, 4);
dib.writeInt32LE(size * 2, 8);
dib.writeUInt16LE(1, 12);
dib.writeUInt16LE(32, 14);
dib.writeUInt32LE(pixels.length, 20);
const mask = Buffer.alloc((size * size) / 8);
const data = Buffer.concat([dib, pixels, mask]);
const header = Buffer.alloc(22);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header[6] = size;
header[7] = size;
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(data.length, 14);
header.writeUInt32LE(22, 18);
mkdirSync('src-tauri/icons', { recursive: true });
writeFileSync('src-tauri/icons/icon.ico', Buffer.concat([header, data]));
