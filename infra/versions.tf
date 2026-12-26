terraform {
  required_version = "~> 1.17.3"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "5.16.0"
    }
    azapi = {
      source  = "Azure/azapi"
      version = "2.14.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "3.9.1"
    }
    time = {
      source  = "hashicorp/time"
      version = "0.14.2"
    }
  }

  # Created by bootstrap/, which prints these values as its "backend" output.
  backend "azurerm" {
    storage_account_name = "stfmtfstate874920ac"
    container_name       = "tfstate"
    key                  = "production.tfstate"
    use_azuread_auth     = true
  }
}

# The subscription and the credentials come from the ARM_* environment variables (README.md).
provider "azurerm" {
  # azurerm 5 registers no resource providers by default. The names are case-sensitive, and azurerm
  # skips one that doesn't match Azure's spelling without an error.
  resource_providers_to_register = [
    "Microsoft.App",
    "microsoft.insights",
    "Microsoft.KeyVault",
    "Microsoft.ManagedIdentity",
    "Microsoft.OperationalInsights",
    "Microsoft.Sql",
    "Microsoft.Web",
  ]

  features {}
}

provider "azapi" {}
