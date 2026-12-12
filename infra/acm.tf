# TLS certificate for the apex and www. Must be in us-east-1 for CloudFront.
# Validated by DNS records that route53.tf creates automatically.
#
# IMPORTANT (first build only): AWS can only see those DNS records once
# GoDaddy is pointing at the Route 53 nameservers. That's why the first
# apply is in two stages (see README.md): zone first, nameservers changed
# at GoDaddy, then everything else.
resource "aws_acm_certificate" "site" {
  provider                  = aws.us_east_1
  domain_name               = var.domain_name
  subject_alternative_names = ["www.${var.domain_name}"]
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }

  tags = {
    Name = "Site certificate"
  }
}

# Waits until AWS has seen the validation records and issued the certificate.
# Shows "Still creating..." for a few minutes: that's normal polling.
#
# Unlike Hope's version, this points at the actual Route 53 record resources,
# so Terraform always creates the records BEFORE it starts waiting.
resource "aws_acm_certificate_validation" "site" {
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.site.arn
  validation_record_fqdns = [for r in aws_route53_record.acm_validation : r.fqdn]
}
