terraform {
  required_version = "~> 1.17.3"

  required_providers {
    azuread = {
      source  = "hashicorp/azuread"
      version = "3.10.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "3.9.1"
    }
  }

  # Local state on purpose: a person applies this, signed in to the external tenant, which has no access
  # to the storage account that holds the state of infra/ (README.md).
}

provider "azuread" {
  tenant_id = var.tenant_id
}
