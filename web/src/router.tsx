import type { ApiClient } from "@/api/client";
import { facilitiesQuery, staysQuery } from "@/api/queries";
import { AppLayout } from "@/screens/app-layout";
import { CrashScreen } from "@/screens/crash-screen";
import { CreateStayScreen } from "@/screens/create-stay-screen";
import { FacilitiesScreen } from "@/screens/facilities-screen";
import { NotFoundScreen } from "@/screens/not-found-screen";
import { stayRangeFrom } from "@/screens/stay-range";
import { StaysScreen } from "@/screens/stays-screen";
import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  type RouterHistory,
  type SearchSchemaInput,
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

const startRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    // The router acts on a thrown redirect.
    // eslint-disable-next-line @typescript-eslint/only-throw-error
    throw redirect({ to: "/facilities", replace: true });
  },
});

// The loaders start their requests without waiting for them: the screens show their own loading
// and error states.

const facilitiesRoute = createRoute({
  getParentRoute: () => registeredRoute,
  path: "/facilities",
  loader: ({ context: { api, queryClient } }) => {
    queryClient.query(facilitiesQuery(api)).catch(() => undefined);
  },
  component: FacilitiesScreen,
});

const staysRoute = createRoute({
  getParentRoute: () => registeredRoute,
  path: "/facilities/$facilityId",
  // SearchSchemaInput lets links leave the dates out.
  validateSearch: (search: { from?: unknown; to?: unknown } & SearchSchemaInput) =>
    stayRangeFrom(search),
  loaderDeps: ({ search: { from, to } }) => ({ from, to }),
  loader: ({ context: { api, queryClient }, params: { facilityId }, deps }) => {
    queryClient.query(facilitiesQuery(api)).catch(() => undefined);
    queryClient.query(staysQuery(api, facilityId, deps)).catch(() => undefined);
  },
  component: StaysScreen,
});

const createStayRoute = createRoute({
  getParentRoute: () => registeredRoute,
  path: "/facilities/$facilityId/stays/new",
  component: CreateStayScreen,
});

const routeTree = rootRoute.addChildren([
  startRoute,
  registeredRoute.addChildren([facilitiesRoute, staysRoute, createStayRoute]),
]);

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
