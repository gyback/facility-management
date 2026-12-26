resource "azurerm_static_web_app" "web" {
  name                = "swa-facility-management"
  resource_group_name = azurerm_resource_group.main.name
  # Static Web Apps isn't offered in Sweden Central. This is only where the resource is managed: the
  # files are served from locations worldwide.
  location = "westeurope"
  sku_tier = "Free"
  sku_size = "Free"

  # Only the deployment workflow publishes, and only to production.
  preview_environments_enabled = false
}
