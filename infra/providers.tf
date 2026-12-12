# Two providers, same as Hope: London for most things, plus us-east-1 for the
# things AWS insists live there (the CloudFront certificate, the CloudFront
# web ACL and the pricing plan subscription).
#
# SAFETY: allowed_account_ids means Terraform refuses to do anything at all
# if the credentials it finds belong to any account other than Goshen's.
# If you are ever signed in to Hope's account by mistake, plan/apply stop
# with an error before a single change is made.

provider "aws" {
  region              = "eu-west-2"
  profile             = var.aws_profile
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = {
      Project     = var.project_name
      ManagedBy   = "terraform"
      Environment = "production"
      Owner       = "Goshen Bible Life"
    }
  }
}

provider "aws" {
  alias               = "us_east_1"
  region              = "us-east-1"
  profile             = var.aws_profile
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = {
      Project     = var.project_name
      ManagedBy   = "terraform"
      Environment = "production"
      Owner       = "Goshen Bible Life"
    }
  }
}
