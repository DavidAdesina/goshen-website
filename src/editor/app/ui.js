/**
 * Small helpers for drawing the editor's screens: making elements, icons, messages that pop up
 * ("toasts"), yes/no questions, dates in words.
 *
 * Text the Pastor typed is always put on the page as text (never as HTML), so nothing he types
 * can break the editor. The only HTML used comes from the shared announcements code, which makes
 * everything safe first.
 */

export const core = window.GoshenAnnouncements;

/** h('button', { class: 'x', onclick: fn }, 'Label', otherElement) */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'trustedHtml') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  add(el, children);
  return el;
}

export function add(el, children) {
  for (const c of [children].flat(Infinity)) {
    if (c === null || c === undefined || c === false || c === '') continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(el) { while (el.firstChild) el.firstChild.remove(); return el; }

/**
 * Call fn on each "type" event while el is on the screen. Screens are built before they are shown,
 * so an event that comes before el is shown is ignored, and listening stops once el has gone.
 */
export function listenWhileShown(el, type, fn) {
  let seen = false;
  const handler = (e) => {
    if (el.isConnected) { seen = true; fn(e); return; }
    if (seen) document.removeEventListener(type, handler);
  };
  document.addEventListener(type, handler);
}

const SVG = 'http://www.w3.org/2000/svg';
export function icon(name, cls = '') {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', `icon ${cls}`.trim());
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('viewBox', '0 0 24 24');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

/** A big button: btn('Next', { kind: 'primary', icon: 'next', onclick }) */
export function btn(label, { kind = 'primary', iconName, iconAfter, onclick, type = 'button', cls = '', attrs = {} } = {}) {
  return h('button', { type, class: `ed-btn ed-btn--${kind} ${cls}`.trim(), onclick, ...attrs },
    iconName ? icon(iconName) : null, h('span', { text: label }), iconAfter ? icon(iconAfter) : null);
}

export function linkBtn(label, href, { kind = 'secondary', iconName, external = false, cls = '' } = {}) {
  return h('a', { class: `ed-btn ed-btn--${kind} ${cls}`.trim(), href, ...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {}) },
    iconName ? icon(iconName) : null, h('span', { text: label }));
}

export function note(kind, ...children) {
  return h('div', { class: `ed-note ed-note--${kind}`, role: kind === 'error' ? 'alert' : null },
    icon(kind === 'error' || kind === 'warn' ? 'alert' : kind === 'ok' ? 'check' : 'info'), h('div', { class: 'ed-note__body' }, ...children));
}

/* ───────────── Messages that pop up ───────────── */

let toastTimer = null;
let toastKeep = false;
/** A message that pops up for a few seconds. keep: it is about moving to the next screen, so it stays when the screen changes. */
export function toast(message, { kind = 'info', ms = 4000, action, keep = false } = {}) {
  const el = document.querySelector('[data-toast]');
  if (!el) return;
  toastKeep = keep;
  clear(el);
  el.className = `ed-toast ed-toast--${kind}`;
  add(el, [h('span', { text: message }), action ? h('button', { type: 'button', class: 'ed-toast__action', text: action.label, onclick: () => { el.hidden = true; action.run(); } }) : null]);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, action ? Math.max(ms, 7000) : ms);
}

/** On a new screen, put away a message from the last one (but not one about the move itself). */
export function hideOldToast() {
  const el = document.querySelector('[data-toast]');
  if (!el || el.hidden) return;
  if (toastKeep) { toastKeep = false; return; }
  el.hidden = true;
  clearTimeout(toastTimer);
}

/**
 * Ask a question in a box over the screen. Resolves with the value of the button pressed
 * (or null if the box was closed with the phone's back button).
 * ask({ title, body, buttons: [{ label, value, kind }] })
 */
export function ask({ title, body = [], buttons, danger = false }) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: `ed-dialog${danger ? ' ed-dialog--danger' : ''}`, 'aria-labelledby': 'ed-dialog-title' });
    const done = (value) => {
      window.removeEventListener('popstate', onBack);
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve(value);
    };
    const onBack = () => done(null);
    add(dialog, [
      h('h2', { class: 'ed-dialog__title', id: 'ed-dialog-title', text: title }),
      h('div', { class: 'ed-dialog__body' }, ...[body].flat().map((b) => (typeof b === 'string' ? h('p', { text: b }) : b))),
      h('div', { class: 'ed-dialog__buttons' }, ...buttons.map((b) => btn(b.label, { kind: b.kind || 'secondary', iconName: b.icon, onclick: () => done(b.value) }))),
    ]);
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); done(null); });
    document.body.append(dialog);
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    window.addEventListener('popstate', onBack);
    const first = dialog.querySelector('.ed-btn--primary, .ed-btn--danger') || dialog.querySelector('button');
    if (first) first.focus();
  });
}

/* ───────────── Dates in words ───────────── */

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-12-20" → "Sunday 20 December" (plus the year if it isn't this year) */
export function dayName(date, today) {
  const [y, m, d] = date.split('-').map(Number);
  const wd = DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${wd} ${d} ${MONTHS[m - 1]}${today && today.slice(0, 4) !== date.slice(0, 4) ? ` ${y}` : ''}`;
}

/** "Today", "Yesterday", "Sunday 20 December" ... */
export function relativeDay(date, today) {
  const diff = core.daysBetween(date, today);
  if (diff === 0) return 'today';
  if (diff === 1) return 'yesterday';
  if (diff === -1) return 'tomorrow';
  return dayName(date, today);
}

/** A time stamp from the server (ISO) → "today at 10:42" in Lagos time. */
export function whenDone(isoTime, today) {
  const t = new Date(isoTime);
  if (Number.isNaN(t.getTime())) return '';
  const lagos = new Date(t.getTime() + 3600e3);
  const date = lagos.toISOString().slice(0, 10);
  const hh = lagos.getUTCHours();
  const mm = String(lagos.getUTCMinutes()).padStart(2, '0');
  const clock = `${hh % 12 || 12}:${mm}${hh < 12 ? 'am' : 'pm'}`;
  const day = relativeDay(date, today);
  return `${day[0].toUpperCase()}${day.slice(1)} at ${clock}`;
}

export function plural(n, one, many = `${one}s`) { return `${n} ${n === 1 ? one : many}`; }

/** Morning / afternoon / evening greeting in Lagos time. */
export function greeting() {
  const hour = new Date(Date.now() + 3600e3).getUTCHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

/** Move the screen reader and keyboard focus to the new screen's heading. */
export function focusHeading(root) {
  const head = root.querySelector('h2, h1');
  if (head) { head.setAttribute('tabindex', '-1'); head.focus({ preventScroll: true }); }
  window.scrollTo(0, 0);
}

/** Random letters for names of drafts and keys (works on phones without a secure connection too). */
export function randomId(bytes = 12) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  let s = '';
  a.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function vibrate(ms = 20) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* not important */ } }

/** Open WhatsApp with a message ready to send. */
export function whatsappLink(text, number) {
  return `https://wa.me/${number ? String(number).replace(/\D/g, '') : ''}?text=${encodeURIComponent(text)}`;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = h('textarea', { class: 'ed-offscreen', 'aria-hidden': 'true' });
    area.value = text;
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    area.remove();
    return ok;
  }
}
