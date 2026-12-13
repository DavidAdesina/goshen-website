'use strict';
/**
 * The AWS Lambda entry point (api/handler.js), with stand-ins for the AWS SDK and a pretend GitHub,
 * so the glue between CloudFront, Lambda and the editor's server is checked without touching AWS.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const { world, jpeg } = require('./helpers');
const { fakeDynamo, fakeSns, fakeSsm } = require('./fake-aws');
const { demoAppKeys } = require('../tools/mock-github');

const SECRET = 's'.repeat(48);
const PARAM = '/goshen/editor/github-app';

/** Load a fresh copy of api/handler.js that finds the stand-ins when it asks for the AWS SDK. */
function loadHandler(modules) {
  const realResolve = Module._resolveFilename;
  Module._resolveFilename = function resolve(request, ...rest) {
    if (request in modules) return `fake:${request}`;
    return realResolve.call(this, request, ...rest);
  };
  for (const [name, exports] of Object.entries(modules)) {
    require.cache[`fake:${name}`] = { id: `fake:${name}`, filename: `fake:${name}`, loaded: true, exports };
  }
  const file = path.join(__dirname, '..', 'api', 'handler.js');
  delete require.cache[require.resolve(file)];
  const handler = require(file).handler;
  return { handler, restore() { Module._resolveFilename = realResolve; } };
}

function event(method, p, { headers = {}, body, base64 = false } = {}) {
  return {
    rawPath: p,
    requestContext: { http: { method } },
    headers: { 'X-Origin-Verify': SECRET, ...headers },
    body: body === undefined ? undefined : base64 ? Buffer.from(body).toString('base64') : body,
    isBase64Encoded: base64,
  };
}

function setUp(t, { appParam, extraEnv = {} } = {}) {
  const w = world();
  const keys = demoAppKeys();
  // The pretend GitHub checks the app's signature with this key pair's public half.
  const { createMockGitHub } = require('../tools/mock-github');
  const mock = createMockGitHub({ dir: w.dir, owner: 'church', repo: 'website', appId: '42', publicKey: keys.publicKey });
  const dynamo = fakeDynamo();
  const sns = fakeSns();
  const ssm = fakeSsm({ [PARAM]: appParam !== undefined ? appParam : JSON.stringify({ appId: '42', installationId: '7', privateKey: keys.privateKey }) });
  const env = { GITHUB_OWNER: 'church', GITHUB_REPO: 'website', GITHUB_BRANCH: 'main', GITHUB_APP_PARAM: PARAM, TABLE_NAME: 'editor', TOPIC_ARN: 'arn:aws:sns:eu-west-2:000000000000:test', ORIGIN_SECRET: SECRET, SITE_URL: 'https://church.example', ...extraEnv };
  const savedEnv = { ...process.env };
  Object.assign(process.env, env);
  const realFetch = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  const loaded = loadHandler({ '@aws-sdk/client-dynamodb': { ...dynamo.sdk }, '@aws-sdk/client-sns': sns.sdk, '@aws-sdk/client-ssm': ssm.sdk });
  t.after(() => {
    loaded.restore();
    globalThis.fetch = realFetch;
    for (const k of Object.keys(env)) { if (k in savedEnv) process.env[k] = savedEnv[k]; else delete process.env[k]; }
    w.cleanup();
  });
  return { handler: loaded.handler, dynamo, sns, mock, w };
}

/** Set up a phone straight in the (stand-in) DynamoDB table, as tools/editor-admin.mjs does. */
async function phoneKey(dynamo, name = 'Pastor') {
  const crypto = require('node:crypto');
  const key = crypto.randomBytes(32).toString('base64url');
  dynamo.client.table.set(`key#${crypto.createHash('sha256').update(key).digest('hex')}`, {
    pk: { S: `key#${crypto.createHash('sha256').update(key).digest('hex')}` }, id: { S: 'abcdef' }, name: { S: name }, role: { S: 'poster' },
    device: { S: 'Test' }, added: { S: '2026-12-13T09:00:00Z' }, lastUsed: { S: new Date().toISOString() },
  });
  return key;
}

