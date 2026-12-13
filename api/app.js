'use strict';
/**
 * The announcements editor's server. Everything the Pastor's phone asks for comes through here.
 *
 * It runs on AWS Lambda behind the website's own address (goshenbiblelifeinternational.com/api/...),
 * and in the demo and the automatic tests on this computer. It:
 *   - checks the phone has been set up (a private key it was given by a setup link);
 *   - checks every announcement with the same rules as the website build (src/lib/announcements-core.js),
 *     so nothing it saves can break the website;
 *   - saves each change as one commit on GitHub, safely on top of anyone else's changes;
 *   - emails David about every change.
 *
 * Answers are JSON: { ok: true, ... } or { ok: false, error: { code, message } }, where message is
 * plain English the phone can show as it is.
 *
 * No answer uses 403 or 404: CloudFront turns those into the website's 'page not found' page for the
 * whole site (infra/cloudfront.tf), so 'not there' is 410 and 'not allowed' is 401. The phone goes by
 * the code in the answer, not the number.
 */
const crypto = require('node:crypto');
const path = require('node:path');
const yaml = require('js-yaml');
const core = require('../src/lib/announcements-core');
const files = require('./files');
const { cleanJpeg, PhotoError } = require('./jpeg');
const { GitHubError } = require('./github');

class ApiError extends Error {
  constructor(status, code, message, extra) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

const KEY_RE = /^[A-Za-z0-9_-]{43}$/;          // 32 random bytes, made on the phone
const CODE_RE = /^[A-Za-z0-9_-]{24,64}$/;      // setup link codes
const SHA_RE = /^[0-9a-f]{40}$/;
const REF_RE = /^[A-Za-z0-9_-]{8,64}$/;        // the phone's own name for a draft
const PERSON_ID_RE = /^[A-Za-z0-9_-]{4,32}$/;

const PHOTO_MAX_BYTES = 3.5 * 1024 * 1024;     // the phone sends about 1 MB at most
const PHOTO_MAX_EDGE = 8000;
const PHOTO_DAYS = 10;                         // a sent photo waits this long to be used
const INVITE_DAYS = 7;
const BODY_MAX = 6 * 1024 * 1024;
const FINISHED_LISTED = 60;                    // older finished announcements are left off the editor's list

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const randomId = (bytes) => crypto.randomBytes(bytes).toString('base64url');
const ANNS = 'content/announcements';
const IMAGES = 'content/images';

const SAFE_MESSAGES = {
  server: 'Something went wrong on the website\'s side. Your announcement is safe on this phone. Please try again in a few minutes.',
  github: 'The website\'s storage could not be reached just now. Your announcement is safe on this phone. Please try again in a few minutes.',
};

function json(status, data) {
  return { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(data) };
}

function header(req, name) {
  const h = req.headers || {};
  const v = h[name] ?? h[name.toLowerCase()] ?? Object.entries(h).find(([k]) => k.toLowerCase() === name)?.[1];
  return Array.isArray(v) ? v[0] : v;
}

function parseBody(req) {
  const raw = req.body;
  if (raw === undefined || raw === null || raw === '') return {};
  const text = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw);
  if (text.length > BODY_MAX) throw new ApiError(413, 'too-big', 'That was too much to send at once. Please try again.');
  try {
    const v = JSON.parse(text);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch { /* falls through */ }
  throw new ApiError(400, 'bad-request', 'The request was not understood. Please try again.');
}

/** Two versions of an announcement say the same thing (ignoring dates the server sets). */
function sameContent(a, b) {
  return a.title === b.title && a.message === b.message && (a.showUntil || null) === (b.showUntil || null) &&
    !!a.pinned === !!b.pinned && !!a.hidden === !!b.hidden && a.photos.length === b.photos.length &&
    a.photos.every((p, i) => p.sha === b.photos[i].sha && (p.alt || '') === (b.photos[i].alt || ''));
}

/** What kind of change this is, in the words used in emails and the history list. */
function kindOfChange(before, after) {
  if (!before.hidden && after.hidden) return 'hide';
  if (before.hidden && !after.hidden) return 'show';
  return 'edit';
}

const ACTION_WORDS = {
  new: { verb: 'New announcement', did: 'put a new announcement on the website' },
  edit: { verb: 'Change', did: 'changed an announcement' },
  hide: { verb: 'Take down', did: 'took an announcement off the website' },
  show: { verb: 'Put back', did: 'put an announcement back on the website' },
  restore: { verb: 'Go back to an earlier version of', did: 'went back to an earlier version of an announcement' },
};

function commitMessage(action, title, person) {
  const w = ACTION_WORDS[action];
  const t = title.length > 60 ? `${title.slice(0, 57)}...` : title;
  return `Announcements: ${w.verb.toLowerCase()} "${t}"\n\n${person.name} ${w.did}, using the announcements editor.\n\nEditor-Action: ${action}\nEditor-Person: ${person.name}\n`;
}

function readTrailers(message) {
  const action = /^Editor-Action: *([a-z]+)\s*$/m.exec(message);
  const by = /^Editor-Person: *(.+?)\s*$/m.exec(message);
  return { action: action ? action[1] : null, by: by ? by[1] : null };
}

function createApp({ github, store, notify = async () => {}, config = {}, clock = () => new Date(), log = console }) {
  const siteUrl = String(config.siteUrl || '').replace(/\/$/, '');
  const today = () => core.todayInLagos(clock());
  const nowSec = () => Math.floor(clock().getTime() / 1000);
  const iso = () => clock().toISOString();
  let snapCache = null;

  /* ───────────── Reading what is on GitHub ───────────── */

  async function snapshotAt(commit) {
    if (snapCache && snapCache.commit === commit) return snapCache;
    const snap = await github.snapshot(commit);
    snapCache = snap;
    return snap;
  }

  /** The announcement files in a snapshot, each read and checked. */
  function entriesOf(snap) {
    if (!snap._entries) {
      snap._entries = snap.files.map((f) => {
        const id = f.name.replace(/\.md$/, '');
        const { item, problems } = files.parseFile(id, f.text);
        return { id, sha: f.sha, text: f.text, item, problems };
      });
    }
    return snap._entries;
  }

  function officialAccount(snap) {
    try {
      const s = yaml.load(snap.settingsText || '') || {};
      return String((s.giving && s.giving.accountNumber) || '');
    } catch { return ''; }
  }

  function photoSha(snap, file) { return snap.photos.get(path.posix.basename(file)) || null; }

  /** An announcement as the phone gets it. */
  function publicItem(entry, snap, t) {
    if (!entry.item) return { id: entry.id, sha: entry.sha, title: entry.id, status: 'broken', problems: entry.problems, photos: [] };
    const a = entry.item;
    return {
      id: entry.id, sha: entry.sha, version: files.versionOf(entry.text),
      title: a.title, message: a.message, posted: a.posted, updated: a.updated, showUntil: a.showUntil,
      pinned: a.pinned, hidden: a.hidden, by: a.by,
      status: entry.problems.length ? 'broken' : core.statusOf(a, t),
      problems: entry.problems,
      photos: a.photos.map((p) => ({ file: p.file, alt: p.alt, sha: photoSha(snap, p.file) })),
    };
  }

  /** The item made from a file we have just written (its "sha" is worked out the way git does). */
  function itemFromText(id, text, photosWithSha, t) {
    const { item, problems } = files.parseFile(id, text);
    return {
      id, sha: files.gitBlobSha(text), version: files.versionOf(text),
      title: item.title, message: item.message, posted: item.posted, updated: item.updated, showUntil: item.showUntil,
      pinned: item.pinned, hidden: item.hidden, by: item.by, status: core.statusOf(item, t), problems,
      photos: item.photos.map((p) => ({ file: p.file, alt: p.alt, sha: (photosWithSha.find((x) => x.file === p.file) || {}).sha || null })),
    };
  }

  /* ───────────── Who is asking ───────────── */

  async function authenticate(req) {
    const key = header(req, 'x-editor-key');
    if (!key || !KEY_RE.test(key)) throw new ApiError(401, 'not-set-up', 'This phone is not set up to post announcements yet.');
    const rec = await store.get(`key#${sha256(key)}`);
    if (!rec) throw new ApiError(401, 'signed-out', 'This phone is no longer set up to post announcements.');
    if (!rec.lastUsed || Date.parse(rec.lastUsed) < clock().getTime() - 3600e3) {
      try { await store.update(rec.pk, { lastUsed: iso() }); } catch { /* not important */ }
    }
    return rec;
  }

  function requireAdmin(person) {
    if (person.role !== 'admin') throw new ApiError(401, 'not-allowed', 'Only David (or someone he chooses) can do this.');
  }

  const publicPerson = (p) => ({ id: p.id, name: p.name, role: p.role });

  async function helpInfo() {
    const h = await store.get('config#help');
    return { name: (h && h.name) || config.helpName || 'David', whatsapp: (h && h.whatsapp) || '' };
  }

  /* ───────────── Setting up a phone ───────────── */

  async function setup(req) {
    const b = parseBody(req);
    const code = String(b.code || '');
    const key = String(b.key || '');
    if (!CODE_RE.test(code)) throw new ApiError(400, 'bad-code', 'This setup link is not complete. Please open the whole link from WhatsApp again.');
    if (!KEY_RE.test(key)) throw new ApiError(400, 'bad-request', 'Something went wrong on this phone. Please open the setup link again.');
    const pk = `invite#${sha256(code)}`;
    const keyHash = sha256(key);
    let inv = await store.get(pk);
    if (!inv) throw new ApiError(410, 'invite-expired', 'This setup link has expired or was cancelled. Please ask David to send a new one.');
    if (!inv.usedBy) {
      const claimed = await store.update(pk, { usedBy: keyHash, usedAt: iso() }, { onlyIf: { usedBy: undefined } });
      if (!claimed) inv = await store.get(pk);
      else inv.usedBy = keyHash;
    }
    // The same phone may ask twice (if the answer got lost on a weak signal): that's fine.
    if (!inv || inv.usedBy !== keyHash) throw new ApiError(410, 'invite-used', 'This setup link has already been used on another phone. Please ask David to send a new one.');
    let person = await store.get(`key#${keyHash}`);
    if (!person) {
      person = {
        pk: `key#${keyHash}`, id: randomId(6), name: inv.name, role: inv.role === 'admin' ? 'admin' : 'poster',
        device: core.cleanTitle(b.device).slice(0, 80) || 'Phone', added: iso(), lastUsed: iso(), invitedBy: inv.by || '',
      };
      await store.put(person);
      await notify(`Goshen editor: ${person.name} has set up a phone`,
        `${person.name} opened their setup link and can now post announcements (${person.device}).\n\n` +
        `If you didn't expect this, remove them in the editor (People) or with: node tools/editor-admin.mjs people`);
    }
    return json(200, { ok: true, person: publicPerson(person), help: await helpInfo(), today: today() });
  }

  /* ───────────── Announcements ───────────── */

  async function list() {
    const h = await github.head();
    const snap = await snapshotAt(h.commit);
    const t = today();
    const items = entriesOf(snap).map((e) => publicItem(e, snap, t));
    const finished = core.sortFinished(items.filter((i) => i.status === 'finished')).slice(FINISHED_LISTED).map((i) => i.id);
    return json(200, { ok: true, today: t, commit: h.commit, items: items.filter((i) => !finished.includes(i.id)) });
  }

  async function getOne(id) {
    const h = await github.head();
    const snap = await snapshotAt(h.commit);
    const entry = entriesOf(snap).find((e) => e.id === id);
    if (!entry) throw new ApiError(410, 'gone', 'This announcement is no longer there. It may have been removed on the computer.');
    return json(200, { ok: true, today: today(), item: publicItem(entry, snap, today()) });
  }

  function checkPhotoList(list) {
    if (list === undefined || list === null) return [];
    if (!Array.isArray(list)) throw new ApiError(400, 'bad-request', 'The photos were not sent properly. Please try again.');
    if (list.length > core.LIMITS.photosMax) throw new ApiError(422, 'invalid', `Please use no more than ${core.LIMITS.photosMax} photos in one announcement.`, { field: 'photos' });
    const seen = new Set();
    return list.map((p, i) => {
      const sha = String((p && p.sha) || '').toLowerCase();
      if (!SHA_RE.test(sha)) throw new ApiError(422, 'invalid', `Photo ${i + 1} did not send properly. Please remove it and add it again.`, { field: 'photos' });
      if (seen.has(sha)) throw new ApiError(422, 'invalid', `Photo ${i + 1} is in the announcement twice. Please remove one of them.`, { field: 'photos' });
      seen.add(sha);
      const alt = core.cleanTitle(p.alt);
      if (core.letters(alt) > core.LIMITS.altMax) throw new ApiError(422, 'invalid', `The words about photo ${i + 1} are too long. Please keep them under ${core.LIMITS.altMax} letters.`, { field: 'photos' });
      return { sha, alt };
    });
  }

  /** New photos must have been sent through this editor first (so they were checked and cleaned). */
  async function checkSent(shas) {
    const missing = [];
    for (const sha of shas) if (!(await store.get(`photo#${sha}`))) missing.push(sha);
    if (missing.length) throw new ApiError(422, 'photo-missing', 'Some photos need to be sent again.', { photos: missing });
  }

  function invalid(problems) {
    return new ApiError(422, 'invalid', problems[0].message, { field: problems[0].field, problems });
  }

  function accountWarning(text, official) {
    const others = core.otherAccountNumbers(text, official);
    return others.length
      ? `\n\nPLEASE CHECK: the message has a bank account number that is not the church's (${others.join(', ')}). ` +
        'If the Pastor did not mean to post it, take the announcement down in the editor straight away.'
      : '';
  }

  function emailAbout(action, item, person, official) {
    const link = siteUrl ? `${siteUrl}/announcements/${item.id}.html` : `announcements/${item.id}.html`;
    const until = item.showUntil ? `Showing until ${core.formatLong(item.showUntil)}.` : 'Showing until it is taken down.';
    const lines = [
      `${person.name} ${ACTION_WORDS[action].did}:`,
      '',
      `"${item.title}"`,
      item.hidden ? 'It is now off the website.' : `${until}${item.pinned ? ' Kept at the top.' : ''} ${item.photos.length} photo${item.photos.length === 1 ? '' : 's'}.`,
      '',
      item.hidden ? '' : `It will be on the website in a few minutes: ${link}`,
      '',
      core.excerpt(item.message, 600),
    ];
    return {
      subject: `Goshen website: ${person.name} - ${ACTION_WORDS[action].verb.toLowerCase()} "${item.title}"`,
      text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + accountWarning(item.message, official) +
        '\n\nTo undo it: open the announcements editor, tap the announcement, then "Earlier versions" or "Take it down".',
    };
  }

  async function create(person, b) {
    const t = today();
    const { problems, value } = core.checkInput(b, { today: t });
    if (problems.length) throw invalid(problems);
    const photos = checkPhotoList(b.photos);
    const ref = REF_RE.test(String(b.ref || '')) ? String(b.ref) : null;
    await checkSent(photos.map((p) => p.sha));

    // The same draft sent twice (a weak signal, a double tap) must only ever make one announcement.
    const lock = ref ? `lock#${ref}` : null;
    if (lock && !(await store.put({ pk: lock, ttl: nowSec() + 120 }, { onlyIfNew: true }))) {
      throw new ApiError(409, 'busy', 'This announcement is already being saved. Please wait a moment.');
    }
    let out;
    let official = '';
    try {
      out = await github.commit(async (snap) => {
        official = officialAccount(snap);
        const already = ref && entriesOf(snap).find((e) => e.item && e.item.ref === ref);
        if (already) return { unchanged: true, result: { id: already.id, text: already.text, photos: already.item.photos.map((p) => ({ file: p.file, sha: photoSha(snap, p.file) })) } };
        const base = `${t}-${core.slugify(value.title)}`;
        const taken = new Set(snap.files.map((f) => f.name.replace(/\.md$/, '')));
        let id = base;
        for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
        const withFiles = photos.map((p) => ({ file: core.photoFile(id, p.sha), alt: p.alt, sha: p.sha }));
        const text = files.toFile({ title: value.title, posted: t, showUntil: value.showUntil, pinned: value.pinned, photos: withFiles, by: person.name, ref, message: value.message });
        return {
          entries: [{ path: `${ANNS}/${id}.md`, content: text }, ...withFiles.map((p) => ({ path: `${IMAGES}/${p.file}`, sha: p.sha }))],
          message: commitMessage('new', value.title, person),
          result: { id, text, photos: withFiles },
        };
      });
    } finally {
      if (lock) await store.remove(lock).catch(() => {});
    }
    const item = itemFromText(out.result.id, out.result.text, out.result.photos, t);
    if (!out.unchanged) {
      const mail = emailAbout('new', item, person, official);
      await notify(mail.subject, mail.text);
    }
    return json(out.unchanged ? 200 : 201, { ok: true, item, commit: out.commit, already: !!out.unchanged });
  }

  async function update(person, id, b) {
    const baseSha = String(b.baseSha || '').toLowerCase();
    if (!SHA_RE.test(baseSha)) throw new ApiError(400, 'bad-request', 'The request was not understood. Please try again.');
    const photos = checkPhotoList(b.photos);
    const hidden = b.hidden === true;
    const t = today();
    let official = '';
    const out = await github.commit(async (snap) => {
      official = officialAccount(snap);
      const all = entriesOf(snap);
      const entry = all.find((e) => e.id === id);
      if (!entry) throw new ApiError(410, 'gone', 'This announcement is no longer there. It may have been removed on the computer.');
      if (!entry.item || entry.problems.length) throw new ApiError(409, 'broken', 'This announcement was changed on the computer and needs fixing there first. Please ask David.');
      const cur = entry.item;
      const { problems, value } = core.checkInput(b, { today: t, allowPastShowUntil: String(b.showUntil || '') === String(cur.showUntil || '') });
      if (problems.length) throw invalid(problems);
      const existing = cur.photos.map((p) => ({ file: p.file, alt: p.alt, sha: photoSha(snap, p.file) }));
      const before = { title: cur.title, message: cur.message, showUntil: cur.showUntil, pinned: cur.pinned, hidden: cur.hidden, photos: existing.map((p) => ({ sha: p.sha, alt: p.alt })) };
      const after = { title: value.title, message: value.message, showUntil: value.showUntil, pinned: value.pinned, hidden, photos };
      // Asked twice (the first answer was lost)? It is already saved.
      if (sameContent(before, after)) return { unchanged: true, result: { text: entry.text, photos: existing, action: 'edit' } };
      if (entry.sha !== baseSha) {
        throw new ApiError(409, 'conflict', 'Someone else changed this announcement while you were working on it.', { current: publicItem(entry, snap, t) });
      }
      const kept = new Map(existing.filter((p) => p.sha).map((p) => [p.sha, p]));
      await checkSent(photos.filter((p) => !kept.has(p.sha)).map((p) => p.sha));
      const withFiles = photos.map((p) => (kept.has(p.sha)
        ? { file: kept.get(p.sha).file, alt: p.alt, sha: p.sha, added: false }
        : { file: core.photoFile(id, p.sha), alt: p.alt, sha: p.sha, added: true }));
      const usedElsewhere = new Set(all.filter((e) => e.id !== id && e.item).flatMap((e) => e.item.photos.map((p) => p.file)));
      const dropped = existing.filter((p) => p.sha && !withFiles.some((w) => w.file === p.file) && !usedElsewhere.has(p.file));
      const wordsChanged = before.title !== after.title || before.message !== after.message ||
        before.photos.length !== after.photos.length || before.photos.some((p, i) => p.sha !== after.photos[i].sha);
      const text = files.toFile({
        title: value.title, posted: cur.posted, updated: wordsChanged ? t : cur.updated, showUntil: value.showUntil,
        pinned: value.pinned, hidden, photos: withFiles, by: cur.by, ref: cur.ref, message: value.message,
      });
      const action = kindOfChange(before, after);
      return {
        entries: [
          { path: `${ANNS}/${id}.md`, content: text },
          ...withFiles.filter((p) => p.added).map((p) => ({ path: `${IMAGES}/${p.file}`, sha: p.sha })),
          ...dropped.map((p) => ({ path: `${IMAGES}/${p.file}`, remove: true })),
        ],
        message: commitMessage(action, value.title, person),
        result: { text, photos: withFiles, action },
      };
    });
    const item = itemFromText(id, out.result.text, out.result.photos, t);
    if (!out.unchanged) {
      const mail = emailAbout(out.result.action, item, person, official);
      await notify(mail.subject, mail.text);
    }
    return json(200, { ok: true, item, commit: out.commit, already: !!out.unchanged });
  }

  async function history(id) {
    const commits = await github.history(id);
    if (!commits.length) throw new ApiError(410, 'gone', 'This announcement is no longer there.');
    return json(200, {
      ok: true,
      versions: commits.map((c, i) => {
        const tr = readTrailers(c.message);
        return { commit: c.commit, date: c.date, current: i === 0, action: tr.action || 'computer', by: tr.by || c.author || 'Someone' };
      }),
    });
  }

  async function oldVersion(id, commit) {
    if (!SHA_RE.test(commit)) throw new ApiError(400, 'bad-request', 'The request was not understood.');
    const old = await github.fileAt(commit, id);
    if (old.text === null) throw new ApiError(410, 'no-version', 'That version could not be found.');
    const { item, problems } = files.parseFile(id, old.text);
    if (!item || problems.length) throw new ApiError(409, 'broken', 'That earlier version cannot be used. Please ask David.');
    const photos = item.photos.map((p) => ({ file: p.file, alt: p.alt, sha: old.photos.get(path.posix.basename(p.file)) || null }));
    return { item, photos, text: old.text };
  }

  async function versionAt(id, commit) {
    const v = await oldVersion(id, commit);
    const t = today();
    return json(200, { ok: true, item: { id, ...v.item, photos: v.photos, status: core.statusOf(v.item, t), version: files.versionOf(v.text) } });
  }

  async function restore(person, id, b) {
    const commit = String(b.commit || '').toLowerCase();
    const baseSha = b.baseSha ? String(b.baseSha).toLowerCase() : null;
    const v = await oldVersion(id, commit);
    if (v.photos.some((p) => !p.sha)) throw new ApiError(409, 'photo-lost', 'A photo from that version is missing, so it cannot be brought back. Please ask David.');
    const t = today();
    let official = '';
    const out = await github.commit(async (snap) => {
      official = officialAccount(snap);
      const all = entriesOf(snap);
      const entry = all.find((e) => e.id === id);
      const cur = entry && entry.item;
      const existing = cur ? cur.photos.map((p) => ({ file: p.file, alt: p.alt, sha: photoSha(snap, p.file) })) : [];
      const after = { title: v.item.title, message: v.item.message, showUntil: v.item.showUntil, pinned: v.item.pinned, hidden: v.item.hidden, photos: v.photos.map((p) => ({ sha: p.sha, alt: p.alt })) };
      if (cur) {
        const before = { title: cur.title, message: cur.message, showUntil: cur.showUntil, pinned: cur.pinned, hidden: cur.hidden, photos: existing.map((p) => ({ sha: p.sha, alt: p.alt })) };
        if (sameContent(before, after)) return { unchanged: true, result: { text: entry.text, photos: existing } };
        if (baseSha && entry.sha !== baseSha) throw new ApiError(409, 'conflict', 'Someone else changed this announcement while you were working on it.', { current: publicItem(entry, snap, t) });
      }
      const usedElsewhere = new Set(all.filter((e) => e.id !== id && e.item).flatMap((e) => e.item.photos.map((p) => p.file)));
      const dropped = existing.filter((p) => p.sha && !v.photos.some((w) => w.file === p.file) && !usedElsewhere.has(p.file));
      const text = files.toFile({ ...v.item, updated: t, ref: (cur && cur.ref) || v.item.ref, by: (cur && cur.by) || v.item.by });
      return {
        entries: [
          { path: `${ANNS}/${id}.md`, content: text },
          ...v.photos.filter((p) => photoSha(snap, p.file) !== p.sha).map((p) => ({ path: `${IMAGES}/${p.file}`, sha: p.sha })),
          ...dropped.map((p) => ({ path: `${IMAGES}/${p.file}`, remove: true })),
        ],
        message: commitMessage('restore', v.item.title, person),
        result: { text, photos: v.photos },
      };
    });
    const item = itemFromText(id, out.result.text, out.result.photos, t);
    if (!out.unchanged) {
      const mail = emailAbout('restore', item, person, official);
      await notify(mail.subject, mail.text);
    }
    return json(200, { ok: true, item, commit: out.commit, already: !!out.unchanged });
  }

  /* ───────────── Photos ───────────── */

  async function uploadPhoto(person, b) {
    const data = typeof b.data === 'string' ? b.data.replace(/\s+/g, '') : '';
    if (!data || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
      throw new ApiError(400, 'bad-photo', 'The photo did not arrive properly. Please try again.');
    }
    const buf = Buffer.from(data, 'base64');
    if (buf.length > PHOTO_MAX_BYTES) throw new ApiError(413, 'photo-too-big', 'This photo is too big to send. Please remove it and add it again.');
    let photo;
    try {
      photo = cleanJpeg(buf);
    } catch (err) {
      if (err instanceof PhotoError) throw new ApiError(422, 'bad-photo', err.message);
      throw err;
    }
    if (photo.width > PHOTO_MAX_EDGE || photo.height > PHOTO_MAX_EDGE) throw new ApiError(422, 'bad-photo', 'This photo is too large. Please remove it and add it again.');
    if (photo.width < 16 || photo.height < 16) throw new ApiError(422, 'bad-photo', 'This photo is too small to see.');
    const sha = files.gitBlobSha(photo.data);
    const known = await store.get(`photo#${sha}`);
    if (!known || known.ttl < nowSec() + 3 * 86400) {
      const made = await github.createBlob(photo.data);
      if (made !== sha) log.warn(JSON.stringify({ event: 'blob-sha-differs', expected: sha, got: made }));
      await store.put({ pk: `photo#${sha}`, width: photo.width, height: photo.height, bytes: photo.data.length, by: person.id, at: iso(), ttl: nowSec() + PHOTO_DAYS * 86400 });
    }
    return json(201, { ok: true, sha, width: photo.width, height: photo.height, bytes: photo.data.length });
  }

  async function readPhoto(sha) {
    if (!SHA_RE.test(sha)) throw new ApiError(410, 'not-found', 'That photo was not found.');
    let buf;
    try {
      buf = await github.readBlob(sha);
    } catch (err) {
      if (err.status === 404 || err.status === 422) throw new ApiError(410, 'not-found', 'That photo was not found.');
      throw err;
    }
    const type = buf[0] === 0x89 ? 'image/png' : buf.slice(8, 12).toString('latin1') === 'WEBP' ? 'image/webp' : 'image/jpeg';
    return { status: 200, headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' }, body: buf };
  }

  /* ───────────── People (David only) ───────────── */

  async function people(me) {
    const devices = await store.list('key#');
    const invites = await store.list('invite#');
    return json(200, {
      ok: true,
      people: devices.sort((a, b) => String(a.added).localeCompare(String(b.added)))
        .map((d) => ({ id: d.id, name: d.name, role: d.role, device: d.device, added: d.added, lastUsed: d.lastUsed, you: d.pk === me.pk })),
      invites: invites.filter((i) => !i.usedBy).sort((a, b) => String(a.created).localeCompare(String(b.created)))
        .map((i) => ({ id: i.id, name: i.name, role: i.role, created: i.created, expires: new Date(i.ttl * 1000).toISOString() })),
    });
  }

  async function invite(me, b) {
    const name = core.cleanTitle(b.name);
    if (!name || core.letters(name) > 40) throw new ApiError(422, 'invalid', 'Please write who this is for (up to 40 letters), for example "Church secretary".', { field: 'name' });
    const role = b.role === 'admin' ? 'admin' : 'poster';
    const code = randomId(24);
    const id = randomId(6);
    const ttl = nowSec() + INVITE_DAYS * 86400;
    await store.put({ pk: `invite#${sha256(code)}`, id, name, role, by: me.name, created: iso(), ttl });
    await notify(`Goshen editor: setup link made for ${name}`,
      `${me.name} made a setup link for "${name}" (${role === 'admin' ? 'can post and add people' : 'can post announcements'}). It works once, for ${INVITE_DAYS} days.`);
    return json(201, { ok: true, invite: { id, name, role, code, expires: new Date(ttl * 1000).toISOString() } });
  }

  async function removePerson(me, id) {
    if (!PERSON_ID_RE.test(id)) throw new ApiError(410, 'not-found', 'That person is not on the list any more.');
    const devices = await store.list('key#');
    const target = devices.find((d) => d.id === id);
    if (target) {
      if (target.role === 'admin' && devices.filter((d) => d.role === 'admin').length <= 1) {
        throw new ApiError(409, 'last-admin', 'This is the only phone that can add people, so it can\'t be removed.');
      }
      await store.remove(target.pk);
      await notify(`Goshen editor: ${target.name} removed`, `${me.name} removed ${target.name} (${target.device}). That phone can no longer post announcements.`);
      return json(200, { ok: true, removed: 'person', you: target.pk === me.pk });
    }
    const inv = (await store.list('invite#')).find((i) => i.id === id);
    if (inv) {
      await store.remove(inv.pk);
      return json(200, { ok: true, removed: 'invite' });
    }
    throw new ApiError(410, 'not-found', 'That person is not on the list any more.');
  }

  /* ───────────── Routing ───────────── */

  async function route(req, ctx) {
    const method = String(req.method || 'GET').toUpperCase();
    const p = String(req.path || '').replace(/\/+$/, '');
    const m = /^\/api\/editor(\/.*)?$/.exec(p);
    if (!m) throw new ApiError(410, 'not-found', 'There is nothing here.');
    const parts = (m[1] || '').split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return ''; } });
    const [a, b2, c, d] = parts;
    const n = parts.length;

