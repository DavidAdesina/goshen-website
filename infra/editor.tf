# --- The announcements editor's server ---
#
# The Pastor's phone talks to goshenbiblelifeinternational.com/api/... CloudFront sends those
# requests (and only those) to a small Lambda function (the code in api/), which checks them and
# saves each announcement as a commit on GitHub. GitHub Actions then publishes the site
# (.github/workflows/publish.yml). See README section 11 and infra/README.md.
#
# Everything here fits in AWS's always-free allowances for a church's use (a few hundred
# requests a month): Lambda (1 million requests), DynamoDB (25 GB), SNS (1,000 emails),
# SSM standard parameters (free), CloudWatch Logs (5 GB). Expected cost: $0.

locals {
  editor_name = "${var.project_name}-editor"
  # The files the Lambda needs: the server, the shared announcement rules, and the YAML reader.
  editor_files = merge(
    { for f in ["app.js", "files.js", "github.js", "handler.js", "jpeg.js", "notify.js", "store-dynamo.js"] :
    "api/${f}" => "${path.module}/../api/${f}" },
    {
      "src/lib/announcements-core.js"            = "${path.module}/../src/lib/announcements-core.js"
      "node_modules/js-yaml/package.json"        = "${path.module}/../node_modules/js-yaml/package.json"
      "node_modules/js-yaml/LICENSE"             = "${path.module}/../node_modules/js-yaml/LICENSE"
      "node_modules/js-yaml/dist/js-yaml.cjs.js" = "${path.module}/../node_modules/js-yaml/dist/js-yaml.cjs.js"
    },
  )
}

data "archive_file" "editor" {
  type        = "zip"
  output_path = "${path.module}/.build/editor-lambda.zip"

  dynamic "source" {
    for_each = local.editor_files
    content {
      filename = source.key
      content  = file(source.value)
    }
  }
}

# The notebook: phones that may post (only a fingerprint of each phone's key is kept), setup links,
# photos waiting to be used. Items with a "ttl" are deleted by AWS once that time has passed.
resource "aws_dynamodb_table" "editor" {
  name                        = local.editor_name
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "pk"
  deletion_protection_enabled = true

  attribute {
    name = "pk"
    type = "S"
  }

  ttl {
    attribute_name = "ttl"
    enabled        = true
  }

  server_side_encryption {
    enabled = false # still encrypted, with AWS's own key (free); true would mean a paid KMS key
  }
}

# The GitHub App's details (app ID, installation ID, private key), as JSON. Terraform only creates
# a placeholder: the real value is put in with `node tools/editor-admin.mjs github-key` so the
# private key is never in Terraform's state or this repository.
resource "aws_ssm_parameter" "github_app" {
  name        = "/${var.project_name}/editor/github-app"
  description = "GitHub App for the announcements editor (set with tools/editor-admin.mjs github-key)"
  type        = "SecureString"
  value       = "not set yet"

  lifecycle {
    ignore_changes = [value]
  }
}

# Emails to David (and anyone else listed) about every change made in the editor, and about
# publishing that failed.
resource "aws_sns_topic" "editor" {
  name = local.editor_name
}

resource "aws_sns_topic_subscription" "editor_email" {
  for_each  = toset(var.editor_alert_emails != null ? var.editor_alert_emails : var.billing_alert_emails)
  topic_arn = aws_sns_topic.editor.arn
  protocol  = "email"
  endpoint  = each.value
}

resource "aws_cloudwatch_log_group" "editor" {
  name              = "/aws/lambda/${local.editor_name}"
  retention_in_days = 30
}

data "aws_iam_policy_document" "editor_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "editor" {
  name               = local.editor_name
  assume_role_policy = data.aws_iam_policy_document.editor_assume.json
}

# Only what the editor's server needs: its own log, its own table, its own setting, its own emails.
data "aws_iam_policy_document" "editor" {
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.editor.arn}:*"]
  }
  statement {
    actions   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:Scan"]
    resources = [aws_dynamodb_table.editor.arn]
  }
  statement {
    actions   = ["ssm:GetParameter"]
    resources = [aws_ssm_parameter.github_app.arn]
  }
  statement {
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.editor.arn]
  }
}

resource "aws_iam_role_policy" "editor" {
  name   = local.editor_name
  role   = aws_iam_role.editor.id
  policy = data.aws_iam_policy_document.editor.json
}

# Only used with editor_origin_check = "header".
resource "random_password" "editor_origin" {
  length  = 48
  special = false
}

