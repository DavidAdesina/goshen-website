/**
 * Image pipeline.
 *
 * Every picture in content/images is turned into small WebP files at two widths,
 * so phones on mobile data download roughly a tenth of the original size.
 * Results are cached in .cache/images, so unchanged pictures are not processed again.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');
const { IMAGES } = require('./content');

const ROOT = path.join(__dirname, '..', '..');
const CACHE = path.join(ROOT, '.cache', 'images');
const WIDTHS = [480, 960];   // card size and full-screen size
const LIGHTBOX = 1400;       // largest size, used when someone taps to enlarge
const QUALITY = 74;

const manifest = new Map();  // content path -> image info

function hashFile(file) {
  return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 10);
}

/** Make the WebP versions of one picture and remember where they are. */
async function processImage(rel, outDir) {
  if (manifest.has(rel)) return manifest.get(rel);
  const src = path.join(IMAGES, rel);
  const hash = hashFile(src);
  const base = rel.replace(/\.[a-z]+$/i, '').replace(/[^a-z0-9/-]/gi, '-');
  const meta = await sharp(src).metadata();
  const sizes = [...new Set([...WIDTHS, LIGHTBOX].map((w) => Math.min(w, meta.width)))];

  const files = [];
  for (const w of sizes) {
    const name = `${base}-${w}-${hash}.webp`;
    const cached = path.join(CACHE, name);
    if (!fs.existsSync(cached)) {
      fs.mkdirSync(path.dirname(cached), { recursive: true });
      await sharp(src).resize({ width: w, withoutEnlargement: true }).webp({ quality: QUALITY, effort: 5 }).toFile(cached);
    }
    const out = path.join(outDir, 'img', name);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.copyFileSync(cached, out);
    files.push({ w, url: `img/${name}` });
  }

  const ratio = meta.height / meta.width;
  const largest = files[files.length - 1];
  const info = {
    width: largest.w,
    height: Math.round(largest.w * ratio),
    ratio,
    src: files[0].url,
    srcset: files.map((f) => `${f.url} ${f.w}w`).join(', '),
    full: largest.url,
  };
  manifest.set(rel, info);
  return info;
}

/** Process every picture used anywhere on the site. */
async function processAll(paths, outDir) {
  for (const rel of new Set(paths.filter(Boolean))) await processImage(rel, outDir);
}

/** Look up a processed picture (throws if it was never processed: a bug, not a content error). */
function image(rel) {
  const info = manifest.get(rel);
  if (!info) throw new Error(`Image "${rel}" was used on a page but not processed`);
  return info;
}

module.exports = { processAll, image };
