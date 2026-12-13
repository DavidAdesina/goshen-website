'use strict';
/**
 * The editor's server (api/app.js), driven as the Pastor's phone drives it, against a pretend GitHub
 * (a real git repository in a temporary folder). Every way a save can go wrong is made to happen here.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const files = require('../api/files');
const { world, jpeg } = require('./helpers');

const A = '/api/editor/announcements';
const ANNS = 'content/announcements';

function setUp(t, opts) {
  const w = world(opts);
  t.after(() => w.cleanup());
  return w;
}

async function sendPhoto(w, key, opts = {}) {
  const r = await w.call('POST', '/api/editor/photos', { data: (await jpeg(opts)).toString('base64') }, key);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data.sha;
}

let refs = 0;
const ref = () => `draft-${String(++refs).padStart(4, '0')}-test`;

async function post(w, key, body) {
  const r = await w.call('POST', A, { message: 'Hello everyone.', ref: ref(), ...body }, key);
  assert.ok(r.status === 201 || r.status === 200, `${r.status} ${JSON.stringify(r.data)}`);
  return r.data.item;
}

const announcementFiles = (w) => w.mock.listFiles(ANNS).filter((n) => n.endsWith('.md') && n !== 'README.md');
const fileText = (w, id) => String(w.mock.readFile(`${ANNS}/${id}.md`) || '');
const mails = (w, word) => w.notify.sent.filter((m) => m.subject.toLowerCase().includes(word));

/* ───────────── Who may use it ───────────── */

test('only phones that have been set up can do anything', async (t) => {
  const w = setUp(t);
  assert.equal((await w.call('GET', '/api/editor/health')).status, 200);
  assert.equal((await w.call('GET', '/api/editor/health/')).data.today, '2026-12-13');
  const none = await w.call('GET', A);
  assert.equal(none.status, 401);
  assert.equal(none.data.error.code, 'not-set-up');
  assert.equal((await w.call('GET', A, undefined, 'too-short')).data.error.code, 'not-set-up');
  const unknown = await w.call('GET', A, undefined, 'x'.repeat(43));
  assert.equal(unknown.status, 401);
  assert.equal(unknown.data.error.code, 'signed-out');
  assert.equal((await w.call('POST', A, { title: 'x', message: 'y' })).status, 401);
  assert.equal(announcementFiles(w).length, 0);
});

test('setup links work once, on one phone, for seven days', async (t) => {
  const w = setUp(t);
  const david = await w.phone('David', 'admin');
  const made = await w.call('POST', '/api/editor/people', { name: '  Church   secretary ' }, david);
  assert.equal(made.status, 201);
  assert.equal(made.data.invite.name, 'Church secretary');
  const code = made.data.invite.code;
  const keyA = 'a'.repeat(43);
  const first = await w.call('POST', '/api/editor/setup', { code, key: keyA, device: 'Samsung A54' });
  assert.equal(first.status, 200);
  assert.deepEqual([first.data.person.name, first.data.person.role], ['Church secretary', 'poster']);
  assert.equal(first.data.today, '2026-12-13');
  const again = await w.call('POST', '/api/editor/setup', { code, key: keyA, device: 'Samsung A54' });
  assert.equal(again.status, 200, 'the same phone asking twice (a lost answer) is fine');
  assert.equal(mails(w, 'church secretary has set up a phone').length, 1, 'David is told once');
  const other = await w.call('POST', '/api/editor/setup', { code, key: 'b'.repeat(43) });
  assert.equal(other.status, 410);
  assert.equal(other.data.error.code, 'invite-used');
  assert.match(other.data.error.message, /already been used on another phone/);
  assert.equal((await w.call('GET', A, undefined, keyA)).status, 200, 'the secretary can now use it');

  assert.equal((await w.call('POST', '/api/editor/setup', { code: 'short', key: 'c'.repeat(43) })).data.error.code, 'bad-code');
  assert.equal((await w.call('POST', '/api/editor/setup', { code, key: 'bad key' })).status, 400);

  const late = (await w.call('POST', '/api/editor/people', { name: 'Choir leader' }, david)).data.invite.code;
  w.setNow('2026-12-20T09:00:01Z');
  const expired = await w.call('POST', '/api/editor/setup', { code: late, key: 'd'.repeat(43) });
  assert.equal(expired.status, 410);
  assert.equal(expired.data.error.code, 'invite-expired');
});

