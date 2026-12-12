/**
 * Small line icons, drawn as inline SVG so they cost no extra downloads.
 * All use `currentColor`, so they take the colour of the text around them.
 * Use: icon('phone')  → markup for the phone icon.
 */

const { raw } = require('./lib/html');

const PATHS = {
  // Interface
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  whatsapp: '<path d="M3.5 20.5l1.3-4.4A8.5 8.5 0 1 1 8 19.3z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2.2-1-1 .9a4.6 4.6 0 0 1-2.6-2.6l.9-1-1-2.2z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  check: '<path d="M4 12.5l5 5L20 6.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  heart: '<path d="M12 20s-8-4.6-8-10.2A4.8 4.8 0 0 1 12 7a4.8 4.8 0 0 1 8 2.8C20 15.4 12 20 12 20z"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13"/>',
  flame: '<path d="M12 21c-4 0-6.5-2.7-6.5-6.3 0-3.6 3-5.7 4-9.2 2.6 1.6 3.6 4 3.3 6.3 1-.5 1.8-1.6 2-2.8 1.7 1.6 3.7 3.7 3.7 6.2 0 3.3-2.5 5.8-6.5 5.8z"/>',
  cross: '<path d="M12 3v18M6.5 8.5h11"/>',
  // Social
  facebook: '<path d="M14 21v-7.5h2.6l.4-3H14V8.6c0-.9.3-1.6 1.6-1.6H17V4.3c-.3 0-1.2-.1-2.3-.1-2.3 0-3.7 1.4-3.7 3.9v2.4H8.5v3H11V21"/>',
  youtube: '<rect x="2.5" y="6" width="19" height="12.5" rx="3.5"/><path d="M10 9.3v5.9l5-2.95z"/>',
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6"/>',
  // Ministries
  prayer: '<path d="M12 4c-1 1.5-1.5 3.5-1.5 6v5.5L8 18l-2.5-2 1.5-6.5L10 4.5M12 4c1 1.5 1.5 3.5 1.5 6v5.5L16 18l2.5-2-1.5-6.5L14 4.5M8 18l-2.5 2.5M16 18l2.5 2.5"/>',
  women: '<circle cx="12" cy="7" r="3.5"/><path d="M5.5 21c.5-4.5 3-7.5 6.5-7.5s6 3 6.5 7.5M8 4.5c1-1.8 2.4-2.5 4-2.5s3 .7 4 2.5"/>',
  men: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 21v-1.5A5.5 5.5 0 0 1 10.5 14h3a5.5 5.5 0 0 1 5.5 5.5V21M12 14v4"/>',
  youth: '<circle cx="12" cy="6" r="2.8"/><path d="M12 9v7M12 11.5l-4.5-3M12 11.5l4.5-3M12 16l-3 5M12 16l3 5"/>',
  children: '<circle cx="8" cy="8" r="2.5"/><circle cx="16.5" cy="9.5" r="2"/><path d="M3.5 20c.3-3.6 2-6 4.5-6s4.2 2.4 4.5 6M13 20c.3-2.8 1.6-4.8 3.5-4.8S19.7 17.2 20 20"/>',
  family: '<circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="7" r="2.5"/><circle cx="12" cy="12.5" r="2"/><path d="M2.5 20c0-4 2-7 4.5-7 1.2 0 2.2.6 3 1.6M21.5 20c0-4-2-7-4.5-7-1.2 0-2.2.6-3 1.6M8.5 21c.3-2.6 1.7-4.5 3.5-4.5s3.2 1.9 3.5 4.5"/>',
  outreach: '<path d="M4 10v4h3l7 4V6L7 10z"/><path d="M17.5 9a4 4 0 0 1 0 6M7 14l1.5 6h2.5l-1-5.5"/>',
  worship: '<path d="M9 18V5.5l10-2v12.5"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  welfare: '<path d="M3 15.5l4-1 4.5 1.5h3a1.5 1.5 0 0 1 0 3H10M14.5 18.5l5-2.5a1.4 1.4 0 0 1 1.5 2.3L15 22H8l-5-2"/><path d="M14 11.5s-4-2.4-4-5.1A2.3 2.3 0 0 1 14 5a2.3 2.3 0 0 1 4 1.4c0 2.7-4 5.1-4 5.1z"/>',
};

/** Return the inline SVG for an icon. `label` makes it readable by screen readers; otherwise hidden. */
function icon(name, label) {
  const body = PATHS[name] || PATHS.cross;
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true" focusable="false"';
  return raw(`<svg class="icon" viewBox="0 0 24 24" ${a11y}>${body}</svg>`);
}

module.exports = { icon };
