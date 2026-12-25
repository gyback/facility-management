import { describe, expect, it } from "vitest";
import { ApiError, NetworkError } from "./api-error";
import type { ProblemCode } from "./client";
import { retryDelay, shouldRetry, shouldRetryCommand } from "./query-client";

const apiError = (status: number, code: ProblemCode, retryAfterSeconds?: number) =>
  new ApiError(status, { type: "", title: "", status, code, traceId: "" }, retryAfterSeconds);

describe("shouldRetry", () => {
  it.each([
    new NetworkError(null),
    new NetworkError(null, { timedOut: true }),
    new ApiError(502),
    new ApiError(503),
    new ApiError(504),
  ])("retries what a cold start explains: $message", (error) => {
    expect(shouldRetry(0, error)).toBe(true);
  });

  it.each([
    apiError(400, "validation-failed"),
    apiError(401, "unauthenticated"),
    apiError(403, "user-not-registered"),
    apiError(404, "not-found"),
    apiError(409, "idempotency-key-in-use"),
    apiError(500, "internal-error"),
    new Error("A bug"),
  ])("does not retry $message", (error) => {
    expect(shouldRetry(0, error)).toBe(false);
  });

  it("gives up after about a minute", () => {
    const error = new ApiError(503);
    let waited = 0;
    let failures = 0;
    while (shouldRetry(failures, error)) {
      waited += retryDelay(failures, error);
      failures++;
    }

    expect(waited).toBe(60_000);
  });
});

describe("shouldRetryCommand", () => {
  it("also waits for an earlier attempt with the same key", () => {
    expect(shouldRetryCommand(0, apiError(409, "idempotency-key-in-use"))).toBe(true);
    expect(shouldRetryCommand(0, new ApiError(503))).toBe(true);
    expect(shouldRetryCommand(0, apiError(409, "conflict"))).toBe(false);
  });
});

describe("retryDelay", () => {
  it("waits as long as the API asks", () => {
    expect(retryDelay(0, new ApiError(503, undefined, 10))).toBe(10_000);
    expect(retryDelay(4, new ApiError(503, undefined, 1))).toBe(15_000);
  });

  it("does not let the API stretch the minute of retries much", () => {
    expect(retryDelay(0, new ApiError(503, undefined, 60))).toBe(15_000);
  });
});
