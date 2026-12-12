/** Contact page, plus the small privacy and not-found pages. */

const { html } = require('../lib/html');
const { icon } = require('../icons');
const { hero, button, whatsappUrl } = require('../components');

function contact({ settings: s, programmes: p }) {
  const wa = whatsappUrl(s.contact.whatsapp, 'Hello Goshen Bible Life, I would like to know more about the church.');
  const sunday = p.weekly.find((w) => w.day === 'Sunday');
  const zoom = p.weekly.find((w) => /zoom/i.test(w.where));
  return html`
  ${hero({ name: 'contact', title: 'Come and be blessed', lead: 'We would love to welcome you. Find us, call us or send a message.' })}

  <section class="band band--white" id="visit" aria-labelledby="visit-title">
    <div class="wrap contact__grid">
      <div class="contact__card contact__card--visit">
        <h2 id="visit-title">Plan your visit</h2>
        <address class="visit__address">${icon('pin')}<span>${s.address.lines.map((l) => html`${l}<br>`)}</span></address>
        ${sunday ? html`<p class="contact__when">${icon('clock')}<span><strong>${sunday.name}</strong><br>Every Sunday, ${sunday.time}</span></p>` : ''}
        ${button(s.address.mapsUrl, 'Open in Google Maps', { iconName: 'pin', external: true })}
      </div>
      <div class="contact__card">
        <h2>Talk to us</h2>
        <ul class="contact__list">
          <li><a href="tel:${s.contact.phoneIntl}">${icon('phone')}<span><strong>${s.contact.phone}</strong>Church line</span></a></li>
          <li><a href="tel:${s.contact.phone2Intl}">${icon('phone')}<span><strong>${s.contact.phone2}</strong>Church line</span></a></li>
          <li><a href="${wa}" target="_blank" rel="noopener noreferrer">${icon('whatsapp')}<span><strong>WhatsApp</strong>Chat with us</span></a></li>
          <li><a href="mailto:${s.contact.email}">${icon('mail')}<span><strong>${s.contact.email}</strong>Email</span></a></li>
          ${s.social?.facebook ? html`<li><a href="${s.social.facebook}" target="_blank" rel="noopener noreferrer">${icon('facebook')}<span><strong>Facebook</strong>Goshen Bible Life Int'l Gospel Ministry</span></a></li>` : ''}
        </ul>
      </div>
    </div>
  </section>

  ${zoom ? html`<section class="band band--indigo adire" aria-labelledby="zoom-title" data-reveal>
    <div class="wrap partner__grid">
      <div><h2 id="zoom-title">Join our ${zoom.day} ${zoom.name} online</h2>
        <p>Every ${zoom.day} at ${zoom.time} Nigerian time${zoom.ukTime ? ` (${zoom.ukTime})` : ''}, on Zoom. Message us and we will send you the link.</p></div>
      ${button(whatsappUrl(s.contact.whatsapp, `Hello, please send me the Zoom link for ${zoom.day} ${zoom.name}.`), 'Get the Zoom link', { kind: 'gold', iconName: 'whatsapp', external: true })}
    </div>
  </section>` : ''}

  <section class="band band--sun" aria-labelledby="pray-title" data-reveal>
    <div class="wrap partner__grid">
      <div><h2 id="pray-title">Need prayer?</h2><p>Send your prayer request and our prayer team will stand with you.</p></div>
      ${button('word-and-prayer.html#prayer-request', 'Send a prayer request', { kind: 'indigo', iconName: 'flame' })}
    </div>
  </section>`;
}

function privacy({ settings: s }) {
  return html`
  ${hero({ name: 'contact', size: 'hero--short', title: 'Privacy', lead: 'How this website treats your information.' })}
  <section class="band band--white"><div class="wrap reading prose">
    <p>This website does not use cookies, advertising or tracking, and it does not collect or store any personal information.</p>
    <h2>Prayer requests and messages</h2>
    <p>When you send a prayer request or message, it goes directly from your phone to the church through WhatsApp or email. It is read only by authorised members of the ministry, is treated in confidence, and is never published without your permission.</p>
    <h2>Your rights</h2>
    <p>We follow the Nigeria Data Protection Act 2023 and, for visitors in the United Kingdom, UK data protection law. To ask what information the church holds about you, or to have it deleted, contact us at <a href="mailto:${s.contact.email}">${s.contact.email}</a> or on ${s.contact.phone}.</p>
    <h2>Other websites</h2>
    <p>Links to WhatsApp, Google Maps, Facebook and Zoom take you to those services, which have their own privacy policies.</p>
  </div></section>`;
}

function notFound() {
  return html`
  ${hero({ name: 'about', size: 'hero--short', root: '', title: 'Page not found', lead: 'The page you were looking for has moved or no longer exists.' })}
  <section class="band band--white"><div class="wrap reading">
    <p>${button('index.html', 'Go to the home page', { iconName: 'arrow' })}</p>
  </div></section>`;
}

module.exports = { contact, privacy, notFound };
