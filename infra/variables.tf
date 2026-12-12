variable "aws_account_id" {
  description = "Goshen Bible Life's own AWS account. Terraform refuses to run against any other account (see providers.tf)."
  type        = string
  default     = "481764314957"
}

variable "aws_profile" {
  description = "AWS CLI profile for the Goshen account (set up once with: aws login --profile goshen). Never the Hope profile."
  type        = string
  default     = "goshen"
}

variable "project_name" {
  description = "Short name used as a prefix for resource names and tags"
  type        = string
  default     = "goshen-website"
}

variable "domain_name" {
  description = "The site's main (apex) domain. www.<domain> redirects here."
  type        = string
  default     = "goshenbiblelifeinternational.com"
}

variable "billing_alert_emails" {
  description = "Who gets the 'this account has started costing money' email. Each address gets no confirmation step: AWS Budgets emails them directly."
  type        = list(string)
}
