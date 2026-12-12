/** Give page: partnership message and bank details. */

const { html } = require('../lib/html');
const { icon } = require('../icons');
const { hero, button, whatsappUrl, zoomable, scripture } = require('../components');

const SUPPORTS = [
  ['outreach', 'Evangelism and outreach', 'Crusades, community evangelism and taking the Gospel to hard-to-reach places.'],
  ['men', 'Missionaries and pastors', 'Welfare, housing, transport and daily needs of those serving in difficult places.'],
  ['book', 'Bibles and resources', 'Bibles, teaching materials and tools for effective ministry.'],
  ['welfare', 'Widows and welfare', 'Practical support for widows, elderly people and families in need.'],
  ['youth', 'Youth empowerment', 'Mentoring, education and leadership training for young people.'],
  ['cross', 'Church development', 'Building up the house of God in Osogbo.'],
];

module.exports = function give({ settings: s }) {
  const g = s.giving;
  return html`
  ${hero({ name: 'give', title: 'Partner with us', lead: 'Together, we can reach the unreached. No gift is too small.' })}

  <section class="band band--white" aria-labelledby="bank-title">
    <div class="wrap give__grid">
      <div>
        <h2 id="bank-title">Give by bank transfer</h2>
        <p>We warmly invite individuals, families and organisations who share our vision to partner with us in advancing the Gospel of Jesus Christ and supporting our community work.</p>
        ${scripture('God loveth a cheerful giver.', '2 Corinthians 9:7 (KJV)')}
      </div>
      <div class="bank" aria-label="Church bank account">
        <div class="bank__row"><span>Account name</span><strong>${g.accountName}</strong></div>
        <div class="bank__row"><span>Bank</span><strong>${g.bank}</strong></div>
        <div class="bank__row bank__row--num"><span>Account number</span><strong data-copy-source>${g.accountNumber}</strong></div>
        <button class="btn btn--gold" type="button" data-copy="${g.accountNumber}">${icon('copy')}<span>Copy account number</span></button>
        <p class="bank__safe">${icon('heart')}<span>Only give to this account${s.registration ? `, in the name of our registered ministry (CAC no. ${s.registration.number})` : ''}. The church will never ask you to send money to a personal account, or ask for your card details or PIN by phone.</span></p>
      </div>
    </div>
  </section>

  <section class="band band--sun" aria-labelledby="supports-title" data-reveal>
    <div class="wrap">
      <header class="section-head"><h2 id="supports-title">What your partnership makes possible</h2></header>
      <ul class="supports">${SUPPORTS.map(([ic, t, d]) => html`<li>${icon(ic)}<strong>${t}</strong><span>${d}</span></li>`)}</ul>
    </div>
  </section>

  <section class="band band--indigo adire" aria-labelledby="abroad-title" data-reveal>
    <div class="wrap give__grid">
      <div>
        <h2 id="abroad-title">Giving from outside Nigeria?</h2>
        <p>Partners in the UK and around the world are welcome. Send us a message and we will share the best way to give from where you are.</p>
        ${button(whatsappUrl(s.contact.whatsapp, 'Hello, I would like to partner with Goshen Bible Life from outside Nigeria.'), 'Message us on WhatsApp', { kind: 'gold', iconName: 'whatsapp', external: true })}
      </div>
      <figure class="give__flyer">${zoomable('resources/partnership-invitation.png', 'Partnership invitation from Pastor Adams Alabi-Araoye', { sizes: '(max-width: 600px) 86vw, 400px' })}</figure>
    </div>
  </section>`;
};
