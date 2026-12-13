/**
 * Announcements: the list page (announcements.html) and one page per announcement
 * (announcements/<id>.html, so a shared WhatsApp link shows that announcement and its photo).
 *
 * The HTML for each announcement comes from src/lib/announcements-core.js, the same code the
 * Pastor's editor uses for its preview, so what he previews is exactly what visitors see.
 */

const { html, raw } = require('../lib/html');
const { icon } = require('../icons');
const { hero, button } = require('../components');
const { image } = require('../lib/images');
const core = require('../lib/announcements-core');

const ICONS = { whatsapp: String(icon('whatsapp').value), copy: String(icon('copy').value), megaphone: String(icon('megaphone').value) };

/** Photo details in the form the shared code wants, with addresses relative to the page. */
function photosFor(a, root) {
  return a.photos.map((p) => {
    const img = image(p.file);
    return {
      src: root + img.src,
      srcset: img.srcset.split(', ').map((s) => root + s).join(', '),
      width: img.width,
      height: img.height,
      full: root + img.full,
      alt: p.alt || `${a.title}: photo${a.photos.length > 1 ? ` ${a.photos.indexOf(p) + 1} of ${a.photos.length}` : ''}`,
    };
  });
}

function pageUrl(s, a) {
  return s.siteUrl ? `${s.siteUrl.replace(/\/$/, '')}/announcements/${a.id}.html` : '';
}

/** One announcement in a list. root: '' for pages at the top level. */
function announcementCard(s, a, today, root = '', heading = 'h3') {
  return raw(core.renderAnnouncement({ ...a, photos: photosFor(a, root) }, {
    mode: 'list', today, heading, href: `${root}announcements/${a.id}.html`, shareUrl: pageUrl(s, a), icons: ICONS,
  }));
}

/** The short line on the home page. */
function homeItem(a, today) {
  const first = a.photos[0];
  const img = first ? image(first.file) : null;
  return raw(core.renderHomeItem(a, {
    today, href: `announcements.html#${a.id}`, icons: ICONS,
    thumb: img ? { src: img.src, srcset: img.srcset, width: img.width, height: img.height } : null,
  }));
}

function listPage({ settings: s, announcements: { current, finished }, today }) {
  return html`
  ${hero({ name: 'announcements', fx: 'motes', title: 'Announcements', lead: 'News and notices from Goshen Bible Life, posted by our Senior Pastor.' })}

  <section class="band band--cloud" aria-labelledby="current-title">
    <div class="wrap ann-wrap">
      <h2 id="current-title" class="sr">Current announcements</h2>
      <div class="anns" data-ann-current>${current.map((a) => announcementCard(s, a, today))}</div>
      <p class="empty" data-ann-empty ${current.length ? html`hidden` : ''}>${icon('megaphone')}<span>There are no announcements at the moment. See what's coming up on our <a href="programmes.html">programmes page</a>.</span></p>
    </div>
  </section>

  <section class="band band--white" aria-labelledby="earlier-title" data-ann-earlier-band ${finished.length ? '' : html`hidden`}>
    <div class="wrap ann-wrap">
      <h2 id="earlier-title">Earlier announcements</h2>
      <ul class="ann-earlier" data-ann-earlier>
        ${finished.map((a) => html`<li><a href="announcements/${a.id}.html"><strong>${a.title}</strong><span>${core.formatLong(a.posted)}</span></a></li>`)}
      </ul>
    </div>
  </section>`;
}

function onePage({ settings: s, announcements: { current }, today }, a) {
  const root = '../';
  const others = current.filter((x) => x.id !== a.id).slice(0, 3);
  return html`
  ${hero({ name: 'announcements', fx: 'motes', root, size: 'hero--short', title: a.title, lead: `Announcement, ${core.formatLong(a.posted)}` })}
  <section class="band band--white">
    <div class="wrap ann-wrap">
      ${raw(core.renderAnnouncement({ ...a, photos: photosFor(a, root) }, { mode: 'page', today, shareUrl: pageUrl(s, a), icons: ICONS }))}
      <p class="more">${button(`${root}announcements.html`, 'All announcements', { kind: 'ghost', iconName: 'arrow' })}</p>
    </div>
  </section>
  ${others.length ? html`
  <section class="band band--cloud" aria-labelledby="more-title">
    <div class="wrap ann-wrap">
      <h2 id="more-title">More announcements</h2>
      <ul class="ann-list">${others.map((x) => raw(core.renderHomeItem(x, {
        today, href: `${x.id}.html`, icons: ICONS,
        thumb: x.photos[0] ? (({ src, srcset, width, height }) => ({ src: root + src, srcset: srcset.split(', ').map((p) => root + p).join(', '), width, height }))(image(x.photos[0].file)) : null,
      })))}</ul>
    </div>
  </section>` : ''}`;
}

module.exports = { listPage, onePage, announcementCard, homeItem, photosFor, ICONS };
