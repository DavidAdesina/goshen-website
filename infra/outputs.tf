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

# --- Announcements editor and automatic publishing ---
# GitHub repository variables (Settings -> Secrets and variables -> Actions -> Variables):
# AWS_DEPLOY_ROLE_ARN, SITE_BUCKET, DISTRIBUTION_ID and ALERT_TOPIC_ARN. See deploy/README.md.
output "deploy_role_arn" {
  description = "AWS_DEPLOY_ROLE_ARN for GitHub Actions"
  value       = aws_iam_role.deploy.arn
}

output "alert_topic_arn" {
  description = "ALERT_TOPIC_ARN for GitHub Actions (emails about the editor and failed publishing)"
  value       = aws_sns_topic.editor.arn
}

# Used by tools/editor-admin.mjs.
output "editor_table" {
  description = "DynamoDB table of the announcements editor (phones, setup links)"
  value       = aws_dynamodb_table.editor.name
}

output "editor_github_app_parameter" {
  description = "SSM parameter holding the GitHub App's details"
  value       = aws_ssm_parameter.github_app.name
}

output "editor_function_name" {
  description = "The announcements editor's Lambda function"
  value       = aws_lambda_function.editor.function_name
}
