'use strict';
/**
 * Announcement files (content/announcements/<id>.md): reading and writing them exactly as the
 * website build does, so a file the editor saves always builds.
 *
 *   ---
 *   title: "Thanksgiving service this Sunday"
 *   posted: "2026-12-13"
 *   showUntil: "2026-12-27"
 *   photos:
 *     - file: "announcements/2026-12-13-thanksgiving-service-1a2b3c4d.jpg"
 *   by: "Pastor"
 *   ---
 *
 *   The message, as the Pastor typed it.
 *
 * Every text value is written in double quotes with JSON-style escapes (valid YAML), so nothing
 * the Pastor types (colons, quotes, "yes", "#", emoji, Yoruba letters) can change its meaning.
 */
const crypto = require('node:crypto');
const yaml = require('js-yaml');
const core = require('../src/lib/announcements-core');

/** YAML double-quoted text. Line and paragraph separators are escaped as well, to be safe. */
function quote(value) {
  return JSON.stringify(String(value)).replace(/[\u0085\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/**
 * a: { title, posted, updated?, showUntil?, pinned?, hidden?, photos: [{ file, alt? }], by?, ref?, message }
 * Returns the whole file as text.
 */
function toFile(a) {
  const lines = ['---', `title: ${quote(a.title)}`, `posted: ${quote(a.posted)}`];
  if (a.updated) lines.push(`updated: ${quote(a.updated)}`);
  if (a.showUntil) lines.push(`showUntil: ${quote(a.showUntil)}`);
  if (a.pinned) lines.push('pinned: true');
  if (a.hidden) lines.push('hidden: true');
  if (a.photos && a.photos.length) {
    lines.push('photos:');
    for (const p of a.photos) {
      lines.push(`  - file: ${quote(p.file)}`);
      if (p.alt) lines.push(`    alt: ${quote(p.alt)}`);
    }
  }
  if (a.by) lines.push(`by: ${quote(a.by)}`);
  if (a.ref) lines.push(`ref: ${quote(a.ref)}`);
  lines.push('---');
  const message = core.cleanMessage(a.message);
  return `${lines.join('\n')}\n${message ? `\n${message}\n` : ''}`;
}

/** Split a file into its front matter and message the same way gray-matter does in the build. */
function splitFile(text) {
  const s = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!/^---[ \t]*\n/.test(s)) return null;
  const start = s.indexOf('\n') + 1;
  const end = s.indexOf('\n---', start - 1);
  if (end < 0) return null;
  const front = s.slice(start, Math.max(start, end));
  let body = s.slice(end + 4);
  const nl = body.indexOf('\n');
  body = nl < 0 ? '' : body.slice(nl + 1);
  return { front, body };
}

/**
 * Read an announcement file. Returns { item, problems }: problems is empty when the website
 * build would accept it. item has the tidied values the build uses.
 */
function parseFile(id, text) {
  const parts = splitFile(text);
  if (!parts) return { item: null, problems: ['the file must start with a --- line and have a second --- line after the details'] };
  let data;
  try {
    data = yaml.load(parts.front) || {};
  } catch (err) {
    return { item: null, problems: [`the details between the --- lines could not be read (${String(err.message).split('\n')[0]})`] };
  }
  if (typeof data !== 'object' || Array.isArray(data)) return { item: null, problems: ['the details between the --- lines are not in the right form'] };
  const problems = core.checkStored(data, parts.body.trim());
  if (!core.isValidId(id)) problems.push('the file name must be lowercase letters, numbers and hyphens');
  const photos = Array.isArray(data.photos) ? data.photos.filter(Boolean) : [];
  const item = {
    id,
    title: core.cleanTitle(data.title),
    message: core.cleanMessage(parts.body),
    posted: typeof data.posted === 'string' ? data.posted : '',
    updated: typeof data.updated === 'string' ? data.updated : null,
    showUntil: typeof data.showUntil === 'string' && data.showUntil ? data.showUntil : null,
    pinned: data.pinned === true,
    hidden: data.hidden === true,
    photos: photos.map((p) => ({ file: typeof p.file === 'string' ? p.file : '', alt: core.cleanTitle(p.alt) })),
    by: typeof data.by === 'string' ? core.cleanTitle(data.by) : null,
    ref: typeof data.ref === 'string' ? data.ref : null,
  };
  return { item, problems };
}

/** Same fingerprint as src/lib/content.js contentVersion(): how the editor knows a change is live. */
function versionOf(text) {
  return crypto.createHash('sha1').update(String(text).replace(/\r\n?/g, '\n'), 'utf8').digest('hex').slice(0, 12);
}

/** Git's own name for a file's contents (what GitHub calls its "sha"). */
function gitBlobSha(buf) {
  const data = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf), 'utf8');
  return crypto.createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
}

module.exports = { toFile, parseFile, splitFile, versionOf, gitBlobSha, quote };
