# Terraform bootstrap

Creates what the main Terraform configuration in `infra/` and the
[CI/CD workflow](../../.github/workflows/ci-cd.yml) need before they can run
([ADR-0010](../../docs/adr/0010-use-terraform-for-infrastructure-as-code.md)):

| File | What it creates |
|---|---|
| `state.tf` | The storage account and container for the Terraform state: versioned, with shared-key access off, so only Entra ID authentication works. |
| `github-actions.tf` | The Entra application that GitHub Actions logs in as, its federated credentials, and its role assignments. It has no password or certificate. |
| `budget.tf` | The monthly budget alert on the subscription, worth 5 USD ([ADR-0006](../../docs/adr/0006-deploy-to-azure-free-tiers-with-homelab-staging.md)). |

It is applied by hand, by a person, and keeps its state in a local file. CI
never runs it.

## Before you start

- Install [Terraform](https://developer.hashicorp.com/terraform/install) (the
  version in `versions.tf`), the
  [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli) and the
  [GitHub CLI](https://cli.github.com/).
- You need the Owner role on the subscription, and permission to register
  applications in its Entra tenant. This is the tenant the subscription belongs
  to, not the External ID tenant that users sign in to (ADR-0015).
- Work in your main clone, not in a temporary worktree. The state file is
  ignored by git and is deleted together with the folder.
- Find the subscription's billing currency under **Cost Management** in the
  Azure portal. Azure reads the budget amount in that currency, so convert 5 USD
  if it isn't USD.

## Run it

1. Protect the `production` environment **before** GitHub can log in to Azure.
   In the repository's **Settings > Environments**, create `production`, add
   yourself as a required reviewer, and allow deployments from the `master`
   branch only. If the environment doesn't exist, GitHub creates it without any
   protection the first time a job uses it.

2. Log in:

   ```shell
   az login --tenant <tenant-id>
   az account set --subscription <subscription-id>
   az account show
   ```

3. In `infra/bootstrap/`, copy `terraform.tfvars.example` to `terraform.tfvars`,
   which git ignores, and fill it in.

4. Review the plan, then apply it:

   ```shell
   terraform init
   terraform plan -out=tfplan
   terraform apply tfplan
   ```

   A new subscription can refuse budgets for up to 48 hours. If only the budget
   fails, the rest is in place: run `plan` and `apply` again later. Don't create
   billable resources until the budget exists.

5. Copy `terraform.tfstate` somewhere safe outside the clone. Do the same after
   every later apply.

6. Give GitHub Actions the values from `terraform output github_variables`. They
   are identifiers, not secrets:

   ```shell
   gh variable set AZURE_TENANT_ID --body <value>
   gh variable set AZURE_SUBSCRIPTION_ID --body <value>
   gh variable set AZURE_CLIENT_ID --body <value>
   ```

   `AZURE_CLIENT_ID` comes last because it switches on the `deploy-production`
   job. Until `infra/` has a configuration, that job only logs in.

## Check the result

- `terraform plan` reports no changes.
- The next run of the workflow on `master` waits for approval at
  `deploy-production`, and its Azure login step succeeds once you approve.
- The budget is listed in the portal under **Cost Management > Budgets**, with
  the right amount and currency.

If the login fails with `AADSTS700213` or another message about no matching
federated identity, compare the subject in the message with
`github_subject_prefix` in `github-actions.tf`. GitHub's subjects contain the
owner and repository IDs, and they also contain the names, so renaming or
transferring the repository changes them.

## Use the state from `infra/`

`terraform output backend` prints the storage account and container for the
`azurerm` backend. Owner doesn't include access to the data in a storage
account, so to run `infra/` from your own machine you also need the
`Storage Blob Data Contributor` role on the container. Treat that access as
access to secrets: the state contains them in plain text.

## What GitHub Actions can do

- Read and write the state.
- Create, change and delete any resource in the subscription (`Contributor`).
- Assign the two Key Vault secrets roles in `assignable_roles`, and no others.
  If `infra/` has to assign another role, add it there and apply again.

Pull requests and production deployments log in as the same application. The
`production` approval therefore guards the deployment job, not the application:
a workflow changed in a pull request from a branch in this repository could use
the same rights without approval. GitHub doesn't give pull requests from forks
a token to log in with.

## If the local state is lost

Restore the copy from step 5. Without one, don't apply: Terraform would try to
create everything again. Bring the existing resources back into a new state with
[`terraform import`](https://developer.hashicorp.com/terraform/cli/commands/import)
until `terraform plan` reports no changes.
