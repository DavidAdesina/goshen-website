/** Word & Prayer: the library page, plus one page per prayer set or message. */

const { html, raw } = require('../lib/html');
const { icon } = require('../icons');
const { hero, button, whatsappUrl, scripture, zoomable } = require('../components');
const { paragraphs } = require('../lib/content');
const { parts } = require('../lib/dates');

const monthYear = (d) => { const p = parts(d); return `${p.month} ${p.year}`; };

/** The prayer request box. Without JavaScript it is still a working link to WhatsApp. */
function prayerRequest(s) {
  const plain = whatsappUrl(s.contact.whatsapp, 'Prayer request: ');
  return html`
  <section class="band band--sun" id="prayer-request" aria-labelledby="request-title">
    <div class="wrap request">
      <div class="request__intro">
        <h2 id="request-title">Let us pray with you</h2>
        <p>Are you trusting God for a breakthrough, healing, restoration, a marriage, a job or direction? Share your request and our prayer team will stand with you.</p>
        ${scripture('The effectual fervent prayer of a righteous man availeth much.', 'James 5:16 (KJV)')}
      </div>
      <form class="request__form" data-prayer-form data-number="${s.contact.whatsapp}" novalidate>
        <label for="pr-name">Your name <span class="optional">(optional)</span></label>
        <input id="pr-name" name="name" type="text" autocomplete="given-name" maxlength="80">
        <label for="pr-request">Your prayer request</label>
        <textarea id="pr-request" name="request" rows="5" maxlength="1500" required aria-describedby="pr-help pr-error"></textarea>
        <p class="help" id="pr-help">Your request goes straight to the church's WhatsApp. Nothing is stored on this website.</p>
        <fieldset>
          <legend>May the pastor contact you?</legend>
          <label class="choice"><input type="radio" name="contact" value="Yes, please contact me" checked><span>Yes, please</span></label>
          <label class="choice"><input type="radio" name="contact" value="No, just pray for me"><span>No, just pray for me</span></label>
        </fieldset>
        <p class="error" id="pr-error" role="alert" hidden>Please write your prayer request first.</p>
        <a class="btn btn--whatsapp" href="${plain}" target="_blank" rel="noopener noreferrer" data-prayer-send>${icon('whatsapp')}<span>Send on WhatsApp</span></a>
        <p class="help">Prefer email? Write to <a href="mailto:${s.contact.email}?subject=Prayer%20request">${s.contact.email}</a>.</p>
      </form>
    </div>
  </section>`;
}

function libraryPage({ settings: s, library }) {
  return html`
  ${hero({ name: 'word', fx: 'embers', title: 'Word and prayer', lead: 'At Goshen, prayer is not merely a church activity; it is a way of life.' })}

  <section class="band band--night" aria-labelledby="library-title">
    <div class="wrap">
      <header class="section-head"><h2 id="library-title">Prayer points and messages</h2>
        <p>Open a set, pray through it, and share it with your family and friends on WhatsApp.</p></header>
      <div class="cards cards--list">
        ${library.map((item) => html`<a class="card card--prayer card--row" href="word/${item.slug}.html">
          <span class="card__tag">${item.kind === 'prayer' ? html`${icon('flame')}${item.points.length} prayer points` : html`${icon('book')}Message and ${item.prayerPoints.length} prayer points`}</span>
          <strong>${item.title}</strong><span>${item.summary}</span>
          <span class="card__meta">${monthYear(item.date)}<span class="card__go">Open ${icon('arrow')}</span></span></a>`)}
      </div>
    </div>
  </section>
  ${prayerRequest(s)}`;
}

/** Share bar: WhatsApp and copy link. JavaScript swaps in the page's real address. */
function shareBar(s, item) {
  const url = s.siteUrl ? `${s.siteUrl.replace(/\/$/, '')}/word/${item.slug}.html` : '';
  const text = `${item.title}, from ${s.shortName}. ${url}`.trim();
  return html`<div class="share" data-share data-title="${item.title}, from ${s.shortName}.">
    <a class="btn btn--whatsapp" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer" data-share-wa>${icon('whatsapp')}<span>Share on WhatsApp</span></a>
    <button class="btn btn--ghost" type="button" data-copy-url>${icon('copy')}<span>Copy link</span></button>
  </div>`;
}

function prevNext(library, item) {
  const i = library.findIndex((x) => x.slug === item.slug);
  const older = library[i + 1];
  const newer = library[i - 1];
  return html`<nav class="prevnext band band--white" aria-label="More prayer points">
    <div class="wrap prevnext__grid">
      ${newer ? html`<a href="${newer.slug}.html"><span>Newer</span><strong>${newer.title}</strong></a>` : html`<span></span>`}
      <a class="prevnext__all" href="../word-and-prayer.html">All prayer points</a>
      ${older ? html`<a href="${older.slug}.html" class="prevnext__older"><span>Older</span><strong>${older.title}</strong></a>` : html`<span></span>`}
    </div></nav>`;
}

function prayerPage({ settings: s, library }, item) {
  return html`
  ${hero({ name: 'word', fx: 'embers', root: '../', size: 'hero--short', title: item.title, lead: item.summary })}
  <article class="band band--white">
    <div class="wrap reading">
      ${shareBar(s, item)}
      <div class="verses">${item.scriptures.map((v) => scripture(v.text, `${v.ref} (KJV)`, 'verse--card'))}</div>
      <h2>Prayer points</h2>
      <ol class="points">${item.points.map((p) => html`<li><span>${p}</span></li>`)}</ol>
      ${item.declaration ? html`<section class="declaration" aria-labelledby="decl-title">
        <h2 id="decl-title">Prophetic declaration</h2>${paragraphs(item.declaration).map((p) => html`<p>${p}</p>`)}</section>` : ''}
      ${shareBar(s, item)}
    </div>
  </article>
  ${prevNext(library, item)}`;
}

function sermonPage({ settings: s, library }, item) {
  return html`
  ${hero({ name: 'word', fx: 'embers', root: '../', size: 'hero--short', title: item.title, lead: item.summary })}
  <article class="band band--white">
    <div class="wrap reading">
      ${shareBar(s, item)}
      ${item.keyText ? scripture(item.keyText.text, `Key text: ${item.keyText.ref}`, 'verse--card verse--key') : ''}
      <div class="prose">${raw(item.bodyHtml || '')}</div>
      ${item.prayerPoints.length ? html`<h2>Prayer points</h2><ol class="points">${item.prayerPoints.map((p) => html`<li><span>${p}</span></li>`)}</ol>` : ''}
      ${item.image ? html`<figure class="sermon-flyer">${zoomable(item.image, `${item.title}: sermon notes`, { root: '../', sizes: '(max-width: 600px) 92vw, 640px' })}<figcaption>The full sermon notes. Tap to enlarge.</figcaption></figure>` : ''}
      ${shareBar(s, item)}
    </div>
  </article>
  ${prevNext(library, item)}`;
}

module.exports = { libraryPage, prayerPage, sermonPage, prayerRequest };
