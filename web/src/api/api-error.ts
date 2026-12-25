import type { Problem, ProblemCode, ValidationError } from "./client";

/** The API answered with an error status. */
export class ApiError extends Error {
  override readonly name = "ApiError";
  readonly status: number;
  /** Undefined when something in front of the API answered, e.g. a gateway's own 503 page. */
  readonly problem: Problem | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(status: number, problem?: Problem, retryAfterSeconds?: number) {
    super(`The API answered ${status} ${problem?.code ?? "without a problem"}.`);
    this.status = status;
    this.problem = problem;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  get code(): ProblemCode | undefined {
    return this.problem?.code;
  }

  get traceId(): string | undefined {
    return this.problem?.traceId;
  }

  /** The field errors of a `validation-failed` problem, by camelCase property name. */
  get errors(): Record<string, ValidationError[]> {
    return this.problem?.code === "validation-failed" ? this.problem.errors : {};
  }
}

/** No answer arrived: the network failed or the request timed out. */
export class NetworkError extends Error {
  override readonly name = "NetworkError";
  readonly timedOut: boolean;

  constructor(cause: unknown, { timedOut = false } = {}) {
    super(timedOut ? "The request timed out." : "The request failed.", { cause });
    this.timedOut = timedOut;
  }
}

export async function toApiError(response: Response): Promise<ApiError> {
  const retryAfter = Number.parseInt(response.headers.get("Retry-After") ?? "", 10);
  return new ApiError(
    response.status,
    await readProblem(response),
    Number.isNaN(retryAfter) ? undefined : retryAfter,
  );
}

async function readProblem(response: Response): Promise<Problem | undefined> {
  if (!response.headers.get("Content-Type")?.startsWith("application/problem+json")) {
    return undefined;
  }
  try {
    return (await response.json()) as Problem;
  } catch {
    // A truncated body. The status still says what kind of error it is.
    return undefined;
  }
}