test('"me" gives the name, the help number and today\'s date', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  await w.store.put({ pk: 'config#help', name: 'David', whatsapp: '447700900123' });
  const me = await w.call('GET', '/api/editor/me', undefined, key);
  assert.equal(me.data.person.name, 'Pastor');
  assert.deepEqual(me.data.help, { name: 'David', whatsapp: '447700900123' });
  assert.equal(me.data.limits.photosMax, 8);
  w.setNow('2026-12-13T23:30:00Z');
  assert.equal((await w.call('GET', '/api/editor/me', undefined, key)).data.today, '2026-12-14', 'Nigerian time');
});

/* ───────────── New announcements ───────────── */

test('a new announcement is saved as one commit, and David is emailed', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const before = w.mock.head();
  const r = await w.call('POST', A, { title: '  Thanksgiving   service ', message: 'Come and *give thanks*.\n\nCall 08031234567', showUntil: '2026-12-20', ref: 'draft-first-one' }, key);
  assert.equal(r.status, 201);
  const item = r.data.item;
  assert.equal(item.id, '2026-12-13-thanksgiving-service');
  assert.deepEqual([item.title, item.status, item.by, item.showUntil, item.posted], ['Thanksgiving service', 'current', 'Pastor', '2026-12-20', '2026-12-13']);
  const text = fileText(w, item.id);
  assert.match(text, /^by: "Pastor"$/m);
  assert.match(text, /^ref: "draft-first-one"$/m);
  assert.equal(item.version, files.versionOf(text));
  assert.equal(item.sha, files.gitBlobSha(text));
  assert.notEqual(w.mock.head(), before);
  assert.match(w.mock.log(1)[0], /Announcements: new announcement "Thanksgiving service"/);
  const [mail] = mails(w, 'new announcement');
  assert.ok(mail, 'an email was sent');
  assert.match(mail.text, /https:\/\/church\.example\/announcements\/2026-12-13-thanksgiving-service\.html/);
  assert.match(mail.text, /Showing until Sunday 20 December 2026\./);
  assert.ok(!mail.text.includes('PLEASE CHECK'));
});

test('the same draft sent twice (weak signal, double tap) makes only one announcement', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const body = { title: 'Choir practice', message: 'Saturday 4pm.', ref: 'draft-double-tap' };
  const one = await w.call('POST', A, body, key);
  const two = await w.call('POST', A, body, key);
  assert.equal(one.status, 201);
  assert.equal(two.status, 200);
  assert.equal(two.data.already, true);
  assert.equal(two.data.item.id, one.data.item.id);
  const [x, y] = await Promise.all([w.call('POST', A, { ...body, ref: 'draft-same-moment' }, key), w.call('POST', A, { ...body, ref: 'draft-same-moment' }, key)]);
  // At the very same moment: one saves, the other is told it is already being saved (or gets the saved one).
  assert.equal([x, y].filter((r) => r.status === 201).length, 1);
  assert.ok([x, y].every((r) => [200, 201, 409].includes(r.status)));
  assert.equal(announcementFiles(w).length, 2, 'one per draft');
  assert.equal(mails(w, 'new announcement').length, 2, 'one email per announcement');
});

test('two announcements with the same heading on the same day get different names', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  assert.equal((await post(w, key, { title: 'Choir practice' })).id, '2026-12-13-choir-practice');
  assert.equal((await post(w, key, { title: 'Choir practice' })).id, '2026-12-13-choir-practice-2');
  assert.equal((await post(w, key, { title: 'Choir practice!' })).id, '2026-12-13-choir-practice-3');
});

