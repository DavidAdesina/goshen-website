'use strict';
/**
 * AWS Lambda entry point for the announcements editor's server (see infra/editor.tf).
 *
 * CloudFront sends goshenbiblelifeinternational.com/api/* here. Only CloudFront can reach it, one of two ways
 * (infra/editor.tf, variable editor_origin_check):
 *   iam    (normal)  CloudFront signs each request (Origin Access Control) and the Lambda's address only
 *                    accepts signed requests, so it can't be used directly at all;
 *   header (fallback) CloudFront adds a secret header (x-origin-verify) that this code checks.
 *
 * Settings come from environment variables (set by Terraform):
 *   GITHUB_OWNER, GITHUB_REPO, GITHUB_BRANCH   where the website's files are
 *   GITHUB_APP_PARAM                           SSM parameter holding the GitHub App's details (JSON:
 *                                              { "appId", "installationId", "privateKey" })
 *   TABLE_NAME                                 DynamoDB table (people, setup links, photos)
 *   TOPIC_ARN                                  SNS topic that emails David
 *   ORIGIN_CHECK                               'iam' or 'header' (see above)
 *   ORIGIN_SECRET                              with 'header': the secret value CloudFront adds (x-origin-verify)
 *   SITE_URL                                   https://goshenbiblelifeinternational.com
 */
const crypto = require('node:crypto');
const { createApp } = require('./app');
const { createGitHub } = require('./github');
const { createDynamoStore } = require('./store-dynamo');
const { createSnsNotify } = require('./notify');

let ready = null;

async function setUp() {
  // The AWS SDK v3 is part of the Lambda Node.js runtime.
  const ddb = require('@aws-sdk/client-dynamodb');
  const sns = require('@aws-sdk/client-sns');
  const ssm = require('@aws-sdk/client-ssm');
  const ssmClient = new ssm.SSMClient({});
  const param = async (Name) => (await ssmClient.send(new ssm.GetParameterCommand({ Name, WithDecryption: true }))).Parameter.Value;
  const appJson = await param(process.env.GITHUB_APP_PARAM);
  const originCheck = process.env.ORIGIN_CHECK === 'iam' ? 'iam' : 'header';
  const originSecret = process.env.ORIGIN_SECRET;
  if (originCheck === 'header' && (!originSecret || originSecret.length < 32)) throw new Error('ORIGIN_SECRET is not set');
  let app;
  try { app = JSON.parse(appJson); } catch { app = null; }
  if (!app || !app.appId || !app.installationId || !app.privateKey) {
    throw new Error(`${process.env.GITHUB_APP_PARAM} does not hold the GitHub App details yet (see infra/README.md, "The announcements editor")`);
  }
  const github = createGitHub({ owner: process.env.GITHUB_OWNER, repo: process.env.GITHUB_REPO, branch: process.env.GITHUB_BRANCH || 'main', app });
  const store = createDynamoStore({ table: process.env.TABLE_NAME, client: new ddb.DynamoDBClient({}), sdk: ddb });
  const notify = createSnsNotify({ topicArn: process.env.TOPIC_ARN, client: new sns.SNSClient({}), sdk: sns });
  return { originCheck, originSecret, app: createApp({ github, store, notify, config: { siteUrl: process.env.SITE_URL } }) };
}

function same(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

exports.handler = async (event) => {
  try {
    ready = ready || setUp();
    const { originCheck, originSecret, app } = await ready.catch((err) => { ready = null; throw err; });
    const headers = Object.fromEntries(Object.entries(event.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    if (originCheck === 'header' && !same(headers['x-origin-verify'], originSecret)) {
      return { statusCode: 403, headers: { 'content-type': 'application/json' }, body: '{"ok":false,"error":{"code":"forbidden","message":"Forbidden"}}' };
    }
    const body = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64') : event.body) : '';
    const res = await app.handle({ method: event.requestContext?.http?.method || 'GET', path: event.rawPath || '/', headers, body });
    const binary = Buffer.isBuffer(res.body);
    return {
      statusCode: res.status,
      headers: { ...res.headers, 'x-content-type-options': 'nosniff' },
      body: binary ? res.body.toString('base64') : res.body,
      isBase64Encoded: binary,
    };
  } catch (err) {
    console.error(JSON.stringify({ event: 'startup-error', message: err.message }));
    return {
      statusCode: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      body: JSON.stringify({ ok: false, error: { code: 'server', message: 'The announcements editor is not working just now. Your announcement is safe on this phone. Please try again later, or contact David.' } }),
    };
  }
};
