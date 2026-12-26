resource "azurerm_log_analytics_workspace" "main" {
  name                = "log-facility-management"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  sku                 = "PerGB2018"
  retention_in_days   = 30

  # Stops ingestion for the day instead of billing: the free allowance is 5 GB a month (ADR-0006).
  daily_quota_gb = 0.15
}

resource "azurerm_application_insights" "main" {
  name                = "appi-facility-management"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  workspace_id        = azurerm_log_analytics_workspace.main.id
  application_type    = "web"
}
