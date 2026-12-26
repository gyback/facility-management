resource "azurerm_static_web_app" "web" {
  name                = "swa-facility-management"
  resource_group_name = azurerm_resource_group.main.name
  # Not in Europe: West Europe is the only European region that offers Static Web Apps, and it isn't
  # accepting new customers. This is only where the resource is managed: the files are served from
  # locations worldwide, and the API and its data stay in var.location. Changing the region replaces the
  # app, which changes its address.
  location = "eastus2"
  sku_tier = "Free"
  sku_size = "Free"

  # Only the deployment workflow publishes, and only to production.
  preview_environments_enabled = false
}
