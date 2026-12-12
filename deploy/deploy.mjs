#!/usr/bin/env node
/**
 * Publish the website: build, check, upload to S3, clear CloudFront's cache.
 *
 *   npm run deploy
 *
 * Needs: the AWS CLI v2 signed in to the Goshen account as the "goshen"
 * profile (aws login --profile goshen), and Terraform (it reads the bucket
 * name and distribution ID from infra/ instead of you copying them).
 *
 * Safe by design: it stops before uploading anything if
 *   - the AWS profile is not the Goshen account (481764314957),
 *   - the build or `npm test` checks fail,
 *   - the built pages don't point at the live domain.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const PROFILE = 'goshen';
const ACCOUNT_ID = '481764314957';
const DOMAIN = 'goshenbiblelifeinternational.com';

function run(cmd, args, { capture = false } = {}) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: capture ? ['inherit', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8' });
  if (r.error) stop(`Could not run "${cmd}": ${r.error.message}. Is it installed?`);
  if (r.status !== 0) stop(`"${cmd} ${args[0]}" failed (exit code ${r.status}). Nothing more was uploaded.`);
  return r.stdout;
}

function stop(msg) {
  console.error(`\nSTOPPED: ${msg}`);
  process.exit(1);
}

// 1. Right account?
const who = JSON.parse(run('aws', ['sts', 'get-caller-identity', '--profile', PROFILE, '--output', 'json'], { capture: true }));
if (who.Account !== ACCOUNT_ID) stop(`AWS profile "${PROFILE}" is account ${who.Account}, not Goshen's ${ACCOUNT_ID}.`);
console.log(`Signed in to the Goshen account as ${who.Arn}`);

// 2. Where to upload (from Terraform's outputs).
const out = JSON.parse(run('terraform', [`-chdir=${path.join(ROOT, 'infra')}`, 'output', '-json'], { capture: true }));
const bucket = out.site_bucket?.value;
const distributionId = out.cloudfront_distribution_id?.value;
if (!bucket || !distributionId) stop('Terraform outputs site_bucket / cloudfront_distribution_id are missing. Has `terraform apply` finished?');
const s3 = `s3://${bucket}`;

// 3. Build and check.
run(process.execPath, ['build.js']);
run(process.execPath, ['tools/check.js']);
const home = readFileSync(path.join(DIST, 'index.html'), 'utf8');
if (!home.includes(`<link rel="canonical" href="https://${DOMAIN}/">`)) {
  stop(`dist/index.html doesn't point at https://${DOMAIN}/. Check siteUrl in content/settings.yml.`);
}

// 4. Upload, with the right cache time for each kind of file.
const sync = (...args) => run('aws', ['s3', 'sync', DIST, s3, '--profile', PROFILE, '--only-show-errors', ...args]);

// Pictures: the name changes whenever the picture changes, so browsers can keep them for a year.
// --size-only: same name and size means same picture, so unchanged ones aren't re-uploaded.
sync('--exclude', '*', '--include', 'img/*', '--size-only',
  '--cache-control', 'public, max-age=31536000, immutable');

// Fonts: never change.
sync('--exclude', '*', '--include', 'assets/fonts/*',
  '--cache-control', 'public, max-age=31536000');

// Everything else that isn't a page (site.css, site.js, logos, favicon, sitemap...): names stay
// the same when they change, so only 1 hour.
sync('--exclude', '*.html', '--exclude', 'img/*', '--exclude', 'assets/fonts/*',
  '--cache-control', 'public, max-age=3600');

// Pages last: 5 minutes, so updates show quickly. Uploaded after the files they use.
sync('--exclude', '*', '--include', '*.html',
  '--content-type', 'text/html; charset=utf-8',
  '--cache-control', 'public, max-age=300');

// Remove files that are no longer in the build.
sync('--delete');

// 5. Tell CloudFront to fetch fresh copies.
run('aws', ['cloudfront', 'create-invalidation', '--distribution-id', distributionId, '--paths', '/*',
  '--profile', PROFILE, '--output', 'text', '--query', 'Invalidation.Id']);

console.log(`\nDone. Live at https://${DOMAIN}/ within a few minutes.`);
