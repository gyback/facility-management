import type { ApiClient } from "@/api/client";
import { facilitiesQuery } from "@/api/queries";
import { AppLayout } from "@/screens/app-layout";
import { CrashScreen } from "@/screens/crash-screen";
import { FacilitiesScreen } from "@/screens/facilities-screen";
import { NotFoundScreen } from "@/screens/not-found-screen";
import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  type RouterHistory,
} from "@tanstack/react-router";

interface RouterContext {
  api: ApiClient;
  queryClient: QueryClient;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  notFoundComponent: NotFoundScreen,
});

// Accepting an invitation will be a sibling of this route: it has to work before the identity is
// linked to a user.
const registeredRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "registered",
  component: AppLayout,
});

const facilitiesRoute = createRoute({
  getParentRoute: () => registeredRoute,
  path: "/",
  // Starts the request without waiting for it: the screen shows its own loading and error states.
  loader: ({ context: { api, queryClient } }) => {
    queryClient.query(facilitiesQuery(api)).catch(() => undefined);
  },
  component: FacilitiesScreen,
});

const routeTree = rootRoute.addChildren([registeredRoute.addChildren([facilitiesRoute])]);

export function createAppRouter(context: RouterContext, history?: RouterHistory) {
  return createRouter({
    routeTree,
    context,
    // TanStack Query decides how long data stays fresh.
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: CrashScreen,
    ...(history && { history }),
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}
