variable "location" {
  description = "Azure region of everything except the Static Web App."
  type        = string
  default     = "swedencentral"
}

# The two sign-in settings are optional so that the infrastructure can exist before the Entra External
# ID tenant does. The API doesn't start without them. CI passes an empty string while they are unset.
variable "oidc_authority" {
  description = "OpenID Connect authority of the Entra External ID tenant (ADR-0015)."
  type        = string
  default     = ""

  validation {
    condition     = var.oidc_authority == "" || startswith(var.oidc_authority, "https://")
    error_message = "The authority must be an https URL."
  }
}

variable "oidc_audience" {
  description = "The aud claim of access tokens for the API."
  type        = string
  default     = ""
}
