/**
 * Reads everything in /content and checks it.
 *
 * If a content file has a mistake (a missing title, a badly written date, a picture
 * that doesn't exist), the build stops with a plain-English message naming the file,
 * instead of publishing a broken page.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const yaml = require('js-yaml');
const matter = require('gray-matter');
const { marked } = require('marked');
const { escapeHtml } = require('./html');
const { isValidDate } = require('./dates');
const core = require('./announcements-core');

// GOSHEN_CONTENT_DIR lets the automatic tests and the demo build from a copy of the content.
const CONTENT = process.env.GOSHEN_CONTENT_DIR ? path.resolve(process.env.GOSHEN_CONTENT_DIR) : path.join(__dirname, '..', '..', 'content');
const IMAGES = path.join(CONTENT, 'images');

/**
 * A short fingerprint of an announcement file. The editor's server works it out the same way, so the
 * editor can tell when the Pastor's latest change has reached the live website.
 */
function contentVersion(text) {
  return crypto.createHash('sha1').update(String(text).replace(/\r\n?/g, '\n'), 'utf8').digest('hex').slice(0, 12);
}

// Markdown: content is written by the church, but we still refuse raw HTML inside it,
// so a pasted <script> or <iframe> shows as text instead of running.
marked.use({
  gfm: true,
  renderer: {
    html(token) {
      return escapeHtml(token.text ?? token.raw ?? '');
    },
  },
});

const matterOptions = { engines: { yaml: (s) => yaml.load(s) } };

class ContentError extends Error {}

function problem(file, message) {
  return `  • ${path.relative(CONTENT, file)}: ${message}`;
}

