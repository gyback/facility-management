# User-assigned, so that access can be granted before the workload that needs it is created.

resource "azurerm_user_assigned_identity" "api" {
  name                = "id-facility-management-api"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
}

# For the migration job (migrate.tf). It administers the SQL server, so the API must never run as it.
resource "azurerm_user_assigned_identity" "migrate" {
  name                = "id-facility-management-migrate"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
}
