# Goshen website hosting (Terraform)

This folder is the written recipe for the website's hosting on AWS, in the church's own account
(**Goshen Bible Life, 481764314957**). Terraform reads these files and makes AWS match them.

**You don't need this folder to change the website's content.** For that, see the main README, sections 5 and 6.
For setting up a computer (including `terraform init` and the private `terraform.tfvars` file), see the main README, section 4.

## What each file sets up

| File | What it makes |
|---|---|
| `versions.tf` | Which versions of Terraform (1.16+) and its AWS plug-in (6.69+) to use |
| `providers.tf` | Connects to AWS with the `goshen` profile. **Refuses to run against any account except 481764314957.** Uses London (`eu-west-2`), plus `us-east-1` for the things AWS requires there. |
| `backend.tf` | Where Terraform keeps its record (state): the private, versioned S3 bucket `goshen-website-tfstate-481764314957`, with locking so two people can't apply at once |
| `variables.tf` | Settings: account ID, profile name, project name, domain, and `billing_alert_emails` (which has no default: it comes from `terraform.tfvars`) |
| `route53.tf` | The DNS zone for the domain (protected against deletion), the website records (apex and www → CloudFront), the certificate's validation records, and "this domain sends no email" records (null MX, SPF, DMARC) |
| `acm.tf` | The padlock certificate for the domain and www (in `us-east-1`; renews automatically while the validation records exist) |
| `s3.tf` | The private bucket holding the website files, readable only by this CloudFront distribution |
| `cloudfront.tf` | The delivery network: HTTPS only, all edge locations (including Africa), the 404 page, one function that sends www → main domain and makes `/about` work like `/about.html`, and one that adds the security headers |
| `waf.tf` | The firewall (web ACL) with three AWS managed rule sets. **Required by the free plan.** |
| `pricing-plan.tf` | Puts the distribution, firewall and DNS zone on CloudFront's **$0/month Free plan** |
| `billing.tf` | The budget alert (Part 4 of MAINTENANCE.md): emails if the month passes $0.10 actual, or $1 forecast or actual. Credits are not counted. |
| `outputs.tf` | Values printed after an apply, and read by the publish script (bucket name, distribution ID, nameservers) |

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

## Things that are NOT managed by this folder

These were set up by hand, once, and are deliberately kept outside Terraform:

- **The state bucket** `goshen-website-tfstate-481764314957` (versioning on, public access blocked). It was created
  with the AWS CLI on 12 Dec 2026, because Terraform can't create the bucket that holds its own state.
- **IAM users** (logins), the root user's MFA, and billing/payment settings.
- **The domain registration and nameservers** at GoDaddy. The nameservers must stay as the four printed by
  `terraform output route53_nameservers`.

## History

- **12 Dec 2026:** first built (adapted from the hopecc.org.uk Terraform, with the CMS, contact form, IAM users,
  sandbox and GitHub OIDC removed). It was applied in two stages, because the certificate could only be validated after
  GoDaddy pointed at Route 53: first the zone and budget, then the nameservers were changed at GoDaddy, then
  everything else. The site was published the same day.
- **12 Dec 2026:** state moved from a local file to the S3 backend (`terraform init -migrate-state`). Alert emails
  moved out of the public code into `terraform.tfvars`.
