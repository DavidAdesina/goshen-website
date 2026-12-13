/**
 * Ministries page: every ministry on one page, with jump links, then Faith in Action (content/community.yml).
 * A ministry can have an optional leader card (`leader` in content/ministries.yml).
 */

const { html } = require('../lib/html');
const { paragraphs } = require('../lib/content');
const { icon } = require('../icons');
const { hero, button, whatsappUrl, picture, zoomable, scripture, knot, weave } = require('../components');

const FIA_ID = 'faith-in-action';

module.exports = function ministries({ settings: s, ministries: list, community: c }) {
  const root = '';
  const linkFrom = new Set(c?.linkFrom || []);
  return html`
  ${hero({ name: 'ministries', title: 'Our ministries', lead: 'Many gifts, one body. Every member has a place to grow and serve.' })}

  <nav class="jump band band--white" aria-label="Ministries on this page">
    ${list.map((m) => html`<a href="#${m.id}">${m.name.replace(/ Ministry$/, '')}</a>`)}
    ${c ? html`<a class="jump__feature" href="#${FIA_ID}">${c.title}</a>` : ''}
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
          ${c && linkFrom.has(m.id) ? html`<p><a class="ministry__more" href="#${FIA_ID}"><span>${c.linkText || `See ${c.title}`}</span>${icon('arrow')}</a></p>` : ''}
          ${m.leader ? leaderCard(m.leader, root) : ''}
        </div>
      </div>
    </section>`)}
  </div>

  ${c ? faithInAction(c, root) : ''}

  <section class="band band--gold" aria-labelledby="join-title">
    <div class="wrap partner__grid">
      <div><h2 id="join-title">Want to serve in a ministry?</h2><p>Send us a message and tell us where you would like to serve.</p></div>
      ${button(whatsappUrl(s.contact.whatsapp, 'Hello, I would like to join a ministry at Goshen Bible Life.'), 'Message us on WhatsApp', { kind: 'indigo', iconName: 'whatsapp', external: true })}
    </div>
  </section>`;
};

/**
 * The person who leads a ministry (optional `leader` in ministries.yml).
 * A short card is always shown; the fuller story folds away behind a native <details>
 * button, so phones stay short and it works without JavaScript.
 */
function leaderCard(l, root) {
  const s = l.service;
  const hasStory = l.story?.length || l.saying || l.scripture;
  return html`
  <div class="leader">
    ${l.photo ? html`<figure class="leader__photo">${picture(l.photo, l.alt, { root, sizes: '(max-width: 600px) 86vw, 340px' })}</figure>` : ''}
    <div class="leader__body">
      <p class="leader__label">Led by</p>
      <h3 class="leader__name">${l.name}</h3>
      <p class="leader__role">${l.role}</p>
      <p>${l.intro}</p>
      ${s ? html`<p class="leader__meets">${icon('clock')}<span><strong>${s.name}:</strong> every ${s.day}, ${s.time}${s.where ? html`. ${s.where}` : ''}.</span></p>` : ''}
    </div>
    ${hasStory ? html`
    <details class="leader__story">
      <summary><span>${l.storyLabel || 'Read more'}</span></summary>
      <div class="leader__more">
        ${(l.story || []).map((part) => html`<h4>${part.heading}</h4><p>${part.text}</p>`)}
        ${l.saying ? html`<p class="leader__saying">${l.saying}</p>` : ''}
        ${l.scripture ? scripture(l.scripture.text, l.scripture.ref) : ''}
      </div>
    </details>` : ''}
  </div>`;
}

/**
 * Faith in Action: the Pastor's youth and community initiative.
 * Four bands: introduction, festival photos, three focus cards, then aims with the scripture.
 */
function faithInAction(c, root) {
  const f = c.festival;
  const b = c.beyond;
  return html`
  <section class="fia" id="${FIA_ID}" aria-labelledby="fia-title">
    ${weave()}
    <div class="band band--indigo adire">
      <div class="wrap fia__head">
        <div class="fia__intro">
          <p class="eyebrow eyebrow--plain">${knot('knot knot--sm')}<span class="eyebrow__en">${c.label}</span></p>
          <h2 id="fia-title">${c.title}</h2>
          <p class="fia__lead">${c.lead}</p>
          ${paragraphs(c.intro).map((p) => html`<p>${p}</p>`)}
        </div>
        ${c.highlight ? html`<p class="fia__stat"><b class="foil">${c.highlight.number}</b><span>${c.highlight.text}</span></p>` : ''}
      </div>
    </div>

    ${f ? html`
    <div class="band band--sun" data-reveal>
      <div class="wrap">
        <header class="section-head fia__festival">
          <h3>${f.title}</h3>
          ${paragraphs(f.body).map((p) => html`<p>${p}</p>`)}
        </header>
        ${(f.groups || []).map((g) => html`
        <figure class="fia__group">
          <figcaption><strong>${g.title}</strong>${g.caption ? html`<span>${g.caption}</span>` : ''}</figcaption>
          <ul class="fia__photos">${(g.photos || []).map((p, i, all) => html`<li>${zoomable(p.image, p.alt, { root, sizes: `(max-width: 600px) ${i === 0 && all.length % 2 ? 92 : 46}vw, 280px` })}</li>`)}</ul>
        </figure>`)}
        <p class="fia__tap">${icon('expand')}<span>Tap a picture to enlarge it.</span></p>
      </div>
    </div>` : ''}

    ${c.focus?.length ? html`
    <div class="band band--white" data-reveal>
      <div class="wrap">
        <ul class="fia__focus">${c.focus.map((x) => html`
          <li class="fia__card"><span class="fia__icon">${icon(x.icon || 'heart')}</span><h3>${x.title}</h3><p>${x.text}</p></li>`)}
        </ul>
      </div>
    </div>` : ''}

    <div class="band band--cloud" data-reveal>
      <div class="wrap split fia__beyond">
        ${b ? html`<div>
          <h3>${b.title}</h3>
          ${paragraphs(b.body).map((p) => html`<p>${p}</p>`)}
          ${b.aims?.length ? html`${b.aimsIntro ? html`<p class="fia__aims-intro">${b.aimsIntro}</p>` : ''}<ul class="ticks">${b.aims.map((a) => html`<li>${a}</li>`)}</ul>` : ''}
        </div>` : ''}
        <aside class="callout fia__callout">
          ${c.scripture ? scripture(c.scripture.text, c.scripture.ref) : ''}
          ${c.closing ? html`<p>${c.closing}</p>` : ''}
          ${c.mission ? html`<p class="callout__big">${c.mission}</p>` : ''}
        </aside>
      </div>
    </div>
  </section>`;
}
