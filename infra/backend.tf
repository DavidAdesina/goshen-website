# Terraform state lives in a private, versioned S3 bucket in Goshen's own
# account, so it isn't only on one laptop. The bucket was created once with
# the AWS CLI (Terraform can't create the bucket that holds its own state).
#
# use_lockfile: S3's own lock file stops two people (or two terminals)
# running apply at the same time. No DynamoDB table needed.
# allowed_account_ids: refuses to read or write state in any other account.
# Backend blocks can't use variables, so the values are written out here.
terraform {
  backend "s3" {
    bucket              = "goshen-website-tfstate-481764314957"
    key                 = "goshen-website/terraform.tfstate"
    region              = "eu-west-2"
    profile             = "goshen"
    encrypt             = true
    use_lockfile        = true
    allowed_account_ids = ["481764314957"]
  }
}