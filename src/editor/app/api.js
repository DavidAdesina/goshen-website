/**
 * Talking to the editor's server (api/ on AWS), with every failure turned into plain English.
 *
 * Also the pretend server used for practice: it behaves the same, but keeps everything on the
 * phone, so nothing reaches the website.
 */
import { core, randomId } from './ui.js';
import { toBase64 } from './photos.js';

export class ApiProblem extends Error {
  constructor(kind, message, { status = 0, data = null } = {}) {
    super(message);
    this.kind = kind;        // offline | timeout | server | signed-out | conflict | busy | photo-missing | invalid | gone | invite | not-allowed | too-many
    this.status = status;
    this.data = data;
  }
}

const SAFE = 'Your announcement is safe on this phone.';
const MESSAGES = {
  offline: `There's no internet connection just now. ${SAFE} Please try again when you have signal.`,
  unreachable: `The website couldn't be reached. ${SAFE} Please check your internet connection and try again.`,
  timeout: `The internet connection is very slow just now. ${SAFE} Please try again in a moment.`,
  server: `Something went wrong on the website's side. ${SAFE} Please try again in a few minutes. If it keeps happening, tell David.`,
  blocked: `The website refused that request just now. ${SAFE} Please wait a few minutes and try again. If it keeps happening, tell David.`,
  tooMany: 'That was a lot of tries in a short time. Please wait a minute, then try again.',
};

const KIND_BY_CODE = {
  'not-set-up': 'signed-out', 'signed-out': 'signed-out', conflict: 'conflict', busy: 'busy', 'photo-missing': 'photo-missing',
  invalid: 'invalid', gone: 'gone', 'invite-expired': 'invite', 'invite-used': 'invite', 'bad-code': 'invite',
  'not-allowed': 'not-allowed', 'last-admin': 'not-allowed', broken: 'broken', 'photo-lost': 'broken', 'no-version': 'gone',
  'bad-photo': 'bad-photo', 'photo-too-big': 'bad-photo',
};

function problemFrom(status, data) {
  const err = data && data.error;
  if (err && err.code) {
    const kind = KIND_BY_CODE[err.code] || (status >= 500 ? 'server' : 'server');
    return new ApiProblem(kind, err.message || MESSAGES.server, { status, data: err });
  }
  if (status === 429) return new ApiProblem('too-many', MESSAGES.tooMany, { status });
  // The website's firewall (too many tries, or something that looked like an attack) answers 403, which
  // CloudFront shows as its 'page not found' page (404), so neither carries a code.
  if (status === 403 || status === 404) return new ApiProblem('server', MESSAGES.blocked, { status });
  return new ApiProblem('server', MESSAGES.server, { status });
}

/**
 * The fingerprint (SHA-256) of what is sent. On the live site CloudFront signs each request to the
 * editor's server (AWS Origin Access Control), and AWS needs this fingerprint for requests that carry
 * something. Browsers only offer it on secure (https) pages; elsewhere (the demo on a home network) it is left out.
 */
async function bodyHash(text) {
  if (!(globalThis.crypto && crypto.subtle)) return null;
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}

/** One request to the server. */
async function request(method, path, { body, key, timeout = 30000 } = {}) {
  if (navigator.onLine === false) throw new ApiProblem('offline', MESSAGES.offline);
  const text = body !== undefined ? JSON.stringify(body) : undefined;
  const hash = text !== undefined ? await bodyHash(text) : null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { Accept: 'application/json', ...(key ? { 'X-Editor-Key': key } : {}), ...(text !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(hash ? { 'x-amz-content-sha256': hash } : {}) },
      body: text,
      cache: 'no-store',
      credentials: 'same-origin',
      signal: ctrl.signal,
    });
  } catch (err) {
    if (ctrl.signal.aborted) throw new ApiProblem('timeout', MESSAGES.timeout);
    throw new ApiProblem('offline', navigator.onLine === false ? MESSAGES.offline : MESSAGES.unreachable);
  } finally {
    clearTimeout(timer);
  }
  let data = null;
  const type = res.headers.get('content-type') || '';
  if (type.includes('application/json')) {
    try { data = await res.json(); } catch { data = null; }
  }
  if (!res.ok || !data || data.ok !== true) throw problemFrom(res.status, data);
  return data;
}

