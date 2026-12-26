terraform {
  required_version = "~> 1.17.3"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "5.16.0"
    }
    azuread = {
      source  = "hashicorp/azuread"
      version = "3.10.0"
    }
  }

  # Local state on purpose: this configuration creates the storage account that holds the state of
  # everything else (ADR-0010).
}

provider "azurerm" {
  subscription_id = var.subscription_id

  # azurerm 5 registers no resource providers by default.
  resource_providers_to_register = [
    "Microsoft.Consumption",
    "Microsoft.Storage",
  ]

  features {
    storage {
      # Shared-key access is off, and nothing here needs the storage data plane.
      data_plane_available = false
    }
  }
}

provider "azuread" {
  tenant_id = var.tenant_id
}
