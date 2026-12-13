'use strict';
/**
 * The shared announcement rules (src/lib/announcements-core.js). The website build, the editor on
 * the Pastor's phone and the editor's server all use this one file, so these checks cover all three.
 *
 * Run with: node --test tests/
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/lib/announcements-core');

const U = (...codes) => String.fromCodePoint(...codes);
const TODAY = '2026-12-13'; // a Sunday

/* ───────────── Tidying what is typed ───────────── */

test('headings: extra spaces and line breaks are tidied', () => {
  assert.equal(core.cleanTitle('  Thanksgiving   service \n this  Sunday  '), 'Thanksgiving service this Sunday');
  assert.equal(core.cleanTitle('Tab\there'), 'Tab here');
  assert.equal(core.cleanTitle(null), '');
  assert.equal(core.cleanTitle(undefined), '');
  assert.equal(core.cleanTitle(42), '42');
});

test('invisible characters (including ones that reverse text) are removed', () => {
  const sneaky = 'a' + U(0x200B) + 'b' + U(0x202E) + 'c' + U(0x2066) + 'd' + U(0xFEFF) + 'e' + U(0x7) + 'f';
  assert.equal(core.cleanTitle(sneaky), 'abcdef');
  assert.equal(core.cleanTitle('a' + U(0xA0) + 'b' + U(0x3000) + 'c'), 'a b c');
});

test('half-characters from bad copy and paste are dropped, whole emoji are kept', () => {
  const pray = U(0x1F64F);
  assert.equal(core.cleanTitle('half' + String.fromCharCode(0xD83D) + 'way'), 'halfway');
  assert.equal(core.cleanTitle('end' + String.fromCharCode(0xDE4F)), 'end');
  assert.equal(core.cleanTitle(pray + ' Amen'), pray + ' Amen');
});

test('Yoruba letters are kept, in one standard form', () => {
  const decomposed = 'O' + U(0x323) + 'du' + U(0x301) + 'n';     // as some keyboards type it
  const composed = U(0x1ECC) + 'd' + U(0xFA) + 'n';
  assert.equal(core.cleanTitle(decomposed), composed);
});

test('messages keep paragraphs but lose extra blank lines and spaces', () => {
  assert.equal(core.cleanMessage('First line  \r\nsecond   line\r\n\r\n\r\n\r\nNew paragraph '), 'First line\nsecond line\n\nNew paragraph');
  assert.equal(core.cleanMessage('a' + U(0x2028) + 'b'), 'a\nb');
  assert.equal(core.cleanMessage('\n\n  \n'), '');
});

test('letters are counted as a person counts them', () => {
  assert.equal(core.letters(U(0x1F64F)), 1);
  assert.equal(core.letters(U(0x1ECC) + 'd' + U(0xFA) + 'n'), 4);
  assert.equal(core.letters(''), 0);
});

/* ───────────── The message on the website ───────────── */

test('paragraphs and line breaks', () => {
  assert.equal(core.formatMessage('One\ntwo\n\nThree'), '<p>One<br>two</p>\n<p>Three</p>');
  assert.equal(core.formatMessage('   '), '');
  assert.equal(core.formatMessage(null), '');
});

test('anything that looks like HTML is shown as text, never run', () => {
  const out = core.formatMessage('<script>alert(1)</script> <img src=x onerror=alert(1)> "quotes" & \'apostrophes\'');
  assert.ok(!out.includes('<script'));
  assert.ok(!out.includes('<img'));
  assert.match(out, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(out, /&quot;quotes&quot; &amp; &#39;apostrophes&#39;/);
});

test('web addresses become links that open in a new tab', () => {
  assert.equal(core.formatMessage('Visit www.example.com.'),
    '<p>Visit <a href="https://www.example.com" target="_blank" rel="noopener noreferrer">www.example.com</a>.</p>');
  assert.equal(core.formatMessage('goshenbiblelifeinternational.com'),
    '<p><a href="https://goshenbiblelifeinternational.com" target="_blank" rel="noopener noreferrer">goshenbiblelifeinternational.com</a></p>');
  assert.match(core.formatMessage('See https://example.org/a?b=1&c=2, thanks'), /href="https:\/\/example\.org\/a\?b=1&amp;c=2"/);
  assert.match(core.formatMessage('(see www.example.com)'), /<\/a>\)<\/p>$/);
  assert.match(core.formatMessage('https://en.wikipedia.org/wiki/Osogbo_(city)'), /href="https:\/\/en\.wikipedia\.org\/wiki\/Osogbo_\(city\)"/);
});

test('a link can never smuggle in a script or break out of its quotes', () => {
  assert.ok(!core.formatMessage('javascript:alert(1)').includes('<a'));
  const out = core.formatMessage('https://example.com/"onmouseover="alert(1)');
  assert.match(out, /href="https:\/\/example\.com\/"/);
  assert.ok(!/href="[^"]*onmouseover/.test(out));
  assert.ok(!/<a [^>]*onmouseover/.test(out));
  assert.match(core.formatMessage("https://example.com/'x"), /href="https:\/\/example\.com\/&#39;x"/);
});

