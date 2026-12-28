locals {
  web_origin = "https://${azurerm_static_web_app.web.default_host_name}"

  api_settings = {
    ASPNETCORE_FORWARDEDHEADERS_ENABLED = "true"
    Authentication__Authority           = var.oidc_authority
    Authentication__Audience            = var.oidc_audience
    Authentication__Provider            = "entra"
    Authentication__SubjectClaim        = "oid"
    CommandResults__CurrentKeyId        = local.current_command_result_key_id
    Cors__AllowedOrigins__0             = local.web_origin
    Database__Authentication            = "ManagedIdentity"
    Database__ClientId                  = azurerm_user_assigned_identity.api.client_id
    Database__ConnectionString          = local.database_connection_string
    Frontend__BaseUrl                   = local.web_origin
    # Telemetry goes to Application Insights. The console goes to the same workspace, so it would
    # store every log twice, with the exception messages that the API leaves out of its telemetry.
    Logging__Console__LogLevel__Default = "Critical"
    Telemetry__Exporter                 = "AzureMonitor"
  }
}

resource "azurerm_container_app_environment" "main" {
  name                       = "cae-facility-management"
  resource_group_name        = azurerm_resource_group.main.name
  location                   = azurerm_resource_group.main.location
  logs_destination           = "log-analytics"
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id

  # Azure adds this profile by itself. Without it here, every plan tries to remove it.
  workload_profile {
    name                  = "Consumption"
    workload_profile_type = "Consumption"
  }
}

resource "azurerm_container_app" "api" {
  name                         = "ca-facility-management-api"
  resource_group_name          = azurerm_resource_group.main.name
  container_app_environment_id = azurerm_container_app_environment.main.id
  revision_mode                = "Single"

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.api.id]
  }

  ingress {
    external_enabled = true
    target_port      = 8080

    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  dynamic "secret" {
    for_each = azurerm_key_vault_secret.command_result_key

    content {
      name                = secret.value.name
      key_vault_secret_id = secret.value.versionless_id
      identity            = azurerm_user_assigned_identity.api.id
    }
  }

  secret {
    name  = "application-insights-connection-string"
    value = azurerm_application_insights.main.connection_string
  }

  template {
    min_replicas = 0
    max_replicas = 1

    container {
      name = "api"
      # Only for the first apply. It listens on 8080 like the API, and the deployment workflow replaces
      # it.
      image  = "mcr.microsoft.com/dotnet/samples:aspnetapp"
      cpu    = 0.25
      memory = "0.5Gi"

      dynamic "env" {
        for_each = { for name, value in local.api_settings : name => value if value != "" }

        content {
          name  = env.key
          value = env.value
        }
      }

      dynamic "env" {
        for_each = azurerm_key_vault_secret.command_result_key

        content {
          name        = "CommandResults__Keys__${env.key}"
          secret_name = env.value.name
        }
      }

      env {
        name        = "Telemetry__ApplicationInsightsConnectionString"
        secret_name = "application-insights-connection-string"
      }
    }
  }

  lifecycle {
    # The deployment workflow rolls out images (ADR-0010).
    ignore_changes = [template[0].container[0].image]
  }
}
