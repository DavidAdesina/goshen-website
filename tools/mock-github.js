'use strict';
/**
 * A pretend GitHub for the demo and the automatic tests, kept in a real git repository on this
 * computer. It answers the same requests the editor's server makes to GitHub (api/github.js), with
 * the same rules: a commit is only accepted on top of the very latest one, photos must exist before
 * a folder can point at them, and so on. So the tests exercise the real save-and-retry logic.
 *
 * It can also be told to misbehave (be down, be slow, lose a race) to test what the Pastor sees.
 *
 *   const gh = createMockGitHub({ dir, appId, publicKey });
 *   gh.fetch(url, init)   -> a fetch()-like answer, for api/github.js's fetchImpl
 *   gh.faults             -> { down, slowMs, beforeRefUpdate }
 */
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const GIT_ENV = {
  GIT_AUTHOR_NAME: 'goshen-editor[bot]', GIT_AUTHOR_EMAIL: 'editor@example.invalid',
  GIT_COMMITTER_NAME: 'GitHub', GIT_COMMITTER_EMAIL: 'noreply@example.invalid',
};

function git(dir, args, { input, env, allowFail = false, binary = false } = {}) {
  const r = spawnSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', ...args], {
    cwd: dir, input: typeof input === 'string' ? Buffer.from(input, 'utf8') : input,
    env: { ...process.env, ...GIT_ENV, ...env }, maxBuffer: 512 * 1024 * 1024, windowsHide: true,
    ...(binary ? {} : { encoding: 'utf8' }),
  });
  if (r.error) throw r.error;
  if (r.status !== 0 && !allowFail) throw new Error(`git ${args.join(' ')} failed: ${String(r.stderr).trim()}`);
  return allowFail ? r : (binary ? r.stdout : r.stdout.replace(/\n$/, ''));
}

/** Make a bare repository whose main branch holds `files` ({ path: text or Buffer }) or a folder's files. */
function createRepo(dir, { files, fromWorkTree } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, ['init', '--bare', '--initial-branch=main', '.']);
  const index = path.join(os.tmpdir(), `goshen-seed-${process.pid}-${Date.now()}.index`);
  try {
    if (fromWorkTree) {
      // Stored with plain line endings, as a real commit from Windows would be.
      git(fromWorkTree, ['-c', 'core.autocrlf=true', '--git-dir', dir, '--work-tree', fromWorkTree, 'add', '-A'], { env: { GIT_INDEX_FILE: index } });
    } else {
      for (const [p, data] of Object.entries(files || {})) {
        const sha = git(dir, ['hash-object', '-w', '--stdin'], { input: Buffer.isBuffer(data) ? data : Buffer.from(data) });
        git(dir, ['update-index', '--add', '--cacheinfo', `100644,${sha},${p}`], { env: { GIT_INDEX_FILE: index } });
      }
    }
    const tree = git(dir, ['write-tree'], { env: { GIT_INDEX_FILE: index } });
    const commit = git(dir, ['commit-tree', tree, '-m', 'Starting copy of the website'], { env: { GIT_AUTHOR_NAME: 'David', GIT_COMMITTER_NAME: 'David' } });
    git(dir, ['update-ref', 'refs/heads/main', commit]);
    return commit;
  } finally {
    fs.rmSync(index, { force: true });
  }
}

/** Read many blobs at once (git cat-file --batch). Returns Map oid -> Buffer. */
function readBlobs(dir, oids) {
  const out = new Map();
  if (!oids.length) return out;
  const buf = git(dir, ['cat-file', '--batch'], { input: `${oids.join('\n')}\n`, binary: true });
  let i = 0;
  while (i < buf.length) {
    const nl = buf.indexOf(0x0a, i);
    const [oid, type, size] = buf.slice(i, nl).toString('utf8').split(' ');
    if (type === 'missing') { i = nl + 1; continue; }
    const n = Number(size);
    out.set(oid, buf.slice(nl + 1, nl + 1 + n));
    i = nl + 1 + n + 1;
  }
  return out;
}

function lsTree(dir, expr) {
  const r = git(dir, ['ls-tree', expr], { allowFail: true });
  if (r.status !== 0) return null;
  return String(r.stdout).split('\n').filter(Boolean).map((line) => {
    const [meta, name] = line.split('\t');
    const [mode, type, oid] = meta.split(' ');
    return { mode, type, oid, name };
  });
}

