output "resource_group_name" {
  value = azurerm_resource_group.main.name
}

output "container_app_name" {
  value = azurerm_container_app.api.name
}

output "migration_job_name" {
  value = azurerm_container_app_job.migrate.name
}

output "api_url" {
  value = "https://${azurerm_container_app.api.ingress[0].fqdn}"
}

output "static_web_app_name" {
  value = azurerm_static_web_app.web.name
}

output "web_url" {
  value = local.web_origin
}
