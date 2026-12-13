#!/usr/bin/env node
/**
 * Makes the awkward pictures the editor's browser tests use (tools/editor-test.py): huge camera
 * photos, sideways photos with GPS data, see-through PNGs, panoramas, long screenshots, broken files,
 * HEIC, videos and documents pretending to be photos.
 *
 *   node tools/make-test-photos.js [folder]      (default: .demo/test-photos)
 */
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const OUT = path.resolve(process.argv[2] || path.join(__dirname, '..', '.demo', 'test-photos'));

/** A picture with an arrow pointing up and a label, so a sideways result is easy to spot. */
function svg(w, h, label, bg = '#1d3bd1', alpha = 1) {
  const s = Math.min(w, h);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <rect width="100%" height="100%" fill="${bg}" fill-opacity="${alpha}"/>
    <polygon points="${w / 2},${h * 0.12} ${w / 2 - s * 0.18},${h * 0.42} ${w / 2 + s * 0.18},${h * 0.42}" fill="#f7bd22"/>
    <rect x="${w / 2 - s * 0.06}" y="${h * 0.42}" width="${s * 0.12}" height="${h * 0.3}" fill="#f7bd22"/>
    <text x="50%" y="${h * 0.86}" font-family="Arial" font-size="${Math.round(s / 12)}" fill="#fff" text-anchor="middle">${label}</text></svg>`);
}

/** A 24-bit BMP written by hand (sharp can't write BMP). */
function bmp(w, h) {
  const row = Math.ceil((w * 3) / 4) * 4;
  const buf = Buffer.alloc(54 + row * h);
  buf.write('BM', 0); buf.writeUInt32LE(buf.length, 2); buf.writeUInt32LE(54, 10); buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(w, 18); buf.writeInt32LE(h, 22); buf.writeUInt16LE(1, 26); buf.writeUInt16LE(24, 28); buf.writeUInt32LE(row * h, 34);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 54 + y * row + x * 3; buf[i] = 200; buf[i + 1] = 80; buf[i + 2] = 40; }
  return buf;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const put = (name, data) => fs.writeFileSync(path.join(OUT, name), data);
  const gps = { IFD0: { Make: 'samsung', Model: 'SM-A546B', Artist: 'Private Person' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '7/1 46/1 12/1', GPSLongitudeRef: 'E', GPSLongitude: '4/1 33/1 40/1' } };

  // A camera photo stored sideways (4000 x 3000 pixels) that says "turn me a quarter turn" (orientation 6), with GPS.
  // Drawn so that, turned correctly, the arrow points UP.
  const upright = await sharp(svg(3000, 4000, 'UPRIGHT: arrow points up')).jpeg({ quality: 85 }).toBuffer();
  const stored = await sharp(upright).rotate(-90).toBuffer();     // stored sideways
  put('camera-sideways-gps.jpg', await sharp(stored).jpeg({ quality: 85 }).withExif(gps).withMetadata({ orientation: 6 }).toBuffer());
  // Upside down (orientation 3)
  put('upside-down.jpg', await sharp(await sharp(upright).rotate(180).toBuffer()).resize(1500).jpeg().withMetadata({ orientation: 3 }).toBuffer());
  // 50 megapixels (Samsung "50MP" mode)
  put('huge-50mp.jpg', await sharp(svg(8160, 6120, '50 megapixels', '#0b9150')).jpeg({ quality: 88 }).toBuffer());
  put('transparent.png', await sharp(svg(1200, 900, 'see-through background', '#e8462e', 0)).png().toBuffer());
  put('tiny.png', await sharp(svg(40, 30, '', '#4b22b8')).png().toBuffer());
  put('small.jpg', await sharp(svg(600, 400, 'small photo', '#4b22b8')).jpeg().toBuffer());
  put('panorama.jpg', await sharp(svg(9000, 1300, 'panorama', '#2a1fa8')).jpeg().toBuffer());
  put('long-screenshot.png', await sharp(svg(1080, 7000, 'long screenshot', '#9b1f6e')).png().toBuffer());
  put('whatsapp.webp', await sharp(svg(1600, 1200, 'WebP from WhatsApp', '#b97a06')).webp().toBuffer());
  put('picture.gif', await sharp(svg(800, 600, 'GIF', '#0b9150')).gif().toBuffer());
  put('cmyk.jpg', await sharp(svg(1200, 900, 'CMYK colours', '#16258c')).toColourspace('cmyk').jpeg().toBuffer());
  put('picture.bmp', bmp(640, 480));
  put('second.jpg', await sharp(svg(1600, 1200, 'second photo', '#e8462e')).jpeg().toBuffer());
  put('third.jpg', await sharp(svg(1200, 1600, 'third photo', '#1d3bd1')).jpeg().toBuffer());
  put('fourth.jpg', await sharp(svg(1600, 1200, 'fourth photo', '#0b9150')).jpeg().toBuffer());
  // Broken and wrong files
  const whole = await sharp(svg(1600, 1200, 'half downloaded', '#444')).jpeg().toBuffer();
  put('half-downloaded.jpg', whole.subarray(0, Math.floor(whole.length * 0.45)));
  put('empty.jpg', Buffer.alloc(0));
  put('iphone.heic', Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.from([0, 0, 0, 0]), Buffer.from('mif1heic'), Buffer.alloc(2000, 7)]));
  put('video.mp4', Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(4000, 1)]));
  put('notes.jpg', Buffer.from('These are my notes for Sunday, not a photo.\n'.repeat(40)));
  put('document.pdf', Buffer.from('%PDF-1.4\n% not really a pdf\n'.repeat(20)));
  console.log(`Test pictures written to ${OUT}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
