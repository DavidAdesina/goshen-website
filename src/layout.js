/**
 * The frame around every page: <head>, header with navigation, footer,
 * and the call / WhatsApp / directions bar on phones.
 */

const { html, raw } = require('./lib/html');
const { icon } = require('./icons');
const { whatsappUrl, logo, KNOT_DEFS, knot } = require('./components');

const NAV = [
  { href: 'index.html', label: 'Home', key: 'home' },
  { href: 'announcements.html', label: 'Announcements', key: 'announcements' },
  { href: 'about.html', label: 'About', key: 'about' },
  { href: 'ministries.html', label: 'Ministries', key: 'ministries' },
  { href: 'programmes.html', label: 'Programmes', key: 'programmes' },
  { href: 'word-and-prayer.html', label: 'Word & Prayer', key: 'word' },
  { href: 'give.html', label: 'Give', key: 'give' },
  { href: 'contact.html', label: 'Contact', key: 'contact' },
];

/*
 * Content Security Policy: the browser refuses anything not from this website.
 * No outside scripts, trackers or fonts are used at all, so this can be strict.
 * (frame-ancestors and HSTS must be sent as server headers: see deploy/README.md.)
 */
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

// Version tag added to the stylesheet and script addresses (set by build.js from their contents).
// When they change, the address changes, so browsers fetch the new copy instead of an old saved one.
let assetVersion = '';
function setAssetVersion(v) { assetVersion = v; }

