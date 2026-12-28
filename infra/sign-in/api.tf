resource "random_uuid" "access_scope" {}

resource "azuread_application" "api" {
  display_name     = "facility-management-api"
  sign_in_audience = "AzureADMyOrg"

  api {
    # Version 2 tokens have the API's client id as their audience, and an issuer that matches the
    # tenant's metadata.
    requested_access_token_version = 2

    oauth2_permission_scope {
      id                         = random_uuid.access_scope.result
      value                      = "access"
      type                       = "Admin"
      admin_consent_display_name = "Use the facility management API"
      admin_consent_description  = "Lets the app call the facility management API as the signed-in user."
    }
  }

  # In azuread_application_identifier_uri, because it contains the client id.
  lifecycle {
    ignore_changes = [identifier_uris]
  }
}

resource "azuread_application_identifier_uri" "api" {
  application_id = azuread_application.api.id
  identifier_uri = "api://${azuread_application.api.client_id}"
}

resource "azuread_service_principal" "api" {
  client_id = azuread_application.api.client_id
}
