import { ApiError } from "@/api/api-error";
import type { components } from "@/api/client";
import { errorMessage } from "@/i18n/api-messages";
import type { UseFormReturn, UseFormSetError } from "react-hook-form";
import type { IntlShape } from "react-intl";
import { setServerErrors } from "./set-server-errors";

/** Named like the requests' properties, so the API's errors find their fields. */
export type StayValues = Omit<components["schemas"]["CreateStayRequest"], "note"> & {
  note: string;
};

export interface StayFieldProps {
  form: UseFormReturn<StayValues>;
}

/** The note as the API takes it: null for none. */
export function noteFrom(note: string): string | null {
  return note.trim() === "" ? null : note;
}

/**
 * Puts what the API refused on the form's `fields`. Returns false if the form has to show the
 * error itself.
 */
export function setStayErrors(
  error: Error,
  fields: readonly (keyof StayValues)[],
  setError: UseFormSetError<StayValues>,
  intl: IntlShape,
): boolean {
  if (
    error instanceof ApiError &&
    error.code === "exclusive-stay-overlaps" &&
    fields.includes("arrival")
  ) {
    // A problem about the dates, although the API does not name a property. The other fields that
    // can solve it have `arrival` in their `deps`, which clears the error.
    setError(
      "arrival",
      { type: error.code, message: errorMessage(intl, error) },
      { shouldFocus: true },
    );
    return true;
  }
  return setServerErrors(error, fields, setError, intl);
}
