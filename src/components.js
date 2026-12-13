/**
 * Building blocks shared by several pages.
 * Each function returns safe HTML (see lib/html.js).
 */

const { html, raw } = require('./lib/html');
const { image } = require('./lib/images');
const { formatRange, parts } = require('./lib/dates');
const { icon } = require('./icons');
const { scene } = require('./scenes');
const core = require('./lib/announcements-core');

/**
 * Solomon's knot (ìbó): two loops woven over and under each other. Found all through Yoruba
 * beadwork, carved doors and cloth, and named after King Solomon: the site's small ornament.
 */
function knot(cls = 'knot') {
  return html`<svg class="${cls}" viewBox="-40 -40 80 80" aria-hidden="true" focusable="false">
    <g fill="none" stroke-linecap="round">
      <g stroke="var(--knot-edge, #7a4c00)" stroke-width="13"><rect x="-12" y="-32" width="24" height="64" rx="12"/></g>
      <g stroke="url(#knot-gold)" stroke-width="8"><rect x="-12" y="-32" width="24" height="64" rx="12"/></g>
      <g stroke="var(--knot-edge, #7a4c00)" stroke-width="13"><rect x="-32" y="-12" width="64" height="24" rx="12"/></g>
      <g stroke="url(#knot-gold)" stroke-width="8"><rect x="-32" y="-12" width="64" height="24" rx="12"/></g>
      <path d="M12 -22V-3M-12 3V22" stroke="var(--knot-edge, #7a4c00)" stroke-width="13" stroke-linecap="butt"/>
      <path d="M12 -23V-2M-12 2V23" stroke="url(#knot-gold)" stroke-width="8" stroke-linecap="butt"/>
    </g>
    <circle r="4" fill="var(--flame)"/>
  </svg>`;
}

/** Gold gradient used by every knot on the page (defined once, in the layout). */
const KNOT_DEFS = html`<svg class="svg-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
  <linearGradient id="knot-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2bf"/><stop offset=".45" stop-color="#f7bd22"/><stop offset="1" stop-color="#c4820a"/></linearGradient></defs></svg>`;

/** Ring of coral and gold beads (Yoruba royal beadwork) drawn around the logo. */
function beads(n = 40) {
  const dots = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const big = i % 2 === 0;
    return `<circle cx="${(100 + Math.cos(a) * 92).toFixed(1)}" cy="${(100 + Math.sin(a) * 92).toFixed(1)}" r="${big ? 5.2 : 3.4}" fill="${big ? (i % 4 === 0 ? '#e8462e' : '#f7bd22') : '#fff5cf'}"/>`;
  }).join('');
  return html`<svg class="beads" viewBox="0 0 200 200" aria-hidden="true" focusable="false">${raw(dots)}</svg>`;
}

/** Slow golden light behind a title or logo. */
function glory(cls = '') {
  return html`<div class="glory ${cls}" aria-hidden="true"><span class="glory__aura"></span><span class="glory__rays"></span></div>`;
}

/** The illustrated banner at the top of a page. Title words fade up one after another. */
function hero({ name, title, lead, root, actions = [], fx = '', size = '', notice = '' }) {
  const words = title.split(' ').map((w) => html`<span class="word">${w}</span> `);
  return html`
  <section class="hero hero--${name} ${size}" data-scene="${name}">
    <div class="hero__scene">${scene(name)}</div>
    ${glory('glory--scene')}
    ${fx ? html`<canvas class="hero__fx" data-fx="${fx}" aria-hidden="true"></canvas>` : ''}
    <div class="hero__inner">
      ${notice}
      <h1 class="hero__title">${words}</h1>
      ${lead ? html`<p class="hero__lead">${lead}</p>` : ''}
      ${actions.length ? html`<div class="hero__actions">${actions}</div>` : ''}
    </div>
  </section>
  ${weave()}`;
}

/** A thin strip of woven aso-oke colours, used between sections. */
function weave(extra = '') {
  return html`<div class="weave ${extra}" aria-hidden="true"></div>`;
}

/** A button-styled link. `kind`: gold (main), light, ghost, whatsapp. */
function button(href, label, { kind = 'gold', iconName, external = false } = {}) {
  const ext = external ? html` target="_blank" rel="noopener noreferrer"` : '';
  return html`<a class="btn btn--${kind}" href="${href}"${ext}>${iconName ? icon(iconName) : ''}<span>${label}</span></a>`;
}

