#!/usr/bin/env node
/**
 * The whole announcements system, running on this computer, to try before anything is published.
 *
 *   npm run demo            then open the links it prints (on this computer, or a phone on the same Wi-Fi)
 *
 * What runs here:
 *   - a pretend GitHub: a real git repository in .demo/origin.git, started from a copy of this folder;
 *   - the editor's server (api/), exactly the code that will run on AWS, talking to the pretend GitHub;
 *   - pretend "GitHub Actions": every time something is saved, the website is rebuilt from the
 *     pretend GitHub (with the real build.js) and the new version is served, like the live site;
 *   - the website and the editor at http://localhost:8090, and a control panel at /demo where you can
 *     pretend to be David pushing a change, take GitHub down, slow the internet, fail a build, or
 *     change today's date.
 *
 * Nothing here touches the real website, GitHub or AWS. Delete .demo/ to start completely fresh.
 */
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { createMockGitHub, createRepo, demoAppKeys, git } = require('./mock-github');
const { createGitHub } = require('../api/github');
const { createApp } = require('../api/app');
const { createMemoryStore } = require('../api/store-memory');
const { createListNotify } = require('../api/notify');
const core = require('../src/lib/announcements-core');

const ROOT = path.join(__dirname, '..');
const DEMO = path.join(ROOT, '.demo');
const ORIGIN = path.join(DEMO, 'origin.git');
const CHECKOUT = path.join(DEMO, 'checkout');
const PORT = Number(process.env.PORT) || 8090;
const HEADERS = { ...require('../deploy/security-headers.json') };
// Plain http on this computer: these two only make sense on the real https site.
HEADERS['Content-Security-Policy'] = HEADERS['Content-Security-Policy'].replace('; upgrade-insecure-requests', '');
delete HEADERS['Strict-Transport-Security'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain', '.svg': 'image/svg+xml', '.json': 'application/json' };

const say = (msg) => console.log(`[${new Date().toLocaleTimeString('en-GB')}] ${msg}`);

/* ───────────── Pretend world ───────────── */

const sim = {
  fakeToday: null,       // 'YYYY-MM-DD' or null
  apiDelayMs: 0,         // slow internet
  apiOffline: false,     // the phone can't reach the server
  failBuilds: 0,         // the next N builds fail
  dropReplies: 0,        // the next N saves reach the server, but the answer never gets back to the phone
  deployDelayMs: 4000,   // pretend upload time after a build
};
const keys = demoAppKeys();
let mock;
let store;
let notify;
let app;
let site = { dir: null, commit: null, builtAt: null };
const builds = [];       // history for the control panel

function clock() {
  if (!sim.fakeToday) return new Date();
  const now = new Date();
  return new Date(`${sim.fakeToday}T${now.toISOString().slice(11)}`);
}

function seed(fresh) {
  if (fresh || !fs.existsSync(ORIGIN)) {
    // Only the pretend GitHub and its checkout: test pictures and screenshots in .demo/ are kept.
    for (const part of ['origin.git', 'checkout', 'checkout.index']) fs.rmSync(path.join(DEMO, part), { recursive: true, force: true });
    fs.mkdirSync(DEMO, { recursive: true });
    say('Copying this folder into a pretend GitHub (.demo/origin.git)\u2026');
    createRepo(ORIGIN, { fromWorkTree: ROOT });
  }
  mock = createMockGitHub({ dir: ORIGIN, owner: 'goshen', repo: 'goshen-website', appId: '1000', publicKey: keys.publicKey, log: (m) => say(`pretend GitHub: ${m}`) });
  const github = createGitHub({ owner: 'goshen', repo: 'goshen-website', app: { appId: '1000', installationId: '2000', privateKey: keys.privateKey }, apiUrl: 'https://api.github.demo', fetchImpl: mock.fetch, now: () => Date.now() });
  store = createMemoryStore({ now: () => clock().getTime() });
  notify = createListNotify();
  const log = { info: (l) => { try { const e = JSON.parse(l); if (e.event === 'request') say(`server: ${e.method} ${e.path} -> ${e.status} (${e.ms} ms)`); } catch { /* ignore */ } }, warn: (l) => say(`server warning: ${l}`), error: (l) => say(`server error: ${l}`) };
  app = createApp({ github, store, notify, config: { siteUrl: `http://localhost:${PORT}` }, clock, log });
  store.put({ pk: 'config#help', name: 'David', whatsapp: '447700900123' });   // a made-up number reserved for drama
  mock.onRefUpdate(() => queueBuild('a change was saved'));
}

async function makeInvite(name, role) {
  const code = crypto.randomBytes(24).toString('base64url');
  await store.put({ pk: `invite#${crypto.createHash('sha256').update(code).digest('hex')}`, id: crypto.randomBytes(6).toString('base64url'), name, role, by: 'demo', created: new Date().toISOString(), ttl: Math.floor(clock().getTime() / 1000) + 7 * 86400 });
  return code;
}

/* ───────────── Pretend GitHub Actions: rebuild after every change ───────────── */

let building = false;
let again = false;

function queueBuild(reason) {
  if (building) { again = true; return; }
  runBuild(reason);
}

function checkout(commit) {
  fs.mkdirSync(CHECKOUT, { recursive: true });
  git(ROOT, ['--git-dir', ORIGIN, '--work-tree', CHECKOUT, 'read-tree', '-u', '--reset', commit], { env: { GIT_INDEX_FILE: path.join(DEMO, 'checkout.index') } });
}

function runNode(args, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env }, windowsHide: true });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('close', (code) => resolve({ code, out }));
  });
}

