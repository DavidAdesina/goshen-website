/**
 * Getting the Pastor's photos ready, on his phone, before anything is sent.
 *
 * Phones produce every kind of picture: 200-megapixel camera photos, sideways photos that only say
 * "turn me round" in hidden data, WhatsApp copies, screenshots, see-through PNGs, GIFs, HEIC files,
 * half-downloaded files, videos chosen by mistake. Each one is:
 *
 *   1. recognised by its contents (never by its name: WhatsApp and phones rename files);
 *   2. opened at a sensible size (huge photos are shrunk while being opened, so the phone doesn't
 *      run out of memory);
 *   3. turned the right way up, with see-through parts made white;
 *   4. redrawn as a JPEG of about 1,600 pixels and well under 1.2 MB, which is plenty for the website
 *      and quick to send on mobile data. Redrawing also drops hidden information such as the place the
 *      photo was taken (GPS);
 *   5. given a small copy for the screens and the preview.
 *
 * Anything that can't be used gets a plain-English explanation and a tip, never a technical error.
 */

const MAX_FILE = 80 * 1024 * 1024;        // larger than any photo a phone makes
const TARGET_BYTES = 1.2 * 1024 * 1024;   // most photos come out at 250-600 KB
const THUMB_EDGE = 800;
const MIN_EDGE = 50;
const SMALL_EDGE = 800;

// A 2 x 1 pixel JPEG marked "turn me a quarter turn". If the browser hands it back as 1 x 2, the
// browser turns photos the right way up by itself; otherwise this code does it.
const PROBE = 'data:image/jpeg;base64,/9j/4QC8RXhpZgAASUkqAAgAAAAGABIBAwABAAAABgAAABoBBQABAAAAVgAAABsBBQABAAAAXgAAACgBAwABAAAAAgAAABMCAwABAAAAAQAAAGmHBAABAAAAZgAAAAAAAAA4YwAA6AMAADhjAADoAwAABgAAkAcABAAAADAyMTABkQcABAAAAAECAwAAoAcABAAAADAxMDABoAMAAQAAAP//AAACoAQAAQAAAAIAAAADoAQAAQAAAAEAAAAAAAAA/+IB8ElDQ19QUk9GSUxFAAEBAAAB4GxjbXMEIAAAbW50clJHQiBYWVogB+IAAwAUAAkADgAdYWNzcE1TRlQAAAAAc2F3c2N0cmwAAAAAAAAAAAAAAAAAAPbWAAEAAAAA0y1oYW5keem/Vlo+AbaDI4VVRvdPqgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKZGVzYwAAAPwAAAAkY3BydAAAASAAAAAid3RwdAAAAUQAAAAUY2hhZAAAAVgAAAAsclhZWgAAAYQAAAAUZ1hZWgAAAZgAAAAUYlhZWgAAAawAAAAUclRSQwAAAcAAAAAgZ1RSQwAAAcAAAAAgYlRSQwAAAcAAAAAgbWx1YwAAAAAAAAABAAAADGVuVVMAAAAIAAAAHABzAFIARwBCbWx1YwAAAAAAAAABAAAADGVuVVMAAAAGAAAAHABDAEMAMAAAWFlaIAAAAAAAAPbWAAEAAAAA0y1zZjMyAAAAAAABDD8AAAXd///zJgAAB5AAAP2S///7of///aIAAAPcAADAcVhZWiAAAAAAAABvoAAAOPIAAAOPWFlaIAAAAAAAAGKWAAC3iQAAGNpYWVogAAAAAAAAJKAAAA+FAAC2xHBhcmEAAAAAAAMAAAACZmkAAPKnAAANWQAAE9AAAApb/9sAQwAQCwwODAoQDg0OEhEQExgoGhgWFhgxIyUdKDozPTw5Mzg3QEhcTkBEV0U3OFBtUVdfYmdoZz5NcXlwZHhcZWdj/9sAQwEREhIYFRgvGhovY0I4QmNjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2Nj/8AAEQgAAQACAwEiAAIRAQMRAf/EABUAAQEAAAAAAAAAAAAAAAAAAAAF/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/EABUBAQEAAAAAAAAAAAAAAAAAAAUG/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AigC14//Z';

