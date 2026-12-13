/**
 * What the editor knows (who is using it, the list of announcements, the unfinished draft),
 * and moving between screens.
 */
import { core } from './ui.js';
import { createApi, createPracticeApi, liveState, ApiProblem } from './api.js';
import { settings } from './drafts.js';

const body = document.body;
export const CONFIG = {
  account: body.dataset.account || '',
  church: body.dataset.church || 'the church',
  siteUrl: location.origin,   // links to announcements always use the address the editor was opened on
  version: body.dataset.version || '',
};

export const STEPS = ['title', 'message', 'photos', 'when', 'check'];

export const state = {
  key: settings.get('key'),
  person: settings.get('person'),
  help: settings.get('help', { name: 'David', whatsapp: '' }),
  practice: settings.get('practice', false),
  dayOffset: 0,          // days between the phone's own date and the server's (in case the phone's clock is wrong)
  items: settings.get('lastList', null),
  itemsAt: settings.get('lastListAt', 0),
  live: null,
  draft: null,
  online: navigator.onLine !== false,
  installPrompt: null,
  signedOut: false,
};

let realApi = null;
let practiceApi = null;

/** Today in Lagos. The server's date wins, in case the phone's clock is wrong (kept as a difference, so it moves on at midnight). */
export function today() {
  const mine = core.todayInLagos(new Date());
  return state.dayOffset ? core.addDays(mine, state.dayOffset) : mine;
}

export function setServerToday(date) {
  if (core.isValidDate(date)) state.dayOffset = core.daysBetween(core.todayInLagos(new Date()), date);
}

export function api() {
  if (state.practice) {
    practiceApi = practiceApi || createPracticeApi(today, (state.person && state.person.name) || 'Pastor');
    return practiceApi;
  }
  realApi = realApi || createApi(() => state.key);
  return realApi;
}

export function setPractice(on) {
  state.practice = !!on;
  settings.set('practice', state.practice);
  if (!on) practiceApi = null;
  const badge = document.querySelector('[data-mode-badge]');
  if (badge) {
    badge.hidden = !on;
    badge.textContent = on ? 'Practice' : '';
  }
  document.body.classList.toggle('is-practice', !!on);
}

export const slot = () => (state.practice ? 'practice' : 'main');

/** Go to a screen. replace: don't leave the current screen in the back-button history. */
export function go(hash, replace = false) {
  // Already there (for example straight after setting up): draw the screen again.
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else if (replace) location.replace(hash);
  else location.hash = hash;
}

/** Called when the server says this phone is no longer allowed. */
export function signOut() {
  settings.remove('key');
  settings.remove('person');
  settings.remove('lastList');
  state.key = null;
  state.person = null;
  state.items = null;
  state.signedOut = true;
}

export function handleSignedOut(err) {
  if (err instanceof ApiProblem && err.kind === 'signed-out' && !state.practice) {
    signOut();
    go('#/', true);
    return true;
  }
  return false;
}

// Changes this phone has made, in order, so a list that was already on its way can't undo them.
let changeSeq = 0;
const changedAt = new Map();    // announcement id -> changeSeq when this phone last changed it

/** Fetch the list of announcements (and what is live) from the server. */
export async function refreshList() {
  const seq = changeSeq;
  const [list, live] = await Promise.allSettled([api().list(), state.practice ? Promise.resolve(null) : liveState()]);
  if (live.status === 'fulfilled') state.live = live.value;
  if (list.status === 'rejected') throw list.reason;
  // Anything changed on this phone after the list was asked for is newer than the list: keep it.
  const newer = (id) => (changedAt.get(id) || 0) > seq;
  const items = list.value.items.map((it) => (newer(it.id) && findItem(it.id)) || it);
  for (const [id] of changedAt) if (newer(id) && !items.some((i) => i.id === id) && findItem(id)) items.push(findItem(id));
  state.items = items;
  state.itemsAt = Date.now();
  setServerToday(list.value.today);
  if (!state.practice) {
    settings.set('lastList', state.items);
    settings.set('lastListAt', state.itemsAt);
  }
  return state.items;
}

/** An announcement's status today, worked out afresh (a list kept on the phone since yesterday may be out of date). */
export function withStatus(it) {
  return it && it.status !== 'broken' ? { ...it, status: core.statusOf(it, today()) } : it;
}

export function findItem(id) { return withStatus((state.items || []).find((i) => i.id === id) || null); }

/** Replace one announcement in the list after a change. */
export function putItem(item) {
  changeSeq += 1;
  changedAt.set(item.id, changeSeq);
  const list = state.items ? state.items.filter((i) => i.id !== item.id) : [];
  list.push(item);
  state.items = list;
  if (!state.practice) settings.set('lastList', list);
}

/* ───────────── Changes still on their way to the website ───────────── */

export function pendingJobs() { return state.practice ? [] : settings.get('pending', []); }

export function addPending(job) {
  const jobs = pendingJobs().filter((j) => j.id !== job.id);
  jobs.push(job);
  settings.set('pending', jobs.slice(-10));
}

export function clearPending(id) {
  settings.set('pending', pendingJobs().filter((j) => j.id !== id));
}

/** Is this change on the live website yet? */
export function isLive(job, live) {
  if (!live || !live.live) return false;
  const now = live.live[job.id];
  return job.hidden ? !now : now === job.version;
}

/** Address of an announcement on the website. */
export function pageUrl(id) { return `${CONFIG.siteUrl}/announcements/${id}.html`; }
