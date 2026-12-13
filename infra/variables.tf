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

# --- Announcements editor (editor.tf) ---

variable "editor_alert_emails" {
  description = "Who is emailed about every announcement posted or changed, people added, and failed publishing. Each address must click the confirmation link AWS sends once. Leave unset to use billing_alert_emails; set in terraform.tfvars (not committed) to use others."
  type        = list(string)
  default     = null
}

variable "github_repository" {
  description = "The GitHub repository holding the website (owner/name). The editor saves announcements there, and only its main branch may publish."
  type        = string
  default     = "DavidAdesina/goshen-website"
}

variable "editor_origin_check" {
  description = "How the editor's server knows a request came through CloudFront: \"iam\" (CloudFront signs every request; the normal choice) or \"header\" (a secret header; only if AWS refuses signed requests for this distribution)."
  type        = string
  default     = "iam"

  validation {
    condition     = contains(["iam", "header"], var.editor_origin_check)
    error_message = "editor_origin_check must be \"iam\" or \"header\"."
  }
}