async function runBuild(reason) {
  building = true;
  again = false;
  const commit = mock.head();
  const entry = { commit: commit.slice(0, 7), reason, started: new Date().toISOString(), result: 'building' };
  builds.unshift(entry);
  builds.length = Math.min(builds.length, 20);
  say(`pretend GitHub Actions: building ${commit.slice(0, 7)} (${reason})\u2026`);
  try {
    if (sim.failBuilds > 0) {
      sim.failBuilds--;
      await new Promise((r) => setTimeout(r, 2500));
      throw new Error('Pretend failure (from the demo control panel)');
    }
    checkout(commit);
    const out = path.join(DEMO, site.dir && site.dir.endsWith('site-1') ? 'site-2' : 'site-1');
    const env = { GOSHEN_CONTENT_DIR: path.join(CHECKOUT, 'content'), GOSHEN_DIST_DIR: out, ...(sim.fakeToday ? { GOSHEN_TODAY: sim.fakeToday } : {}) };
    const b = await runNode(['build.js'], env);
    if (b.code !== 0) throw new Error(b.out.trim().split('\n').slice(-6).join('\n'));
    const c = await runNode(['tools/check.js'], { GOSHEN_DIST_DIR: out });
    if (c.code !== 0) throw new Error(c.out.trim().split('\n').slice(-6).join('\n'));
    await new Promise((r) => setTimeout(r, sim.deployDelayMs));
    site = { dir: out, commit, builtAt: new Date().toISOString() };
    entry.result = 'live';
    say(`pretend GitHub Actions: ${commit.slice(0, 7)} is live. ${b.out.trim().split('\n')[0]}`);
  } catch (err) {
    entry.result = 'failed';
    entry.error = err.message;
    say(`pretend GitHub Actions: build FAILED: ${err.message}`);
    await notify('GitHub Actions: the website could not be published', `The build for commit ${commit.slice(0, 7)} failed:\n\n${err.message}\n\nThe live website has not changed. Look at the Actions tab on GitHub.`);
  } finally {
    entry.finished = new Date().toISOString();
    building = false;
    if (again) queueBuild('changes saved during the last build');
  }
}

/* ───────────── Control panel actions ───────────── */

