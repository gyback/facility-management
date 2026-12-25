import { ApiError } from "@/api/api-error";
import { validationMessage } from "@/i18n/api-messages";
import type { FieldPath, FieldValues, UseFormSetError } from "react-hook-form";
import type { IntlShape } from "react-intl";

/**
 * Puts the errors of a `validation-failed` problem on the form's fields. The API names them like
 * the request's properties, so the form's fields must have the same names (ADR-0017). Moves the
 * focus to the first of them, as the form's own checks do. Returns false if any error is left over for the form to show itself: another problem, or an error on a
 * property that has no field.
 */
export function setServerErrors<Values extends FieldValues>(
  error: Error,
  fields: readonly FieldPath<Values>[],
  setError: UseFormSetError<Values>,
  intl: IntlShape,
): boolean {
  if (!(error instanceof ApiError) || error.code !== "validation-failed") return false;

  const properties = Object.entries(error.errors);
  let allShown = properties.length > 0;
  let shouldFocus = true;
  for (const [property, [first]] of properties) {
    const field = fields.find((name) => name === property);
    if (field === undefined || first === undefined) {
      allShown = false;
      continue;
    }
    setError(field, { type: first.code, message: validationMessage(intl, first) }, { shouldFocus });
    shouldFocus = false;
  }
  return allShown;
}
