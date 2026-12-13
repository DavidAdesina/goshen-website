/**
 * Writing an announcement: five short steps (heading, message, photos, how long, check),
 * then "Put it on the website" and a live check that tells the Pastor when it is there.
 *
 * The draft is saved on the phone after every change. Photos are got ready on the phone and sent
 * quietly in the background while he carries on, so publishing is quick.
 */
import { core, h, add, clear, icon, btn, linkBtn, note, toast, ask, dayName, plural, randomId, vibrate, whatsappLink, copyText, listenWhileShown } from './ui.js';
import { state, STEPS, CONFIG, api, go, today, slot, putItem, addPending, clearPending, isLive, pageUrl, handleSignedOut } from './state.js';
import { loadDraft, saveDraft, deleteDraft, settings, storageWorks } from './drafts.js';
import { preparePhoto, rotatePhoto, PhotoProblem, thumbFromBlob } from './photos.js';
import { ApiProblem, liveState } from './api.js';

const ICONS = {
  whatsapp: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-whatsapp"></use></svg>',
  copy: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-copy"></use></svg>',
  megaphone: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-megaphone"></use></svg>',
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const UPLOAD_FRESH_DAYS = 6;    // the server keeps sent photos for 10 days: older ones are sent again

/* ───────────── The draft ───────────── */

export function newDraft() {
  return {
    id: `d${randomId(9)}`, mode: 'new', editing: null, title: '', message: '', photos: [],
    how: '2w', untilDate: '', pinned: false, hidden: false, step: 'title', created: Date.now(), saved: Date.now(),
  };
}

/** A draft for changing an announcement that is already on the website. */
export function draftFrom(item, { step = 'title', putBack = false } = {}) {
  const t = today();
  const keepable = item.showUntil && item.showUntil >= t;
  return {
    id: `e${randomId(9)}`, mode: 'edit',
    editing: { id: item.id, sha: item.sha, posted: item.posted, showUntil: item.showUntil, title: item.title, hidden: item.hidden },
    title: item.title, message: item.message || '',
    photos: (item.photos || []).map((p) => ({ key: randomId(6), existing: true, file: p.file, sha: p.sha, alt: p.alt || '', state: p.sha ? 'ready' : 'failed', problem: p.sha ? null : { message: 'This photo is missing from the website.', tip: 'Remove it, or ask David.' } })),
    how: putBack && !keepable ? '2w' : keepable ? 'keep' : item.showUntil ? '2w' : 'forever',
    untilDate: item.showUntil || '', pinned: !!item.pinned, hidden: putBack ? false : !!item.hidden,
    step, created: Date.now(), saved: Date.now(),
  };
}

export async function ensureDraft() {
  if (state.draft) return state.draft;
  state.draft = await loadDraft(slot());
  if (state.draft) state.draft.photos.forEach((p) => { if (p.state === 'preparing') { p.state = 'failed'; p.problem = { message: 'This photo wasn\'t finished getting ready.', tip: 'Please remove it and add it again.' }; } });
  return state.draft;
}

let saveTimer = null;
export async function persist() {
  clearTimeout(saveTimer);
  if (!state.draft) return;
  state.draft.saved = Date.now();
  await saveDraft(slot(), state.draft);
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 400); }

export async function throwAwayDraft() {
  state.draft = null;
  await deleteDraft(slot());
}

const hasWork = (d) => d && (core.cleanTitle(d.title) || core.cleanMessage(d.message) || d.photos.length);

/** "Write a new announcement" (asks first if there is unfinished work). */
export async function startNew() {
  const old = await ensureDraft();
  if (hasWork(old)) {
    const choice = await ask({
      title: 'You have an unfinished announcement',
      body: [old.mode === 'edit' ? `You were changing "${old.editing.title}".` : `"${core.cleanTitle(old.title) || 'No heading yet'}"`, 'Would you like to carry on with it, or throw it away and start a new one?'],
      buttons: [{ label: 'Carry on with it', value: 'carry', kind: 'primary', icon: 'edit' }, { label: 'Throw it away', value: 'new', kind: 'danger', icon: 'trash' }, { label: 'Cancel', value: null, kind: 'ghost' }],
    });
    if (choice === 'carry') { go(`#/write/${old.step || 'title'}`); return; }
    if (choice !== 'new') return;
  }
  state.draft = newDraft();
  await persist();
  go('#/write/title');
}

/** Change an announcement that is already there. */
export async function startEdit(item, opts = {}) {
  const old = await ensureDraft();
  if (hasWork(old) && !(old.mode === 'edit' && old.editing.id === item.id)) {
    const choice = await ask({
      title: 'You have an unfinished announcement',
      body: [old.mode === 'edit' ? `You were changing "${old.editing.title}".` : `"${core.cleanTitle(old.title) || 'No heading yet'}"`, 'To change this one instead, the unfinished one will be thrown away.'],
      buttons: [{ label: 'Throw it away and carry on', value: 'go', kind: 'danger' }, { label: 'Go back to the unfinished one', value: 'carry', kind: 'primary' }],
    });
    if (choice === 'carry') { go(`#/write/${old.step || 'title'}`); return; }
    if (choice !== 'go') return;
  } else if (old && old.mode === 'edit' && old.editing.id === item.id && !opts.fresh) {
    state.draft = old;
    if (opts.putBack) { old.hidden = false; if (old.how === 'keep' && !(old.editing.showUntil >= today())) old.how = '2w'; }
    go(`#/write/${opts.step || old.step || 'title'}`);
    return;
  }
  state.draft = draftFrom(item, opts);
  await persist();
  go(`#/write/${opts.step || 'title'}`);
}

/** The date it shows until, from the choice on the "how long" step. */
export function showUntilOf(d) {
  const t = today();
  switch (d.how) {
    case 'keep': return d.editing && d.editing.showUntil ? d.editing.showUntil : null;
    case '1w': return core.addDays(t, 7);
    case '2w': return core.addDays(t, 14);
    case '4w': return core.addDays(t, 28);
    case 'date': return d.untilDate || '';
    default: return null;
  }
}

function payloadOf(d) {
  return {
    ref: d.id,
    ...(d.mode === 'edit' ? { baseSha: d.editing.sha, hidden: !!d.hidden } : {}),
    title: d.title,
    message: d.message,
    showUntil: showUntilOf(d),
    pinned: !!d.pinned,
    photos: d.photos.filter((p) => p.state === 'ready').map((p) => ({ sha: p.sha, alt: core.cleanTitle(p.alt || '') })),
  };
}

