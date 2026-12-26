data "azurerm_client_config" "current" {}

locals {
  # Makes globally unique names, in the same way as bootstrap/state.tf.
  suffix = substr(sha1(data.azurerm_client_config.current.subscription_id), 0, 8)
}

resource "azurerm_resource_group" "main" {
  name     = "rg-facility-management"
  location = var.location
}