export class PhotoProblem extends Error {
  constructor(message, tip = '') { super(message); this.tip = tip; }
}

/* ───────────── What kind of file is it? ───────────── */

const ascii = (b, start, end) => String.fromCharCode(...b.subarray(start, end));

/** Recognise a file from its first bytes. */
export function sniff(b) {
  if (b.length === 0) return 'empty';
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpeg';
  if (b[0] === 0x89 && ascii(b, 1, 4) === 'PNG') return 'png';
  if (ascii(b, 0, 4) === 'GIF8') return 'gif';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return 'webp';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 11) === 'AVI') return 'video';
  if (b[0] === 0x42 && b[1] === 0x4D && b.length > 26) return 'bmp';
  if ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2A) || (b[0] === 0x4D && b[1] === 0x4D && b[3] === 0x2A)) return 'tiff';
  if (ascii(b, 4, 8) === 'ftyp') {
    const brands = ascii(b, 8, Math.min(b.length, 40));
    if (/avif|avis/.test(brands)) return 'avif';
    if (/hei[cmsx]|hev[cmsx]|mif1|msf1/.test(brands)) return 'heic';
    return 'video';                                               // mp4, 3gp, mov
  }
  if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return 'video';   // webm, mkv
  if (ascii(b, 0, 4) === '%PDF') return 'pdf';
  if (b[0] === 0x50 && b[1] === 0x4B) return 'zip';                                       // Word, zip
  const start = ascii(b, 0, Math.min(b.length, 200)).replace(/^\uFEFF/, '').trimStart().toLowerCase();
  if (start.startsWith('<svg') || (start.startsWith('<?xml') && start.includes('<svg'))) return 'svg';
  if (start.startsWith('<')) return 'text';
  let printable = 0;
  const n = Math.min(b.length, 512);
  for (let i = 0; i < n; i++) if (b[i] === 9 || b[i] === 10 || b[i] === 13 || (b[i] >= 32 && b[i] < 127)) printable++;
  return printable / n > 0.95 ? 'text' : 'unknown';
}

/** Picture size and "which way up" from the start of the file, without opening the picture. */
export function readHeader(b, kind) {
  const be16 = (i) => (b[i] << 8) | b[i + 1];
  const le16 = (i) => b[i] | (b[i + 1] << 8);
  try {
    if (kind === 'png') return { width: (b[16] << 24 >>> 0) + (b[17] << 16) + (b[18] << 8) + b[19], height: (b[20] << 24 >>> 0) + (b[21] << 16) + (b[22] << 8) + b[23], orientation: 1 };
    if (kind === 'gif') return { width: le16(6), height: le16(8), orientation: 1 };
    if (kind === 'bmp') {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      return { width: Math.abs(v.getInt32(18, true)), height: Math.abs(v.getInt32(22, true)), orientation: 1 };
    }
    if (kind === 'webp') {
      const chunk = ascii(b, 12, 16);
      if (chunk === 'VP8 ') return { width: le16(26) & 0x3FFF, height: le16(28) & 0x3FFF, orientation: 1 };
      if (chunk === 'VP8L') return { width: 1 + (((b[22] & 0x3F) << 8) | b[21]), height: 1 + (((b[24] & 0x0F) << 10) | (b[23] << 2) | ((b[22] & 0xC0) >> 6)), orientation: 1 };
      if (chunk === 'VP8X') return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)), orientation: 1 };
    }
    if (kind === 'jpeg') {
      let i = 2;
      let orientation = 1;
      while (i + 4 <= b.length) {
        if (b[i] !== 0xFF) break;
        const marker = b[i + 1];
        if (marker === 0xFF) { i++; continue; }
        const len = be16(i + 2);
        if (marker === 0xE1 && ascii(b, i + 4, i + 8) === 'Exif') orientation = exifOrientation(b, i + 10) || 1;
        if ((marker >= 0xC0 && marker <= 0xCF) && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
          return { height: be16(i + 5), width: be16(i + 7), orientation };
        }
        if (marker === 0xDA) break;
        i += 2 + len;
      }
      return { width: 0, height: 0, orientation };
    }
  } catch { /* fall through */ }
  return { width: 0, height: 0, orientation: 1 };
}