/** WhatsApp chat link with an optional ready-written message. */
function whatsappUrl(number, text) {
  const base = `https://wa.me/${number}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/**
 * A responsive picture. Loads the small version on phones and the larger one on big screens.
 * Pictures below the first screen load only when the visitor scrolls near them.
 */
function picture(rel, alt, { root = '', sizes = '(max-width: 600px) 92vw, 480px', eager = false, cls = '' } = {}) {
  const img = image(rel);
  const srcset = img.srcset.split(', ').map((s) => root + s).join(', ');
  return html`<img class="${cls}" src="${root + img.src}" srcset="${srcset}" sizes="${sizes}"
    width="${img.width}" height="${img.height}" alt="${alt}" ${eager ? html`fetchpriority="high"` : html`loading="lazy"`} decoding="async">`;
}

/** A tappable picture that opens full size in the viewer (or as a plain image link without JavaScript). */
function zoomable(rel, alt, opts = {}) {
  const img = image(rel);
  return html`<a class="zoom" href="${(opts.root || '') + img.full}" data-zoom data-caption="${alt}">
    ${picture(rel, alt, opts)}<span class="zoom__hint">${icon('expand')}<span class="sr">Enlarge picture</span></span></a>`;
}

/**
 * The small "Latest announcement" link at the very top of the home banner, so phone visitors see
 * there is news before they scroll. The browser hides it by itself once the announcement's
 * "show until" date has passed (site.js), even if the site hasn't been rebuilt yet.
 */
function heroNotice(a, today, root = '') {
  if (!a) return '';
  const fresh = core.isNew(a, today);
  const newUntil = core.addDays(a.posted, core.LIMITS.newDays - 1);
  return html`<a class="hero__notice" href="${root}announcements.html#${a.id}" data-until="${a.showUntil || ''}" data-posted="${a.posted}">
    <span class="hero__notice-tag">${icon('megaphone')}<span${fresh ? html` data-new-until="${newUntil}" data-old-text="Latest"` : ''}>${fresh ? 'New' : 'Latest'}</span></span><span class="hero__notice-text">${a.title}</span>${icon('arrow')}</a>`;
}

/** Bible verse block. */
function scripture(text, ref, cls = '') {
  return html`<figure class="verse ${cls}"><blockquote><p>${text}</p></blockquote><figcaption>${ref}</figcaption></figure>`;
}

/**
 * The church logo. WebP for modern phones (small and sharp), PNG for older browsers.
 * `sizes` says how wide it shows, so each screen downloads only what it needs.
 */
function logo(root, { sizes = '84px', alt = '', cls = '', eager = false } = {}) {
  const webp = [160, 320, 480].map((w) => `${root}assets/logo-${w}.webp ${w}w`).join(', ');
  const png = [160, 320].map((w) => `${root}assets/logo-${w}.png ${w}w`).join(', ');
  return html`<picture class="${cls}"><source type="image/webp" srcset="${webp}" sizes="${sizes}">
    <img src="${root}assets/logo-320.png" srcset="${png}" sizes="${sizes}" width="320" height="287" alt="${alt}" ${eager ? '' : html`loading="lazy"`} decoding="async"></picture>`;
}

/** Big calendar-style date used on event cards. */
function dateBadge(ev) {
  if (!ev.start) return html`<div class="datebadge datebadge--tbc" aria-hidden="true"><span>Date</span><b>TBC</b></div>`;
  const a = parts(ev.start);
  return html`<div class="datebadge" aria-hidden="true"><span>${a.short}</span><b>${a.day}</b><span>${a.year}</span></div>`;
}

/**
 * Event card. data-end lets the browser move it to "Past" by itself once the date has passed,
 * even if the site hasn't been rebuilt.
 */
function eventCard(ev, root) {
  return html`<article class="event" data-end="${ev.end || ''}" id="${ev.slug}">
    <div class="event__flyer">${zoomable(ev.flyer, `${ev.title} flyer`, { root, sizes: '(max-width: 600px) 92vw, 380px' })}</div>
    <div class="event__body">
      ${dateBadge(ev)}
      <h3>${ev.title}</h3>
      ${ev.theme ? html`<p class="event__theme">${ev.theme}</p>` : ''}
      <p class="event__when">${icon('calendar')}<span>${formatRange(ev.start, ev.end !== ev.start ? ev.end : undefined)}</span></p>
      ${ev.times.length ? html`<ul class="event__times">${ev.times.map((t) => html`<li>${icon('clock')}<span>${t}</span></li>`)}</ul>` : ''}
      <p>${ev.summary}</p>
      ${ev.scripture ? html`<p class="event__verse">${ev.scripture}</p>` : ''}
    </div>
  </article>`;
}

/**
 * Heading block for a section. `eyebrow` (optional) is a short Yoruba word shown above the title
 * with the knot, e.g. { yo: 'Àdúrà', en: 'Prayer' }.
 */
function sectionHead(title, intro, id, eyebrow) {
  return html`<header class="section-head">${eyebrow ? eyebrowTag(eyebrow) : ''}<h2 ${id ? html`id="${id}"` : ''}>${title}</h2>${intro ? html`<p>${intro}</p>` : ''}</header>`;
}

/** Knot + Yoruba word + English word, above a title. */
function eyebrowTag({ yo, en }) {
  return html`<p class="eyebrow">${knot('knot knot--sm')}<span class="eyebrow__yo" lang="yo">${yo}</span><span class="eyebrow__en">${en}</span></p>`;
}

/** Gold line with the knot in the middle, between sections. */
function ornament(extra = '') {
  return html`<div class="ornament ${extra}" aria-hidden="true"><span></span>${knot()}<span></span></div>`;
}

module.exports = { knot, KNOT_DEFS, beads, glory, eyebrowTag, ornament, logo, hero, heroNotice, weave, button, whatsappUrl, picture, zoomable, scripture, eventCard, sectionHead, dateBadge };