function readYaml(name) {
  const file = path.join(CONTENT, name);
  try {
    return yaml.load(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new ContentError(problem(file, `could not be read (${err.message.split('\n')[0]})`));
  }
}

function markdownFiles(folder) {
  const dir = path.join(CONTENT, folder);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md')
    .sort()
    .map((f) => {
      const file = path.join(dir, f);
      const raw = fs.readFileSync(file, 'utf8');
      try {
        const { data, content } = matter(raw, matterOptions);
        return { file, slug: f.replace(/\.md$/, ''), data: data || {}, body: content.trim(), raw };
      } catch (err) {
        throw new ContentError(problem(file, `could not be read (${err.message.split('\n')[0]}). Check the lines between the two --- lines.`));
      }
    });
}

function imageExists(rel) {
  return typeof rel === 'string' && fs.existsSync(path.join(IMAGES, rel));
}

/** Load and validate all content. Returns one object the page templates read from. */
function loadContent() {
  const problems = [];
  const need = (file, obj, fields) => {
    for (const f of fields) {
      if (obj[f] === undefined || obj[f] === null || obj[f] === '') problems.push(problem(file, `"${f}" is missing`));
    }
  };
  const checkImage = (file, rel, label = 'picture') => {
    if (rel && !imageExists(rel)) problems.push(problem(file, `${label} "${rel}" not found in content/images`));
  };
  const checkDate = (file, value, label) => {
    if (value !== undefined && !isValidDate(value)) problems.push(problem(file, `${label} "${value}" must look like 2026-05-22`));
  };

  const settings = readYaml('settings.yml');
  const settingsFile = path.join(CONTENT, 'settings.yml');
  need(settingsFile, settings, ['name', 'shortName', 'strapline', 'motto', 'pastor', 'address', 'contact', 'giving']);
  if (settings.contact && !/^\d{10,15}$/.test(String(settings.contact.whatsapp || ''))) {
    problems.push(problem(settingsFile, 'contact.whatsapp must be digits only, with the country code (e.g. 2347059005980)'));
  }
  checkImage(settingsFile, settings.yearTheme?.image, 'yearTheme.image');
  if (settings.homeStyle && !['photo', 'classic', 'bright'].includes(settings.homeStyle)) {
    problems.push(problem(settingsFile, 'homeStyle must be "photo", "classic" or "bright"'));
  }
  if (settings.homeStyle === 'photo') {
    if (!settings.homePhoto) problems.push(problem(settingsFile, 'homeStyle is "photo" but homePhoto is missing'));
    checkImage(settingsFile, settings.homePhoto, 'homePhoto');
  }

  const about = readYaml('about.yml');
  checkImage(path.join(CONTENT, 'about.yml'), about.founder?.photo, 'founder.photo');
  const programmes = readYaml('programmes.yml');
  const ministries = readYaml('ministries.yml');
  const ministriesFile = path.join(CONTENT, 'ministries.yml');
  const ids = new Set();
  (ministries || []).forEach((m, i) => {
    need(ministriesFile, m, ['id', 'name', 'about']);
    if (ids.has(m.id)) problems.push(problem(ministriesFile, `ministry #${i + 1} repeats the id "${m.id}"`));
    ids.add(m.id);
    const l = m.leader;
    if (l) {
      need(ministriesFile, l, ['name', 'role', 'intro']);
      if (l.photo) { need(ministriesFile, l, ['alt']); checkImage(ministriesFile, l.photo, `${m.id} leader photo`); }
      (l.story || []).forEach((part) => need(ministriesFile, part, ['heading', 'text']));
      if (l.scripture) need(ministriesFile, l.scripture, ['text', 'ref']);
      if (l.meets) {
        const service = (programmes?.weekly || []).find((p) => p.name === l.meets);
        if (service) l.service = service;
        else problems.push(problem(ministriesFile, `${m.id} leader: "meets: ${l.meets}" doesn't match the name of any weekly service in programmes.yml`));
      }
    }
  });

  const gallery = readYaml('gallery.yml') || [];
  gallery.forEach((g) => checkImage(path.join(CONTENT, 'gallery.yml'), g.image));

  // Faith in Action (youth and community initiative) on the Ministries page. Optional: leave the
  // file out, or set `show: false`, and the section disappears.
  const communityFile = path.join(CONTENT, 'community.yml');
  let community = fs.existsSync(communityFile) ? readYaml('community.yml') : null;
  if (community && community.show === false) community = null;
  if (community) {
    need(communityFile, community, ['title', 'lead', 'intro']);
    (community.festival?.groups || []).forEach((g) => {
      need(communityFile, g, ['title']);
      (g.photos || []).forEach((p) => {
        need(communityFile, p, ['image', 'alt']);
        checkImage(communityFile, p.image);
      });
    });
    (community.focus || []).forEach((f) => need(communityFile, f, ['title', 'text']));
  }

  const events = markdownFiles('events').map((e) => {
    need(e.file, e.data, ['title', 'flyer', 'summary']);
    checkDate(e.file, e.data.start, 'start');
    checkDate(e.file, e.data.end, 'end');
    if (e.data.end && e.data.start && e.data.end < e.data.start) problems.push(problem(e.file, 'end is before start'));
    checkImage(e.file, e.data.flyer, 'flyer');
    return { slug: e.slug, ...e.data, times: e.data.times || [], end: e.data.end || e.data.start };
  });

  const prayers = markdownFiles('prayers').map((p) => {
    need(p.file, p.data, ['title', 'summary', 'date']);
    checkDate(p.file, p.data.date, 'date');
    // Each numbered line becomes one prayer point.
    const points = p.body.split('\n').map((l) => l.trim()).filter((l) => /^\d+[.)]\s+/.test(l))
      .map((l) => l.replace(/^\d+[.)]\s+/, ''));
    if (points.length === 0) problems.push(problem(p.file, 'has no numbered prayer points (1. 2. 3. ...)'));
    return { kind: 'prayer', slug: p.slug, ...p.data, scriptures: p.data.scriptures || [], points };
  });

  const sermons = markdownFiles('sermons').map((s) => {
    need(s.file, s.data, ['title', 'summary', 'date']);
    checkDate(s.file, s.data.date, 'date');
    checkImage(s.file, s.data.image);
    return { kind: 'sermon', slug: s.slug, ...s.data, prayerPoints: s.data.prayerPoints || [], bodyHtml: marked.parse(s.body) };
  });

  const slugs = new Set();
  [...prayers, ...sermons].forEach((item) => {
    if (slugs.has(item.slug)) problems.push(`  • Two prayer/sermon files are both called "${item.slug}". Rename one.`);
    slugs.add(item.slug);
  });

  // Announcements: written by the Pastor in the editor (/editor/), or by hand. See content/announcements/README.md.
  // The same checks run in the editor's server before anything is saved (src/lib/announcements-core.js).
  const announcements = markdownFiles('announcements').map((a) => {
    if (!core.isValidId(a.slug)) {
      problems.push(problem(a.file, 'the file name must be lowercase letters, numbers and hyphens, like 2026-12-20-crossover-night.md'));
    }
    core.checkStored(a.data, a.body).forEach((p) => problems.push(problem(a.file, p)));
    const photos = Array.isArray(a.data.photos) ? a.data.photos : [];
    photos.forEach((p, i) => p && checkImage(a.file, p.file, `photo ${i + 1}`));
    return {
      id: a.slug,
      title: core.cleanTitle(a.data.title),
      message: core.cleanMessage(a.body),
      posted: a.data.posted,
      updated: a.data.updated || null,
      showUntil: a.data.showUntil || null,
      pinned: a.data.pinned === true,
      hidden: a.data.hidden === true,
      photos: photos.map((p) => ({ file: p && p.file, alt: core.cleanTitle(p && p.alt) })),
      version: contentVersion(a.raw),
    };
  });

  if (problems.length) {
    throw new ContentError(`Content needs fixing before the site can be built:\n${problems.join('\n')}`);
  }
  return { settings, about, programmes, ministries, gallery, community, events, prayers, sermons, announcements };
}

/** Split a block of text into paragraphs (blank line between paragraphs). */
function paragraphs(text) {
  return String(text || '').split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

module.exports = { loadContent, paragraphs, contentVersion, ContentError, CONTENT, IMAGES };
