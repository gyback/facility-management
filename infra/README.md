# Production infrastructure

Everything production runs on in Azure, in Terraform
([ADR-0010](../docs/adr/0010-use-terraform-for-infrastructure-as-code.md)). It
needs the state storage and the GitHub Actions identity from
[`bootstrap/`](bootstrap/README.md). The tenant that users sign in to is set up
separately, in [`sign-in/`](sign-in/README.md).

| File | What it creates |
|---|---|
| `main.tf` | The resource group. |
| `api.tf` | The Container Apps environment and the API's Container App, scaled to zero when idle, with the API's settings. |
| `database.tf` | The SQL server, which accepts Entra ID sign-in only, and the free-offer database ([ADR-0008](../docs/adr/0008-use-azure-sql-database.md)). |
| `identities.tf` | The managed identities of the API and of the migration job. The latter administers the SQL server. |
| `key-vault.tf` | The Key Vault, access to it, and the keys that encrypt stored command results ([ADR-0019](../docs/adr/0019-make-commands-idempotent-with-commit-markers.md)). |
| `migrate.tf` | The Container Apps job that applies database migrations. |
| `telemetry.tf` | Log Analytics, capped below its free allowance, and Application Insights. |
| `web.tf` | The Static Web App for the frontend ([ADR-0021](../docs/adr/0021-build-the-frontend-as-a-react-single-page-app-with-vite.md)). |

## How changes are applied

The [CI/CD workflow](../.github/workflows/ci-cd.yml) posts a plan on every pull
request that changes this folder, and applies it on `master` after the
`production` approval. GitHub Actions must make the first apply, because
whoever makes it gets the right to write secrets to the Key Vault.

Terraform doesn't roll out the API. It creates the Container App and the
migration job with a sample image. The workflow replaces the job's image at every
deployment, and the app's once `AZURE_CONTAINER_APP_NAME` is set.

## GitHub variables

Repository variables, besides the three from the bootstrap. None is a secret.
The four sign-in values are outputs of [`sign-in/`](sign-in/README.md).

| Variable | Value |
|---|---|
| `OIDC_AUTHORITY` | The authority of the Entra External ID tenant ([ADR-0015](../docs/adr/0015-authenticate-with-entra-external-id-and-invitation-linked-users.md)). |
| `OIDC_AUDIENCE` | The `aud` claim of access tokens for the API. |
| `OIDC_WEB_SCOPES` | The scopes the frontend asks for, separated by spaces. |
| `OIDC_WEB_CLIENT_ID` | The frontend's client id. Set it last: it switches on the frontend's deployment. |
| `AZURE_CONTAINER_APP_NAME` | `ca-facility-management-api`. Switches on the API's deployment. **Leave it unset until the sign-in variables are set**: the API doesn't start without them. |

## Database access

Nobody signs in to the database with a password. The API signs in as
`id-facility-management-api`, which can read and write data but not change the
schema. Its database user is created by the migration job, which runs as
`id-facility-management-migrate`, the server's administrator.

## Database migrations

Every production deployment runs the job `caj-facility-management-migrate`
before it rolls out the API: the new API image, with the `migrate` command. If
the job fails, the deployment stops and the API's current revision keeps
running. That revision may meet the new schema, so a migration has to work with
the version of the API before it too.

The job's output is in the Log Analytics workspace, a few minutes after it ran:

```kusto
ContainerAppConsoleLogs_CL
| where ContainerGroupName_s startswith "caj-facility-management-migrate"
| order by TimeGenerated desc
| project TimeGenerated, ContainerGroupName_s, Log_s
```

`migrate` can safely run again, so once the cause is fixed, re-run the failed
deployment.

## Telemetry

The API sends its traces, metrics and logs to Application Insights
(`appi-facility-management`). To find a failed request, see the
[API README](../FacilityManagementService.API/README.md#find-a-failed-request).

Its console output holds only critical errors and what .NET prints when the
process crashes, for example because a setting is wrong. Look there if the API
doesn't start:

```kusto
ContainerAppConsoleLogs_CL
| where ContainerAppName_s == "ca-facility-management-api"
| order by TimeGenerated desc
| project TimeGenerated, Log_s
```

The workspace stops taking in data for the rest of the day at 0.15 GB, which is
about 25,000 API requests. This query shows what used it:

```kusto
Usage
| where TimeGenerated > ago(7d)
| summarize MB = sum(Quantity) by DataType, bin(TimeGenerated, 1d)
| order by TimeGenerated desc, MB desc
```

## Rotate the command results key

In `key-vault.tf`, add a new id to `command_result_key_ids` and make it
`current_command_result_key_id`. At least 24 hours after that is applied, remove
the old id in a second change.

## Run a plan from your own machine

You need the `Storage Blob Data Contributor` role on the state container and
`Key Vault Secrets User` on the Key Vault.

```shell
az login --tenant <tenant-id>
export ARM_SUBSCRIPTION_ID=<subscription-id>
terraform init
terraform plan
```

Pass the sign-in values as `TF_VAR_oidc_authority` and `TF_VAR_oidc_audience`,
or the plan removes them from the API.

The SQL server and the database have `prevent_destroy`. The free offer can only
be chosen when a database is created, so never replace the database to change
it.
