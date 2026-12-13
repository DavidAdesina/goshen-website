'use strict';
/**
 * Checks that a photo sent by the editor really is a complete JPEG picture, and removes hidden
 * information from it before it is saved: camera details, the place it was taken (GPS),
 * the owner's name, thumbnails and comments. Only what is needed to show the picture is kept.
 *
 * The editor already redraws every photo on the phone (which drops this information too);
 * this is the second lock on the door, because the website's code is public.
 */

class PhotoError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const SOF = new Set([0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF]);
// Kept: APP0 (JFIF), APP14 (Adobe colour information), tables, frame and scan headers.
// Removed: APP1-APP13 (Exif with GPS, XMP, ICC, Photoshop...), APP15, and comments (COM).
const removable = (m) => (m >= 0xE1 && m <= 0xED) || m === 0xEF || m === 0xFE;

/**
 * buf: Buffer. Returns { data (cleaned Buffer), width, height, components, progressive }.
 * Throws PhotoError when it isn't a complete JPEG.
 */
function cleanJpeg(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 100) throw new PhotoError('not-jpeg', 'This is not a photo the website can use (it is empty or too small).');
  if (buf[0] !== 0xFF || buf[1] !== 0xD8 || buf[2] !== 0xFF) throw new PhotoError('not-jpeg', 'This is not a JPEG photo.');
  const out = [Buffer.from([0xFF, 0xD8])];
  let i = 2;
  let frame = null;
  for (;;) {
    if (i >= buf.length) throw new PhotoError('incomplete', 'This photo is incomplete. Please choose it again.');
    if (buf[i] !== 0xFF) throw new PhotoError('corrupt', 'This photo is damaged. Please choose it again.');
    while (i < buf.length && buf[i] === 0xFF) i++;              // fill bytes
    const marker = buf[i++];
    if (marker === undefined) throw new PhotoError('incomplete', 'This photo is incomplete. Please choose it again.');
    if (marker === 0xD8 || marker === 0xD9) throw new PhotoError('corrupt', 'This photo is damaged. Please choose it again.');
    if ((marker >= 0xD0 && marker <= 0xD7) || marker === 0x01) { out.push(Buffer.from([0xFF, marker])); continue; }
    if (i + 2 > buf.length) throw new PhotoError('incomplete', 'This photo is incomplete. Please choose it again.');
    const len = buf.readUInt16BE(i);
    if (len < 2 || i + len > buf.length) throw new PhotoError('incomplete', 'This photo is incomplete. Please choose it again.');
    const seg = buf.subarray(i, i + len);
    if (SOF.has(marker)) {
      if (len < 8) throw new PhotoError('corrupt', 'This photo is damaged. Please choose it again.');
      frame = { height: seg.readUInt16BE(3), width: seg.readUInt16BE(5), components: seg[7], progressive: marker === 0xC2 || marker === 0xC6 || marker === 0xCA || marker === 0xCE };
    }
    if (!removable(marker)) out.push(Buffer.from([0xFF, marker]), seg);
    i += len;
    if (marker === 0xDA) break;                                  // start of the picture data
  }
  if (!frame) throw new PhotoError('corrupt', 'This photo is damaged (no picture size). Please choose it again.');
  // The picture data. Inside it an FF byte is always followed by 00 or a restart marker (D0-D7), so the
  // next real marker is easy to find. Progressive photos have several layers ('scans') with tables
  // between them, which are read like the headers above. The first end marker (FF D9) ends the picture:
  // anything after it is dropped (some phones add a short video there, which can carry the place).
  const incomplete = () => new PhotoError('incomplete', 'This photo is incomplete (it may not have finished sending). Please try again.');
  for (;;) {
    let j = i;
    for (;;) {
      j = buf.indexOf(0xFF, j);
      if (j < 0 || j + 1 >= buf.length) throw incomplete();
      const next = buf[j + 1];
      if (next === 0x00 || (next >= 0xD0 && next <= 0xD7)) { j += 2; continue; }
      if (next === 0xFF) { j += 1; continue; }                     // fill bytes before a marker
      break;
    }
    out.push(buf.subarray(i, j));
    const marker = buf[j + 1];
    if (marker === 0xD9) { out.push(Buffer.from([0xFF, 0xD9])); break; }
    if (marker === 0xD8) throw new PhotoError('corrupt', 'This photo is damaged. Please choose it again.');
    i = j + 2;
    if (marker === 0x01) { out.push(Buffer.from([0xFF, marker])); continue; }
    if (i + 2 > buf.length) throw incomplete();
    const len = buf.readUInt16BE(i);
    if (len < 2 || i + len > buf.length) throw incomplete();
    if (!removable(marker)) out.push(Buffer.from([0xFF, marker]), buf.subarray(i, i + len));
    i += len;
  }
  const { width, height, components, progressive } = frame;
  if (!width || !height) throw new PhotoError('corrupt', 'This photo has no size. Please choose it again.');
  if (![1, 3, 4].includes(components)) throw new PhotoError('corrupt', 'This photo uses colours the website cannot show.');
  return { data: Buffer.concat(out), width, height, components, progressive };
}

module.exports = { cleanJpeg, PhotoError };
