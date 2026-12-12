# --- Budget alert: "this account has started costing money" ---
#
# Everything here should cost $0 a month. This emails you and the church
# Gmail if that stops being true.
#
# cost_types: credits are NOT counted, so the alert still fires while the
# account's $100 Free Tier credit would quietly be paying the bill. Otherwise
# nobody would hear about a problem until the credit ran out and the
# Pastor's card was charged.
#
# Thresholds are set just above a few pennies, so tiny one-off amounts (for
# example the few minutes the WAF is billed before the plan starts, or S3
# upload requests) don't cause false alarms.
resource "aws_budgets_budget" "monthly" {
  name         = "${var.project_name}-monthly-budget"
  budget_type  = "COST"
  limit_amount = "1.0"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_types {
    include_credit = false
    include_refund = false
  }

  # Early warning: more than 10 cents spent this month.
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 10
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = var.billing_alert_emails
  }

  # AWS predicts the month will end above $1.
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = var.billing_alert_emails
  }

  # More than $1 actually spent this month.
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = var.billing_alert_emails
  }
}