resource "aws_lambda_function" "editor" {
  function_name    = local.editor_name
  description      = "Announcements editor: checks the Pastor's announcements and saves them to GitHub"
  role             = aws_iam_role.editor.arn
  runtime          = "nodejs22.x"
  architectures    = ["arm64"]
  handler          = "api/handler.handler"
  filename         = data.archive_file.editor.output_path
  source_code_hash = data.archive_file.editor.output_base64sha256
  memory_size      = 512
  timeout          = 55 # CloudFront waits up to 60 seconds (cloudfront.tf)

  environment {
    variables = {
      GITHUB_OWNER     = split("/", var.github_repository)[0]
      GITHUB_REPO      = split("/", var.github_repository)[1]
      GITHUB_BRANCH    = "main"
      GITHUB_APP_PARAM = aws_ssm_parameter.github_app.name
      TABLE_NAME       = aws_dynamodb_table.editor.name
      TOPIC_ARN        = aws_sns_topic.editor.arn
      SITE_URL         = "https://${var.domain_name}"
      ORIGIN_CHECK     = var.editor_origin_check
      ORIGIN_SECRET    = var.editor_origin_check == "header" ? random_password.editor_origin.result : ""
    }
  }

  depends_on = [aws_cloudwatch_log_group.editor, aws_iam_role_policy.editor]
}

# The function's own web address. With "iam" it only accepts requests signed by this site's
# CloudFront distribution, so it can't be used directly at all.
resource "aws_lambda_function_url" "editor" {
  function_name      = aws_lambda_function.editor.function_name
  authorization_type = var.editor_origin_check == "iam" ? "AWS_IAM" : "NONE"
}

resource "aws_cloudfront_origin_access_control" "editor" {
  count                             = var.editor_origin_check == "iam" ? 1 : 0
  name                              = "${local.editor_name}-oac"
  description                       = "CloudFront signs requests to the announcements editor's Lambda"
  origin_access_control_origin_type = "lambda"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# Allow this site's CloudFront distribution (and nothing else) to call the function's address.
# AWS asks for both permissions for function addresses.
resource "aws_lambda_permission" "editor_cloudfront_url" {
  count                  = var.editor_origin_check == "iam" ? 1 : 0
  statement_id           = "AllowCloudFrontInvokeFunctionUrl"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = aws_lambda_function.editor.function_name
  principal              = "cloudfront.amazonaws.com"
  source_arn             = aws_cloudfront_distribution.site.arn
  function_url_auth_type = "AWS_IAM"
}

resource "aws_lambda_permission" "editor_cloudfront_invoke" {
  count         = var.editor_origin_check == "iam" ? 1 : 0
  statement_id  = "AllowCloudFrontInvokeFunction"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.editor.function_name
  principal     = "cloudfront.amazonaws.com"
  source_arn    = aws_cloudfront_distribution.site.arn
}

# An email if the editor's server keeps failing (more than 5 errors in an hour).
resource "aws_cloudwatch_metric_alarm" "editor_errors" {
  alarm_name          = "${local.editor_name}-errors"
  alarm_description   = "The announcements editor's server is failing. Check its log in CloudWatch (/aws/lambda/${local.editor_name})."
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  dimensions          = { FunctionName = aws_lambda_function.editor.function_name }
  statistic           = "Sum"
  period              = 3600
  evaluation_periods  = 1
  threshold           = 5
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.editor.arn]
}

# The server catches its own errors and answers the phone kindly, so Lambda's own error count
# (above: crashes and time-outs) misses them. This counts them from its log instead.
resource "aws_cloudwatch_log_metric_filter" "editor_problems" {
  name           = "${local.editor_name}-problems"
  log_group_name = aws_cloudwatch_log_group.editor.name
  pattern        = "?\"server-error\" ?\"github-error\" ?\"startup-error\""

  metric_transformation {
    name          = "EditorProblems"
    namespace     = "Goshen"
    value         = "1"
    default_value = "0"
  }
}

resource "aws_cloudwatch_metric_alarm" "editor_problems" {
  alarm_name          = "${local.editor_name}-problems"
  alarm_description   = "The announcements editor could not save, or could not reach GitHub, several times in an hour. The Pastor's work is safe on his phone. Check the log in CloudWatch (/aws/lambda/${local.editor_name})."
  namespace           = "Goshen"
  metric_name         = "EditorProblems"
  statistic           = "Sum"
  period              = 3600
  evaluation_periods  = 1
  threshold           = 3
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.editor.arn]
}