test('emails and Nigerian phone numbers become tappable', () => {
  assert.equal(core.formatMessage('Email info@church.org'), '<p>Email <a href="mailto:info@church.org">info@church.org</a></p>');
  assert.equal(core.formatMessage('Call 08031234567'), '<p>Call <a href="tel:+2348031234567">08031234567</a></p>');
  assert.match(core.formatMessage('Call 0803 123 4567 now'), /<a href="tel:\+2348031234567">0803 123 4567<\/a> now/);
  assert.match(core.formatMessage('+234 803 123 4567'), /href="tel:\+2348031234567"/);
  assert.match(core.formatMessage('2348031234567'), /href="tel:\+2348031234567"/);
});

test('numbers that are not phone numbers stay as they are', () => {
  for (const s of ['Account 2048207618', 'Account 0123456789', 'Ref 080312345678', 'N5,000.00', 'John 3:16', 'Year 2027']) {
    assert.ok(!core.formatMessage(s).includes('<a'), s);
  }
});

test('WhatsApp-style *bold*, _slanted_ and ~crossed out~', () => {
  assert.equal(core.formatMessage('*Come early*'), '<p><strong>Come early</strong></p>');
  assert.equal(core.formatMessage('It is _free_.'), '<p>It is <em>free</em>.</p>');
  assert.equal(core.formatMessage('~10am~ 9am'), '<p><del>10am</del> 9am</p>');
  assert.equal(core.formatMessage('Bring *everyone*, please!'), '<p>Bring <strong>everyone</strong>, please!</p>');
  assert.equal(core.formatMessage('*www.example.com*'),
    '<p><strong><a href="https://www.example.com" target="_blank" rel="noopener noreferrer">www.example.com</a></strong></p>');
});

test('stars and underscores inside words or sums are left alone', () => {
  for (const s of ['2*3*4', 'snake_case_words', '5 * 3 = 15 * 2', '**double**', 'a_b', '* not bold *']) {
    const out = core.formatMessage(s);
    assert.ok(!/<(strong|em|del)>/.test(out), `${s} -> ${out}`);
  }
  assert.match(core.formatMessage('https://example.com/a_b_c'), /href="https:\/\/example\.com\/a_b_c"/);
});

test('bold text containing HTML is still made safe', () => {
  assert.equal(core.formatMessage('*<b>x</b>*'), '<p><strong>&lt;b&gt;x&lt;/b&gt;</strong></p>');
});

/** A small, repeatable random number maker, so the "monkey typing" test is the same every run. */
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PIECES = ['*', '_', '~', '<', '>', '"', "'", '&', '&amp;', 'www.', 'http://', 'https://', 'javascript:', '.com', '.ng', '@',
  'a', 'Church', ' ', ' ', '\n', '\n\n', '0803', '1234567', '+234', '(', ')', '[', ']', '<script>', '</p>', '<a href="x">',
  'onerror=', '=', '/', '\\', ':', '#', '%', '.', ',', '!', '?', U(0), U(0x202E), U(0x1F64F), U(0x1ECC), String.fromCharCode(0xD83D), '\r\n', '\t'];

