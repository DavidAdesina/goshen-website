# Hosting notes

Live at https://goshenbiblelifeinternational.com: private S3 bucket behind CloudFront
on the $0/month Free flat-rate plan, in the church's own AWS account.
All of it is built by Terraform in `infra/` (see `infra/README.md`).

## Publishing changes

```bash
aws login --profile goshen   # only if the session has expired
npm run deploy               # build, check, upload, clear CloudFront's cache
```

`deploy/deploy.mjs` stops before uploading if the AWS profile isn't the Goshen account,
if any check fails, or if the pages don't point at the live domain.

Cache times it sets: pictures in `img/` 1 year (names change when pictures change),
fonts 1 year, other files 1 hour, pages 5 minutes. Pages link to `assets/site.css` and `assets/site.js` with a
`?v=` tag made from their contents (build.js), so a styling change reaches browsers with the next page load.

## Security headers

`security-headers.json` lists the headers. CloudFront sends them from a CloudFront Function
(`infra/cloudfront.tf`), because the Free plan only allows AWS-managed response header policies.
If you change one, change both. Test at https://securityheaders.com.