function exifOrientation(b, tiff) {
  const little = b[tiff] === 0x49;
  const u16 = (i) => (little ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1]);
  const u32 = (i) => (little ? (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0 : ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0);
  const ifd = tiff + u32(tiff + 4);
  const count = u16(ifd);
  for (let k = 0; k < count; k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > b.length) return 1;
    if (u16(e) === 0x0112) { const v = u16(e + 8); return v >= 1 && v <= 8 ? v : 1; }
  }
  return 1;
}

const MESSAGES = {
  empty: ['This photo is empty: there is no picture in it.', 'Please choose it again from your Gallery.'],
  video: ['This is a video. Only photos can go on an announcement.', 'Tip: play the video, pause it at a good moment and take a screenshot, then add the screenshot.'],
  pdf: ['This is a document (PDF), not a photo.', 'Tip: open the document, take a screenshot, then add the screenshot.'],
  zip: ['This is a document, not a photo.', 'Tip: open it, take a screenshot, then add the screenshot.'],
  svg: ['This is a drawing file (SVG), which can\'t go on an announcement.', 'Tip: open it, take a screenshot, then add the screenshot.'],
  text: ['This file isn\'t a photo.', 'Please choose a photo from your Gallery.'],
  unknown: ['This file isn\'t a photo the website can use.', 'Please choose a photo from your Gallery.'],
  heic: ['This photo is in a format called HEIC, which this phone\'s browser can\'t open.',
    'Tip: open the photo in your Gallery and take a screenshot, then add the screenshot. To stop this happening, open the Camera, tap the settings wheel and turn off "High efficiency pictures".'],
  format: ['This photo is in a format this phone\'s browser can\'t open.', 'Tip: open the photo in your Gallery and take a screenshot, then add the screenshot.'],
  broken: ['This photo can\'t be opened. It may be damaged, or not fully downloaded (for example from WhatsApp).',
    'Tip: open it in WhatsApp or your Gallery first so it downloads fully, then try again. A screenshot of it also works.'],
};
const problem = (kind) => new PhotoProblem(...(MESSAGES[kind] || MESSAGES.unknown));

/* ───────────── Opening the picture ───────────── */

let orientationProbe = null;
/** Does this browser turn photos the right way up when opening them? (Checked once.) */
function browserTurnsPhotos(options) {
  if (!orientationProbe) {
    orientationProbe = (async () => {
      try {
        const blob = dataUrlToBlob(PROBE);
        const bmp = await createImageBitmap(blob, options);
        const turned = bmp.width === 1 && bmp.height === 2;
        bmp.close && bmp.close();
        return turned;
      } catch {
        return true;   // can't tell: modern browsers do
      }
    })();
  }
  return orientationProbe;
}

/** data: address → Blob (fetch() can't be used for these: the security policy only allows this website). */
export function dataUrlToBlob(url) {
  const comma = url.indexOf(',');
  const type = (/^data:([^;,]+)/.exec(url) || [])[1] || 'application/octet-stream';
  const bin = atob(url.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error || new Error('read failed'));
    r.readAsDataURL(blob);
  });
}

/** Last resort for opening a picture: an <img> (browsers turn these the right way up themselves). */
async function openWithImg(blob) {
  const img = new Image();
  img.decoding = 'async';
  img.src = await readAsDataUrl(blob);
  if (img.decode) await img.decode();
  else await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; });
  if (!img.naturalWidth) throw new Error('no size');
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, turned: true, close() { img.src = ''; } };
}

/**
 * Open the picture, shrinking really big ones while opening them.
 * Returns { source, width, height, turned, close } where turned says it's already the right way up.
 */