/* ───────────── Photos: getting them ready and sending them ───────────── */

const thumbCache = new Map();    // photo sha -> { thumb, width, height }

/** A small picture for a photo that is already on the website. */
async function loadExistingThumb(p) {
  if (p.thumb || !p.sha) return;
  if (thumbCache.has(p.sha)) { Object.assign(p, thumbCache.get(p.sha)); return; }
  const fromSite = state.live && state.live.photos && state.live.photos[p.file];
  if (fromSite) {
    const t = { thumb: fromSite.src, width: fromSite.width, height: fromSite.height };
    thumbCache.set(p.sha, t);
    Object.assign(p, t);
    return;
  }
  try {
    const blob = await api().photo(p.sha);
    const t = await thumbFromBlob(blob);
    thumbCache.set(p.sha, t);
    Object.assign(p, t);
  } catch { /* shown as a plain box */ }
}

/** Tell the photos screen to redraw (a moment later, so a screen that is still being built is shown first). */
function photosChanged() { setTimeout(() => document.dispatchEvent(new CustomEvent('ed:photos')), 0); }

let preparing = Promise.resolve();
/** Add the files the Pastor picked: one at a time, so the phone doesn't run out of memory. */
function addFiles(d, files) {
  const list = Array.from(files || []);
  for (const file of list) {
    const room = core.LIMITS.photosMax - d.photos.filter((p) => p.state !== 'failed').length;
    if (room <= 0) {
      toast(`An announcement can have up to ${core.LIMITS.photosMax} photos. The others were left out.`, { kind: 'warn', ms: 6000 });
      break;
    }
    const sig = `${file.name}|${file.size}|${file.lastModified}`;
    if (d.photos.some((p) => p.sig === sig && p.state !== 'failed')) { toast('That photo is already in this announcement.', { kind: 'warn' }); continue; }
    const p = { key: randomId(6), sig, name: file.name, state: 'preparing', alt: '', existing: false };
    d.photos.push(p);
    photosChanged();
    preparing = preparing.then(async () => {
      try {
        const r = await preparePhoto(file);
        const same = d.photos.find((x) => x !== p && x.state === 'ready' && x.bytes === r.bytes && x.width === r.width && x.height === r.height && x.thumb === r.thumb);
        if (same) {
          d.photos.splice(d.photos.indexOf(p), 1);
          toast('That photo is already in this announcement.', { kind: 'warn' });
        } else {
          Object.assign(p, { state: 'ready', blob: r.blob, width: r.width, height: r.height, bytes: r.bytes, thumb: r.thumb, warnings: r.warnings, sha: null });
        }
      } catch (err) {
        p.state = 'failed';
        p.problem = err instanceof PhotoProblem ? { message: err.message, tip: err.tip } : { message: 'This photo could not be used.', tip: 'Please try a different photo, or take a screenshot of it and add that.' };
      }
      await persist();
      photosChanged();
      sendPhotosSoon();
    });
  }
}

const stale = (p) => !p.sha || !p.uploadedAt || Date.now() - p.uploadedAt > UPLOAD_FRESH_DAYS * 86400e3;
const needsSending = (p) => p.state === 'ready' && !p.existing && p.blob && stale(p);

let sending = null;
let retryTimer = null;
/** Send ready photos quietly in the background (if there is a connection). */
export function sendPhotosSoon() {
  if (sending || !state.draft || navigator.onLine === false) return;
  const d = state.draft;
  if (!d.photos.some(needsSending)) return;
  clearTimeout(retryTimer);
  const job = (async () => {
    try {
      for (;;) {
        if (state.draft !== d || isPublishing()) return;
        const p = d.photos.find(needsSending);
        if (!p) return;
        photosChanged();
        await sendPhoto(p);
        await persist();
        photosChanged();
      }
    } catch (err) {
      photosChanged();
      if (handleSignedOut(err)) return;
      // Weak signal or a hiccup: try again in a little while (publishing also sends anything left).
      retryTimer = setTimeout(sendPhotosSoon, 20000);
    }
  })();
  sending = job;
  job.finally(() => { if (sending === job) sending = null; });
}

async function sendPhoto(p, onProgress) {
  p.sending = true;
  try {
    const r = await api().uploadPhoto(p.blob, onProgress);
    p.sha = r.sha;
    p.uploadedAt = Date.now();
    p.sendProblem = null;
  } catch (err) {
    if (err instanceof ApiProblem && err.kind === 'bad-photo') {
      p.state = 'failed';
      p.problem = { message: err.message, tip: 'Please remove it and add the photo again, or try a different one.' };
    } else {
      p.sendProblem = err.message;
    }
    throw err;
  } finally {
    p.sending = false;
  }
}

/* ───────────── The steps ───────────── */

function leave() { persist(); go('#/'); }

function stepFrame(d, step, { heading, lead, children, nextLabel = 'Next', onNext, nextIcon = 'next' }) {
  const i = STEPS.indexOf(step);
  const prev = STEPS[i - 1];
  return h('section', { class: 'ed-screen ed-step', 'data-step': step },
    h('div', { class: 'ed-step__top' },
      h('p', { class: 'ed-progress' },
        h('span', { class: 'ed-progress__text', text: `Step ${i + 1} of ${STEPS.length}` }),
        h('span', { class: 'ed-progress__dots', 'aria-hidden': 'true' }, ...STEPS.map((s, j) => h('span', { class: j < i ? 'is-done' : j === i ? 'is-now' : '' })))),
      h('button', { type: 'button', class: 'ed-linkbtn', onclick: leave }, icon('home'), h('span', { text: 'Stop for now' }))),
    d.mode === 'edit' ? h('p', { class: 'ed-editing' }, icon('edit'), h('span', { text: `Changing: ${d.editing.title}` })) : null,
    h('h2', { class: 'ed-h', text: heading }),
    lead ? h('p', { class: 'ed-lead', text: lead }) : null,
    ...children,
    h('div', { class: 'ed-bar' },
      prev ? btn('Back', { kind: 'secondary', iconName: 'prev', onclick: () => { persist(); go(`#/write/${prev}`); } }) : btn('Stop', { kind: 'secondary', iconName: 'home', onclick: leave }),
      btn(nextLabel, { kind: 'primary', iconAfter: nextIcon, onclick: onNext, cls: 'ed-next' })));
}

