variable "tenant_id" {
  description = "ID of the Entra External ID tenant that users sign in to. Not the subscription's tenant."
  type        = string
}

variable "web_url" {
  description = "Address of the frontend, without a trailing slash: the web_url output of infra/."
  type        = string

  validation {
    condition     = can(regex("^https://[^/]+$", var.web_url))
    error_message = "The address must be an https origin without a path or a trailing slash."
  }
}
