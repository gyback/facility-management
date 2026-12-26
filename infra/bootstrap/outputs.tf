output "github_variables" {
  description = "GitHub Actions repository variables that ci-cd.yml logs in to Azure with."
  value = {
    AZURE_CLIENT_ID       = azuread_application.github_actions.client_id
    AZURE_TENANT_ID       = var.tenant_id
    AZURE_SUBSCRIPTION_ID = var.subscription_id
  }
}

output "backend" {
  description = "Settings for the azurerm backend in infra/."
  value = {
    storage_account_name = azurerm_storage_account.state.name
    container_name       = azurerm_storage_container.state.name
    use_azuread_auth     = true
  }
}