function fieldError(id) { return h('p', { class: 'ed-field-error', id, role: 'alert', hidden: true }); }
function showError(el, message, focus) { el.textContent = message; el.hidden = false; if (focus) focus.focus(); vibrate(40); }

function titleStep(d) {
  const err = fieldError('f-title-error');
  const count = h('p', { class: 'ed-count', id: 'f-title-count', 'aria-live': 'polite' });
  const input = h('input', {
    id: 'f-title', class: 'ed-input ed-input--title', type: 'text', maxlength: String(core.LIMITS.titleMax + 20), value: d.title,
    autocomplete: 'off', autocapitalize: 'sentences', spellcheck: 'true', enterkeyhint: 'next', 'aria-describedby': 'f-title-hint f-title-count',
  });
  const update = () => {
    const n = core.letters(core.cleanTitle(input.value));
    count.textContent = n > core.LIMITS.titleMax ? `Too long: ${n} letters. Please keep it under ${core.LIMITS.titleMax}.` : n > core.LIMITS.titleAdvice ? `${n} letters. Shorter headings are easier to read on phones.` : '';
    count.classList.toggle('is-warn', n > core.LIMITS.titleAdvice);
  };
  const next = () => {
    const t = core.cleanTitle(input.value);
    if (!t) { showError(err, 'Please write a short heading first.', input); return; }
    if (core.letters(t) > core.LIMITS.titleMax) { showError(err, `Please make the heading shorter (under ${core.LIMITS.titleMax} letters).`, input); return; }
    d.title = t;
    d.step = 'message';
    persist();
    go('#/write/message');
  };
  input.addEventListener('input', () => { d.title = input.value; err.hidden = true; update(); saveSoon(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } });
  update();
  return stepFrame(d, 'title', {
    heading: 'What is it about?',
    lead: 'Write a short heading.',
    children: [h('label', { class: 'ed-label', for: 'f-title', text: 'Heading' }), input,
      h('p', { class: 'ed-hint', id: 'f-title-hint', text: 'For example: Thanksgiving service this Sunday' }), count, err],
    onNext: next,
  });
}

function wrapSelection(area, mark) {
  const v = area.value;
  let a = area.selectionStart;
  let b = area.selectionEnd;
  while (a < b && /\s/.test(v[a])) a++;
  while (b > a && /\s/.test(v[b - 1])) b--;
  if (a === b) { toast('First press and hold on the words to select them, then tap the button.', { ms: 6000 }); area.focus(); return; }
  area.value = v.slice(0, a) + mark + v.slice(a, b) + mark + v.slice(b);
  area.focus();
  area.setSelectionRange(a, b + 2 * mark.length);
  area.dispatchEvent(new Event('input'));
}

function messageStep(d) {
  const err = fieldError('f-message-error');
  const count = h('p', { class: 'ed-count', 'aria-live': 'polite' });
  const area = h('textarea', { id: 'f-message', class: 'ed-input ed-input--message', rows: '8', autocapitalize: 'sentences', spellcheck: 'true', 'aria-describedby': 'f-message-hint' });
  area.value = d.message;
  const grow = () => { area.style.height = 'auto'; area.style.height = `${Math.min(area.scrollHeight + 4, window.innerHeight * 2)}px`; };
  const update = () => {
    const n = core.letters(core.cleanMessage(area.value));
    count.textContent = n > core.LIMITS.messageMax - 500 ? `${n} of ${core.LIMITS.messageMax} letters` : '';
    count.classList.toggle('is-warn', n > core.LIMITS.messageMax);
  };
  area.addEventListener('input', () => { d.message = area.value; err.hidden = true; grow(); update(); saveSoon(); });
  const tool = (label, mark, cls, hint) => {
    const b = h('button', { type: 'button', class: `ed-tool ${cls}`, 'aria-label': hint }, h('span', { text: label }));
    b.addEventListener('pointerdown', (e) => e.preventDefault());    // keep the words selected
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => wrapSelection(area, mark));
    return b;
  };
  const next = async () => {
    const text = core.cleanMessage(area.value);
    if (core.letters(text) > core.LIMITS.messageMax) { showError(err, `The message is too long. Please keep it under ${core.LIMITS.messageMax} letters.`, area); return; }
    d.message = area.value;
    const others = core.otherAccountNumbers(text, CONFIG.account);
    if (others.length) {
      const ok = await ask({
        title: 'Please check this number',
        body: [`The message has a bank account number that is not the church's account: ${others.join(', ')}.`, 'Is that right? Only post account numbers you are sure about.'],
        buttons: [{ label: 'Yes, it is right', value: true, kind: 'primary' }, { label: 'Let me change it', value: false, kind: 'secondary' }],
      });
      if (!ok) { area.focus(); return; }
    }
    d.step = 'photos';
    persist();
    go('#/write/photos');
  };
  requestAnimationFrame(grow);
  update();
  return stepFrame(d, 'message', {
    heading: 'Write your message',
    lead: 'Write it as you would on WhatsApp.',
    children: [
      h('label', { class: 'ed-label', for: 'f-message', text: 'Message' }),
      h('div', { class: 'ed-tools', role: 'group', 'aria-label': 'Make words stand out' },
        tool('B', '*', 'ed-tool--bold', 'Bold: select words, then tap'), tool('I', '_', 'ed-tool--italic', 'Slanted: select words, then tap'),
        h('span', { class: 'ed-tools__hint', text: 'Select words, then tap B for bold or I for slanted.' })),
      area, count, err,
      h('ul', { class: 'ed-tips', id: 'f-message-hint' },
        h('li', { text: 'Leave an empty line to start a new paragraph.' }),
        h('li', { text: 'Phone numbers and website addresses become buttons people can tap.' }),
        h('li', { text: 'You can leave this empty if you are only posting photos.' })),
    ],
    onNext: next,
  });
}

