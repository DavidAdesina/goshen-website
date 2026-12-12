# Returns the account Terraform is signed in to. Used to make the bucket name
# unique across all of AWS without a random suffix.
data "aws_caller_identity" "current" {}

# The private bucket that holds the built site (the contents of dist/).
# Only CloudFront can read it; nobody browses to it directly.
resource "aws_s3_bucket" "site" {
  bucket = "${var.project_name}-${data.aws_caller_identity.current.account_id}"

  tags = {
    Name = "Site content bucket"
  }
}

# Blocks every kind of public access, enforced on every apply.
resource "aws_s3_bucket_public_access_block" "site" {
  bucket = aws_s3_bucket.site.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Encryption at rest with S3's own managed keys (no KMS key needed for public
# website files).
resource "aws_s3_bucket_server_side_encryption_configuration" "site" {
  bucket = aws_s3_bucket.site.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# Lets THIS CloudFront distribution (and nothing else) read the files.
# Together with OAC (cloudfront.tf) and the public access block above.
data "aws_iam_policy_document" "site_cloudfront_access" {
  statement {
    sid       = "AllowCloudFrontServicePrincipalReadOnly"
    effect    = "Allow"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.site.arn}/*"]

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.site.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "site" {
  bucket = aws_s3_bucket.site.id
  policy = data.aws_iam_policy_document.site_cloudfront_access.json

  # The public access block must be in place before the policy is attached.
  depends_on = [aws_s3_bucket_public_access_block.site]
}
