/**
 * Image pipeline.
 *
 * Every picture in content/images is turned into small WebP files at a few widths,
 * so phones on mobile data download roughly a tenth of the original size.
 * Results are cached in .cache/images, so unchanged pictures are not processed again.
 *
 * Photos straight from a phone camera often say "turn me round" in hidden data instead of being
 * stored the right way up. Every picture is turned the right way up before it is resized.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');
const { IMAGES, ContentError } = require('./content');

const ROOT = path.join(__dirname, '..', '..');
const CACHE = path.join(ROOT, '.cache', 'images');
const WIDTHS = [480, 960];   // card size and full-screen size
const LIGHTBOX = 1400;       // largest size, used when someone taps to enlarge
const QUALITY = 74;

const manifest = new Map();  // content path -> image info

function hashFile(file, extra = '') {
  return crypto.createHash('sha1').update(fs.readFileSync(file)).update(extra).digest('hex').slice(0, 10);
}

/** Make the WebP versions of one picture and remember where they are. */
async function processImage(rel, outDir) {
  if (manifest.has(rel)) return manifest.get(rel);
  const src = path.join(IMAGES, rel);
  let meta;
  try {
    meta = await sharp(src).metadata();
  } catch (err) {
    throw new ContentError(`  • images/${rel}: this picture could not be opened (${err.message}). Save it again as a .jpg and try once more.`);
  }
  // Pictures that need turning get a different fingerprint, so an old unturned copy is never reused.
  const turned = meta.orientation && meta.orientation > 1;
  const hash = hashFile(src, turned ? `orientation-${meta.orientation}` : '');
  const width = meta.autoOrient?.width || (turned && meta.orientation >= 5 ? meta.height : meta.width);
  const height = meta.autoOrient?.height || (turned && meta.orientation >= 5 ? meta.width : meta.height);
  const base = rel.replace(/\.[a-z]+$/i, '').replace(/[^a-z0-9/-]/gi, '-');
  const sizes = [...new Set([...WIDTHS, LIGHTBOX].map((w) => Math.min(w, width)))];

  const files = [];
  for (const w of sizes) {
    const name = `${base}-${w}-${hash}.webp`;
    const cached = path.join(CACHE, name);
    if (!fs.existsSync(cached)) {
      fs.mkdirSync(path.dirname(cached), { recursive: true });
      await sharp(src).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: QUALITY, effort: 5 }).toFile(cached);
    }
    const out = path.join(outDir, 'img', name);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.copyFileSync(cached, out);
    files.push({ w, url: `img/${name}` });
  }

  const ratio = height / width;
  const largest = files[files.length - 1];
  const info = {
    width: largest.w,
    height: Math.round(largest.w * ratio),
    ratio,
    hash,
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

/**
 * The picture WhatsApp and Facebook show when someone shares a link: 1200 x 630, the whole photo
 * fitted onto the church's royal blue (so a flyer's words are never cut off). Returns its address.
 */
async function sharePicture(rel, outDir) {
  const info = image(rel);
  const name = `og/${rel.replace(/\.[a-z]+$/i, '').replace(/[^a-z0-9/-]/gi, '-')}-${info.hash}.jpg`;
  const cached = path.join(CACHE, name);
  if (!fs.existsSync(cached)) {
    fs.mkdirSync(path.dirname(cached), { recursive: true });
    const photo = await sharp(path.join(IMAGES, rel)).rotate().resize(1200, 630, { fit: 'inside', withoutEnlargement: false }).toBuffer();
    await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#16258c' } })
      .composite([{ input: photo, gravity: 'centre' }]).jpeg({ quality: 80, mozjpeg: true }).toFile(cached);
  }
  const out = path.join(outDir, name);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.copyFileSync(cached, out);
  return name;
}

module.exports = { processAll, image, sharePicture };
