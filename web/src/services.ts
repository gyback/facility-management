import { createApiClient, type ApiClient } from "@/api/client";
import { createQueryClient } from "@/api/query-client";
import { captureInvitationToken } from "@/auth/invitation-token";
import { createSession } from "@/auth/session";
import { createUserManager } from "@/auth/user-manager";
import type { AppConfig } from "@/config/app-config";
import type { QueryClient } from "@tanstack/react-query";
import type { UserManager } from "oidc-client-ts";
import { createAppRouter, type AppRouter } from "./router";

/** Everything that lives as long as the page. */
export interface Services {
  api: ApiClient;
  queryClient: QueryClient;
  router: AppRouter;
  userManager: UserManager;
}

export function createServices(config: AppConfig): Services {
  // First, so that the token never gets into the router's state or the path to return to.
  captureInvitationToken();

  const userManager = createUserManager(config);
  const session = createSession(userManager);
  const api = createApiClient({
    baseUrl: config.apiBaseUrl,
    getAccessToken: session.getAccessToken,
    onUnauthenticated: session.end,
  });
  const queryClient = createQueryClient();
  return { api, queryClient, router: createAppRouter({ api, queryClient }), userManager };
}
