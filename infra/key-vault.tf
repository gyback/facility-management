locals {
  # The keys that encrypt stored command results (ADR-0019). To rotate: add an id, make it current,
  # and remove the old id after 24 hours.
  command_result_key_ids        = ["2026-12"]
  current_command_result_key_id = "2026-12"
}

resource "azurerm_key_vault" "main" {
  name                       = "kv-fm-${local.suffix}"
  resource_group_name        = azurerm_resource_group.main.name
  location                   = azurerm_resource_group.main.location
  tenant_id                  = data.azurerm_client_config.current.tenant_id
  sku_name                   = "standard"
  rbac_authorization_enabled = true
  soft_delete_retention_days = 7
}

# GitHub Actions, which writes the secrets below.
resource "azurerm_role_assignment" "deployer_secrets_officer" {
  scope                = azurerm_key_vault.main.id
  role_definition_name = "Key Vault Secrets Officer"
  principal_id         = data.azurerm_client_config.current.object_id

  lifecycle {
    # Whoever runs Terraform is "current". A plan from a developer's machine must not take the role
    # from GitHub Actions, so GitHub Actions has to make the first apply.
    ignore_changes = [principal_id]
  }
}

resource "azurerm_role_assignment" "api_secrets_user" {
  scope                = azurerm_key_vault.main.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.api.principal_id
  principal_type       = "ServicePrincipal"
}

# New role assignments take a while to work, and until then the vault answers 403.
resource "time_sleep" "key_vault_access" {
  create_duration = "120s"

  triggers = {
    deployer = azurerm_role_assignment.deployer_secrets_officer.id
    api      = azurerm_role_assignment.api_secrets_user.id
  }
}

resource "random_bytes" "command_result_key" {
  for_each = toset(local.command_result_key_ids)

  length = 32
}

resource "azurerm_key_vault_secret" "command_result_key" {
  for_each = random_bytes.command_result_key

  name         = "command-results-key-${each.key}"
  key_vault_id = azurerm_key_vault.main.id
  value        = each.value.base64
  content_type = "32 random bytes, base64"

  depends_on = [time_sleep.key_vault_access]
}
