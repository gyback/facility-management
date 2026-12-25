import { queryOptions } from "@tanstack/react-query";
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
