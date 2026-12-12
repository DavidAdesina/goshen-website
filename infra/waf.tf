# --- WAF web ACL (required by the flat-rate plan) ---
#
# CloudFront flat-rate plans need a WAF web ACL attached to the distribution,
# and it can't be removed while the plan is active. On the plan its cost is
# included. The Free plan allows up to 5 rules, AWS managed rules included.
# These three are AWS's own basic protections:
#   - IP reputation list: blocks addresses known for bots and attacks
#   - Core rule set: common web attacks (the site is static, so it rarely
#     matters, but it costs nothing on the plan)
#   - Known bad inputs: requests that try known exploit patterns
#
# Before the plan subscription exists (a few minutes during the first apply)
# this is billed pay-as-you-go: about 1 US cent per hour, covered by the
# account's $100 credit.
resource "aws_wafv2_web_acl" "site" {
  provider    = aws.us_east_1
  name        = "${var.project_name}-web-acl"
  description = "Basic AWS managed protections for the Goshen website"
  scope       = "CLOUDFRONT"

  default_action {
    allow {}
  }

  rule {
    name     = "AWS-AWSManagedRulesAmazonIpReputationList"
    priority = 0

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesAmazonIpReputationList"
        vendor_name = "AWS"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "ip-reputation"
      sampled_requests_enabled   = true
    }
  }

  rule {
    name     = "AWS-AWSManagedRulesCommonRuleSet"
    priority = 1

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesCommonRuleSet"
        vendor_name = "AWS"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "common-rule-set"
      sampled_requests_enabled   = true
    }
  }

  rule {
    name     = "AWS-AWSManagedRulesKnownBadInputsRuleSet"
    priority = 2

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesKnownBadInputsRuleSet"
        vendor_name = "AWS"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "known-bad-inputs"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "${var.project_name}-web-acl"
    sampled_requests_enabled   = true
  }
}
