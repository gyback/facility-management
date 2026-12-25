import type { Problem, ProblemCode, components } from "@/api/client";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

type Schemas = components["schemas"];

export const apiBaseUrl = "http://api.test";
export const authority = "http://oidc.test/default";

export const registeredUser: Schemas["CurrentUserResponse"] = {
  isRegistered: true,
  userId: "0198c0de-0000-7000-8000-000000000001",
  displayName: "Astrid",
  canCreateFacilities: false,
};

export const lakeCabin: Schemas["FacilitySummaryResponse"] = {
  id: "0198c0de-0000-7000-8000-000000000002",
  name: "Lake Cabin",
  capacity: 12,
  role: "member",
};

/** Answers as the API does for a registered user who is a member of one facility. */
export const server = setupServer(
  http.get(`${apiBaseUrl}/users/me`, () => HttpResponse.json(registeredUser)),
  http.get(`${apiBaseUrl}/facilities`, () => HttpResponse.json([lakeCabin])),
);

export function problem(status: number, code: ProblemCode, extra: Partial<Problem> = {}) {
  const body: Problem = {
    type: `https://example.test/problems#${code}`,
    title: "Server title",
    detail: "Server detail",
    status,
    code,
    traceId: "trace-1",
    ...extra,
  };
  return HttpResponse.json(body, {
    status,
    headers: { "Content-Type": "application/problem+json" },
  });
}