test('everything is checked again on the server, with the same rules as the phone', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const bad = async (body, field) => {
    const r = await w.call('POST', A, { ref: ref(), ...body }, key);
    assert.equal(r.status, 422, JSON.stringify(body).slice(0, 80));
    assert.equal(r.data.error.field, field);
    return r.data.error.message;
  };
  assert.match(await bad({ message: 'No heading' }, 'title'), /short heading/);
  assert.match(await bad({ title: 'x'.repeat(101), message: 'y' }, 'title'), /too long/);
  assert.match(await bad({ title: 'x', message: 'y'.repeat(5001) }, 'message'), /too long/);
  assert.match(await bad({ title: 'x' }, 'message'), /write a message, or add a photo/);
  assert.match(await bad({ title: 'x', message: 'y', showUntil: '2026-12-12' }, 'showUntil'), /already passed/);
  assert.match(await bad({ title: 'x', message: 'y', showUntil: '2029-01-01' }, 'showUntil'), /too far ahead/);
  const nine = Array.from({ length: 9 }, (_, i) => ({ sha: String(i).repeat(40) }));
  assert.match(await bad({ title: 'x', photos: nine }, 'photos'), /no more than 8/);
  assert.match(await bad({ title: 'x', photos: [{ sha: 'a'.repeat(40) }, { sha: 'a'.repeat(40) }] }, 'photos'), /twice/);
  assert.match(await bad({ title: 'x', photos: [{ sha: 'nope' }] }, 'photos'), /did not send properly/);
  assert.match(await bad({ title: 'x', photos: [{ sha: 'a'.repeat(40), alt: 'z'.repeat(201) }] }, 'photos'), /too long/);
  assert.equal(announcementFiles(w).length, 0, 'nothing was saved');
});

test('garbled requests are refused politely', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const raw = async (method, p, body) => (await w.app.handle({ method, path: p, headers: { 'x-editor-key': key }, body })).status;
  assert.equal(await raw('POST', A, '{not json'), 400);
  assert.equal(await raw('POST', A, '[1,2]'), 400);
  assert.equal(await raw('POST', A, 'x'.repeat(6 * 1024 * 1024 + 1)), 413);
  assert.equal(await raw('POST', A, Buffer.from('{"title":"Buffer body","message":"ok"}')), 201, 'a body that arrives as bytes is fine');
  assert.equal((await w.call('GET', '/api/editor/nothing', undefined, key)).status, 410);
  assert.equal((await w.call('DELETE', A, undefined, key)).status, 410);
  assert.equal((await w.call('GET', `${A}/Bad%20Id`, undefined, key)).data.error.code, 'gone');
  assert.equal((await w.call('GET', `${A}/..%2F..%2Fsettings`, undefined, key)).status, 410);
  assert.equal((await w.call('GET', `${A}/%E0%A4%A`, undefined, key)).status, 410, 'broken % codes');
  assert.equal((await w.call('GET', `${A}/2026-12-13-not-there`, undefined, key)).data.error.code, 'gone');
  assert.equal((await w.call('PUT', `${A}/2026-12-13-buffer-body`, { title: 'x', message: 'y', baseSha: 'nope' }, key)).status, 400);
  assert.equal((await w.call('GET', '/somewhere-else', undefined, key)).status, 410);
});

/* ───────────── Photos ───────────── */