function photoCard(d, p, i, rerender) {
  const n = d.photos.length;
  const move = (by) => { const j = i + by; if (j < 0 || j >= n) return; d.photos.splice(i, 1); d.photos.splice(j, 0, p); persist(); rerender(); };
  const remove = () => {
    const at = d.photos.indexOf(p);
    d.photos.splice(at, 1);
    persist();
    rerender();
    toast('Photo removed.', { action: { label: 'Undo', run: () => { d.photos.splice(at, 0, p); persist(); rerender(); } } });
  };
  const turn = async () => {
    if (!p.blob) { toast('This photo is already on the website, so it can\'t be turned here. Remove it and add it again if it\'s on its side.', { ms: 7000 }); return; }
    p.state = 'preparing';
    rerender();
    try {
      const r = await rotatePhoto(p.blob);
      Object.assign(p, { blob: r.blob, width: r.width, height: r.height, bytes: r.bytes, thumb: r.thumb, sha: null, uploadedAt: null, state: 'ready' });
    } catch {
      p.state = 'ready';
      toast('The photo could not be turned.', { kind: 'warn' });
    }
    await persist();
    rerender();
    sendPhotosSoon();
  };
  if (p.state === 'preparing') {
    return h('li', { class: 'ed-photo is-busy' }, h('div', { class: 'ed-photo__head' },
      h('div', { class: 'ed-photo__thumb ed-photo__thumb--busy' }, h('span', { class: 'ed-spinner', 'aria-hidden': 'true' })),
      h('div', { class: 'ed-photo__info' }, h('p', { class: 'ed-photo__status', text: 'Getting this photo ready\u2026' }), p.name ? h('p', { class: 'ed-hint', text: p.name }) : null)));
  }
  if (p.state === 'failed') {
    return h('li', { class: 'ed-photo is-failed' },
      h('div', { class: 'ed-photo__head' }, h('div', { class: 'ed-photo__thumb ed-photo__thumb--bad' }, icon('alert')),
        h('div', { class: 'ed-photo__info' },
          h('p', { class: 'ed-photo__problem', text: p.problem ? p.problem.message : 'This photo can\'t be used.' }),
          p.problem && p.problem.tip ? h('p', { class: 'ed-hint', text: p.problem.tip }) : null)),
      btn('Remove it', { kind: 'secondary', iconName: 'trash', onclick: remove, cls: 'ed-btn--small ed-btn--wide' }));
  }
  if (p.existing && !p.thumb) loadExistingThumb(p).then(() => { if (p.thumb) rerender(); });
  const altId = `alt-${p.key}`;
  const alt = h('input', { id: altId, class: 'ed-input ed-input--small', type: 'text', maxlength: String(core.LIMITS.altMax), value: p.alt || '', placeholder: 'For example: The choir', autocomplete: 'off', autocapitalize: 'sentences' });
  alt.addEventListener('input', () => { p.alt = alt.value; saveSoon(); });
  const sent = p.existing || (p.sha && !stale(p));
  const status = p.existing ? 'Already on the website' : sent ? 'Sent' : p.sending ? 'Sending\u2026'
    : navigator.onLine === false ? 'Will be sent when you have signal' : p.sendProblem ? 'Not sent yet. It will try again by itself.' : 'Waiting to send';
  return h('li', { class: 'ed-photo' },
    h('div', { class: 'ed-photo__head' },
      h('div', { class: 'ed-photo__thumb' }, p.thumb ? h('img', { src: p.thumb, alt: `Photo ${i + 1}`, width: String(p.width || 4), height: String(p.height || 3) }) : icon('image')),
      h('div', { class: 'ed-photo__info' },
        h('p', { class: 'ed-photo__status' }, h('strong', { text: `Photo ${i + 1}` }), i === 0 && n > 1 ? h('span', { class: 'ed-chip', text: 'Main photo' }) : null),
        h('p', { class: `ed-photo__sent${sent ? ' is-ok' : ''}` }, sent ? icon('check') : null, h('span', { text: status })),
        ...(p.warnings || []).map((w) => h('p', { class: 'ed-photo__warn', text: w })))),
    h('label', { class: 'ed-label ed-label--small', for: altId, text: 'What is in this photo? (you can leave this empty)' }), alt,
    h('div', { class: 'ed-photo__tools' },
        h('button', { type: 'button', class: 'ed-iconbtn', onclick: turn, 'aria-label': `Turn photo ${i + 1}` }, icon('rotate'), h('span', { text: 'Turn' })),
        h('button', { type: 'button', class: 'ed-iconbtn', onclick: () => move(-1), disabled: i === 0, 'aria-label': `Move photo ${i + 1} earlier` }, icon('prev'), h('span', { text: 'Earlier' })),
        h('button', { type: 'button', class: 'ed-iconbtn', onclick: () => move(1), disabled: i === n - 1, 'aria-label': `Move photo ${i + 1} later` }, icon('next'), h('span', { text: 'Later' })),
        h('button', { type: 'button', class: 'ed-iconbtn ed-iconbtn--danger', onclick: remove, 'aria-label': `Remove photo ${i + 1}` }, icon('trash'), h('span', { text: 'Remove' }))));
}

function photosStep(d) {
  const list = h('ul', { class: 'ed-photos', 'aria-live': 'polite' });
  const counter = h('p', { class: 'ed-count' });
  const pick = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'ed-file', tabindex: '-1', 'aria-hidden': 'true' });
  const camera = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'ed-file', tabindex: '-1', 'aria-hidden': 'true' });
  const onPick = (input) => () => { addFiles(d, input.files); input.value = ''; };
  pick.addEventListener('change', onPick(pick));
  camera.addEventListener('change', onPick(camera));
  const addBtn = btn('Choose photos', { kind: 'primary', iconName: 'image', onclick: () => pick.click(), cls: 'ed-btn--wide' });
  const camBtn = btn('Take a photo', { kind: 'secondary', iconName: 'camera', onclick: () => camera.click(), cls: 'ed-btn--wide' });
  const root = stepFrame(d, 'photos', {
    heading: 'Add photos',
    lead: `You can add up to ${core.LIMITS.photosMax}, or none. Any size or shape is fine: they are made ready for the website on this phone.`,
    children: [
      note('warn', h('p', {}, h('strong', { text: 'Before you add a photo, check it does not show: ' })),
        h('ul', {}, h('li', { text: 'bank details or card numbers' }), h('li', { text: 'private phone numbers or home addresses' }), h('li', { text: 'children whose parents have not agreed' }))),
      h('div', { class: 'ed-photo-add' }, addBtn, camBtn, pick, camera),
      counter, list,
    ],
    onNext: async () => {
      const busy = d.photos.some((p) => p.state === 'preparing');
      if (busy) { toast('Please wait: the photos are still getting ready.', { ms: 4000 }); return; }
      const failed = d.photos.filter((p) => p.state === 'failed');
      if (failed.length) {
        d.photos = d.photos.filter((p) => p.state !== 'failed');
        toast(`${plural(failed.length, 'photo')} that couldn't be used ${failed.length === 1 ? 'was' : 'were'} left out.`, { ms: 5000, keep: true });
      }
      d.step = 'when';
      await persist();
      go('#/write/when');
    },
  });
  const render = () => {
    clear(list);
    d.photos.forEach((p, i) => list.append(photoCard(d, p, i, render)));
    const good = d.photos.filter((p) => p.state !== 'failed').length;
    counter.textContent = good ? `${plural(good, 'photo')} of ${core.LIMITS.photosMax}` : 'No photos yet.';
    const full = good >= core.LIMITS.photosMax;
    addBtn.disabled = full;
    camBtn.disabled = full;
  };
  listenWhileShown(root, 'ed:photos', render);
  render();
  sendPhotosSoon();
  return root;
}

