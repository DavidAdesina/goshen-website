# Goshen website hosting (Terraform)

This folder is the written recipe for the website's hosting on AWS, in the church's own account
(**Goshen Bible Life, 481764314957**). Terraform reads these files and makes AWS match them.

**You don't need this folder to change the website's content.** For that, see the main README, sections 5 and 6.
For setting up a computer (including `terraform init` and the private `terraform.tfvars` file), see the main README, section 4.

## What each file sets up

| File | What it makes |
|---|---|
| `versions.tf` | Which versions of Terraform (1.16+) and its plug-ins to use: AWS (6.69+), archive (zips the editor's code) and random (makes the fallback origin secret) |
| `providers.tf` | Connects to AWS with the `goshen` profile. **Refuses to run against any account except 481764314957.** Uses London (`eu-west-2`), plus `us-east-1` for the things AWS requires there. |
| `backend.tf` | Where Terraform keeps its record (state): the private, versioned S3 bucket `goshen-website-tfstate-481764314957`, with locking so two people can't apply at once |
| `variables.tf` | Settings: account ID, profile name, project name, domain, `billing_alert_emails` (which has no default: it comes from `terraform.tfvars`), `editor_alert_emails` (who gets the editor's emails; if left out, the billing list), `github_repository`, and `editor_origin_check` (`iam` or `header`, see below) |
| `route53.tf` | The DNS zone for the domain (protected against deletion), the website records (apex and www → CloudFront), the certificate's validation records, and "this domain sends no email" records (null MX, SPF, DMARC) |
| `acm.tf` | The padlock certificate for the domain and www (in `us-east-1`; renews automatically while the validation records exist) |
| `s3.tf` | The private bucket holding the website files, readable only by this CloudFront distribution |
| `cloudfront.tf` | The delivery network: HTTPS only, all edge locations (including Africa), the 404 page, one function that sends www → main domain and makes `/about` work like `/about.html`, and one that adds the security headers. Also the `/api/*` path, which goes to the editor's Lambda, uncached and without the `.html` function. |
| `waf.tf` | The firewall (web ACL) with three AWS managed rule sets, plus a rate limit on `/api/` (300 requests per 5 minutes per address). The common rule set skips `/api/`, because it blocks any request over 8 KB, which would block every photo. **Required by the free plan.** |
| `editor.tf` | The announcements editor (main README section 12): the Lambda function and its code zip (built into `infra/.build/`, git-ignored), its function URL, the DynamoDB table `goshen-website-editor` (phones, setup links, photo uploads, locks), the SSM parameter that holds the GitHub App key (Terraform makes it with a placeholder and then leaves it alone), the SNS topic for its emails, a 30-day log group, and two alarms |
| `github-actions.tf` | Lets GitHub Actions publish the site without any stored AWS key: the GitHub sign-in provider (OIDC) and the role `goshen-website-github-deploy`, usable only by the `main` branch of this repository. It may only upload to the site bucket, clear CloudFront's cache and send the "publishing failed" email. |
| `pricing-plan.tf` | Puts the distribution, firewall and DNS zone on CloudFront's **$0/month Free plan** |
| `billing.tf` | The budget alert (Part 4 of MAINTENANCE.md): emails if the month passes $0.10 actual, or $1 forecast or actual. Credits are not counted. |
| `outputs.tf` | Values printed after an apply, and read by the publish script and `tools/editor-admin.mjs` (bucket name, distribution ID, nameservers, the deploy role and alert topic for GitHub's repository variables, the editor's table, function and parameter names) |

## The private file: `terraform.tfvars`

`billing_alert_emails` deliberately has **no default** in the code, because this code is public and personal email
addresses shouldn't be published. Each person who runs Terraform keeps a one-line `terraform.tfvars` in this folder:

```hcl
billing_alert_emails = ["their.email@example.com", "goshenbiblelifeinternational@gmail.com"]
```

- It is git-ignored (`*.tfvars`). Never commit it.
- Without it, `terraform plan` and `terraform apply` stop and ask for the value. Press Ctrl + C and create the file.
- Whoever applies last sets the alert list, so a new maintainer's file replaces the old maintainer's email. Always keep the church Gmail in it.
- `terraform init` and `terraform output` (used by `npm run deploy`) don't need it.

## Day to day

```
aws login --profile goshen      # only if the session has expired
terraform plan                  # read it carefully
terraform apply                 # type yes only if the plan is what you expect
```

Then commit and push the `.tf` changes. Never commit `terraform.tfvars`, `.terraform/` or any `*.tfstate` file.

The state is downloaded and uploaded automatically. If an apply is interrupted and you see `Error acquiring the
state lock`, and you're sure nobody else is running Terraform, run `terraform force-unlock <LOCK_ID>`.

## The announcements editor and CloudFront's Free plan

The editor's server is a Lambda function behind CloudFront at `/api/*`. Two ways to stop people calling the
function directly, chosen with `editor_origin_check`:

- **`iam`** (the default): CloudFront signs each request (origin access control), and the function URL only accepts
  signed requests. The editor sends a hash of each request body, which signing needs.
- **`header`**: the function URL is open, but CloudFront adds a long random `x-origin-verify` header (made by
  Terraform, kept only in state) and the function refuses anything without it.

AWS's Free-plan page doesn't say whether Lambda origins with origin access control are allowed. If `terraform apply`
or the plan change is refused because of the pricing plan, set `editor_origin_check = "header"` in
`terraform.tfvars` and apply again. Either way, the API never answers with 403 or 404, because the distribution turns
those into the 404 page.

Things set by hand, not by Terraform: the GitHub App key (`node tools/editor-admin.mjs github-key`), the help
number, the people, and the two GitHub repository variables (main README section 12).

## Things that are NOT managed by this folder

These were set up by hand, once, and are deliberately kept outside Terraform:

- **The state bucket** `goshen-website-tfstate-481764314957` (versioning on, public access blocked). It was created
  with the AWS CLI on 12 Dec 2026, because Terraform can't create the bucket that holds its own state.
- **IAM users** (logins), the root user's MFA, and billing/payment settings.
- **The GitHub App** "Goshen announcements" (made on GitHub; only its key is stored in AWS, by `tools/editor-admin.mjs`).
- **The domain registration and nameservers** at GoDaddy. The nameservers must stay as the four printed by
  `terraform output route53_nameservers`.

## History

- **12 Dec 2026:** first built (adapted from the hopecc.org.uk Terraform, with the CMS, contact form, IAM users,
  sandbox and GitHub OIDC removed). It was applied in two stages, because the certificate could only be validated after
  GoDaddy pointed at Route 53: first the zone and budget, then the nameservers were changed at GoDaddy, then
  everything else. The site was published the same day.
- **12 Dec 2026:** state moved from a local file to the S3 backend (`terraform init -migrate-state`). Alert emails
  moved out of the public code into `terraform.tfvars`.
- **13 Dec 2026 (written; not applied yet):** the announcements editor (`editor.tf`), automatic publishing from GitHub (`github-actions.tf`), the
  `/api/*` path in CloudFront and the `/api/` rules in the firewall. Plan: 20 to add, 3 to change, 0 to destroy.
