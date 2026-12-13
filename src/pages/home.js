/** Home page. */

const { html } = require('../lib/html');
const { paragraphs } = require('../lib/content');
const { formatRange } = require('../lib/dates');
const { icon } = require('../icons');
const { hero, heroNotice, button, whatsappUrl, picture, zoomable, eventCard, sectionHead, weave, logo, glory, beads, eyebrowTag, ornament } = require('../components');
const { image } = require('../lib/images');
const { homeItem } = require('./announcements');
const core = require('../lib/announcements-core');

/**
 * Home banner, "photo" style: the worship photo on the right behind a slanted edge
 * trimmed with an aso-oke strip, the title on a royal blue and purple panel on the left.
 * Motion: the photo drifts slowly closer, a band of warm light passes over it now and then,
 * and specks of gold light float over the panel.
 */
function photoHero(s, actions, notice = '') {
  const img = image(s.homePhoto);
  const words = ['Goshen', 'Bible', 'Life'].map((w) => html`<span class="word">${w}</span> `);
  return html`
  <section class="hero hero--photo hero--tall">
    <div class="photo-hero__media">
      <img src="${img.src}" srcset="${img.srcset}" sizes="(max-width: 700px) 100vw, 62vw"
        width="${img.width}" height="${img.height}" alt="${s.homePhotoAlt || ''}" fetchpriority="high" decoding="async">
      <span class="photo-hero__sweep" aria-hidden="true"></span>
    </div>
    <div class="photo-hero__edge" aria-hidden="true"></div>
    <canvas class="hero__fx" data-fx="motes" aria-hidden="true"></canvas>
    <div class="hero__inner">
      ${notice}
      <div class="hero__crest">
        ${glory('glory--crest')}
        ${beads()}
        <div class="hero__badge">${logo('', { sizes: '(max-width: 960px) 108px, 144px', alt: `${s.name} logo`, eager: true })}</div>
      </div>
      <h1 class="hero__title">${words}</h1>
      <p class="hero__lead"><span class="hero__ministry">International Gospel Ministry · Osogbo</span>${s.strapline}.</p>
      <div class="hero__actions">${actions}</div>
    </div>
  </section>
  ${weave()}`;
}

const DAY_NUMBER = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

/**
 * Announcements on the home page: up to three, just under the banner, only while there are some.
 * The browser removes any whose "show until" date has passed (site.js), and the whole section
 * if none are left, even before the site is next rebuilt.
 */
function announcementsBand(current, today) {
  if (!current.length) return '';
  const shown = current.slice(0, core.LIMITS.homeItems);
  return html`
  <section class="band band--cloud ann-band" aria-labelledby="ann-title" data-ann-band>
    <div class="wrap">
      <div class="ann-band__head">
        <h2 id="ann-title">${icon('megaphone')}<span>Announcements</span></h2>
        <a class="link-more" href="announcements.html">${current.length > shown.length ? `See all ${current.length}` : 'See them all'} ${icon('arrow')}</a>
      </div>
      <ul class="ann-list" data-ann-list>${shown.map((a) => homeItem(a, today))}</ul>
    </div>
  </section>`;
}