test('5,000 random messages: the HTML is always safe', () => {
  const rnd = random(20261213);
  const allowedLink = /<a href="(?:https?:\/\/[^"<>\s]+|tel:\+234\d{10}|mailto:[^"<>\s]+)"(?: target="_blank" rel="noopener noreferrer")?>/g;
  for (let n = 0; n < 5000; n++) {
    let s = '';
    const len = 1 + Math.floor(rnd() * 30);
    for (let i = 0; i < len; i++) s += PIECES[Math.floor(rnd() * PIECES.length)];
    const html = core.formatMessage(s);
    const left = html.replace(allowedLink, '').replace(/<\/?(?:p|strong|em|del|a)>|<br>/g, '');
    assert.ok(!/[<>]/.test(left), `unsafe HTML for ${JSON.stringify(s)}: ${html}`);
    for (const href of html.match(/href="[^"]*"/g) || []) {
      assert.match(href, /^href="(?:https?:\/\/|tel:\+234|mailto:)/, `odd link for ${JSON.stringify(s)}: ${href}`);
    }
    assert.ok(!html.includes(U(0)), 'no placeholder left behind');
    const card = core.renderAnnouncement({ id: 'x', title: s, message: s, posted: TODAY, photos: [] }, { mode: 'list', today: TODAY, href: 'x.html' });
    assert.ok(!/<script|<a href="x">/i.test(card), `unsafe card for ${JSON.stringify(s)}`);
  }
});

test('plain text summaries lose the WhatsApp markers', () => {
  assert.equal(core.plainText('*Hello* _there_\n\n~old~ news'), 'Hello there old news');
  assert.equal(core.plainText('2*3*4 snake_case'), '2*3*4 snake_case');
});

test('short summaries cut at a whole word', () => {
  assert.equal(core.excerpt('one two three four five', 10), 'one two' + U(0x2026));
  assert.equal(core.excerpt('short', 10), 'short');
  assert.equal(core.excerpt('Hello, world. Again and again', 14), 'Hello, world' + U(0x2026));
});

test('long messages fold behind "Read more" at a paragraph', () => {
  const p1 = 'A'.repeat(300);
  const p2 = 'B'.repeat(300);
  const p3 = 'C'.repeat(300);
  assert.deepEqual(core.foldMessage(`${p1}\n\n${p2}\n\n${p3}`, 420), { lead: p1, more: `${p2}\n\n${p3}` });
  // Too little left over to be worth folding: everything shows.
  assert.deepEqual(core.foldMessage(`${'A'.repeat(400)}\n\nThanks.`, 420), { lead: `${'A'.repeat(400)}\n\nThanks.`, more: '' });
  assert.deepEqual(core.foldMessage('Short', 420), { lead: 'Short', more: '' });
});

test('one very long paragraph folds at the end of a sentence', () => {
  const sentence = 'This is a sentence about the convention. ';
  const text = sentence.repeat(50).trim();
  const f = core.foldMessage(text, 420);
  assert.ok(f.more.length > 0);
  assert.match(f.lead, /\.$/);
  assert.ok(f.lead.length >= 210 && f.lead.length <= 525, String(f.lead.length));
  assert.equal(`${f.lead} ${f.more}`, text);
});

/* ───────────── Names and dates ───────────── */

test('file names made from headings', () => {
  assert.equal(core.slugify('Crossover Night: 31st Dec!'), 'crossover-night-31st-dec');
  assert.equal(core.slugify('Faith & Works'), 'faith-and-works');
  assert.equal(core.slugify(U(0x1ECC) + 'd' + U(0xFA) + 'n Tuntun'), 'odun-tuntun');
  assert.equal(core.slugify(U(0x1F64F, 0x1F64F)), 'announcement');
  assert.equal(core.slugify(''), 'announcement');
  const long = core.slugify('The annual harvest thanksgiving service and bazaar for the whole family this year');
  assert.ok(long.length <= 50 && !long.endsWith('-') && core.isValidId(long), long);
});

test('only safe file names are accepted', () => {
  for (const ok of ['a', '2026-12-13-hello', 'a1-b2']) assert.equal(core.isValidId(ok), true, ok);
  for (const bad of ['', 'A', '../x', 'a--b', '-a', 'a-', 'a b', 'a.md', 'x'.repeat(91), null, 5]) assert.equal(core.isValidId(bad), false, String(bad));
});

test('photo file names carry part of the photo fingerprint', () => {
  assert.equal(core.photoFile('2026-12-13-x', 'abcdef1234567890abcdef1234567890abcdef12'), 'announcements/2026-12-13-x-abcdef12.jpg');
});

test('real dates only', () => {
  for (const ok of ['2026-12-13', '2028-02-29', '2027-01-01']) assert.equal(core.isValidDate(ok), true, ok);
  for (const bad of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-1-1', '13/12/2026', '', null, 20261213, new Date()]) {
    assert.equal(core.isValidDate(bad), false, String(bad));
  }
});

test('"today" is worked out in Nigerian time', () => {
  assert.equal(core.todayInLagos(new Date('2026-12-13T22:59:59Z')), '2026-12-13');
  assert.equal(core.todayInLagos(new Date('2026-12-13T23:00:00Z')), '2026-12-14');
  assert.equal(core.todayInLagos(new Date('2026-12-31T23:30:00Z')), '2027-01-01');
});

test('adding days and counting days', () => {
  assert.equal(core.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(core.addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(core.daysBetween('2026-12-13', '2026-12-20'), 7);
  assert.equal(core.daysBetween('2026-12-20', '2026-12-13'), -7);
  assert.equal(core.daysBetween('2026-12-31', '2027-01-01'), 1);
});

test('dates written out in full', () => {
  assert.equal(core.formatLong('2026-12-13'), 'Sunday 13 December 2026');
  assert.equal(core.formatLong('2027-01-01'), 'Friday 1 January 2027');
  assert.equal(core.formatShort('2026-12-20', TODAY), '20 December');
  assert.equal(core.formatShort('2027-01-03', TODAY), '3 January 2027');
});

/* ───────────── What is showing ───────────── */

test('status: taken down, not yet, finished or on the website', () => {
  assert.equal(core.statusOf({ hidden: true, posted: TODAY }, TODAY), 'hidden');
  assert.equal(core.statusOf({ posted: '2026-12-14' }, TODAY), 'scheduled');
  assert.equal(core.statusOf({ posted: '2026-12-01', showUntil: '2026-12-12' }, TODAY), 'finished');
  assert.equal(core.statusOf({ posted: '2026-12-01', showUntil: TODAY }, TODAY), 'current', 'it shows all through its last day');
  assert.equal(core.statusOf({ posted: '2026-12-01', showUntil: null }, TODAY), 'current');
});

test('"New" lasts three days', () => {
  assert.equal(core.isNew({ posted: TODAY }, TODAY), true);
  assert.equal(core.isNew({ posted: '2026-12-11' }, TODAY), true);
  assert.equal(core.isNew({ posted: '2026-12-10' }, TODAY), false);
  assert.equal(core.isNew({ posted: '2026-12-14' }, TODAY), false);
});

test('order: "keep at the top" first, then newest first', () => {
  const list = [
    { id: 'a', posted: '2026-12-01' },
    { id: 'b', posted: '2026-12-10' },
    { id: 'c', posted: '2026-11-01', pinned: true },
    { id: 'd', posted: '2026-12-10' },
  ];
  assert.deepEqual(core.sortCurrent(list).map((x) => x.id), ['c', 'd', 'b', 'a']);
  assert.deepEqual(list.map((x) => x.id), ['a', 'b', 'c', 'd'], 'the original list is not changed');
  const done = [
    { id: 'x', posted: '2026-10-01', showUntil: '2026-11-01' },
    { id: 'y', posted: '2026-10-05', showUntil: '2026-12-01' },
    { id: 'z', posted: '2026-09-01', showUntil: '2026-12-01' },
  ];
  assert.deepEqual(core.sortFinished(done).map((x) => x.id), ['y', 'z', 'x']);
});

/* ───────────── Checking before saving ───────────── */

test('a heading is needed, and a message or a photo', () => {
  const r = core.checkInput({}, { today: TODAY });
  assert.deepEqual(r.problems.map((p) => p.field), ['title', 'message']);
  assert.equal(r.problems[1].message, 'Please write a message, or add a photo.');
  assert.deepEqual(core.checkInput({ title: 'Photos', photos: [{}] }, { today: TODAY }).problems, []);
  assert.deepEqual(core.checkInput({ title: 'Hi', message: 'Hello' }, { today: TODAY }).problems, []);
});

test('lengths are checked in letters, not bytes', () => {
  assert.deepEqual(core.checkInput({ title: U(0x1F64F).repeat(100), message: 'x' }, { today: TODAY }).problems, []);
  const tooLong = core.checkInput({ title: 'x'.repeat(101), message: 'x' }, { today: TODAY }).problems;
  assert.equal(tooLong[0].field, 'title');
  assert.match(tooLong[0].message, /it has 101/);
  assert.equal(core.checkInput({ title: 'x', message: 'y'.repeat(5001) }, { today: TODAY }).problems[0].field, 'message');
  assert.equal(core.checkInput({ title: 'x', photos: new Array(9).fill({}) }, { today: TODAY }).problems[0].field, 'photos');
});

test('"show until" dates', () => {
  const check = (showUntil, extra = {}) => core.checkInput({ title: 'x', message: 'y', showUntil }, { today: TODAY, ...extra });
  assert.deepEqual(check(TODAY).problems, []);
  assert.deepEqual(check('').problems, []);
  assert.equal(check('').value.showUntil, null);
  assert.deepEqual(check(core.addDays(TODAY, 730)).problems, []);
  assert.match(check(core.addDays(TODAY, 731)).problems[0].message, /too far ahead/);
  assert.match(check('2026-12-12').problems[0].message, /already passed/);
  assert.deepEqual(check('2026-12-12', { allowPastShowUntil: true }).problems, [], 'an old one can still be edited');
  assert.match(check('2026-02-30').problems[0].message, /isn't a real date/);
});

test('"keep at the top" only when really asked for', () => {
  assert.equal(core.checkInput({ title: 'x', message: 'y', pinned: 'true' }, { today: TODAY }).value.pinned, false);
  assert.equal(core.checkInput({ title: 'x', message: 'y', pinned: true }, { today: TODAY }).value.pinned, true);
});

test('files written by hand are checked the same way', () => {
  const good = { title: 'Hello', posted: TODAY, showUntil: '2026-12-20', pinned: false, photos: [{ file: 'announcements/2026-12-13-hello-abcdef12.jpg', alt: 'The choir' }] };
  assert.deepEqual(core.checkStored(good, 'Message'), []);
  assert.deepEqual(core.checkStored({ ...good, photos: undefined }, ''), ['has no message and no photos']);
  assert.match(core.checkStored({ ...good, posted: new Date() }, 'x').join(), /"posted" must be a date in quotes/);
  assert.match(core.checkStored({ ...good, showUntil: '2026-12-01' }, 'x').join(), /"showUntil" is before "posted"/);
  assert.match(core.checkStored({ ...good, pinned: 'yes' }, 'x').join(), /"pinned" must be true or false/);
  assert.match(core.checkStored({ ...good, photos: 'photo.jpg' }, 'x').join(), /"photos" must be a list/);
  for (const file of ['../../settings.yml', 'announcements/Photo.JPG', 'people/pastor.jpg', 'announcements/a b.jpg']) {
    assert.match(core.checkStored({ ...good, photos: [{ file }] }, 'x').join(), /"file" must look like/, file);
  }
  assert.match(core.checkStored({ ...good, title: 5 }, 'x').join(), /"title" is missing/);
});

test('bank account numbers that are not the church\'s are found', () => {
  const official = '2048207618';
  assert.deepEqual(core.otherAccountNumbers('Pay to 0123456789 please', official), ['0123456789']);
  assert.deepEqual(core.otherAccountNumbers('Pay to 2048207618', official), []);
  assert.deepEqual(core.otherAccountNumbers('Pay to 2048 207 618', official), [], 'spaced out, still the church\'s');
  assert.deepEqual(core.otherAccountNumbers('Pay to 1234 567 890 or 1234567890', official), ['1234567890'], 'listed once');
  assert.deepEqual(core.otherAccountNumbers('Call 08031234567 or +2348031234567 or 0803123456', official), [], 'phone numbers are not accounts');
  assert.deepEqual(core.otherAccountNumbers('Ref 12345678901', official), [], 'eleven digits is not an account number');
});

/* ───────────── Photo layout ───────────── */

const shape = (width, height) => ({ width, height });

test('photo layouts are chosen from the photos\' shapes', () => {
  assert.equal(core.albumLayout([]), null);
  assert.deepEqual(core.albumLayout([shape(1000, 1000)]), { kind: 'one', tall: false, wide: false });
  assert.equal(core.albumLayout([shape(1080, 7000)]).tall, true, 'a long screenshot');
  assert.equal(core.albumLayout([shape(9000, 1300)]).wide, true, 'a panorama');
  assert.deepEqual(core.albumLayout([shape(3, 4), shape(3, 4)]), { kind: 'two', shape: '3x4', lead: null });
  assert.deepEqual(core.albumLayout([shape(3, 2), shape(1, 1), shape(1, 1)]), { kind: 'three', shape: '1x1', lead: 'natural' });
  assert.equal(core.albumLayout([shape(1, 3), shape(1, 1), shape(1, 1)]).lead, 'tall');
  assert.equal(core.albumLayout([shape(4, 1), shape(1, 1), shape(1, 1)]).lead, 'wide');
  assert.equal(core.albumLayout(new Array(4).fill(shape(4, 3))).shape, '4x3');
  assert.equal(core.albumLayout(new Array(6).fill(shape(4, 3))).kind, 'many');
  assert.equal(core.albumLayout([{}, { width: 0, height: 0 }]).shape, '1x1', 'unknown sizes count as square');
});

const photo = (i, extra = {}) => ({ src: `/p${i}.webp`, full: `/p${i}-full.webp`, width: 800, height: 600, alt: `Photo ${i}`, ...extra });

test('lists show four photos at most, with "+2" leading to the rest', () => {
  const html = core.renderAlbum([1, 2, 3, 4, 5, 6].map((i) => photo(i)), { mode: 'compact', moreHref: '/announcements/x.html' });
  assert.equal((html.match(/<img /g) || []).length, 4);
  assert.match(html, /album__item--more" href="\/announcements\/x\.html"/);
  assert.match(html, /\+2<\/span><span class="sr">, and 2 more photos<\/span>/);
  assert.equal((html.match(/ hidden>/g) || []).length, 2);
  const full = core.renderAlbum([1, 2, 3, 4, 5, 6].map((i) => photo(i)), { mode: 'full' });
  assert.equal((full.match(/<img /g) || []).length, 6);
  assert.match(full, /album--all/);
});

test('photo descriptions are made safe', () => {
  const html = core.renderAlbum([photo(1, { alt: '"><script>alert(1)</script>' })], { mode: 'compact' });
  assert.ok(!html.includes('<script'));
  assert.match(html, /alt="&quot;&gt;&lt;script&gt;/);
});

test('an announcement card', () => {
  const a = { id: '2026-12-13-hello', title: 'Hello <world>', message: 'Come *early*', posted: TODAY, showUntil: '2026-12-20', pinned: true, photos: [] };
  const html = core.renderAnnouncement(a, { mode: 'list', today: TODAY, href: '/announcements/2026-12-13-hello.html', shareUrl: 'https://church.example/a b' });
  assert.match(html, /Hello &lt;world&gt;/);
  assert.match(html, /ann__tag--top">Important/);
  assert.match(html, /ann__tag--new" data-new-until="2026-12-15">New/);
  assert.match(html, /data-until="2026-12-20"/);
  assert.match(html, /<strong>early<\/strong>/);
  assert.match(html, /wa\.me\/\?text=Hello%20%3Cworld%3E%20https%3A%2F%2Fchurch\.example%2Fa%20b/);
  const old = core.renderAnnouncement({ ...a, pinned: false, showUntil: '2026-12-12', posted: '2026-12-01' }, { mode: 'page', today: TODAY });
  assert.match(old, /It may be out of date/);
  assert.ok(!old.includes('ann__tag'), 'no "New" or "Important" on a finished one');
});

test('long messages fold in lists but show whole on their own page', () => {
  const message = `${'A'.repeat(300)}\n\n${'B'.repeat(300)}\n\n${'C'.repeat(300)}`;
  const a = { id: 'x', title: 'Long', message, posted: TODAY, photos: [] };
  assert.match(core.renderAnnouncement(a, { mode: 'list', today: TODAY }), /<details class="ann__more"><summary><span>Read more<\/span><\/summary>/);
  assert.ok(!core.renderAnnouncement(a, { mode: 'page', today: TODAY }).includes('<details'));
});

test('a home page line', () => {
  const html = core.renderHomeItem({ title: 'Hi & welcome', message: '*Everyone* is welcome', posted: TODAY, pinned: false }, { today: TODAY, href: '/x.html', icons: { megaphone: '<svg></svg>' } });
  assert.match(html, /Hi &amp; welcome/);
  assert.match(html, /Everyone is welcome/);
  assert.match(html, /ann-item__thumb--icon"><svg><\/svg>/);
});