function newestAnnouncement() {
  const names = mock.listFiles('content/announcements').filter((n) => n.endsWith('.md') && n.toLowerCase() !== 'readme.md').sort();
  return names.length ? names[names.length - 1] : null;
}

async function examplePhoto(label, w, h, colour) {
  const sharp = require('sharp');
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${colour}"/><rect x="6" y="6" width="${w - 12}" height="${h - 12}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="4"/><text x="50%" y="50%" font-family="Arial" font-size="${Math.round(Math.min(h / 9, (w * 0.85) / (label.length * 0.62)))}" fill="#fff" text-anchor="middle" dominant-baseline="middle">${label}</text></svg>`);
  return sharp(svg).jpeg({ quality: 80 }).toBuffer();
}

const ACTIONS = {
  async invite({ person = 'Pastor', role = 'poster' }) {
    return { code: await makeInvite(core.cleanTitle(String(person)).slice(0, 40) || 'Pastor', role === 'admin' ? 'admin' : 'poster') };
  },
  async davidEditsNewest() {
    const name = newestAnnouncement();
    if (!name) throw new Error('There are no announcements yet. Post one first.');
    const file = `content/announcements/${name}`;
    const text = mock.readFile(file).toString('utf8');
    const stamp = new Date().toLocaleTimeString('en-GB');
    const changed = text.replace(/^title: "(.*)"$/m, (m, t) => `title: "${t.replace(/ \(changed by David\)$/, '')} (changed by David)"`)
      .replace(/\s*\(David changed this at [0-9:]+\)\s*$/, '\n').replace(/\s*$/, `\n\n(David changed this at ${stamp})\n`);
    mock.pushAsDavid({ [file]: changed }, `Change the heading of ${name} on the computer`);
    return { message: `David changed the heading of ${name} on his computer.` };
  },
  async davidPushesOther() {
    const file = 'content/announcements/README.md';
    const text = (mock.readFile(file) || Buffer.from('# Announcements\n')).toString('utf8');
    mock.pushAsDavid({ [file]: `${text.replace(/\n*$/, '\n')}\n<!-- demo change ${new Date().toISOString()} -->\n` }, 'Small change made on the computer');
    return { message: 'David pushed a change to another file.' };
  },
  async raceNextSave() {
    mock.faults.beforeRefUpdate = async () => { await ACTIONS.davidPushesOther(); say('demo: David pushed at the exact moment of the next save'); };
    return { message: 'The next save will collide with a push from David (it should still work).' };
  },
  async githubDown({ on }) { mock.faults.down = !!on; return { message: on ? 'GitHub is now "down".' : 'GitHub is back.' }; },
  async slow({ ms }) { sim.apiDelayMs = Math.max(0, Math.min(30000, Number(ms) || 0)); return { message: `Each request to the server now takes ${sim.apiDelayMs / 1000}s longer.` }; },
  async offline({ on }) { sim.apiOffline = !!on; return { message: on ? 'The phone now "can\'t reach" the server.' : 'The phone can reach the server again.' }; },
  async dropReply({ n }) { sim.dropReplies = Math.max(0, Number(n) || 1); return { message: 'The next save will reach the server, but the phone won\'t hear back (weak signal).' }; },
  async failBuilds({ n }) { sim.failBuilds = Math.max(0, Number(n) || 0); return { message: `The next ${sim.failBuilds} build(s) will fail.` }; },
  async deployDelay({ seconds }) { sim.deployDelayMs = Math.max(0, Math.min(600, Number(seconds) || 0)) * 1000; return { message: `Publishing now takes about ${seconds}s extra after each build.` }; },
  async today({ date }) {
    sim.fakeToday = core.isValidDate(date) ? date : null;
    queueBuild('the date changed');
    return { message: sim.fakeToday ? `Pretending today is ${core.formatLong(sim.fakeToday)}.` : 'Using the real date.' };
  },
  async rebuild() { queueBuild('asked from the control panel'); return { message: 'Rebuilding.' }; },
  async examples() {
    const t = core.todayInLagos(clock());
    const files = {};
    const add = async (slug, title, message, photos, extra = '') => {
      const id = `${t}-${slug}`;
      const list = [];
      for (const [i, [w, h, colour]] of photos.entries()) {
        const data = await examplePhoto(`EXAMPLE PHOTO ${i + 1}`, w, h, colour);
        const sha = require('../api/files').gitBlobSha(data);
        const file = core.photoFile(id, sha);
        files[`content/images/${file}`] = data;
        list.push(`  - file: "${file}"`);
      }
      files[`content/announcements/${id}.md`] = `---\ntitle: "${title}"\nposted: "${t}"\nshowUntil: "${core.addDays(t, 14)}"\n${extra}${list.length ? `photos:\n${list.join('\n')}\n` : ''}by: "Demo"\n---\n\n${message}\n`;
    };
    await add('example-one-photo', 'EXAMPLE: one photo', 'This is an *example* to show the layout. It is not real.\n\nCall 0803 123 4567 or visit www.example.com.', [[1600, 1200, '#1d3bd1']]);
    await add('example-three-photos', 'EXAMPLE: three photos', 'This is an example to show the layout with three photos. It is not real.', [[1200, 1600, '#9b1f6e'], [1600, 1200, '#0b9150'], [1600, 1200, '#e8462e']], 'pinned: true\n');
    await add('example-many-photos', 'EXAMPLE: six photos', 'This is an example to show the layout with six photos (the last tile says +2). It is not real.', [[1200, 1200, '#1d3bd1'], [1200, 1200, '#4b22b8'], [1200, 1200, '#0b9150'], [1200, 1200, '#e8462e'], [1200, 1200, '#b97a06'], [1200, 1200, '#2a1fa8']]);
    await add('example-words-only', 'EXAMPLE: words only', `This is an example of a long message with no photos. It is not real.\n\n${'The church will gather for a special time of prayer and thanksgiving. '.repeat(8)}\n\n${'Everyone is welcome. Bring a friend. '.repeat(6)}`, []);
    mock.pushAsDavid(files, 'Add EXAMPLE announcements (demo only)');
    return { message: 'Four EXAMPLE announcements added (clearly marked, demo only).' };
  },
  async reset() {
    while (building) await new Promise((r) => setTimeout(r, 200));   // let a build that is running finish first
    seed(true);
    site = { dir: null, commit: null, builtAt: null };
    builds.length = 0;
    Object.assign(sim, { fakeToday: null, apiDelayMs: 0, apiOffline: false, failBuilds: 0, dropReplies: 0 });
    await runBuild('started again from scratch');
    return { message: 'Everything was reset to a fresh copy. Phones need setting up again.', invites: await printInvites() };
  },
};

async function panelState() {
  return {
    sim, faults: { githubDown: mock.faults.down, raceArmed: !!mock.faults.beforeRefUpdate },
    site: { commit: site.commit && site.commit.slice(0, 7), builtAt: site.builtAt, building },
    builds, emails: notify.sent.slice(-30).reverse(), log: mock.log(15),
    people: (await store.list('key#')).map((p) => ({ name: p.name, role: p.role, device: p.device, lastUsed: p.lastUsed })),
  };
}

/* ───────────── The web server ───────────── */

function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) return a.address;
  }
  return null;
}

function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function serveStatic(req, res, urlPath) {
  const base = urlPath.startsWith('/demo') ? path.join(__dirname, 'demo-page') : site.dir;
  if (!base) { res.writeHead(503, { 'Content-Type': 'text/plain' }).end('The website is still being built. Try again in a few seconds.'); return; }
  let rel = urlPath.startsWith('/demo') ? urlPath.replace(/^\/demo\/?/, '/') : urlPath;
  if (rel === '/') rel = '/index.html';
  // Like the live site: /editor works as well as /editor.html.
  const last = rel.slice(rel.lastIndexOf('/') + 1);
  if (last && !last.includes('.')) rel += '.html';
  let file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base)) { res.writeHead(403).end(); return; }
  let status = 200;
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    status = 404;
    file = path.join(site.dir || base, '404.html');
  }
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  const cache = /\/(announcements\/live\.json|editor-sw\.js)$/.test(urlPath) ? 'no-cache' : type.startsWith('text/html') ? 'no-cache' : 'public, max-age=60';
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': cache, ...HEADERS });
  fs.createReadStream(file).pipe(res);
}

async function handle(req, res) {
  let url;
  try { url = new URL(req.url, 'http://demo'); } catch { res.writeHead(400).end(); return; }
  const p = decodeURIComponent(url.pathname);

  if (p.startsWith('/api/')) {
    if (sim.apiOffline) { req.socket.destroy(); return; }
    if (sim.apiDelayMs) await new Promise((r) => setTimeout(r, sim.apiDelayMs));
    let body;
    try { body = await readBody(req); } catch { res.writeHead(413).end(); return; }
    const out = await app.handle({ method: req.method, path: p, headers: req.headers, body });
    if (sim.dropReplies > 0 && req.method !== 'GET' && /^\/api\/editor\/announcements/.test(p)) {
      sim.dropReplies--;
      say(`demo: the server saved it (${out.status}), but the answer was lost on the way back to the phone`);
      req.socket.destroy();
      return;
    }
    res.writeHead(out.status, { ...out.headers, ...HEADERS });
    res.end(out.body);
    return;
  }

  if (p === '/demo/api/state' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(await panelState()));
    return;
  }
  if (p === '/demo/api/action' && req.method === 'POST') {
    let input = {};
    try { input = JSON.parse((await readBody(req)).toString('utf8') || '{}'); } catch { /* empty */ }
    const fn = ACTIONS[input.name];
    let out;
    try {
      if (!fn) throw new Error('Unknown action');
      out = { ok: true, ...(await fn(input)) };
    } catch (err) {
      out = { ok: false, message: err.message };
    }
    if (out.code) out.link = `/editor#setup=${out.code}`;
    say(`control panel: ${input.name}: ${out.message || (out.ok ? 'done' : 'failed')}`);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(out));
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  serveStatic(req, res, p);
}

