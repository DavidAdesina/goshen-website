/** About page: story, vision, mission, values, beliefs, founder and welcome. */

const { html } = require('../lib/html');
const { paragraphs } = require('../lib/content');
const { hero, picture, zoomable, scripture, sectionHead, button } = require('../components');

module.exports = function about({ settings: s, about: a }) {
  const root = '';
  return html`
  ${hero({ name: 'about', root, title: 'Our story', lead: a.history.nameMeaning })}

  <nav class="jump band band--white" aria-label="On this page">
    <a href="#focus">Our focus</a><a href="#story">How we began</a><a href="#vision">Vision and mission</a>
    <a href="#values">Core values</a><a href="#beliefs">What we believe</a><a href="#founder">Our founder</a><a href="#registered">Registered ministry</a><a href="#welcome">Welcome</a>
  </nav>

  <section class="band band--white" id="focus" aria-labelledby="focus-title">
    <div class="wrap split">
      <div>
        <h2 id="focus-title">Our church focus</h2>
        ${paragraphs(a.focus.body).map((p) => html`<p>${p}</p>`)}
      </div>
      <aside class="callout">
        <p class="callout__big">${a.focus.highlight}</p>
        ${scripture(a.focus.scripture.text, a.focus.scripture.ref)}
      </aside>
    </div>
  </section>

  <section class="band band--sun" id="story" aria-labelledby="story-title" data-reveal>
    <div class="wrap split split--wide">
      <div>
        <h2 id="story-title">How Goshen began</h2>
        ${paragraphs(a.history.body).map((p) => html`<p>${p}</p>`)}
      </div>
      <div class="stack-verses">
        ${a.history.scriptures.map((v) => scripture(v.text, v.ref, 'verse--card'))}
      </div>
    </div>
  </section>

  <section class="band band--indigo adire" id="vision" aria-labelledby="vision-title" data-reveal>
    <div class="wrap">
      <h2 id="vision-title" class="sr">Vision and mission</h2>
      <p class="vision"><span>Our vision</span>${a.vision}</p>
      <h3 class="mission-title">Our mission is to</h3>
      <ol class="mission">${a.mission.map((m) => html`<li>${m}</li>`)}</ol>
    </div>
  </section>

  <section class="band band--white" id="values" aria-labelledby="values-title" data-reveal>
    <div class="wrap">
      ${sectionHead('Our core values', 'Ten values, each rooted in Scripture.', 'values-title')}
      <ul class="values">${a.values.map((v) => html`<li><strong>${v.name}</strong><span>${v.ref}</span></li>`)}</ul>
    </div>
  </section>

  <section class="band band--cloud" id="beliefs" aria-labelledby="beliefs-title" data-reveal>
    <div class="wrap">
      ${sectionHead('What we believe', 'Our statement of faith.', 'beliefs-title', { yo: 'Ìgbàgbọ́ wa', en: 'Our faith' })}
      <dl class="beliefs">${a.beliefs.map((b) => html`<div><dt>${b.name}</dt><dd>${b.text}</dd></div>`)}</dl>
    </div>
  </section>

  <section class="band band--white" id="founder" aria-labelledby="founder-title" data-reveal>
    <div class="wrap founder">
      <figure class="founder__photo">${picture(a.founder.photo, s.pastor.name, { root, sizes: '(max-width: 600px) 80vw, 400px' })}</figure>
      <div>
        <h2 id="founder-title">Meet our Founder and Senior Pastor</h2>
        <p class="founder__name">${s.pastor.name}</p>
        ${paragraphs(a.founder.body).map((p) => html`<p>${p}</p>`)}
      </div>
    </div>
  </section>

  ${s.registration ? html`
  <section class="band band--sun" id="registered" aria-labelledby="registered-title" data-reveal>
    <div class="wrap registered">
      <div>
        ${sectionHead('A registered ministry', `${s.name} is registered in Nigeria as a corporate body.`, 'registered-title')}
        <dl class="facts">
          <div><dt>Registered with</dt><dd>${s.registration.body}</dd></div>
          <div><dt>Registered as</dt><dd>${s.registration.type}</dd></div>
          <div><dt>Registration number</dt><dd><strong>${s.registration.number}</strong></dd></div>
          <div><dt>Date registered</dt><dd>${s.registration.date}</dd></div>
        </dl>
        <p>Anyone can check this for free on the CAC's public register: search for our name or registration number.</p>
        ${button(s.registration.verifyUrl, 'Check on the CAC register', { kind: 'indigo', iconName: 'check', external: true })}
      </div>
      <figure class="registered__cert">
        ${zoomable(s.registration.certificate, `Certificate of Incorporation, registration number ${s.registration.number}`, { root, sizes: '(max-width: 600px) 86vw, 420px' })}
        <figcaption>Website copy of our Certificate of Incorporation. The tax number is left out on purpose.</figcaption>
      </figure>
    </div>
  </section>` : ''}

  <section class="band band--white" id="welcome" aria-labelledby="welcome-full" data-reveal>
    <div class="wrap letter">
      <h2 id="welcome-full">${a.welcome.title}</h2>
      ${paragraphs(a.welcome.body).map((p) => html`<p>${p}</p>`)}
      <p class="letter__sign"><strong>${s.pastor.name}</strong><br>${s.pastor.title}<br>${s.name}</p>
    </div>
  </section>`;
};
