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

export const stay: Schemas["StaySummaryResponse"] = {
  id: "0198c0de-0000-7000-8000-000000000003",
  ownerId: "0198c0de-0000-7000-8000-000000000004",
  ownerDisplayName: "Bjorn",
  arrival: "2027-07-10",
  departure: "2027-07-12",
  partySize: 4,
  status: "confirmed",
  isExclusive: false,
  note: null,
};

export function calendar(
  ...stays: Schemas["StaySummaryResponse"][]
): Schemas["StayCalendarResponse"] {
  return {
    facilityId: lakeCabin.id,
    facilityName: lakeCabin.name,
    capacity: lakeCabin.capacity,
    stays,
    nights: [],
  };
}

export const astrid: Schemas["FacilityMemberResponse"] = {
  userId: "0198c0de-0000-7000-8000-000000000001",
  displayName: "Astrid",
  role: "member",
};

export const bjorn: Schemas["FacilityMemberResponse"] = {
  userId: stay.ownerId,
  displayName: "Bjorn",
  role: "administrator",
};

export function facility(
  ...members: Schemas["FacilityMemberResponse"][]
): Schemas["FacilityResponse"] {
  const { id, name, capacity } = lakeCabin;
  return { id, name, capacity, members };
}

/** Answers as the API does for a registered user who is a member of one facility, with one stay. */
export const server = setupServer(
  http.get(`${apiBaseUrl}/users/me`, () => HttpResponse.json(registeredUser)),
  http.get(`${apiBaseUrl}/facilities`, () => HttpResponse.json([lakeCabin])),
  http.get(`${apiBaseUrl}/facilities/:facilityId`, () =>
    HttpResponse.json(facility(astrid, bjorn)),
  ),
  http.get(`${apiBaseUrl}/facilities/:facilityId/stays`, () => HttpResponse.json(calendar(stay))),
  http.get(`${apiBaseUrl}/stays/:stayId/comments`, () => HttpResponse.json([])),
);

/** The fields that only some problems have. */
type OwnFields = Partial<
  Pick<Schemas["ValidationFailedProblem"], "errors"> &
    Pick<Schemas["ExclusiveStayOverlapsProblem"], "nights"> &
    Pick<Schemas["AlreadyFacilityMemberProblem"], "facilityId">
>;

export function problem(status: number, code: ProblemCode, ownFields: OwnFields = {}) {
  const body = {
    type: `https://example.test/problems#${code}`,
    title: "Server title",
    detail: "Server detail",
    status,
    code,
    traceId: "trace-1",
    ...ownFields,
  } as Problem;
  return HttpResponse.json(body, {
    status,
    headers: { "Content-Type": "application/problem+json" },
  });
}
