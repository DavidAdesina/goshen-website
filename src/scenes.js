/**
 * The illustrated scene at the top of each page.
 *
 * Each scene is a hand-drawn SVG. Its moving parts carry CSS classes
 * (see assets/css/scenes.css), so the drawing and the motion stay separate.
 * Everything here is decorative and hidden from screen readers.
 *
 *   home        bright morning over the hills of Osogbo: bunting, clouds, a church on the hill, doves
 *   home-classic  the earlier dusk version of the home scene (switch with homeStyle in settings.yml)
 *   about       the land of Goshen: a green valley with a river catching the light
 *   ministries  an adire cloth: indigo rings that turn, nine lights for nine ministries
 *   programmes  aso-oke strips weaving in, the rhythm of the week
 *   word        a night vigil: stars and rising fire
 *   give        the palm tree that flourishes (Psalm 92:12)
 *   contact     a pin dropping onto an adire map
 */

const { raw } = require('./lib/html');

const view = (align = 'xMaxYMax') => `viewBox="0 0 1440 640" preserveAspectRatio="${align} slice" aria-hidden="true" focusable="false"`;
const VIEW = view();

// Small repeated shapes
const PALM = `<g id="palm">
  <path d="M0 0c4-60 2-120-6-170" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round"/>
  <g class="palm-crown" fill="currentColor" transform="translate(-6 -170)">
    <path d="M0 0c-30-20-70-18-96 6 30-8 62-6 96-6z"/><path d="M0 0c30-24 74-22 100 2-32-6-66-4-100-2z"/>
    <path d="M0 0c-16-34-50-54-84-52 30 10 56 28 84 52z"/><path d="M0 0c18-36 54-52 86-46-32 8-60 24-86 46z"/>
    <path d="M0 0c-4-36 6-62 26-80-10 26-18 52-26 80z"/>
  </g></g>`;
const DOVE = `<g id="dove" stroke="#16258c" stroke-width="2" stroke-linejoin="round">
  <path d="M2 12L-18 4l5 9-7 9z" fill="currentColor"/>
  <path d="M0 12c14-10 34-12 50-6 5-5 11-6 17-4l9 3-9 3c-4 9-12 15-24 17C26 29 10 25 0 12z" fill="currentColor"/>
  <path d="M22 8c3-22 18-40 42-48-8 15-12 31-14 48z" fill="currentColor" class="dove-wing"/></g>`;

const rays = (n, len) => Array.from({ length: n }, (_, i) =>
  `<path d="M0 0L${len} -10L${len} 10z" transform="rotate(${(360 / n) * i})"/>`).join('');

const stars = (n, seed = 7) => {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: n }, () =>
    `<circle cx="${(rnd() * 1440).toFixed(0)}" cy="${(rnd() * 380).toFixed(0)}" r="${(rnd() * 1.8 + 0.6).toFixed(1)}"/>`).join('');
};

