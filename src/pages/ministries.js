/** Ministries page: every ministry on one page, with jump links. */

const { html } = require('../lib/html');
const { icon } = require('../icons');
const { hero, button, whatsappUrl } = require('../components');

module.exports = function ministries({ settings: s, ministries: list }) {
  return html`
  ${hero({ name: 'ministries', title: 'Our ministries', lead: 'Many gifts, one body. Every member has a place to grow and serve.' })}

  <nav class="jump band band--white" aria-label="Ministries on this page">
    ${list.map((m) => html`<a href="#${m.id}">${m.name.replace(/ Ministry$/, '')}</a>`)}
  </nav>

  <div class="ministries">
    ${list.map((m, i) => html`
    <section class="band ministry ministry--${i % 2 ? 'b' : 'a'}" id="${m.id}" aria-labelledby="${m.id}-title" data-reveal>
      <div class="wrap ministry__grid">
        <div class="ministry__badge badge--${m.id}">${icon(m.icon)}</div>
        <div class="ministry__text">
          <h2 id="${m.id}-title">${m.name}</h2>
          <p>${m.about}</p>
          ${m.points ? html`<ul class="ticks">${m.points.map((p) => html`<li>${p}</li>`)}</ul>` : ''}
          ${m.scripture ? html`<p class="ministry__ref">${icon('book')}${m.scripture}</p>` : ''}
        </div>
      </div>
    </section>`)}
  </div>

  <section class="band band--gold" aria-labelledby="join-title">
    <div class="wrap partner__grid">
      <div><h2 id="join-title">Want to serve in a ministry?</h2><p>Send us a message and tell us where you would like to serve.</p></div>
      ${button(whatsappUrl(s.contact.whatsapp, 'Hello, I would like to join a ministry at Goshen Bible Life.'), 'Message us on WhatsApp', { kind: 'indigo', iconName: 'whatsapp', external: true })}
    </div>
  </section>`;
};
