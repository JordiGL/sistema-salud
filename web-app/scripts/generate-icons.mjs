// Genera los iconos PNG de la app instalable a partir del logo (src/app/icon.svg).
// Uso: node scripts/generate-icons.mjs
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

// Fondo oscuro de la app con la línea del logo en degradado.
// `padding`: margen alrededor de la línea (los iconos "maskable" necesitan más).
const iconSvg = (padding) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#3b82f6"/>
      <stop offset="50%" stop-color="#6366f1"/>
      <stop offset="100%" stop-color="#06b6d4"/>
    </linearGradient>
  </defs>
  <rect width="24" height="24" fill="#020617"/>
  <g transform="translate(${padding} ${padding}) scale(${(24 - 2 * padding) / 24})">
    <path d="M2 12h3l2-3 3 10 4-14 3 7h5" fill="none" stroke="url(#g)" stroke-width="2.5"
      stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

const outputs = [
  { file: 'public/icons/icon-192.png', size: 192, padding: 3 },
  { file: 'public/icons/icon-512.png', size: 512, padding: 3 },
  { file: 'public/icons/icon-maskable-512.png', size: 512, padding: 5.5 },
  // iOS: Next.js la enlaza sola como apple-touch-icon.
  { file: 'src/app/apple-icon.png', size: 180, padding: 3 },
];

mkdirSync('public/icons', { recursive: true });
for (const { file, size, padding } of outputs) {
  await sharp(Buffer.from(iconSvg(padding)), { density: 1200 }).resize(size, size).png().toFile(file);
  console.log('generado', file);
}
