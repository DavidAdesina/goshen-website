# Pins the Terraform CLI and AWS provider versions.
#
# The AWS provider is 6.x here (Hope uses 5.x). 6.69.0 is the first version
# with aws_pricingplanmanager_subscription, the resource that puts the
# distribution on CloudFront's $0/month Free flat-rate plan (pricing-plan.tf).
# Goshen has its own folder and its own state, so this doesn't touch Hope.
#
# Newer 6.x versions also read `aws login` sessions directly, so no long-lived
# access keys are needed on your laptop.

terraform {
  required_version = ">= 1.16.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.69" # 6.69 or newer, but not 7.0
    }
    # Packs the announcements editor's server (api/) into a zip for Lambda (editor.tf).
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.7"
    }
    # Makes the secret CloudFront sends to the editor's server, if the fallback check is used (editor.tf).
    random = {
      source  = "hashicorp/random"
      version = "~> 3.7"
    }
  }
}
