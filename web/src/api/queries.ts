import { queryOptions } from "@tanstack/react-query";
import type { PlainDate } from "@/lib/plain-date";
import { dataOf, type QueryClientApi } from "./client";

export const currentUserKey = ["users", "me"] as const;

/** Who is signed in, and whether that identity is linked to a user (ADR-0015). */
export function currentUserQuery(api: QueryClientApi) {
  return queryOptions({
    queryKey: currentUserKey,
    queryFn: ({ signal }) => dataOf(api.GET("/users/me", { signal })),
  });
}

export const facilitiesKey = ["facilities"] as const;

/** The user's facilities, with the user's role in each. */
export function facilitiesQuery(api: QueryClientApi) {
  return queryOptions({
    queryKey: facilitiesKey,
    queryFn: ({ signal }) => dataOf(api.GET("/facilities", { signal })),
  });
}

export function facilityKey(facilityId: string) {
  return ["facility", facilityId] as const;
}

/** A facility with its members. */
export function facilityQuery(api: QueryClientApi, facilityId: string) {
  return queryOptions({
    queryKey: facilityKey(facilityId),
    queryFn: ({ signal }) =>
      dataOf(api.GET("/facilities/{facilityId}", { params: { path: { facilityId } }, signal })),
  });
}

export function invitationsKey(facilityId: string) {
  return ["invitations", facilityId] as const;
}

/** The invitations that can still be accepted. Only for administrators, and without the links. */
export function invitationsQuery(api: QueryClientApi, facilityId: string) {
  return queryOptions({
    queryKey: invitationsKey(facilityId),
    queryFn: ({ signal }) =>
      dataOf(
        api.GET("/facilities/{facilityId}/invitations", {
          params: { path: { facilityId } },
          signal,
        }),
      ),
  });
}

export function stayKey(stayId: string) {
  return ["stay", stayId] as const;
}

export function stayQuery(api: QueryClientApi, stayId: string) {
  return queryOptions({
    queryKey: stayKey(stayId),
    queryFn: ({ signal }) =>
      dataOf(api.GET("/stays/{stayId}", { params: { path: { stayId } }, signal })),
  });
}

/** Every range of a facility's stays. */
export function staysKey(facilityId: string) {
  return ["stays", facilityId] as const;
}

/** The stays with a night from `from` up to, but not including, `to`. */
export function staysQuery(
  api: QueryClientApi,
  facilityId: string,
  { from, to }: { from: PlainDate; to: PlainDate },
) {
  return queryOptions({
    queryKey: [...staysKey(facilityId), { from, to }],
    queryFn: ({ signal }) =>
      dataOf(
        api.GET("/facilities/{facilityId}/stays", {
          params: { path: { facilityId }, query: { from, to } },
          signal,
        }),
      ),
  });
}
