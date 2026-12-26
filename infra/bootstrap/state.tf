resource "azurerm_resource_group" "state" {
  name     = "rg-facility-management-tfstate"
  location = var.location
}

resource "azurerm_storage_account" "state" {
  # Storage account names are globally unique, so part of the name is derived from the subscription.
  name                = "stfmtfstate${substr(sha1(var.subscription_id), 0, 8)}"
  resource_group_name = azurerm_resource_group.state.name
  location            = azurerm_resource_group.state.location

  account_tier             = "Standard"
  account_replication_type = "LRS"

  # Entra ID authentication only (ADR-0010). The state holds generated secrets.
  shared_access_key_enabled       = false
  default_to_oauth_authentication = true
  allow_nested_items_to_be_public = false

  blob_properties {
    versioning_enabled = true

    delete_retention_policy {
      days = 30
    }

    container_delete_retention_policy {
      days = 30
    }
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "azurerm_storage_container" "state" {
  name               = "tfstate"
  storage_account_id = azurerm_storage_account.state.id

  lifecycle {
    prevent_destroy = true
  }
}
