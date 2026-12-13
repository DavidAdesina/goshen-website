'use strict';
/**
 * Shared set-up for the automatic tests: a pretend GitHub (a real git repository in a temporary
 * folder), the editor's server wired to it, and helpers to act as the Pastor's phone.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createMockGitHub, createRepo, demoAppKeys } = require('../tools/mock-github');
const { createGitHub } = require('../api/github');
const { createApp } = require('../api/app');
const { createMemoryStore } = require('../api/store-memory');
const { createListNotify } = require('../api/notify');

let keysCache = null;
const quiet = { info() {}, warn() {}, error() {} };

function tempDir(prefix = 'goshen-test-') { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)); }

function world({ files = {}, now = '2026-12-13T09:00:00Z' } = {}) {
  const dir = tempDir();
  createRepo(dir, {
    files: {
      'content/settings.yml': 'name: Test church\ngiving:\n  accountNumber: "2048207618"\n',
      'content/announcements/README.md': '# Announcements\n',
      ...files,
    },
  });
  keysCache = keysCache || demoAppKeys();
  const mock = createMockGitHub({ dir, owner: 'church', repo: 'website', appId: '42', publicKey: keysCache.publicKey });
  const github = createGitHub({ owner: 'church', repo: 'website', app: { appId: '42', installationId: '7', privateKey: keysCache.privateKey }, apiUrl: 'https://api.github.test', fetchImpl: mock.fetch });
  let current = new Date(now);
  const clock = () => current;
  const store = createMemoryStore({ now: () => current.getTime() });
  const notify = createListNotify();
  const app = createApp({ github, store, notify, config: { siteUrl: 'https://church.example' }, clock, log: quiet });

  async function call(method, p, body, key) {
    const res = await app.handle({
      method, path: p,
      headers: { ...(key ? { 'x-editor-key': key } : {}), 'content-type': 'application/json' },
      body: body === undefined ? '' : (typeof body === 'string' ? body : JSON.stringify(body)),
    });
    const data = Buffer.isBuffer(res.body) ? res.body : JSON.parse(res.body);
    return { status: res.status, data, headers: res.headers };
  }

  /** Make a setup link straight in the store (as tools/editor-admin.mjs does) and use it on a new "phone". */
  async function phone(name = 'Pastor', role = 'poster') {
    const code = crypto.randomBytes(24).toString('base64url');
    await store.put({ pk: `invite#${crypto.createHash('sha256').update(code).digest('hex')}`, id: crypto.randomBytes(6).toString('base64url'), name, role, by: 'test', created: current.toISOString(), ttl: Math.floor(current.getTime() / 1000) + 7 * 86400 });
    const key = crypto.randomBytes(32).toString('base64url');
    const r = await call('POST', '/api/editor/setup', { code, key, device: 'Test phone' });
    if (r.status !== 200) throw new Error(`setup failed: ${JSON.stringify(r.data)}`);
    return key;
  }

  return {
    dir, mock, github, store, notify, app, call, phone,
    setNow(v) { current = new Date(v); },
    cleanup() { fs.rmSync(dir, { recursive: true, force: true }); },
  };
}

/** A real small JPEG made with sharp (optionally with hidden camera data and a GPS position). */
async function jpeg({ width = 64, height = 48, colour = '#3355aa', exif = false } = {}) {
  const sharp = require('sharp');
  let img = sharp({ create: { width, height, channels: 3, background: colour } }).jpeg({ quality: 80 });
  if (exif) img = img.withExif({ IFD0: { Make: 'Samsung', Model: 'Galaxy A54', Artist: 'Private Person' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '7/1 46/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '4/1 33/1 0/1' } });
  return img.toBuffer();
}

module.exports = { world, jpeg, tempDir, quiet };
