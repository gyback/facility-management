import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

// The generated types (schema.d.ts) come from openapi.json, which the API's build writes.
// Neither file is edited by hand; see web/README.md.

type Schemas = components["schemas"];

/** A problem details response (RFC 9457, ADR-0017). Switch on `code`; never show `detail`. */
export type Problem = Schemas["Problem"];

/** Every problem code, including domain rule codes. The key of its translation. */
export type ProblemCode = Schemas["ProblemCode"];

/** A field error inside a `validation-failed` problem. */
export type ValidationError = Schemas["ValidationError"];

/** The shared validation codes, such as `required` and `too-long`. */
export type ValidationErrorCode = Schemas["ValidationErrorCode"];

/** A warning on a successful command, a union discriminated by `code`. */
export type Warning = Schemas["WarningResponse"];

/** Every warning code. */
export type WarningCode = Warning["code"];

export type { components, paths };

/**
 * A typed client for the API at `baseUrl`. Every POST requires an `Idempotency-Key` header,
 * which callers pass in `params.header` until the wrapper from #93 adds it.
 */
export function createApiClient(baseUrl: string) {
  return createClient<paths>({ baseUrl });
}

export type ApiClient = ReturnType<typeof createApiClient>;
