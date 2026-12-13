#!/usr/bin/env node
/**
 * Builds the website into the /dist folder.
 *
 *   npm run build
 *
 * 1. Reads and checks everything in /content (stops with a clear message if something is wrong).
 * 2. Makes small WebP versions of every picture.
 * 3. Writes one HTML file per page, plus the CSS, JavaScript, fonts, sitemap and robots.txt.
 *
 * The /dist folder is the finished website. Upload its contents to the web host as they are.
 */

const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const { loadContent, ContentError, IMAGES } = require('./src/lib/content');
const { processAll, sharePicture, image } = require('./src/lib/images');
const { todayInLagos, isValidDate } = require('./src/lib/dates');
const { toString } = require('./src/lib/html');
const crypto = require('node:crypto');
const { layout, setAssetVersion } = require('./src/layout');
const core = require('./src/lib/announcements-core');
const editor = require('./src/editor/shell');

const home = require('./src/pages/home');
const about = require('./src/pages/about');
const ministries = require('./src/pages/ministries');
const programmes = require('./src/pages/programmes');
const { libraryPage, prayerPage, sermonPage } = require('./src/pages/word');
const give = require('./src/pages/give');
const { contact, privacy, notFound } = require('./src/pages/contact');
const announcementPages = require('./src/pages/announcements');

const ROOT = __dirname;
// GOSHEN_DIST_DIR lets the automatic tests build somewhere else without touching dist/.
const DIST = process.env.GOSHEN_DIST_DIR ? path.resolve(process.env.GOSHEN_DIST_DIR) : path.join(ROOT, 'dist');
const ASSETS = path.join(ROOT, 'src', 'assets');

// CSS files are joined in this order into one stylesheet (fewer downloads on slow connections).
const CSS_FILES = ['tokens.css', 'base.css', 'layout.css', 'components.css', 'scenes.css', 'pages.css', 'announcements.css', 'royal.css'];
const FONT_FILES = [
  ['@fontsource/fraunces/files/fraunces-latin-800-normal.woff2'],
  ['@fontsource/fraunces/files/fraunces-latin-600-italic.woff2'],
  ['@fontsource/fraunces/files/fraunces-latin-ext-600-italic.woff2'],
  ['@fontsource/fraunces/files/fraunces-vietnamese-600-italic.woff2'],
  ['@fontsource/figtree/files/figtree-latin-400-normal.woff2'],
  ['@fontsource/figtree/files/figtree-latin-700-normal.woff2'],
];

