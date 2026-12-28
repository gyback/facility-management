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

const facilityRoot = ["facility"] as const;

export function facilityKey(facilityId: string) {
  return [...facilityRoot, facilityId] as const;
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

const stayRoot = ["stay"] as const;

export function stayKey(stayId: string) {
  return [...stayRoot, stayId] as const;
}

export function stayQuery(api: QueryClientApi, stayId: string) {
  return queryOptions({
    queryKey: stayKey(stayId),
    queryFn: ({ signal }) =>
      dataOf(api.GET("/stays/{stayId}", { params: { path: { stayId } }, signal })),
  });
}

const staysRoot = ["stays"] as const;

/** Every range of a facility's stays. */
export function staysKey(facilityId: string) {
  return [...staysRoot, facilityId] as const;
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

/**
 * Everything that comes with users' names: the user's own profile, the members of every facility,
 * and all stays. The comments on a stay are under the stay's key.
 */
export const userNameKeys = [currentUserKey, facilityRoot, staysRoot, stayRoot];