test('photos are cleaned of camera and GPS details, then saved with the announcement', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const sha = await sendPhoto(w, key, { width: 160, height: 120, exif: true });
  assert.equal(await sendPhoto(w, key, { width: 160, height: 120, exif: true }), sha, 'sending it again is harmless');
  const item = await post(w, key, { title: 'Harvest photos', message: '', photos: [{ sha, alt: '  The   choir ' }] });
  assert.deepEqual(item.photos, [{ file: `announcements/2026-12-13-harvest-photos-${sha.slice(0, 8)}.jpg`, alt: 'The choir', sha }]);
  const saved = w.mock.readFile(`content/images/${item.photos[0].file}`);
  assert.equal(files.gitBlobSha(saved), sha);
  for (const s of ['Exif', 'Samsung', 'Private Person']) assert.ok(!saved.includes(s), s);
  assert.equal((await sharp(saved).metadata()).width, 160);
  const back = await w.call('GET', `/api/editor/photos/${sha}`, undefined, key);
  assert.equal(back.status, 200);
  assert.equal(back.headers['Content-Type'], 'image/jpeg');
  assert.ok(back.data.equals(saved));
  assert.equal((await w.call('GET', `/api/editor/photos/${'0'.repeat(40)}`, undefined, key)).status, 410);
  assert.equal((await w.call('GET', '/api/editor/photos/nope', undefined, key)).status, 410);
});

test('photos that never arrived, or arrived too long ago, are asked for again', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const never = await w.call('POST', A, { title: 'x', photos: [{ sha: 'a'.repeat(40) }], ref: ref() }, key);
  assert.equal(never.status, 422);
  assert.equal(never.data.error.code, 'photo-missing');
  assert.deepEqual(never.data.error.photos, ['a'.repeat(40)]);
  const sha = await sendPhoto(w, key);
  w.setNow('2026-12-24T09:00:00Z');
  const old = await w.call('POST', A, { title: 'x', photos: [{ sha }], ref: ref() }, key);
  assert.equal(old.data.error.code, 'photo-missing', 'a photo sent 11 days ago must be sent again');
  await sendPhoto(w, key);
  assert.equal((await w.call('POST', A, { title: 'x', photos: [{ sha }], ref: ref() }, key)).status, 201);
});

test('photos that are not usable are refused with a clear message', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const send = (data) => w.call('POST', '/api/editor/photos', { data }, key);
  assert.equal((await send('not base64!!')).status, 400);
  assert.equal((await send('')).status, 400);
  assert.equal((await w.call('POST', '/api/editor/photos', {}, key)).status, 400);
  const png = await sharp({ create: { width: 50, height: 50, channels: 3, background: '#fff' } }).png().toBuffer();
  const notJpeg = await send(png.toString('base64'));
  assert.equal(notJpeg.status, 422);
  assert.match(notJpeg.data.error.message, /not a JPEG/);
  const tiny = await send((await jpeg({ width: 10, height: 10 })).toString('base64'));
  assert.match(tiny.data.error.message, /too small to see/);
  const whole = await jpeg({ width: 300, height: 200 });
  assert.match((await send(whole.subarray(0, 400).toString('base64'))).data.error.message, /incomplete/);
  const huge = await send(Buffer.alloc(3.6 * 1024 * 1024, 1).toString('base64'));
  assert.equal(huge.status, 413);
  assert.equal(huge.data.error.code, 'photo-too-big');
});

/* ───────────── Changing announcements ───────────── */

test('changing an announcement, and the "updated" date', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const a = await post(w, key, { title: 'Vigil', message: 'Friday night.' });
  const put = (body, base) => w.call('PUT', `${A}/${a.id}`, { title: 'Vigil', message: 'Friday night.', ...body, baseSha: base.sha }, key);
  w.setNow('2026-12-14T09:00:00Z');
  const pinned = await put({ pinned: true }, a);
  assert.equal(pinned.status, 200);
  assert.equal(pinned.data.item.pinned, true);
  assert.equal(pinned.data.item.updated, null, 'keeping it at the top does not count as new words');
  const reworded = await put({ title: 'Night vigil', pinned: true }, pinned.data.item);
  assert.equal(reworded.data.item.updated, '2026-12-14');
  assert.equal(reworded.data.item.posted, '2026-12-13');
  assert.equal(reworded.data.item.by, 'Pastor');
  assert.match(w.mock.log(1)[0], /Announcements: change "Night vigil"/);
  assert.equal(mails(w, 'change').length, 2);
  const id = (await w.call('GET', `${A}/${a.id}`, undefined, key)).data.item;
  assert.equal(id.title, 'Night vigil', 'the file name stays the same when the heading changes');
});