/** Sending a photo, with progress (fetch() can't report progress, so the older XMLHttpRequest is used). */
async function sendWithProgress(path, body, key, onProgress, timeout = 180000) {
  if (navigator.onLine === false) throw new ApiProblem('offline', MESSAGES.offline);
  const text = JSON.stringify(body);
  const hash = await bodyHash(text);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', path);
    xhr.timeout = timeout;
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Accept', 'application/json');
    if (key) xhr.setRequestHeader('X-Editor-Key', key);
    if (hash) xhr.setRequestHeader('x-amz-content-sha256', hash);
    if (onProgress) xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch { data = null; }
      if (xhr.status >= 200 && xhr.status < 300 && data && data.ok) resolve(data);
      else reject(problemFrom(xhr.status, data));
    };
    xhr.onerror = () => reject(new ApiProblem('offline', navigator.onLine === false ? MESSAGES.offline : MESSAGES.unreachable));
    xhr.ontimeout = () => reject(new ApiProblem('timeout', MESSAGES.timeout));
    xhr.send(text);
  });
}

/** The real server. */
export function createApi(getKey) {
  const k = () => getKey();
  const base = '/api/editor';
  return {
    practice: false,
    health: () => request('GET', `${base}/health`, { timeout: 12000 }),
    setup: (code, key, device) => request('POST', `${base}/setup`, { body: { code, key, device } }),
    me: () => request('GET', `${base}/me`, { key: k(), timeout: 20000 }),
    list: () => request('GET', `${base}/announcements`, { key: k() }),
    get: (id) => request('GET', `${base}/announcements/${encodeURIComponent(id)}`, { key: k() }),
    create: (payload) => request('POST', `${base}/announcements`, { key: k(), body: payload, timeout: 45000 }),
    update: (id, payload) => request('PUT', `${base}/announcements/${encodeURIComponent(id)}`, { key: k(), body: payload, timeout: 45000 }),
    history: (id) => request('GET', `${base}/announcements/${encodeURIComponent(id)}/history`, { key: k() }),
    version: (id, commit) => request('GET', `${base}/announcements/${encodeURIComponent(id)}/versions/${commit}`, { key: k() }),
    restore: (id, commit, baseSha) => request('POST', `${base}/announcements/${encodeURIComponent(id)}/restore`, { key: k(), body: { commit, baseSha }, timeout: 45000 }),
    async uploadPhoto(blob, onProgress) {
      return sendWithProgress(`${base}/photos`, { data: await toBase64(blob) }, k(), onProgress);
    },
    async photo(sha) {
      if (navigator.onLine === false) throw new ApiProblem('offline', MESSAGES.offline);
      let res;
      try {
        res = await fetch(`${base}/photos/${sha}`, { headers: { 'X-Editor-Key': k() }, cache: 'default' });
      } catch {
        throw new ApiProblem('offline', MESSAGES.unreachable);
      }
      if (!res.ok) throw new ApiProblem(res.status === 401 ? 'signed-out' : 'server', 'The photo could not be loaded.', { status: res.status });
      return res.blob();
    },
    people: () => request('GET', `${base}/people`, { key: k() }),
    invite: (name, role) => request('POST', `${base}/people`, { key: k(), body: { name, role } }),
    removePerson: (id) => request('DELETE', `${base}/people/${encodeURIComponent(id)}`, { key: k() }),
  };
}

