import { ApiContext } from "@/api/api-context";
import { AuthGate } from "@/auth/auth-gate";
import { returnPath } from "@/auth/return-path";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { AuthProvider } from "react-oidc-context";
import type { Services } from "./services";

export function App({ services }: { services: Services }) {
  const { api, queryClient, router, userManager } = services;
  return (
    <AuthProvider
      userManager={userManager}
      onSigninCallback={(user) => {
        // Also takes the authorisation code out of the address bar and the history.
        router.history.replace(returnPath(user?.state));
      }}
    >
      <ApiContext value={api}>
        <QueryClientProvider client={queryClient}>
          <AuthGate>
            <RouterProvider router={router} />
          </AuthGate>
        </QueryClientProvider>
      </ApiContext>
    </AuthProvider>
  );
}
