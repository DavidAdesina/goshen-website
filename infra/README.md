# Goshen website infrastructure (Terraform)

Everything for goshenbiblelifeinternational.com, in the church's own AWS
account (Goshen Bible Life, 481764314957). Adapted from Hope's Terraform,
with the CMS, contact form, brothers' IAM users, sandbox and GitHub OIDC
removed. NEVER run this against Hope's account: the provider refuses to
(allowed_account_ids), but use the `goshen` profile anyway.

| File | What it makes |
|---|---|
| route53.tf | Hosted zone, apex + www alias records, certificate validation records, "no email" records (null MX, SPF, DMARC) |
| acm.tf | TLS certificate (us-east-1) for apex + www |
| s3.tf | Private bucket, public access blocked, readable only by the distribution |
| cloudfront.tf | Distribution (OAC, 404 page, HTTPS only, all edge locations), www -> apex function, security headers function |
| waf.tf | Web ACL with 3 AWS managed rules (required by the flat-rate plan) |
| pricing-plan.tf | Puts distribution + web ACL + hosted zone on the CloudFront Free plan ($0/month) |
| billing.tf | Budget: emails if the month passes 10 cents, or is forecast/actual over $1 (credits not counted) |

State is kept locally in this folder (terraform.tfstate), like Hope's.
Keep a copy somewhere safe after each apply (e.g. OneDrive). Don't share it.

## One-off setup on your laptop

1. AWS CLI v2.32 or newer: `aws --version`
2. Sign in to the Goshen account for the CLI (opens the browser, no access keys):
   `aws login --profile goshen` and pick the david @ Goshen session.
   Check: `aws sts get-caller-identity --profile goshen` shows 481764314957.
3. `terraform init` in this folder (downloads AWS provider 6.x).

## First build (two stages, because of DNS)

The certificate can only be validated once GoDaddy points at Route 53.

1. `terraform apply -target=aws_route53_zone.site -target=aws_budgets_budget.monthly`
   then `terraform output route53_nameservers`
2. GoDaddy: change the domain's nameservers to those four. Wait until
   `nslookup -type=NS goshenbiblelifeinternational.com 8.8.8.8` shows the awsdns ones
   (often under an hour, can take up to 48 hours).
3. `terraform apply` (everything else; CloudFront takes 5-15 minutes).
4. From the site folder: `npm run deploy`.

## After that

- Content changes: edit content/, then `npm run deploy` from the site folder.
  Terraform is only needed again if the hosting itself changes.
- `aws login --profile goshen` again if the CLI says the session has expired.