function whenStep(d) {
  const t = today();
  const err = fieldError('f-when-error');
  const options = [];
  if (d.mode === 'edit' && d.editing.showUntil && d.editing.showUntil >= t) options.push(['keep', 'Keep the same date', `Until ${dayName(d.editing.showUntil, t)}`]);
  options.push(
    ['1w', 'For 1 week', `Until ${dayName(core.addDays(t, 7), t)}`],
    ['2w', 'For 2 weeks', `Until ${dayName(core.addDays(t, 14), t)}`],
    ['4w', 'For 4 weeks', `Until ${dayName(core.addDays(t, 28), t)}`],
    ['date', 'Until a date I choose', ''],
    ['forever', 'Until I take it down', 'It stays until you take it off the website'],
  );
  if (!options.some(([v]) => v === d.how)) d.how = '2w';
  const date = h('input', { type: 'date', id: 'f-until', class: 'ed-input ed-input--date', min: t, max: core.addDays(t, core.LIMITS.showMaxDays), value: d.untilDate && d.untilDate >= t ? d.untilDate : '' });
  const dateWords = h('p', { class: 'ed-hint', 'aria-live': 'polite' });
  const dateBox = h('div', { class: 'ed-datebox', hidden: d.how !== 'date' }, h('label', { class: 'ed-label', for: 'f-until', text: 'Show it until' }), date, dateWords);
  const showDate = () => { dateWords.textContent = core.isValidDate(date.value) ? `Until ${dayName(date.value, t)}, then it moves to "Earlier announcements".` : ''; };
  date.addEventListener('change', () => { d.untilDate = date.value; err.hidden = true; showDate(); saveSoon(); });
  date.addEventListener('input', () => { d.untilDate = date.value; showDate(); });
  showDate();
  const radios = h('div', { class: 'ed-choices', role: 'radiogroup', 'aria-label': 'How long to show it' },
    ...options.map(([value, label, sub]) => {
      const id = `how-${value}`;
      const input = h('input', { type: 'radio', name: 'how', id, value, checked: d.how === value });
      input.addEventListener('change', () => {
        d.how = value;
        dateBox.hidden = value !== 'date';
        err.hidden = true;
        saveSoon();
        if (value === 'date' && !date.value) setTimeout(() => { try { date.showPicker ? date.showPicker() : date.focus(); } catch { date.focus(); } }, 50);
      });
      return h('label', { class: 'ed-choice', for: id }, input, h('span', { class: 'ed-choice__text' }, h('strong', { text: label }), sub ? h('span', { text: sub }) : null));
    }));
  const pin = h('input', { type: 'checkbox', id: 'f-pin', checked: d.pinned });
  pin.addEventListener('change', () => { d.pinned = pin.checked; saveSoon(); });
  return stepFrame(d, 'when', {
    heading: 'How long should it show?',
    lead: 'After this, it moves to "Earlier announcements" by itself.',
    children: [radios, dateBox, err,
      h('label', { class: 'ed-choice ed-choice--check', for: 'f-pin' }, pin, h('span', { class: 'ed-choice__text' }, h('strong', { text: 'Keep it at the top' }), h('span', { text: 'For important news. It shows first, marked "Important".' })))],
    onNext: () => {
      if (d.how === 'date') {
        const v = date.value;
        if (!core.isValidDate(v)) { showError(err, 'Please choose a date.', date); return; }
        if (v < t) { showError(err, 'That date has already passed. Please choose today or a later date.', date); return; }
        if (v > core.addDays(t, core.LIMITS.showMaxDays)) { showError(err, 'That date is too far ahead. Please choose a date within two years.', date); return; }
        d.untilDate = v;
      }
      d.step = 'check';
      persist();
      go('#/write/check');
    },
  });
}

/* ───────────── The preview ───────────── */

function previewItem(d) {
  const t = today();
  const ready = d.photos.filter((p) => p.state === 'ready');
  const title = core.cleanTitle(d.title) || 'Your heading';
  return {
    id: 'preview',
    title,
    message: d.message,
    posted: d.mode === 'edit' ? d.editing.posted : t,
    updated: d.mode === 'edit' ? t : null,
    showUntil: showUntilOf(d) || null,
    pinned: !!d.pinned,
    hidden: false,
    photos: ready.map((p, i) => ({
      src: p.thumb || '', width: p.width || 4, height: p.height || 3, full: p.thumb || '',
      alt: core.cleanTitle(p.alt || '') || `${title}: photo${ready.length > 1 ? ` ${i + 1} of ${ready.length}` : ''}`,
    })),
  };
}

/** Taps inside the preview: photos open larger, links explain they work once it is live. */
function tamePreview(box) {
  box.addEventListener('click', (e) => {
    const a = e.target.closest('a, button[data-copy]');
    if (!a || !box.contains(a)) return;
    e.preventDefault();
    if (a.matches('[data-zoom]')) { zoom(a.getAttribute('data-full'), a.getAttribute('data-caption')); return; }
    toast('Buttons and links work once it is on the website.');
  });
}