async function open(file, head) {
  const quarter = head.orientation >= 5;
  const w = quarter ? head.height : head.width;
  const h = quarter ? head.width : head.height;
  const pixels = w * h;
  const shrink = pixels > 24e6 ? Math.sqrt(16e6 / pixels) : 1;     // 200 MP \u2192 about 16 MP while opening
  const resize = shrink < 1 ? { resizeWidth: Math.max(1, Math.round(w * shrink)), resizeHeight: Math.max(1, Math.round(h * shrink)), resizeQuality: 'high' } : {};
  if (typeof createImageBitmap === 'function') {
    for (const orient of [{ imageOrientation: 'from-image' }, {}]) {
      try {
        let bmp = await createImageBitmap(file, { ...orient, ...resize });
        const turned = head.orientation === 1 ? true : await browserTurnsPhotos(orient);
        // An older browser that sized the picture before turning it would squash it: open it again.
        if (shrink < 1 && !turned && quarter) {
          bmp.close && bmp.close();
          bmp = await createImageBitmap(file, { ...orient, resizeWidth: resize.resizeHeight, resizeHeight: resize.resizeWidth, resizeQuality: 'high' });
        }
        return { source: bmp, width: bmp.width, height: bmp.height, turned, close() { bmp.close && bmp.close(); } };
      } catch (err) {
        if (err && err.name === 'TypeError' && Object.keys(orient).length) continue;   // option not known: try without
        break;
      }
    }
  }
  return openWithImg(file);
}

/* ───────────── Drawing it again at the right size ───────────── */

/** The size the website needs: about 1,200 pixels on the short side, at most 2.6 million pixels. */
export function targetSize(width, height) {
  const s = Math.min(1, 1200 / Math.min(width, height), Math.sqrt(2.6e6 / (width * height)), 4800 / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) };
}

function canvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

/** Draw the picture onto a white canvas, turning it the right way up if the browser didn't. */
function draw(pic, orientation, width, height) {
  const quarter = !pic.turned && orientation >= 5;
  const c = canvas(width, height);
  const ctx = c.getContext('2d', { alpha: false });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (!pic.turned && orientation > 1) {
    const W = width;
    const H = height;
    switch (orientation) {
      case 2: ctx.transform(-1, 0, 0, 1, W, 0); break;
      case 3: ctx.transform(-1, 0, 0, -1, W, H); break;
      case 4: ctx.transform(1, 0, 0, -1, 0, H); break;
      case 5: ctx.transform(0, 1, 1, 0, 0, 0); break;
      case 6: ctx.transform(0, 1, -1, 0, W, 0); break;
      case 7: ctx.transform(0, -1, -1, 0, W, H); break;
      case 8: ctx.transform(0, -1, 1, 0, 0, H); break;
      default: break;
    }
  }
  let src = pic.source;
  let sw = pic.width;
  let sh = pic.height;
  const dw = quarter ? height : width;
  const dh = quarter ? width : height;
  // Shrinking a lot in one go looks rough: go half way first.
  if (sw > dw * 2.5) {
    const mid = canvas(Math.round(dw * 2), Math.round(dh * 2));
    const m = mid.getContext('2d');
    m.imageSmoothingEnabled = true;
    m.imageSmoothingQuality = 'high';
    m.drawImage(src, 0, 0, mid.width, mid.height);
    src = mid;
    sw = mid.width;
    sh = mid.height;
  }
  ctx.drawImage(src, 0, 0, sw, sh, 0, 0, dw, dh);
  return c;
}

function toBlob(c, quality) {
  return new Promise((resolve) => {
    if (c.toBlob) {
      c.toBlob((b) => resolve(b), 'image/jpeg', quality);
    } else {
      resolve(null);
    }
  }).then(async (b) => {
    if (b && b.size) return b;
    return dataUrlToBlob(c.toDataURL('image/jpeg', quality));       // older browsers
  });
}

function shrinkCanvas(c, factor) {
  const out = canvas(Math.max(1, Math.round(c.width * factor)), Math.max(1, Math.round(c.height * factor)));
  const ctx = out.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, 0, 0, out.width, out.height);
  return out;
}

async function encode(c) {
  let cur = c;
  let quality = 0.82;
  for (let i = 0; i < 6; i++) {
    const blob = await toBlob(cur, quality);
    if (blob.size <= TARGET_BYTES) return { blob, width: cur.width, height: cur.height };
    if (quality > 0.7) quality = 0.72;
    else cur = shrinkCanvas(cur, 0.85);
  }
  const blob = await toBlob(cur, 0.6);
  return { blob, width: cur.width, height: cur.height };
}

