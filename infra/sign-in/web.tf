data "azuread_application_published_app_ids" "well_known" {}

data "azuread_service_principal" "graph" {
  client_id = data.azuread_application_published_app_ids.well_known.result.MicrosoftGraph
}

locals {
  graph_scopes = ["openid", "offline_access"]
}

resource "azuread_application" "web" {
  display_name     = "facility-management-web"
  sign_in_audience = "AzureADMyOrg"

  # External tenants refuse an application with version 1 tokens, which is the default.
  api {
    requested_access_token_version = 2
  }

  # Authorisation code flow with PKCE, without a client secret (ADR-0015). The sign-out redirect has to be
  # registered too.
  single_page_application {
    redirect_uris = [
      "${var.web_url}/auth/callback",
      "${var.web_url}/",
    ]
  }

  required_resource_access {
    resource_app_id = azuread_application.api.client_id

    resource_access {
      id   = random_uuid.access_scope.result
      type = "Scope"
    }
  }

  required_resource_access {
    resource_app_id = data.azuread_service_principal.graph.client_id

    dynamic "resource_access" {
      for_each = local.graph_scopes

      content {
        id   = data.azuread_service_principal.graph.oauth2_permission_scope_ids[resource_access.value]
        type = "Scope"
      }
    }
  }
}

resource "azuread_service_principal" "web" {
  client_id = azuread_application.web.client_id
}

# Users in an external tenant can't consent for themselves, so an administrator does it for all of them.
resource "azuread_service_principal_delegated_permission_grant" "web_api" {
  service_principal_object_id          = azuread_service_principal.web.object_id
  resource_service_principal_object_id = azuread_service_principal.api.object_id
  claim_values                         = ["access"]
}

resource "azuread_service_principal_delegated_permission_grant" "web_graph" {
  service_principal_object_id          = azuread_service_principal.web.object_id
  resource_service_principal_object_id = data.azuread_service_principal.graph.object_id
  claim_values                         = local.graph_scopes
}
