/**
 * Builds the Pastor's announcements editor into the finished site:
 *
 *   /editor.html          the page (address: goshenbiblelifeinternational.com/editor)
 *   /editor/*.js, *.css   its screens and styles (src/editor/app, src/editor/editor.css)
 *   /editor/manifest.json so it can sit on the phone's home screen like an app, with the church logo
 *   /editor-sw.js         keeps a copy of the editor on the phone, so it opens even with no signal
 *
 * The editor is a plain page anyone could open, but it does nothing until the phone has been set up
 * with a private link from David (or whoever looks after the website). Everything it saves goes
 * through the editor's server (api/), which checks the phone is allowed and checks the announcement
 * again with the same rules as the website build.
 */

const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { iconSprite } = require('../icons');
const { html, toString } = require('../lib/html');

const HERE = __dirname;
const APP = path.join(HERE, 'app');

// The same strict security policy as the rest of the site (src/layout.js). Photos chosen on the
// phone are shown as data: pictures, which the policy already allows, so nothing needs loosening.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://wa.me",
].join('; ');

/** Every source file of the editor (used for the version tag, so phones never mix old and new). */
function files() {
  return [
    ...fs.readdirSync(APP).filter((f) => f.endsWith('.js')).map((f) => path.join(APP, f)),
    path.join(HERE, 'editor.css'),
    path.join(HERE, 'old-browser.js'),
    path.join(HERE, 'watchdog.js'),
    path.join(HERE, 'sw.js'),
    __filename,
  ].sort();
}

function page({ settings: s, version, logoSize }) {
  const v = `?v=${version}`;
  return toString(html`<!DOCTYPE html>
<html lang="en-GB" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Announcements editor | ${s.shortName}</title>
<meta name="description" content="The private page where ${s.shortName} posts announcements on its website. It only works on phones the church has set up.">
<meta name="robots" content="noindex, nofollow">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="theme-color" content="#1d3bd1">
<meta name="format-detection" content="telephone=no">
<link rel="manifest" href="editor/manifest.json${v}">
<link rel="icon" href="favicon.png" type="image/png">
<link rel="apple-touch-icon" href="editor/icon-192.png">
<link rel="preload" href="assets/fonts/fraunces-latin-800-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="assets/fonts/figtree-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="assets/site.css${v}">
<link rel="stylesheet" href="editor/editor.css${v}">
<script src="editor/watchdog.js${v}" defer></script>
<script src="assets/announcements-core.js${v}" defer></script>
<script type="module" src="editor/main.js${v}"></script>
<script nomodule src="editor/old-browser.js${v}"></script>
</head>
<body class="editor" data-version="${version}" data-account="${s.giving?.accountNumber || ''}" data-church="${s.shortName}">
${iconSprite()}
<header class="ed-top">
  <img class="ed-top__logo" src="assets/logo-160.png" width="${logoSize.width}" height="${logoSize.height}" alt="${s.shortName} logo">
  <div class="ed-top__words"><p class="ed-top__church">${s.shortName}</p><h1 class="ed-top__title">Announcements</h1></div>
  <span class="ed-top__mode" data-mode-badge hidden></span>
</header>
<main id="app" class="ed-main" tabindex="-1">
  <div class="ed-boot" data-boot>
    <p class="ed-boot__text">Opening the announcements editor\u2026</p>
    <noscript><p class="ed-note ed-note--warn">This page needs JavaScript. Please open it in Chrome.</p></noscript>
  </div>
</main>
<div class="ed-toast" data-toast role="status" aria-live="polite" hidden></div>
</body>
</html>
`);
}

async function build({ dist, write, settings, version, logo }) {
  // The screens. Their imports get the version tag too, so a phone never runs half old, half new code.
  for (const f of fs.readdirSync(APP).filter((x) => x.endsWith('.js'))) {
    const code = fs.readFileSync(path.join(APP, f), 'utf8')
      .replace(/(\bfrom\s+|\bimport\s*\(\s*)'(\.\/[a-z0-9-]+\.js)'/g, `$1'$2?v=${version}'`);
    write(`editor/${f}`, code);
  }
  const modules = fs.readdirSync(APP).filter((x) => x.endsWith('.js'));
  write('editor/editor.css', fs.readFileSync(path.join(HERE, 'editor.css')));
  write('editor/old-browser.js', fs.readFileSync(path.join(HERE, 'old-browser.js')));
  write('editor/watchdog.js', fs.readFileSync(path.join(HERE, 'watchdog.js')));
  // What the phone keeps for opening the editor without signal (see sw.js).
  const keep = [
    '/editor.html',
    ...modules.map((m) => `/editor/${m}?v=${version}`),
    `/editor/editor.css?v=${version}`, `/editor/watchdog.js?v=${version}`, `/editor/manifest.json?v=${version}`,
    `/assets/site.css?v=${version}`, `/assets/announcements-core.js?v=${version}`,
    '/assets/fonts/figtree-latin-400-normal.woff2', '/assets/fonts/figtree-latin-700-normal.woff2', '/assets/fonts/fraunces-latin-800-normal.woff2',
    '/assets/logo-160.png', '/favicon.png', '/editor/icon-192.png',
  ];
  write('editor-sw.js', fs.readFileSync(path.join(HERE, 'sw.js'), 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(keep, null, 2)));

  // Home-screen icons: the church logo on white (and a "maskable" one with room around it for Android).
  fs.mkdirSync(path.join(dist, 'editor'), { recursive: true });
  for (const size of [192, 512]) {
    await sharp(logo).resize(size, size, { fit: 'contain', background: '#ffffff' }).flatten({ background: '#ffffff' })
      .png({ compressionLevel: 9 }).toFile(path.join(dist, 'editor', `icon-${size}.png`));
  }
  const inner = await sharp(logo).resize(360, 360, { fit: 'contain', background: '#ffffff' }).flatten({ background: '#ffffff' }).png().toBuffer();
  await sharp({ create: { width: 512, height: 512, channels: 3, background: '#ffffff' } })
    .composite([{ input: inner, gravity: 'centre' }]).png({ compressionLevel: 9 }).toFile(path.join(dist, 'editor', 'icon-maskable-512.png'));

  write('editor/manifest.json', JSON.stringify({
    id: '/editor',
    name: `${settings.shortName} Announcements`,
    short_name: 'Announcements',
    description: `Post announcements on the ${settings.shortName} website`,
    start_url: '/editor',
    scope: '/editor',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#1d3bd1',
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, null, 2));

  const logoMeta = await sharp(path.join(dist, 'assets', 'logo-160.png')).metadata();
  write('editor.html', page({ settings, version, logoSize: { width: logoMeta.width, height: logoMeta.height } }));
}

module.exports = { build, files, CSP };