test('an announcement whose date has passed can still be changed', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const a = await post(w, key, { title: 'Old', showUntil: '2026-12-14' });
  w.setNow('2026-12-20T09:00:00Z');
  const r = await w.call('PUT', `${A}/${a.id}`, { title: 'Old (fixed typo)', message: 'Hello everyone.', showUntil: '2026-12-14', baseSha: a.sha }, key);
  assert.equal(r.status, 200);
  assert.equal(r.data.item.status, 'finished');
  const r2 = await w.call('PUT', `${A}/${a.id}`, { title: 'Old', message: 'Hello everyone.', showUntil: '2026-12-15', baseSha: r.data.item.sha }, key);
  assert.equal(r2.data.error.field, 'showUntil', 'but a new date must not be in the past');
});

test('a change made to an old copy is not forced through: the phone is asked what to do', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const a = await post(w, key, { title: 'Picnic', message: 'Bring food.' });
  w.mock.pushAsDavid({ [`${ANNS}/${a.id}.md`]: fileText(w, a.id).replace('title: "Picnic"', 'title: "Picnic (moved to Sunday)"') });
  const r = await w.call('PUT', `${A}/${a.id}`, { title: 'Picnic', message: 'Bring food and drink.', baseSha: a.sha }, key);
  assert.equal(r.status, 409);
  assert.equal(r.data.error.code, 'conflict');
  assert.equal(r.data.error.current.title, 'Picnic (moved to Sunday)', 'the phone is shown David\'s version');
  assert.match(fileText(w, a.id), /moved to Sunday/, 'David\'s change is untouched');
  const mine = await w.call('PUT', `${A}/${a.id}`, { title: 'Picnic', message: 'Bring food and drink.', baseSha: r.data.error.current.sha }, key);
  assert.equal(mine.status, 200, 'after choosing, it saves');
});

test('the same change sent twice (the first answer was lost) is not a clash', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const a = await post(w, key, { title: 'Fasting', message: 'Three days.' });
  const body = { title: 'Fasting and prayer', message: 'Three days.', baseSha: a.sha };
  assert.equal((await w.call('PUT', `${A}/${a.id}`, body, key)).status, 200);
  const again = await w.call('PUT', `${A}/${a.id}`, body, key);
  assert.equal(again.status, 200);
  assert.equal(again.data.already, true);
  assert.equal(w.mock.log(10).filter((l) => l.includes('Fasting')).length, 2, 'one new, one change');
});

test('two phones changing the same announcement: the second is warned', async (t) => {
  const w = setUp(t);
  const pastor = await w.phone('Pastor');
  const secretary = await w.phone('Secretary');
  const a = await post(w, pastor, { title: 'Rally' });
  const first = await w.call('PUT', `${A}/${a.id}`, { title: 'Rally (Pastor)', message: 'Hello everyone.', baseSha: a.sha }, pastor);
  const second = await w.call('PUT', `${A}/${a.id}`, { title: 'Rally (Secretary)', message: 'Hello everyone.', baseSha: a.sha }, secretary);
  assert.equal(first.status, 200);
  assert.equal(second.status, 409);
  assert.equal(second.data.error.current.title, 'Rally (Pastor)');
});

