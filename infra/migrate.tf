# Applies database migrations. The deployment workflow runs it before it rolls out a new API image
# (ADR-0006, ADR-0009).
resource "azurerm_container_app_job" "migrate" {
  name                         = "caj-facility-management-migrate"
  resource_group_name          = azurerm_resource_group.main.name
  location                     = azurerm_resource_group.main.location
  container_app_environment_id = azurerm_container_app_environment.main.id

  # The workflow waits longer than this, so a deployment never gives up on a migration that is still
  # running.
  replica_timeout_in_seconds = 600

  # A failed migration stops the deployment. The command itself retries while the database wakes up.
  replica_retry_limit = 0

  manual_trigger_config {
    parallelism              = 1
    replica_completion_count = 1
  }

  # Administers the SQL server. The API's identity can't change the schema.
  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.migrate.id]
  }

  template {
    container {
      name = "migrate"
      # Never runs. The deployment workflow replaces it before it starts the job.
      image  = "mcr.microsoft.com/dotnet/samples:aspnetapp"
      cpu    = 0.25
      memory = "0.5Gi"

      # The only command a deployment may run (ADR-0015).
      args = ["migrate"]

      dynamic "env" {
        for_each = {
          Database__ApiUser__ClientId = azurerm_user_assigned_identity.api.client_id
          Database__ApiUser__Name     = azurerm_user_assigned_identity.api.name
          Database__Authentication    = "ManagedIdentity"
          Database__ClientId          = azurerm_user_assigned_identity.migrate.client_id
          Database__ConnectionString  = local.database_connection_string
        }

        content {
          name  = env.key
          value = env.value
        }
      }
    }
  }

  lifecycle {
    # The deployment workflow sets the image (ADR-0010).
    ignore_changes = [template[0].container[0].image]
  }
}
