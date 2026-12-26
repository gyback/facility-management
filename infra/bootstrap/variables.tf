variable "subscription_id" {
  description = "ID of the Azure subscription that runs production."
  type        = string
}

variable "tenant_id" {
  description = "ID of the Entra tenant that the subscription belongs to."
  type        = string
}

variable "location" {
  description = "Azure region of the state storage account."
  type        = string
  default     = "swedencentral"
}

# No default: Azure reads the amount in the subscription's billing currency, so 5 is only 5 USD on a
# subscription billed in USD.
variable "budget_amount" {
  description = "Monthly budget, in the subscription's billing currency. Must be worth 5 USD (ADR-0006)."
  type        = number

  validation {
    condition     = var.budget_amount > 0
    error_message = "The budget must be greater than zero."
  }
}

variable "budget_alert_emails" {
  description = "Addresses that receive the budget alerts."
  type        = list(string)

  validation {
    condition     = length(var.budget_alert_emails) > 0
    error_message = "At least one address must receive the budget alerts."
  }
}