module.exports = function home({ settings: s, about, programmes, ministries, upcoming, past, library, announcements, today }) {
  const root = '';
  const wa = whatsappUrl(s.contact.whatsapp, 'Hello Goshen Bible Life, I would like to worship with you this Sunday.');
  const feature = upcoming[0] || past[0];
  const welcome = paragraphs(about.welcome.body);
  const style = s.homeStyle || 'photo'; // switch in content/settings.yml
  const classic = style === 'classic';
  const current = announcements ? announcements.current : [];
  const notice = heroNotice(current[0], today, root);

  const join = button('programmes.html', 'Join us this Sunday', { iconName: 'calendar' });
  return html`
  ${style === 'photo' ? photoHero(s, [join, button(wa, 'WhatsApp us', { kind: 'whatsapp', iconName: 'whatsapp', external: true })], notice) : hero({
    name: classic ? 'home-classic' : 'home', fx: classic ? 'motes' : 'confetti', root, size: 'hero--tall',
    title: 'Goshen Bible Life',
    lead: `International Gospel Ministry, Osogbo. ${s.strapline}.`,
    notice,
    actions: [
      button('programmes.html', 'Join us this Sunday', { iconName: 'calendar' }),
      button(wa, 'WhatsApp us', { kind: classic ? 'light' : 'whatsapp', iconName: 'whatsapp', external: true }),
    ],
  })}
  ${announcementsBand(current, today)}

  <section class="band band--white times" aria-labelledby="times-title">
    <div class="wrap">
      <div class="times__head">
        <div>${eyebrowTag({ yo: 'Ìjọsìn', en: 'Worship' })}<h2 id="times-title">Worship with us</h2></div>
        <p class="next" data-next-service hidden></p>
      </div>
      <ol class="times__list">
        ${programmes.weekly.map((p) => html`<li class="time-card" data-day="${DAY_NUMBER[p.day]}" data-start="${p.start || ''}" data-name="${p.name}">
          <span class="time-card__day">${p.day}</span>
          <strong class="time-card__name">${p.name}</strong>
          <span class="time-card__time">${icon('clock')}${p.time}</span>
          <span class="time-card__where">${p.where}</span>
        </li>`)}
      </ol>
      <p class="note">All times are Nigerian time (WAT). ${programmes.monthly.map((m) => html`${m.name}: ${m.when.charAt(0).toLowerCase() + m.when.slice(1)}.`)}</p>
    </div>
  </section>

  <section class="band band--sun welcome" aria-labelledby="welcome-title" data-reveal>
    <div class="wrap welcome__grid">
      <figure class="welcome__photo">
        ${picture(about.founder.photo, s.pastor.name, { root, sizes: '(max-width: 600px) 80vw, 380px' })}
        <figcaption><strong>${s.pastor.name}</strong><span>${s.pastor.title}</span></figcaption>
      </figure>
      <div class="welcome__text">
        ${eyebrowTag({ yo: 'Ẹ káàbọ̀', en: 'Welcome' })}
        <h2 id="welcome-title">${about.welcome.title}</h2>
        ${welcome.slice(0, 3).map((p) => html`<p>${p}</p>`)}
        ${button('about.html#welcome', 'Read the full welcome', { kind: 'ghost', iconName: 'arrow' })}
      </div>
    </div>
  </section>

  ${s.yearTheme ? html`
  <section class="band band--indigo adire theme" aria-labelledby="theme-title" data-reveal>
    <div class="wrap theme__grid">
      <div class="theme__text">
        <p class="theme__label">Our word for the year</p>
        <p class="theme__year"><span>${s.yearTheme.year}</span></p>
        <h2 id="theme-title">${s.yearTheme.title}</h2>
        <p class="theme__refs">${s.yearTheme.scriptures.join(' · ')}</p>
      </div>
      <div class="theme__art">${zoomable(s.yearTheme.image, `Year ${s.yearTheme.year} theme: ${s.yearTheme.title}`, { root, sizes: '(max-width: 600px) 86vw, 420px' })}</div>
    </div>
  </section>` : ''}

  ${feature ? html`
  <section class="band band--white" aria-labelledby="feature-title" data-reveal>
    <div class="wrap">
      ${sectionHead(upcoming[0] ? 'Coming up at Goshen' : 'Our latest programme', upcoming[0] ? `${formatRange(feature.start, feature.end !== feature.start ? feature.end : undefined)}. Come with your family and friends.` : 'A look back at our most recent gathering.', 'feature-title')}
      <div class="feature">${eventCard(feature, root)}</div>
      <p class="more">${button('programmes.html', 'See all programmes', { kind: 'ghost', iconName: 'arrow' })}</p>
    </div>
  </section>` : ''}

  <section class="band band--night prayer-band" aria-labelledby="prayer-title" data-reveal>
    <div class="wrap">
      ${sectionHead('Pray with us', 'Prayer points and messages from our Senior Pastor. Open one, pray, and share it with your family on WhatsApp.', 'prayer-title', { yo: 'Àdúrà', en: 'Prayer' })}
      <div class="cards cards--3">
        ${library.slice(0, 3).map((item) => html`<a class="card card--prayer" href="word/${item.slug}.html">
          <span class="card__tag">${item.kind === 'prayer' ? html`${icon('flame')}${item.points.length} prayer points` : html`${icon('book')}Message`}</span>
          <strong>${item.title}</strong><span>${item.summary}</span><span class="card__go">Open ${icon('arrow')}</span></a>`)}
      </div>
      <p class="more">${button('word-and-prayer.html', 'All prayer points', { kind: 'light', iconName: 'arrow' })}</p>
    </div>
  </section>

  <section class="band band--white" aria-labelledby="ministries-title" data-reveal>
    <div class="wrap">
      ${sectionHead('There is a place for you', 'Nine ministries, one family. Find where you belong.', 'ministries-title')}
      <ul class="tiles">
        ${ministries.map((m) => html`<li><a class="tile tile--${m.id}" href="ministries.html#${m.id}">${icon(m.icon)}<span>${m.name.replace(/ Ministry$/, '')}</span></a></li>`)}
      </ul>
    </div>
  </section>

  <section class="band band--gold partner" aria-labelledby="partner-title" data-reveal>
    <div class="wrap partner__grid">
      <div>
        <h2 id="partner-title">Partner with us to reach the unreached</h2>
        <p>Your giving supports missionaries and pastors, Bibles and teaching materials, outreaches, our widows' programme and the youth of Osogbo.</p>
      </div>
      ${button('give.html', 'Ways to give', { kind: 'indigo', iconName: 'heart' })}
    </div>
  </section>

  ${ornament('ornament--band')}
  <section class="band band--white visit" aria-labelledby="visit-title" data-reveal>
    <div class="wrap visit__grid">
      <div>
        <h2 id="visit-title">Come and be blessed</h2>
        <address class="visit__address">${icon('pin')}<span>${s.address.lines.map((l) => html`${l}<br>`)}</span></address>
      </div>
      <div class="visit__actions">
        ${button(s.address.mapsUrl, 'Get directions', { iconName: 'pin', external: true })}
        ${button(`tel:${s.contact.phoneIntl}`, `Call ${s.contact.phone}`, { kind: 'ghost', iconName: 'phone' })}
      </div>
    </div>
  </section>`;
};
