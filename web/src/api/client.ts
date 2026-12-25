import createClient, { type Client } from "openapi-fetch";
import { NetworkError, toApiError } from "./api-error";
import type { components, paths } from "./schema";

// The generated types (schema.d.ts) come from openapi.json, which the API's build writes.
// Neither file is edited by hand; see web/README.md.

type Schemas = components["schemas"];

/**
 * A problem details response (RFC 9457, ADR-0017), a union discriminated by `code`. Switch on
 * `code`; never show `detail`.
 */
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

/** Drops the `Idempotency-Key` parameter, which the client adds itself. */
type WithoutHeader<Operation> = Operation extends { parameters: infer Parameters }
  ? Omit<Operation, "parameters"> & {
      parameters: Omit<Parameters, "header"> & { header?: never };
    }
  : Operation;

type ClientPaths = {
  [Path in keyof paths]: {
    [Method in keyof paths[Path]]: Method extends "post"
      ? WithoutHeader<paths[Path][Method]>
      : paths[Path][Method];
  };
};

/** Reads. Every call throws an `ApiError` or a `NetworkError` unless it succeeds. */
export type QueryClientApi = Pick<Client<ClientPaths>, "GET">;

/** Writes that all belong to one user action, and so share its idempotency key. */
export type CommandApi = Pick<Client<ClientPaths>, "POST" | "PUT" | "DELETE">;

export interface ApiClient extends QueryClientApi {
  /** The only way to send a command, so no `POST` can be sent without a key (ADR-0017). */
  command(idempotencyKey: string): CommandApi;
}

export interface ApiClientOptions {
  baseUrl: string;
  /** The access token to send, or null when nobody is signed in. */
  getAccessToken: () => Promise<string | null>;
  /** The API refused the token. */
  onUnauthenticated: () => Promise<void>;
  /**
   * How long one attempt may take. A cold start can hold a request open (ADR-0006), so a timeout
   * is retried like any other network failure.
   */
  timeoutMs?: number;
}

/** The API client: attaches the access token and idempotency key, and throws typed errors. */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const { baseUrl } = options;
  const queries = createClient<ClientPaths>({
    baseUrl,
    fetch: (request) => send(request, options),
  });

  return {
    GET: queries.GET,
    command: (idempotencyKey) =>
      createClient<ClientPaths>({
        baseUrl,
        fetch: (request) => {
          if (request.method === "POST") {
            request.headers.set("Idempotency-Key", idempotencyKey);
          }
          return send(request, options);
        },
      }),
  };
}

async function send(
  request: Request,
  { getAccessToken, onUnauthenticated, timeoutMs = 30_000 }: ApiClientOptions,
): Promise<Response> {
  const token = await getAccessToken();
  if (token !== null) {
    request.headers.set("Authorization", `Bearer ${token}`);
  }

  const timeout = AbortSignal.timeout(timeoutMs);
  let response: Response;
  try {
    response = await fetch(request, { signal: AbortSignal.any([request.signal, timeout]) });
    // Only the headers have arrived. Wait for the body here too, so that a connection that drops
    // halfway is a NetworkError and not an error from openapi-fetch.
    if (response.ok) await response.clone().arrayBuffer();
  } catch (error) {
    // The caller cancelled, e.g. TanStack Query when the screen that asked is gone.
    if (request.signal.aborted) throw error;
    throw new NetworkError(error, { timedOut: timeout.aborted });
  }

  if (response.ok) return response;
  if (response.status === 401) await onUnauthenticated();
  throw await toApiError(response);
}

/** The body of a successful response. A failed call has already thrown. */
export async function dataOf<Data>(call: Promise<{ data?: Data }>): Promise<NonNullable<Data>> {
  const { data } = await call;
  if (data === undefined || data === null) {
    throw new Error("The API answered without a body.");
  }
  return data;
}
