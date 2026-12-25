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

export function facilitiesQuery(api: QueryClientApi) {
  return queryOptions({
    queryKey: ["facilities"],
    queryFn: ({ signal }) => dataOf(api.GET("/facilities", { signal })),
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
