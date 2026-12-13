'use strict';
/**
 * Talking to GitHub, where the website's files live.
 *
 * The editor's server signs in as a GitHub App that is allowed to change files in this one
 * repository and nothing else. Saving an announcement makes one commit on the main branch;
 * GitHub Actions then builds and publishes the website (.github/workflows/publish.yml).
 *
 * Two people saving at the same moment can't overwrite each other: a commit is only accepted if
 * it was made on top of the very latest version (a "fast-forward"). If someone else got there
 * first (David pushing from his laptop, or a second phone), the change is worked out again on
 * top of theirs and tried again.
 */
const crypto = require('node:crypto');

class GitHubError extends Error {
  constructor(status, message, data) { super(message); this.status = status; this.data = data; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** The short-lived signed note that proves the server is the GitHub App (RS256 JWT). */
function appJwt(appId, privateKey, nowSec) {
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ iat: nowSec - 60, exp: nowSec + 9 * 60, iss: String(appId) }));
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${body}`).sign(privateKey);
  return `${head}.${body}.${b64url(sig)}`;
}

const Q_HEAD = `query Head($owner: String!, $name: String!, $ref: String!) {
  repository(owner: $owner, name: $name) {
    ref(qualifiedName: $ref) { target { oid ... on Commit { tree { oid } } } }
  }
}`;

const Q_SNAPSHOT = `query Snapshot($owner: String!, $name: String!, $anns: String!, $photos: String!, $settings: String!) {
  repository(owner: $owner, name: $name) {
    anns: object(expression: $anns) { ... on Tree { entries { name type oid object { ... on Blob { text isTruncated } } } } }
    photos: object(expression: $photos) { ... on Tree { entries { name type oid } } }
    settings: object(expression: $settings) { ... on Blob { text } }
  }
}`;

const Q_FILE_AT = `query FileAt($owner: String!, $name: String!, $file: String!, $photos: String!) {
  repository(owner: $owner, name: $name) {
    file: object(expression: $file) { oid ... on Blob { text } }
    photos: object(expression: $photos) { ... on Tree { entries { name type oid } } }
  }
}`;

const ANNS = 'content/announcements';
const PHOTOS = 'content/images/announcements';

/**
 * options:
 *   owner, repo, branch ('main')
 *   app: { appId, installationId, privateKey }   or   token: a fixed token (tests)
 *   apiUrl: 'https://api.github.com' (the demo points this at its pretend GitHub)
 */
function createGitHub(options) {
  const { owner, repo, branch = 'main', app, token: fixedToken, apiUrl = 'https://api.github.com', fetchImpl = globalThis.fetch, timeoutMs = 15000, now = () => Date.now() } = options;
  let cached = null;
  const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  async function send(method, path, body, auth, { retries = 2 } = {}) {
    for (let attempt = 0; ; attempt++) {
      let res;
      try {
        res = await fetchImpl(apiUrl + path, {
          method,
          headers: {
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'goshen-announcements-editor',
            ...(auth ? { Authorization: auth } : {}),
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        if (attempt < retries) { await sleep(400 * (attempt + 1)); continue; }
        throw new GitHubError(0, `GitHub could not be reached (${err.name === 'TimeoutError' ? 'it took too long' : err.message})`);
      }
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = { message: text.slice(0, 300) }; }
      if (res.ok) return data;
      if ((res.status >= 500 || res.status === 429) && attempt < retries) { await sleep(500 * (attempt + 1)); continue; }
      throw new GitHubError(res.status, (data && data.message) || `GitHub answered ${res.status}`, data);
    }
  }

  async function token(force) {
    if (fixedToken) return fixedToken;
    if (!force && cached && cached.expires - now() > 5 * 60e3) return cached.token;
    const jwt = appJwt(app.appId, app.privateKey, Math.floor(now() / 1000));
    const res = await send('POST', `/app/installations/${encodeURIComponent(app.installationId)}/access_tokens`,
      { repositories: [repo], permissions: { contents: 'write' } }, `Bearer ${jwt}`);
    cached = { token: res.token, expires: Date.parse(res.expires_at) || now() + 50 * 60e3 };
    return cached.token;
  }

  async function api(method, path, body, opts) {
    try {
      return await send(method, path, body, `Bearer ${await token()}`, opts);
    } catch (err) {
      if (err.status === 401 && !fixedToken) return send(method, path, body, `Bearer ${await token(true)}`, opts);
      throw err;
    }
  }

  async function graphql(operationName, query, variables) {
    const res = await api('POST', '/graphql', { query, variables: { owner, name: repo, ...variables }, operationName });
    if (res && res.errors && res.errors.length) throw new GitHubError(502, `GitHub: ${res.errors.map((e) => e.message).join('; ')}`, res);
    return res.data;
  }

  /** The latest commit on the branch and its folder tree. */
  async function head() {
    const d = await graphql('Head', Q_HEAD, { ref: `refs/heads/${branch}` });
    const target = d && d.repository && d.repository.ref && d.repository.ref.target;
    if (!target) throw new GitHubError(404, `The ${branch} branch was not found`);
    return { commit: target.oid, tree: target.tree.oid };
  }

  /** All announcement files (with their text) and photo names, as they are in one commit. */
  async function snapshot(commit) {
    const d = await graphql('Snapshot', Q_SNAPSHOT, { anns: `${commit}:${ANNS}`, photos: `${commit}:${PHOTOS}`, settings: `${commit}:content/settings.yml` });
    const r = d.repository;
    const files = ((r.anns && r.anns.entries) || []).filter((e) => e.type === 'blob' && /\.md$/.test(e.name) && e.name.toLowerCase() !== 'readme.md');
    const truncated = files.find((e) => !e.object || e.object.isTruncated || typeof e.object.text !== 'string');
    if (truncated) throw new GitHubError(502, `${ANNS}/${truncated.name} could not be read`);
    return {
      commit,
      files: files.map((e) => ({ name: e.name, sha: e.oid, text: e.object.text })),
      photos: new Map(((r.photos && r.photos.entries) || []).filter((e) => e.type === 'blob').map((e) => [e.name, e.oid])),
      settingsText: (r.settings && r.settings.text) || '',
    };
  }

  /** One announcement file as it was in an earlier commit, with the photo names of that time. */
  async function fileAt(commit, id) {
    const d = await graphql('FileAt', Q_FILE_AT, { file: `${commit}:${ANNS}/${id}.md`, photos: `${commit}:${PHOTOS}` });
    const r = d.repository;
    return {
      text: r.file && typeof r.file.text === 'string' ? r.file.text : null,
      sha: r.file ? r.file.oid : null,
      photos: new Map(((r.photos && r.photos.entries) || []).filter((e) => e.type === 'blob').map((e) => [e.name, e.oid])),
    };
  }

  /** The commits that changed one announcement, newest first. */
  async function history(id, perPage = 25) {
    const q = new URLSearchParams({ sha: branch, path: `${ANNS}/${id}.md`, per_page: String(perPage) });
    const list = await api('GET', `${repoPath}/commits?${q}`);
    return (Array.isArray(list) ? list : []).map((c) => ({
      commit: c.sha,
      message: (c.commit && c.commit.message) || '',
      author: (c.commit && c.commit.author && c.commit.author.name) || '',
      date: (c.commit && (c.commit.author && c.commit.author.date)) || (c.commit && c.commit.committer && c.commit.committer.date) || '',
    }));
  }

  async function createBlob(buf) {
    const res = await api('POST', `${repoPath}/git/blobs`, { content: Buffer.from(buf).toString('base64'), encoding: 'base64' });
    return res.sha;
  }

  async function readBlob(sha) {
    const res = await api('GET', `${repoPath}/git/blobs/${sha}`);
    if (!res || res.encoding !== 'base64') throw new GitHubError(502, 'GitHub sent the photo in an unexpected form');
    return Buffer.from(res.content.replace(/\s+/g, ''), 'base64');
  }

  /**
   * Make one commit on top of the latest one.
   * plan(snapshot) works out the change from the files as they are now. It returns
   *   { entries: [{ path, content } | { path, sha } | { path, remove: true }], message, result }
   * or { unchanged: true, result } when there is nothing to do (for example, a repeated request).
   * If someone else commits in between, plan() is run again on top of their change.
   */
  async function commit(plan, { attempts = 5 } = {}) {
    for (let attempt = 1; ; attempt++) {
      const h = await head();
      const snap = await snapshot(h.commit);
      const p = await plan(snap);
      if (p.unchanged) return { commit: h.commit, unchanged: true, result: p.result };
      const tree = await api('POST', `${repoPath}/git/trees`, {
        base_tree: h.tree,
        tree: p.entries.map((e) => (e.remove
          ? { path: e.path, mode: '100644', type: 'blob', sha: null }
          : e.sha ? { path: e.path, mode: '100644', type: 'blob', sha: e.sha } : { path: e.path, mode: '100644', type: 'blob', content: e.content })),
      });
      const made = await api('POST', `${repoPath}/git/commits`, { message: p.message, tree: tree.sha, parents: [h.commit] });
      try {
        await api('PATCH', `${repoPath}/git/refs/heads/${branch}`, { sha: made.sha, force: false }, { retries: 1 });
        return { commit: made.sha, result: p.result };
      } catch (err) {
        // 422 "Update is not a fast forward": someone else saved first. Work it out again on top of theirs.
        if ((err.status === 422 || err.status === 409) && attempt < attempts) { await sleep(150 * attempt + Math.floor(Math.random() * 200)); continue; }
        throw err;
      }
    }
  }

  return { head, snapshot, fileAt, history, createBlob, readBlob, commit, graphql, api, paths: { ANNS, PHOTOS } };
}

module.exports = { createGitHub, GitHubError, appJwt, Q_HEAD, Q_SNAPSHOT, Q_FILE_AT };
