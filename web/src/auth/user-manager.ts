import type { AppConfig } from "@/config/app-config";
import { UserManager, WebStorageStateStore } from "oidc-client-ts";

export const callbackPath = "/auth/callback";

export function createUserManager({ oidc }: AppConfig): UserManager {
  // Nothing about a sign-in goes in local storage (ADR-0021). The library's default for
  // `stateStore`, which holds the PKCE verifier during the redirect, would.
  const store = new WebStorageStateStore({ store: window.sessionStorage });
  return new UserManager({
    authority: oidc.authority,
    client_id: oidc.clientId,
    scope: oidc.scopes,
    redirect_uri: new URL(callbackPath, window.location.origin).href,
    // With the trailing slash, as registered in infra/sign-in/web.tf.
    post_logout_redirect_uri: new URL("/", window.location.origin).href,
    userStore: store,
    stateStore: store,
    // Tokens are renewed when a request needs one (session.ts). The library's timer would fall back
    // to a hidden iframe without a refresh token, and does not run while a phone is asleep.
    automaticSilentRenew: false,
  });
}