async function printInvites() {
  const lan = lanAddress();
  const pastor = await makeInvite('Pastor', 'poster');
  const david = await makeInvite('David', 'admin');
  const links = {
    pastor: [`http://localhost:${PORT}/editor#setup=${pastor}`, lan && `http://${lan}:${PORT}/editor#setup=${pastor}`].filter(Boolean),
    david: [`http://localhost:${PORT}/editor#setup=${david}`, lan && `http://${lan}:${PORT}/editor#setup=${david}`].filter(Boolean),
  };
  return links;
}

async function main() {
  const fresh = process.argv.includes('--fresh') || !fs.existsSync(ORIGIN);
  seed(fresh);
  if (!fresh) say('Using the pretend GitHub from last time (.demo/origin.git). Start with --fresh to copy this folder again.');
  await runBuild('starting the demo');
  const server = http.createServer((req, res) => { handle(req, res).catch((err) => { say(`demo error: ${err.stack}`); try { res.writeHead(500).end(); } catch { /* closed */ } }); });
  server.listen(PORT, '0.0.0.0', async () => {
    const links = await printInvites();
    const lan = lanAddress();
    console.log(`
\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
 The announcements demo is running.

 Website:        http://localhost:${PORT}/${lan ? `      (phone on the same Wi-Fi: http://${lan}:${PORT}/)` : ''}
 Control panel:  http://localhost:${PORT}/demo

 Set up a "phone" for the Pastor (each link works once; open it in a phone-sized window):
   ${links.pastor.join('\n   ')}
 Set up one for David (can also add and remove people):
   ${links.david.join('\n   ')}

 More setup links: on the control panel. Press Ctrl+C to stop.
\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
`);
  });
}

if (require.main === module) main();
module.exports = { ACTIONS, sim };
