import type { ApiClient } from "@/api/client";
import { facilitiesQuery, facilityQuery, stayQuery, staysQuery } from "@/api/queries";
import { invitationPath } from "@/auth/invitation-token";
import { commentsQuery } from "@/comments/comment-source";
import { stayComments } from "@/comments/stay-comments";
import { AcceptInvitationScreen } from "@/screens/accept-invitation-screen";
import { AppLayout } from "@/screens/app-layout";
import { CrashScreen } from "@/screens/crash-screen";
import { CreateFacilityScreen } from "@/screens/create-facility-screen";
import { CreateStayScreen } from "@/screens/create-stay-screen";
import { FacilitiesScreen } from "@/screens/facilities-screen";
import { FacilitySettingsScreen } from "@/screens/facility-settings-screen";
import { HelpScreen } from "@/screens/help-screen";
import { MembersScreen } from "@/screens/members-screen";
import { NotFoundScreen } from "@/screens/not-found-screen";
import { ProfileScreen } from "@/screens/profile-screen";
import { stayRangeFrom } from "@/screens/stay-range";
import { StayScreen } from "@/screens/stay-screen";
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

const registeredRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "registered",
  component: AppLayout,
});

// Not under registeredRoute: it has to work before the identity is linked to a user (ADR-0015).
const acceptInvitationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: invitationPath,
  component: AcceptInvitationScreen,
});

// Not under registeredRoute, which waits for the API: this explains that wait (ADR-0006).
const helpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/help",
  component: HelpScreen,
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

const createFacilityRoute = createRoute({
  getParentRoute: () => registeredRoute,
  path: "/facilities/new",
  component: CreateFacilityScreen,
});

// Without a loader: AppLayout loads the user.
const profileRoute = createRoute({
  getParentRoute: () => registeredRoute,
  path: "/profile",
  component: ProfileScreen,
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

const membersRoute = createRoute({
  getParentRoute: () => registeredRoute,
  path: "/facilities/$facilityId/members",
  loader: ({ context: { api, queryClient }, params: { facilityId } }) => {
    queryClient.query(facilitiesQuery(api)).catch(() => undefined);
    queryClient.query(facilityQuery(api, facilityId)).catch(() => undefined);
  },
  component: MembersScreen,
});

const facilitySettingsRoute = createRoute({
  getParentRoute: () => registeredRoute,
  path: "/facilities/$facilityId/settings",
  loader: ({ context: { api, queryClient }, params: { facilityId } }) => {
    queryClient.query(facilitiesQuery(api)).catch(() => undefined);
    queryClient.query(facilityQuery(api, facilityId)).catch(() => undefined);
  },
  component: FacilitySettingsScreen,
});

const stayRoute = createRoute({
  getParentRoute: () => registeredRoute,
  path: "/stays/$stayId",
  // Another stay starts over, without what the screen said about the one before.
  remountDeps: ({ params }) => params,
  loader: ({ context: { api, queryClient }, params: { stayId } }) => {
    queryClient.query(facilitiesQuery(api)).catch(() => undefined);
    queryClient.query(stayQuery(api, stayId)).catch(() => undefined);
    queryClient.query(commentsQuery(api, stayComments(stayId))).catch(() => undefined);
  },
  component: StayScreen,
});

const routeTree = rootRoute.addChildren([
  startRoute,
  acceptInvitationRoute,
  helpRoute,
  registeredRoute.addChildren([
    facilitiesRoute,
    createFacilityRoute,
    profileRoute,
    staysRoute,
    createStayRoute,
    membersRoute,
    facilitySettingsRoute,
    stayRoute,
  ]),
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
