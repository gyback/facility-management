# Sign-in tenant

The Entra External ID tenant that users sign in to
([ADR-0015](../../docs/adr/0015-authenticate-with-entra-external-id-and-invitation-linked-users.md)).
It is a directory of its own, separate from the tenant that the subscription
belongs to.

| Part | How it is made |
|---|---|
| The tenant | By hand, in the Entra admin center. |
| `api.tf` | The API's app registration and its `access` scope. |
| `web.tf` | The frontend's app registration, a single-page application without a secret, and the consent to use the API on behalf of every user. |
| The user flow | By hand. Creating one takes a Microsoft Graph permission that the Azure CLI's sign-in doesn't have. |

A person applies this configuration, and its state is a local file. CI never
runs it: the GitHub Actions identity has no rights in this tenant.

## Before you start

- Install [Terraform](https://developer.hashicorp.com/terraform/install) (the
  version in `versions.tf`), the
  [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli) and the
  [GitHub CLI](https://cli.github.com/).
- You need the Tenant Creator role, and the right to create resources in the
  subscription.
- Work in your main clone, not in a temporary worktree. The state file is
  ignored by git and is deleted together with the folder.

## Set it up

1. Create the tenant. In the [Entra admin center](https://entra.microsoft.com),
   go to **Entra ID > Overview > Manage tenants > Create**, choose **External**,
   and then the option that uses an Azure subscription, not the 30-day trial.
   The country decides where user data is stored and can't be changed later.
   It can take 30 minutes.

2. Switch to the new tenant and copy its **Tenant ID** from the overview.

3. Log in to it, as the account that created it:

   ```shell
   az login --tenant <external-tenant-id> --allow-no-subscriptions
   ```

4. In `infra/sign-in/`, copy `terraform.tfvars.example` to `terraform.tfvars`,
   which git ignores, and fill it in. `web_url` is an output of
   [`infra/`](../README.md). It is also the URL of `swa-facility-management` in
   the Azure portal.

5. Review the plan, then apply it:

   ```shell
   terraform init
   terraform plan -out=tfplan
   terraform apply tfplan
   ```

6. Copy `terraform.tfstate` somewhere safe outside the clone. Do the same after
   every later apply.

7. Create the user flow. First switch the
   [Entra admin center](https://entra.microsoft.com) to the external tenant:
   **Settings** in the top menu, then **Directories + subscriptions**. The
   subscription's tenant has a **User flows** page too, with other options and
   without the app. Then, under **Entra ID > External Identities**:

   1. In **All identity providers**, make sure that **Email One-time-passcode**
      is enabled.
   2. In **User flows**, select **New user flow** and name it `SignUpSignIn`.
   3. Under **Identity providers**, select **Email Accounts** and then **Email
      one-time passcode**, not **Email with password**.
   4. Under **User attributes**, select **Show more**, then **Display Name**. It
      becomes the user's name in the app when they accept an invitation.
   5. Select **Create**, and open the flow. Under **Use > Applications**, select
      **Add application** and choose `facility-management-web`. If it isn't
      listed, you are in the wrong tenant.

   Anyone can sign up, but an account gives access to nothing until it accepts
   an invitation.

8. Do the first check below, then give GitHub Actions the values from
   `terraform output github_variables`. They are identifiers, not secrets:

   ```shell
   gh variable set OIDC_AUTHORITY --body <value>
   gh variable set OIDC_AUDIENCE --body <value>
   gh variable set OIDC_WEB_SCOPES --body "<value>"
   gh variable set AZURE_CONTAINER_APP_NAME --body ca-facility-management-api
   gh variable set OIDC_WEB_CLIENT_ID --body <value>
   ```

   The last two switch on the deployments of the API and the frontend, from the
   next run of the workflow on `master`.

## Check the result

1. The tenant's metadata has the expected addresses:

   ```shell
   curl <OIDC_AUTHORITY>/.well-known/openid-configuration
   ```

   - `issuer` is the same as `OIDC_AUTHORITY`.
   - `token_endpoint` has the same origin as `OIDC_AUTHORITY`. The frontend's
     Content Security Policy allows no other sign-in address. The browser
     navigates to `authorization_endpoint` and `end_session_endpoint`, which the
     policy doesn't restrict, and the frontend never calls `userinfo_endpoint`.

2. `terraform plan` reports no changes.

3. After the deployment, open the frontend with the browser's developer tools
   and sign in with an email address. The passcode arrives, and the console
   shows no Content Security Policy errors. Without an invitation, the app then
   says to ask for one.

4. In the response from the token endpoint, decode the payload of
   `access_token`:

   - `iss` is the metadata's `issuer`, and `aud` is `OIDC_AUDIENCE`.
   - `oid` is there, and `name` is the display name.

5. The token is renewed: when it has less than a minute left, the next request
   to the API is preceded by one to the token endpoint, and nobody has to sign
   in.

6. Signing out ends on the app's sign-in screen, not on a page from Microsoft.

## Good to know

- Refresh tokens for single-page applications last 24 hours, and Entra has no
  setting for it. After that, users go through sign-in again.
- If the frontend's address changes, update `web_url` and apply again.
- If the local state is lost, restore the copy from step 6. Without one, don't
  apply: Terraform would register both apps again, with new client ids. Bring
  the existing ones into a new state with
  [`terraform import`](https://developer.hashicorp.com/terraform/cli/commands/import).