/** What is on the live website now (made by the website build): { built, today, live: { id: version }, photos }. */
export async function liveState() {
  const res = await fetch(`announcements/live.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`live.json ${res.status}`);
  return res.json();
}

/* ───────────── Practice: a pretend server on the phone ───────────── */

function fakeSha() {
  const a = new Uint8Array(20);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function createPracticeApi(getToday, personName = 'Pastor') {
  const items = new Map();       // id -> { item, versions: [{ commit, date, action, by, item }] }
  const photos = new Map();      // sha -> Blob
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const today = () => getToday();
  const copy = (x) => JSON.parse(JSON.stringify(x));

  function record(item, action) {
    const entry = items.get(item.id) || { versions: [] };
    entry.item = item;
    entry.versions.unshift({ commit: fakeSha(), date: new Date().toISOString(), action, by: personName, item: copy(item) });
    items.set(item.id, entry);
  }

  function check(p, allowPast) {
    const { problems, value } = core.checkInput(p, { today: today(), allowPastShowUntil: allowPast });
    if (problems.length) throw new ApiProblem('invalid', problems[0].message, { status: 422, data: { field: problems[0].field } });
    return value;
  }

  function made(id, v, extra) {
    const item = {
      id, sha: fakeSha(), version: fakeSha().slice(0, 12), title: v.title, message: v.message, posted: extra.posted, updated: extra.updated || null,
      showUntil: v.showUntil, pinned: v.pinned, hidden: !!extra.hidden, by: personName,
      photos: (v.photos || []).map((p) => ({ file: `announcements/${id}-${p.sha.slice(0, 8)}.jpg`, alt: p.alt || '', sha: p.sha })),
    };
    item.status = core.statusOf(item, today());
    return item;
  }

  // One example, so there is something to practise "take it down" and "change it" on.
  const example = made(`${today()}-practice-example`, { title: 'Example: Thanksgiving service this Sunday', message: 'This is a practice announcement. Try changing it, or taking it down.\n\nNothing you do while practising goes on the website.', showUntil: core.addDays(today(), 14), pinned: false, photos: [] }, { posted: today() });
  record(example, 'new');

  return {
    practice: true,
    async health() { return { ok: true, today: today() }; },
    async me() { return { ok: true, person: { id: 'practice', name: personName, role: 'poster' }, today: today() }; },
    async list() { await wait(250); return { ok: true, today: today(), items: [...items.values()].map((e) => copy(e.item)) }; },
    async get(id) { const e = items.get(id); if (!e) throw new ApiProblem('gone', 'This announcement is no longer there.'); return { ok: true, item: copy(e.item) }; },
    async create(p) {
      await wait(900);
      const v = check(p, false);
      const already = [...items.values()].find((e) => e.ref === p.ref);
      if (already) return { ok: true, item: copy(already.item), already: true };
      let id = `${today()}-${core.slugify(v.title)}`;
      for (let n = 2; items.has(id); n++) id = `${today()}-${core.slugify(v.title)}-${n}`;
      const item = made(id, { ...v, photos: p.photos || [] }, { posted: today() });
      record(item, 'new');
      items.get(id).ref = p.ref;
      return { ok: true, item: copy(item) };
    },
    async update(id, p) {
      await wait(900);
      const e = items.get(id);
      if (!e) throw new ApiProblem('gone', 'This announcement is no longer there.');
      if (p.baseSha !== e.item.sha) throw new ApiProblem('conflict', 'Someone else changed this announcement while you were working on it.', { status: 409, data: { current: copy(e.item) } });
      const v = check(p, String(p.showUntil || '') === String(e.item.showUntil || ''));
      const before = e.item;
      const item = made(id, { ...v, photos: p.photos || [] }, { posted: before.posted, updated: today(), hidden: p.hidden === true });
      record(item, !before.hidden && item.hidden ? 'hide' : before.hidden && !item.hidden ? 'show' : 'edit');
      return { ok: true, item: copy(item) };
    },
    async history(id) {
      const e = items.get(id);
      if (!e) throw new ApiProblem('gone', 'This announcement is no longer there.');
      return { ok: true, versions: e.versions.map((v, i) => ({ commit: v.commit, date: v.date, current: i === 0, action: v.action, by: v.by })) };
    },
    async version(id, commit) {
      const v = (items.get(id) || { versions: [] }).versions.find((x) => x.commit === commit);
      if (!v) throw new ApiProblem('gone', 'That version could not be found.');
      return { ok: true, item: copy(v.item) };
    },
    async restore(id, commit, baseSha) {
      await wait(900);
      const e = items.get(id);
      const v = e && e.versions.find((x) => x.commit === commit);
      if (!v) throw new ApiProblem('gone', 'That version could not be found.');
      if (baseSha && baseSha !== e.item.sha) throw new ApiProblem('conflict', 'Someone else changed this announcement while you were working on it.', { status: 409, data: { current: copy(e.item) } });
      const item = { ...copy(v.item), sha: fakeSha(), version: fakeSha().slice(0, 12), updated: today() };
      item.status = core.statusOf(item, today());
      record(item, 'restore');
      return { ok: true, item: copy(item) };
    },
    async uploadPhoto(blob, onProgress) {
      for (let i = 1; i <= 4; i++) { await wait(120); if (onProgress) onProgress(i / 4); }
      const sha = fakeSha();
      photos.set(sha, blob);
      return { ok: true, sha, bytes: blob.size };
    },
    async photo(sha) {
      const b = photos.get(sha);
      if (!b) throw new ApiProblem('server', 'The photo could not be loaded.');
      return b;
    },
    async people() { throw new ApiProblem('not-allowed', 'People can\'t be changed while practising.'); },
    async invite() { throw new ApiProblem('not-allowed', 'People can\'t be changed while practising.'); },
    async removePerson() { throw new ApiProblem('not-allowed', 'People can\'t be changed while practising.'); },
    newRef: () => randomId(9),
  };
}
