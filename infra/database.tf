locals {
  # Without credentials: the API and the migration job each sign in as their own identity.
  database_connection_string = "Server=tcp:${azurerm_mssql_server.main.fully_qualified_domain_name},1433;Database=${azapi_resource.database.name};Encrypt=True"
}

resource "azurerm_mssql_server" "main" {
  name                = "sql-facility-management-${local.suffix}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  version             = "12.0"
  minimum_tls_version = "1.2"

  # No SQL logins at all, so there is no password to store (ADR-0008).
  azuread_administrator {
    login_username              = azurerm_user_assigned_identity.migrate.name
    object_id                   = azurerm_user_assigned_identity.migrate.principal_id
    azuread_authentication_only = true
  }

  lifecycle {
    prevent_destroy = true
  }
}

# This special range means "any Azure service", in any subscription. The Container App has no fixed
# outbound address without a paid network, so signing in with Entra ID is what protects the server.
resource "azurerm_mssql_firewall_rule" "azure_services" {
  name             = "AllowAzureServices"
  server_id        = azurerm_mssql_server.main.id
  start_ip_address = "0.0.0.0"
  end_ip_address   = "0.0.0.0"
}

# azapi, because azurerm_mssql_database can't set the free offer (ADR-0008, ADR-0010).
resource "azapi_resource" "database" {
  type      = "Microsoft.Sql/servers/databases@2023-08-01"
  name      = "FacilityManagement"
  parent_id = azurerm_mssql_server.main.id
  location  = azurerm_resource_group.main.location

  body = {
    sku = {
      name     = "GP_S_Gen5"
      tier     = "GeneralPurpose"
      family   = "Gen5"
      capacity = 2
    }
    properties = {
      # The offer can only be chosen when the database is created. It fixes the auto-pause delay at 15
      # minutes, the shortest there is, so autoPauseDelay is not set here.
      useFreeLimit                = true
      freeLimitExhaustionBehavior = "BillOverUsage"

      minCapacity                      = 0.5
      maxSizeBytes                     = 34359738368 # 32 GB, all of it free
      requestedBackupStorageRedundancy = "Local"
      zoneRedundant                    = false
    }
  }

  lifecycle {
    prevent_destroy = true
  }
}