const scenes = {
  'home-classic': `<svg ${VIEW}><defs>
      <linearGradient id="sky-h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1a63"/><stop offset=".45" stop-color="#2b3bb8"/><stop offset=".72" stop-color="#ff6a2b"/><stop offset=".9" stop-color="#ffc21a"/></linearGradient>
      <radialGradient id="glow-h" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff4c2"/><stop offset=".35" stop-color="#ffd23f" stop-opacity=".9"/><stop offset="1" stop-color="#ffb000" stop-opacity="0"/></radialGradient>
      ${PALM}${DOVE}</defs>
    <rect width="1440" height="640" fill="url(#sky-h)"/>
    <g class="sun" transform="translate(1150 372)"><g class="rays" fill="#fff1b3" opacity=".22">${rays(24, 900)}</g>
      <circle r="250" fill="url(#glow-h)"/><circle r="92" fill="#fff6d6"/></g>
    <g class="layer" data-depth=".15"><path fill="#3a2f99" d="M0 470c120-40 200-110 300-120s160 70 260 60 150-130 260-140 170 110 300 100 220-70 320-40v310H0z"/></g>
    <g class="layer" data-depth=".3"><path fill="#28207a" d="M0 520c160-10 260-80 420-90 110-6 150 60 240 60 80 0 110-110 200-150 70-30 120 40 180 120 60 70 200 40 400 30v150H0z"/>
      <g transform="translate(1268 330)" class="church"><path fill="#1b145a" d="M-40 60V8l40-30 40 30v52z"/><path fill="#1b145a" d="M-8-22v-46h16v46z"/><path d="M0-112v40M-14-96h28" stroke="#ffd23f" stroke-width="6" stroke-linecap="round"/><rect class="window" x="-10" y="20" width="20" height="30" rx="10" fill="#ffd23f"/></g></g>
    <g class="layer" data-depth=".5" color="#130d45"><path fill="#130d45" d="M0 560c200-30 380-40 560-20s340 30 520 10 260-30 360-20v110H0z"/>
      <use href="#palm" class="palm" transform="translate(150 560) scale(1.15)"/><use href="#palm" class="palm palm--2" transform="translate(240 566) scale(.8)"/><use href="#palm" class="palm palm--3" transform="translate(1330 552) scale(1.05)"/></g>
    <g class="doves" color="#ffffff"><use href="#dove" class="dove dove--1"/><use href="#dove" class="dove dove--2"/><use href="#dove" class="dove dove--3"/></g>
  </svg>`,

  // Bright daytime version of the home scene: blue sky, golden sun, festive bunting, green hills.
  home: `<svg ${VIEW}><defs>
      <linearGradient id="sky-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a9dff"/><stop offset=".38" stop-color="#6fd0ff"/><stop offset=".62" stop-color="#c4f1ff"/><stop offset=".8" stop-color="#ffe680"/><stop offset=".95" stop-color="#ffb43d"/></linearGradient>
      <radialGradient id="glow-b" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fffbe0"/><stop offset=".4" stop-color="#ffd23f" stop-opacity=".95"/><stop offset="1" stop-color="#ffb000" stop-opacity="0"/></radialGradient>
      <g id="cloud"><circle cx="0" cy="0" r="34"/><circle cx="38" cy="-14" r="44"/><circle cx="84" cy="0" r="34"/><rect x="0" y="0" width="84" height="34" rx="17"/></g>
      ${PALM}${DOVE}</defs>
    <rect width="1440" height="640" fill="url(#sky-b)"/>
    <g class="sun" transform="translate(1150 372)"><g class="rays rays--bright">${rays(24, 900)}</g>
      <circle r="270" fill="url(#glow-b)"/><circle r="96" fill="#fff6c4"/></g>
    <g class="clouds" fill="#ffffff"><use href="#cloud" class="cloud cloud--1" transform="translate(640 150)"/><use href="#cloud" class="cloud cloud--2" transform="translate(1260 120) scale(.7)"/><use href="#cloud" class="cloud cloud--3" transform="translate(900 250) scale(.55)"/></g>
    <g class="bunting"><path d="M540 36Q1000 180 1460 40" fill="none" stroke="#16258c" stroke-width="3"/>
      ${Array.from({ length: 20 }, (_, i) => {
        const x = 560 + i * 46;
        const t = (x - 540) / 920;
        const y = (1 - t) * (1 - t) * 36 + 2 * (1 - t) * t * 180 + t * t * 40;
        const c = ['#ffc21a', '#ff5a1f', '#e3127a', '#0b9150', '#16258c'][i % 5];
        return `<g transform="translate(${x} ${y.toFixed(1)})"><path class="flag flag--${(i % 4) + 1}" d="M-16 0h32L0 42z" fill="${c}"/></g>`;
      }).join('')}</g>
    <g class="layer" data-depth=".15"><path fill="#8ee04d" d="M0 470c120-40 200-110 300-120s160 70 260 60 150-130 260-140 170 110 300 100 220-70 320-40v310H0z"/></g>
    <g class="layer" data-depth=".3"><path fill="#22b45c" d="M0 520c160-10 260-80 420-90 110-6 150 60 240 60 80 0 110-110 200-150 70-30 120 40 180 120 60 70 200 40 400 30v150H0z"/>
      <g transform="translate(1212 330)" class="church"><path fill="#ffffff" d="M-40 60V8l40-30 40 30v52z"/><path fill="#ff5a1f" d="M-48 12L0-28l48 40-8 4L0-16l-40 32z"/>
        <path fill="#ffffff" d="M-8-22v-46h16v46z"/><path fill="#e3127a" d="M-12-66L0-84l12 18z"/><path d="M0-122v36M-13-108h26" stroke="#ffc21a" stroke-width="7" stroke-linecap="round"/>
        <rect x="-11" y="28" width="22" height="32" rx="11" fill="#16258c"/><rect class="window" x="-30" y="16" width="12" height="16" rx="6" fill="#ffc21a"/><rect class="window" x="18" y="16" width="12" height="16" rx="6" fill="#ffc21a"/></g></g>
    <g class="layer" data-depth=".5" color="#0a6b35"><path fill="#0e8a45" d="M0 560c200-30 380-40 560-20s340 30 520 10 260-30 360-20v110H0z"/>
      <use href="#palm" class="palm" transform="translate(150 560) scale(1.15)"/><use href="#palm" class="palm palm--2" transform="translate(240 566) scale(.8)"/><use href="#palm" class="palm palm--3" transform="translate(1392 556) scale(1.05)"/></g>
    <g class="doves" color="#ffffff"><use href="#dove" class="dove dove--1"/><use href="#dove" class="dove dove--2"/><use href="#dove" class="dove dove--3"/></g>
  </svg>`,

  about: `<svg ${view('xMinYMax')}><defs>
      <linearGradient id="sky-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2148e0"/><stop offset=".5" stop-color="#4b22b8"/><stop offset=".82" stop-color="#c0477a"/><stop offset="1" stop-color="#ffc85a"/></linearGradient>
      <linearGradient id="river-a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c4820a"/><stop offset=".5" stop-color="#fff1c2"/><stop offset="1" stop-color="#c4820a"/></linearGradient>${PALM}</defs>
    <rect width="1440" height="640" fill="url(#sky-a)"/>
    <g class="sun" transform="translate(1080 420)"><g class="rays" fill="#ffe08a" opacity=".16">${rays(18, 900)}</g><circle r="150" fill="#ffd760" opacity=".25"/><circle r="80" fill="#fff4cf"/></g>
    <g class="layer" data-depth=".15"><path fill="#3a2aa6" d="M0 420c200-60 380-80 560-50s320 40 480 0 260-30 400 0v270H0z"/></g>
    <g class="layer" data-depth=".3"><path fill="#28207f" d="M0 480c220-30 420-10 620 20s420 10 820-40v180H0z"/>
      <path class="river" fill="none" stroke="url(#river-a)" stroke-width="34" stroke-linecap="round" d="M-20 600c240-40 380-70 560-60s320 40 520 10 300-60 420-70"/>
      <path class="river-glint" pathLength="1" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" d="M-20 600c240-40 380-70 560-60s320 40 520 10 300-60 420-70"/></g>
    <g class="layer" data-depth=".5" color="#1a1466"><use href="#palm" class="palm" transform="translate(1180 640) scale(1.4)"/><use href="#palm" class="palm palm--2" transform="translate(1290 640) scale(1)"/></g>
  </svg>`,

  ministries: `<svg ${VIEW}><defs><pattern id="adire-m" width="80" height="80" patternUnits="userSpaceOnUse">
      <circle cx="40" cy="40" r="30" fill="none" stroke="#5a76ff" stroke-width="3"/><circle cx="40" cy="40" r="18" fill="none" stroke="#5a76ff" stroke-width="3"/><circle cx="40" cy="40" r="6" fill="#5a76ff"/>
      <circle cx="0" cy="0" r="4" fill="#5a76ff"/><circle cx="80" cy="0" r="4" fill="#5a76ff"/><circle cx="0" cy="80" r="4" fill="#5a76ff"/><circle cx="80" cy="80" r="4" fill="#5a76ff"/></pattern></defs>
    <rect width="1440" height="640" fill="#1d3bd1"/><rect width="1440" height="640" fill="url(#adire-m)" opacity=".55"/>
    <g transform="translate(1160 330)">
      <g class="ring ring--1" fill="none" stroke="#ffc21a" stroke-width="10" stroke-dasharray="2 26" stroke-linecap="round"><circle r="250"/></g>
      <g class="ring ring--2" fill="none" stroke="#ff5a1f" stroke-width="16" stroke-dasharray="60 30"><circle r="190"/></g>
      <g class="ring ring--3" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="4 14" stroke-linecap="round"><circle r="135"/></g>
      <circle r="88" fill="#ffc21a"/><circle r="60" fill="#1d3bd1"/><path d="M0-36v72M-24-10h48" stroke="#ffc21a" stroke-width="12" stroke-linecap="round"/>
      <g class="orbit" fill="#fff">${Array.from({ length: 9 }, (_, i) => `<circle r="12" transform="rotate(${i * 40}) translate(0 -310)"/>`).join('')}</g></g>
  </svg>`,

  programmes: `<svg ${VIEW}><defs><linearGradient id="sky-p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2148e0"/><stop offset="1" stop-color="#4b22b8"/></linearGradient></defs>
    <rect width="1440" height="640" fill="url(#sky-p)"/>
    ${['#2a32c8', '#f7bd22', '#4b22b8', '#e8462e', '#2a32c8', '#fff5dc', '#9b1f6e'].map((c, i) =>
      `<g class="strip strip--${i + 1}"><rect y="${60 + i * 78}" width="1440" height="54" fill="${c}"/>
        <path fill="none" stroke="${c === '#fff5dc' || c === '#f7bd22' ? '#2a32c8' : '#f7bd22'}" stroke-width="5" d="M0 ${87 + i * 78}${Array.from({ length: 37 }, (_, k) => ` l20 ${k % 2 ? 14 : -14} l20 ${k % 2 ? -14 : 14}`).join('')}"/></g>`).join('')}
    <g transform="translate(1230 330)" class="drum"><circle class="pulse pulse--1" r="120" fill="none" stroke="#fff" stroke-width="6"/><circle class="pulse pulse--2" r="120" fill="none" stroke="#fff" stroke-width="6"/>
      <circle r="120" fill="#2a1fa8" stroke="#f7bd22" stroke-width="6"/><circle r="92" fill="#f7bd22"/><path d="M-30-50h60M-30 50h60M-30-50L30 50M30-50L-30 50" stroke="#2a1fa8" stroke-width="10" stroke-linecap="round"/></g>
  </svg>`,

  word: `<svg ${VIEW}><defs><radialGradient id="fire-w" cx=".5" cy="1" r=".8"><stop offset="0" stop-color="#ffb000" stop-opacity=".95"/><stop offset=".4" stop-color="#ff4d1f" stop-opacity=".55"/><stop offset="1" stop-color="#ff4d1f" stop-opacity="0"/></radialGradient></defs>
    <linearGradient id="sky-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a30c4"/><stop offset=".6" stop-color="#4a1fae"/><stop offset="1" stop-color="#7d1a78"/></linearGradient>
    <rect width="1440" height="640" fill="url(#sky-w)"/>
    <g class="stars" fill="#fff">${stars(90)}</g><g class="stars stars--2" fill="#ffd23f">${stars(30, 31)}</g>
    <ellipse class="fire-glow" cx="1180" cy="640" rx="560" ry="360" fill="url(#fire-w)"/>
    <path fill="#24157a" d="M0 560c200-50 420-60 620-40s400 10 820-30v150H0z"/>
    <g transform="translate(1220 560)" class="vigil-cross"><path d="M0-230v220M-70-160h140" stroke="#ffd23f" stroke-width="18" stroke-linecap="round"/></g>
  </svg>`,

  give: `<svg ${VIEW}><defs><linearGradient id="sky-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2148e0"/><stop offset=".62" stop-color="#4b22b8"/><stop offset="1" stop-color="#d0628a"/></linearGradient></defs>
    <rect width="1440" height="640" fill="url(#sky-g)"/>
    <g class="sun" transform="translate(1250 520)"><g class="rays" fill="#ffe08a" opacity=".18">${rays(20, 900)}</g><circle r="190" fill="#ffd760" opacity=".22"/><circle r="120" fill="#fff4cf"/></g>
    <path fill="#24157a" d="M0 590c260-30 560-40 820-20s420 10 620-10v80H0z"/>
    <g transform="translate(1250 600)" class="grow-palm" fill="none" stroke="#f7bd22" stroke-linecap="round" stroke-linejoin="round">
      <path class="draw trunk" pathLength="1" stroke-width="22" d="M0 0c10-120 6-240-20-360"/>
      <g transform="translate(-20 -360)" stroke-width="14"><path class="draw leaf" pathLength="1" d="M0 0c-60-40-150-36-210 12"/><path class="draw leaf" pathLength="1" d="M0 0c60-50 150-46 210 4"/>
        <path class="draw leaf" pathLength="1" d="M0 0c-30-70-100-110-170-104"/><path class="draw leaf" pathLength="1" d="M0 0c36-74 110-106 176-92"/><path class="draw leaf" pathLength="1" d="M0 0c-6-70 12-120 50-160"/></g></g>
  </svg>`,

  contact: `<svg ${VIEW}><defs><pattern id="adire-c" width="96" height="96" patternUnits="userSpaceOnUse">
      <path d="M0 48h96M48 0v96" stroke="#6a82ff" stroke-width="3"/><circle cx="48" cy="48" r="14" fill="none" stroke="#6a82ff" stroke-width="3"/><path d="M14 14l12 12M82 14L70 26M14 82l12-12M82 82L70 70" stroke="#6a82ff" stroke-width="3"/></pattern></defs>
    <rect width="1440" height="640" fill="#4b22b8"/><rect width="1440" height="640" fill="#2148e0" opacity=".7"/><rect width="1440" height="640" fill="url(#adire-c)" opacity=".7"/>
    <path class="road" fill="none" stroke="#ffc21a" stroke-width="14" stroke-dasharray="26 18" d="M-40 560c200-60 360-200 560-200s300 120 480 60 200-220 480-240"/>
    <g transform="translate(1230 330)"><circle class="pulse pulse--1" r="40" fill="none" stroke="#ffc21a" stroke-width="6"/><circle class="pulse pulse--2" r="40" fill="none" stroke="#ffc21a" stroke-width="6"/>
      <g class="pin"><path d="M0 0c-46-56-70-92-70-126a70 70 0 0 1 140 0c0 34-24 70-70 126z" fill="#ff5a1f"/><circle cy="-126" r="26" fill="#fff"/></g></g>
  </svg>`,
};

// Announcements share the Programmes scene: the talking drum (gángan) is how news was announced
// across Yorubaland, so it suits them well.
const ALIASES = { announcements: 'programmes' };

function scene(name) {
  return raw(scenes[ALIASES[name] || name] || scenes.home);
}

module.exports = { scene };
