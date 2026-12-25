import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError, NetworkError } from "./api-error";
import { currentUserKey } from "./queries";

const MAX_RETRIES = 7;
const MAX_TIMEOUT_RETRIES = 2;
const MAX_DELAY_MS = 15_000;

/**
 * Failures that a cold start explains (ADR-0006). Together with `retryDelay` they are retried for
 * about a minute. An attempt that times out has already waited, so it gets fewer retries.
 */
export function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof NetworkError) {
    return failureCount < (error.timedOut ? MAX_TIMEOUT_RETRIES : MAX_RETRIES);
  }
  return (
    error instanceof ApiError &&
    [502, 503, 504].includes(error.status) &&
    failureCount < MAX_RETRIES
  );
}

/**
 * A command is as safe to retry as a query: `PUT` and `DELETE` are idempotent and a `POST` repeats
 * its key. The API answers `idempotency-key-in-use` while an earlier attempt is still running.
 */
export function shouldRetryCommand(failureCount: number, error: Error): boolean {
  return (
    shouldRetry(failureCount, error) ||
    (error instanceof ApiError &&
      error.code === "idempotency-key-in-use" &&
      failureCount < MAX_RETRIES)
  );
}

/**
 * 1, 2, 4, 8, 15, 15 and 15 seconds, or longer if the API asks for it. Never more than 15 seconds,
 * or a gateway's `Retry-After` could turn the minute into many.
 */
export function retryDelay(failureCount: number, error: Error): number {
  const backoff = 1000 * 2 ** failureCount;
  const asked = error instanceof ApiError ? (error.retryAfterSeconds ?? 0) * 1000 : 0;
  return Math.min(Math.max(backoff, asked), MAX_DELAY_MS);
}

export function createQueryClient(): QueryClient {
  // If the identity is no longer linked to a user, asking who is signed in again replaces every
  // screen with the invitation one.
  const onError = (error: Error) => {
    if (error instanceof ApiError && error.code === "user-not-registered") {
      void client.invalidateQueries({ queryKey: currentUserKey });
    }
  };

  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    // "always": without a connection a request should fail and say so. The default would pause it,
    // and the loading state would claim that the service is waking up.
    defaultOptions: {
      queries: {
        networkMode: "always",
        refetchOnReconnect: true,
        retry: shouldRetry,
        retryDelay,
        staleTime: 30_000,
      },
      mutations: { networkMode: "always", retry: shouldRetryCommand, retryDelay },
    },
  });
  return client;
}