/** Take a file out of a temporary index (works in a bare repository, unlike --force-remove). */
function removeFromIndex(dir, file, env) {
  git(dir, ['update-index', '--index-info'], { env, input: `0 ${'0'.repeat(40)}\t${file}\n` });
}

function objectType(dir, expr) {
  const r = git(dir, ['cat-file', '-t', expr], { allowFail: true });
  return r.status === 0 ? String(r.stdout).trim() : null;
}

function b64url(buf) { return Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); }

function createMockGitHub({ dir, owner = 'church', repo = 'website', appId = '1', publicKey = null, log = () => {} }) {
  const tokens = new Set();
  const faults = { down: false, slowMs: 0, beforeRefUpdate: null, failGraphql: false };
  const calls = [];
  const listeners = new Set();
  const repoPath = `/repos/${owner}/${repo}`;

  const reply = (status, data) => ({ status, data });
  const notFound = () => reply(404, { message: 'Not Found' });

  function verifyJwt(auth) {
    const jwt = String(auth || '').replace(/^Bearer /, '');
    const [h, b, s] = jwt.split('.');
    if (!h || !b || !s) return false;
    let body;
    try { body = JSON.parse(Buffer.from(b.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()); } catch { return false; }
    if (String(body.iss) !== String(appId)) return false;
    const now = Math.floor(Date.now() / 1000);
    if (!(body.exp > now && body.iat <= now + 60)) return false;
    if (!publicKey) return true;
    const sig = Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    return crypto.createVerify('RSA-SHA256').update(`${h}.${b}`).verify(publicKey, sig);
  }

  function graphql({ operationName, variables }) {
    if (faults.failGraphql) return reply(200, { data: null, errors: [{ message: 'Something went wrong while executing your query.' }] });
    const v = variables || {};
    if (v.owner !== owner || v.name !== repo) return reply(200, { data: { repository: null }, errors: [{ type: 'NOT_FOUND', message: `Could not resolve to a Repository with the name '${v.owner}/${v.name}'.` }] });
    if (operationName === 'Head') {
      const ref = v.ref.replace(/^refs\/heads\//, '');
      const r = git(dir, ['rev-parse', '--verify', `refs/heads/${ref}`], { allowFail: true });
      if (r.status !== 0) return reply(200, { data: { repository: { ref: null } } });
      const oid = String(r.stdout).trim();
      return reply(200, { data: { repository: { ref: { target: { oid, tree: { oid: git(dir, ['rev-parse', `${oid}^{tree}`]) } } } } } });
    }
    const treeWithText = (expr) => {
      const entries = lsTree(dir, expr);
      if (!entries) return null;
      const blobs = readBlobs(dir, entries.filter((e) => e.type === 'blob').map((e) => e.oid));
      return { entries: entries.map((e) => ({ name: e.name, type: e.type, oid: e.oid, object: e.type === 'blob' ? { text: blobs.get(e.oid).toString('utf8'), isTruncated: false } : {} })) };
    };
    const tree = (expr) => {
      if (objectType(dir, expr) !== 'tree') return null;
      return { entries: lsTree(dir, expr).map((e) => ({ name: e.name, type: e.type, oid: e.oid })) };
    };
    const blob = (expr) => {
      if (objectType(dir, expr) !== 'blob') return null;
      const oid = git(dir, ['rev-parse', expr]);
      return { oid, text: readBlobs(dir, [oid]).get(oid).toString('utf8') };
    };
    if (operationName === 'Snapshot') {
      return reply(200, { data: { repository: { anns: objectType(dir, v.anns) === 'tree' ? treeWithText(v.anns) : null, photos: tree(v.photos), settings: blob(v.settings) } } });
    }
    if (operationName === 'FileAt') {
      return reply(200, { data: { repository: { file: blob(v.file), photos: tree(v.photos) } } });
    }
    return reply(200, { errors: [{ message: `Unknown operation ${operationName}` }] });
  }

  async function handle(method, url, headers, body) {
    calls.push({ method, path: url.pathname });
    if (faults.slowMs) await new Promise((r) => setTimeout(r, faults.slowMs));
    if (faults.down) return reply(503, { message: 'Service Unavailable' });
    const p = url.pathname;
    const auth = headers.authorization || headers.Authorization;

    let m = /^\/app\/installations\/([^/]+)\/access_tokens$/.exec(p);
    if (m && method === 'POST') {
      if (!verifyJwt(auth)) return reply(401, { message: 'A JSON web token could not be decoded' });
      const token = `ghs_${crypto.randomBytes(18).toString('hex')}`;
      tokens.add(token);
      return reply(201, { token, expires_at: new Date(Date.now() + 3600e3).toISOString() });
    }
    if (!tokens.has(String(auth || '').replace(/^Bearer /, ''))) return reply(401, { message: 'Bad credentials' });

    if (p === '/graphql' && method === 'POST') return graphql(body || {});
    if (!p.startsWith(`${repoPath}/`)) return notFound();
    const rest = p.slice(repoPath.length);

    if (rest === '/commits' && method === 'GET') {
      const sha = url.searchParams.get('sha') || 'main';
      const file = url.searchParams.get('path');
      const n = Math.min(100, Number(url.searchParams.get('per_page')) || 30);
      const r = git(dir, ['log', '-n', String(n), '--format=%H%x00%an%x00%aI%x00%B%x1e', sha, ...(file ? ['--', file] : [])], { allowFail: true });
      if (r.status !== 0) return notFound();
      return reply(200, String(r.stdout).split('\x1e').map((s) => s.replace(/^\n/, '')).filter(Boolean).map((s) => {
        const [h, an, date, msg] = s.split('\x00');
        return { sha: h, commit: { message: msg.replace(/\n$/, ''), author: { name: an, date }, committer: { date } } };
      }));
    }
    if (rest === '/git/blobs' && method === 'POST') {
      const data = body.encoding === 'base64' ? Buffer.from(body.content, 'base64') : Buffer.from(String(body.content), 'utf8');
      return reply(201, { sha: git(dir, ['hash-object', '-w', '--stdin'], { input: data }) });
    }
    m = /^\/git\/blobs\/([0-9a-f]{40})$/.exec(rest);
    if (m && method === 'GET') {
      if (objectType(dir, m[1]) !== 'blob') return notFound();
      const data = readBlobs(dir, [m[1]]).get(m[1]);
      return reply(200, { sha: m[1], size: data.length, encoding: 'base64', content: data.toString('base64').replace(/.{60}/g, '$&\n') });
    }
    if (rest === '/git/trees' && method === 'POST') {
      const index = path.join(os.tmpdir(), `goshen-tree-${process.pid}-${crypto.randomBytes(4).toString('hex')}.index`);
      try {
        const env = { GIT_INDEX_FILE: index };
        if (body.base_tree) {
          if (objectType(dir, body.base_tree) !== 'tree') return reply(422, { message: 'Invalid tree info' });
          git(dir, ['read-tree', body.base_tree], { env });
        }
        for (const e of body.tree || []) {
          if (e.sha === null) { removeFromIndex(dir, e.path, env); continue; }
          let sha = e.sha;
          if (e.content !== undefined) sha = git(dir, ['hash-object', '-w', '--stdin'], { input: Buffer.from(e.content, 'utf8') });
          else if (objectType(dir, sha) !== 'blob') return reply(422, { message: `GitRPC::BadObjectState: tree.sha ${sha} is not a valid blob` });
          git(dir, ['update-index', '--add', '--cacheinfo', `${e.mode || '100644'},${sha},${e.path}`], { env });
        }
        return reply(201, { sha: git(dir, ['write-tree'], { env }) });
      } finally {
        fs.rmSync(index, { force: true });
      }
    }
    if (rest === '/git/commits' && method === 'POST') {
      if (objectType(dir, body.tree) !== 'tree') return reply(422, { message: 'Tree SHA does not exist' });
      const parents = (body.parents || []).flatMap((x) => ['-p', x]);
      return reply(201, { sha: git(dir, ['commit-tree', body.tree, ...parents, '-F', '-'], { input: body.message }) });
    }
    m = /^\/git\/refs\/heads\/(.+)$/.exec(rest);
    if (m && method === 'PATCH') {
      if (faults.beforeRefUpdate) { const f = faults.beforeRefUpdate; faults.beforeRefUpdate = null; await f(); }
      const ref = `refs/heads/${m[1]}`;
      const current = git(dir, ['rev-parse', ref]);
      if (current !== body.sha && !body.force) {
        const ff = git(dir, ['merge-base', '--is-ancestor', current, body.sha], { allowFail: true });
        if (ff.status !== 0) return reply(422, { message: 'Update is not a fast forward' });
      }
      const r = git(dir, ['update-ref', ref, body.sha, current], { allowFail: true });
      if (r.status !== 0) return reply(422, { message: 'Update is not a fast forward' });
      log(`ref ${ref} -> ${body.sha.slice(0, 7)}`);
      listeners.forEach((fn) => { try { fn(body.sha); } catch { /* ignore */ } });
      return reply(200, { ref, object: { sha: body.sha, type: 'commit' } });
    }
    return notFound();
  }

  /** fetch()-compatible entry point (api/github.js calls this instead of the internet). */
  async function fetchLike(input, init = {}) {
    const url = new URL(String(input));
    const headers = {};
    Object.entries(init.headers || {}).forEach(([k, v]) => { headers[k.toLowerCase()] = v; });
    let body = null;
    if (init.body) { try { body = JSON.parse(init.body); } catch { body = null; } }
    let r;
    try {
      r = await handle(String(init.method || 'GET').toUpperCase(), url, headers, body);
    } catch (err) {
      r = reply(500, { message: `mock error: ${err.message}` });
    }
    const text = r.data === undefined ? '' : JSON.stringify(r.data);
    return { ok: r.status >= 200 && r.status < 300, status: r.status, text: async () => text, json: async () => r.data };
  }

  /** Commit straight onto main, as David pushing from his laptop would. files: { path: text | null (delete) } */
  function pushAsDavid(files, message = 'Change made on the computer') {
    const index = path.join(os.tmpdir(), `goshen-push-${process.pid}-${crypto.randomBytes(4).toString('hex')}.index`);
    try {
      const env = { GIT_INDEX_FILE: index };
      const head = git(dir, ['rev-parse', 'refs/heads/main']);
      git(dir, ['read-tree', head], { env });
      for (const [p, data] of Object.entries(files)) {
        if (data === null) { removeFromIndex(dir, p, env); continue; }
        const sha = git(dir, ['hash-object', '-w', '--stdin'], { input: Buffer.isBuffer(data) ? data : Buffer.from(data) });
        git(dir, ['update-index', '--add', '--cacheinfo', `100644,${sha},${p}`], { env });
      }
      const tree = git(dir, ['write-tree'], { env });
      const commit = git(dir, ['commit-tree', tree, '-p', head, '-F', '-'], { input: message, env: { GIT_AUTHOR_NAME: 'David Adesina', GIT_COMMITTER_NAME: 'David Adesina' } });
      git(dir, ['update-ref', 'refs/heads/main', commit, head]);
      listeners.forEach((fn) => { try { fn(commit); } catch { /* ignore */ } });
      return commit;
    } finally {
      fs.rmSync(index, { force: true });
    }
  }

  function readFile(p, rev = 'main') {
    const r = git(dir, ['cat-file', 'blob', `${rev}:${p}`], { allowFail: true, binary: true });
    return r.status === 0 ? r.stdout : null;
  }

  function listFiles(folder, rev = 'main') { return (lsTree(dir, `${rev}:${folder}`) || []).map((e) => e.name); }
  function head() { return git(dir, ['rev-parse', 'refs/heads/main']); }
  function log_(n = 20) { return git(dir, ['log', '-n', String(n), '--format=%h %an: %s', 'main']).split('\n'); }
  function onRefUpdate(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  return { fetch: fetchLike, faults, calls, pushAsDavid, readFile, listFiles, head, log: log_, onRefUpdate, dir, owner, repo };
}

/** A key pair for the pretend GitHub App (made fresh each time; never a real key). */
function demoAppKeys() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  return {
    privateKey: privateKey.export({ type: 'pkcs1', format: 'pem' }),
    publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
  };
}

module.exports = { createMockGitHub, createRepo, demoAppKeys, git, b64url };