function layout({ page, path = '', title, description, root = '', body, settings, ogImage, jsonLd }) {
  const s = settings;
  const fullTitle = page === 'home' ? `${s.name} | Osogbo` : `${title} | ${s.shortName}`;
  const canonical = s.siteUrl ? `${s.siteUrl.replace(/\/$/, '')}/${path}` : '';
  const wa = whatsappUrl(s.contact.whatsapp, 'Hello Goshen Bible Life, I found you on your website.');

  return html`<!DOCTYPE html>
<html lang="en-NG" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${fullTitle}</title>
<meta name="claude:search" content="Website for ${s.name}, a Pentecostal church in Osogbo, Nigeria. Visitors find service times, ministries, programmes, prayer points and how to give or get in touch. Royal blue and violet with glowing gold, coral beadwork, adire and aso-oke patterns and the Solomon's knot, with animated illustrated scenes. A church homepage, ministry site.">
<meta name="description" content="${description}">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="theme-color" content="#1d3bd1">
<meta name="format-detection" content="telephone=no">
${canonical ? html`<link rel="canonical" href="${canonical}">` : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${s.name}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
${s.siteUrl && ogImage ? html`<meta property="og:image" content="${s.siteUrl.replace(/\/$/, '')}/${ogImage}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}favicon.png" type="image/png">
<link rel="apple-touch-icon" href="${root}apple-touch-icon.png">
<link rel="preload" href="${root}assets/fonts/fraunces-latin-800-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${root}assets/fonts/figtree-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}assets/site.css${assetVersion ? `?v=${assetVersion}` : ''}">
<script src="${root}assets/site.js${assetVersion ? `?v=${assetVersion}` : ''}" defer></script>
${jsonLd ? raw(`<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`) : ''}
</head>
<body class="page-${page}">
<a class="skip" href="#main">Skip to content</a>
${KNOT_DEFS}
<header class="masthead" data-masthead>
  <div class="masthead__bar">
    <a class="brand" href="${root}index.html" aria-label="${s.shortName}: home">
      ${logo(root, { cls: 'brand__logo', sizes: '(max-width: 480px) 64px, 84px', eager: true })}
      <span class="brand__name">Goshen <em>Bible Life</em></span>
    </a>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav" data-menu-btn hidden>
      <i class="menu-btn__open">${icon('menu')}</i><i class="menu-btn__close">${icon('close')}</i><span>Menu</span>
    </button>
    <nav class="nav" id="site-nav" aria-label="Main">
      <ul>${NAV.map((n) => html`<li${n.key === 'home' ? html` class="nav__home"` : ''}><a href="${root}${n.href}"${n.key === page ? html` aria-current="page"` : ''}>${n.label}</a></li>`)}</ul>
      <a class="btn btn--gold nav__cta" href="${root}contact.html#visit">Plan a visit</a>
    </nav>
  </div>
</header>

<main id="main">
${body}
</main>

<footer class="footer">
  <div class="weave" aria-hidden="true"></div>
  <div class="footer__grid band">
    <div class="footer__brand">
      <div class="logo-card">${logo(root, { sizes: '170px', alt: `${s.name} logo` })}</div>
      <div class="footer__knot">${knot()}</div>
      <p class="footer__motto">${s.motto}</p>
    </div>
    <div>
      <h2>Find us</h2>
      <address>${s.address.lines.map((l) => html`${l}<br>`)}</address>
      <a class="link-arrow" href="${s.address.mapsUrl}" target="_blank" rel="noopener noreferrer">Open in Google Maps ${icon('arrow')}</a>
    </div>
    <div>
      <h2>Talk to us</h2>
      <ul class="footer__contact">
        <li><a href="tel:${s.contact.phoneIntl}">${icon('phone')}<span>${s.contact.phone}</span></a></li>
        <li><a href="tel:${s.contact.phone2Intl}">${icon('phone')}<span>${s.contact.phone2}</span></a></li>
        <li><a href="${wa}" target="_blank" rel="noopener noreferrer">${icon('whatsapp')}<span>WhatsApp us</span></a></li>
        <li><a href="mailto:${s.contact.email}">${icon('mail')}<span>${s.contact.email}</span></a></li>
      </ul>
    </div>
    <div>
      <h2>Explore</h2>
      <ul class="footer__links">${NAV.slice(1).map((n) => html`<li><a href="${root}${n.href}">${n.label}</a></li>`)}<li><a href="${root}privacy.html">Privacy</a></li></ul>
      <div class="footer__social">
        ${['facebook', 'youtube', 'instagram'].filter((k) => s.social?.[k]).map((k) =>
          html`<a href="${s.social[k]}" target="_blank" rel="noopener noreferrer" aria-label="${s.shortName} on ${k[0].toUpperCase() + k.slice(1)}">${icon(k)}</a>`)}
      </div>
    </div>
  </div>
  <div class="footer__base band">
    <p>© ${new Date().getFullYear()} ${s.name}. All times are Nigerian time (WAT).</p>
    ${s.registration ? html`<p>Registered with the ${s.registration.body} as ${s.registration.type}, no. ${s.registration.number}. <a href="${root}about.html#registered">Details</a></p>` : ''}
    <p>Website by Watling Web &amp; Tech</p>
  </div>
  ${s.draftNotice ? html`<p class="draft-note">Draft preview for the church to review. Some details are still to be confirmed.</p>` : ''}
</footer>

<nav class="actionbar" aria-label="Quick contact">
  <a href="tel:${s.contact.phoneIntl}">${icon('phone')}<span>Call</span></a>
  <a href="${wa}" target="_blank" rel="noopener noreferrer" class="actionbar__wa">${icon('whatsapp')}<span>WhatsApp</span></a>
  <a href="${s.address.mapsUrl}" target="_blank" rel="noopener noreferrer">${icon('pin')}<span>Directions</span></a>
</nav>

<dialog class="viewer" data-viewer aria-label="Picture viewer">
  <button class="viewer__close" type="button" data-viewer-close aria-label="Close picture">${icon('close')}</button>
  <img alt="" data-viewer-img>
  <div class="viewer__nav" data-viewer-nav hidden>
    <button type="button" data-viewer-prev aria-label="Previous picture">${icon('prev')}</button>
    <span class="viewer__count" data-viewer-count aria-live="polite"></span>
    <button type="button" data-viewer-next aria-label="Next picture">${icon('next')}</button>
  </div>
  <p class="viewer__caption" data-viewer-caption></p>
</dialog>
</body>
</html>
`;
}

module.exports = { layout, setAssetVersion, NAV };