test('requests that did not come through the website\'s own address are refused', async (t) => {
  const { handler } = setUp(t);
  const res = await handler(event('GET', '/api/editor/health', { headers: { 'X-Origin-Verify': 'wrong' } }));
  assert.equal(res.statusCode, 403);
  const none = await handler({ ...event('GET', '/api/editor/health'), headers: {} });
  assert.equal(none.statusCode, 403);
  const ok = await handler(event('GET', '/api/editor/health'));
  assert.equal(ok.statusCode, 200);
  assert.equal(JSON.parse(ok.body).ok, true);
  assert.equal(ok.headers['x-content-type-options'], 'nosniff');
});

test('with signed requests (Origin Access Control) no secret header is needed', async (t) => {
  const { handler } = setUp(t, { extraEnv: { ORIGIN_CHECK: 'iam', ORIGIN_SECRET: '' } });
  const res = await handler({ ...event('GET', '/api/editor/health'), headers: {} });
  assert.equal(res.statusCode, 200);
});

test('without signed requests, a missing secret is a start-up problem, not an open door', async (t) => {
  const { handler } = setUp(t, { extraEnv: { ORIGIN_CHECK: 'header', ORIGIN_SECRET: 'short' } });
  const quietError = console.error;
  console.error = () => {};
  t.after(() => { console.error = quietError; });
  assert.equal((await handler({ ...event('GET', '/api/editor/health'), headers: {} })).statusCode, 503);
});

test('a full save through Lambda: DynamoDB, GitHub and the email to David', async (t) => {
  const { handler, dynamo, sns, mock } = setUp(t);
  const key = await phoneKey(dynamo);
  const body = JSON.stringify({ title: 'Through Lambda', message: 'Hello.', ref: 'draft-lambda-1' });
  const res = await handler(event('POST', '/api/editor/announcements', { headers: { 'X-Editor-Key': key, 'content-type': 'application/json' }, body, base64: true }));
  assert.equal(res.statusCode, 201, res.body);
  assert.match(JSON.parse(res.body).item.id, /^\d{4}-\d{2}-\d{2}-through-lambda$/);
  assert.ok(mock.listFiles('content/announcements').some((n) => n.endsWith('through-lambda.md')));
  assert.equal(sns.published.length, 1);
  assert.match(sns.published[0].Subject, /new announcement "Through Lambda"/);
  assert.equal(sns.published[0].TopicArn, 'arn:aws:sns:eu-west-2:000000000000:test');
});

test('photos are sent back to the phone as bytes', async (t) => {
  const { handler, dynamo } = setUp(t);
  const key = await phoneKey(dynamo);
  const photo = await jpeg({ width: 40, height: 30 });
  const up = await handler(event('POST', '/api/editor/photos', { headers: { 'x-editor-key': key }, body: JSON.stringify({ data: photo.toString('base64') }) }));
  assert.equal(up.statusCode, 201, up.body);
  const { sha } = JSON.parse(up.body);
  const down = await handler(event('GET', `/api/editor/photos/${sha}`, { headers: { 'x-editor-key': key } }));
  assert.equal(down.statusCode, 200);
  assert.equal(down.isBase64Encoded, true);
  assert.equal(down.headers['Content-Type'], 'image/jpeg');
  assert.equal(Buffer.from(down.body, 'base64').subarray(0, 2).toString('hex'), 'ffd8');
});

test('before the GitHub App is set up, the phone gets a kind message (and it tries again later)', async (t) => {
  const { handler } = setUp(t, { appParam: 'not set yet' });
  const quietError = console.error;
  console.error = () => {};
  t.after(() => { console.error = quietError; });
  const res = await handler(event('GET', '/api/editor/health'));
  assert.equal(res.statusCode, 503);
  assert.match(JSON.parse(res.body).error.message, /safe on this phone/);
  const again = await handler(event('GET', '/api/editor/health'));
  assert.equal(again.statusCode, 503, 'it does not remember a failed start for ever');
});
