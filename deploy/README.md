# Hosting notes

Live at https://goshenbiblelifeinternational.com: private S3 bucket behind CloudFront
on the $0/month Free flat-rate plan, in the church's own AWS account.
All of it is built by Terraform in `infra/` (see `infra/README.md`).

## Publishing changes

**Publishing is automatic.** GitHub Actions (`.github/workflows/publish.yml`) runs
`npm ci`, `npm test` and `node deploy/deploy.mjs --ci` whenever something reaches `main`
(a push, or the Pastor posting from the announcements editor), and every night at 00:05 Lagos time
so finished events and announcements move to "past". Runs never overlap: a new one waits for the last.

- In `--ci` mode there is no AWS profile. GitHub signs in to AWS as the role `goshen-website-github-deploy`
  (`infra/github-actions.tf`), with no stored keys. The bucket and distribution come from the environment.
- It needs two GitHub **repository variables** (Settings → Secrets and variables → Actions → Variables):
  `AWS_DEPLOY_ROLE_ARN` and `ALERT_TOPIC_ARN`, from `terraform output deploy_role_arn` and
  `terraform output alert_topic_arn`. They are not secret.
- If a run fails (for example a check fails, so nothing is uploaded), an email
  "Goshen website: publishing failed" goes to the editor's alert list.

By hand (rarely needed, for example if GitHub is down):

```bash
git pull                     # get the Pastor's latest announcements first
aws login --profile goshen   # only if the session has expired
npm run deploy               # build, check, upload, clear CloudFront's cache
```

`deploy/deploy.mjs` stops before uploading if this computer's copy isn't exactly what is on GitHub
(uncommitted changes, or behind `origin/main`, which would take the Pastor's newest announcements off the site),
if the AWS profile isn't the Goshen account, if any check fails, or if the pages don't point at the live domain.

Cache times it sets: pictures in `img/` 1 year (names change when pictures change),
fonts 1 year, other files 1 hour, pages 5 minutes. Two files are `no-cache` (browsers check for a newer copy every
time): `announcements/live.json` (the editor reads it to see when a change is live) and `editor-sw.js` (the editor's
offline helper). They are uploaded last, after CloudFront's cache has finished clearing, so "it's live" is never
reported before the pages are. Pages link to `assets/site.css` and `assets/site.js` with a
`?v=` tag made from their contents (build.js), so a styling change reaches browsers with the next page load.

## Security headers

`security-headers.json` lists the headers. CloudFront sends them from a CloudFront Function
(`infra/cloudfront.tf`), because the Free plan only allows AWS-managed response header policies.
If you change one, change both. Test at https://securityheaders.com.
