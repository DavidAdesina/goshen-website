# --- DNS for goshenbiblelifeinternational.com ---
#
# Creating this zone does nothing to live traffic on its own. The domain
# only starts using it once its nameservers are changed at GoDaddy (the
# registrar) to the four printed by `terraform output route53_nameservers`.
#
# The Pastor confirmed (12 Dec 2026) that he bought only the domain from
# GoDaddy, no email, so there are no mail records to copy across.
#
# prevent_destroy: deleting and recreating the zone would give it four NEW
# nameservers and take the site offline until GoDaddy was updated again.
resource "aws_route53_zone" "site" {
  name    = var.domain_name
  comment = "Goshen Bible Life International Gospel Ministry website"

  lifecycle {
    prevent_destroy = true
  }
}

# --- Website: apex + www -> CloudFront (ALIAS records) ---
# www is pointed at CloudFront too; the CloudFront Function in cloudfront.tf
# then sends visitors on to the apex with a 301.

resource "aws_route53_record" "apex_a" {
  zone_id = aws_route53_zone.site.zone_id
  name    = var.domain_name
  type    = "A"

  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "apex_aaaa" {
  zone_id = aws_route53_zone.site.zone_id
  name    = var.domain_name
  type    = "AAAA"

  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "www_a" {
  zone_id = aws_route53_zone.site.zone_id
  name    = "www.${var.domain_name}"
  type    = "A"

  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "www_aaaa" {
  zone_id = aws_route53_zone.site.zone_id
  name    = "www.${var.domain_name}"
  type    = "AAAA"

  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }
}

# --- ACM certificate validation records ---
resource "aws_route53_record" "acm_validation" {
  for_each = {
    for dvo in aws_acm_certificate.site.domain_validation_options : dvo.domain_name => {
      name  = dvo.resource_record_name
      type  = dvo.resource_record_type
      value = dvo.resource_record_value
    }
  }

  allow_overwrite = true
  zone_id         = aws_route53_zone.site.zone_id
  name            = each.value.name
  type            = each.value.type
  ttl             = 300
  records         = [each.value.value]
}

# --- "This domain sends no email" ---
#
# The domain has no mailboxes, so these three records tell the world that
# any email claiming to come from @goshenbiblelifeinternational.com is fake.
# This stops scammers using the church's name in phishing emails (a real
# risk for a church that publishes bank details for giving).
#
# !! If the church ever sets up email on this domain (Google Workspace,
# GoDaddy email etc.), DELETE these three records first and add the
# provider's own MX / SPF / DKIM / DMARC records instead.

# Null MX (RFC 7505): "this domain accepts no mail".
resource "aws_route53_record" "null_mx" {
  zone_id = aws_route53_zone.site.zone_id
  name    = var.domain_name
  type    = "MX"
  ttl     = 3600
  records = ["0 ."]
}

# SPF: no server is allowed to send mail as this domain.
resource "aws_route53_record" "spf" {
  zone_id = aws_route53_zone.site.zone_id
  name    = var.domain_name
  type    = "TXT"
  ttl     = 3600
  records = ["v=spf1 -all"]
}

# DMARC: receiving mail servers should reject anything that fails the above.
resource "aws_route53_record" "dmarc" {
  zone_id = aws_route53_zone.site.zone_id
  name    = "_dmarc.${var.domain_name}"
  type    = "TXT"
  ttl     = 3600
  records = ["v=DMARC1; p=reject; adkim=s; aspf=s"]
}