function zoom(src, caption) {
  if (!src) return;
  const dialog = h('dialog', { class: 'ed-zoom', 'aria-label': 'Photo' },
    h('img', { src, alt: caption || '' }),
    btn('Close', { kind: 'secondary', iconName: 'close', onclick: () => { dialog.close(); dialog.remove(); } }));
  dialog.addEventListener('cancel', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

/** The preview, as it will look on the Announcements page or the home page, on a phone or a computer. */
export function previewBlock(item, { where = 'page', device = 'phone' } = {}) {
  const t = today();
  const inner = h('div', { class: 'ed-frame__inner' });
  if (where === 'home') {
    const first = item.photos[0];
    inner.append(h('div', { class: 'ed-site ed-site--home' },
      h('div', { class: 'ann-band__head' }, h('h3', { class: 'ed-site__h' }, icon('megaphone'), h('span', { text: 'Announcements' }))),
      h('ul', { class: 'ann-list', trustedHtml: core.renderHomeItem(item, { today: t, href: '#', icons: ICONS, thumb: first ? { src: first.src, width: first.width, height: first.height } : null }) })));
  } else {
    inner.append(h('div', { class: 'ed-site ed-site--page', trustedHtml: core.renderAnnouncement(item, { mode: 'list', today: t, heading: 'h3', href: '#', shareUrl: pageUrl('preview'), icons: ICONS }) }));
  }
  const frame = h('div', { class: `ed-frame ed-frame--${device}` }, inner);
  tamePreview(frame);
  if (device === 'computer') {
    const fit = () => {
      if (!frame.isConnected) return;
      const scale = Math.min(1, frame.clientWidth / 1000);
      inner.style.transform = `scale(${scale})`;
      frame.style.height = `${Math.ceil(inner.offsetHeight * scale)}px`;
    };
    requestAnimationFrame(fit);
    inner.querySelectorAll('img').forEach((img) => img.addEventListener('load', fit));
    window.addEventListener('resize', fit, { passive: true });
  }
  return frame;
}

function checkStep(d) {
  const t = today();
  const view = { where: 'page', device: 'phone' };
  const holder = h('div', { class: 'ed-preview' });
  const drawPreview = () => {
    clear(holder);
    holder.append(previewBlock(previewItem(d), view));
  };
  const tabs = (name, choices) => h('div', { class: 'ed-seg', role: 'group', 'aria-label': name },
    ...choices.map(([key, value, label, ic]) => {
      const b = h('button', { type: 'button', class: 'ed-seg__btn', 'aria-pressed': String(view[key] === value) }, icon(ic), h('span', { text: label }));
      b.addEventListener('click', () => {
        view[key] = value;
        b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        drawPreview();
      });
      return b;
    }));

  const payload = payloadOf(d);
  const { problems } = core.checkInput(payload, { today: t, allowPastShowUntil: d.how === 'keep' });
  const stepOf = { title: 'title', message: 'message', photos: 'photos', showUntil: 'when' };
  const busy = d.photos.filter((p) => p.state === 'preparing').length;
  const others = core.otherAccountNumbers(core.cleanMessage(d.message), CONFIG.account);
  const until = showUntilOf(d);
  const ready = d.photos.filter((p) => p.state === 'ready').length;

  const summary = h('ul', { class: 'ed-summary' },
    h('li', {}, icon('calendar'), h('span', { text: until ? `Shows until ${dayName(until, t)}` : 'Shows until you take it down' }), h('a', { href: '#/write/when', class: 'ed-summary__change', text: 'Change' })),
    h('li', {}, icon('star'), h('span', { text: d.pinned ? 'Kept at the top, marked "Important"' : 'Not kept at the top' }), h('a', { href: '#/write/when', class: 'ed-summary__change', text: 'Change' })),
    h('li', {}, icon('image'), h('span', { text: ready ? plural(ready, 'photo') : 'No photos' }), h('a', { href: '#/write/photos', class: 'ed-summary__change', text: 'Change' })),
    d.mode === 'edit' && d.hidden ? h('li', {}, icon('hide'), h('span', { text: 'It is taken down, so it will stay off the website. Use "Put it back" to show it again.' })) : null);

  const publishLabel = d.mode === 'edit' ? 'Save the changes' : 'Put it on the website';
  const publish = btn(busy ? 'Getting photos ready\u2026' : publishLabel, { kind: 'primary', iconName: 'send', cls: 'ed-btn--publish', attrs: { disabled: busy || problems.length ? '' : null } });
  publish.addEventListener('click', async () => {
    if (publish.disabled) return;
    publish.disabled = true;
    vibrate();
    if (navigator.onLine === false) {
      publish.disabled = false;
      await ask({ title: 'No internet connection', body: ['Your phone is not connected to the internet just now.', 'Your announcement is saved on this phone. When you have signal, come back here and tap the button again.'], buttons: [{ label: 'OK', value: true, kind: 'primary' }] });
      return;
    }
    await persist();
    startPublishing(d);
  });
  if (busy) {
    let done = false;
    listenWhileShown(publish, 'ed:photos', () => {
      if (!done && !d.photos.some((p) => p.state === 'preparing')) { done = true; render(); }
    });
  }

  const root = h('section', { class: 'ed-screen ed-step', 'data-step': 'check' },
    h('div', { class: 'ed-step__top' },
      h('p', { class: 'ed-progress' }, h('span', { class: 'ed-progress__text', text: `Step 5 of ${STEPS.length}` }),
        h('span', { class: 'ed-progress__dots', 'aria-hidden': 'true' }, ...STEPS.map((s, j) => h('span', { class: j < 4 ? 'is-done' : 'is-now' })))),
      h('button', { type: 'button', class: 'ed-linkbtn', onclick: leave }, icon('home'), h('span', { text: 'Stop for now' }))),
    d.mode === 'edit' ? h('p', { class: 'ed-editing' }, icon('edit'), h('span', { text: `Changing: ${d.editing.title}` })) : null,
    h('h2', { class: 'ed-h', text: 'Check it' }),
    h('p', { class: 'ed-lead', text: 'This is exactly how people will see it.' }),
    ...problems.map((p) => note('error', h('p', { text: p.message }), h('a', { href: `#/write/${stepOf[p.field] || 'title'}`, class: 'ed-note__link', text: 'Fix it' }))),
    others.length ? note('warn', h('p', { text: `This message has a bank account number that is not the church's: ${others.join(', ')}. Please be sure it is right.` })) : null,
    tabs('Where', [['where', 'page', 'Announcements', 'megaphone'], ['where', 'home', 'Home page', 'home']]),
    tabs('Screen', [['device', 'phone', 'Phone', 'phone'], ['device', 'computer', 'Computer', 'eye']]),
    holder,
    summary,
    !storageWorks ? note('warn', h('p', { text: 'This phone isn\'t letting the editor save your work. Please put it on the website before closing this page.' })) : null,
    h('div', { class: 'ed-bar ed-bar--publish' },
      btn('Back', { kind: 'secondary', iconName: 'prev', onclick: () => go('#/write/when') }),
      publish));
  drawPreview();
  return root;
}

let render = () => {};
export function setRenderer(fn) { render = fn; }

export async function writeScreen(step) {
  const d = await ensureDraft();
  if (!d) { go('#/', true); return null; }
  if (step !== d.step && STEPS.indexOf(step) > STEPS.indexOf(d.step) + 1 && !hasWork(d)) { go(`#/write/${d.step}`, true); return null; }
  if (step === 'check' && !core.cleanTitle(d.title)) { go('#/write/title', true); return null; }
  d.step = step;
  saveSoon();
  return { title: titleStep, message: messageStep, photos: photosStep, when: whenStep, check: checkStep }[step](d);
}

/* ───────────── Publishing and the live check ───────────── */

let run = null;   // the change on its way: { phase, ... }

function setPhase(patch) {
  run = { ...run, ...patch };
  if (run.job) settings.set('job', run.job);
  document.dispatchEvent(new CustomEvent('ed:publish'));
}

export function startPublishing(d) {
  run = { draft: d, phase: 'photos', sent: 0, toSend: 0, progress: 0, error: null };
  settings.set('job', { phase: 'sending', draftId: d.id, title: core.cleanTitle(d.title), kind: d.mode, at: Date.now() });
  go('#/publishing', true);
  publishDraft(d).catch(() => {});
}

/** For changes made straight from the manage screen (take down, put back, undo). */
export function watchChange(job) {
  run = { phase: 'live', job, started: Date.now() };
  settings.set('job', job);
  addPending(job);
  go('#/publishing');
  waitForLive().catch(() => {});
}

async function publishDraft(d) {
  try {
    // 1. Photos (after any that are being sent in the background)
    if (sending) await sending;
    const todo = d.photos.filter(needsSending);
    setPhase({ phase: 'photos', toSend: todo.length, sent: 0 });
    for (const p of todo) {
      await withRetry(() => sendPhoto(p, (f) => setPhase({ progress: f })));
      await persist();
      setPhase({ sent: run.sent + 1, progress: 0 });
    }
    // 2. Save
    setPhase({ phase: 'saving' });
    let res;
    for (let attempt = 1; ; attempt++) {
      try {
        res = d.mode === 'edit' ? await api().update(d.editing.id, payloadOf(d)) : await api().create(payloadOf(d));
        break;
      } catch (err) {
        if (!(err instanceof ApiProblem)) throw err;
        if (err.kind === 'busy' && attempt < 8) { await wait(3000); continue; }
        if (err.kind === 'photo-missing' && attempt < 4) {
          const which = err.data && Array.isArray(err.data.photos) && err.data.photos.length ? err.data.photos : null;
          const resend = d.photos.filter((p) => p.state === 'ready' && !p.existing && p.blob && (!which || which.includes(p.sha)));
          if (!resend.length) throw err;
          setPhase({ phase: 'photos', toSend: resend.length, sent: 0 });
          for (const p of resend) { p.uploadedAt = null; await withRetry(() => sendPhoto(p)); setPhase({ sent: run.sent + 1 }); }
          await persist();
          setPhase({ phase: 'saving' });
          continue;
        }
        if (['offline', 'timeout', 'server'].includes(err.kind) && attempt < 3) { await wait(2500 * attempt); continue; }
        if (err.kind === 'conflict' && d.mode === 'edit') {
          const decision = await resolveConflict(d, err.data && err.data.current);
          if (decision === 'mine') { d.editing.sha = err.data.current.sha; await persist(); continue; }
          if (decision === 'theirs') {
            await throwAwayDraft();
            if (err.data && err.data.current) putItem(err.data.current);
            run = null;
            go(`#/a/${d.editing.id}`, true);
            return;
          }
          throw new ApiProblem('conflict', 'Nothing was saved. Your changes are still on this phone.');
        }
        throw err;
      }
    }
    // 3. Saved: it is safe on the website's storage now.
    const item = res.item;
    putItem(item);
    const job = { id: item.id, version: item.version, hidden: !!item.hidden, title: item.title, kind: d.mode, savedAt: Date.now() };
    addPending(job);
    await throwAwayDraft();
    vibrate(60);
    setPhase({ phase: 'live', job, started: Date.now(), draft: null });
    await waitForLive();
  } catch (err) {
    if (handleSignedOut(err)) return;
    setPhase({ phase: 'failed', error: err instanceof ApiProblem ? err : new ApiProblem('server', 'Something unexpected went wrong. Your announcement is safe on this phone. Please try again.') });
  }
}

async function withRetry(fn) {
  for (let attempt = 1; ; attempt++) {
    try { return await fn(); } catch (err) {
      if (err instanceof ApiProblem && ['offline', 'timeout', 'server'].includes(err.kind) && attempt < 3) { await wait(2000 * attempt); continue; }
      throw err;
    }
  }
}

async function resolveConflict(d, current) {
  const theirs = current ? [h('p', { class: 'ed-hint', text: `Their version: "${current.title}"${current.hidden ? ' (taken down)' : ''}` })] : [];
  return ask({
    title: 'Someone else changed this',
    body: ['While you were working on it, someone else (probably David) changed this announcement.', 'Which one should the website show?', ...theirs],
    buttons: [{ label: 'Use my changes', value: 'mine', kind: 'primary' }, { label: 'Keep their version, throw mine away', value: 'theirs', kind: 'secondary' }, { label: 'Decide later', value: null, kind: 'ghost' }],
  });
}

let watching = null;
async function waitForLive() {
  if (watching) return watching;
  watching = (async () => {
    const job = run.job;
    if (state.practice) {
      await wait(1800);
      setPhase({ phase: 'done' });
      return;
    }
    const started = run.started || Date.now();
    let delay = 5000;
    while (run && run.job === job) {
      try {
        const live = await liveState();
        state.live = live;
        if (isLive(job, live)) {
          clearPending(job.id);
          settings.remove('job');
          vibrate([40, 60, 40]);
          setPhase({ phase: 'done' });
          return;
        }
      } catch { /* try again */ }
      if (Date.now() - started > 12 * 60e3 && run.phase !== 'slow') setPhase({ phase: 'slow' });
      setPhase({});
      await wait(delay);
      delay = Math.min(Math.round(delay * 1.25), 20000);
    }
  })();
  try { await watching; } finally { watching = null; }
}

function elapsed(ms) {
  const m = Math.floor(ms / 60000);
  return m < 1 ? 'less than a minute' : plural(m, 'minute');
}

export function publishingScreen() {
  const root = h('section', { class: 'ed-screen ed-publish', 'aria-live': 'polite' });
  if (!run) {
    const job = settings.get('job');
    if (job && job.id && job.phase !== 'sending') {
      run = { phase: 'live', job, started: job.savedAt || Date.now() };
      waitForLive().catch(() => {});
    } else if (job && job.phase === 'sending') {
      run = { phase: 'interrupted', job };
    } else {
      go('#/', true);
      return root;
    }
  }
  const draw = () => {
    clear(root);
    const r = run;
    if (!r) return;
    const title = (r.job && r.job.title) || (r.draft && core.cleanTitle(r.draft.title)) || '';
    const steps = (now) => h('ol', { class: 'ed-progress-steps' },
      ...[['photos', 'Sending the photos'], ['saving', 'Saving it'], ['live', 'Putting it on the website']].map(([k, label], i) => {
        const order = ['photos', 'saving', 'live', 'done'];
        const state_ = order.indexOf(now) > i ? 'is-done' : order.indexOf(now) === i ? 'is-now' : '';
        return h('li', { class: state_ }, state_ === 'is-done' ? icon('check') : h('span', { class: state_ === 'is-now' ? 'ed-spinner' : 'ed-dot', 'aria-hidden': 'true' }), h('span', { text: label }));
      }));
    if (r.phase === 'photos' || r.phase === 'saving') {
      add(root, [
        h('h2', { class: 'ed-h', text: 'Sending\u2026' }),
        title ? h('p', { class: 'ed-lead', text: `"${title}"` }) : null,
        steps(r.phase),
        r.phase === 'photos' && r.toSend ? h('div', { class: 'ed-meter' }, h('p', { text: `Photo ${Math.min(r.sent + 1, r.toSend)} of ${r.toSend}` }),
          h('progress', { max: '100', value: String(Math.round(((r.sent + (r.progress || 0)) / r.toSend) * 100)) })) : null,
        note('info', h('p', { text: 'Please keep this page open until it says "Saved". On a slow connection this can take a few minutes.' })),
      ]);
    } else if (r.phase === 'live' || r.phase === 'slow') {
      const took = Date.now() - (r.started || Date.now());
      add(root, [
        h('h2', { class: 'ed-h', text: r.job.hidden ? 'Saved. Taking it off the website\u2026' : 'Saved. Putting it on the website\u2026' }),
        title ? h('p', { class: 'ed-lead', text: `"${title}"` }) : null,
        steps('live'),
        r.phase === 'slow'
          ? note('warn', h('p', { text: 'This is taking longer than usual. Your change is saved and will appear by itself. If it isn\'t there within the hour, David has been emailed and will sort it out.' }))
          : note('ok', h('p', { text: `Your change is saved. The website usually updates within 2 to 4 minutes (it has been ${elapsed(took)}).` }), h('p', { text: 'You can close this page now if you like: it will still happen.' })),
        btn('Back to the start', { kind: 'secondary', iconName: 'home', onclick: () => go('#/') }),
      ]);
    } else if (r.phase === 'done') {
      const j = r.job;
      add(root, [
        h('div', { class: 'ed-done' }, icon('check', 'ed-done__icon'),
          h('h2', { class: 'ed-h', text: state.practice ? 'Done (practice)' : j.hidden ? 'It is off the website' : 'It is on the website' })),
        title ? h('p', { class: 'ed-lead', text: `"${title}"` }) : null,
        state.practice ? note('info', h('p', { text: 'This was practice, so nothing changed on the real website.' })) : null,
        !j.hidden && !state.practice ? linkBtn('See it on the website', `announcements/${j.id}.html`, { kind: 'primary', iconName: 'eye', external: true, cls: 'ed-btn--wide' }) : null,
        !j.hidden && !state.practice ? linkBtn('Share it on WhatsApp', whatsappLink(`${j.title}\n${pageUrl(j.id)}`), { kind: 'whatsapp', iconName: 'whatsapp', external: true, cls: 'ed-btn--wide' }) : null,
        !j.hidden && !state.practice ? btn('Copy the link', { kind: 'secondary', iconName: 'copy', cls: 'ed-btn--wide', onclick: async () => toast(await copyText(pageUrl(j.id)) ? 'Link copied. You can paste it into a message.' : 'The link could not be copied.') }) : null,
        btn('Back to the start', { kind: 'secondary', iconName: 'home', cls: 'ed-btn--wide', onclick: () => { run = null; go('#/'); } }),
      ]);
    } else if (r.phase === 'failed') {
      const e = r.error;
      add(root, [
        h('h2', { class: 'ed-h', text: 'Not sent yet' }),
        note('error', h('p', { text: e.message })),
        e.kind === 'invalid' && e.data && e.data.field ? linkBtn('Fix it', `#/write/${{ title: 'title', message: 'message', photos: 'photos', showUntil: 'when' }[e.data.field] || 'check'}`, { kind: 'primary', iconName: 'edit' }) : null,
        r.draft && e.kind !== 'invalid' ? btn('Try again', { kind: 'primary', iconName: 'refresh', cls: 'ed-btn--wide', onclick: () => startPublishing(r.draft) }) : null,
        r.draft ? linkBtn('Go back to the check screen', '#/write/check', { kind: 'secondary', iconName: 'prev', cls: 'ed-btn--wide' }) : null,
        state.help && state.help.whatsapp ? linkBtn(`WhatsApp ${state.help.name} for help`, whatsappLink(`Hello ${state.help.name}, the announcements editor says: ${e.message}`, state.help.whatsapp), { kind: 'whatsapp', iconName: 'whatsapp', external: true, cls: 'ed-btn--wide' }) : null,
      ]);
    } else if (r.phase === 'interrupted') {
      add(root, [
        h('h2', { class: 'ed-h', text: 'Not finished sending' }),
        note('warn', h('p', { text: 'The page was closed before your announcement finished sending. It is still saved on this phone.' })),
        btn('Send it now', { kind: 'primary', iconName: 'send', cls: 'ed-btn--wide', onclick: async () => { const d = await ensureDraft(); if (d) startPublishing(d); else { settings.remove('job'); run = null; go('#/', true); } } }),
        btn('Back to the start', { kind: 'secondary', iconName: 'home', cls: 'ed-btn--wide', onclick: () => { settings.remove('job'); run = null; go('#/'); } }),
      ]);
    }
  };
  listenWhileShown(root, 'ed:publish', draw);
  draw();
  return root;
}

export function isPublishing() { return !!run && ['photos', 'saving'].includes(run.phase); }
export { hasWork };
