#!/usr/bin/env node
/**
 * Publish the website: build, check, upload to S3, clear CloudFront's cache.
 *
 * Normally this runs by itself on GitHub (.github/workflows/publish.yml) whenever something is
 * pushed to main, when the Pastor posts from the announcements editor, and every night just after
 * midnight in Lagos (so finished events and announcements move to "past"). That run uses:
 *
 *   node deploy/deploy.mjs --ci      (AWS access comes from GitHub's own sign-in to AWS, no keys)
 *
 * By hand on David's computer (rarely needed now):
 *
 *   npm run deploy
 *
 * Needs: the AWS CLI v2 signed in to the Goshen account as the "goshen" profile
 * (aws login --profile goshen), and Terraform (for the bucket name and distribution ID).
 *
 * Safe by design: it stops before uploading anything if
 *   - (by hand) this computer's copy is not exactly what is on GitHub: uncommitted changes, or
 *     missing the Pastor's latest announcements. Publishing an old copy would take them off the site;
 *   - the AWS account is not Goshen's (481764314957);
 *   - the build or the checks fail;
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
const CI = process.argv.includes('--ci');
const awsAuth = CI ? [] : ['--profile', PROFILE];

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

// 0. By hand: only ever publish exactly what is on GitHub.
if (!CI) {
  run('git', ['fetch', '--quiet', 'origin', 'main']);
  const changes = run('git', ['status', '--porcelain'], { capture: true }).trim();
  if (changes) stop(`There are changes on this computer that are not committed:\n${changes}\nCommit and push them first (pushing publishes the site by itself).`);
  const here = run('git', ['rev-parse', 'HEAD'], { capture: true }).trim();
  const github = run('git', ['rev-parse', 'origin/main'], { capture: true }).trim();
  if (here !== github) {
    stop('This computer\'s copy is not the same as GitHub\'s main branch. The Pastor may have posted announcements '
      + 'since you last pulled, and publishing this copy would take them off the website.\n'
      + 'Run "git pull" (and "git push" your own commits). Pushing publishes the site by itself, so this is rarely needed.');
  }
}

// 1. Right account?
const who = JSON.parse(run('aws', ['sts', 'get-caller-identity', ...awsAuth, '--output', 'json'], { capture: true }));
if (who.Account !== ACCOUNT_ID) stop(`The AWS sign-in is account ${who.Account}, not Goshen's ${ACCOUNT_ID}.`);
console.log(`Signed in to the Goshen account as ${who.Arn}`);

// 2. Where to upload: on GitHub from the workflow's settings, by hand from Terraform's outputs.
let bucket;
let distributionId;
if (CI) {
  bucket = process.env.SITE_BUCKET;
  distributionId = process.env.DISTRIBUTION_ID;
  if (!bucket || !distributionId) stop('SITE_BUCKET and DISTRIBUTION_ID must be set (GitHub repository variables, see deploy/README.md).');
} else {
  const out = JSON.parse(run('terraform', [`-chdir=${path.join(ROOT, 'infra')}`, 'output', '-json'], { capture: true }));
  bucket = out.site_bucket?.value;
  distributionId = out.cloudfront_distribution_id?.value;
  if (!bucket || !distributionId) stop('Terraform outputs site_bucket / cloudfront_distribution_id are missing. Has `terraform apply` finished?');
}
const s3 = `s3://${bucket}`;

// 3. Build and check.
run(process.execPath, ['build.js']);
run(process.execPath, ['tools/check.js']);
const home = readFileSync(path.join(DIST, 'index.html'), 'utf8');
if (!home.includes(`<link rel="canonical" href="https://${DOMAIN}/">`)) {
  stop(`dist/index.html doesn't point at https://${DOMAIN}/. Check siteUrl in content/settings.yml.`);
}

// 4. Upload, with the right cache time for each kind of file.
const sync = (...args) => run('aws', ['s3', 'sync', DIST, s3, ...awsAuth, '--only-show-errors', ...args]);
// Files the announcements editor must always see fresh: what is live, and the editor's offline helper.
const FRESH = ['announcements/live.json', 'editor-sw.js'];
const notFresh = FRESH.flatMap((f) => ['--exclude', f]);

// Pictures: the name changes whenever the picture changes, so browsers can keep them for a year.
// --size-only: same name and size means same picture, so unchanged ones aren't re-uploaded.
sync('--exclude', '*', '--include', 'img/*', '--size-only',
  '--cache-control', 'public, max-age=31536000, immutable');

// Fonts: never change.
sync('--exclude', '*', '--include', 'assets/fonts/*',
  '--cache-control', 'public, max-age=31536000');

// Everything else that isn't a page (site.css, site.js, logos, favicon, sitemap...): names stay
// the same when they change, so only 1 hour.
sync('--exclude', '*.html', '--exclude', 'img/*', '--exclude', 'assets/fonts/*', ...notFresh,
  '--cache-control', 'public, max-age=3600');

// Pages: 5 minutes, so updates show quickly. Uploaded after the files they use.
sync('--exclude', '*', '--include', '*.html',
  '--content-type', 'text/html; charset=utf-8',
  '--cache-control', 'public, max-age=300');

// Remove files that are no longer in the build.
sync('--delete', '--exclude', 'announcements/live.json', '--exclude', 'editor-sw.js');

// 5. Tell CloudFront to fetch fresh copies, and wait until it has.
const invalidation = run('aws', ['cloudfront', 'create-invalidation', '--distribution-id', distributionId, '--paths', '/*',
  ...awsAuth, '--output', 'text', '--query', 'Invalidation.Id'], { capture: true }).trim();
run('aws', ['cloudfront', 'wait', 'invalidation-completed', '--distribution-id', distributionId, '--id', invalidation, ...awsAuth]);

// 6. Last: the list of what is live. The editor tells the Pastor "it is on the website" when this
// changes, so it goes up only once visitors are really being shown the new pages.
sync('--exclude', '*', ...FRESH.flatMap((f) => ['--include', f]), '--cache-control', 'no-cache');

console.log(`\nDone. Live at https://${DOMAIN}/ within a few minutes.`);