test('taking down and putting back', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const a = await post(w, key, { title: 'Wrong date' });
  const down = await w.call('PUT', `${A}/${a.id}`, { title: 'Wrong date', message: 'Hello everyone.', hidden: true, baseSha: a.sha }, key);
  assert.equal(down.data.item.status, 'hidden');
  assert.match(fileText(w, a.id), /^hidden: true$/m);
  assert.match(w.mock.log(1)[0], /take down "Wrong date"/);
  assert.match(mails(w, 'take down')[0].text, /It is now off the website\./);
  const up = await w.call('PUT', `${A}/${a.id}`, { title: 'Wrong date', message: 'Hello everyone.', hidden: false, baseSha: down.data.item.sha }, key);
  assert.equal(up.data.item.status, 'current');
  assert.match(w.mock.log(1)[0], /put back "Wrong date"/);
  assert.equal(up.data.item.sha, a.sha, 'the file is exactly as it was');
});

test('earlier versions: listing them, looking at one, going back to it (photos too)', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const p1 = await sendPhoto(w, key, { colour: '#aa2222' });
  const p2 = await sendPhoto(w, key, { colour: '#22aa22' });
  const v1 = await post(w, key, { title: 'Convention', message: 'Day one.', photos: [{ sha: p1, alt: 'Red' }] });
  const v2 = (await w.call('PUT', `${A}/${v1.id}`, { title: 'Convention 2027', message: 'Day two.', photos: [{ sha: p2 }], baseSha: v1.sha }, key)).data.item;
  assert.equal(w.mock.readFile(`content/images/${v1.photos[0].file}`), null, 'a photo no longer used is removed');
  const hist = (await w.call('GET', `${A}/${v1.id}/history`, undefined, key)).data.versions;
  assert.deepEqual(hist.map((v) => [v.action, v.by, v.current]), [['edit', 'Pastor', true], ['new', 'Pastor', false]]);
  const old = await w.call('GET', `${A}/${v1.id}/versions/${hist[1].commit}`, undefined, key);
  assert.equal(old.data.item.title, 'Convention');
  assert.equal(old.data.item.photos[0].sha, p1);
  const back = await w.call('POST', `${A}/${v1.id}/restore`, { commit: hist[1].commit, baseSha: v2.sha }, key);
  assert.equal(back.status, 200);
  assert.equal(back.data.item.title, 'Convention');
  assert.equal(back.data.item.message, 'Day one.');
  assert.equal(files.gitBlobSha(w.mock.readFile(`content/images/${v1.photos[0].file}`)), p1, 'the old photo is back');
  assert.equal(w.mock.readFile(`content/images/${v2.photos[0].file}`), null);
  assert.match(w.mock.log(1)[0], /go back to an earlier version of "Convention"/);
  const again = await w.call('POST', `${A}/${v1.id}/restore`, { commit: hist[1].commit, baseSha: v2.sha }, key);
  assert.equal(again.data.already, true, 'asking twice changes nothing');
  assert.equal((await w.call('GET', `${A}/${v1.id}/history`, undefined, key)).data.versions[0].action, 'restore');
  assert.equal((await w.call('POST', `${A}/${v1.id}/restore`, { commit: 'nope' }, key)).status, 400);
  assert.equal((await w.call('POST', `${A}/${v1.id}/restore`, { commit: 'f'.repeat(40) }, key)).status, 410);
  assert.equal((await w.call('GET', `${A}/2026-12-13-none/history`, undefined, key)).status, 410);
});

test('a photo that a hand-written announcement also uses is not deleted', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const sha = await sendPhoto(w, key);
  const a = await post(w, key, { title: 'Shared', photos: [{ sha }] });
  w.mock.pushAsDavid({ [`${ANNS}/2026-12-13-by-hand.md`]: files.toFile({ title: 'By hand', posted: '2026-12-13', photos: [{ file: a.photos[0].file }], message: 'x' }) });
  const r = await w.call('PUT', `${A}/${a.id}`, { title: 'Shared', message: 'No photo now.', photos: [], baseSha: a.sha }, key);
  assert.equal(r.status, 200);
  assert.ok(w.mock.readFile(`content/images/${a.photos[0].file}`), 'still there for the other announcement');
});

