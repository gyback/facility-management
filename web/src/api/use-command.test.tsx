import { apiBaseUrl, problem, server } from "@/test/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { ApiContext } from "./api-context";
import { createApiClient, dataOf, type components } from "./client";
import { shouldRetryCommand } from "./query-client";
import { useCommand } from "./use-command";

type CreateFacility = components["schemas"]["CreateFacilityRequest"];

const cabin: CreateFacility = { name: "Lake Cabin", capacity: 12 };

/** Answers `POST /facilities` with each response in turn, then with success. */
function setup(...failures: (() => Response)[]) {
  const keys: (string | null)[] = [];
  server.use(
    http.post(`${apiBaseUrl}/facilities`, ({ request }) => {
      keys.push(request.headers.get("Idempotency-Key"));
      const fail = failures.shift();
      return fail ? fail() : HttpResponse.json({ id: "1", warnings: [] }, { status: 201 });
    }),
  );

  const api = createApiClient({
    baseUrl: apiBaseUrl,
    getAccessToken: () => Promise.resolve("token"),
    onUnauthenticated: () => Promise.resolve(),
  });
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: shouldRetryCommand, retryDelay: 0 } },
  });
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiContext value={api}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ApiContext>
  );
  const { result } = renderHook(
    () =>
      useCommand({
        send: (command, input: CreateFacility) =>
          dataOf(command.POST("/facilities", { body: input })),
        invalidates: [["facilities"]],
      }),
    { wrapper },
  );

  const run = async (input: CreateFacility, attempts: number) => {
    act(() => {
      result.current.run(input);
    });
    await waitFor(() => {
      expect(keys).toHaveLength(attempts);
      expect(result.current.isPending).toBe(false);
    });
  };
  return { keys, run, result, invalidate };
}

const unavailable = () => new HttpResponse(null, { status: 503 });
const conflict = () => problem(409, "conflict");

describe("useCommand", () => {
  it("sends the same key on an automatic retry", async () => {
    const { keys, run, result } = setup(unavailable, () => problem(409, "idempotency-key-in-use"));

    await run(cabin, 3);

    expect(result.current.isSuccess).toBe(true);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Set(keys).size).toBe(1);
  });

  it("sends the same key when the user tries again", async () => {
    const { keys, run } = setup(conflict);

    await run(cabin, 1);
    await run({ capacity: 12, name: "Lake Cabin" }, 2);

    expect(keys[1]).toBe(keys[0]);
  });

  it("sends the same key on a double tap", async () => {
    const { keys, result } = setup();

    act(() => {
      result.current.run(cabin);
      result.current.run(cabin);
    });
    await waitFor(() => {
      expect(keys).toHaveLength(2);
    });

    expect(keys[1]).toBe(keys[0]);
  });

  it("makes a new key when the input changes after an error", async () => {
    const { keys, run } = setup(conflict);

    await run(cabin, 1);
    await run({ ...cabin, capacity: 10 }, 2);

    expect(keys[1]).not.toBe(keys[0]);
  });

  it("makes a new key for the same input after a success", async () => {
    const { keys, run } = setup();

    await run(cabin, 1);
    await run(cabin, 2);

    expect(keys[1]).not.toBe(keys[0]);
  });

  it("invalidates the queries it affects once it has succeeded", async () => {
    const { run, invalidate } = setup(conflict);

    await run(cabin, 1);
    expect(invalidate).not.toHaveBeenCalled();

    await run(cabin, 2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["facilities"] });
  });
});