function thumbnail(c) {
  const s = Math.min(1, THUMB_EDGE / Math.max(c.width, c.height));
  const t = s < 1 ? shrinkCanvas(c, s) : c;
  return t.toDataURL('image/jpeg', 0.8);
}

/**
 * Get one chosen file ready. Returns
 *   { blob (JPEG), width, height, bytes, thumb (small picture for the screen), warnings: [text] }
 * or throws PhotoProblem with a message for the Pastor.
 */
export async function preparePhoto(file) {
  if (!file || !file.size) throw problem('empty');
  if (file.size > MAX_FILE) throw new PhotoProblem(`This file is too big to be a photo (${Math.round(file.size / 1048576)} MB).`, 'If it is a video, take a screenshot of it instead.');
  let start;
  try {
    start = new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer());
  } catch {
    throw problem('broken');
  }
  const kind = sniff(start);
  if (['empty', 'video', 'pdf', 'zip', 'svg', 'text', 'unknown'].includes(kind)) throw problem(kind);
  const head = readHeader(start, kind);
  const warnings = [];
  let pic;
  try {
    pic = await open(file, head);
  } catch {
    throw problem(kind === 'heic' ? 'heic' : ['avif', 'tiff', 'bmp'].includes(kind) ? 'format' : 'broken');
  }
  try {
    const quarter = !pic.turned && head.orientation >= 5;
    const upright = quarter ? { width: pic.height, height: pic.width } : { width: pic.width, height: pic.height };
    // The size of the original (before any shrinking while opening), the right way up.
    const original = head.width && head.height ? (head.orientation >= 5 ? { width: head.height, height: head.width } : { width: head.width, height: head.height }) : upright;
    if (Math.max(original.width, original.height) < MIN_EDGE) {
      throw new PhotoProblem(`This picture is too small to see (${original.width} by ${original.height} dots).`, 'Please choose a bigger photo.');
    }
    if (Math.max(original.width, original.height) < SMALL_EDGE) warnings.push('This photo is quite small, so it may look a little blurry on big screens.');
    if (kind === 'gif') warnings.push('Moving pictures (GIFs) show as a still picture.');
    const size = targetSize(upright.width, upright.height);
    const c = draw(pic, head.orientation, size.width, size.height);
    const out = await encode(c);
    const thumb = thumbnail(c);
    c.width = 0;
    c.height = 0;
    return { blob: out.blob, width: out.width, height: out.height, bytes: out.blob.size, thumb, warnings };
  } finally {
    pic.close();
  }
}

/** Turn a prepared photo a quarter turn clockwise (for a photo that came out on its side). */
export async function rotatePhoto(blob) {
  const pic = await open(blob, { orientation: 1, width: 0, height: 0 });
  try {
    const c = canvas(pic.height, pic.width);
    const ctx = c.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(c.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(pic.source, 0, 0);
    const out = await encode(c);
    return { blob: out.blob, width: out.width, height: out.height, bytes: out.blob.size, thumb: thumbnail(c), warnings: [] };
  } finally {
    pic.close();
  }
}

/** A photo's bytes as base64 text, for sending. */
export async function toBase64(blob) {
  const url = await readAsDataUrl(blob);
  return String(url).slice(String(url).indexOf(',') + 1);
}

/** A picture fetched from the server → small picture for the screen, plus its size. */
export async function thumbFromBlob(blob) {
  const pic = await open(blob, { orientation: 1, width: 0, height: 0 });
  try {
    const s = Math.min(1, THUMB_EDGE / Math.max(pic.width, pic.height));
    const c = canvas(Math.max(1, Math.round(pic.width * s)), Math.max(1, Math.round(pic.height * s)));
    const ctx = c.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(pic.source, 0, 0, c.width, c.height);
    return { thumb: c.toDataURL('image/jpeg', 0.8), width: pic.width, height: pic.height };
  } finally {
    pic.close();
  }
}
