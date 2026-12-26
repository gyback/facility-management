locals {
  # The repository uses GitHub's immutable subject format, which includes the owner and repository
  # IDs. Show the current prefix with:
  #   gh api repos/gyback/facility-management/actions/oidc/customization/sub
  github_subject_prefix = "repo:gyback@33901367/facility-management@1407365345"

  # One credential per way a job in .github/workflows/ci-cd.yml logs in to Azure.
  github_subjects = {
    pull-request           = "pull_request"           # terraform-plan
    environment-production = "environment:production" # deploy-production
  }

  # The only roles that GitHub Actions may assign to other identities or to itself.
  assignable_roles = [
    "Key Vault Secrets Officer",
    "Key Vault Secrets User",
  ]
  assignable_role_ids = join(", ", [
    for role in data.azurerm_role_definition.assignable : basename(role.role_definition_id)
  ])
}

data "azurerm_subscription" "current" {}

data "azurerm_role_definition" "assignable" {
  for_each = toset(local.assignable_roles)

  name  = each.value
  scope = data.azurerm_subscription.current.id
}

resource "azuread_application" "github_actions" {
  display_name = "facility-management-github-actions"
}

resource "azuread_service_principal" "github_actions" {
  client_id = azuread_application.github_actions.client_id
}

resource "azuread_application_federated_identity_credential" "github_actions" {
  for_each = local.github_subjects

  application_id = azuread_application.github_actions.id
  display_name   = "github-${each.key}"
  issuer         = "https://token.actions.githubusercontent.com"
  audiences      = ["api://AzureADTokenExchange"]
  subject        = "${local.github_subject_prefix}:${each.value}"
}

# Read, write and lock the state.
resource "azurerm_role_assignment" "github_actions_state" {
  scope                = azurerm_storage_container.state.id
  role_definition_name = "Storage Blob Data Contributor"
  principal_id         = azuread_service_principal.github_actions.object_id
  principal_type       = "ServicePrincipal"
}

# On the subscription, because infra/ creates the production resource group itself (#13).
resource "azurerm_role_assignment" "github_actions_contributor" {
  scope                = data.azurerm_subscription.current.id
  role_definition_name = "Contributor"
  principal_id         = azuread_service_principal.github_actions.object_id
  principal_type       = "ServicePrincipal"
}

# Contributor can't assign roles, and infra/ grants access to the Key Vault (ADR-0010). The condition
# keeps GitHub Actions from giving itself, or anyone else, any other role.
resource "azurerm_role_assignment" "github_actions_access_administrator" {
  scope                = data.azurerm_subscription.current.id
  role_definition_name = "Role Based Access Control Administrator"
  principal_id         = azuread_service_principal.github_actions.object_id
  principal_type       = "ServicePrincipal"

  condition_version = "2.0"
  condition         = <<-EOT
    (
      (
        !(ActionMatches{'Microsoft.Authorization/roleAssignments/write'})
      )
      OR
      (
        @Request[Microsoft.Authorization/roleAssignments:RoleDefinitionId] ForAnyOfAnyValues:GuidEquals {${local.assignable_role_ids}}
      )
    )
    AND
    (
      (
        !(ActionMatches{'Microsoft.Authorization/roleAssignments/delete'})
      )
      OR
      (
        @Resource[Microsoft.Authorization/roleAssignments:RoleDefinitionId] ForAnyOfAnyValues:GuidEquals {${local.assignable_role_ids}}
      )
    )
  EOT
}