/* ───────────── When things go wrong ───────────── */

test('GitHub being down: nothing is lost, and the message is kind', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  w.mock.faults.down = true;
  const r = await w.call('POST', A, { title: 'While down', message: 'x', ref: 'draft-while-down' }, key);
  assert.equal(r.status, 503);
  assert.equal(r.data.error.code, 'github');
  assert.match(r.data.error.message, /safe on this phone/);
  assert.equal((await w.call('GET', A, undefined, key)).status, 503);
  w.mock.faults.down = false;
  assert.equal((await w.call('POST', A, { title: 'While down', message: 'x', ref: 'draft-while-down' }, key)).status, 201, 'trying again works');
  w.mock.faults.failGraphql = true;
  assert.equal((await w.call('GET', A, undefined, key)).status, 503);
});

test('David saving at the very same moment: both changes are kept', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  w.mock.faults.beforeRefUpdate = async () => { w.mock.pushAsDavid({ 'content/events/2027-01-01-new-year.md': 'David was here' }); };
  const a = await post(w, key, { title: 'Same moment' });
  assert.equal(String(w.mock.readFile('content/events/2027-01-01-new-year.md')), 'David was here');
  assert.ok(fileText(w, a.id).includes('Same moment'));
  const log = w.mock.log(3);
  assert.match(log[0], /Same moment/);
  assert.match(log[1], /Change made on the computer/);
});

test('a file broken by hand on the computer is shown as needing David, and left alone', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  w.mock.pushAsDavid({ [`${ANNS}/2026-12-13-broken.md`]: '---\ntitle: "unclosed\n---\nx', [`${ANNS}/2026-12-13-also-broken.md`]: '---\ntitle: "x"\n---\n' });
  const list = (await w.call('GET', A, undefined, key)).data.items;
  assert.deepEqual(list.map((i) => [i.id, i.status]).sort(), [['2026-12-13-also-broken', 'broken'], ['2026-12-13-broken', 'broken']]);
  const sha = list.find((i) => i.id === '2026-12-13-broken').sha;
  const r = await w.call('PUT', `${A}/2026-12-13-broken`, { title: 'Fixed?', message: 'x', baseSha: sha }, key);
  assert.equal(r.status, 409);
  assert.equal(r.data.error.code, 'broken');
  assert.match(r.data.error.message, /ask David/);
});

test('statuses in the list, and very old finished announcements left off it', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const many = {};
  for (let i = 1; i <= 62; i++) {
    const d = `2026-0${1 + (i % 9)}-${String(1 + (i % 27)).padStart(2, '0')}`;
    many[`${ANNS}/${d}-old-${i}.md`] = files.toFile({ title: `Old ${i}`, posted: d, showUntil: d, message: 'Done.' });
  }
  many[`${ANNS}/2026-12-25-later.md`] = files.toFile({ title: 'Later', posted: '2026-12-25', message: 'Set by hand for later.' });
  many[`${ANNS}/2026-12-01-down.md`] = files.toFile({ title: 'Down', posted: '2026-12-01', hidden: true, message: 'x' });
  w.mock.pushAsDavid(many);
  const items = (await w.call('GET', A, undefined, key)).data.items;
  assert.equal(items.filter((i) => i.status === 'finished').length, 60);
  assert.equal(items.find((i) => i.id === '2026-12-25-later').status, 'scheduled');
  assert.equal(items.find((i) => i.id === '2026-12-01-down').status, 'hidden');
});

/* ───────────── People ───────────── */

