import type { PlainDate } from "@/lib/plain-date";
import { useIntl } from "react-intl";

/**
 * The checks on dates that need no answer from the API, for immediate feedback (ADR-0021). The
 * API checks them again, with the same messages.
 */
export function useDateRules() {
  const intl = useIntl();
  return {
    required: { required: intl.formatMessage({ id: "validation.required" }) },
    after: (other: () => PlainDate) => ({
      validate: (date: PlainDate) =>
        date > other() || intl.formatMessage({ id: "validation.must-be-after" }),
    }),
  };
}
