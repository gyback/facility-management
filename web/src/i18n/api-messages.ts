import { ApiError, NetworkError } from "@/api/api-error";
import type { ValidationError, Warning } from "@/api/client";
import type { IntlShape } from "react-intl";
import { formatPlainDate, formatPlainDateRange, isPlainDate, toRanges } from "@/lib/plain-date";
import { isMessageId, type MessageId } from "./catalogues";

/** The text to show for a failed query or command. Never the server's own text (ADR-0017). */
export function errorMessage(intl: IntlShape, error: Error): string {
  const problem = error instanceof ApiError ? error.problem : undefined;
  // The nights are missing when another stay was saved at the same moment.
  if (problem?.code === "exclusive-stay-overlaps" && problem.nights?.length) {
    const nights = toRanges(problem.nights).map(({ first, last }) =>
      formatPlainDateRange(intl, first, last),
    );
    return intl.formatMessage(
      { id: "exclusive-stay-overlaps-nights" },
      { nights: intl.formatList(nights) },
    );
  }
  return intl.formatMessage({ id: errorMessageId(error) });
}

function errorMessageId(error: Error): MessageId {
  if (error instanceof NetworkError) return "errors.network";
  if (!(error instanceof ApiError)) return "errors.unexpected";

  const id = `problems.${error.code}`;
  return isMessageId(id) ? id : statusMessageId(error.status);
}

/** For a code this build does not know, or an answer from something in front of the API. */
function statusMessageId(status: number): MessageId {
  if (status === 403) return "errors.forbidden";
  if (status === 404) return "errors.not-found";
  if (status === 409) return "errors.conflict";
  if (status >= 502 && status <= 504) return "errors.unavailable";
  if (status >= 400 && status < 500) return "errors.rejected";
  return "errors.unexpected";
}

export function validationMessage(intl: IntlShape, { code, parameters }: ValidationError): string {
  const { minimum, maximum } = parameters as Record<string, unknown>;
  if (code === "out-of-range" && isPlainDate(minimum) && isPlainDate(maximum)) {
    return intl.formatMessage(
      { id: "out-of-range-dates" },
      { minimum: formatPlainDate(intl, minimum), maximum: formatPlainDate(intl, maximum) },
    );
  }

  const id = `validation.${code}`;
  // An unknown code falls back to the message of the 400 it came with.
  return intl.formatMessage({ id: isMessageId(id) ? id : "errors.rejected" }, parameters);
}

export function warningMessage(intl: IntlShape, warning: Warning): string {
  // A tab opened before a deployment can get a code that its build does not know.
  if (!isMessageId(`warnings.${warning.code}`)) {
    return intl.formatMessage({ id: "unknown-warning" });
  }
  return intl.formatMessage(
    { id: `warnings.${warning.code}` },
    { nights: warning.nights.length, capacity: warning.capacity },
  );
}