test('people: only David\'s phone can add or remove them', async (t) => {
  const w = setUp(t);
  const david = await w.phone('David', 'admin');
  const pastor = await w.phone('Pastor');
  for (const [m, p] of [['GET', '/api/editor/people'], ['POST', '/api/editor/people'], ['DELETE', '/api/editor/people/abcdef']]) {
    const r = await w.call(m, p, m === 'POST' ? { name: 'x' } : undefined, pastor);
    assert.equal(r.status, 401, `${m} ${p}`);
  }
  assert.equal((await w.call('POST', '/api/editor/people', { name: '' }, david)).status, 422);
  assert.equal((await w.call('POST', '/api/editor/people', { name: 'x'.repeat(41) }, david)).status, 422);
  const inv = (await w.call('POST', '/api/editor/people', { name: 'Secretary', role: 'admin' }, david)).data.invite;
  assert.equal(inv.role, 'admin');
  let list = (await w.call('GET', '/api/editor/people', undefined, david)).data;
  assert.deepEqual(list.people.map((p) => [p.name, p.role, p.you]), [['David', 'admin', true], ['Pastor', 'poster', false]]);
  assert.deepEqual(list.invites.map((i) => i.name), ['Secretary']);

  const cancel = await w.call('DELETE', `/api/editor/people/${inv.id}`, undefined, david);
  assert.equal(cancel.data.removed, 'invite');
  assert.equal((await w.call('POST', '/api/editor/setup', { code: inv.code, key: 'e'.repeat(43) })).data.error.code, 'invite-expired');

  const pastorId = list.people.find((p) => p.name === 'Pastor').id;
  assert.equal((await w.call('DELETE', `/api/editor/people/${pastorId}`, undefined, david)).data.removed, 'person');
  assert.equal((await w.call('GET', A, undefined, pastor)).data.error.code, 'signed-out', 'the removed phone stops at once');
  assert.ok(mails(w, 'pastor removed').length === 1);

  const davidId = list.people.find((p) => p.name === 'David').id;
  const last = await w.call('DELETE', `/api/editor/people/${davidId}`, undefined, david);
  assert.equal(last.status, 409);
  assert.equal(last.data.error.code, 'last-admin');
  const helper = await w.phone('Helper', 'admin');
  assert.ok(helper);
  const self = await w.call('DELETE', `/api/editor/people/${davidId}`, undefined, david);
  assert.equal(self.data.you, true, 'with another admin, David can remove his own phone');
  assert.equal((await w.call('DELETE', '/api/editor/people/unknown1', undefined, helper)).status, 410);
  assert.equal((await w.call('DELETE', '/api/editor/people/..%2Fx', undefined, helper)).status, 410);
  list = (await w.call('GET', '/api/editor/people', undefined, helper)).data;
  assert.deepEqual(list.people.map((p) => p.name), ['Helper']);
});

/* ───────────── Emails ───────────── */

test('David\'s email warns about a bank account number that is not the church\'s', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  await post(w, key, { title: 'Building fund', message: 'Pay to 2048207618, thank you.' });
  assert.ok(!mails(w, 'building fund')[0].text.includes('PLEASE CHECK'), 'the church\'s own number is fine');
  await post(w, key, { title: 'Seed offering', message: 'Send to 0123 456 789 today.' });
  const mail = mails(w, 'seed offering')[0];
  assert.match(mail.text, /PLEASE CHECK: the message has a bank account number that is not the church's \(0123456789\)/);
  assert.match(mail.subject, /^Goshen website: Pastor - new announcement "Seed offering"$/);
});

test('email subjects stay plain (SNS only accepts plain letters)', async (t) => {
  const w = setUp(t);
  const key = await w.phone('Pastor');
  const pray = String.fromCodePoint(0x1F64F);
  await post(w, key, { title: `${String.fromCodePoint(0x1ECC)}d${String.fromCodePoint(0xFA)}n Tuntun ${pray} \u201Cblessings\u201D ${'long '.repeat(14)}` });
  const s = w.notify.sent.at(-1).subject;
  assert.match(s, /^[\x20-\x7E]+$/);
  assert.ok(s.length <= 99);
  assert.match(s, /Odun Tuntun "blessings"/);
});
