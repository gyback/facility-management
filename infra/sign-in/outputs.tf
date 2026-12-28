output "github_variables" {
  description = "GitHub Actions repository variables that ci-cd.yml deploys the API and the frontend with."
  value = {
    # With the tenant's id as the host name, not its domain name: the issuer in its tokens has this form.
    OIDC_AUTHORITY     = "https://${var.tenant_id}.ciamlogin.com/${var.tenant_id}/v2.0"
    OIDC_AUDIENCE      = azuread_application.api.client_id
    OIDC_WEB_SCOPES    = "openid profile offline_access ${azuread_application_identifier_uri.api.identifier_uri}/access"
    OIDC_WEB_CLIENT_ID = azuread_application.web.client_id
  }
}
