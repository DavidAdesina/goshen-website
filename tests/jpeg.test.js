'use strict';
/**
 * The editor's server checks every photo and removes hidden details (camera, owner, GPS position)
 * before anything is saved (api/jpeg.js). The phone already redraws photos, which drops these too;
 * this is the second lock on the door.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { cleanJpeg, PhotoError } = require('../api/jpeg');
const { jpeg } = require('./helpers');

/** The error code cleanJpeg gives for a buffer (or null if it was accepted). */
function problem(buf) {
  try { cleanJpeg(buf); } catch (err) { assert.ok(err instanceof PhotoError, err.stack); return err.code; }
  return null;
}

/** Put a segment (marker + payload) into a JPEG at a given place (default: straight after the start). */
function withSegment(buf, marker, payload, at = 2) {
  const len = Buffer.alloc(2);
  len.writeUInt16BE(payload.length + 2);
  return Buffer.concat([buf.subarray(0, at), Buffer.from([0xFF, marker]), len, Buffer.from(payload), buf.subarray(at)]);
}

async function pixels(buf) { return sharp(buf).raw().toBuffer(); }

test('camera details, the owner\'s name and the GPS position are removed', async () => {
  const raw = await jpeg({ width: 120, height: 80, exif: true });
  for (const s of ['Exif', 'Samsung', 'Private Person']) assert.ok(raw.includes(s), `the test photo really has "${s}"`);
  const out = cleanJpeg(raw);
  for (const s of ['Exif', 'Samsung', 'Galaxy', 'Private Person']) assert.ok(!out.data.includes(s), s);
  assert.deepEqual([out.width, out.height, out.components, out.progressive], [120, 80, 3, false]);
  const meta = await sharp(out.data).metadata();
  assert.equal(meta.exif, undefined);
  assert.ok((await pixels(raw)).equals(await pixels(out.data)), 'the picture itself is untouched');
});

test('comments, XMP, colour profiles and Photoshop details are removed too', async () => {
  let raw = await jpeg({ width: 64, height: 64 });
  raw = withSegment(raw, 0xFE, 'secret comment');
  raw = withSegment(raw, 0xE1, 'http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>GPSLatitude 7.76</x:xmpmeta>');
  raw = withSegment(raw, 0xE2, 'ICC_PROFILE\0\x01\x01not a real profile');
  raw = withSegment(raw, 0xED, 'Photoshop 3.0\0By-line: Private Person');
  raw = withSegment(raw, 0xEF, 'vendor data');
  const out = cleanJpeg(raw);
  for (const s of ['secret comment', 'xmpmeta', 'GPSLatitude', 'ICC_PROFILE', 'Photoshop', 'Private Person', 'vendor data']) {
    assert.ok(!out.data.includes(s), s);
  }
  assert.ok((await pixels(raw)).equals(await pixels(out.data)));
});

test('"progressive" photos (several layers) are kept whole, and details between the layers removed', async () => {
  const base = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#884422' } })
    .composite([{ input: Buffer.from('<svg width="300" height="200"><circle cx="150" cy="100" r="80" fill="#2244aa"/></svg>') }])
    .jpeg({ progressive: true, quality: 85 }).toBuffer();
  const firstScan = base.indexOf(Buffer.from([0xFF, 0xDA]));
  const secondScan = base.indexOf(Buffer.from([0xFF, 0xDA]), firstScan + 2);
  assert.ok(secondScan > firstScan, 'the test photo has more than one layer');
  const raw = withSegment(base, 0xFE, 'hidden between layers', secondScan);
  const out = cleanJpeg(raw);
  assert.equal(out.progressive, true);
  assert.ok(!out.data.includes('hidden between layers'));
  assert.ok((await pixels(base)).equals(await pixels(out.data)));
});

test('a video added after the picture (Samsung "motion photo") is dropped', async () => {
  const picture = await jpeg({ width: 64, height: 48 });
  const video = Buffer.concat([Buffer.from('\0\0\0\x18ftypmp42MotionPhoto_Data \u00A9xyz+07.76+004.55/'), Buffer.from([0xFF, 0xD9, 0x12, 0xFF, 0xD9]), Buffer.alloc(3000, 7)]);
  const out = cleanJpeg(Buffer.concat([picture, video]));
  assert.ok(!out.data.includes('MotionPhoto'));
  assert.ok(!out.data.includes('+07.76'));
  assert.equal(out.data.subarray(-2).toString('hex'), 'ffd9');
  assert.ok((await pixels(picture)).equals(await pixels(out.data)));
});

test('black and white and CMYK photos are accepted', async () => {
  const grey = await sharp({ create: { width: 50, height: 40, channels: 3, background: '#777' } }).toColourspace('b-w').jpeg().toBuffer();
  assert.equal(cleanJpeg(grey).components, 1);
  const cmyk = await sharp({ create: { width: 50, height: 40, channels: 3, background: '#a33' } }).toColourspace('cmyk').jpeg().toBuffer();
  assert.equal(cleanJpeg(cmyk).components, 4);
});

test('a photo that did not finish sending is refused', async () => {
  const raw = await jpeg({ width: 200, height: 150, colour: '#12ab34' });
  for (const keep of [0.95, 0.6, 0.3]) {
    assert.equal(problem(raw.subarray(0, Math.floor(raw.length * keep))), 'incomplete', String(keep));
  }
  assert.equal(problem(raw.subarray(0, raw.length - 2)), 'incomplete', 'missing only the end marker');
});

test('things that are not JPEG photos are refused', async () => {
  const png = await sharp({ create: { width: 50, height: 50, channels: 3, background: '#fff' } }).png().toBuffer();
  assert.equal(problem(png), 'not-jpeg');
  assert.equal(problem(Buffer.alloc(0)), 'not-jpeg');
  assert.equal(problem(Buffer.from('This is not a photo. '.repeat(20))), 'not-jpeg');
  assert.equal(problem('not even a buffer'), 'not-jpeg');
  assert.equal(problem(Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xD9]), Buffer.alloc(200)])), 'corrupt');
});

test('a damaged photo is refused', async () => {
  const raw = await jpeg({ width: 64, height: 48 });
  const bad = Buffer.from(raw);
  bad[2 + 2 + bad.readUInt16BE(4)] = 0x12;                         // where the second header should start
  assert.equal(problem(bad), 'corrupt');
  const sof = raw.indexOf(Buffer.from([0xFF, 0xC0]));
  const twoColours = Buffer.from(raw);
  twoColours[sof + 2 + 7] = 2;                                      // a colour layout the website can't show
  assert.equal(problem(twoColours), 'corrupt');
  const noSize = Buffer.from(raw);
  noSize.writeUInt16BE(0, sof + 2 + 3);
  assert.equal(problem(noSize), 'corrupt');
});
