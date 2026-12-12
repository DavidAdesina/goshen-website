# The four nameservers to type into GoDaddy (Domain -> DNS -> Nameservers ->
# "I'll use my own nameservers").
output "route53_nameservers" {
  description = "Route 53 nameservers for the domain: set these at GoDaddy"
  value       = aws_route53_zone.site.name_servers
}

# Used by deploy/deploy.mjs.
output "site_bucket" {
  description = "S3 bucket holding the built site"
  value       = aws_s3_bucket.site.bucket
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID (for cache invalidations)"
  value       = aws_cloudfront_distribution.site.id
}

# Handy for testing CloudFront directly, before or after DNS is live.
output "cloudfront_domain_name" {
  description = "CloudFront's own address (xxxx.cloudfront.net)"
  value       = aws_cloudfront_distribution.site.domain_name
}

output "iam_user_signin_url" {
  description = "Console sign-in page for IAM users in the Goshen account"
  value       = "https://${data.aws_caller_identity.current.account_id}.signin.aws.amazon.com/console"
}