function write(rel, data) {
  const file = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

/** Split events into upcoming (soonest first) and past (newest first, undated last). */
function splitEvents(events, today) {
  const dated = events.filter((e) => e.start);
  const upcoming = dated.filter((e) => e.end >= today).sort((a, b) => a.start.localeCompare(b.start));
  const past = dated.filter((e) => e.end < today).sort((a, b) => b.start.localeCompare(a.start));
  return { upcoming, past: [...past, ...events.filter((e) => !e.start)] };
}

async function brandImages() {
  const logo = path.join(IMAGES, 'brand', 'logo.png');
  const out = (n) => path.join(DIST, n);
  fs.mkdirSync(out('assets'), { recursive: true });
  // The logo at several sizes, so it is sharp on every screen (phones need 2-3x the displayed size).
  for (const w of [160, 320, 480]) {
    await sharp(logo).resize({ width: w }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(out(`assets/logo-${w}.webp`));
  }
  for (const w of [160, 320]) {
    await sharp(logo).resize({ width: w }).png({ compressionLevel: 9 }).toFile(out(`assets/logo-${w}.png`));
  }
  const square = (size, bg) => sharp(logo).resize(size, size, { fit: 'contain', background: bg });
  await square(64, { r: 0, g: 0, b: 0, alpha: 0 }).png().toFile(out('favicon.png'));
  await square(180, '#ffffff').flatten({ background: '#ffffff' }).png().toFile(out('apple-touch-icon.png'));
  // Link preview picture for WhatsApp/Facebook: logo on royal blue, 1200×630.
  const badge = await sharp(logo).resize({ height: 520 }).png().toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#16258c' } })
    .composite([{ input: badge, gravity: 'centre' }]).jpeg({ quality: 82 }).toFile(out('og-image.jpg'));
}

/**
 * Announcements on the website: "current" ones (newest first, "keep at the top" ones above them) and
 * "finished" ones (their show-until date has passed). Taken-down ones, and ones dated in the future,
 * are left out completely.
 */
function splitAnnouncements(list, today) {
  const status = (a) => core.statusOf(a, today);
  return {
    current: core.sortCurrent(list.filter((a) => status(a) === 'current')),
    finished: core.sortFinished(list.filter((a) => status(a) === 'finished')),
  };
}

async function build() {
  const started = Date.now();
  const content = loadContent();
  const { settings, events, prayers, sermons, gallery, community, ministries: ministryList, about: aboutData } = content;

  // "Today" in Lagos decides which events and announcements are current. GOSHEN_TODAY lets the
  // automatic tests pretend it is another day; the real site never sets it.
  const today = isValidDate(process.env.GOSHEN_TODAY) ? process.env.GOSHEN_TODAY : todayInLagos();
  const announcements = splitAnnouncements(content.announcements, today);
  const shown = [...announcements.current, ...announcements.finished];

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  // Pictures
  await processAll([
    ...events.map((e) => e.flyer), ...gallery.map((g) => g.image), ...sermons.map((s) => s.image),
    ...(community?.festival?.groups || []).flatMap((g) => (g.photos || []).map((p) => p.image)),
    ...(ministryList || []).map((m) => m.leader?.photo),
    ...shown.flatMap((a) => a.photos.map((p) => p.file)),
    aboutData.founder.photo, settings.yearTheme?.image, settings.homeStyle === 'photo' && settings.homePhoto, settings.registration?.certificate, 'resources/partnership-invitation.png',
  ], DIST);
  await brandImages();

  const { upcoming, past } = splitEvents(events, today);
  const library = [...prayers, ...sermons].sort((a, b) => b.date.localeCompare(a.date));
  const data = { ...content, upcoming, past, library, announcements, today };

  const churchLd = {
    '@context': 'https://schema.org', '@type': 'Church', name: settings.name,
    slogan: settings.motto, email: settings.contact.email, telephone: settings.contact.phoneIntl,
    address: { '@type': 'PostalAddress', streetAddress: settings.address.lines.slice(0, 2).join(', '), addressLocality: 'Osogbo', addressRegion: 'Osun State', addressCountry: 'NG' },
    ...(settings.registration ? { identifier: { '@type': 'PropertyValue', propertyID: 'CAC Nigeria (Incorporated Trustees)', value: settings.registration.number } } : {}),
    ...(settings.siteUrl ? { url: settings.siteUrl, logo: `${settings.siteUrl.replace(/\/$/, '')}/assets/logo-320.png` } : {}),
  };

  // Styles and scripts get a version tag from their contents, so browsers never mix a new page with an old stylesheet.
  const css = CSS_FILES.map((f) => `/* ── ${f} ── */\n${fs.readFileSync(path.join(ASSETS, 'css', f), 'utf8')}`).join('\n');
  const scripts = ['site.js', 'effects.js'].map((f) => [f, fs.readFileSync(path.join(ASSETS, 'js', f))]);
  const coreScript = fs.readFileSync(path.join(ROOT, 'src', 'lib', 'announcements-core.js'));
  const hash = crypto.createHash('sha1').update(css);
  scripts.forEach(([, data]) => hash.update(data));
  hash.update(coreScript);
  editor.files().forEach((f) => hash.update(fs.readFileSync(f)));
  const version = hash.digest('hex').slice(0, 10);
  setAssetVersion(version);

  // Pages: [file, page key, title, description, body]
  const pages = [
    ['index.html', 'home', settings.name, `${settings.strapline}. A Bible-believing, prayer-driven church in Osogbo, Osun State. Service times, programmes, prayer points and how to visit.`, home(data), churchLd],
    ['announcements.html', 'announcements', 'Announcements', `News and notices from ${settings.name}, Osogbo, posted by our Senior Pastor.`, announcementPages.listPage(data)],
    ['about.html', 'about', 'About us', 'The story, vision, mission, values and beliefs of Goshen Bible Life International Gospel Ministry, Osogbo, and its founder.', about(data)],
    ['ministries.html', 'ministries', 'Ministries', `Prayer, women, men, youth, children, family, outreach, worship and welfare ministries at Goshen Bible Life, Osogbo${community ? `, and ${community.title}, our youth and community initiative` : ''}.`, ministries(data)],
    ['programmes.html', 'programmes', 'Programmes and events', 'Weekly services, vigils, Bible study and special programmes at Goshen Bible Life, Osogbo.', programmes(data)],
    ['word-and-prayer.html', 'word', 'Word and prayer', 'Prayer points, messages and prayer requests from Goshen Bible Life International Gospel Ministry.', libraryPage(data)],
    ['give.html', 'give', 'Give and partner', 'Partner with Goshen Bible Life International Gospel Ministry by bank transfer.', give(data)],
    ['contact.html', 'contact', 'Contact and visit', 'Address, phone, WhatsApp and directions for Goshen Bible Life, Abiola Oloke Estate, Osogbo.', contact(data)],
    ['privacy.html', 'privacy', 'Privacy', 'How the Goshen Bible Life website treats your information.', privacy(data)],
  ];
  for (const [file, page, title, description, body, jsonLd] of pages) {
    write(file, toString(layout({ page, path: page === 'home' ? '' : file, title, description, body, settings, ogImage: 'og-image.jpg', jsonLd })));
  }
  for (const item of library) {
    const body = item.kind === 'prayer' ? prayerPage(data, item) : sermonPage(data, item);
    write(`word/${item.slug}.html`, toString(layout({ page: 'word', path: `word/${item.slug}.html`, root: '../', title: item.title, description: item.summary, body, settings, ogImage: 'og-image.jpg' })));
  }
  // One page per announcement, so a link shared on WhatsApp opens that announcement and shows its photo.
  for (const a of shown) {
    const og = a.photos.length ? await sharePicture(a.photos[0].file, DIST) : 'og-image.jpg';
    const description = core.excerpt(a.message, 150) || `Announcement from ${settings.name}, ${core.formatLong(a.posted)}.`;
    write(`announcements/${a.id}.html`, toString(layout({
      page: 'announcements', path: `announcements/${a.id}.html`, root: '../', title: a.title,
      description: description.length >= 20 ? description : `${description} Announcement from ${settings.shortName}.`,
      body: announcementPages.onePage(data, a), settings, ogImage: og,
    })));
  }
  // What is live, for the Pastor's editor: after he publishes, it watches this file to tell him
  // when his change has reached the website. Fingerprints only, nothing private.
  // It also lists the small copies of photos already on the website, which the editor shows
  // instead of downloading the originals again.
  write('announcements/live.json', JSON.stringify({
    built: new Date().toISOString(), today,
    live: Object.fromEntries(shown.map((a) => [a.id, a.version])),
    photos: Object.fromEntries(shown.flatMap((a) => a.photos.map((p) => {
      const img = image(p.file);
      return [p.file, { src: img.src, full: img.full, width: img.width, height: img.height }];
    }))),
  }));

  // 404 is served for any missing address, so it uses links from the site root.
  write('404.html', toString(layout({ page: '404', root: '/', title: 'Page not found', description: 'This page could not be found. Visit the Goshen Bible Life home page.', body: notFound(data), settings })));

  // Styles, scripts, fonts
  write('assets/site.css', css);
  for (const [f, data] of scripts) write(`assets/${f}`, data);
  write('assets/announcements-core.js', coreScript);
  for (const [rel] of FONT_FILES) {
    write(`assets/fonts/${path.basename(rel)}`, fs.readFileSync(require.resolve(rel)));
  }

  // The Pastor's announcements editor (/editor). Private: it only works on phones David has set up.
  await editor.build({ dist: DIST, write, settings, version, logo: path.join(IMAGES, 'brand', 'logo.png') });

  // Search engines (the editor is kept out of search results)
  if (settings.siteUrl) {
    const base = settings.siteUrl.replace(/\/$/, '');
    const urls = ['', ...pages.slice(1).map((p) => p[0]), ...library.map((i) => `word/${i.slug}.html`), ...shown.map((a) => `announcements/${a.id}.html`)];
    write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${base}/${u}</loc></url>`).join('\n')}\n</urlset>\n`);
    write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /editor\nDisallow: /api/\n\nSitemap: ${base}/sitemap.xml\n`);
  }

  const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
  let total = 0;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else total += fs.statSync(p).size;
  });
  walk(DIST);
  console.log(`Built ${pages.length + library.length + shown.length + 2} pages (${upcoming.length} upcoming, ${past.length} past events; ${announcements.current.length} current, ${announcements.finished.length} earlier announcements; today in Lagos is ${today}).`);
  console.log(`dist/ is ${kb(total)} in total. Finished in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
}

build().catch((err) => {
  if (err instanceof ContentError) {
    console.error(`\n${err.message}\n`);
  } else {
    console.error('\nThe build failed with an unexpected error:\n', err);
  }
  process.exit(1);
});
