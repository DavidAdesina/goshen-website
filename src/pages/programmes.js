/** Programmes page: weekly timetable, upcoming events, past events and gallery. */

const { html } = require('../lib/html');
const { icon } = require('../icons');
const { hero, eventCard, sectionHead, zoomable } = require('../components');

module.exports = function programmes({ programmes: p, upcoming, past, gallery }) {
  const root = '';
  return html`
  ${hero({ name: 'programmes', title: 'Programmes and events', lead: 'The rhythm of our week, and the special gatherings where God has met with us.' })}

  <section class="band band--white" aria-labelledby="weekly-title">
    <div class="wrap">
      ${sectionHead('Every week', 'All times are Nigerian time (WAT).', 'weekly-title')}
      <ol class="schedule">
        ${p.weekly.map((w) => html`<li>
          <span class="schedule__day">${w.day}</span>
          <span class="schedule__time">${w.time}</span>
          <div class="schedule__info"><strong>${w.name}</strong><span>${w.about}</span><span class="schedule__where">${w.where}${w.ukTime ? html` UK: ${w.ukTime}.` : ''}</span></div>
        </li>`)}
        ${p.monthly.map((m) => html`<li>
          <span class="schedule__day">${m.when}</span><span class="schedule__time">Monthly</span>
          <div class="schedule__info"><strong>${m.name}</strong><span>${m.about}</span></div>
        </li>`)}
      </ol>
    </div>
  </section>

  <section class="band band--sun" aria-labelledby="upcoming-title" data-reveal>
    <div class="wrap">
      ${sectionHead('Coming up', 'Special programmes ahead. Bring someone and be blessed.', 'upcoming-title')}
      <div class="events" data-upcoming>${upcoming.map((e) => eventCard(e, root))}</div>
      <p class="empty" data-empty ${upcoming.length ? html`hidden` : ''}>${icon('calendar')}<span>New programmes will be announced soon. Join us at any of our weekly services in the meantime.</span></p>
    </div>
  </section>

  <section class="band band--white" aria-labelledby="past-title" data-reveal>
    <div class="wrap">
      ${sectionHead('Past programmes', 'A look back at what God has done among us.', 'past-title')}
      <div class="events events--grid" data-past>${past.map((e) => eventCard(e, root))}</div>
    </div>
  </section>

  <section class="band band--indigo adire" aria-labelledby="gallery-title" data-reveal>
    <div class="wrap">
      ${sectionHead('Gallery', 'Moments, greetings and celebrations from the Goshen family. Tap a picture to enlarge it.', 'gallery-title')}
      <ul class="gallery">${gallery.map((g) => html`<li class="focus-${['left', 'right', 'top'].includes(g.focus) ? g.focus : 'centre'}"><figure>${zoomable(g.image, g.caption, { root, sizes: '(max-width: 600px) 46vw, 280px' })}<figcaption>${g.caption}</figcaption></figure></li>`)}</ul>
    </div>
  </section>`;
};
