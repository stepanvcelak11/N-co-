// Generates PWA PNG icons procedurally (no dependencies): an iron anvil inside a brass cog.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const SS = 3;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const [pr, pg, pb] = pixel((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size);
          r += pr; g += pg; b += pb;
        }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r / SS / SS; raw[o + 1] = g / SS / SS; raw[o + 2] = b / SS / SS; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const BG = [13, 15, 18], BRASS = [212, 163, 89], IRON = [58, 64, 76], IRON_HI = [118, 126, 140], RED = [184, 68, 56], GREEN = [56, 130, 101];
function icon(u, v) {
  const x = u - 0.5, y = v - 0.5;
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  // brass cog ring with 12 teeth
  const teeth = Math.cos(a * 12) > 0.35 ? 0.035 : 0;
  if (r < 0.43 + teeth && r > 0.36) return BRASS;
  if (r <= 0.36) {
    // split background: crimson (left) and verdigris (right) dim halves
    let col = x < 0 ? RED.map((c, i) => c * 0.22 + BG[i] * 0.78) : GREEN.map((c, i) => c * 0.22 + BG[i] * 0.78);
    // anvil: top face, horn, waist, base
    const inTop = y > -0.1 && y < -0.02 && x > -0.2 && x < 0.17;
    const horn = y > -0.1 && y < -0.04 && x <= -0.2 && x > -0.3 && (y + 0.1) < (x + 0.3) * 0.6;
    const waist = y >= -0.02 && y < 0.1 && Math.abs(x + 0.015) < 0.07 + (y > 0.06 ? (y - 0.06) * 1.6 : 0);
    const base = y >= 0.1 && y < 0.16 && x > -0.16 && x < 0.13;
    if (inTop || horn) return y < -0.08 ? IRON_HI : IRON;
    if (waist || base) return IRON;
    // hammer spark
    if (Math.hypot(x - 0.12, y + 0.2) < 0.025) return BRASS;
    return col;
  }
  return BG;
}
mkdirSync('public', { recursive: true });
writeFileSync('public/pwa-192x192.png', png(192, icon));
writeFileSync('public/pwa-512x512.png', png(512, icon));
writeFileSync('public/apple-touch-icon.png', png(180, icon));
console.log('icons written');
