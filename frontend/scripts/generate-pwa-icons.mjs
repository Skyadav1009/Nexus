/**
 * Pure Node.js PNG icon generator for Nexus Events PWA (zero native dependencies).
 * Produces valid RGBA PNGs for:
 * - public/pwa-192x192.png (any)
 * - public/pwa-512x512.png (any)
 * - public/pwa-maskable-512x512.png (maskable with 15% safe-zone padding)
 * - public/apple-touch-icon.png (180x180)
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderNexusIcon(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const pad = maskable ? 0.18 : 0.08;
  const radius = maskable ? 0 : size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // Rounded rect mask for non-maskable icons
      let inside = true;
      if (radius > 0) {
        const cx = x < radius ? radius : x >= size - radius ? size - radius - 1 : x;
        const cy = y < radius ? radius : y >= size - radius ? size - radius - 1 : y;
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > radius * radius) {
          inside = false;
        }
      }

      if (!inside) {
        buf[idx + 3] = 0;
        continue;
      }

      // Smooth indigo -> violet diagonal gradient
      const t = (x + y) / (2 * size);
      let r = Math.round(79 + (109 - 79) * t);
      let g = Math.round(70 + (40 - 70) * t);
      let b = Math.round(229 + (217 - 229) * t);

      // Normalized glyph coordinates inside safe zone
      const u = (x / size - pad) / (1 - 2 * pad);
      const v = (y / size - pad) / (1 - 2 * pad);

      let isWhite = false;
      let isAccentDot = false;

      if (u >= 0.18 && u <= 0.82 && v >= 0.18 && v <= 0.82) {
        // Left vertical stem of 'N'
        if (u >= 0.18 && u <= 0.32) isWhite = true;
        // Right vertical stem of 'N'
        if (u >= 0.68 && u <= 0.82) isWhite = true;
        // Diagonal stroke of 'N'
        const diagCenter = 0.25 + ((v - 0.18) / 0.64) * 0.5;
        if (Math.abs(u - diagCenter) <= 0.085) isWhite = true;
      }

      // Accent node in top-right
      const dotDist = Math.hypot(u - 0.82, v - 0.16);
      if (dotDist <= 0.065) isAccentDot = true;

      if (isWhite) {
        r = 255;
        g = 255;
        b = 255;
      } else if (isAccentDot) {
        r = 165;
        g = 180;
        b = 252;
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = 255;
    }
  }

  return encodePNG(size, size, buf);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), renderNexusIcon(192, false));
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), renderNexusIcon(512, false));
fs.writeFileSync(path.join(outDir, 'pwa-maskable-512x512.png'), renderNexusIcon(512, true));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), renderNexusIcon(180, false));

console.log('Generated PWA PNG icons in public/.');
