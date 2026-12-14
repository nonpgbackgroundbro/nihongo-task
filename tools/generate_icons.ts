import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'icons');
mkdirSync(OUT, { recursive: true });

const svg = (size: number, maskable = false) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="#2f4a7a"/>
  <rect x="${maskable ? 128 : 96}" y="${maskable ? 128 : 96}" width="${maskable ? 256 : 320}" height="${maskable ? 256 : 320}" rx="${maskable ? 56 : 72}" fill="#fbf8f1"/>
  <rect x="176" y="168" width="160" height="28" rx="14" fill="#2f4a7a"/>
  <rect x="176" y="242" width="160" height="28" rx="14" fill="#2f4a7a"/>
  <rect x="176" y="316" width="100" height="28" rx="14" fill="#2f4a7a"/>
  <circle cx="336" cy="330" r="34" fill="#d4553f"/>
</svg>`;

for (const size of [192, 512]) {
  await sharp(Buffer.from(svg(size))).png().toFile(join(OUT, `pwa-${size}.png`));
}
await sharp(Buffer.from(svg(512))).png().toFile(join(OUT, 'pwa-maskable-512.png'));
await sharp(Buffer.from(svg(180))).png().toFile(join(OUT, 'apple-touch-icon.png'));
await sharp(Buffer.from(svg(64))).png().toFile(join(OUT, 'favicon.png'));
console.log('icons generated');
