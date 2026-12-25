import { apiBaseUrl, problem, server } from "@/test/server";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { ApiError, NetworkError } from "./api-error";
import { createApiClient, dataOf, type ApiClientOptions } from "./client";

function createClient(options: Partial<ApiClientOptions> = {}) {
  return createApiClient({
    baseUrl: apiBaseUrl,
    getAccessToken: () => Promise.resolve("token-1"),
    onUnauthenticated: () => Promise.resolve(),
    ...options,
  });
}

/** Records the headers of the requests that `method` on `path` gets. */
function recordHeaders(method: "get" | "post" | "put", path: string) {
  const seen: Headers[] = [];
  server.use(
    http[method](apiBaseUrl + path, ({ request }) => {
      seen.push(request.headers);
      return HttpResponse.json({ warnings: [] });
    }),
  );
  return seen;
}

const failure = (call: Promise<unknown>) =>
  call.then(
    () => {
      throw new Error("The call succeeded.");
    },
    (error: unknown) => error,
  );

describe("request headers", () => {
  it("sends the access token", async () => {
    const seen = recordHeaders("get", "/users/me");

    await createClient().GET("/users/me");

    expect(seen[0]?.get("Authorization")).toBe("Bearer token-1");
    expect(seen[0]?.has("Idempotency-Key")).toBe(false);
  });

  it("sends no Authorization header when nobody is signed in", async () => {
    const seen = recordHeaders("get", "/users/me");

    await createClient({ getAccessToken: () => Promise.resolve(null) }).GET("/users/me");

    expect(seen[0]?.has("Authorization")).toBe(false);
  });

  it("sends the command's idempotency key on every POST, and only there", async () => {
    const posts = recordHeaders("post", "/facilities");
    const puts = recordHeaders("put", "/users/me");
    const command = createClient().command("key-1");

    await command.POST("/facilities", { body: { name: "Lake Cabin", capacity: 12 } });
    await command.POST("/facilities", { body: { name: "Lake Cabin", capacity: 12 } });
    await command.PUT("/users/me", { body: { displayName: "Astrid" } });

    expect(posts.map((headers) => headers.get("Idempotency-Key"))).toEqual(["key-1", "key-1"]);
    expect(puts[0]?.has("Idempotency-Key")).toBe(false);
  });
});

describe("failures", () => {
  it("throws a problem as an ApiError with its code, status, traceId and fields", async () => {
    const errors = {
      name: [{ code: "required" as const, message: "Required.", parameters: {} }],
    };
    server.use(
      http.post(`${apiBaseUrl}/facilities`, () => problem(400, "validation-failed", { errors })),
    );

    const error = await failure(
      createClient()
        .command("key-1")
        .POST("/facilities", { body: { name: "", capacity: 12 } }),
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: "validation-failed",
      traceId: "trace-1",
      errors,
    });
  });

  it("throws an ApiError without a problem when a gateway answers", async () => {
    server.use(
      http.get(`${apiBaseUrl}/users/me`, () =>
        HttpResponse.html("<h1>Unavailable</h1>", {
          status: 503,
          headers: { "Retry-After": "5" },
        }),
      ),
    );

    const error = await failure(createClient().GET("/users/me"));

    expect(error).toMatchObject({ status: 503, code: undefined, retryAfterSeconds: 5 });
  });

  it("reports a refused token", async () => {
    const onUnauthenticated = vi.fn(() => Promise.resolve());
    server.use(http.get(`${apiBaseUrl}/users/me`, () => problem(401, "unauthenticated")));

    const error = await failure(createClient({ onUnauthenticated }).GET("/users/me"));

    expect(error).toMatchObject({ code: "unauthenticated" });
    expect(onUnauthenticated).toHaveBeenCalledOnce();
  });

  it("throws a NetworkError when no answer arrives", async () => {
    server.use(http.get(`${apiBaseUrl}/users/me`, () => HttpResponse.error()));

    const error = await failure(createClient().GET("/users/me"));

    expect(error).toBeInstanceOf(NetworkError);
    expect(error).toMatchObject({ timedOut: false });
  });

  it("throws a NetworkError when an attempt takes too long", async () => {
    server.use(
      http.get(`${apiBaseUrl}/users/me`, async () => {
        await delay(5_000);
        return HttpResponse.json({});
      }),
    );

    const error = await failure(createClient({ timeoutMs: 20 }).GET("/users/me"));

    expect(error).toBeInstanceOf(NetworkError);
    expect(error).toMatchObject({ timedOut: true });
  });

  it("throws a NetworkError when the connection drops while the body arrives", async () => {
    // Not through Mock Service Worker, which ends the body normally instead of breaking it off.
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"displayName":'));
      },
      pull(controller) {
        controller.error(new TypeError("terminated"));
      },
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(body));

    const error = await failure(createClient().GET("/users/me"));

    expect(error).toBeInstanceOf(NetworkError);
  });

  it("does not disguise a cancelled request as a network failure", async () => {
    const controller = new AbortController();
    controller.abort();

    const error = await failure(createClient().GET("/users/me", { signal: controller.signal }));

    expect(error).toMatchObject({ name: "AbortError" });
  });
});

describe("dataOf", () => {
  it("returns the body", async () => {
    await expect(dataOf(createClient().GET("/users/me"))).resolves.toMatchObject({
      displayName: "Astrid",
    });
  });
});
