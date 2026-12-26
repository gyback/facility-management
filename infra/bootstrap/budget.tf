# Alerts only: Azure doesn't stop anything when the budget is exceeded.
resource "azurerm_consumption_budget_subscription" "monthly" {
  name            = "facility-management-monthly"
  subscription_id = data.azurerm_subscription.current.id
  amount          = var.budget_amount
  time_grain      = "Monthly"

  time_period {
    # Must be the first day of a month.
    start_date = formatdate("YYYY-MM-01'T'00:00:00Z", plantimestamp())
  }

  notification {
    threshold      = 100
    threshold_type = "Actual"
    operator       = "GreaterThanOrEqualTo"
    contact_emails = var.budget_alert_emails
  }

  notification {
    threshold      = 100
    threshold_type = "Forecasted"
    operator       = "GreaterThanOrEqualTo"
    contact_emails = var.budget_alert_emails
  }

  lifecycle {
    # Set once, when the budget is created. Otherwise every new month would replace it.
    ignore_changes = [time_period]
  }
}