    if (a === 'health' && n === 1 && method === 'GET') return json(200, { ok: true, today: today() });
    if (a === 'setup' && n === 1 && method === 'POST') return setup(req);

    const person = await authenticate(req);
    ctx.person = person.id;
    if (a === 'me' && n === 1 && method === 'GET') return json(200, { ok: true, person: publicPerson(person), help: await helpInfo(), today: today(), limits: core.LIMITS });

    if (a === 'announcements') {
      if (n === 1 && method === 'GET') return list();
      if (n === 1 && method === 'POST') return create(person, parseBody(req));
      if (!core.isValidId(b2)) throw new ApiError(410, 'gone', 'This announcement is no longer there.');
      if (n === 2 && method === 'GET') return getOne(b2);
      if (n === 2 && method === 'PUT') return update(person, b2, parseBody(req));
      if (n === 3 && c === 'history' && method === 'GET') return history(b2);
      if (n === 4 && c === 'versions' && method === 'GET') return versionAt(b2, String(d).toLowerCase());
      if (n === 3 && c === 'restore' && method === 'POST') return restore(person, b2, parseBody(req));
    }
    if (a === 'photos') {
      if (n === 1 && method === 'POST') return uploadPhoto(person, parseBody(req));
      if (n === 2 && method === 'GET') return readPhoto(String(b2).toLowerCase());
    }
    if (a === 'people') {
      requireAdmin(person);
      if (n === 1 && method === 'GET') return people(person);
      if (n === 1 && method === 'POST') return invite(person, parseBody(req));
      if (n === 2 && method === 'DELETE') return removePerson(person, b2);
    }
    throw new ApiError(410, 'not-found', 'There is nothing here.');
  }

  function errorResponse(err) {
    if (err instanceof ApiError) {
      return json(err.status, { ok: false, error: { code: err.code, message: err.message, ...(err.extra || {}) } });
    }
    if (err instanceof GitHubError) {
      log.error(JSON.stringify({ event: 'github-error', status: err.status, message: err.message }));
      // A tree that names a photo GitHub no longer has: the phone sends its photos again.
      if (err.status === 422 && /sha|object|blob/i.test(err.message)) {
        return json(422, { ok: false, error: { code: 'photo-missing', message: 'Some photos need to be sent again.', photos: [] } });
      }
      return json(503, { ok: false, error: { code: 'github', message: SAFE_MESSAGES.github } });
    }
    log.error(JSON.stringify({ event: 'server-error', message: err && err.message, stack: err && err.stack && err.stack.split('\n').slice(0, 4).join(' | ') }));
    return json(500, { ok: false, error: { code: 'server', message: SAFE_MESSAGES.server } });
  }

  /**
   * req: { method, path, headers, body (text or Buffer) }
   * Returns { status, headers, body (text or Buffer) }.
   */
  async function handle(req) {
    const started = Date.now();
    const ctx = {};
    let res;
    try {
      res = await route(req, ctx);
    } catch (err) {
      res = errorResponse(err);
    }
    log.info(JSON.stringify({ event: 'request', method: req.method, path: String(req.path || '').slice(0, 120), status: res.status, ms: Date.now() - started, person: ctx.person || null }));
    return res;
  }

  return { handle };
}

module.exports = { createApp, ApiError, commitMessage, readTrailers, sameContent };
