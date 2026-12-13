'use strict';
/**
 * The website build with announcements in it: a copy of the real content plus test announcements
 * of every kind, built for a fixed "today", then put through the same checks as the real site.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const sharp = require('sharp');
const files = require('../api/files');
const { tempDir } = require('./helpers');

const ROOT = path.join(__dirname, '..');
const TODAY = '2026-12-13';

function makeSite(t) {
  const dir = tempDir('goshen-build-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync(path.join(ROOT, 'content'), path.join(dir, 'content'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'content', 'announcements'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'content', 'images', 'announcements'), { recursive: true });
  return dir;
}

function addAnnouncement(dir, id, a) {
  fs.writeFileSync(path.join(dir, 'content', 'announcements', `${id}.md`), files.toFile({ posted: id.slice(0, 10), ...a }));
}

async function addPhoto(dir, file, width, height, colour) {
  const buf = await sharp({ create: { width, height, channels: 3, background: colour } }).jpeg().toBuffer();
  fs.writeFileSync(path.join(dir, 'content', 'images', file), buf);
}

function build(dir, today = TODAY) {
  const env = { ...process.env, GOSHEN_CONTENT_DIR: path.join(dir, 'content'), GOSHEN_DIST_DIR: path.join(dir, 'dist'), GOSHEN_TODAY: today };
  const b = spawnSync(process.execPath, ['build.js'], { cwd: ROOT, env, encoding: 'utf8' });
  if (b.status !== 0) return { ok: false, output: b.stdout + b.stderr };
  const c = spawnSync(process.execPath, ['tools/check.js'], { cwd: ROOT, env, encoding: 'utf8' });
  assert.equal(c.status, 0, `the site checks failed:\n${c.stdout}${c.stderr}`);
  assert.match(c.stdout, /All \d+ pages passed/);
  const read = (p) => fs.readFileSync(path.join(dir, 'dist', p), 'utf8');
  const exists = (p) => fs.existsSync(path.join(dir, 'dist', p));
  return { ok: true, output: b.stdout, read, exists, live: JSON.parse(read('announcements/live.json')) };
}

test('announcements of every kind are built into the right places', async (t) => {
  const dir = makeSite(t);
  await addPhoto(dir, 'announcements/2026-12-13-harvest-aaaaaaa1.jpg', 1200, 900, '#aa4422');
  await addPhoto(dir, 'announcements/2026-12-13-harvest-aaaaaaa2.jpg', 600, 3000, '#2244aa');
  await addPhoto(dir, 'announcements/2026-12-13-harvest-aaaaaaa3.jpg', 900, 900, '#22aa44');
  addAnnouncement(dir, '2026-12-01-building-fund', { title: 'Building fund', pinned: true, message: 'Kept at the top.' });
  addAnnouncement(dir, '2026-12-13-harvest', {
    title: 'Harvest <photos>', message: 'Photos from *harvest*. <script>alert(1)</script>',
    photos: [1, 2, 3].map((n) => ({ file: `announcements/2026-12-13-harvest-aaaaaaa${n}.jpg`, alt: `Harvest ${n}` })),
  });
  addAnnouncement(dir, '2026-12-10-choir', { title: 'Choir practice', showUntil: TODAY, message: 'Last day today.' });
  addAnnouncement(dir, '2026-12-05-vigil', { title: 'Night vigil', message: 'Friday.' });
  addAnnouncement(dir, '2026-11-20-old-news', { title: 'Old news', showUntil: '2026-12-12', message: 'Finished yesterday.' });
  addAnnouncement(dir, '2026-12-11-mistake', { title: 'Posted by mistake', hidden: true, message: 'Taken down.' });
  addAnnouncement(dir, '2026-12-20-not-yet', { title: 'Not yet', message: 'Dated in the future by hand.' });

  const site = build(dir);
  assert.ok(site.ok, site.output);
  assert.match(site.output, /4 current, 1 earlier announcements/);

  const list = site.read('announcements.html');
  const order = ['Building fund', 'Harvest &lt;photos&gt;', 'Choir practice', 'Night vigil'].map((s) => list.indexOf(s));
  assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), `order on the page: ${order}`);
  assert.match(list, /Earlier announcements[\s\S]*Old news/);
  assert.ok(!list.includes('<script>alert(1)'), 'a script in a message is shown as text');
  assert.match(list, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(list, /<strong>harvest<\/strong>/);
  for (const hidden of ['Posted by mistake', 'Not yet']) {
    assert.ok(!list.includes(hidden), `${hidden} is not on the page`);
    assert.ok(!site.read('index.html').includes(hidden));
  }

  for (const id of ['2026-12-01-building-fund', '2026-12-13-harvest', '2026-12-10-choir', '2026-12-05-vigil', '2026-11-20-old-news']) {
    assert.ok(site.exists(`announcements/${id}.html`), `${id} has its own page`);
  }
  assert.ok(!site.exists('announcements/2026-12-11-mistake.html'), 'a taken-down one has no page');
  assert.ok(!site.exists('announcements/2026-12-20-not-yet.html'));
  assert.match(site.read('announcements/2026-11-20-old-news.html'), /It may be out of date/);

  const home = site.read('index.html');
  for (const title of ['Building fund', 'Harvest &lt;photos&gt;', 'Choir practice']) assert.ok(home.includes(title), `${title} on the home page`);
  assert.ok(!home.includes('Night vigil'), 'the home page shows three at most');

  assert.deepEqual(Object.keys(site.live.live).sort(), ['2026-11-20-old-news', '2026-12-01-building-fund', '2026-12-05-vigil', '2026-12-10-choir', '2026-12-13-harvest']);
  const text = fs.readFileSync(path.join(dir, 'content', 'announcements', '2026-12-13-harvest.md'), 'utf8');
  assert.equal(site.live.live['2026-12-13-harvest'], files.versionOf(text), 'the editor can tell when its change is live');
  assert.equal(site.live.today, TODAY);
  const tall = site.live.photos['announcements/2026-12-13-harvest-aaaaaaa2.jpg'];
  assert.ok(tall && tall.width < tall.height && site.exists(tall.src.replace(/^\//, '')), JSON.stringify(tall));

  const robots = site.read('robots.txt');
  assert.match(robots, /Disallow: \/editor/);
  assert.match(robots, /Disallow: \/api\//);
  assert.ok(site.exists('editor.html'), 'the editor is built too');
});

test('no announcements at all: the page says so kindly', async (t) => {
  const dir = makeSite(t);
  const site = build(dir);
  assert.ok(site.ok, site.output);
  const list = site.read('announcements.html');
  assert.match(list, /<p class="empty" data-ann-empty >/, 'the "no announcements" message is showing');
  assert.match(list, /data-ann-earlier-band hidden/);
  assert.deepEqual(site.live.live, {});
});

test('a file broken by hand stops the build with a clear message (the live site stays as it was)', async (t) => {
  const dir = makeSite(t);
  fs.writeFileSync(path.join(dir, 'content', 'announcements', '2026-12-13-broken.md'), '---\ntitle: "x"\nposted: 13/12/2026\n---\nHello');
  const site = build(dir);
  assert.equal(site.ok, false);
  assert.match(site.output, /2026-12-13-broken\.md: "posted" must be a date in quotes/);
});
