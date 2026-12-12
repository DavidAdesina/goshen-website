# --- CloudFront flat-rate pricing plan: FREE ($0/month) ---
#
# Puts the distribution, its web ACL and the Route 53 hosted zone on the
# Free plan: 1 million requests and 100 GB a month, no overage charges
# (a site over the allowance may get slower, it is never billed more).
# Including the hosted zone means its usual ~$0.50/month is covered too.
#
# Limits: max 3 Free plans per AWS account (can't be raised), one apex
# domain per plan. Only works on accounts on the Paid plan (Goshen's is).
#
# Free plans activate straight away: approval_mode = "IMMEDIATE".
resource "aws_pricingplanmanager_subscription" "free" {
  provider      = aws.us_east_1
  plan_family   = "CloudFront"
  plan_tier     = "FREE"
  approval_mode = "IMMEDIATE"

  resource_arns = [
    aws_cloudfront_distribution.site.arn,
    aws_wafv2_web_acl.site.arn,
    aws_route53_zone.site.arn,
  ]
}
