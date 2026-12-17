const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function createPngBuffer(width, height, drawFn) {
  const bytesPerPixel = 4;
  const rowSize = width * bytesPerPixel + 1;
  const rawData = Buffer.alloc(rowSize * height);

  for (let y = 0; y < height; y++) {
    rawData[y * rowSize] = 0; // Filter: None
    for (let x = 0; x < width; x++) {
      const offset = y * rowSize + 1 + x * bytesPerPixel;
      const [r, g, b, a] = drawFn(x, y, width, height);
      rawData[offset] = r;
      rawData[offset + 1] = g;
      rawData[offset + 2] = b;
      rawData[offset + 3] = a;
    }
  }

  const idat = zlib.deflateSync(rawData);

  function crc(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, c]);
  }

  const header = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    header,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Icon drawer: Brand indigo/violet background with modern 4-tile utility toolkit emblem
function drawDeskKitIcon(x, y, w, h, isMaskable = false) {
  const nx = x / w;
  const ny = y / h;

  // Background gradient: Indigo-600 (#4f46e5) to Slate-900 (#0f172a)
  const bgR = Math.round(79 * (1 - ny * 0.7) + 15 * (ny * 0.7));
  const bgG = Math.round(70 * (1 - ny * 0.7) + 23 * (ny * 0.7));
  const bgB = Math.round(229 * (1 - ny * 0.7) + 42 * (ny * 0.7));

  // Determine inner badge area (maskable safe zone is central 80%)
  const margin = isMaskable ? 0.22 : 0.16;
  const inBox = nx >= margin && nx <= 1 - margin && ny >= margin && ny <= 1 - margin;

  if (!inBox) {
    return [bgR, bgG, bgB, 255];
  }

  const cx = (nx - margin) / (1 - 2 * margin);
  const cy = (ny - margin) / (1 - 2 * margin);

  // Four quadrants with rounded card feel
  const gap = 0.08;
  const isLeft = cx < 0.5 - gap / 2;
  const isRight = cx > 0.5 + gap / 2;
  const isTop = cy < 0.5 - gap / 2;
  const isBottom = cy > 0.5 + gap / 2;

  if (isLeft && isTop) {
    // Top-left: White card with indigo dots (Calculator / Grid)
    const lx = (cx - 0.05) / (0.45 - gap / 2);
    const ly = (cy - 0.05) / (0.45 - gap / 2);
    const dot1 = Math.hypot(lx - 0.35, ly - 0.35) < 0.15;
    const dot2 = Math.hypot(lx - 0.65, ly - 0.35) < 0.15;
    const dot3 = Math.hypot(lx - 0.35, ly - 0.65) < 0.15;
    const dot4 = Math.hypot(lx - 0.65, ly - 0.65) < 0.15;
    if (dot1 || dot2 || dot3 || dot4) return [79, 70, 229, 255];
    return [255, 255, 255, 250];
  }

  if (isRight && isTop) {
    // Top-right: Indigo deep card with sky-blue angle symbol (Coder / Tech)
    const rx = (cx - (0.5 + gap / 2)) / (0.45 - gap / 2);
    const ry = (cy - 0.05) / (0.45 - gap / 2);
    // Draw '< >' symbol
    const distLeft = Math.abs(Math.abs(ry - 0.5) - (0.5 - rx) * 0.8);
    const distRight = Math.abs(Math.abs(ry - 0.5) - (rx - 0.5) * 0.8);
    if ((rx < 0.5 && distLeft < 0.1) || (rx > 0.5 && distRight < 0.1)) {
      return [56, 189, 248, 255]; // sky-400
    }
    return [30, 27, 75, 240];
  }

  if (isLeft && isBottom) {
    // Bottom-left: Design studio palette circle
    const lx = (cx - 0.05) / (0.45 - gap / 2);
    const ly = (cy - (0.5 + gap / 2)) / (0.45 - gap / 2);
    const dist = Math.hypot(lx - 0.5, ly - 0.5);
    if (dist < 0.35) {
      return [129, 140, 248, 255]; // indigo-400
    }
    return [49, 46, 129, 240];
  }

  if (isRight && isBottom) {
    // Bottom-right: Plus / tool cross
    const rx = (cx - (0.5 + gap / 2)) / (0.45 - gap / 2);
    const ry = (cy - (0.5 + gap / 2)) / (0.45 - gap / 2);
    const isCross = (Math.abs(rx - 0.5) < 0.1 && ry > 0.2 && ry < 0.8) ||
                    (Math.abs(ry - 0.5) < 0.1 && rx > 0.2 && rx < 0.8);
    if (isCross) return [79, 70, 229, 255];
    return [255, 255, 255, 250];
  }

  return [bgR, bgG, bgB, 255];
}

const publicDir = path.resolve(__dirname, '../public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

// 1. pwa-192x192.png
fs.writeFileSync(
  path.join(publicDir, 'pwa-192x192.png'),
  createPngBuffer(192, 192, (x, y, w, h) => drawDeskKitIcon(x, y, w, h, false))
);

// 2. pwa-512x512.png
fs.writeFileSync(
  path.join(publicDir, 'pwa-512x512.png'),
  createPngBuffer(512, 512, (x, y, w, h) => drawDeskKitIcon(x, y, w, h, false))
);

// 3. pwa-maskable-512x512.png (padded for Android maskable safe zone)
fs.writeFileSync(
  path.join(publicDir, 'pwa-maskable-512x512.png'),
  createPngBuffer(512, 512, (x, y, w, h) => drawDeskKitIcon(x, y, w, h, true))
);

// 4. apple-touch-icon.png (180x180)
fs.writeFileSync(
  path.join(publicDir, 'apple-touch-icon.png'),
  createPngBuffer(180, 180, (x, y, w, h) => drawDeskKitIcon(x, y, w, h, false))
);

console.log('All PWA icon assets generated successfully in public/');
